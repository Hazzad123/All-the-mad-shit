package pipeline

import (
	"bytes"
	"strings"
	"sync"
	"testing"
	"time"
)

func seedPending(t *testing.T, store Store, patients ...string) {
	t.Helper()
	for _, p := range patients {
		err := store.Create(bg, FollowUp{ID: "fu-" + p, PatientID: p, VMPIDs: []string{"vmp-amlo"}, Status: StatusPending})
		if err != nil {
			t.Fatal(err)
		}
	}
}

func newSender(store Store, c *fakeClock, m *fakeMailer, p fakeProfiles) *Sender {
	return &Sender{Store: store, Profiles: p, Mailer: m, Clock: c.Now,
		BaseURL: "https://juniper.example", LinkTTL: 14 * 24 * time.Hour,
		Random: bytes.NewReader(bytes.Repeat([]byte{7}, 4096))}
}

var twoPatients = fakeProfiles{emails: map[string]string{"pat-a": "a@example.com", "pat-b": "b@example.com"}}

func TestM3_InvitesEachPendingFollowUpOnce(t *testing.T) {
	store := NewMemoryStore()
	seedPending(t, store, "pat-a", "pat-b")
	_ = store.Create(bg, FollowUp{ID: "fu-done", PatientID: "pat-a", Status: StatusOptedIn})
	c, m := newClock(), &fakeMailer{}
	s := newSender(store, c, m, twoPatients)
	sent, err := s.Run(bg)
	if err != nil || sent != 2 {
		t.Fatalf("Run = (%d, %v), want (2, nil): only pending follow-ups are invited", sent, err)
	}
	if again, _ := s.Run(bg); again != 0 {
		t.Fatalf("second Run sent %d, want 0: invited follow-ups are not pending any more", again)
	}
	if len(m.sentTo("a@example.com")) != 1 || len(m.sentTo("b@example.com")) != 1 {
		t.Fatalf("emails sent: %+v, want one each", m.sent)
	}
}

func TestM3_LinkAndStoredFields(t *testing.T) {
	store := NewMemoryStore()
	seedPending(t, store, "pat-a")
	c, m := newClock(), &fakeMailer{}
	if _, err := newSender(store, c, m, twoPatients).Run(bg); err != nil {
		t.Fatal(err)
	}
	mails := m.sentTo("a@example.com")
	if len(mails) != 1 {
		t.Fatalf("sent %d emails to a@example.com, want 1", len(mails))
	}
	link := mails[0].link
	if !strings.HasPrefix(link, "https://juniper.example/followup/fu-pat-a?t=") {
		t.Fatalf("link = %q, want BaseURL + /followup/{id}?t={token}", link)
	}
	token := tokenFromLink(link)
	if len(token) < 40 {
		t.Errorf("token %q is too short, want 32 random bytes base64url-encoded (43 chars)", token)
	}
	f, _ := store.Get(bg, "fu-pat-a")
	if f.Status != StatusInvited {
		t.Errorf("status = %s, want invited", f.Status)
	}
	if f.TokenHash == token || f.TokenHash != HashToken(token) {
		t.Errorf("TokenHash must be the SHA-256 of the token, never the token itself")
	}
	if !f.InvitedAt.Equal(c.Now()) || !f.ExpiresAt.Equal(c.Now().Add(14*24*time.Hour)) {
		t.Errorf("InvitedAt/ExpiresAt = %v/%v, want now and now+LinkTTL", f.InvitedAt, f.ExpiresAt)
	}
}

func TestM3_FailuresGoBackToPendingAndOthersStillSend(t *testing.T) {
	store := NewMemoryStore()
	seedPending(t, store, "pat-a", "pat-b")
	c := newClock()
	m := &fakeMailer{fail: map[string]bool{"a@example.com": true}}
	s := newSender(store, c, m, twoPatients)
	sent, err := s.Run(bg)
	if sent != 1 || err == nil {
		t.Fatalf("Run = (%d, %v), want 1 sent and an error for the failed one", sent, err)
	}
	if !strings.Contains(err.Error(), "fu-pat-a") {
		t.Errorf("error %q should say which follow-up failed", err)
	}
	f, _ := store.Get(bg, "fu-pat-a")
	if f.Status != StatusPending {
		t.Fatalf("failed follow-up status = %s, want pending so the next run retries it", f.Status)
	}
	m.fail = nil
	if sent, err := s.Run(bg); sent != 1 || err != nil {
		t.Fatalf("retry Run = (%d, %v), want (1, nil)", sent, err)
	}
}

func TestM3_OverlappingRunsNeverDoubleSend(t *testing.T) {
	store := NewMemoryStore()
	var patients []string
	emails := map[string]string{}
	for i := 0; i < 50; i++ {
		p := "pat-" + string(rune('A'+i%26)) + string(rune('a'+i/26))
		patients = append(patients, p)
		emails[p] = p + "@example.com"
	}
	seedPending(t, store, patients...)
	c, m := newClock(), &fakeMailer{}
	var wg sync.WaitGroup
	for r := 0; r < 4; r++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			s := &Sender{Store: store, Profiles: fakeProfiles{emails: emails}, Mailer: m, Clock: c.Now,
				BaseURL: "https://juniper.example", LinkTTL: time.Hour}
			if _, err := s.Run(bg); err != nil {
				t.Errorf("Run: %v", err)
			}
		}()
	}
	wg.Wait()
	if len(m.sent) != 50 {
		t.Fatalf("sent %d emails across 4 overlapping runs, want exactly 50", len(m.sent))
	}
}
