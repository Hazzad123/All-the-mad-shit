// Package jobs is a background job runner: a bounded worker pool with
// retries, a dead-letter list, graceful shutdown and stats.
package jobs

import (
	"context"
	"errors"
	"math/rand/v2"
	"sync"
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
	cfg     Config
	jobs    chan Job
	results chan Result
	done    chan struct{} // closed when every worker has exited

	// runCtx is the context jobs run with. It is separate from the Start
	// context on purpose: cancelling Start's ctx stops *new* work, while
	// in-flight jobs keep going until Shutdown's deadline calls forceStop.
	runCtx    context.Context
	forceStop context.CancelFunc

	mu          sync.Mutex // guards everything below
	started     bool
	closed      bool
	stopCtx     context.Context // cancelled when the queue should stop picking up jobs
	stop        context.CancelFunc
	dead        []DeadLetter
	notStarted  []string
	interrupted []string
	stats       counters
}

// New returns a Queue. Call Start to begin processing.
func New(cfg Config) *Queue {
	if cfg.Workers <= 0 {
		cfg.Workers = 1
	}
	if cfg.QueueSize <= 0 {
		cfg.QueueSize = 100
	}
	if cfg.MaxAttempts <= 0 {
		cfg.MaxAttempts = 1
	}
	if cfg.BaseDelay <= 0 {
		cfg.BaseDelay = 100 * time.Millisecond
	}
	if cfg.MaxDelay <= 0 {
		cfg.MaxDelay = 10 * time.Second
	}
	if cfg.Sleep == nil {
		cfg.Sleep = sleepCtx
	}
	if cfg.Rand == nil {
		cfg.Rand = rand.Float64
	}
	if cfg.Now == nil {
		cfg.Now = time.Now
	}
	runCtx, forceStop := context.WithCancel(context.Background())
	return &Queue{
		cfg:       cfg,
		jobs:      make(chan Job, cfg.QueueSize),
		results:   make(chan Result, cfg.QueueSize),
		done:      make(chan struct{}),
		runCtx:    runCtx,
		forceStop: forceStop,
	}
}

// Results returns the channel every finished job's Result is sent on. It is
// closed once all workers have exited. Keep reading it: workers wait until
// their result is received.
func (q *Queue) Results() <-chan Result {
	return q.results
}

// Submit adds a job to the queue. It returns ErrClosed after Close,
// Shutdown or cancellation of Start's context, and ErrQueueFull if the queue
// is full. A job needs an ID and a Run func.
func (q *Queue) Submit(job Job) error {
	if job.ID == "" || job.Run == nil {
		return errors.New("job needs an ID and a Run func")
	}
	q.mu.Lock()
	defer q.mu.Unlock()
	return q.submitLocked(job)
}

// submitLocked enqueues job without blocking. The caller must hold q.mu,
// which is what makes "check closed, then send" safe against Close.
func (q *Queue) submitLocked(job Job) error {
	if q.closed || (q.stopCtx != nil && q.stopCtx.Err() != nil) {
		return ErrClosed
	}
	select {
	case q.jobs <- job:
		q.stats.queued++
		return nil
	default:
		return ErrQueueFull
	}
}

// Start launches the workers. Calling it more than once does nothing.
//
// When ctx is cancelled the queue stops taking new jobs: Submit returns
// ErrClosed and workers don't pick up anything else. Jobs already running
// carry on; call Shutdown to wait for them with a deadline.
func (q *Queue) Start(ctx context.Context) {
	q.mu.Lock()
	if q.started {
		q.mu.Unlock()
		return
	}
	q.started = true
	q.stopCtx, q.stop = context.WithCancel(ctx)
	q.mu.Unlock()

	var wg sync.WaitGroup
	for i := 0; i < q.cfg.Workers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			q.worker()
		}()
	}
	go func() {
		wg.Wait()
		q.drainNotStarted()
		q.stop() // release the context's resources
		close(q.results)
		close(q.done)
	}()
}

// Close stops the queue accepting jobs. Workers finish everything already
// queued, then exit and Results is closed.
func (q *Queue) Close() {
	q.mu.Lock()
	defer q.mu.Unlock()
	if !q.closed {
		q.closed = true
		close(q.jobs) // safe: Submit checks closed under the same lock
	}
}

// Wait blocks until every worker has exited.
func (q *Queue) Wait() {
	<-q.done
}

func (q *Queue) worker() {
	for {
		// Check first: select picks randomly between ready cases, so
		// without this a stopped worker could still grab a queued job.
		if q.stopCtx.Err() != nil {
			return
		}
		select {
		case <-q.stopCtx.Done():
			return
		case job, ok := <-q.jobs:
			if !ok {
				return // closed and drained
			}
			if q.stopCtx.Err() != nil {
				q.mu.Lock()
				q.stats.queued--
				q.notStarted = append(q.notStarted, job.ID)
				q.mu.Unlock()
				return
			}
			q.process(job)
		}
	}
}

// drainNotStarted records jobs still waiting in the queue after the workers
// have stopped.
func (q *Queue) drainNotStarted() {
	q.mu.Lock()
	defer q.mu.Unlock()
	for {
		select {
		case job, ok := <-q.jobs:
			if !ok {
				return
			}
			q.stats.queued--
			q.notStarted = append(q.notStarted, job.ID)
		default:
			return
		}
	}
}

func (q *Queue) process(job Job) {
	q.mu.Lock()
	q.stats.queued--
	q.stats.running++
	q.mu.Unlock()

	start := q.cfg.Now()
	attempts, interrupted, err := q.runWithRetries(job)
	end := q.cfg.Now()

	// Update every counter under one lock so Stats never sees a job
	// counted twice or not at all.
	q.mu.Lock()
	q.stats.running--
	if interrupted {
		q.interrupted = append(q.interrupted, job.ID)
		q.mu.Unlock()
		return
	}
	if err == nil {
		q.stats.succeeded++
	} else {
		q.stats.failed++
		q.dead = append(q.dead, DeadLetter{Job: job, Err: err, Attempts: attempts, FailedAt: end})
	}
	q.stats.finished++
	q.stats.totalDuration += end.Sub(start)
	q.mu.Unlock()

	q.results <- Result{JobID: job.ID, Err: err, Attempts: attempts, Duration: end.Sub(start)}
}

// sleepCtx waits for d, or returns ctx.Err() early if ctx is cancelled.
// (time.Sleep can't be interrupted, which would block shutdown.)
func sleepCtx(ctx context.Context, d time.Duration) error {
	t := time.NewTimer(d)
	defer t.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-t.C:
		return nil
	}
}
