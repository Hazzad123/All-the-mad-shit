package pipeline

import (
	"encoding/json"
	"errors"
	"reflect"
	"sync"
	"testing"
	"time"
)

var eligibleMeds = []string{"vmp-amlo", "vmp-metf", "vmp-sert"}

func delivered(patient string, vmps ...string) DeliveredEvent {
	return DeliveredEvent{EventID: "ev-" + patient, PatientID: patient, VMPIDs: vmps,
		DeliveredAt: time.Date(2027, 1, 5, 10, 42, 0, 0, time.UTC)}
}

func TestM2_FollowUpIDIsPerPatientPerDay(t *testing.T) {
	ev := delivered("pat-1", "vmp-amlo")
	if got := FollowUpID(ev); got != "fu-pat-1-20270105" {
		t.Fatalf("FollowUpID = %q, want fu-pat-1-20270105", got)
	}
	ev.DeliveredAt = time.Date(2027, 1, 5, 23, 30, 0, 0, time.FixedZone("UTC+2", 2*3600))
	if got := FollowUpID(ev); got != "fu-pat-1-20270105" {
		t.Fatalf("FollowUpID = %q, want the UTC day (21:30 UTC on 5 Jan)", got)
	}
}

func TestM2_CreatesOneFollowUpWithOnlyEligibleNewMedicines(t *testing.T) {
	store := NewMemoryStore()
	hist := fakeHistory{recent: map[string]bool{"pat-1|vmp-metf": true}}
	p := NewProcessor(store, eligibleMeds, hist, newClock().Now)
	created, err := p.Handle(bg, delivered("pat-1", "vmp-amlo", "vmp-ibup", "vmp-metf", "vmp-sert", "vmp-amlo"))
	if err != nil || !created {
		t.Fatalf("Handle = (%v, %v), want (true, nil)", created, err)
	}
	f, err := store.Get(bg, "fu-pat-1-20270105")
	if err != nil {
		t.Fatalf("follow-up not stored: %v", err)
	}
	want := []string{"vmp-amlo", "vmp-sert"} // ibup not eligible, metf not new, amlo once
	if !reflect.DeepEqual(f.VMPIDs, want) {
		t.Errorf("VMPIDs = %v, want %v (eligible, new, de-duplicated, in event order)", f.VMPIDs, want)
	}
	if f.Status != StatusPending || f.PatientID != "pat-1" || f.CreatedAt.IsZero() {
		t.Errorf("got %+v, want status pending, patient pat-1 and CreatedAt set", f)
	}
}

func TestM2_NothingEligibleCreatesNothing(t *testing.T) {
	store := NewMemoryStore()
	hist := fakeHistory{recent: map[string]bool{"pat-2|vmp-amlo": true}}
	p := NewProcessor(store, eligibleMeds, hist, newClock().Now)
	created, err := p.Handle(bg, delivered("pat-2", "vmp-amlo", "vmp-ibup"))
	if err != nil || created {
		t.Fatalf("Handle = (%v, %v), want (false, nil): nothing eligible and new", created, err)
	}
	if all, _ := store.List(bg); len(all) != 0 {
		t.Fatalf("store has %d follow-ups, want 0", len(all))
	}
}

func TestM2_DuplicateEventsAreHarmless(t *testing.T) {
	store := NewMemoryStore()
	p := NewProcessor(store, eligibleMeds, fakeHistory{}, newClock().Now)
	ev := delivered("pat-3", "vmp-sert")
	var wg sync.WaitGroup
	var mu sync.Mutex
	createdCount := 0
	for i := 0; i < 10; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			created, err := p.Handle(bg, ev)
			if err != nil {
				t.Errorf("duplicate event returned an error: %v (a duplicate is success)", err)
			}
			if created {
				mu.Lock()
				createdCount++
				mu.Unlock()
			}
		}()
	}
	wg.Wait()
	if createdCount != 1 {
		t.Fatalf("created = true %d times, want exactly 1", createdCount)
	}
}

func TestM2_HistoryErrorsAreReturned(t *testing.T) {
	p := NewProcessor(NewMemoryStore(), eligibleMeds, fakeHistory{err: errors.New("timeout")}, newClock().Now)
	if _, err := p.Handle(bg, delivered("pat-4", "vmp-amlo")); err == nil {
		t.Fatal("Handle returned nil, want the history error so the message is retried")
	}
	if _, err := p.Handle(bg, DeliveredEvent{VMPIDs: []string{"vmp-amlo"}}); err == nil {
		t.Fatal("Handle accepted an event with no patient ID")
	}
}

func TestM2_DrainDeletesSuccessesAndLeavesFailures(t *testing.T) {
	c := newClock()
	q := NewQueue(c.Now, 30*time.Second, 3)
	good, _ := json.Marshal(delivered("pat-5", "vmp-amlo"))
	q.Send(good)
	q.Send([]byte("{not json"))
	store := NewMemoryStore()
	p := NewProcessor(store, eligibleMeds, fakeHistory{}, c.Now)
	ok, failed := p.Drain(bg, q, 10)
	if ok != 1 || failed != 1 {
		t.Fatalf("Drain = (%d ok, %d failed), want (1, 1)", ok, failed)
	}
	if q.Len() != 1 {
		t.Fatalf("Len = %d, want 1: only the bad message stays to be retried", q.Len())
	}
	if _, err := store.Get(bg, "fu-pat-5-20270105"); err != nil {
		t.Fatalf("good message didn't create its follow-up: %v", err)
	}
	for i := 0; i < 3; i++ { // the bad message keeps failing until it reaches the DLQ
		c.Advance(30 * time.Second)
		p.Drain(bg, q, 10)
	}
	if len(q.DLQ()) != 1 {
		t.Fatalf("DLQ has %d messages, want the bad one", len(q.DLQ()))
	}
}
