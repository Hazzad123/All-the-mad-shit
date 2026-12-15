package signup

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"
)

// PurposeOnboarding is the purpose claim of an onboarding token. Checking it
// stops a token minted for one job (say, a password reset) being used for
// another, even though both are signed with the same key.
const PurposeOnboarding = "onboarding"

// ErrInvalidToken is wrapped by every error ParseOnboardingToken returns.
var ErrInvalidToken = errors.New("invalid token")

// Claims is the payload of an onboarding token.
type Claims struct {
	Sub     string `json:"sub"`     // the verified email address
	Purpose string `json:"purpose"` // always PurposeOnboarding
	Iat     int64  `json:"iat"`     // issued at, Unix seconds
	Exp     int64  `json:"exp"`     // expires at, Unix seconds
}

type tokenHeader struct {
	Alg string `json:"alg"`
	Typ string `json:"typ"`
}

// b64 is base64url without padding, as JWTs use.
var b64 = base64.RawURLEncoding

// SignOnboardingToken returns an HS256 JWT for email, issued at now and
// expiring after ttl.
func SignOnboardingToken(secret []byte, email string, now time.Time, ttl time.Duration) (string, error) {
	header, err := json.Marshal(tokenHeader{Alg: "HS256", Typ: "JWT"})
	if err != nil {
		return "", err
	}
	claims, err := json.Marshal(Claims{
		Sub:     email,
		Purpose: PurposeOnboarding,
		Iat:     now.Unix(),
		Exp:     now.Add(ttl).Unix(),
	})
	if err != nil {
		return "", err
	}
	signingInput := b64.EncodeToString(header) + "." + b64.EncodeToString(claims)
	return signingInput + "." + b64.EncodeToString(sign(secret, signingInput)), nil
}

// ParseOnboardingToken checks token's signature, algorithm, purpose and
// expiry, and returns its claims. Every failure wraps ErrInvalidToken.
func ParseOnboardingToken(secret []byte, token string, now time.Time) (Claims, error) {
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		return Claims{}, fmt.Errorf("%w: want 3 dot-separated parts, got %d", ErrInvalidToken, len(parts))
	}

	// Check the signature before trusting anything inside the token.
	gotSig, err := b64.DecodeString(parts[2])
	if err != nil {
		return Claims{}, fmt.Errorf("%w: bad signature encoding", ErrInvalidToken)
	}
	if !hmac.Equal(gotSig, sign(secret, parts[0]+"."+parts[1])) {
		return Claims{}, fmt.Errorf("%w: signature mismatch", ErrInvalidToken)
	}

	var header tokenHeader
	if err := decodePart(parts[0], &header); err != nil {
		return Claims{}, err
	}
	// Never let the token choose its own algorithm ("alg":"none" attacks).
	if header.Alg != "HS256" {
		return Claims{}, fmt.Errorf("%w: unexpected alg %q", ErrInvalidToken, header.Alg)
	}

	var claims Claims
	if err := decodePart(parts[1], &claims); err != nil {
		return Claims{}, err
	}
	if claims.Purpose != PurposeOnboarding {
		return Claims{}, fmt.Errorf("%w: wrong purpose %q", ErrInvalidToken, claims.Purpose)
	}
	if claims.Sub == "" {
		return Claims{}, fmt.Errorf("%w: missing sub", ErrInvalidToken)
	}
	if now.Unix() >= claims.Exp {
		return Claims{}, fmt.Errorf("%w: expired", ErrInvalidToken)
	}
	return claims, nil
}

func sign(secret []byte, signingInput string) []byte {
	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(signingInput))
	return mac.Sum(nil)
}

func decodePart(part string, dst any) error {
	raw, err := b64.DecodeString(part)
	if err != nil {
		return fmt.Errorf("%w: bad base64url", ErrInvalidToken)
	}
	if err := json.Unmarshal(raw, dst); err != nil {
		return fmt.Errorf("%w: bad JSON", ErrInvalidToken)
	}
	return nil
}

// emailKey is the context key for the verified email. An unexported type
// means no other package can collide with it.
type emailKey struct{}

// EmailFromContext returns the email RequireOnboardingToken stored in ctx.
func EmailFromContext(ctx context.Context) (string, bool) {
	email, ok := ctx.Value(emailKey{}).(string)
	return email, ok
}

// RequireOnboardingToken is middleware that only lets requests through with a
// valid "Authorization: Bearer <onboarding token>" header. It puts the token's
// email in the request context (see EmailFromContext). Anything else gets
// 401 {"message": ...} with a WWW-Authenticate: Bearer header.
func RequireOnboardingToken(secret []byte, clock Clock) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			scheme, token, ok := strings.Cut(r.Header.Get("Authorization"), " ")
			if !ok || !strings.EqualFold(scheme, "Bearer") || token == "" {
				unauthorized(w, "missing bearer token")
				return
			}
			claims, err := ParseOnboardingToken(secret, token, clock.Now())
			if err != nil {
				// Don't tell the caller which check failed.
				unauthorized(w, "invalid or expired token")
				return
			}
			ctx := context.WithValue(r.Context(), emailKey{}, claims.Sub)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

func unauthorized(w http.ResponseWriter, msg string) {
	w.Header().Set("WWW-Authenticate", "Bearer")
	writeError(w, http.StatusUnauthorized, msg)
}

type meResponse struct {
	Email string `json:"email"`
}

// handleMe serves GET /v1/onboarding/me behind RequireOnboardingToken.
func (s *Service) handleMe(w http.ResponseWriter, r *http.Request) {
	email, ok := EmailFromContext(r.Context())
	if !ok {
		// Only possible if the route was wired without the middleware.
		unauthorized(w, "missing bearer token")
		return
	}
	writeJSON(w, http.StatusOK, meResponse{Email: email})
}
