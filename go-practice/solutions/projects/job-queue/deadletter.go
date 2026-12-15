package jobs

import (
	"fmt"
	"time"
)

// DeadLetter is a job that failed for good: it ran out of attempts or
// returned a permanent error.
type DeadLetter struct {
	Job      Job
	Err      error // the last error
	Attempts int
	FailedAt time.Time
}

// DeadLetters returns the dead-lettered jobs, oldest first. The slice is a
// copy, so callers can't change the queue's list by accident.
func (q *Queue) DeadLetters() []DeadLetter {
	q.mu.Lock()
	defer q.mu.Unlock()
	out := make([]DeadLetter, len(q.dead))
	copy(out, q.dead)
	return out
}

// Requeue moves the dead-lettered job with this ID back onto the queue (for
// example after the bug that broke it is fixed). It returns ErrNotFound if
// no dead letter has that ID, and ErrClosed or ErrQueueFull if it can't be
// queued, in which case it stays in the dead letters.
func (q *Queue) Requeue(id string) error {
	q.mu.Lock()
	defer q.mu.Unlock()
	for i, dl := range q.dead {
		if dl.Job.ID != id {
			continue
		}
		if err := q.submitLocked(dl.Job); err != nil {
			return fmt.Errorf("requeue %s: %w", id, err)
		}
		// Only remove it once it's safely back on the queue.
		q.dead = append(q.dead[:i], q.dead[i+1:]...)
		return nil
	}
	return fmt.Errorf("requeue %s: %w", id, ErrNotFound)
}
