package pipeline

import (
	"sync"
	"testing"
	"time"
)

func TestM1_SendAndReceiveInOrder(t *testing.T) {
	c := newClock()
	q := NewQueue(c.Now, 30*time.Second, 3)
	id1, id2, id3 := q.Send([]byte("a")), q.Send([]byte("b")), q.Send([]byte("c"))
	if id1 != "m-1" || id2 != "m-2" || id3 != "m-3" {
		t.Fatalf("IDs = %s %s %s, want m-1 m-2 m-3", id1, id2, id3)
	}
	got := q.Receive(2)
	if len(got) != 2 || string(got[0].Body) != "a" || string(got[1].Body) != "b" {
		t.Fatalf("Receive(2) = %+v, want the first two messages in order", got)
	}
	if got[0].ReceiveCount != 1 {
		t.Errorf("ReceiveCount = %d, want 1 after the first receive", got[0].ReceiveCount)
	}
	if q.Len() != 3 {
		t.Errorf("Len = %d, want 3: received messages stay on the queue until deleted", q.Len())
	}
}

func TestM1_ReceivedMessagesAreInvisibleUntilTimeout(t *testing.T) {
	c := newClock()
	q := NewQueue(c.Now, 30*time.Second, 3)
	q.Send([]byte("a"))
	q.Receive(10)
	if got := q.Receive(10); len(got) != 0 {
		t.Fatalf("got %d messages straight after receiving, want 0 while invisible", len(got))
	}
	c.Advance(29 * time.Second)
	if got := q.Receive(10); len(got) != 0 {
		t.Fatalf("got a message at 29s, want it invisible until the 30s timeout")
	}
	c.Advance(time.Second)
	got := q.Receive(10)
	if len(got) != 1 || got[0].ReceiveCount != 2 {
		t.Fatalf("after the timeout got %+v, want the message again with ReceiveCount 2", got)
	}
}

func TestM1_DeleteRemovesTheMessage(t *testing.T) {
	c := newClock()
	q := NewQueue(c.Now, 30*time.Second, 3)
	q.Send([]byte("a"))
	got := q.Receive(1)
	if len(got) != 1 {
		t.Fatalf("Receive(1) returned %d messages, want 1", len(got))
	}
	q.Delete(got[0].ID)
	q.Delete("m-999") // unknown IDs are ignored
	c.Advance(time.Minute)
	if again := q.Receive(10); len(again) != 0 || q.Len() != 0 {
		t.Fatalf("deleted message came back (%d) or Len = %d, want gone", len(again), q.Len())
	}
}

func TestM1_FailingMessageMovesToDLQ(t *testing.T) {
	c := newClock()
	q := NewQueue(c.Now, 10*time.Second, 3)
	q.Send([]byte("poison"))
	for i := 1; i <= 3; i++ {
		if got := q.Receive(1); len(got) != 1 {
			t.Fatalf("receive %d: got %d messages, want 1 (maxReceive is 3)", i, len(got))
		}
		c.Advance(10 * time.Second) // never deleted: the consumer keeps failing
	}
	if got := q.Receive(1); len(got) != 0 {
		t.Fatalf("4th receive returned the message, want it moved to the DLQ instead")
	}
	dlq := q.DLQ()
	if len(dlq) != 1 || string(dlq[0].Body) != "poison" {
		t.Fatalf("DLQ = %+v, want the poison message", dlq)
	}
	if q.Len() != 0 {
		t.Errorf("Len = %d, want 0: the message left the main queue", q.Len())
	}
}

func TestM1_RedriveMovesMessagesBack(t *testing.T) {
	c := newClock()
	q := NewQueue(c.Now, 10*time.Second, 1)
	q.Send([]byte("x"))
	q.Receive(1)
	c.Advance(10 * time.Second)
	q.Receive(1) // second receive exceeds maxReceive 1: moved to the DLQ
	if n := q.Redrive(); n != 1 {
		t.Fatalf("Redrive = %d, want 1", n)
	}
	if len(q.DLQ()) != 0 {
		t.Errorf("DLQ not empty after redrive")
	}
	got := q.Receive(1)
	if len(got) != 1 || got[0].ReceiveCount != 1 {
		t.Fatalf("after redrive got %+v, want the message visible with ReceiveCount reset (now 1)", got)
	}
}

func TestM1_ConcurrentReceiversNeverGetTheSameMessage(t *testing.T) {
	c := newClock()
	q := NewQueue(c.Now, time.Minute, 3)
	for i := 0; i < 200; i++ {
		q.Send([]byte("job"))
	}
	var mu sync.Mutex
	seen := map[string]int{}
	var wg sync.WaitGroup
	for w := 0; w < 8; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for {
				msgs := q.Receive(5)
				if len(msgs) == 0 {
					return
				}
				mu.Lock()
				for _, m := range msgs {
					seen[m.ID]++
				}
				mu.Unlock()
			}
		}()
	}
	wg.Wait()
	if len(seen) != 200 {
		t.Fatalf("received %d distinct messages, want 200", len(seen))
	}
	for id, n := range seen {
		if n != 1 {
			t.Fatalf("message %s delivered %d times within its visibility timeout, want 1", id, n)
		}
	}
}
