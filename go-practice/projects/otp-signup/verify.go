package signup

import (
	"net/http"
)

type verifyRequest struct {
	ChallengeID string `json:"challengeId"`
	Code        string `json:"code"`
}

type verifyResponse struct {
	Type  string `json:"type"`
	Token string `json:"token"`
}

// handleVerify serves POST /v1/auth/code/verify.
//
// Status codes:
//
//	200 correct code: {"type":"prospect","token":"..."}
//	400 bad body, unknown/expired/used challenge, or incorrect code
//	429 the challenge has already had MaxAttempts attempts
//
// Order matters: load the challenge, check expiry, atomically count the
// attempt (IncrementAttempts), compare the code in constant time, then
// delete the challenge (conditionally) and sign a token.
func (s *Service) handleVerify(w http.ResponseWriter, r *http.Request) {
	// TODO: implement (M4).
	writeError(w, http.StatusNotImplemented, "not implemented")
}
