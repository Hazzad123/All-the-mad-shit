package pipeline

// M1: a queue that behaves like SQS: visibility timeouts, receive counts and a dead-letter queue.

import (
	"strconv"
	"sync"
	"time"
)

// Message is one queued message.
type Message struct {
	ID           string
	Body         []byte
	ReceiveCount int // how many times it has been received
}

type entry struct {
	msg          Message
	visibleAfter time.Time // the message can't be received again before this time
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
	q.mu.Lock()
	defer q.mu.Unlock()
	q.nextID++
	id := "m-" + strconv.Itoa(q.nextID)
	q.main = append(q.main, &entry{msg: Message{ID: id, Body: append([]byte(nil), body...)}})
	return id
}

// Receive returns up to max visible messages in the order they were sent, making each invisible for
// the visibility timeout and incrementing its ReceiveCount. A message whose ReceiveCount would exceed
// maxReceive is moved to the dead-letter queue instead of being returned.
func (q *Queue) Receive(max int) []Message {
	q.mu.Lock()
	defer q.mu.Unlock()
	now := q.clock()
	var out []Message
	kept := q.main[:0]
	for _, e := range q.main {
		if len(out) >= max || now.Before(e.visibleAfter) {
			kept = append(kept, e)
			continue
		}
		if e.msg.ReceiveCount >= q.maxReceive {
			q.dlq = append(q.dlq, e.msg) // failed too many times: park it for a human
			continue
		}
		e.msg.ReceiveCount++
		e.visibleAfter = now.Add(q.visibility)
		out = append(out, e.msg)
		kept = append(kept, e)
	}
	q.main = kept
	return out
}

// Delete removes a message (the consumer finished with it). Unknown IDs are ignored.
func (q *Queue) Delete(id string) {
	q.mu.Lock()
	defer q.mu.Unlock()
	for i, e := range q.main {
		if e.msg.ID == id {
			q.main = append(q.main[:i], q.main[i+1:]...)
			return
		}
	}
}

// Len is the number of messages in the main queue, visible or in flight.
func (q *Queue) Len() int {
	q.mu.Lock()
	defer q.mu.Unlock()
	return len(q.main)
}

// DLQ returns a copy of the messages in the dead-letter queue, oldest first.
func (q *Queue) DLQ() []Message {
	q.mu.Lock()
	defer q.mu.Unlock()
	return append([]Message(nil), q.dlq...)
}

// Redrive moves every dead-letter message back to the main queue with ReceiveCount reset to 0,
// visible immediately, and returns how many were moved.
func (q *Queue) Redrive() int {
	q.mu.Lock()
	defer q.mu.Unlock()
	n := len(q.dlq)
	for _, m := range q.dlq {
		m.ReceiveCount = 0
		q.main = append(q.main, &entry{msg: m})
	}
	q.dlq = nil
	return n
}
