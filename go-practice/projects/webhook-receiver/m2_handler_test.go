package webhook

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

// newM2Handler wires a Handler with a fake queue and no dedupe.
func newM2Handler(q Queue) (*Handler, *fakeClock) {
	clock := &fakeClock{now: testNow}
	return NewHandler(HandlerConfig{Secret: testSecret, Queue: q, Clock: clock}), clock
}

func decodeStatus(t *testing.T, rec *httptest.ResponseRecorder) map[string]string {
	t.Helper()
	if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
		t.Errorf("Content-Type = %q, want application/json", ct)
	}
	var m map[string]string
	if err := json.Unmarshal(rec.Body.Bytes(), &m); err != nil {
		t.Fatalf("body is not a JSON object of strings (%v): %q", err, rec.Body)
	}
	return m
}

func TestM2_ValidDeliveryIsQueuedAnd202(t *testing.T) {
	q := &fakeQueue{}
	h, _ := newM2Handler(q)
	body := eventBody("evt_123", "payment.succeeded")

	rec := post(h, body, sign(testSecret, body, testNow))
	wantStatus(t, rec, http.StatusAccepted)
	if got := decodeStatus(t, rec)["status"]; got != "accepted" {
		t.Errorf(`"status" = %q, want "accepted"`, got)
	}

	events := q.Events()
	if len(events) != 1 {
		t.Fatalf("queue got %d events, want 1", len(events))
	}
	e := events[0]
	if e.ID != "evt_123" || e.Type != "payment.succeeded" || e.Created != 1777896000 {
		t.Errorf("queued event = %+v, want id evt_123, type payment.succeeded, created 1777896000", e)
	}
	if string(e.Data) != `{"amount":2500,"currency":"GBP"}` {
		t.Errorf("queued event Data = %s, want the raw \"data\" object (json.RawMessage)", e.Data)
	}
}

func TestM2_RejectsBadSignatures(t *testing.T) {
	body := eventBody("evt_123", "payment.succeeded")
	tests := []struct {
		name, header string
	}{
		{"no header", ""},
		{"wrong secret", sign([]byte("not-the-secret"), body, testNow)},
		{"malformed header", "v1=abc"},
		{"too old", sign(testSecret, body, testNow.Add(-10*time.Minute))},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			q := &fakeQueue{}
			h, _ := newM2Handler(q)
			rec := post(h, body, tt.header)
			wantStatus(t, rec, http.StatusUnauthorized)
			if decodeStatus(t, rec)["error"] == "" {
				t.Errorf(`401 body %s has no "error"`, rec.Body)
			}
			if n := len(q.Events()); n != 0 {
				t.Errorf("queue got %d events from an unverified request; want 0", n)
			}
		})
	}
}

func TestM2_RejectsMalformedEvents(t *testing.T) {
	tests := map[string]string{
		"not JSON":     `{"id":"evt_1","type":`,
		"JSON array":   `[1,2,3]`,
		"missing id":   `{"type":"payment.succeeded","data":{}}`,
		"missing type": `{"id":"evt_1","data":{}}`,
		"empty object": `{}`,
	}
	for name, raw := range tests {
		t.Run(name, func(t *testing.T) {
			q := &fakeQueue{}
			h, _ := newM2Handler(q)
			body := []byte(raw)
			// Correctly signed: the signature is fine, the content isn't.
			rec := post(h, body, sign(testSecret, body, testNow))
			wantStatus(t, rec, http.StatusBadRequest)
			if decodeStatus(t, rec)["error"] == "" {
				t.Errorf(`400 body %s has no "error"`, rec.Body)
			}
			if n := len(q.Events()); n != 0 {
				t.Errorf("queue got %d events, want 0", n)
			}
		})
	}
}

func TestM2_ChecksSignatureBeforeParsing(t *testing.T) {
	// An unsigned, malformed body must get 401, not 400: don't tell an
	// unauthenticated caller anything about what we'd accept.
	h, _ := newM2Handler(&fakeQueue{})
	rec := post(h, []byte(`not json`), "")
	wantStatus(t, rec, http.StatusUnauthorized)
}

func TestM2_OnlyPOST(t *testing.T) {
	h, _ := newM2Handler(&fakeQueue{})
	req := httptest.NewRequest(http.MethodGet, "/webhooks/pennypost", nil)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	wantStatus(t, rec, http.StatusMethodNotAllowed)
	if rec.Header().Get("Allow") != http.MethodPost {
		t.Errorf("Allow header = %q, want POST", rec.Header().Get("Allow"))
	}
}

func TestM2_BodyTooLargeIs413(t *testing.T) {
	q := &fakeQueue{}
	h := NewHandler(HandlerConfig{Secret: testSecret, Queue: q, Clock: &fakeClock{now: testNow}, MaxBodyBytes: 1024})
	body := []byte(`{"id":"evt_big","type":"payment.succeeded","data":{"pad":"` + strings.Repeat("x", 2000) + `"}}`)
	rec := post(h, body, sign(testSecret, body, testNow))
	wantStatus(t, rec, http.StatusRequestEntityTooLarge)
	if n := len(q.Events()); n != 0 {
		t.Errorf("queue got %d events, want 0", n)
	}
}

func TestM2_QueueFailureIs503(t *testing.T) {
	q := &fakeQueue{err: ErrQueueFull}
	h, _ := newM2Handler(q)
	body := eventBody("evt_123", "payment.succeeded")
	rec := post(h, body, sign(testSecret, body, testNow))
	// Any non-2xx makes Pennypost retry later, which is what we want.
	wantStatus(t, rec, http.StatusServiceUnavailable)
}

func TestM2_UsesInjectedClock(t *testing.T) {
	q := &fakeQueue{}
	h, clock := newM2Handler(q)
	body := eventBody("evt_123", "payment.succeeded")
	header := sign(testSecret, body, testNow)

	clock.Advance(6 * time.Minute)
	wantStatus(t, post(h, body, header), http.StatusUnauthorized)
}
