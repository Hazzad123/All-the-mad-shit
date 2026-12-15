package shortener

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

// fakeClock is a clock the test moves by hand.
type fakeClock struct{ t time.Time }

func (c *fakeClock) Now() time.Time          { return c.t }
func (c *fakeClock) Advance(d time.Duration) { c.t = c.t.Add(d) }

func newFakeClock() *fakeClock {
	return &fakeClock{t: time.Date(2026, 1, 4, 10, 0, 0, 0, time.UTC)}
}

func TestM5_ClientIP(t *testing.T) {
	tests := []struct {
		name       string
		remoteAddr string
		xff        string
		want       string
	}{
		{"remote addr with port", "192.0.2.1:54321", "", "192.0.2.1"},
		{"ipv6 remote addr", "[2001:db8::1]:443", "", "2001:db8::1"},
		{"remote addr without port", "192.0.2.9", "", "192.0.2.9"},
		{"x-forwarded-for wins", "10.0.0.1:80", "203.0.113.7", "203.0.113.7"},
		{"first x-forwarded-for entry is the client", "10.0.0.1:80", "203.0.113.7, 10.0.0.2, 10.0.0.3", "203.0.113.7"},
		{"blank x-forwarded-for is ignored", "192.0.2.1:1", " ", "192.0.2.1"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r := httptest.NewRequest("GET", "/", nil)
			r.RemoteAddr = tt.remoteAddr
			if tt.xff != "" {
				r.Header.Set("X-Forwarded-For", tt.xff)
			}
			if got := ClientIP(r); got != tt.want {
				t.Errorf("ClientIP(RemoteAddr=%q, X-Forwarded-For=%q) = %q, want %q", tt.remoteAddr, tt.xff, got, tt.want)
			}
		})
	}
}

func TestM5_Allow(t *testing.T) {
	clock := newFakeClock()
	rl := NewRateLimiter(2, time.Minute, clock.Now)

	steps := []struct {
		advance   time.Duration
		key       string
		wantOK    bool
		wantRetry time.Duration
		why       string
	}{
		{0, "a", true, 0, "first request"},
		{10 * time.Second, "a", true, 0, "second request is within the limit of 2"},
		{0, "a", false, 50 * time.Second, "third request in the window is over the limit; window started at 0s so it resets at 60s"},
		{0, "b", true, 0, "a different client has its own limit"},
		{30 * time.Second, "a", false, 20 * time.Second, "still inside a's window (40s of 60s)"},
		{20 * time.Second, "a", true, 0, "exactly 60s later the window has ended and a new one starts"},
		{0, "a", true, 0, "second request in the new window"},
		{0, "a", false, time.Minute, "over the limit again, with a full minute to wait"},
	}
	for i, s := range steps {
		clock.Advance(s.advance)
		ok, retry := rl.Allow(s.key)
		if ok != s.wantOK || retry != s.wantRetry {
			t.Errorf("step %d (%s): Allow(%q) = (%v, %v), want (%v, %v)", i, s.why, s.key, ok, retry, s.wantOK, s.wantRetry)
		}
	}
}

func TestM5_Middleware(t *testing.T) {
	clock := newFakeClock()
	rl := NewRateLimiter(2, time.Minute, clock.Now)
	calls := 0
	h := rl.Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		w.WriteHeader(http.StatusTeapot)
	}))
	send := func(remote, xff string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("GET", "/x", nil)
		r.RemoteAddr = remote
		if xff != "" {
			r.Header.Set("X-Forwarded-For", xff)
		}
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, r)
		return rec
	}

	for i := 1; i <= 2; i++ {
		if rec := send("192.0.2.1:1000", ""); rec.Code != http.StatusTeapot {
			t.Fatalf("request %d: status = %d, want the wrapped handler's 418", i, rec.Code)
		}
	}
	clock.Advance(29*time.Second + 500*time.Millisecond)
	rec := send("192.0.2.1:2000", "") // new port, same client
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("third request: status = %d, want 429", rec.Code)
	}
	if got := rec.Header().Get("Retry-After"); got != "31" {
		t.Errorf("Retry-After = %q, want \"31\" (30.5s left, rounded up to whole seconds)", got)
	}
	var body struct {
		Error string `json:"error"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil || body.Error == "" {
		t.Errorf("429 body = %s; want a JSON error", rec.Body)
	}
	if calls != 2 {
		t.Errorf("wrapped handler called %d times, want 2: rejected requests must not reach it", calls)
	}

	if rec := send("192.0.2.1:1000", "198.51.100.5"); rec.Code != http.StatusTeapot {
		t.Errorf("request with X-Forwarded-For 198.51.100.5: status = %d; it's a different client so it should be allowed", rec.Code)
	}

	clock.Advance(31 * time.Second)
	if rec := send("192.0.2.1:1000", ""); rec.Code != http.StatusTeapot {
		t.Errorf("after the window reset: status = %d, want 418", rec.Code)
	}
}

func TestM5_RetryAfterIsAtLeastOne(t *testing.T) {
	clock := newFakeClock()
	rl := NewRateLimiter(1, time.Second, clock.Now)
	h := rl.Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {}))
	r := httptest.NewRequest("GET", "/", nil)
	h.ServeHTTP(httptest.NewRecorder(), r)
	clock.Advance(999 * time.Millisecond)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, r)
	if rec.Code != http.StatusTooManyRequests || rec.Header().Get("Retry-After") != "1" {
		t.Errorf("status %d, Retry-After %q; want 429 with Retry-After \"1\" (never 0)", rec.Code, rec.Header().Get("Retry-After"))
	}
}

func TestM5_FullStack(t *testing.T) {
	clock := newFakeClock()
	h, _ := newTestAPI(t)
	h = NewRateLimiter(3, time.Minute, clock.Now).Middleware(h)
	codes := []int{}
	for i := 0; i < 4; i++ {
		codes = append(codes, do(t, h, "POST", "/v1/links", `{"url": "https://example.com"}`).Code)
	}
	want := []int{201, 201, 201, 429}
	for i := range want {
		if codes[i] != want[i] {
			t.Fatalf("statuses = %v, want %v (limit 3 per minute in front of the API)", codes, want)
		}
	}
}
