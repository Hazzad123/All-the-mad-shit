// Package conditionalstore is an in-memory key-value store with
// DynamoDB-style conditional writes, so you can learn the patterns without
// an AWS account.
package conditionalstore

import (
	"errors"
	"fmt"
	"maps"
	"sync"
	"time"
)

var (
	// ErrConditionFailed means a write's condition was false, like
	// DynamoDB's ConditionalCheckFailedException. Nothing was changed.
	ErrConditionFailed = errors.New("conditionalstore: condition failed")
	// ErrNotFound means there is no item with that key (or it has expired).
	ErrNotFound = errors.New("conditionalstore: item not found")
)

// Item is one record, for example a pending sign-in challenge.
type Item struct {
	Key       string
	Data      map[string]string // e.g. "email", "code_hash"
	Counters  map[string]int    // e.g. "attempts", "resends"
	Version   int               // set by the store; bumped on every write
	ExpiresAt time.Time         // zero means never
}

// expired reports whether it has expired at now. An item expires at exactly
// ExpiresAt.
func (it Item) expired(now time.Time) bool {
	return !it.ExpiresAt.IsZero() && !now.Before(it.ExpiresAt)
}

// clone returns a deep copy, so callers and the store never share maps. A
// map is a reference: copying the struct alone would let a caller change
// stored data without the lock, which is a data race.
func (it Item) clone() Item {
	it.Data = maps.Clone(it.Data)
	it.Counters = maps.Clone(it.Counters)
	return it
}

// Store is safe for concurrent use. The zero value is not usable; call New.
type Store struct {
	mu    sync.Mutex
	items map[string]Item
}

// New returns an empty Store.
func New() *Store {
	return &Store{items: make(map[string]Item)}
}

// PutIfAbsent stores item only if no item with its key exists, like a
// PutItem with ConditionExpression "attribute_not_exists(pk)". The stored
// item has Version 1. If the key exists it returns ErrConditionFailed.
//
// Like DynamoDB TTL, expiry is lazy: an expired item still occupies its key
// here until it is overwritten or deleted, even though Get hides it.
func (s *Store) PutIfAbsent(item Item) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	if _, exists := s.items[item.Key]; exists {
		return fmt.Errorf("put %q: %w", item.Key, ErrConditionFailed)
	}
	stored := item.clone()
	stored.Version = 1
	s.items[item.Key] = stored
	return nil
}

// Get returns a copy of the item with key, or ErrNotFound if it doesn't
// exist or has expired at now.
func (s *Store) Get(key string, now time.Time) (Item, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	it, ok := s.items[key]
	if !ok || it.expired(now) {
		return Item{}, fmt.Errorf("get %q: %w", key, ErrNotFound)
	}
	return it.clone(), nil
}

// IncrementIfBelow adds 1 to the counter field of the item with key, but
// only if its current value (0 if unset) is below max, like an UpdateItem
// with "SET #f = if_not_exists(#f, 0) + 1" and the condition "#f < :max".
// It returns the new value and bumps Version. It returns ErrNotFound if the
// item doesn't exist, or ErrConditionFailed if the counter is already at max.
//
// This is how you enforce "at most 5 attempts" without a race: the check and
// the increment happen as one step.
func (s *Store) IncrementIfBelow(key, field string, max int) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	it, ok := s.items[key]
	if !ok {
		return 0, fmt.Errorf("increment %q.%s: %w", key, field, ErrNotFound)
	}
	cur := it.Counters[field] // reading a nil map is fine and gives 0
	if cur >= max {
		return cur, fmt.Errorf("increment %q.%s (at %d, max %d): %w", key, field, cur, max, ErrConditionFailed)
	}
	// it is a copy of the struct, but it.Counters is the stored map. We're
	// under the lock, so changing it in place is safe; we just need to make
	// the map if it doesn't exist yet.
	if it.Counters == nil {
		it.Counters = make(map[string]int)
	}
	it.Counters[field] = cur + 1
	it.Version++
	s.items[key] = it
	return cur + 1, nil
}

// UpdateIfVersion replaces the stored item with item, but only if the stored
// Version equals expectedVersion (optimistic locking, like a condition
// "version = :expected"). The stored copy gets Version expectedVersion+1.
// It returns ErrNotFound if there is no such item, or ErrConditionFailed if
// someone else changed it first: re-read and try again.
func (s *Store) UpdateIfVersion(item Item, expectedVersion int) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	cur, ok := s.items[item.Key]
	if !ok {
		return fmt.Errorf("update %q: %w", item.Key, ErrNotFound)
	}
	if cur.Version != expectedVersion {
		return fmt.Errorf("update %q (version %d, expected %d): %w", item.Key, cur.Version, expectedVersion, ErrConditionFailed)
	}
	stored := item.clone()
	stored.Version = expectedVersion + 1
	s.items[item.Key] = stored
	return nil
}
