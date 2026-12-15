package signup

import (
	"crypto/hmac"
	"errors"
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

// Messages for the verify endpoint. Unknown and expired challenges share one
// message (and status) so a caller can't probe which challenge ids exist.
const (
	msgInvalidChallenge = "this code has expired or does not exist; request a new one"
	msgIncorrectCode    = "incorrect code"
	msgTooManyAttempts  = "too many attempts; request a new code"
)

// handleVerify serves POST /v1/auth/code/verify.
//
// Status codes:
//
//	200 correct code: {"type":"prospect","token":"..."}
//	400 bad body, unknown/expired/used challenge, or incorrect code
//	429 the challenge has already had MaxAttempts attempts
func (s *Service) handleVerify(w http.ResponseWriter, r *http.Request) {
	var req verifyRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "request body must be a JSON object")
		return
	}
	if req.ChallengeID == "" || req.Code == "" {
		writeError(w, http.StatusBadRequest, "challengeId and code are required")
		return
	}

	ctx := r.Context()
	now := s.clock.Now()

	ch, err := s.store.GetChallenge(ctx, req.ChallengeID)
	if errors.Is(err, ErrNotFound) {
		writeError(w, http.StatusBadRequest, msgInvalidChallenge)
		return
	}
	if err != nil {
		s.log.ErrorContext(ctx, "loading challenge failed", "err", err)
		writeError(w, http.StatusInternalServerError, "something went wrong")
		return
	}
	if !now.Before(ch.ExpiresAt) {
		writeError(w, http.StatusBadRequest, msgInvalidChallenge)
		return
	}

	// Count the attempt *before* checking the code, atomically. If we
	// checked first and counted afterwards, 100 concurrent guesses would
	// all get checked before any of them was counted.
	ch, err = s.store.IncrementAttempts(ctx, req.ChallengeID, s.cfg.MaxAttempts)
	switch {
	case errors.Is(err, ErrConditionFailed):
		writeError(w, http.StatusTooManyRequests, msgTooManyAttempts)
		return
	case errors.Is(err, ErrNotFound):
		writeError(w, http.StatusBadRequest, msgInvalidChallenge)
		return
	case err != nil:
		s.log.ErrorContext(ctx, "counting attempt failed", "err", err)
		writeError(w, http.StatusInternalServerError, "something went wrong")
		return
	}

	// hmac.Equal takes the same time however many bytes match, so response
	// timing leaks nothing about how close a guess was.
	if !hmac.Equal([]byte(hashCode(s.cfg.CodeSecret, req.Code)), []byte(ch.CodeHash)) {
		writeError(w, http.StatusBadRequest, msgIncorrectCode)
		return
	}

	// Codes are single use. The delete is conditional, so if two correct
	// verifies race, exactly one of them wins.
	if err := s.store.DeleteChallenge(ctx, ch.ID); err != nil {
		if errors.Is(err, ErrNotFound) {
			writeError(w, http.StatusBadRequest, msgInvalidChallenge)
			return
		}
		s.log.ErrorContext(ctx, "deleting challenge failed", "err", err)
		writeError(w, http.StatusInternalServerError, "something went wrong")
		return
	}

	token, err := SignOnboardingToken(s.cfg.TokenSecret, ch.Email, now, s.cfg.TokenTTL)
	if err != nil {
		s.log.ErrorContext(ctx, "signing token failed", "err", err)
		writeError(w, http.StatusInternalServerError, "something went wrong")
		return
	}

	s.log.InfoContext(ctx, "code verified", "challenge_id", ch.ID)
	writeJSON(w, http.StatusOK, verifyResponse{Type: KindProspect, Token: token})
}
