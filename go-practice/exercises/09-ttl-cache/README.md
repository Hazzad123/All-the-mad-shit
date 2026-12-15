# 09 · ttl-cache: a generic cache with expiry

**Keystone lessons (Go in Practice):** Generics, When They Help (`go-generics`), Sharing Memory Safely (`go-sync`), Fakes, Stubs & httptest (`go-test-doubles`, on controlling time), Types, Structs & Zero Values (`go-types-structs`).

## Context

Juniper Health's appointment service looks up clinic opening hours on every request, and the clinic directory service is slow. The data changes maybe once a day. A cache with a short time-to-live (TTL) would cut most of those calls. The team also wants to cache sessions and feature flags, with different key and value types, so the cache should be **generic** instead of being written three times.

## What to build

In `exercises/09-ttl-cache/cache.go`:

```go
func New[K comparable, V any](now func() time.Time) *Cache[K, V]

func (c *Cache[K, V]) Set(k K, v V, ttl time.Duration)
func (c *Cache[K, V]) Get(k K) (V, bool)
func (c *Cache[K, V]) Delete(k K)
func (c *Cache[K, V]) Purge() int
func (c *Cache[K, V]) Len() int
```

- `ttl <= 0` means the entry never expires. Setting a key again replaces its value **and** restarts its TTL.
- An entry expires at **exactly** `set time + ttl`. From that moment `Get` returns `(zero value, false)` and deletes it.
- `Purge` removes all expired entries and returns how many it removed. `Len` counts everything stored, expired or not.
- `now == nil` means `time.Now`. Every method is safe for concurrent use.

## Acceptance criteria

| Test | Steps | Expected |
|---|---|---|
| Get_Missing | `Get("nope")` on empty cache | `(0, false)` |
| SetGet | `Set("session:42", "ann", 1m)`, `Get` | `("ann", true)` |
| Expiry | ttl 10m, wait 1m | found |
| | ttl 10m, wait 10m − 1ns | found |
| | ttl 10m, wait exactly 10m | `(0, false)` |
| | ttl 10m, wait 1h | `(0, false)` |
| | ttl 0, wait a year | found |
| | ttl −1s, wait a day | found |
| Set_OverwriteResetsTTL | set 1m, +50s, set again 1m, +50s | `(2, true)` |
| Delete | delete `a` and a missing key | `a` gone, `b` still there, no panic |
| Purge | 1m, 2m, 5m, forever; purge at +0 then +2m | 0, then 2; `Len` 2; 5m still there; purge again 0 |
| GenericTypes | `Cache[int, patient]` | struct values work; missing gives zero `patient{}` |
| NilClockUsesRealTime | `New(nil)` | still works |
| ConcurrentUse | 16 goroutines doing everything | no races under `-race` |

## How to run

From `go-practice/`:

```bash
go test -race ./exercises/09-ttl-cache/
go test -race -v -run TestExpiry ./exercises/09-ttl-cache/
```

## Hints

1. Inside a generic function, `var zero V` gives you the zero value of whatever `V` turns out to be.
2. Store the absolute expiry time (`now().Add(ttl)`), not the TTL, and use the zero `time.Time` to mean "never".
3. "Expired" is `!expiresAt.IsZero() && !now.Before(expiresAt)`. Write it once as a method on `entry` and use it in `Get` and `Purge`.
4. Every method touches the map, so every method takes the mutex (`c.mu.Lock(); defer c.mu.Unlock()`). Reads too: a map read during a write is a data race.
5. Deleting from a map while you `range` over it is allowed in Go.

## What to search for

- "golang generics type parameters comparable any"
- "golang generic struct methods"
- "golang zero value of generic type"
- "golang delete from map during range"
- "cache TTL lazy expiration vs active expiration"
- Docs: go.dev/doc/tutorial/generics, pkg.go.dev/sync#Mutex, pkg.go.dev/time

## Stretch goals

- Swap `sync.Mutex` for `sync.RWMutex`. Why can't `Get` simply use `RLock` as written? (Hint: it deletes.)
- Add a `GetOrLoad(k, ttl, load func() (V, error))` that calls `load` only once even when 50 goroutines miss at the same time.
- Add a maximum size with least-recently-used eviction using `container/list`.

## What you'll have learned

- Writing a generic type with `comparable` and `any` constraints, and why `New` needs explicit type arguments.
- Expiry logic with absolute times and an injected clock.
- Lazy expiry on read plus periodic purging.
- Making a type safe for concurrent use with a mutex, and proving it with `-race`.
