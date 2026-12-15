package signup

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"strings"
	"testing"
	"time"
)

var sixDigits = regexp.MustCompile(`^[0-9]{6}$`)

type startBody struct {
	ChallengeID      string `json:"challengeId"`
	ResendInSeconds  *int   `json:"resendInSeconds"`
	ExpiresInSeconds *int   `json:"expiresInSeconds"`
}

func TestM2_StartReturnsChallenge(t *testing.T) {
	env := newTestEnv(t)
	rec := env.start(t, "ana@juniper.health")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200 (body %s)", rec.Code, rec.Body)
	}
	if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
		t.Errorf("Content-Type = %q, want application/json", ct)
	}
	var body startBody
	decodeBody(t, rec, &body)
	if body.ChallengeID == "" {
		t.Errorf(`response %s has no "challengeId"`, rec.Body)
	}
	if body.ResendInSeconds == nil || *body.ResendInSeconds != 30 {
		t.Errorf(`"resendInSeconds" missing or wrong in %s; want 30 (the default resend interval)`, rec.Body)
	}
	if body.ExpiresInSeconds == nil || *body.ExpiresInSeconds != 900 {
		t.Errorf(`"expiresInSeconds" missing or wrong in %s; want 900 (15 minutes)`, rec.Body)
	}

	sent := env.mailer.Sent()
	if len(sent) != 1 {
		t.Fatalf("mailer got %d messages, want exactly 1", len(sent))
	}
	if sent[0].Email != "ana@juniper.health" {
		t.Errorf("code mailed to %q, want ana@juniper.health", sent[0].Email)
	}
	if !sixDigits.MatchString(sent[0].Code) {
		t.Errorf("mailed code %q is not exactly 6 digits (keep leading zeros: \"004211\")", sent[0].Code)
	}
}

func TestM2_StartMailsTrimmedEmail(t *testing.T) {
	env := newTestEnv(t)
	env.startChallenge(t, "  ana@juniper.health  ")
	if got := env.mailer.Sent()[0].Email; got != "ana@juniper.health" {
		t.Errorf("code mailed to %q, want the trimmed address \"ana@juniper.health\"", got)
	}
}

func TestM2_StartStoresHashedChallenge(t *testing.T) {
	env := newTestEnv(t)
	id, code := env.startChallenge(t, "ana@juniper.health")

	ch, err := env.store.GetChallenge(context.Background(), id)
	if err != nil {
		t.Fatalf("store.GetChallenge(%q) = %v; the challenge must be stored under the id returned to the client", id, err)
	}
	checks := []struct {
		field     string
		got, want any
	}{
		{"ID", ch.ID, id},
		{"Kind", ch.Kind, "prospect"},
		{"Email", ch.Email, "ana@juniper.health"},
		{"CodeHash", ch.CodeHash, hmacHex(testCodeSecret, code)},
		{"Attempts", ch.Attempts, 0},
		{"CreatedAt", ch.CreatedAt, testStart},
		{"ExpiresAt", ch.ExpiresAt, testStart.Add(15 * time.Minute)},
	}
	for _, c := range checks {
		if c.got != c.want {
			t.Errorf("stored challenge %s = %v, want %v", c.field, c.got, c.want)
		}
	}
	if strings.Contains(fmt.Sprintf("%+v", ch), code) {
		t.Errorf("stored challenge %+v contains the code %q; store only HMAC-SHA256(CodeSecret, code) as hex", ch, code)
	}
}

func TestM2_CodeNeverLeaks(t *testing.T) {
	env := newTestEnv(t)
	rec := env.start(t, "ana@juniper.health")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200 (body %s)", rec.Code, rec.Body)
	}
	code := env.mailer.Sent()[0].Code
	if strings.Contains(rec.Body.String(), code) {
		t.Errorf("response body %s contains the code %q; only the mailer may see it", rec.Body, code)
	}
	for k, v := range rec.Header() {
		if strings.Contains(strings.Join(v, " "), code) {
			t.Errorf("response header %s contains the code %q", k, code)
		}
	}
	if strings.Contains(env.logs.String(), code) {
		t.Errorf("logs contain the code %q; anyone with log access could sign up as this user:\n%s", code, env.logs)
	}
}

