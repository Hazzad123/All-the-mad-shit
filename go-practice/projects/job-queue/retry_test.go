package jobs

import (
	"context"
	"errors"
	"fmt"
	"io"
	"reflect"
	"sync"
	"testing"
	"time"
)

// fakeSleeper records requested sleeps and returns immediately.
type fakeSleeper struct {
	mu     sync.Mutex
	sleeps []time.Duration
}

func (s *fakeSleeper) Sleep(ctx context.Context, d time.Duration) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.sleeps = append(s.sleeps, d)
	return nil
}

func (s *fakeSleeper) Sleeps() []time.Duration {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]time.Duration(nil), s.sleeps...)
}

func half() float64 { return 0.5 }

const ms = time.Millisecond

func TestM2_Backoff(t *testing.T) {
	tests := []struct {
		attempt int
		base    time.Duration
		max     time.Duration
		r       float64
		want    time.Duration
		why     string
	}{
		{1, 100 * ms, 10 * time.Second, 0, 50 * ms, "attempt 1: delay is base (100ms); r=0 gives the fixed half"},
		{1, 100 * ms, 10 * time.Second, 0.5, 75 * ms, "half of 100ms fixed + 0.5 of the other half"},
		{2, 100 * ms, 10 * time.Second, 0.5, 150 * ms, "attempt 2 doubles to 200ms"},
		{3, 100 * ms, 10 * time.Second, 0.5, 300 * ms, "attempt 3 doubles again to 400ms"},
		{4, 100 * ms, 10 * time.Second, 0, 400 * ms, "attempt 4: 800ms, r=0 gives 400ms"},
		{3, 1 * time.Second, 2 * time.Second, 0.5, 1500 * ms, "4s is capped at max (2s)"},
		{60, 100 * ms, 10 * time.Second, 0, 5 * time.Second, "huge attempt numbers must not overflow; capped at 10s"},
	}
	for _, tt := range tests {
		got := Backoff(tt.attempt, tt.base, tt.max, tt.r)
		if got != tt.want {
			t.Errorf("Backoff(%d, %v, %v, %v) = %v, want %v (%s)", tt.attempt, tt.base, tt.max, tt.r, got, tt.want, tt.why)
		}
	}
}

func TestM2_PermanentErrors(t *testing.T) {
	inner := io.ErrUnexpectedEOF
	perm := Permanent(inner)
	tests := []struct {
		name string
		err  error
		want bool
	}{
		{"permanent", perm, true},
		{"wrapped permanent", fmt.Errorf("charging card: %w", perm), true},
		{"plain error", errors.New("timeout"), false},
		{"nil", nil, false},
	}
	for _, tt := range tests {
		if got := IsPermanent(tt.err); got != tt.want {
			t.Errorf("IsPermanent(%s) = %v, want %v", tt.name, got, tt.want)
		}
	}
	if !errors.Is(perm, inner) {
		t.Error("errors.Is(Permanent(err), err) = false; PermanentError needs an Unwrap method")
	}
	var pe *PermanentError
	if !errors.As(perm, &pe) || pe.Err != inner {
		t.Error("errors.As(Permanent(err), &pe) should find a *PermanentError holding err")
	}
	if Permanent(nil) != nil {
		t.Error("Permanent(nil) should be nil, so `return Permanent(err)` is safe when err is nil")
	}
}

// runOne runs a single job on a fresh queue and returns its result.
func runOne(t *testing.T, cfg Config, run func(ctx context.Context) error) Result {
	t.Helper()
	q := New(cfg)
	if err := q.Submit(Job{ID: "job", Run: run}); err != nil {
		t.Fatalf("Submit: %v", err)
	}
	q.Start(context.Background())
	q.Close()
	results := collect(t, q)
	if len(results) != 1 {
		t.Fatalf("got %d results, want 1", len(results))
	}
	return results[0]
}

func TestM2_RetriesUntilSuccess(t *testing.T) {
	sl := &fakeSleeper{}
	calls := 0
	r := runOne(t, Config{MaxAttempts: 5, BaseDelay: 100 * ms, Sleep: sl.Sleep, Rand: half}, func(ctx context.Context) error {
		calls++
		if calls < 3 {
			return errors.New("503 from the email service")
		}
		return nil
	})
	if r.Err != nil || r.Attempts != 3 {
		t.Errorf("result = {Err: %v, Attempts: %d}, want success on attempt 3", r.Err, r.Attempts)
	}
	if want := []time.Duration{75 * ms, 150 * ms}; !reflect.DeepEqual(sl.Sleeps(), want) {
		t.Errorf("slept %v, want %v (Backoff(1) then Backoff(2) with Rand=0.5)", sl.Sleeps(), want)
	}
}

func TestM2_GivesUpAfterMaxAttempts(t *testing.T) {
	sl := &fakeSleeper{}
	calls := 0
	r := runOne(t, Config{MaxAttempts: 4, BaseDelay: 100 * ms, Sleep: sl.Sleep, Rand: half}, func(ctx context.Context) error {
		calls++
		return fmt.Errorf("attempt %d failed", calls)
	})
	if r.Attempts != 4 || calls != 4 {
		t.Errorf("Attempts = %d, calls = %d; want 4 and 4 (MaxAttempts)", r.Attempts, calls)
	}
	if r.Err == nil || r.Err.Error() != "attempt 4 failed" {
		t.Errorf("Err = %v, want the last error (\"attempt 4 failed\")", r.Err)
	}
	if want := []time.Duration{75 * ms, 150 * ms, 300 * ms}; !reflect.DeepEqual(sl.Sleeps(), want) {
		t.Errorf("slept %v, want %v (no sleep after the final attempt)", sl.Sleeps(), want)
	}
}

func TestM2_PermanentErrorsAreNotRetried(t *testing.T) {
	sl := &fakeSleeper{}
	r := runOne(t, Config{MaxAttempts: 5, Sleep: sl.Sleep, Rand: half}, func(ctx context.Context) error {
		return fmt.Errorf("validating payload: %w", Permanent(errors.New("missing customer id")))
	})
	if r.Attempts != 1 {
		t.Errorf("Attempts = %d, want 1: retrying a permanent error just wastes time", r.Attempts)
	}
	if !IsPermanent(r.Err) {
		t.Errorf("Err = %v; want the permanent error kept (wrapped is fine)", r.Err)
	}
	if len(sl.Sleeps()) != 0 {
		t.Errorf("slept %v; want no sleeps", sl.Sleeps())
	}
}

func TestM2_DelaysAreCapped(t *testing.T) {
	sl := &fakeSleeper{}
	runOne(t, Config{MaxAttempts: 4, BaseDelay: time.Second, MaxDelay: 2 * time.Second, Sleep: sl.Sleep, Rand: half},
		func(ctx context.Context) error { return errors.New("down") })
	want := []time.Duration{750 * ms, 1500 * ms, 1500 * ms}
	if !reflect.DeepEqual(sl.Sleeps(), want) {
		t.Errorf("slept %v, want %v (MaxDelay caps the delay before jitter)", sl.Sleeps(), want)
	}
}
