package webhook

import (
	"context"
	"errors"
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
type MemoryDedupe struct {
	mu    sync.Mutex
	ttl   time.Duration
	clock Clock
	seen  map[string]time.Time // id -> expiry
}

// NewMemoryDedupe returns a MemoryDedupe that remembers ids for ttl.
func NewMemoryDedupe(ttl time.Duration, clock Clock) *MemoryDedupe {
	return &MemoryDedupe{ttl: ttl, clock: clock, seen: make(map[string]time.Time)}
}

// Claim implements Deduper. An id claimed at time T is a duplicate until
// T+ttl (exclusive).
func (d *MemoryDedupe) Claim(ctx context.Context, id string) (bool, error) {
	// TODO: implement (M3).
	return false, errors.New("not implemented")
}

// Release implements Deduper.
func (d *MemoryDedupe) Release(ctx context.Context, id string) error {
	// TODO: implement (M3).
	return errors.New("not implemented")
}
