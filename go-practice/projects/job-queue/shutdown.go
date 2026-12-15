package jobs

import (
	"context"
	"errors"
)

// ShutdownReport lists the jobs a shutdown left unfinished.
type ShutdownReport struct {
	NotStarted  []string // IDs still waiting in the queue
	Interrupted []string // IDs cut off by the shutdown deadline
}

// Shutdown stops the queue gracefully:
//
//  1. No new jobs: Submit returns ErrClosed and workers stop picking up
//     queued jobs.
//  2. Jobs already running are allowed to finish (retries included) until
//     ctx is done.
//  3. If ctx ends first, running jobs' contexts are cancelled and Shutdown
//     waits for them to return, then returns ctx.Err().
//
// Either way every worker goroutine has exited when Shutdown returns, and
// the report says which jobs didn't finish. Interrupted jobs don't send a
// Result and aren't dead-lettered.
func (q *Queue) Shutdown(ctx context.Context) (ShutdownReport, error) {
	// TODO
	return ShutdownReport{}, errors.New("not implemented")
}
