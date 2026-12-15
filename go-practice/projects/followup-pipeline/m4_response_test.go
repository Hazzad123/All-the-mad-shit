package pipeline

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"
)

const goodToken = "Zm9sbG93LXVwLXRva2VuLWZvci10ZXN0cy0xMjM0NTY3ODk"

func seedInvited(t *testing.T, store Store, c *fakeClock) {
	t.Helper()
	err := store.Create(bg, FollowUp{ID: "fu-1", PatientID: "pat-1", Status: StatusInvited,
		TokenHash: HashToken(goodToken), InvitedAt: c.Now(), ExpiresAt: c.Now().Add(14 * 24 * time.Hour)})
	if err != nil {
		t.Fatal(err)
	}
}

func respond(h http.Handler, id, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, "/v1/followups/"+id+"/response", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestM4_StatusCodes(t *testing.T) {
	cases := []struct {
		name, id, body string
		want           int
	}{
		{"opt in", "fu-1", `{"token":"` + goodToken + `","response":"opt_in"}`, 204},
		{"bad JSON", "fu-1", `{"token":`, 400},
		{"unknown field", "fu-1", `{"token":"` + goodToken + `","response":"opt_in","extra":1}`, 400},
		{"missing token", "fu-1", `{"response":"opt_in"}`, 400},
		{"unknown response", "fu-1", `{"token":"` + goodToken + `","response":"maybe"}`, 400},
		{"no such follow-up", "fu-404", `{"token":"` + goodToken + `","response":"opt_in"}`, 404},
		{"wrong token", "fu-1", `{"token":"guess","response":"opt_in"}`, 403},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			c := newClock()
			store := NewMemoryStore()
			seedInvited(t, store, c)
			rec := respond(ResponseHandler(store, c.Now), tc.id, tc.body)
			if rec.Code != tc.want {
				t.Fatalf("status = %d, want %d (body %s)", rec.Code, tc.want, rec.Body)
			}
			if tc.want >= 400 && !strings.Contains(rec.Body.String(), `"message"`) {
				t.Errorf("error body %s, want {\"message\": ...}", rec.Body)
			}
		})
	}
}

func TestM4_RecordsTheResponse(t *testing.T) {
	for resp, want := range map[string]Status{"opt_in": StatusOptedIn, "opt_out": StatusOptedOut, "opt_out_forever": StatusOptedOutForever} {
		c := newClock()
		store := NewMemoryStore()
		seedInvited(t, store, c)
		c.Advance(2 * time.Hour)
		rec := respond(ResponseHandler(store, c.Now), "fu-1", `{"token":"`+goodToken+`","response":"`+resp+`"}`)
		if rec.Code != 204 {
			t.Fatalf("%s: status %d, want 204", resp, rec.Code)
		}
		f, _ := store.Get(bg, "fu-1")
		if f.Status != want || !f.RespondedAt.Equal(c.Now()) {
			t.Errorf("%s: stored %s at %v, want %s at %v", resp, f.Status, f.RespondedAt, want, c.Now())
		}
	}
}

func TestM4_UsedOrExpiredLinksAreGone(t *testing.T) {
	c := newClock()
	store := NewMemoryStore()
	seedInvited(t, store, c)
	h := ResponseHandler(store, c.Now)
	body := `{"token":"` + goodToken + `","response":"opt_in"}`
	if rec := respond(h, "fu-1", body); rec.Code != 204 {
		t.Fatalf("first response %d, want 204", rec.Code)
	}
	if rec := respond(h, "fu-1", `{"token":"`+goodToken+`","response":"opt_out"}`); rec.Code != 410 {
		t.Fatalf("second response %d, want 410: the link is single use", rec.Code)
	}

	c2 := newClock()
	store2 := NewMemoryStore()
	seedInvited(t, store2, c2)
	c2.Advance(14 * 24 * time.Hour) // exactly at ExpiresAt: expired
	if rec := respond(ResponseHandler(store2, c2.Now), "fu-1", body); rec.Code != 410 {
		t.Fatalf("expired link %d, want 410", rec.Code)
	}
}

func TestM4_SimultaneousTapsRecordOnce(t *testing.T) {
	c := newClock()
	store := NewMemoryStore()
	seedInvited(t, store, c)
	h := ResponseHandler(store, c.Now)
	var mu sync.Mutex
	codes := map[int]int{}
	var wg sync.WaitGroup
	for i := 0; i < 20; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			rec := respond(h, "fu-1", `{"token":"`+goodToken+`","response":"opt_in"}`)
			mu.Lock()
			codes[rec.Code]++
			mu.Unlock()
		}()
	}
	wg.Wait()
	if codes[204] != 1 || codes[410] != 19 {
		t.Fatalf("status counts %v, want exactly one 204 and nineteen 410", codes)
	}
}
