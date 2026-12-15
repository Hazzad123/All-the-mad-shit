// Package notifier sends welcome messages to new users.
package notifier

import (
	"context"
	"errors"
	"time"
)

// Message is one email to send.
type Message struct {
	To      string
	Subject string
	Body    string
}

// Sender delivers a message: in production an email provider's API client,
// in tests a fake. The interface is defined here, where it is *used*, and is
// as small as possible, so anything with this one method fits.
type Sender interface {
	Send(ctx context.Context, msg Message) error
}

// Clock tells the time. Injecting it means tests can pick the time of day.
type Clock interface {
	Now() time.Time
}

// User is someone who has just signed up.
type User struct {
	ID       string
	Name     string
	Email    string
	OptedOut bool // true if they asked for no emails
}

// ErrOptedOut is returned by Welcome when the user has opted out of emails.
var ErrOptedOut = errors.New("notifier: user has opted out of emails")

// ErrNoEmail is returned by Welcome when the user has no email address.
var ErrNoEmail = errors.New("notifier: user has no email address")

// Notifier sends welcome messages. Build one with New.
type Notifier struct {
	sender Sender
	clock  Clock
}

// New returns a Notifier that sends with sender and reads the time from clock.
// (This one is done for you: constructors that take their dependencies are
// how Go does dependency injection, with no framework needed.)
func New(sender Sender, clock Clock) *Notifier {
	return &Notifier{sender: sender, clock: clock}
}

// Subject is the subject line of every welcome message.
const Subject = "Welcome to Juniper Health"

// Welcome sends u a welcome message whose greeting depends on the time of
// day: "Good morning" before 12:00, "Good afternoon" before 18:00, otherwise
// "Good evening". The body is:
//
//	Good morning, Ann! Your Juniper Health account is ready.
//
// If u.Name is empty the greeting uses "there" ("Good morning, there!").
//
// It returns ErrOptedOut (without sending) if the user opted out, ErrNoEmail
// if they have no email, or the Sender's error wrapped with the user's ID.
// Error messages never contain the email address: it is personal data and
// error messages end up in logs.
func (n *Notifier) Welcome(ctx context.Context, u User) error {
	// TODO: check OptedOut and Email, build the Message using n.clock.Now(),
	// send it with n.sender, and wrap any error with the user's ID.
	return errors.New("not implemented")
}

// WelcomeAll welcomes every user. Users who opted out are skipped silently.
// A failure for one user doesn't stop the others; all failures are returned
// together with errors.Join. It returns how many messages were sent.
func (n *Notifier) WelcomeAll(ctx context.Context, users []User) (int, error) {
	// TODO: call Welcome for each user, count successes, ignore ErrOptedOut,
	// and collect the other errors.
	return 0, errors.New("not implemented")
}
