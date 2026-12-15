package shortener

import (
	"net"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"
)

// RateLimiter allows each client at most limit requests per fixed window.
// A client's window starts with its first request and lasts window; when it
// ends, the count resets.
type RateLimiter struct {
	mu      sync.Mutex
	limit   int
	window  time.Duration
	now     func() time.Time
	clients map[string]*clientWindow
}

type clientWindow struct {
	start time.Time
	count int
}

// NewRateLimiter returns a limiter allowing limit requests per window per
// client. now is the clock; nil means time.Now (tests pass a fake).
func NewRateLimiter(limit int, window time.Duration, now func() time.Time) *RateLimiter {
	if now == nil {
		now = time.Now
	}
	return &RateLimiter{limit: limit, window: window, now: now, clients: make(map[string]*clientWindow)}
}

// Allow records a request from key. It returns true if the request is
// allowed; otherwise false and how long until the client's window resets.
func (rl *RateLimiter) Allow(key string) (bool, time.Duration) {
	rl.mu.Lock()
	defer rl.mu.Unlock()
	now := rl.now()
	cw, ok := rl.clients[key]
	if !ok || !now.Before(cw.start.Add(rl.window)) {
		// First request, or the old window has ended: start a new one.
		cw = &clientWindow{start: now}
		rl.clients[key] = cw
	}
	if cw.count < rl.limit {
		cw.count++
		return true, 0
	}
	return false, cw.start.Add(rl.window).Sub(now)
}

// ClientIP returns the client's IP for rate limiting: the first address in
// X-Forwarded-For if present, otherwise the host part of r.RemoteAddr.
//
// Only trust X-Forwarded-For when your service sits behind a proxy that sets
// it; otherwise any client can send a fake one to dodge the limit.
func ClientIP(r *http.Request) string {
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		first, _, _ := strings.Cut(xff, ",")
		if ip := strings.TrimSpace(first); ip != "" {
			return ip
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr // no port, use it as-is
	}
	return host
}

// Middleware rejects requests over the limit with 429 Too Many Requests, a
// Retry-After header (whole seconds, rounded up) and a JSON error body.
func (rl *RateLimiter) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ok, wait := rl.Allow(ClientIP(r))
		if !ok {
			// Round up: telling a client "0" or too early just earns
			// another 429.
			secs := int64((wait + time.Second - 1) / time.Second)
			if secs < 1 {
				secs = 1
			}
			w.Header().Set("Retry-After", strconv.FormatInt(secs, 10))
			writeJSON(w, http.StatusTooManyRequests, errorResponse{"too many requests, try again later"})
			return
		}
		next.ServeHTTP(w, r)
	})
}
