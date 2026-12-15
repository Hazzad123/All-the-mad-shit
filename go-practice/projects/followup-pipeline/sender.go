package pipeline

// M3: the morning sender. It claims each pending follow-up before emailing, so overlapping runs or
// retries never send two invitations, and it stores only a hash of each one-time link token.

import (
	"context"
	"errors"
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
	// TODO: crypto/sha256 and encoding/hex.
	return ""
}

// Run invites every pending follow-up and returns how many invitations were sent. For each one it:
//  1. claims it (pending → sending) with a conditional update, skipping it if another run got there first
//  2. creates a token (32 bytes from s.Random, or crypto/rand if nil, base64url without padding) and
//     fetches the patient's email
//  3. emails BaseURL + "/followup/" + id + "?t=" + token
//  4. marks it invited, storing the token hash, InvitedAt and ExpiresAt (now + LinkTTL)
//
// If any step after the claim fails, it puts the follow-up back to pending (so the next run retries it)
// and carries on with the others. All failures are returned together with errors.Join, each saying
// which follow-up failed.
func (s *Sender) Run(ctx context.Context) (int, error) {
	// TODO
	return 0, errors.New("not implemented")
}
