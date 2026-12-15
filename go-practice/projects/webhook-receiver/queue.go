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
func (q *MemoryQueue) Enqueue(ctx context.Context, e Event) error {
	// TODO: implement (M4).
	return errors.New("not implemented")
}

// Dequeue implements Queue. After Close it keeps returning buffered events
// until the queue is empty, then ErrQueueClosed.
func (q *MemoryQueue) Dequeue(ctx context.Context) (Event, error) {
	// TODO: implement (M4).
	return Event{}, errors.New("not implemented")
}

// Close stops new events being enqueued. Workers drain what's left.
// Calling it twice must not panic.
func (q *MemoryQueue) Close() {
	// TODO: implement (M4).
}

// Len returns the number of events waiting.
func (q *MemoryQueue) Len() int { return len(q.ch) }
