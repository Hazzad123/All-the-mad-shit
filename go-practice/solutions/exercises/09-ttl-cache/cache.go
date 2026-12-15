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

// expired reports whether e has expired at now. An entry expires at exactly
// its expiry time, not one tick later.
func (e entry[V]) expired(now time.Time) bool {
	return !e.expiresAt.IsZero() && !now.Before(e.expiresAt)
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
	if now == nil {
		now = time.Now
	}
	return &Cache[K, V]{now: now, items: make(map[K]entry[V])}
}

// Set stores v under k for ttl. A ttl <= 0 means the entry never expires.
// Setting an existing key replaces its value and its expiry.
func (c *Cache[K, V]) Set(k K, v V, ttl time.Duration) {
	e := entry[V]{value: v}
	if ttl > 0 {
		e.expiresAt = c.now().Add(ttl)
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	c.items[k] = e
}

// Get returns the value for k and true, or the zero value of V and false if
// k is missing or expired. Expired entries are deleted as they are found.
func (c *Cache[K, V]) Get(k K) (V, bool) {
	now := c.now()
	c.mu.Lock()
	defer c.mu.Unlock()

	e, ok := c.items[k]
	if !ok {
		var zero V // the zero value of whatever V is
		return zero, false
	}
	if e.expired(now) {
		delete(c.items, k)
		var zero V
		return zero, false
	}
	return e.value, true
}

// Delete removes k. Deleting a missing key does nothing.
func (c *Cache[K, V]) Delete(k K) {
	c.mu.Lock()
	defer c.mu.Unlock()
	delete(c.items, k)
}

// Purge removes every expired entry and returns how many it removed. Call it
// from time to time (say, once a minute) so expired entries that nobody asks
// for again don't use memory forever.
func (c *Cache[K, V]) Purge() int {
	now := c.now()
	c.mu.Lock()
	defer c.mu.Unlock()

	removed := 0
	for k, e := range c.items {
		if e.expired(now) {
			delete(c.items, k) // deleting during range is allowed in Go
			removed++
		}
	}
	return removed
}

// Len returns the number of entries, including expired ones that haven't
// been removed yet.
func (c *Cache[K, V]) Len() int {
	c.mu.Lock()
	defer c.mu.Unlock()
	return len(c.items)
}
