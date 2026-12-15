// Package conditionalstore is an in-memory key-value store with
// DynamoDB-style conditional writes, so you can learn the patterns without
// an AWS account.
package conditionalstore

import (
	"errors"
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

// Store is safe for concurrent use. The zero value is not usable; call New.
type Store struct {
	mu    sync.Mutex
	items map[string]Item
}

// New returns an empty Store.
func New() *Store {
	return &Store{items: make(map[string]Item)}
}

// PutIfAbsent stores a copy of item only if no item with its key exists,
// like a PutItem with ConditionExpression "attribute_not_exists(pk)". The
// stored item has Version 1. If the key exists it returns an error wrapping
// ErrConditionFailed.
//
// Like DynamoDB TTL, expiry is lazy: an expired item still occupies its key
// here until it is overwritten or deleted, even though Get hides it.
func (s *Store) PutIfAbsent(item Item) error {
	// TODO
	return errors.New("not implemented")
}

// Get returns a copy of the item with key, or an error wrapping ErrNotFound
// if it doesn't exist or has expired at now (an item expires at exactly
// ExpiresAt; a zero ExpiresAt never expires).
func (s *Store) Get(key string, now time.Time) (Item, error) {
	// TODO
	return Item{}, errors.New("not implemented")
}

// IncrementIfBelow adds 1 to the counter field of the item with key, but
// only if its current value (0 if unset) is below max, like an UpdateItem
// with "SET #f = if_not_exists(#f, 0) + 1" and the condition "#f < :max".
// It returns the new value and bumps Version. It returns ErrNotFound if the
// item doesn't exist, or ErrConditionFailed if the counter is already at max.
func (s *Store) IncrementIfBelow(key, field string, max int) (int, error) {
	// TODO
	return 0, errors.New("not implemented")
}

// UpdateIfVersion replaces the stored item with a copy of item, but only if
// the stored Version equals expectedVersion (optimistic locking, like a
// condition "version = :expected"). The stored copy gets Version
// expectedVersion+1. It returns ErrNotFound if there is no such item, or
// ErrConditionFailed if someone else changed it first.
func (s *Store) UpdateIfVersion(item Item, expectedVersion int) error {
	// TODO
	return errors.New("not implemented")
}
