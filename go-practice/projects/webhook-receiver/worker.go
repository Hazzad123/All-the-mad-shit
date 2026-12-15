package webhook

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"math/rand/v2"
	"sync"
	"time"
)

// EventHandler does the business work for one event type.
type EventHandler func(ctx context.Context, e Event) error

// DeadLetter is an event that failed every attempt, kept for a human (or a
// replay tool) to look at.
type DeadLetter struct {
	Event     Event
	Attempts  int
	LastError string
	FailedAt  time.Time
}

// DeadLetterStore keeps events that couldn't be processed.
type DeadLetterStore interface {
	Add(ctx context.Context, d DeadLetter) error
}

// MemoryDeadLetters is an in-memory DeadLetterStore, safe for concurrent use.
type MemoryDeadLetters struct {
	mu    sync.Mutex
	items []DeadLetter
}

// Add implements DeadLetterStore.
func (m *MemoryDeadLetters) Add(ctx context.Context, d DeadLetter) error {
	// TODO: implement (M4).
	return errors.New("not implemented")
}

// List returns a copy of the dead letters, oldest first.
func (m *MemoryDeadLetters) List() []DeadLetter {
	// TODO: implement (M4).
	return nil
}

// Outcome says what Process did with an event.
type Outcome int

const (
	OutcomeHandled      Outcome = iota // a handler succeeded
	OutcomeSkipped                     // no handler for this type
	OutcomeDeadLettered                // every attempt failed (or we shut down mid-retry)
)

func (o Outcome) String() string {
	switch o {
	case OutcomeHandled:
		return "handled"
	case OutcomeSkipped:
		return "skipped"
	case OutcomeDeadLettered:
		return "dead-lettered"
	}
	return "unknown"
}

// Backoff returns how long to wait after failed attempt number attempt
// (1-based): the exponential delay base*2^(attempt-1), capped at max, with
// "equal jitter": half of it fixed, plus r (in [0,1)) times the other half.
//
//	Backoff(1, 100ms, 2s, 0)   = 50ms
//	Backoff(1, 100ms, 2s, 0.5) = 75ms
//	Backoff(3, 100ms, 2s, 0)   = 200ms
//	Backoff(99, 100ms, 2s, 0)  = 1s   (capped, no overflow)
func Backoff(attempt int, base, max time.Duration, r float64) time.Duration {
	// TODO: implement (M4).
	return 0
}

// Worker takes events off a Queue and runs the handler for each event's type,
// retrying failures with backoff and dead-lettering events that never succeed.
// Zero-valued optional fields get defaults (see the helper methods below).
type Worker struct {
	Queue       Queue
	Handlers    map[string]EventHandler // by event type; other types are skipped
	DeadLetters DeadLetterStore

	MaxAttempts int           // total tries per event; default 5
	BaseDelay   time.Duration // default 1s
	MaxDelay    time.Duration // default 1m

	// Sleep waits d or until ctx is done (returning ctx.Err()). Default:
	// a real timer. Tests inject one that returns at once.
	Sleep func(ctx context.Context, d time.Duration) error
	// Jitter returns a number in [0,1). Default: math/rand/v2.Float64.
	Jitter func() float64
	Clock  Clock        // default: real time
	Logger *slog.Logger // default: discard
}

// Run processes events until the queue is closed and drained (returns nil),
// or ctx is cancelled (returns nil after the current event). Any other
// Dequeue error is returned. Several goroutines may Run one Worker.
func (w *Worker) Run(ctx context.Context) error {
	// TODO: implement (M4).
	return errors.New("not implemented")
}

// Process handles one event: dispatch by type (no handler: OutcomeSkipped),
// call the handler up to MaxAttempts times, sleeping Backoff(attempt, ...)
// between tries, and dead-letter it (Attempts, last error, FailedAt from the
// clock) if it never succeeds. If Sleep fails because ctx was cancelled,
// dead-letter it at once rather than lose it.
func (w *Worker) Process(ctx context.Context, e Event) Outcome {
	// TODO: implement (M4).
	return OutcomeSkipped
}

func (w *Worker) maxAttempts() int {
	if w.MaxAttempts > 0 {
		return w.MaxAttempts
	}
	return 5
}

func (w *Worker) baseDelay() time.Duration {
	if w.BaseDelay > 0 {
		return w.BaseDelay
	}
	return time.Second
}

func (w *Worker) maxDelay() time.Duration {
	if w.MaxDelay > 0 {
		return w.MaxDelay
	}
	return time.Minute
}

func (w *Worker) jitter() float64 {
	if w.Jitter != nil {
		return w.Jitter()
	}
	return rand.Float64()
}

// sleep calls w.Sleep if set; otherwise it waits on a timer, returning early
// with ctx.Err() if ctx is done first.
func (w *Worker) sleep(ctx context.Context, d time.Duration) error {
	if w.Sleep != nil {
		return w.Sleep(ctx, d)
	}
	// TODO: implement the real sleep (M4): time.NewTimer + select on ctx.Done().
	return errors.New("not implemented")
}

func (w *Worker) now() time.Time {
	if w.Clock != nil {
		return w.Clock.Now()
	}
	return time.Now()
}

func (w *Worker) logger() *slog.Logger {
	if w.Logger != nil {
		return w.Logger
	}
	return slog.New(slog.NewTextHandler(io.Discard, nil))
}
