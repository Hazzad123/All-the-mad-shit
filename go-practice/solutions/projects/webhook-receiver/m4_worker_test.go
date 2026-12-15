package webhook

import (
	"context"
	"errors"
	"fmt"
	"reflect"
	"sync"
	"testing"
	"time"
)

func TestM4_Backoff(t *testing.T) {
	ms := time.Millisecond
	tests := []struct {
		attempt int
		r       float64
		want    time.Duration
		why     string
	}{
		{1, 0, 50 * ms, "base 100ms, half fixed + 0 jitter"},
		{1, 0.5, 75 * ms, "50ms + 0.5 x 50ms"},
		{2, 0, 100 * ms, "200ms exponential, halved"},
		{3, 0, 200 * ms, "400ms exponential, halved"},
		{3, 0.5, 300 * ms, "200ms + 0.5 x 200ms"},
		{5, 0, 800 * ms, "1.6s exponential, halved"},
		{6, 0, time.Second, "3.2s capped at 2s, halved"},
		{6, 0.5, 1500 * ms, "1s + 0.5 x 1s"},
		{100, 0, time.Second, "huge attempt: still capped, no overflow"},
		{1000, 0.5, 1500 * ms, "huge attempt: still capped, no overflow"},
	}
	for _, tt := range tests {
		t.Run(fmt.Sprintf("attempt %d r=%v", tt.attempt, tt.r), func(t *testing.T) {
			got := Backoff(tt.attempt, 100*ms, 2*time.Second, tt.r)
			if got != tt.want {
				t.Errorf("Backoff(%d, 100ms, 2s, %v) = %v, want %v (%s)", tt.attempt, tt.r, got, tt.want, tt.why)
			}
		})
	}
}

// sleepRecorder is an injected Sleep that returns at once and records delays.
type sleepRecorder struct {
	mu     sync.Mutex
	delays []time.Duration
}

func (s *sleepRecorder) Sleep(ctx context.Context, d time.Duration) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.delays = append(s.delays, d)
	return ctx.Err()
}

func (s *sleepRecorder) Delays() []time.Duration {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]time.Duration(nil), s.delays...)
}

// flaky returns a handler that fails the first n calls, counting all calls.
func flaky(n int, calls *int) EventHandler {
	return func(context.Context, Event) error {
		*calls++
		if *calls <= n {
			return errors.New("ledger unavailable")
		}
		return nil
	}
}

func newTestWorker(handlers map[string]EventHandler) (*Worker, *sleepRecorder, *MemoryDeadLetters) {
	sleeps := &sleepRecorder{}
	dlq := &MemoryDeadLetters{}
	w := &Worker{
		Handlers:    handlers,
		DeadLetters: dlq,
		MaxAttempts: 3,
		BaseDelay:   100 * time.Millisecond,
		MaxDelay:    2 * time.Second,
		Sleep:       sleeps.Sleep,
		Jitter:      func() float64 { return 0.5 },
		Clock:       &fakeClock{now: testNow},
	}
	return w, sleeps, dlq
}

func TestM4_SucceedsFirstTime(t *testing.T) {
	calls := 0
	w, sleeps, dlq := newTestWorker(map[string]EventHandler{"payment.succeeded": flaky(0, &calls)})
	got := w.Process(context.Background(), Event{ID: "evt_1", Type: "payment.succeeded"})
	if got != OutcomeHandled {
		t.Errorf("Process = %v, want %v", got, OutcomeHandled)
	}
	if calls != 1 || len(sleeps.Delays()) != 0 || len(dlq.List()) != 0 {
		t.Errorf("calls=%d sleeps=%v deadLetters=%d; want 1 call, no sleeps, no dead letters", calls, sleeps.Delays(), len(dlq.List()))
	}
}

