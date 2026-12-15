package signup

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"
)

// wrongCode returns a 6-digit code that is not code.
func wrongCode(code string) string {
	if code == "000000" {
		return "000001"
	}
	return "000000"
}

func TestM4_CorrectCodeReturnsProspectToken(t *testing.T) {
	env := newTestEnv(t)
	id, code := env.startChallenge(t, "ana@juniper.health")

	rec := env.verify(t, id, code)
	if rec.Code != http.StatusOK {
		t.Fatalf("verify with the mailed code: status %d, want 200 (body %s)", rec.Code, rec.Body)
	}
	var body struct {
		Type  string `json:"type"`
		Token string `json:"token"`
	}
	decodeBody(t, rec, &body)
	if body.Type != "prospect" {
		t.Errorf(`"type" = %q, want "prospect" (this person has no account yet)`, body.Type)
	}
	if body.Token == "" {
		t.Errorf(`response %s has no "token"`, rec.Body)
	}
}

func TestM4_WrongCodeIs400AndCountsAnAttempt(t *testing.T) {
	env := newTestEnv(t)
	id, code := env.startChallenge(t, "ana@juniper.health")

	wantError(t, env.verify(t, id, wrongCode(code)), http.StatusBadRequest)

	ch, err := env.store.GetChallenge(context.Background(), id)
	if err != nil {
		t.Fatalf("challenge disappeared after a wrong code: %v; keep it so the user can try again", err)
	}
	if ch.Attempts != 1 {
		t.Errorf("Attempts = %d after one wrong code, want 1", ch.Attempts)
	}
	// The right code still works afterwards.
	if rec := env.verify(t, id, code); rec.Code != http.StatusOK {
		t.Errorf("correct code after one wrong one: status %d, want 200", rec.Code)
	}
}

func TestM4_UnknownOrExpiredChallengeIs400(t *testing.T) {
	t.Run("unknown id", func(t *testing.T) {
		env := newTestEnv(t)
		wantError(t, env.verify(t, "does-not-exist", "123456"), http.StatusBadRequest)
	})
	t.Run("one second before expiry still works", func(t *testing.T) {
		env := newTestEnv(t)
		id, code := env.startChallenge(t, "ana@juniper.health")
		env.clock.Advance(15*time.Minute - time.Second)
		if rec := env.verify(t, id, code); rec.Code != http.StatusOK {
			t.Errorf("status %d, want 200: the code is valid until created + 15m", rec.Code)
		}
	})
	t.Run("at expiry", func(t *testing.T) {
		env := newTestEnv(t)
		id, code := env.startChallenge(t, "ana@juniper.health")
		env.clock.Advance(15 * time.Minute)
		wantError(t, env.verify(t, id, code), http.StatusBadRequest)
	})
	t.Run("long after expiry", func(t *testing.T) {
		env := newTestEnv(t)
		id, code := env.startChallenge(t, "ana@juniper.health")
		env.clock.Advance(3 * time.Hour)
		wantError(t, env.verify(t, id, code), http.StatusBadRequest)
	})
}

func TestM4_BadVerifyRequestIs400(t *testing.T) {
	for name, body := range map[string]string{
		"malformed JSON":    `{"challengeId":`,
		"missing code":      `{"challengeId":"abc"}`,
		"missing challenge": `{"code":"123456"}`,
		"empty object":      `{}`,
	} {
		t.Run(name, func(t *testing.T) {
			env := newTestEnv(t)
			wantError(t, env.do(http.MethodPost, "/v1/auth/code/verify", body), http.StatusBadRequest)
		})
	}
}

func TestM4_SixthAttemptIs429(t *testing.T) {
	env := newTestEnv(t)
	id, code := env.startChallenge(t, "ana@juniper.health")
	for i := 1; i <= 5; i++ {
		rec := env.verify(t, id, wrongCode(code))
		if rec.Code != http.StatusBadRequest {
			t.Fatalf("wrong attempt %d: status %d, want 400 (5 attempts are allowed)", i, rec.Code)
		}
	}
	// Even the right code is refused now: otherwise an attacker just keeps guessing.
	wantError(t, env.verify(t, id, code), http.StatusTooManyRequests)
}

func TestM4_MaxAttemptsIsConfigurable(t *testing.T) {
	env := newTestEnv(t, func(c *Config, _ *Deps) { c.MaxAttempts = 2 })
	id, code := env.startChallenge(t, "ana@juniper.health")
	env.verify(t, id, wrongCode(code))
	env.verify(t, id, wrongCode(code))
	wantError(t, env.verify(t, id, code), http.StatusTooManyRequests)
}

