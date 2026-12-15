package signup

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

// makeToken builds a JWT from any header and claims, signed with secret.
// The tests use it to forge tokens your code must reject.
func makeToken(t *testing.T, secret []byte, header, claims any) string {
	t.Helper()
	enc := func(v any) string {
		b, err := json.Marshal(v)
		if err != nil {
			t.Fatalf("marshal: %v", err)
		}
		return base64.RawURLEncoding.EncodeToString(b)
	}
	input := enc(header) + "." + enc(claims)
	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(input))
	return input + "." + base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

var hs256 = map[string]string{"alg": "HS256", "typ": "JWT"}

func validClaims(now time.Time) map[string]any {
	return map[string]any{
		"sub":     "ana@juniper.health",
		"purpose": "onboarding",
		"iat":     now.Unix(),
		"exp":     now.Add(12 * time.Hour).Unix(),
	}
}

func TestM5_TokenIsAStandardHS256JWT(t *testing.T) {
	now := testStart
	token, err := SignOnboardingToken(testTokenSecret, "ana@juniper.health", now, 12*time.Hour)
	if err != nil {
		t.Fatalf("SignOnboardingToken: %v", err)
	}
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		t.Fatalf("token %q has %d parts, want 3 (header.payload.signature)", token, len(parts))
	}
	if strings.ContainsAny(token, "=+/") {
		t.Errorf("token %q contains '=', '+' or '/'; JWTs use base64url without padding (base64.RawURLEncoding)", token)
	}

	var header map[string]any
	if raw, err := base64.RawURLEncoding.DecodeString(parts[0]); err != nil || json.Unmarshal(raw, &header) != nil {
		t.Fatalf("header %q is not base64url JSON", parts[0])
	}
	if header["alg"] != "HS256" || header["typ"] != "JWT" {
		t.Errorf(`header = %v, want {"alg":"HS256","typ":"JWT"}`, header)
	}

	var claims map[string]any
	if raw, err := base64.RawURLEncoding.DecodeString(parts[1]); err != nil || json.Unmarshal(raw, &claims) != nil {
		t.Fatalf("payload %q is not base64url JSON", parts[1])
	}
	wantClaims := map[string]any{
		"sub":     "ana@juniper.health",
		"purpose": "onboarding",
		"iat":     float64(now.Unix()),
		"exp":     float64(now.Add(12 * time.Hour).Unix()),
	}
	for k, want := range wantClaims {
		if claims[k] != want {
			t.Errorf("claim %q = %v, want %v", k, claims[k], want)
		}
	}

	mac := hmac.New(sha256.New, testTokenSecret)
	mac.Write([]byte(parts[0] + "." + parts[1]))
	if want := base64.RawURLEncoding.EncodeToString(mac.Sum(nil)); parts[2] != want {
		t.Errorf("signature = %q, want HMAC-SHA256(secret, header + \".\" + payload) = %q", parts[2], want)
	}
}

func TestM5_ParseOnboardingToken(t *testing.T) {
	now := testStart
	good := makeToken(t, testTokenSecret, hs256, validClaims(now))

	claims, err := ParseOnboardingToken(testTokenSecret, good, now.Add(time.Hour))
	if err != nil {
		t.Fatalf("ParseOnboardingToken(valid token) = %v", err)
	}
	if claims.Sub != "ana@juniper.health" || claims.Purpose != "onboarding" {
		t.Errorf("claims = %+v, want sub ana@juniper.health and purpose onboarding", claims)
	}

	parts := strings.Split(good, ".")
	otherPayload := base64.RawURLEncoding.EncodeToString([]byte(`{"sub":"mallory@evil.test","purpose":"onboarding","iat":0,"exp":9999999999}`))
	withPurpose := func(p string) map[string]any { c := validClaims(now); c["purpose"] = p; return c }
	noneHeader := base64.RawURLEncoding.EncodeToString([]byte(`{"alg":"none","typ":"JWT"}`))

	bad := []struct {
		name, token string
		at          time.Time
	}{
		{"empty", "", now},
		{"two parts", parts[0] + "." + parts[1], now},
		{"four parts", good + ".x", now},
		{"payload swapped", parts[0] + "." + otherPayload + "." + parts[2], now},
		{"signed with another secret", makeToken(t, []byte("not-our-secret"), hs256, validClaims(now)), now},
		{"signature not base64url", parts[0] + "." + parts[1] + ".!!!", now},
		{"alg none, no signature", noneHeader + "." + parts[1] + ".", now},
		{"alg none, signed anyway", makeToken(t, testTokenSecret, map[string]string{"alg": "none"}, validClaims(now)), now},
		{"wrong purpose", makeToken(t, testTokenSecret, hs256, withPurpose("password-reset")), now},
		{"missing purpose", makeToken(t, testTokenSecret, hs256, withPurpose("")), now},
		{"expired: exactly at exp", good, now.Add(12 * time.Hour)},
		{"expired: long after", good, now.Add(48 * time.Hour)},
	}
	for _, tt := range bad {
		t.Run(tt.name, func(t *testing.T) {
			_, err := ParseOnboardingToken(testTokenSecret, tt.token, tt.at)
			if err == nil {
				t.Fatalf("ParseOnboardingToken accepted a bad token (%s)", tt.name)
			}
			if !errors.Is(err, ErrInvalidToken) {
				t.Errorf("error = %v, want it to wrap ErrInvalidToken", err)
			}
		})
	}
}