func TestM4_RetriesWithBackoffThenSucceeds(t *testing.T) {
	calls := 0
	w, sleeps, dlq := newTestWorker(map[string]EventHandler{"payment.succeeded": flaky(2, &calls)})
	got := w.Process(context.Background(), Event{ID: "evt_1", Type: "payment.succeeded"})
	if got != OutcomeHandled {
		t.Errorf("Process = %v, want %v (third attempt succeeds)", got, OutcomeHandled)
	}
	if calls != 3 {
		t.Errorf("handler called %d times, want 3", calls)
	}
	want := []time.Duration{75 * time.Millisecond, 150 * time.Millisecond}
	if !reflect.DeepEqual(sleeps.Delays(), want) {
		t.Errorf("slept %v, want %v: Backoff(1..2, BaseDelay, MaxDelay, Jitter()) via the injected Sleep", sleeps.Delays(), want)
	}
	if n := len(dlq.List()); n != 0 {
		t.Errorf("%d dead letters, want 0", n)
	}
}

func TestM4_DeadLettersAfterMaxAttempts(t *testing.T) {
	calls := 0
	w, sleeps, dlq := newTestWorker(map[string]EventHandler{"payout.paid": flaky(99, &calls)})
	e := Event{ID: "evt_9", Type: "payout.paid"}
	if got := w.Process(context.Background(), e); got != OutcomeDeadLettered {
		t.Errorf("Process = %v, want %v", got, OutcomeDeadLettered)
	}
	if calls != 3 {
		t.Errorf("handler called %d times, want MaxAttempts = 3", calls)
	}
	if n := len(sleeps.Delays()); n != 2 {
		t.Errorf("slept %d times, want 2 (no sleep after the last attempt)", n)
	}
	want := []DeadLetter{{Event: e, Attempts: 3, LastError: "ledger unavailable", FailedAt: testNow}}
	if got := dlq.List(); !reflect.DeepEqual(got, want) {
		t.Errorf("dead letters = %+v\nwant %+v", got, want)
	}
}

func TestM4_DispatchesByTypeAndSkipsUnknown(t *testing.T) {
	var got []string
	rec := func(name string) EventHandler {
		return func(_ context.Context, e Event) error {
			got = append(got, name+":"+e.ID)
			return nil
		}
	}
	w, _, dlq := newTestWorker(map[string]EventHandler{
		"payment.succeeded": rec("succeeded"),
		"refund.created":    rec("refund"),
	})
	ctx := context.Background()
	outcomes := []Outcome{
		w.Process(ctx, Event{ID: "evt_1", Type: "payment.succeeded"}),
		w.Process(ctx, Event{ID: "evt_2", Type: "refund.created"}),
		w.Process(ctx, Event{ID: "evt_3", Type: "customer.updated"}),
	}
	if want := []string{"succeeded:evt_1", "refund:evt_2"}; !reflect.DeepEqual(got, want) {
		t.Errorf("handlers saw %v, want %v", got, want)
	}
	if want := []Outcome{OutcomeHandled, OutcomeHandled, OutcomeSkipped}; !reflect.DeepEqual(outcomes, want) {
		t.Errorf("outcomes = %v, want %v: unknown types are skipped, not dead-lettered", outcomes, want)
	}
	if n := len(dlq.List()); n != 0 {
		t.Errorf("%d dead letters, want 0", n)
	}
}

func TestM4_MemoryQueue(t *testing.T) {
	ctx := context.Background()
	q := NewMemoryQueue(2)
	for _, id := range []string{"a", "b"} {
		if err := q.Enqueue(ctx, Event{ID: id}); err != nil {
			t.Fatalf("Enqueue(%s): %v", id, err)
		}
	}
	if err := q.Enqueue(ctx, Event{ID: "c"}); !errors.Is(err, ErrQueueFull) {
		t.Errorf("Enqueue on a full queue = %v, want ErrQueueFull (never block the HTTP handler)", err)
	}
	if q.Len() != 2 {
		t.Errorf("Len = %d, want 2", q.Len())
	}

	q.Close()
	q.Close() // closing twice must not panic
	if err := q.Enqueue(ctx, Event{ID: "d"}); !errors.Is(err, ErrQueueClosed) {
		t.Errorf("Enqueue after Close = %v, want ErrQueueClosed", err)
	}
	for _, want := range []string{"a", "b"} {
		e, err := q.Dequeue(ctx)
		if err != nil || e.ID != want {
			t.Errorf("Dequeue after Close = (%q, %v), want (%q, nil): drain what's left first", e.ID, err, want)
		}
	}
	if _, err := q.Dequeue(ctx); !errors.Is(err, ErrQueueClosed) {
		t.Errorf("Dequeue on a closed, empty queue = %v, want ErrQueueClosed", err)
	}

	empty := NewMemoryQueue(1)
	cctx, cancel := context.WithCancel(ctx)
	cancel()
	if _, err := empty.Dequeue(cctx); !errors.Is(err, context.Canceled) {
		t.Errorf("Dequeue with a cancelled context = %v, want context.Canceled", err)
	}
}

