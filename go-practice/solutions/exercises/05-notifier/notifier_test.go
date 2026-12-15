package notifier

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"
)

// fakeSender is a hand-written test double. It records every message and can
// be told to fail for particular addresses. No mocking library needed.
type fakeSender struct {
	sent   []Message
	failOn map[string]error // To address -> error to return
}

func (f *fakeSender) Send(ctx context.Context, msg Message) error {
	if err := f.failOn[msg.To]; err != nil {
		return err
	}
	f.sent = append(f.sent, msg)
	return nil
}

// fixedClock always returns the same time.
type fixedClock struct{ t time.Time }

func (c fixedClock) Now() time.Time { return c.t }

// at returns a clock fixed at hh:mm UTC on a weekday.
func at(hh, mm int) fixedClock {
	return fixedClock{time.Date(2026, 3, 10, hh, mm, 0, 0, time.UTC)}
}

// Compile-time checks: if these stop compiling, the fakes no longer satisfy
// the interfaces.
var (
	_ Sender = (*fakeSender)(nil)
	_ Clock  = fixedClock{}
)

func TestWelcome_Message(t *testing.T) {
	tests := []struct {
		name     string
		clock    fixedClock
		user     User
		wantBody string
	}{
		{"morning", at(9, 0), User{ID: "u1", Name: "Ann", Email: "ann@example.com"},
			"Good morning, Ann! Your Juniper Health account is ready."},
		{"just before noon", at(11, 59), User{ID: "u1", Name: "Ann", Email: "ann@example.com"},
			"Good morning, Ann! Your Juniper Health account is ready."},
		{"noon is afternoon", at(12, 0), User{ID: "u2", Name: "Bo", Email: "bo@example.com"},
			"Good afternoon, Bo! Your Juniper Health account is ready."},
		{"18:00 is evening", at(18, 0), User{ID: "u3", Name: "Cy", Email: "cy@example.com"},
			"Good evening, Cy! Your Juniper Health account is ready."},
		{"midnight is morning", at(0, 0), User{ID: "u4", Name: "Di", Email: "di@example.com"},
			"Good morning, Di! Your Juniper Health account is ready."},
		{"no name", at(15, 30), User{ID: "u5", Email: "x@example.com"},
			"Good afternoon, there! Your Juniper Health account is ready."},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			sender := &fakeSender{}
			n := New(sender, tt.clock)

			if err := n.Welcome(context.Background(), tt.user); err != nil {
				t.Fatalf("Welcome returned %v, want nil", err)
			}
			if len(sender.sent) != 1 {
				t.Fatalf("Sender.Send called %d times, want exactly 1", len(sender.sent))
			}
			got := sender.sent[0]
			want := Message{To: tt.user.Email, Subject: "Welcome to Juniper Health", Body: tt.wantBody}
			if got != want {
				t.Errorf("sent message:\n got: %+v\nwant: %+v", got, want)
			}
		})
	}
}

func TestWelcome_OptedOut(t *testing.T) {
	sender := &fakeSender{}
	n := New(sender, at(9, 0))

	err := n.Welcome(context.Background(), User{ID: "u1", Name: "Ann", Email: "ann@example.com", OptedOut: true})
	if !errors.Is(err, ErrOptedOut) {
		t.Errorf("Welcome for an opted-out user returned %v, want ErrOptedOut", err)
	}
	if len(sender.sent) != 0 {
		t.Errorf("sent %d message(s) to a user who opted out; we must never email them", len(sender.sent))
	}
}

func TestWelcome_NoEmail(t *testing.T) {
	sender := &fakeSender{}
	n := New(sender, at(9, 0))

	err := n.Welcome(context.Background(), User{ID: "u9", Name: "Ann"})
	if !errors.Is(err, ErrNoEmail) {
		t.Errorf("Welcome with no email returned %v, want an error wrapping ErrNoEmail", err)
	}
	if len(sender.sent) != 0 {
		t.Errorf("Sender.Send was called for a user with no email")
	}
}

func TestWelcome_SenderErrorIsWrapped(t *testing.T) {
	errProvider := errors.New("provider: 503 service unavailable")
	sender := &fakeSender{failOn: map[string]error{"ann@example.com": errProvider}}
	n := New(sender, at(9, 0))

	err := n.Welcome(context.Background(), User{ID: "user-42", Name: "Ann", Email: "ann@example.com"})
	if err == nil {
		t.Fatal("Welcome returned nil even though the sender failed")
	}
	if !errors.Is(err, errProvider) {
		t.Errorf("errors.Is(err, errProvider) = false; wrap the sender's error with %%w so callers can inspect it (got %v)", err)
	}
	if !strings.Contains(err.Error(), "user-42") {
		t.Errorf("error %q should include the user ID so on-call can find the user", err)
	}
	if strings.Contains(err.Error(), "ann@example.com") {
		t.Errorf("error %q contains the email address; errors end up in logs, so use the user ID instead", err)
	}
}

func TestWelcomeAll(t *testing.T) {
	errDown := errors.New("provider down")
	users := []User{
		{ID: "u1", Name: "Ann", Email: "ann@example.com"},
		{ID: "u2", Name: "Bo", Email: "bo@example.com", OptedOut: true},
		{ID: "u3", Name: "Cy", Email: "cy@example.com"},
		{ID: "u4", Name: "Di", Email: "di@example.com"},
		{ID: "u5", Name: "Ed"},
	}
	sender := &fakeSender{failOn: map[string]error{"cy@example.com": errDown}}
	n := New(sender, at(20, 0))

	sent, err := n.WelcomeAll(context.Background(), users)

	if sent != 2 {
		t.Errorf("WelcomeAll sent = %d, want 2 (Ann and Di; Bo opted out, Cy failed, Ed has no email)", sent)
	}
	var gotTo []string
	for _, m := range sender.sent {
		gotTo = append(gotTo, m.To)
	}
	if strings.Join(gotTo, ",") != "ann@example.com,di@example.com" {
		t.Errorf("messages sent to %v, want [ann@example.com di@example.com]; one failure must not stop the rest", gotTo)
	}
	if err == nil {
		t.Fatal("WelcomeAll returned nil error, but two users failed")
	}
	if !errors.Is(err, errDown) {
		t.Errorf("errors.Is(err, errDown) = false; combine failures with errors.Join (got %v)", err)
	}
	if !errors.Is(err, ErrNoEmail) {
		t.Errorf("errors.Is(err, ErrNoEmail) = false; Ed's failure is missing (got %v)", err)
	}
	if errors.Is(err, ErrOptedOut) {
		t.Errorf("WelcomeAll reported ErrOptedOut; opting out is not a failure and should be skipped silently")
	}
}

func TestWelcomeAll_NoFailures(t *testing.T) {
	sender := &fakeSender{}
	n := New(sender, at(10, 0))
	sent, err := n.WelcomeAll(context.Background(), []User{
		{ID: "u1", Email: "a@example.com"},
		{ID: "u2", Email: "b@example.com", OptedOut: true},
	})
	if err != nil {
		t.Errorf("WelcomeAll returned %v, want nil (skipping an opted-out user is not an error)", err)
	}
	if sent != 1 {
		t.Errorf("sent = %d, want 1", sent)
	}
}
