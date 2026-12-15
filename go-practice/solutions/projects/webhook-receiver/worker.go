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
func (m *MemoryDeadLetters) Add(_ context.Context, d DeadLetter) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.items = append(m.items, d)
	return nil
}

// List returns a copy of the dead letters, oldest first.
func (m *MemoryDeadLetters) List() []DeadLetter {
	m.mu.Lock()
	defer m.mu.Unlock()
	return append([]DeadLetter(nil), m.items...)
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
// Jitter stops a thousand failed events all retrying at the same instant.
//
//	Backoff(1, 100ms, 2s, 0)   = 50ms
//	Backoff(1, 100ms, 2s, 0.5) = 75ms
//	Backoff(3, 100ms, 2s, 0)   = 200ms
//	Backoff(99, 100ms, 2s, 0)  = 1s   (capped, no overflow)
func Backoff(attempt int, base, max time.Duration, r float64) time.Duration {
	d := base
	// Doubling in a loop, stopping at max, can't overflow the way
	// base << (attempt-1) can for large attempts.
	for i := 1; i < attempt && d < max; i++ {
		d *= 2
	}
	if d > max {
		d = max
	}
	if r < 0 {
		r = 0
	} else if r >= 1 {
		r = 0.999999
	}
	half := d / 2
	return half + time.Duration(r*float64(d-half))
}

// Worker takes events off a Queue and runs the handler for each event's type,
// retrying failures with backoff and dead-lettering events that never succeed.
// Zero-valued optional fields get defaults.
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
	for {
		e, err := w.Queue.Dequeue(ctx)
		switch {
		case errors.Is(err, ErrQueueClosed):
			return nil
		case ctx.Err() != nil:
			return nil // graceful stop
		case err != nil:
			return err
		}
		w.Process(ctx, e)
	}
}

// Process handles one event: dispatch by type, retry with backoff, and
// dead-letter after MaxAttempts failures. If ctx is cancelled while waiting
// to retry, the event is dead-lettered at once rather than lost.
func (w *Worker) Process(ctx context.Context, e Event) Outcome {
	log := w.logger()
	h, ok := w.Handlers[e.Type]
	if !ok {
		// Pennypost sends many event types; ignoring ones we don't use
		// is normal, not an error.
		log.InfoContext(ctx, "no handler; skipping", "event_id", e.ID, "type", e.Type)
		return OutcomeSkipped
	}

	maxAttempts := w.maxAttempts()
	var (
		lastErr  error
		attempts int
		reason   string
	)
	for attempts = 1; ; attempts++ {
		lastErr = h(ctx, e)
		if lastErr == nil {
			return OutcomeHandled
		}
		log.WarnContext(ctx, "handler failed", "event_id", e.ID, "attempt", attempts, "err", lastErr)
		if attempts >= maxAttempts {
			reason = lastErr.Error()
			break
		}
		delay := Backoff(attempts, w.baseDelay(), w.maxDelay(), w.jitter())
		if err := w.sleep(ctx, delay); err != nil {
			reason = lastErr.Error() + " (worker stopped before retrying)"
			break
		}
	}

	dl := DeadLetter{Event: e, Attempts: attempts, LastError: reason, FailedAt: w.now()}
	// ctx may already be cancelled (shutdown), but the dead letter must
	// still be saved: WithoutCancel keeps ctx's values, drops its cancel.
	if err := w.DeadLetters.Add(context.WithoutCancel(ctx), dl); err != nil {
		log.ErrorContext(ctx, "dead-letter write failed; event lost", "event_id", e.ID, "err", err)
	}
	log.ErrorContext(ctx, "event dead-lettered", "event_id", e.ID, "attempts", attempts)
	return OutcomeDeadLettered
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

func (w *Worker) sleep(ctx context.Context, d time.Duration) error {
	if w.Sleep != nil {
		return w.Sleep(ctx, d)
	}
	t := time.NewTimer(d)
	defer t.Stop()
	select {
	case <-t.C:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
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