func TestM4_RunDrainsQueueUntilClosed(t *testing.T) {
	var got []string
	w, _, _ := newTestWorker(map[string]EventHandler{
		"payment.succeeded": func(_ context.Context, e Event) error { got = append(got, e.ID); return nil },
	})
	q := NewMemoryQueue(10)
	w.Queue = q
	for _, id := range []string{"evt_1", "evt_2", "evt_3"} {
		_ = q.Enqueue(context.Background(), Event{ID: id, Type: "payment.succeeded"})
	}
	q.Close()
	if err := w.Run(context.Background()); err != nil {
		t.Errorf("Run = %v, want nil once the queue is closed and drained", err)
	}
	if want := []string{"evt_1", "evt_2", "evt_3"}; !reflect.DeepEqual(got, want) {
		t.Errorf("processed %v, want %v", got, want)
	}
}

func TestM4_RunStopsWhenContextCancelled(t *testing.T) {
	w, _, _ := newTestWorker(nil)
	w.Queue = NewMemoryQueue(1)
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() { done <- w.Run(ctx) }()

	cancel()
	select {
	case err := <-done:
		if err != nil {
			t.Errorf("Run = %v, want nil: cancellation is a graceful stop, not an error", err)
		}
	case <-time.After(time.Second):
		t.Fatal("Run did not return within 1s of cancelling its context")
	}
}

func TestM4_ShutdownDuringBackoffDeadLetters(t *testing.T) {
	// The worker is waiting to retry when we shut down. The event must not
	// vanish: it goes to the dead-letter store with the attempts so far.
	called := make(chan struct{}, 10)
	w, _, dlq := newTestWorker(map[string]EventHandler{
		"payout.paid": func(context.Context, Event) error {
			called <- struct{}{}
			return errors.New("ledger unavailable")
		},
	})
	w.Sleep = func(ctx context.Context, d time.Duration) error {
		<-ctx.Done() // a long backoff, interrupted by shutdown
		return ctx.Err()
	}
	q := NewMemoryQueue(1)
	w.Queue = q
	_ = q.Enqueue(context.Background(), Event{ID: "evt_9", Type: "payout.paid"})

	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() { done <- w.Run(ctx) }()

	select {
	case <-called:
	case <-time.After(time.Second):
		t.Fatal("handler was never called")
	}
	cancel()
	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("Run did not return within 1s of cancel; Sleep must honour ctx")
	}
	got := dlq.List()
	if len(got) != 1 || got[0].Event.ID != "evt_9" || got[0].Attempts != 1 {
		t.Errorf("dead letters = %+v, want evt_9 with Attempts 1", got)
	}
}

func TestM4_ConcurrentWorkersProcessEachEventOnce(t *testing.T) {
	var mu sync.Mutex
	seen := map[string]int{}
	w, _, _ := newTestWorker(map[string]EventHandler{
		"payment.succeeded": func(_ context.Context, e Event) error {
			mu.Lock()
			defer mu.Unlock()
			seen[e.ID]++
			return nil
		},
	})
	q := NewMemoryQueue(200)
	w.Queue = q
	for i := 0; i < 200; i++ {
		_ = q.Enqueue(context.Background(), Event{ID: fmt.Sprintf("evt_%d", i), Type: "payment.succeeded"})
	}
	q.Close()

	var wg sync.WaitGroup
	for i := 0; i < 4; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if err := w.Run(context.Background()); err != nil {
				t.Errorf("Run = %v", err)
			}
		}()
	}
	wg.Wait()
	if len(seen) != 200 {
		t.Errorf("processed %d distinct events, want 200", len(seen))
	}
	for id, n := range seen {
		if n != 1 {
			t.Errorf("%s processed %d times, want 1", id, n)
		}
	}
}
