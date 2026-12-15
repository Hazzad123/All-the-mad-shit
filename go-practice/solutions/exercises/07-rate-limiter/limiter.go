// Package ratelimiter limits how often each key (a user, an email address,
// an IP) may do something.
package ratelimiter

import (
	"sync"
	"time"
)

// Limiter enforces two rules per key:
//
//   - minInterval: at least this long between two allowed requests
//     (e.g. "you can resend a code every 30 seconds");
//   - maxPerWindow: at most this many allowed requests in any sliding window
//     of length window (e.g. "at most 5 codes per hour").
//
// Denied requests don't count towards either rule. A zero minInterval, or a
// maxPerWindow <= 0, switches that rule off.
//
// A Limiter is safe for concurrent use.
type Limiter struct {
	minInterval  time.Duration
	maxPerWindow int
	window       time.Duration
	now          func() time.Time

	mu      sync.Mutex             // guards history
	history map[string][]time.Time // allowed request times per key, oldest first
}

// New returns a Limiter. now is the clock (pass time.Now in production and a
// fake in tests); if nil, time.Now is used.
func New(minInterval time.Duration, maxPerWindow int, window time.Duration, now func() time.Time) *Limiter {
	if now == nil {
		now = time.Now
	}
	return &Limiter{
		minInterval:  minInterval,
		maxPerWindow: maxPerWindow,
		window:       window,
		now:          now,
		history:      make(map[string][]time.Time),
	}
}

// Allow reports whether a request for key may go ahead now. If not,
// retryAfter says how long until it would be allowed; if ok, retryAfter is 0.
func (l *Limiter) Allow(key string) (ok bool, retryAfter time.Duration) {
	// The whole check-then-record must happen under one lock. If we unlocked
	// between "is there room?" and "record it", two goroutines could both see
	// room for the last slot and both be allowed.
	l.mu.Lock()
	defer l.mu.Unlock()

	now := l.now()
	times := l.history[key]

	// Drop requests that have left the window. A request at t stops counting
	// at exactly t+window.
	if l.maxPerWindow > 0 {
		cutoff := now.Add(-l.window)
		i := 0
		for i < len(times) && !times[i].After(cutoff) {
			i++
		}
		times = times[i:]
	}

	var wait time.Duration
	if l.minInterval > 0 && len(times) > 0 {
		if next := times[len(times)-1].Add(l.minInterval); now.Before(next) {
			wait = next.Sub(now)
		}
	}
	if l.maxPerWindow > 0 && len(times) >= l.maxPerWindow {
		// The oldest request in the window is the next to leave it.
		if w := times[0].Add(l.window).Sub(now); w > wait {
			wait = w
		}
	}
	if wait > 0 {
		l.history[key] = times
		return false, wait
	}

	times = append(times, now)
	// With no window rule we only ever need the latest time.
	if l.maxPerWindow <= 0 {
		times = times[len(times)-1:]
	}
	l.history[key] = times
	return true, 0
}
