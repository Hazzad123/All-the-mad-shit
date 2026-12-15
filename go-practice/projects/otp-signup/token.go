package signup

import (
	"context"
	"errors"
	"net/http"
	"time"
)

// PurposeOnboarding is the purpose claim of an onboarding token.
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

// SignOnboardingToken returns an HS256 JWT for email, issued at now and
// expiring after ttl: base64url(header) + "." + base64url(claims) + "." +
// base64url(HMAC-SHA256(secret, first two parts joined by ".")), with
// header {"alg":"HS256","typ":"JWT"} and no padding.
func SignOnboardingToken(secret []byte, email string, now time.Time, ttl time.Duration) (string, error) {
	// TODO: implement (M5).
	return "", errors.New("not implemented")
}

// ParseOnboardingToken checks token's signature, algorithm (must be HS256),
// purpose and expiry (invalid once now >= exp), and returns its claims.
// Every failure wraps ErrInvalidToken.
func ParseOnboardingToken(secret []byte, token string, now time.Time) (Claims, error) {
	// TODO: implement (M5).
	return Claims{}, errors.New("not implemented")
}

// emailKey is the context key for the verified email.
type emailKey struct{}

// EmailFromContext returns the email RequireOnboardingToken stored in ctx.
func EmailFromContext(ctx context.Context) (string, bool) {
	// TODO: implement (M5).
	return "", false
}

// RequireOnboardingToken is middleware that only lets requests through with a
// valid "Authorization: Bearer <onboarding token>" header (scheme matched
// case-insensitively). It puts the token's email in the request context (see
// EmailFromContext). Anything else gets 401 {"message": ...} with a
// "WWW-Authenticate: Bearer" header.
func RequireOnboardingToken(secret []byte, clock Clock) func(http.Handler) http.Handler {
	// TODO: implement (M5).
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			writeError(w, http.StatusNotImplemented, "not implemented")
		})
	}
}

// handleMe serves GET /v1/onboarding/me behind RequireOnboardingToken and
// replies 200 {"email": "<the token's sub>"}.
func (s *Service) handleMe(w http.ResponseWriter, r *http.Request) {
	// TODO: implement (M5).
	writeError(w, http.StatusNotImplemented, "not implemented")
}
