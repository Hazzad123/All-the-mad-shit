package signup

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"
)

func TestM3_SecondStartWithinIntervalIs429(t *testing.T) {
	tests := []struct {
		name       string
		after      time.Duration
		retryAfter string
	}{
		{"immediately", 0, "30"},
		{"after 10s", 10 * time.Second, "20"},
		{"after 29.5s rounds up", 29*time.Second + 500*time.Millisecond, "1"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			env := newTestEnv(t)
			env.startChallenge(t, "ana@juniper.health")
			env.clock.Advance(tt.after)

			rec := env.start(t, "ana@juniper.health")
			wantError(t, rec, http.StatusTooManyRequests)
			if got := rec.Header().Get("Retry-After"); got != tt.retryAfter {
				t.Errorf("Retry-After = %q, want %q (whole seconds until a new code is allowed, rounded up)", got, tt.retryAfter)
			}
			if n := len(env.mailer.Sent()); n != 1 {
				t.Errorf("mailer sent %d codes, want 1: a rate-limited request must not send another", n)
			}
		})
	}
}

func TestM3_StartAllowedAgainAfterInterval(t *testing.T) {
	env := newTestEnv(t)
	firstID, _ := env.startChallenge(t, "ana@juniper.health")
	env.clock.Advance(30 * time.Second)

	secondID, _ := env.startChallenge(t, "ana@juniper.health") // fails the test if not 200
	if secondID == firstID {
		t.Errorf("second start returned the same challengeId %q; it should create a new challenge", secondID)
	}
	if _, err := env.store.GetChallenge(context.Background(), secondID); err != nil {
		t.Errorf("new challenge %q not in store: %v", secondID, err)
	}

	// The window restarts from the second code.
	env.clock.Advance(5 * time.Second)
	wantError(t, env.start(t, "ana@juniper.health"), http.StatusTooManyRequests)
}

func TestM3_LimitIgnoresCaseAndWhitespace(t *testing.T) {
	env := newTestEnv(t)
	env.startChallenge(t, "Ana@Juniper.Health")
	rec := env.start(t, "  ana@juniper.health ")
	wantError(t, rec, http.StatusTooManyRequests)
}

func TestM3_DifferentEmailsAreIndependent(t *testing.T) {
	env := newTestEnv(t)
	env.startChallenge(t, "ana@juniper.health")
	env.startChallenge(t, "ben@juniper.health") // must be 200
}

func TestM3_ResendIntervalIsConfigurable(t *testing.T) {
	env := newTestEnv(t, func(c *Config, _ *Deps) { c.ResendInterval = 10 * time.Second })
	rec := env.start(t, "ana@juniper.health")
	var body startBody
	decodeBody(t, rec, &body)
	if body.ResendInSeconds == nil || *body.ResendInSeconds != 10 {
		t.Errorf(`"resendInSeconds" wrong in %s; want 10 when Config.ResendInterval is 10s`, rec.Body)
	}
	env.clock.Advance(5 * time.Second)
	rec = env.start(t, "ana@juniper.health")
	wantError(t, rec, http.StatusTooManyRequests)
	if got := rec.Header().Get("Retry-After"); got != "5" {
		t.Errorf("Retry-After = %q, want \"5\"", got)
	}
	env.clock.Advance(5 * time.Second)
	env.startChallenge(t, "ana@juniper.health")
}

func TestM3_RateLimitKeyIsHashOfLowercasedEmail(t *testing.T) {
	sum := sha256.Sum256([]byte("ana@juniper.health"))
	want := hex.EncodeToString(sum[:])
	for _, email := range []string{"ana@juniper.health", "Ana@Juniper.HEALTH"} {
		if got := RateLimitKey(email); got != want {
			t.Errorf("RateLimitKey(%q) = %q, want hex SHA-256 of the lowercased email (%q)", email, got, want)
		}
	}

	env := newTestEnv(t)
	env.startChallenge(t, "Ana@Juniper.Health")
	rl, err := env.store.GetRateLimit(context.Background(), want)
	if err != nil {
		t.Fatalf("no rate-limit record under RateLimitKey(email) after a start: %v", err)
	}
	if wantAt := testStart.Add(30 * time.Second); !rl.NextAllowedAt.Equal(wantAt) {
		t.Errorf("NextAllowedAt = %v, want %v (now + ResendInterval)", rl.NextAllowedAt, wantAt)
	}
}

func TestM3_MemoryStorePutRateLimitIsConditional(t *testing.T) {
	ctx := context.Background()
	s := NewMemoryStore()
	t0 := testStart

	if _, err := s.PutRateLimit(ctx, RateLimit{Key: "k", NextAllowedAt: t0.Add(30 * time.Second)}, t0); err != nil {
		t.Fatalf("first PutRateLimit = %v, want nil (no record yet)", err)
	}
	existing, err := s.PutRateLimit(ctx, RateLimit{Key: "k", NextAllowedAt: t0.Add(40 * time.Second)}, t0.Add(10*time.Second))
	if !errors.Is(err, ErrConditionFailed) {
		t.Fatalf("PutRateLimit before NextAllowedAt = %v, want ErrConditionFailed", err)
	}
	if !existing.NextAllowedAt.Equal(t0.Add(30 * time.Second)) {
		t.Errorf("on ErrConditionFailed, returned record NextAllowedAt = %v, want the existing %v", existing.NextAllowedAt, t0.Add(30*time.Second))
	}
	if _, err := s.PutRateLimit(ctx, RateLimit{Key: "k", NextAllowedAt: t0.Add(60 * time.Second)}, t0.Add(30*time.Second)); err != nil {
		t.Errorf("PutRateLimit at exactly NextAllowedAt = %v, want nil", err)
	}
	if _, err := s.GetRateLimit(ctx, "missing"); !errors.Is(err, ErrNotFound) {
		t.Errorf("GetRateLimit(missing) = %v, want ErrNotFound", err)
	}
}

func TestM3_ConcurrentStartsSendOneCode(t *testing.T) {
	// Ten taps on "Send code" at once. A read-then-write rate limit lets
	// several through; a conditional write lets exactly one through.
	env := newTestEnv(t)
	const n = 10
	statuses := make([]int, n)
	var wg sync.WaitGroup
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			req := httptest.NewRequest(http.MethodPost, "/v1/auth/code/start",
				strings.NewReader(`{"email":"ana@juniper.health","target":"juniper-android"}`))
			rec := httptest.NewRecorder()
			env.handler.ServeHTTP(rec, req)
			statuses[i] = rec.Code
		}(i)
	}
	wg.Wait()

	count := map[int]int{}
	for _, s := range statuses {
		count[s]++
	}
	if count[http.StatusOK] != 1 || count[http.StatusTooManyRequests] != n-1 {
		t.Errorf("statuses = %v, want exactly one 200 and %d x 429", count, n-1)
	}
	if got := len(env.mailer.Sent()); got != 1 {
		t.Errorf("mailer sent %d codes, want 1", got)
	}
}
