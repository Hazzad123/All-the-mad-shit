// Package jobs is a background job runner: a bounded worker pool with
// retries, a dead-letter list, graceful shutdown and stats.
package jobs

import (
	"context"
	"errors"
	"time"
)

// Job is one unit of background work.
type Job struct {
	ID string
	// Run does the work. It must return promptly once ctx is cancelled:
	// that's how a shutdown deadline stops it.
	Run func(ctx context.Context) error
}

// Result reports how a job ended.
type Result struct {
	JobID    string
	Err      error         // nil on success, otherwise the last error
	Attempts int           // how many times Run was called
	Duration time.Duration // from first attempt starting to last attempt ending (Config.Now)
}

// Config configures a Queue. Zero values get sensible defaults.
type Config struct {
	Workers   int // jobs run at the same time; default 1
	QueueSize int // jobs that can wait in the queue; default 100

	// Retries (milestone 2).
	MaxAttempts int                                              // default 1 (no retries)
	BaseDelay   time.Duration                                    // backoff before the 2nd attempt; default 100ms
	MaxDelay    time.Duration                                    // backoff cap; default 10s
	Sleep       func(ctx context.Context, d time.Duration) error // default: a timer that stops early if ctx is cancelled
	Rand        func() float64                                   // returns [0, 1) for jitter; default math/rand/v2.Float64

	// Now is the clock used for durations and dead-letter times; default time.Now.
	Now func() time.Time
}

var (
	// ErrClosed means the queue no longer accepts jobs.
	ErrClosed = errors.New("queue is closed")
	// ErrQueueFull means QueueSize jobs are already waiting.
	ErrQueueFull = errors.New("queue is full")
	// ErrNotFound means Requeue was given an ID that isn't dead-lettered.
	ErrNotFound = errors.New("job not found in dead letters")
)

// Queue runs submitted jobs on a fixed number of worker goroutines.
//
// Use it like this: New, Start, Submit jobs, read Results until it is
// closed, and finish with Close (drain everything) or Shutdown (stop soon).
type Queue struct {
	cfg Config
	// TODO: a buffered channel of jobs, a results channel, a mutex, and
	// whatever state later milestones need (dead letters, counters...).
}

// New returns a Queue, filling in defaults for zero Config fields. Call
// Start to begin processing.
func New(cfg Config) *Queue {
	// TODO: apply defaults and make the channels.
	return &Queue{cfg: cfg}
}

// Results returns the channel every finished job's Result is sent on. It is
// closed once all workers have exited.
func (q *Queue) Results() <-chan Result {
	// TODO
	return nil
}

// Submit adds a job to the queue without blocking. It returns an error for
// a job with no ID or Run func, ErrClosed after Close, Shutdown or
// cancellation of Start's context, and ErrQueueFull if the queue is full.
func (q *Queue) Submit(job Job) error {
	// TODO
	return errors.New("not implemented")
}

// Start launches cfg.Workers worker goroutines. Calling it more than once
// does nothing.
//
// When ctx is cancelled the queue stops taking new jobs: Submit returns
// ErrClosed and workers don't pick up anything else. Jobs already running
// carry on (milestone 4).
func (q *Queue) Start(ctx context.Context) {
	// TODO
}

// Close stops the queue accepting jobs. Workers finish everything already
// queued, then exit, and Results is closed.
func (q *Queue) Close() {
	// TODO
}

// Wait blocks until every worker has exited.
func (q *Queue) Wait() {
	// TODO
}

// sleepCtx waits for d, or returns ctx.Err() early if ctx is cancelled.
// Use it as the default Config.Sleep.
func sleepCtx(ctx context.Context, d time.Duration) error {
	// TODO (milestone 4): time.Sleep can't be interrupted; use a timer
	// and select on ctx.Done().
	return nil
}
