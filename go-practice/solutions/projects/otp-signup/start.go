package signup

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"math"
	"math/big"
	"net/http"
	"strconv"
	"strings"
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
func (s *Service) handleStart(w http.ResponseWriter, r *http.Request) {
	var req startRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, http.StatusBadRequest, "request body must be a JSON object")
		return
	}
	email, err := ValidateEmail(req.Email)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	if err := ValidateTarget(req.Target); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	ctx := r.Context()
	now := s.clock.Now()
	key := RateLimitKey(email)

	// Claim the resend slot first, with one conditional write. Reading the
	// record and then writing it would let two concurrent requests both see
	// "no record" and both send a code.
	existing, err := s.store.PutRateLimit(ctx, RateLimit{Key: key, NextAllowedAt: now.Add(s.cfg.ResendInterval)}, now)
	if errors.Is(err, ErrConditionFailed) {
		wait := existing.NextAllowedAt.Sub(now)
		w.Header().Set("Retry-After", strconv.Itoa(ceilSeconds(wait)))
		writeError(w, http.StatusTooManyRequests, "a code was sent recently; please wait before asking for another")
		return
	}
	if err != nil {
		s.log.ErrorContext(ctx, "rate limit write failed", "err", err)
		writeError(w, http.StatusInternalServerError, "something went wrong")
		return
	}

	code, err := generateCode(s.rand)
	if err != nil {
		s.log.ErrorContext(ctx, "generating code failed", "err", err)
		writeError(w, http.StatusInternalServerError, "something went wrong")
		return
	}
	id, err := newChallengeID(s.rand)
	if err != nil {
		s.log.ErrorContext(ctx, "generating challenge id failed", "err", err)
		writeError(w, http.StatusInternalServerError, "something went wrong")
		return
	}

	ch := Challenge{
		ID:        id,
		Kind:      KindProspect,
		Email:     email,
		CodeHash:  hashCode(s.cfg.CodeSecret, code),
		Attempts:  0,
		CreatedAt: now,
		ExpiresAt: now.Add(s.cfg.CodeTTL),
	}
	if err := s.store.CreateChallenge(ctx, ch); err != nil {
		s.log.ErrorContext(ctx, "storing challenge failed", "err", err)
		writeError(w, http.StatusInternalServerError, "something went wrong")
		return
	}

	if err := s.mailer.SendCode(ctx, email, code); err != nil {
		// Log the error, never the code.
		s.log.ErrorContext(ctx, "sending code failed", "challenge_id", id, "err", err)
		writeError(w, http.StatusInternalServerError, "could not send the code; please try again shortly")
		return
	}

	// Log what an on-call engineer needs, and nothing a thief could use.
	s.log.InfoContext(ctx, "code challenge started",
		"challenge_id", id, "email_key", key[:12], "target", req.Target)

	writeJSON(w, http.StatusOK, startResponse{
		ChallengeID:      id,
		ResendInSeconds:  ceilSeconds(s.cfg.ResendInterval),
		ExpiresInSeconds: ceilSeconds(s.cfg.CodeTTL),
	})
}

// RateLimitKey is the key of an email's rate-limit record: the hex SHA-256 of
// the lowercased address. Hashing keeps raw emails out of the table, and
// lowercasing means "Ana@X.io" and "ana@x.io" share one limit.
func RateLimitKey(email string) string {
	sum := sha256.Sum256([]byte(strings.ToLower(email)))
	return hex.EncodeToString(sum[:])
}

// generateCode returns a uniformly random 6-digit code ("000000".."999999")
// read from r. rand.Int avoids the modulo bias of n % 1_000_000.
func generateCode(r io.Reader) (string, error) {
	n, err := rand.Int(r, big.NewInt(1_000_000))
	if err != nil {
		return "", fmt.Errorf("generate code: %w", err)
	}
	return fmt.Sprintf("%06d", n.Int64()), nil
}

// newChallengeID returns 16 random bytes from r, hex encoded (32 characters).
func newChallengeID(r io.Reader) (string, error) {
	b := make([]byte, 16)
	if _, err := io.ReadFull(r, b); err != nil {
		return "", fmt.Errorf("generate challenge id: %w", err)
	}
	return hex.EncodeToString(b), nil
}

// hashCode returns the hex HMAC-SHA256 of code under secret. With only a
// million possible codes, a plain hash could be reversed by trying them all;
// the secret key stops anyone who steals the table from doing that.
func hashCode(secret []byte, code string) string {
	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(code))
	return hex.EncodeToString(mac.Sum(nil))
}

// ceilSeconds rounds d up to whole seconds, with a minimum of 1, which is
// what a Retry-After header wants.
func ceilSeconds(d time.Duration) int {
	secs := int(math.Ceil(d.Seconds()))
	if secs < 1 {
		return 1
	}
	return secs
}
