package webhook

import (
	"context"
	"errors"
	"sync"
)

// Errors returned by queues.
var (
	ErrQueueFull   = errors.New("queue full")
	ErrQueueClosed = errors.New("queue closed")
)

// Queue carries events from the HTTP handler to the workers. In production
// this would be SQS or similar; MemoryQueue is enough to run locally.
type Queue interface {
	// Enqueue adds e without blocking. It returns ErrQueueFull if there is
	// no room and ErrQueueClosed after Close.
	Enqueue(ctx context.Context, e Event) error
	// Dequeue blocks until an event is available, the queue is closed and
	// empty (ErrQueueClosed), or ctx is done (ctx.Err()).
	Dequeue(ctx context.Context) (Event, error)
}

// MemoryQueue is a bounded in-memory Queue backed by a buffered channel.
type MemoryQueue struct {
	mu     sync.Mutex // guards closed, and makes Close and Enqueue safe together
	closed bool
	ch     chan Event
}

// NewMemoryQueue returns a queue holding up to capacity events.
func NewMemoryQueue(capacity int) *MemoryQueue {
	return &MemoryQueue{ch: make(chan Event, capacity)}
}

// Enqueue implements Queue.
func (q *MemoryQueue) Enqueue(_ context.Context, e Event) error {
	q.mu.Lock()
	defer q.mu.Unlock()
	// Sending on a closed channel panics, hence the flag and the lock.
	if q.closed {
		return ErrQueueClosed
	}
	select {
	case q.ch <- e:
		return nil
	default:
		// Never block the HTTP handler: tell Pennypost to retry later.
		return ErrQueueFull
	}
}

// Dequeue implements Queue. After Close it keeps returning buffered events
// until the queue is empty, then ErrQueueClosed.
func (q *MemoryQueue) Dequeue(ctx context.Context) (Event, error) {
	select {
	case e, ok := <-q.ch:
		if !ok {
			return Event{}, ErrQueueClosed
		}
		return e, nil
	case <-ctx.Done():
		return Event{}, ctx.Err()
	}
}

// Close stops new events being enqueued. Workers drain what's left.
func (q *MemoryQueue) Close() {
	q.mu.Lock()
	defer q.mu.Unlock()
	if !q.closed {
		q.closed = true
		close(q.ch)
	}
}

// Len returns the number of events waiting.
func (q *MemoryQueue) Len() int { return len(q.ch) }
