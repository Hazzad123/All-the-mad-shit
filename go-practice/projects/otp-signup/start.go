package signup

import (
	"errors"
	"io"
	"net/http"
	"time"
)

type startRequest struct {
	Email  string `json:"email"`
	Target string `json:"target"`
}

type startResponse struct {
	ChallengeID      string `json:"challengeId"`
	ResendInSeconds  int    `json:"resendInSeconds"`
	ExpiresInSeconds int    `json:"expiresInSeconds"`
}

// handleStart serves POST /v1/auth/code/start.
//
// M1: decode the body (decodeJSON), validate email and target; 400 on failure.
// M2: generate a code and challenge id from s.rand, store the challenge
// (code hashed), mail the code, reply 200 with startResponse.
// M3: before creating anything, claim the resend slot with
// s.store.PutRateLimit; on ErrConditionFailed reply 429 with Retry-After.
func (s *Service) handleStart(w http.ResponseWriter, r *http.Request) {
	// TODO: implement (M1, M2, M3).
	writeError(w, http.StatusNotImplemented, "not implemented")
}

// RateLimitKey is the key of an email's rate-limit record: the hex SHA-256 of
// the lowercased address.
func RateLimitKey(email string) string {
	// TODO: implement (M3).
	return ""
}

// generateCode returns a uniformly random 6-digit code ("000000".."999999")
// read from r.
func generateCode(r io.Reader) (string, error) {
	// TODO: implement (M2).
	return "", errors.New("not implemented")
}

// newChallengeID returns 16 random bytes from r, hex encoded (32 characters).
func newChallengeID(r io.Reader) (string, error) {
	// TODO: implement (M2).
	return "", errors.New("not implemented")
}

// hashCode returns the hex HMAC-SHA256 of code under secret.
func hashCode(secret []byte, code string) string {
	// TODO: implement (M2).
	return ""
}

// ceilSeconds rounds d up to whole seconds, with a minimum of 1, which is
// what a Retry-After header wants.
func ceilSeconds(d time.Duration) int {
	// TODO: implement (M2, M3).
	return 0
}
