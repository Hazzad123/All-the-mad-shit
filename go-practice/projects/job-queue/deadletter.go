package jobs

import (
	"errors"
	"time"
)

// DeadLetter is a job that failed for good: it ran out of attempts or
// returned a permanent error.
type DeadLetter struct {
	Job      Job
	Err      error // the last error
	Attempts int
	FailedAt time.Time // from Config.Now
}

// DeadLetters returns the dead-lettered jobs, oldest first, as a copy.
func (q *Queue) DeadLetters() []DeadLetter {
	// TODO
	return nil
}

// Requeue moves the dead-lettered job with this ID back onto the queue. It
// returns ErrNotFound if no dead letter has that ID, and ErrClosed or
// ErrQueueFull (wrapped is fine) if it can't be queued, in which case it
// stays in the dead letters.
func (q *Queue) Requeue(id string) error {
	// TODO
	return errors.New("not implemented")
}
