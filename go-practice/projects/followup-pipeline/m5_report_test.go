package pipeline

import (
	"bytes"
	"encoding/csv"
	"reflect"
	"testing"
	"time"
)

func at(day, hour, min int) time.Time { return time.Date(2027, 1, day, hour, min, 0, 0, time.UTC) }

func seedResponses(t *testing.T, store Store) {
	t.Helper()
	rows := []FollowUp{
		{ID: "fu-1", PatientID: "pat-b", VMPIDs: []string{"vmp-amlo", "vmp-sert"}, Status: StatusOptedIn, RespondedAt: at(6, 9, 15)},
		{ID: "fu-2", PatientID: "pat-a", VMPIDs: []string{"vmp-metf"}, Status: StatusOptedIn, RespondedAt: at(6, 9, 15)},
		{ID: "fu-3", PatientID: "pat-c", VMPIDs: []string{"vmp-amlo"}, Status: StatusOptedIn, RespondedAt: at(6, 7, 0)},
		{ID: "fu-4", PatientID: "pat-d", VMPIDs: []string{"vmp-amlo"}, Status: StatusOptedOut, RespondedAt: at(6, 8, 0)},
		{ID: "fu-5", PatientID: "pat-e", VMPIDs: []string{"vmp-amlo"}, Status: StatusOptedIn, RespondedAt: at(5, 23, 59)},
		{ID: "fu-6", PatientID: "pat-f", VMPIDs: []string{"vmp-amlo"}, Status: StatusOptedIn, RespondedAt: at(7, 0, 0)},
		{ID: "fu-7", PatientID: "pat-g", VMPIDs: []string{"vmp-amlo"}, Status: StatusInvited},
	}
	for _, f := range rows {
		if err := store.Create(bg, f); err != nil {
			t.Fatal(err)
		}
	}
}

var reportProfiles = fakeProfiles{emails: map[string]string{
	"pat-a": "a@example.com", "pat-b": "b@example.com", "pat-c": "c@example.com",
	"pat-d": "d@example.com", "pat-e": "e@example.com", "pat-f": "f@example.com", "pat-g": "g@example.com",
}}

func TestM5_ReportForOneDay(t *testing.T) {
	store := NewMemoryStore()
	seedResponses(t, store)
	objs, links := &fakeObjects{}, &fakeLinker{}
	r := &Reporter{Store: store, Profiles: reportProfiles, Objects: objs, Links: links, LinkTTL: 12 * time.Hour}
	key, link, err := r.Run(bg, at(6, 15, 0))
	if err != nil {
		t.Fatal(err)
	}
	if key != "reports/2027/01/06/report.csv" {
		t.Fatalf("key = %q, want reports/2027/01/06/report.csv", key)
	}
	if link != "https://files.example/"+key+"?sig=abc" || links.gotTTL != 12*time.Hour {
		t.Errorf("link = %q (ttl %v), want the Linker's link with LinkTTL", link, links.gotTTL)
	}
	rows, err := csv.NewReader(bytes.NewReader(objs.files[key])).ReadAll()
	if err != nil {
		t.Fatalf("report is not valid CSV: %v", err)
	}
	want := [][]string{
		{"patient_id", "email", "medicines", "opted_in_at"},
		{"pat-c", "c@example.com", "vmp-amlo", "2027-01-06T07:00:00Z"},
		{"pat-a", "a@example.com", "vmp-metf", "2027-01-06T09:15:00Z"},
		{"pat-b", "b@example.com", "vmp-amlo;vmp-sert", "2027-01-06T09:15:00Z"},
	}
	if !reflect.DeepEqual(rows, want) {
		t.Fatalf("report rows =\n%v\nwant (opted in on that UTC day only, sorted by time then patient)\n%v", rows, want)
	}
}

func TestM5_EmptyDayStillWritesAHeader(t *testing.T) {
	objs := &fakeObjects{}
	r := &Reporter{Store: NewMemoryStore(), Profiles: reportProfiles, Objects: objs, Links: &fakeLinker{}, LinkTTL: time.Hour}
	key, _, err := r.Run(bg, at(9, 6, 0))
	if err != nil {
		t.Fatal(err)
	}
	rows, _ := csv.NewReader(bytes.NewReader(objs.files[key])).ReadAll()
	if len(rows) != 1 || rows[0][0] != "patient_id" {
		t.Fatalf("empty-day report = %v, want just the header row", rows)
	}
}

func TestM5_ProfileFailureIsAnError(t *testing.T) {
	store := NewMemoryStore()
	seedResponses(t, store)
	broken := fakeProfiles{emails: reportProfiles.emails, fail: map[string]bool{"pat-a": true}}
	objs := &fakeObjects{}
	r := &Reporter{Store: store, Profiles: broken, Objects: objs, Links: &fakeLinker{}, LinkTTL: time.Hour}
	if _, _, err := r.Run(bg, at(6, 15, 0)); err == nil {
		t.Fatal("Run returned nil, want an error: a report missing patients is worse than a retry")
	}
	if len(objs.files) != 0 {
		t.Fatal("a partial report was stored, want nothing stored on failure")
	}
}
