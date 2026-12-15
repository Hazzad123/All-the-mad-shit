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
	// TODO: default now to time.Now, store the settings and make the map.
	return &Limiter{}
}

// Allow reports whether a request for key may go ahead now. If not,
// retryAfter says how long until it would be allowed; if ok, retryAfter is 0.
func (l *Limiter) Allow(key string) (ok bool, retryAfter time.Duration) {
	// TODO: under the mutex: drop times that have left the window, work out
	// how long each rule says to wait, and either deny with the longer wait
	// or record now and allow.
	return false, 0
}
