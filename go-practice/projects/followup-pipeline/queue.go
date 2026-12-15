package pipeline

// M1: a queue that behaves like SQS: visibility timeouts, receive counts and a dead-letter queue.

import (
	"sync"
	"time"
)

// Message is one queued message.
type Message struct {
	ID           string
	Body         []byte
	ReceiveCount int // how many times it has been received
}

// entry is a message plus when it may be received again. You may change the queue's internals freely.
type entry struct {
	msg          Message
	visibleAfter time.Time
}

// Queue is an in-memory queue with SQS-like delivery. Safe for concurrent use.
type Queue struct {
	mu         sync.Mutex
	clock      Clock
	visibility time.Duration
	maxReceive int
	nextID     int
	main       []*entry
	dlq        []Message
}

// NewQueue returns a queue. A received message stays invisible for `visibility`; if it is not
// deleted by then it can be received again. A message received more than maxReceive times is moved
// to the dead-letter queue instead of being delivered.
func NewQueue(clock Clock, visibility time.Duration, maxReceive int) *Queue {
	return &Queue{clock: clock, visibility: visibility, maxReceive: maxReceive}
}

// Send adds a message and returns its ID ("m-1", "m-2", …).
func (q *Queue) Send(body []byte) string {
	// TODO: lock, increment nextID, append an entry with a copy of body, return the ID.
	return ""
}

// Receive returns up to max visible messages in the order they were sent, making each invisible for
// the visibility timeout and incrementing its ReceiveCount. A message whose ReceiveCount would exceed
// maxReceive is moved to the dead-letter queue instead of being returned.
func (q *Queue) Receive(max int) []Message {
	// TODO: lock; walk q.main in order; skip invisible entries (now before visibleAfter);
	// move entries already received maxReceive times to q.dlq; otherwise bump ReceiveCount,
	// set visibleAfter = now + visibility and add a copy to the result. Stop at max.
	return nil
}

// Delete removes a message (the consumer finished with it). Unknown IDs are ignored.
func (q *Queue) Delete(id string) {
	// TODO
}

// Len is the number of messages in the main queue, visible or in flight.
func (q *Queue) Len() int {
	// TODO
	return 0
}

// DLQ returns a copy of the messages in the dead-letter queue, oldest first.
func (q *Queue) DLQ() []Message {
	// TODO
	return nil
}

// Redrive moves every dead-letter message back to the main queue with ReceiveCount reset to 0,
// visible immediately, and returns how many were moved.
func (q *Queue) Redrive() int {
	// TODO
	return 0
}
