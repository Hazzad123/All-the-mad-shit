package pipeline

// M3: the morning sender. It claims each pending follow-up before emailing, so overlapping runs or
// retries never send two invitations, and it stores only a hash of each one-time link token.

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"time"
)

// Profiles is the customer profile service: the system of record for contact details.
type Profiles interface {
	Email(ctx context.Context, patientID string) (string, error)
}

// Mailer sends the invitation email.
type Mailer interface {
	SendInvite(ctx context.Context, to, link string) error
}

// Sender emails invitations for pending follow-ups.
type Sender struct {
	Store    Store
	Profiles Profiles
	Mailer   Mailer
	Clock    Clock
	BaseURL  string        // e.g. "https://juniper.example"
	LinkTTL  time.Duration // how long the one-time link works
	Random   io.Reader     // source of randomness for tokens; nil means crypto/rand
}

// HashToken returns the hex SHA-256 of a token. Store this, never the token.
func HashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func (s *Sender) newToken() (string, error) {
	r := s.Random
	if r == nil {
		r = rand.Reader
	}
	b := make([]byte, 32)
	if _, err := io.ReadFull(r, b); err != nil {
		return "", fmt.Errorf("read random: %w", err)
	}
	return base64.RawURLEncoding.EncodeToString(b), nil
}

// Run invites every pending follow-up and returns how many invitations were sent. For each one it:
//  1. claims it (pending → sending) with a conditional update, skipping it if another run got there first
//  2. creates a token and fetches the patient's email
//  3. emails BaseURL + "/followup/" + id + "?t=" + token
//  4. marks it invited, storing the token hash, InvitedAt and ExpiresAt (now + LinkTTL)
//
// If any step after the claim fails, it puts the follow-up back to pending (so the next run retries it)
// and carries on with the others. All failures are returned together with errors.Join.
func (s *Sender) Run(ctx context.Context) (int, error) {
	all, err := s.Store.List(ctx)
	if err != nil {
		return 0, fmt.Errorf("list follow-ups: %w", err)
	}
	sent := 0
	var errs []error
	for _, f := range all {
		if f.Status != StatusPending {
			continue
		}
		_, err := s.Store.UpdateIf(ctx, f.ID,
			func(cur FollowUp) bool { return cur.Status == StatusPending },
			func(cur *FollowUp) { cur.Status = StatusSending })
		if errors.Is(err, ErrConditionFailed) {
			continue // another run claimed it
		}
		if err != nil {
			errs = append(errs, fmt.Errorf("claim %s: %w", f.ID, err))
			continue
		}
		if err := s.invite(ctx, f); err != nil {
			errs = append(errs, fmt.Errorf("invite %s: %w", f.ID, err))
			_, _ = s.Store.UpdateIf(ctx, f.ID,
				func(cur FollowUp) bool { return cur.Status == StatusSending },
				func(cur *FollowUp) { cur.Status = StatusPending })
			continue
		}
		sent++
	}
	return sent, errors.Join(errs...)
}

func (s *Sender) invite(ctx context.Context, f FollowUp) error {
	token, err := s.newToken()
	if err != nil {
		return err
	}
	email, err := s.Profiles.Email(ctx, f.PatientID)
	if err != nil {
		return fmt.Errorf("get email: %w", err)
	}
	link := s.BaseURL + "/followup/" + f.ID + "?t=" + token
	if err := s.Mailer.SendInvite(ctx, email, link); err != nil {
		return fmt.Errorf("send email: %w", err)
	}
	now := s.Clock()
	_, err = s.Store.UpdateIf(ctx, f.ID,
		func(cur FollowUp) bool { return cur.Status == StatusSending },
		func(cur *FollowUp) {
			cur.Status = StatusInvited
			cur.TokenHash = HashToken(token)
			cur.InvitedAt = now
			cur.ExpiresAt = now.Add(s.LinkTTL)
		})
	return err
}