func TestM5_OnboardingMe(t *testing.T) {
	now := testStart
	good := makeToken(t, testTokenSecret, hs256, validClaims(now))
	wrongPurpose := validClaims(now)
	wrongPurpose["purpose"] = "login"

	tests := []struct {
		name    string
		auth    string // Authorization header; "" means none
		advance time.Duration
		status  int
	}{
		{"valid token", "Bearer " + good, 0, http.StatusOK},
		{"scheme is case-insensitive", "bearer " + good, 0, http.StatusOK},
		{"valid until just before exp", "Bearer " + good, 12*time.Hour - time.Second, http.StatusOK},
		{"no Authorization header", "", 0, http.StatusUnauthorized},
		{"wrong scheme", "Basic " + good, 0, http.StatusUnauthorized},
		{"Bearer with no token", "Bearer ", 0, http.StatusUnauthorized},
		{"token without scheme", good, 0, http.StatusUnauthorized},
		{"bad signature", "Bearer " + makeToken(t, []byte("forged"), hs256, validClaims(now)), 0, http.StatusUnauthorized},
		{"wrong purpose", "Bearer " + makeToken(t, testTokenSecret, hs256, wrongPurpose), 0, http.StatusUnauthorized},
		{"expired", "Bearer " + good, 12 * time.Hour, http.StatusUnauthorized},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			env := newTestEnv(t)
			env.clock.Advance(tt.advance)
			var headers []string
			if tt.auth != "" {
				headers = []string{"Authorization", tt.auth}
			}
			rec := env.do(http.MethodGet, "/v1/onboarding/me", "", headers...)

			if tt.status == http.StatusUnauthorized {
				wantError(t, rec, http.StatusUnauthorized)
				if rec.Header().Get("WWW-Authenticate") == "" {
					t.Errorf("401 without a WWW-Authenticate header; send \"WWW-Authenticate: Bearer\" so clients know what's expected")
				}
				return
			}
			if rec.Code != tt.status {
				t.Fatalf("status = %d, want %d (body %s)", rec.Code, tt.status, rec.Body)
			}
			var body struct {
				Email string `json:"email"`
			}
			decodeBody(t, rec, &body)
			if body.Email != "ana@juniper.health" {
				t.Errorf(`"email" = %q, want the token's sub claim "ana@juniper.health"`, body.Email)
			}
		})
	}
}

func TestM5_MiddlewarePutsEmailInContext(t *testing.T) {
	clock := &fakeClock{now: testStart}
	var gotEmail string
	var called bool
	next := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		called = true
		gotEmail, _ = EmailFromContext(r.Context())
	})
	h := RequireOnboardingToken(testTokenSecret, clock)(next)

	req, _ := http.NewRequest(http.MethodGet, "/anything", nil)
	req.Header.Set("Authorization", "Bearer "+makeToken(t, testTokenSecret, hs256, validClaims(testStart)))
	h.ServeHTTP(httptest.NewRecorder(), req)
	if !called {
		t.Fatal("middleware did not call the next handler for a valid token")
	}
	if gotEmail != "ana@juniper.health" {
		t.Errorf("EmailFromContext = %q, want ana@juniper.health", gotEmail)
	}

	called = false
	req.Header.Del("Authorization")
	h.ServeHTTP(httptest.NewRecorder(), req)
	if called {
		t.Error("middleware called the next handler without a token; it must stop the request with 401")
	}
}

func TestM5_EndToEndSignUp(t *testing.T) {
	env := newTestEnv(t)
	id, code := env.startChallenge(t, "  Ana@Juniper.Health ")

	rec := env.verify(t, id, code)
	if rec.Code != http.StatusOK {
		t.Fatalf("verify: status %d, want 200 (body %s)", rec.Code, rec.Body)
	}
	var v struct {
		Token string `json:"token"`
	}
	decodeBody(t, rec, &v)

	env.clock.Advance(2 * time.Hour)
	rec = env.do(http.MethodGet, "/v1/onboarding/me", "", "Authorization", "Bearer "+v.Token)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /v1/onboarding/me with the token from verify: status %d, want 200 (body %s)", rec.Code, rec.Body)
	}
	var me struct {
		Email string `json:"email"`
	}
	decodeBody(t, rec, &me)
	if me.Email != "Ana@Juniper.Health" {
		t.Errorf(`"email" = %q, want "Ana@Juniper.Health" (the trimmed address the code was sent to)`, me.Email)
	}
}