func TestM4_CodeIsSingleUse(t *testing.T) {
	env := newTestEnv(t)
	id, code := env.startChallenge(t, "ana@juniper.health")
	if rec := env.verify(t, id, code); rec.Code != http.StatusOK {
		t.Fatalf("first verify: status %d, want 200", rec.Code)
	}
	wantError(t, env.verify(t, id, code), http.StatusBadRequest)
}

func TestM4_MemoryStoreConditionalUpdates(t *testing.T) {
	ctx := context.Background()
	s := NewMemoryStore()
	if _, err := s.IncrementAttempts(ctx, "missing", 5); !errors.Is(err, ErrNotFound) {
		t.Errorf("IncrementAttempts(missing) = %v, want ErrNotFound", err)
	}
	if err := s.DeleteChallenge(ctx, "missing"); !errors.Is(err, ErrNotFound) {
		t.Errorf("DeleteChallenge(missing) = %v, want ErrNotFound", err)
	}
	if err := s.CreateChallenge(ctx, Challenge{ID: "c1"}); err != nil {
		t.Fatalf("CreateChallenge = %v", err)
	}
	if err := s.CreateChallenge(ctx, Challenge{ID: "c1"}); !errors.Is(err, ErrConditionFailed) {
		t.Errorf("CreateChallenge with an existing id = %v, want ErrConditionFailed (never overwrite)", err)
	}
	for want := 1; want <= 2; want++ {
		ch, err := s.IncrementAttempts(ctx, "c1", 2)
		if err != nil || ch.Attempts != want {
			t.Fatalf("IncrementAttempts #%d = (%d, %v), want (%d, nil)", want, ch.Attempts, err, want)
		}
	}
	if _, err := s.IncrementAttempts(ctx, "c1", 2); !errors.Is(err, ErrConditionFailed) {
		t.Errorf("IncrementAttempts at max = %v, want ErrConditionFailed", err)
	}
	if ch, _ := s.GetChallenge(ctx, "c1"); ch.Attempts != 2 {
		t.Errorf("Attempts = %d after a failed increment, want 2 (a failed condition writes nothing)", ch.Attempts)
	}
	if err := s.DeleteChallenge(ctx, "c1"); err != nil {
		t.Errorf("DeleteChallenge = %v", err)
	}
	if _, err := s.GetChallenge(ctx, "c1"); !errors.Is(err, ErrNotFound) {
		t.Errorf("GetChallenge after delete = %v, want ErrNotFound", err)
	}
}

// verifyConcurrently fires n verifies at once and counts the statuses.
func verifyConcurrently(env *testEnv, n int, id, code string) map[int]int {
	body := `{"challengeId":"` + id + `","code":"` + code + `"}`
	statuses := make([]int, n)
	var wg sync.WaitGroup
	start := make(chan struct{})
	for i := 0; i < n; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			<-start // line everyone up, then go
			req := httptest.NewRequest(http.MethodPost, "/v1/auth/code/verify", strings.NewReader(body))
			rec := httptest.NewRecorder()
			env.handler.ServeHTTP(rec, req)
			statuses[i] = rec.Code
		}(i)
	}
	close(start)
	wg.Wait()
	count := map[int]int{}
	for _, s := range statuses {
		count[s]++
	}
	return count
}

func TestM4_ConcurrentWrongGuessesAreAllCounted(t *testing.T) {
	// An attacker sends 20 guesses at once. Exactly 5 may be checked.
	env := newTestEnv(t)
	id, code := env.startChallenge(t, "ana@juniper.health")

	count := verifyConcurrently(env, 20, id, wrongCode(code))
	if count[http.StatusBadRequest] != 5 || count[http.StatusTooManyRequests] != 15 {
		t.Errorf("statuses = %v, want 5 x 400 and 15 x 429: increment attempts atomically *before* checking the code", count)
	}
	ch, err := env.store.GetChallenge(context.Background(), id)
	if err != nil {
		t.Fatalf("GetChallenge: %v", err)
	}
	if ch.Attempts != 5 {
		t.Errorf("Attempts = %d, want 5", ch.Attempts)
	}
}

func TestM4_ConcurrentCorrectCodesSucceedOnce(t *testing.T) {
	// The same code submitted 10 times at once must mint exactly one token.
	env := newTestEnv(t)
	id, code := env.startChallenge(t, "ana@juniper.health")

	count := verifyConcurrently(env, 10, id, code)
	if count[http.StatusOK] != 1 {
		t.Errorf("statuses = %v, want exactly one 200: use the conditional delete to decide the single winner", count)
	}
	if count[http.StatusOK]+count[http.StatusBadRequest]+count[http.StatusTooManyRequests] != 10 {
		t.Errorf("statuses = %v, want only 200, 400 and 429", count)
	}
}
