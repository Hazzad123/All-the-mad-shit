package webhook

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"
)

// Shared test fixtures. Nothing here is part of the exercise.

var (
	testSecret = []byte("whsec_test_juniper")
	testNow    = time.Date(2026, 5, 4, 12, 0, 0, 0, time.UTC)
)

// sign builds a Pennypost-Signature header for body at time ts.
func sign(secret, body []byte, ts time.Time) string {
	return fmt.Sprintf("t=%d,v1=%s", ts.Unix(), sigHex(secret, ts.Unix(), body))
}

func sigHex(secret []byte, ts int64, body []byte) string {
	mac := hmac.New(sha256.New, secret)
	fmt.Fprintf(mac, "%d.", ts)
	mac.Write(body)
	return hex.EncodeToString(mac.Sum(nil))
}

// fakeClock is a Clock that only moves when the test says so.
type fakeClock struct {
	mu  sync.Mutex
	now time.Time
}

func (c *fakeClock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.now
}

func (c *fakeClock) Advance(d time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.now = c.now.Add(d)
}

// fakeQueue records enqueued events. Set err to make Enqueue fail.
type fakeQueue struct {
	mu     sync.Mutex
	events []Event
	err    error
}

func (q *fakeQueue) Enqueue(_ context.Context, e Event) error {
	q.mu.Lock()
	defer q.mu.Unlock()
	if q.err != nil {
		return q.err
	}
	q.events = append(q.events, e)
	return nil
}

func (q *fakeQueue) Dequeue(ctx context.Context) (Event, error) {
	<-ctx.Done()
	return Event{}, ctx.Err()
}

func (q *fakeQueue) Events() []Event {
	q.mu.Lock()
	defer q.mu.Unlock()
	return append([]Event(nil), q.events...)
}

func (q *fakeQueue) SetErr(err error) {
	q.mu.Lock()
	defer q.mu.Unlock()
	q.err = err
}

// eventBody returns a JSON envelope for id and type.
func eventBody(id, typ string) []byte {
	return []byte(fmt.Sprintf(`{"id":%q,"type":%q,"created":1777896000,"data":{"amount":2500,"currency":"GBP"}}`, id, typ))
}

// post sends body to h signed at the clock's time (or with the given header).
func post(h http.Handler, body []byte, sigHeader string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodPost, "/webhooks/pennypost", strings.NewReader(string(body)))
	req.Header.Set("Content-Type", "application/json")
	if sigHeader != "" {
		req.Header.Set(SignatureHeader, sigHeader)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

// wantStatus checks the status and the JSON body's "status" or "error" key.
func wantStatus(t *testing.T, rec *httptest.ResponseRecorder, code int) {
	t.Helper()
	if rec.Code != code {
		t.Fatalf("status = %d, want %d (body %s)", rec.Code, code, rec.Body)
	}
}