func TestM2_ExpiryIsConfigurable(t *testing.T) {
	env := newTestEnv(t, func(c *Config, _ *Deps) { c.CodeTTL = 5 * time.Minute })
	rec := env.start(t, "ana@juniper.health")
	var body startBody
	decodeBody(t, rec, &body)
	if body.ExpiresInSeconds == nil || *body.ExpiresInSeconds != 300 {
		t.Errorf(`"expiresInSeconds" wrong in %s; want 300 when Config.CodeTTL is 5m`, rec.Body)
	}
	ch, err := env.store.GetChallenge(context.Background(), body.ChallengeID)
	if err != nil {
		t.Fatalf("GetChallenge: %v", err)
	}
	if want := testStart.Add(5 * time.Minute); !ch.ExpiresAt.Equal(want) {
		t.Errorf("ExpiresAt = %v, want %v (created + Config.CodeTTL)", ch.ExpiresAt, want)
	}
}

func TestM2_CodesAndIDsComeFromInjectedRandom(t *testing.T) {
	// Two services fed identical "random" streams must produce identical
	// codes and ids. If they don't, the code is reading crypto/rand
	// directly instead of Deps.Rand, and can't be tested deterministically.
	run := func() (ids, codes []string) {
		env := newTestEnv(t, func(_ *Config, d *Deps) { d.Rand = newDetReader("same-seed") })
		for i := 0; i < 5; i++ {
			id, code := env.startChallenge(t, fmt.Sprintf("user%d@juniper.health", i))
			ids, codes = append(ids, id), append(codes, code)
		}
		return ids, codes
	}
	ids1, codes1 := run()
	ids2, codes2 := run()
	if strings.Join(codes1, ",") != strings.Join(codes2, ",") {
		t.Errorf("same random stream gave different codes: %v vs %v; generate codes from Deps.Rand", codes1, codes2)
	}
	if strings.Join(ids1, ",") != strings.Join(ids2, ",") {
		t.Errorf("same random stream gave different challenge ids: %v vs %v; generate ids from Deps.Rand", ids1, ids2)
	}
}

func TestM2_CodesLookRandom(t *testing.T) {
	env := newTestEnv(t)
	ids := map[string]bool{}
	codes := map[string]bool{}
	for i := 0; i < 100; i++ {
		id, code := env.startChallenge(t, fmt.Sprintf("user%d@juniper.health", i))
		if !sixDigits.MatchString(code) {
			t.Fatalf("code %q is not exactly 6 digits", code)
		}
		if len(id) < 16 {
			t.Errorf("challenge id %q is short; use at least 16 random bytes so ids can't be guessed", id)
		}
		if ids[id] {
			t.Fatalf("challenge id %q was issued twice", id)
		}
		ids[id] = true
		codes[code] = true
	}
	if len(codes) < 95 {
		t.Errorf("only %d distinct codes in 100 challenges; codes should be uniformly random over 000000..999999", len(codes))
	}
}

func TestM2_RandomFailureIs500(t *testing.T) {
	env := newTestEnv(t, func(_ *Config, d *Deps) { d.Rand = failingReader{} })
	rec := env.start(t, "ana@juniper.health")
	wantError(t, rec, http.StatusInternalServerError)
	if n := len(env.mailer.Sent()); n != 0 {
		t.Errorf("mailer sent %d messages although no code could be generated", n)
	}
}

func TestM2_MailerFailureIs500(t *testing.T) {
	env := newTestEnv(t)
	env.mailer.err = errors.New("smtp: connection refused")
	rec := env.start(t, "ana@juniper.health")
	wantError(t, rec, http.StatusInternalServerError)
	if strings.Contains(rec.Body.String(), "smtp") {
		t.Errorf("response %s leaks the internal error; log it, and send the user a generic message", rec.Body)
	}
}
