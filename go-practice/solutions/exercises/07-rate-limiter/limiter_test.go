package ratelimiter

import (
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

// fakeClock is a clock the test moves by hand. No sleeping needed.
type fakeClock struct {
	mu sync.Mutex
	t  time.Time
}

func newFakeClock() *fakeClock {
	return &fakeClock{t: time.Date(2026, 1, 5, 9, 0, 0, 0, time.UTC)}
}

func (c *fakeClock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.t
}

func (c *fakeClock) Advance(d time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.t = c.t.Add(d)
}

// step is one call to Allow in a scripted scenario.
type step struct {
	advance   time.Duration // move the clock forward first
	key       string
	wantOK    bool
	wantRetry time.Duration
}

func runSteps(t *testing.T, l *Limiter, clock *fakeClock, steps []step) {
	t.Helper()
	var elapsed time.Duration
	for i, s := range steps {
		clock.Advance(s.advance)
		elapsed += s.advance
		key := s.key
		if key == "" {
			key = "ann@example.com"
		}
		ok, retry := l.Allow(key)
		if ok != s.wantOK || retry != s.wantRetry {
			t.Errorf("step %d (t+%v, key %q): Allow = (%v, %v), want (%v, %v)",
				i+1, elapsed, key, ok, retry, s.wantOK, s.wantRetry)
		}
	}
}

func TestAllow_MinInterval(t *testing.T) {
	clock := newFakeClock()
	l := New(30*time.Second, 0, 0, clock.Now)
	runSteps(t, l, clock, []step{
		{0, "", true, 0},                                // first request is always allowed
		{0, "", false, 30 * time.Second},                // immediately again: wait 30s
		{10 * time.Second, "", false, 20 * time.Second}, // 10s later: 20s to go
		{20 * time.Second, "", true, 0},                 // exactly 30s after the first: allowed
		{29 * time.Second, "", false, time.Second},
		{time.Second, "", true, 0},
	})
}

func TestAllow_DeniedRequestsDontCount(t *testing.T) {
	clock := newFakeClock()
	l := New(30*time.Second, 0, 0, clock.Now)
	runSteps(t, l, clock, []step{
		{0, "", true, 0},
		{10 * time.Second, "", false, 20 * time.Second}, // denied: must not reset the 30s
		{20 * time.Second, "", true, 0},                 // 30s after the last *allowed* one
	})
}

func TestAllow_KeysAreIndependent(t *testing.T) {
	clock := newFakeClock()
	l := New(30*time.Second, 0, 0, clock.Now)
	runSteps(t, l, clock, []step{
		{0, "ann@example.com", true, 0},
		{0, "bo@example.com", true, 0}, // a different key has its own limit
		{0, "ann@example.com", false, 30 * time.Second},
		{0, "bo@example.com", false, 30 * time.Second},
	})
}

func TestAllow_SlidingWindow(t *testing.T) {
	clock := newFakeClock()
	l := New(0, 3, time.Hour, clock.Now)
	runSteps(t, l, clock, []step{
		{0, "", true, 0},                           // 09:00
		{time.Minute, "", true, 0},                 // 09:01
		{time.Minute, "", true, 0},                 // 09:02
		{time.Minute, "", false, 57 * time.Minute}, // 09:03, full until 09:00's leaves at 10:00
		{56 * time.Minute, "", false, time.Minute}, // 09:59
		{time.Minute, "", true, 0},                 // 10:00: the 09:00 request no longer counts
		{0, "", false, time.Minute},                // 10:00 again: full until 09:01's leaves at 10:01
	})
}

func TestAllow_BothRules(t *testing.T) {
	clock := newFakeClock()
	l := New(30*time.Second, 5, time.Hour, clock.Now)
	steps := []step{{0, "", true, 0}}
	for i := 0; i < 4; i++ {
		steps = append(steps, step{30 * time.Second, "", true, 0})
	}
	// Five allowed at 0s, 30s, 60s, 90s, 120s. At 150s the interval rule is
	// happy, but the window is full until 3600s.
	steps = append(steps,
		step{30 * time.Second, "", false, time.Hour - 150*time.Second},
		// At 150s+10s both rules apply; the longer wait wins.
		step{10 * time.Second, "", false, time.Hour - 160*time.Second},
	)
	runSteps(t, l, clock, steps)
}

func TestAllow_LongerWaitWins(t *testing.T) {
	clock := newFakeClock()
	l := New(10*time.Minute, 2, 15*time.Minute, clock.Now)
	runSteps(t, l, clock, []step{
		{0, "", true, 0},
		{10 * time.Minute, "", true, 0},
		// At 12m: interval says wait 8m (until 20m); window says wait 3m
		// (until 15m). Report the longer one, or the client retries too soon.
		{2 * time.Minute, "", false, 8 * time.Minute},
	})
}

func TestAllow_RulesOff(t *testing.T) {
	clock := newFakeClock()
	l := New(0, 0, 0, clock.Now)
	for i := 0; i < 100; i++ {
		if ok, retry := l.Allow("k"); !ok || retry != 0 {
			t.Fatalf("call %d: Allow = (%v, %v); with both rules off everything is allowed", i+1, ok, retry)
		}
	}
}

func TestAllow_Concurrent(t *testing.T) {
	clock := newFakeClock()
	l := New(0, 10, time.Minute, clock.Now)

	var allowed atomic.Int64
	var wg sync.WaitGroup
	for i := 0; i < 200; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if ok, _ := l.Allow("shared"); ok {
				allowed.Add(1)
			}
			l.Allow("other") // touch another key at the same time
		}()
	}
	wg.Wait()

	if got := allowed.Load(); got != 10 {
		t.Errorf("200 concurrent requests allowed %d times, want exactly 10; check and record under one lock", got)
	}
}
