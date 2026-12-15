package workerpool

import (
	"context"
	"errors"
	"fmt"
	"runtime"
	"slices"
	"sync/atomic"
	"testing"
	"time"
)

var errBoom = errors.New("boom")

func square(_ context.Context, n int) (int, error) { return n * n, nil }

func seq(n int) []int {
	s := make([]int, n)
	for i := range s {
		s[i] = i
	}
	return s
}

func TestProcess_ResultsInInputOrder(t *testing.T) {
	inputs := seq(20)
	// Later inputs finish first, so a pool that appends results as they
	// arrive will get the order wrong.
	fn := func(_ context.Context, n int) (int, error) {
		time.Sleep(time.Duration(20-n) * time.Millisecond / 4)
		return n * n, nil
	}

	got, err := Process(context.Background(), inputs, 4, fn)
	if err != nil {
		t.Fatalf("Process returned %v, want nil", err)
	}
	want := make([]int, len(inputs))
	for i, n := range inputs {
		want[i] = n * n
	}
	if !slices.Equal(got, want) {
		t.Errorf("results out of order or wrong:\n got: %v\nwant: %v\n(write each result to results[i], don't append in arrival order)", got, want)
	}
}

func TestProcess_EmptyInputs(t *testing.T) {
	got, err := Process(context.Background(), nil, 3, square)
	if err != nil {
		t.Fatalf("Process(nil inputs) returned %v, want nil", err)
	}
	if len(got) != 0 {
		t.Errorf("Process(nil inputs) = %v, want empty", got)
	}
}

func TestProcess_InvalidWorkers(t *testing.T) {
	for _, w := range []int{0, -1} {
		if _, err := Process(context.Background(), seq(3), w, square); err == nil {
			t.Errorf("Process with workers=%d returned nil error; at least 1 worker is needed", w)
		}
	}
}

func TestProcess_ConcurrencyLimit(t *testing.T) {
	tests := []struct {
		workers int
		inputs  int
	}{
		{workers: 1, inputs: 10},
		{workers: 3, inputs: 30},
		{workers: 8, inputs: 40},
		{workers: 10, inputs: 4}, // more workers than inputs
	}

	for _, tt := range tests {
		t.Run(fmt.Sprintf("%d workers, %d inputs", tt.workers, tt.inputs), func(t *testing.T) {
			var inFlight, maxSeen atomic.Int64
			fn := func(_ context.Context, n int) (int, error) {
				cur := inFlight.Add(1)
				defer inFlight.Add(-1)
				for {
					old := maxSeen.Load()
					if cur <= old || maxSeen.CompareAndSwap(old, cur) {
						break
					}
				}
				time.Sleep(3 * time.Millisecond)
				return n, nil
			}

			if _, err := Process(context.Background(), seq(tt.inputs), tt.workers, fn); err != nil {
				t.Fatalf("Process returned %v", err)
			}
			limit := min(tt.workers, tt.inputs)
			if got := maxSeen.Load(); got > int64(tt.workers) {
				t.Errorf("workers=%d: saw %d calls running at once; never run more than workers at a time", tt.workers, got)
			}
			if tt.workers > 1 && maxSeen.Load() < 2 {
				t.Errorf("workers=%d: calls never overlapped (max in flight %d); the work should run concurrently, up to %d at once",
					tt.workers, maxSeen.Load(), limit)
			}
		})
	}
}

func TestProcess_StopsOnFirstError(t *testing.T) {
	var calls atomic.Int64
	fn := func(ctx context.Context, n int) (int, error) {
		calls.Add(1)
		if n == 3 {
			return 0, errBoom
		}
		time.Sleep(time.Millisecond)
		return n, nil
	}

	got, err := Process(context.Background(), seq(200), 2, fn)
	if !errors.Is(err, errBoom) {
		t.Fatalf("Process returned error %v, want one wrapping errBoom", err)
	}
	if got != nil {
		t.Errorf("Process returned results %v alongside an error; return nil results on failure", got)
	}
	if c := calls.Load(); c > 20 {
		t.Errorf("fn was called %d times out of 200 after input 3 failed; stop handing out work after the first error", c)
	}
}

func TestProcess_CancelsOtherCallsOnError(t *testing.T) {
	// Input 0 fails at once. Every other call blocks until its context is
	// cancelled. If Process doesn't cancel them, they give up after a
	// second and report errNotCancelled.
	errNotCancelled := errors.New("context was never cancelled")
	fn := func(ctx context.Context, n int) (int, error) {
		if n == 0 {
			return 0, errBoom
		}
		select {
		case <-ctx.Done():
			return 0, ctx.Err()
		case <-time.After(time.Second):
			return 0, errNotCancelled
		}
	}

	start := time.Now()
	_, err := Process(context.Background(), seq(10), 5, fn)
	if !errors.Is(err, errBoom) {
		t.Errorf("Process returned %v, want the first error (errBoom), not a later one", err)
	}
	if elapsed := time.Since(start); elapsed > 500*time.Millisecond {
		t.Errorf("Process took %v; after the first error, cancel the context you pass to fn so other calls stop quickly", elapsed)
	}
}

func TestProcess_ContextCancelled(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	var calls atomic.Int64
	fn := func(ctx context.Context, n int) (int, error) {
		calls.Add(1)
		if n == 5 {
			cancel() // the caller gives up part-way through
		}
		if err := ctx.Err(); err != nil {
			return 0, err
		}
		return n, nil
	}

	got, err := Process(ctx, seq(200), 2, fn)
	if !errors.Is(err, context.Canceled) {
		t.Errorf("Process returned %v, want an error wrapping context.Canceled", err)
	}
	if got != nil {
		t.Errorf("Process returned results %v after cancellation, want nil", got)
	}
	if c := calls.Load(); c > 20 {
		t.Errorf("fn was called %d times after the context was cancelled at input 5; stop starting new work", c)
	}
}

func TestProcess_AlreadyCancelled(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()

	var calls atomic.Int64
	_, err := Process(ctx, seq(10), 3, func(_ context.Context, n int) (int, error) {
		calls.Add(1)
		return n, nil
	})
	if !errors.Is(err, context.Canceled) {
		t.Errorf("Process with a cancelled context returned %v, want context.Canceled", err)
	}
	if c := calls.Load(); c != 0 {
		t.Errorf("fn was called %d times with an already-cancelled context; check ctx.Err() before starting each item", c)
	}
}

func TestProcess_NoGoroutineLeaks(t *testing.T) {
	before := runtime.NumGoroutine()

	for i := 0; i < 20; i++ {
		_, _ = Process(context.Background(), seq(50), 4, square)
		_, _ = Process(context.Background(), seq(50), 4, func(_ context.Context, n int) (int, error) {
			if n == 10 {
				return 0, errBoom
			}
			return n, nil
		})
	}

	// Goroutines can take a moment to be counted as finished, so poll briefly.
	deadline := time.Now().Add(time.Second)
	for runtime.NumGoroutine() > before && time.Now().Before(deadline) {
		time.Sleep(5 * time.Millisecond)
	}
	if after := runtime.NumGoroutine(); after > before {
		t.Errorf("goroutines before: %d, after: %d; Process must wait (sync.WaitGroup) for every goroutine it starts, even on error",
			before, after)
	}
}
