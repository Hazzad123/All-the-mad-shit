package webhook

import (
	"context"
	"net/http"
	"sync"
	"testing"
	"time"
)

func newM3Handler(q Queue) (*Handler, *fakeClock) {
	clock := &fakeClock{now: testNow}
	return NewHandler(HandlerConfig{
		Secret: testSecret,
		Queue:  q,
		Dedupe: NewMemoryDedupe(24*time.Hour, clock),
		Clock:  clock,
	}), clock
}

func TestM3_MemoryDedupe(t *testing.T) {
	ctx := context.Background()
	clock := &fakeClock{now: testNow}
	d := NewMemoryDedupe(time.Hour, clock)

	claim := func(id string) bool {
		t.Helper()
		ok, err := d.Claim(ctx, id)
		if err != nil {
			t.Fatalf("Claim(%q): %v", id, err)
		}
		return ok
	}
	if !claim("evt_1") {
		t.Fatal("first Claim(evt_1) = false, want true")
	}
	if claim("evt_1") {
		t.Error("second Claim(evt_1) = true, want false (duplicate)")
	}
	if !claim("evt_2") {
		t.Error("Claim(evt_2) = false, want true: different ids are independent")
	}

	clock.Advance(59 * time.Minute)
	if claim("evt_1") {
		t.Error("Claim(evt_1) after 59m = true, want false: still within the 1h TTL")
	}
	clock.Advance(time.Minute)
	if !claim("evt_1") {
		t.Error("Claim(evt_1) after 1h = false, want true: the TTL has passed")
	}

	if err := d.Release(ctx, "evt_2"); err != nil {
		t.Fatalf("Release: %v", err)
	}
	if !claim("evt_2") {
		t.Error("Claim(evt_2) after Release = false, want true")
	}
}

func TestM3_DuplicateDeliveryAcknowledgedOnce(t *testing.T) {
	q := &fakeQueue{}
	h, clock := newM3Handler(q)
	body := eventBody("evt_dup", "payment.succeeded")

	wantStatus(t, post(h, body, sign(testSecret, body, clock.Now())), http.StatusAccepted)

	// Pennypost didn't see our 202 (network blip) and redelivers, freshly signed.
	clock.Advance(30 * time.Second)
	rec := post(h, body, sign(testSecret, body, clock.Now()))
	wantStatus(t, rec, http.StatusOK)
	if got := decodeStatus(t, rec)["status"]; got != "duplicate" {
		t.Errorf(`"status" = %q, want "duplicate"`, got)
	}
	if n := len(q.Events()); n != 1 {
		t.Errorf("queue got %d events, want 1: duplicates are acknowledged but not queued", n)
	}
}

func TestM3_DuplicateAfterTTLIsNew(t *testing.T) {
	q := &fakeQueue{}
	h, clock := newM3Handler(q)
	body := eventBody("evt_old", "payment.succeeded")
	wantStatus(t, post(h, body, sign(testSecret, body, clock.Now())), http.StatusAccepted)
	clock.Advance(25 * time.Hour)
	wantStatus(t, post(h, body, sign(testSecret, body, clock.Now())), http.StatusAccepted)
	if n := len(q.Events()); n != 2 {
		t.Errorf("queue got %d events, want 2 (the dedupe entry expired)", n)
	}
}

func TestM3_RejectedDeliveriesDontClaimTheID(t *testing.T) {
	q := &fakeQueue{}
	h, clock := newM3Handler(q)
	body := eventBody("evt_x", "payment.succeeded")

	// A forged delivery must not "use up" the id.
	wantStatus(t, post(h, body, sign([]byte("forged"), body, clock.Now())), http.StatusUnauthorized)
	wantStatus(t, post(h, body, sign(testSecret, body, clock.Now())), http.StatusAccepted)
}

func TestM3_FailedEnqueueReleasesTheID(t *testing.T) {
	q := &fakeQueue{err: ErrQueueFull}
	h, clock := newM3Handler(q)
	body := eventBody("evt_retry", "payment.succeeded")

	wantStatus(t, post(h, body, sign(testSecret, body, clock.Now())), http.StatusServiceUnavailable)

	// Pennypost retries once we've recovered. If the id were still claimed
	// we'd answer "duplicate" and the event would be lost forever.
	q.SetErr(nil)
	clock.Advance(time.Minute)
	wantStatus(t, post(h, body, sign(testSecret, body, clock.Now())), http.StatusAccepted)
	if n := len(q.Events()); n != 1 {
		t.Errorf("queue got %d events, want 1", n)
	}
}

func TestM3_ConcurrentDuplicatesQueueOnce(t *testing.T) {
	q := &fakeQueue{}
	h, clock := newM3Handler(q)
	body := eventBody("evt_race", "payment.succeeded")
	header := sign(testSecret, body, clock.Now())

	const n = 20
	codes := make([]int, n)
	var wg sync.WaitGroup
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			codes[i] = post(h, body, header).Code
		}(i)
	}
	wg.Wait()

	count := map[int]int{}
	for _, c := range codes {
		count[c]++
	}
	if count[http.StatusAccepted] != 1 || count[http.StatusOK] != n-1 {
		t.Errorf("statuses = %v, want one 202 and %d x 200: Claim must be atomic", count, n-1)
	}
	if got := len(q.Events()); got != 1 {
		t.Errorf("queue got %d events, want 1", got)
	}
}
