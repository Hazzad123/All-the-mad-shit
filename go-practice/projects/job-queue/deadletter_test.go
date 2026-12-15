package jobs

import (
	"context"
	"errors"
	"sync/atomic"
	"testing"
	"time"
)

func noSleep(ctx context.Context, d time.Duration) error { return nil }

func TestM3_FailedJobsAreDeadLettered(t *testing.T) {
	at := time.Date(2026, 1, 4, 10, 0, 0, 0, time.UTC)
	q := New(Config{Workers: 2, MaxAttempts: 3, Sleep: noSleep, Now: func() time.Time { return at }})
	timeout := errors.New("smtp timeout")
	q.Submit(Job{ID: "welcome-email", Run: ok})
	q.Submit(Job{ID: "receipt-email", Run: func(ctx context.Context) error { return timeout }})
	q.Submit(Job{ID: "bad-address", Run: func(ctx context.Context) error { return Permanent(errors.New("no such mailbox")) }})
	q.Start(context.Background())
	q.Close()
	collect(t, q)

	dead := q.DeadLetters()
	if len(dead) != 2 {
		t.Fatalf("got %d dead letters, want 2 (the retried-out job and the permanent failure); successes must not be dead-lettered", len(dead))
	}
	got := map[string]DeadLetter{}
	for _, d := range dead {
		got[d.Job.ID] = d
	}
	r, found := got["receipt-email"]
	if !found {
		t.Fatal("receipt-email (failed 3 times) is missing from the dead letters")
	}
	if !errors.Is(r.Err, timeout) || r.Attempts != 3 {
		t.Errorf("receipt-email dead letter = {Err: %v, Attempts: %d}, want the last error and 3 attempts", r.Err, r.Attempts)
	}
	if !r.FailedAt.Equal(at) {
		t.Errorf("FailedAt = %v, want %v from Config.Now", r.FailedAt, at)
	}
	p, found := got["bad-address"]
	if !found {
		t.Fatal("bad-address (permanent error) is missing from the dead letters")
	}
	if p.Attempts != 1 || !IsPermanent(p.Err) {
		t.Errorf("bad-address dead letter = {Err: %v, Attempts: %d}, want the permanent error after 1 attempt", p.Err, p.Attempts)
	}
	if p.Job.Run == nil {
		t.Error("dead letter must keep the whole Job (including Run) so it can be requeued")
	}
}

func TestM3_Requeue(t *testing.T) {
	var broken atomic.Bool
	broken.Store(true)
	q := New(Config{Sleep: noSleep})
	q.Start(context.Background())
	defer func() {
		q.Close()
		collect(t, q)
	}()

	q.Submit(Job{ID: "sync-invoice", Run: func(ctx context.Context) error {
		if broken.Load() {
			return errors.New("accounting API returned 500")
		}
		return nil
	}})
	if r := next(t, q); r.Err == nil {
		t.Fatal("first run should fail while the API is broken")
	}
	if n := len(q.DeadLetters()); n != 1 {
		t.Fatalf("got %d dead letters, want 1", n)
	}

	broken.Store(false) // the API is fixed
	if err := q.Requeue("sync-invoice"); err != nil {
		t.Fatalf("Requeue: %v", err)
	}
	if n := len(q.DeadLetters()); n != 0 {
		t.Errorf("got %d dead letters after Requeue, want 0: a requeued job leaves the dead letters", n)
	}
	if r := next(t, q); r.JobID != "sync-invoice" || r.Err != nil {
		t.Errorf("after requeue got result %+v, want sync-invoice to succeed", r)
	}

	if err := q.Requeue("nope"); !errors.Is(err, ErrNotFound) {
		t.Errorf("Requeue(unknown id): err = %v, want ErrNotFound", err)
	}
}

func TestM3_RequeueAfterClose(t *testing.T) {
	q := New(Config{})
	q.Submit(Job{ID: "j", Run: func(ctx context.Context) error { return errors.New("fail") }})
	q.Start(context.Background())
	q.Close()
	collect(t, q)

	if err := q.Requeue("j"); !errors.Is(err, ErrClosed) {
		t.Errorf("Requeue after Close: err = %v, want ErrClosed", err)
	}
	if n := len(q.DeadLetters()); n != 1 {
		t.Errorf("got %d dead letters, want 1: a failed requeue must not lose the job", n)
	}
}

func TestM3_DeadLettersReturnsACopy(t *testing.T) {
	q := New(Config{})
	q.Submit(Job{ID: "j", Run: func(ctx context.Context) error { return errors.New("fail") }})
	q.Start(context.Background())
	q.Close()
	collect(t, q)

	list := q.DeadLetters()
	if len(list) != 1 {
		t.Fatalf("got %d dead letters, want 1", len(list))
	}
	list[0].Job.ID = "changed"
	if q.DeadLetters()[0].Job.ID != "j" {
		t.Error("changing the slice from DeadLetters() changed the queue's own list; return a copy")
	}
}
