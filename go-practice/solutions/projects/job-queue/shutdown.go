package jobs

import "context"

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
// the report says which jobs didn't finish.
func (q *Queue) Shutdown(ctx context.Context) (ShutdownReport, error) {
	q.mu.Lock()
	q.closed = true
	if !q.started {
		// Never started: nothing is running, everything queued is unstarted.
		q.started = true
		q.mu.Unlock()
		q.drainNotStarted()
		close(q.results)
		close(q.done)
		q.forceStop()
		return q.report(), nil
	}
	stop := q.stop
	q.mu.Unlock()

	stop()
	var err error
	select {
	case <-q.done:
	case <-ctx.Done():
		q.forceStop()
		<-q.done // jobs must honour their ctx, so this doesn't hang
		err = ctx.Err()
	}
	q.forceStop() // release the context's resources
	return q.report(), err
}

func (q *Queue) report() ShutdownReport {
	q.mu.Lock()
	defer q.mu.Unlock()
	return ShutdownReport{
		NotStarted:  append([]string(nil), q.notStarted...),
		Interrupted: append([]string(nil), q.interrupted...),
	}
}
