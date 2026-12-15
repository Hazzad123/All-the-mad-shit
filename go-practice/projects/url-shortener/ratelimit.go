package shortener

import (
	"net/http"
	"time"
)

// RateLimiter allows each client at most limit requests per fixed window.
// A client's window starts with its first request and lasts window; when it
// ends, the count resets.
type RateLimiter struct {
	// TODO: limit, window, the clock, per-client state, and a mutex.
}

// NewRateLimiter returns a limiter allowing limit requests per window per
// client. now is the clock; nil means time.Now (tests pass a fake).
func NewRateLimiter(limit int, window time.Duration, now func() time.Time) *RateLimiter {
	// TODO
	return &RateLimiter{}
}

// Allow records a request from key. It returns true if the request is
// allowed; otherwise false and how long until the client's window resets.
func (rl *RateLimiter) Allow(key string) (bool, time.Duration) {
	// TODO
	return true, 0
}

// ClientIP returns the client's IP for rate limiting: the first address in
// X-Forwarded-For if present (and not blank), otherwise the host part of
// r.RemoteAddr (or all of it, if it has no port).
func ClientIP(r *http.Request) string {
	// TODO: strings.Cut, strings.TrimSpace and net.SplitHostPort help here.
	return ""
}

// Middleware rejects requests over the limit with 429 Too Many Requests, a
// Retry-After header (whole seconds, rounded up, at least 1) and a JSON
// error body. Allowed requests go to next.
func (rl *RateLimiter) Middleware(next http.Handler) http.Handler {
	// TODO
	return next
}
