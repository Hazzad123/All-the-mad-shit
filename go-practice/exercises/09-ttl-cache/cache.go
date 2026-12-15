// Package ttlcache is a small in-memory cache whose entries expire.
package ttlcache

import (
	"sync"
	"time"
)

// entry is one cached value. A zero expiresAt means "never expires".
type entry[V any] struct {
	value     V
	expiresAt time.Time
}

// Cache maps keys of type K to values of type V, each with its own
// time-to-live. It is safe for concurrent use. Build one with New.
type Cache[K comparable, V any] struct {
	now func() time.Time

	mu    sync.Mutex
	items map[K]entry[V]
}

// New returns an empty cache that reads the time from now (time.Now if nil).
//
// Go can't infer K and V from the arguments here, so callers write
// New[string, int](clock).
func New[K comparable, V any](now func() time.Time) *Cache[K, V] {
	// TODO: default now to time.Now and make the map.
	return &Cache[K, V]{}
}

// Set stores v under k for ttl. A ttl <= 0 means the entry never expires.
// Setting an existing key replaces its value and its expiry.
func (c *Cache[K, V]) Set(k K, v V, ttl time.Duration) {
	// TODO
}

// Get returns the value for k and true, or the zero value of V and false if
// k is missing or expired. Expired entries are deleted as they are found.
// An entry expires at exactly its expiry time.
func (c *Cache[K, V]) Get(k K) (V, bool) {
	// TODO
	var zero V
	return zero, false
}

// Delete removes k. Deleting a missing key does nothing.
func (c *Cache[K, V]) Delete(k K) {
	// TODO
}

// Purge removes every expired entry and returns how many it removed.
func (c *Cache[K, V]) Purge() int {
	// TODO
	return 0
}

// Len returns the number of entries, including expired ones that haven't
// been removed yet.
func (c *Cache[K, V]) Len() int {
	// TODO
	return 0
}
