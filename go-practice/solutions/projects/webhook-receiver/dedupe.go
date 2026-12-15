package webhook

import (
	"context"
	"sync"
	"time"
)

// Deduper remembers which event ids have been accepted, so a redelivery of
// the same event is acknowledged but not processed again.
type Deduper interface {
	// Claim records id and returns true if it hasn't been claimed within
	// the TTL; it returns false for a duplicate. It must be atomic: of
	// several concurrent claims for one id, exactly one gets true.
	Claim(ctx context.Context, id string) (bool, error)
	// Release forgets id, so a later delivery of it is accepted again.
	// Call it when the event couldn't be enqueued after all.
	Release(ctx context.Context, id string) error
}

// MemoryDedupe is an in-memory Deduper whose entries expire after a TTL.
// (In production: a DynamoDB conditional put with a TTL attribute, or Redis
// SET NX EX.)
type MemoryDedupe struct {
	mu     sync.Mutex
	ttl    time.Duration
	clock  Clock
	seen   map[string]time.Time // id -> expiry
	claims int
}

// NewMemoryDedupe returns a MemoryDedupe that remembers ids for ttl.
func NewMemoryDedupe(ttl time.Duration, clock Clock) *MemoryDedupe {
	return &MemoryDedupe{ttl: ttl, clock: clock, seen: make(map[string]time.Time)}
}

// Claim implements Deduper.
func (d *MemoryDedupe) Claim(_ context.Context, id string) (bool, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	now := d.clock.Now()
	if exp, ok := d.seen[id]; ok && now.Before(exp) {
		return false, nil
	}
	d.seen[id] = now.Add(d.ttl)

	// Sweep expired ids now and then so the map doesn't grow forever.
	d.claims++
	if d.claims%1024 == 0 {
		for k, exp := range d.seen {
			if !now.Before(exp) {
				delete(d.seen, k)
			}
		}
	}
	return true, nil
}

// Release implements Deduper.
func (d *MemoryDedupe) Release(_ context.Context, id string) error {
	d.mu.Lock()
	defer d.mu.Unlock()
	delete(d.seen, id)
	return nil
}
