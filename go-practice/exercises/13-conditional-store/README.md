# 13 · conditional-store: DynamoDB-style conditional writes

**Keystone lessons (Go in Practice):** Sharing Memory Safely (`go-sync`), Races, Leaks & Deadlocks (`go-races-leaks`), Errors Are Values (`go-errors`), Slices & Maps Without Surprises (`go-slices-maps`, on maps being references).

## Context

Juniper Health stores pending sign-in challenges in DynamoDB. Each challenge has a code hash, an expiry, and counters for verification attempts and resends. Last month, a user's phone and laptop raced each other: both read `attempts = 4`, both wrote `attempts = 5`, and a sixth guess slipped through. The fix is to use **conditional writes** everywhere, so the check and the write happen as a single step.

To practise the patterns (and to give the team a fake for unit tests), you'll build an in-memory store with the same semantics.

## What to build

In `exercises/13-conditional-store/store.go` (types, errors and `New` are there):

```go
func (s *Store) PutIfAbsent(item Item) error
func (s *Store) Get(key string, now time.Time) (Item, error)
func (s *Store) IncrementIfBelow(key, field string, max int) (int, error)
func (s *Store) UpdateIfVersion(item Item, expectedVersion int) error
```

| Method | DynamoDB equivalent | Succeeds when | Otherwise |
|---|---|---|---|
| `PutIfAbsent` | `PutItem` + `attribute_not_exists(pk)` | key not present; stores `Version 1` | `ErrConditionFailed` |
| `Get` | `GetItem` + filtering on `expiresAt` | present and `now < ExpiresAt` (zero = never) | `ErrNotFound` |
| `IncrementIfBelow` | `UpdateItem SET f = if_not_exists(f,0)+1` + `f < :max` | counter < max; returns the new value, `Version++` | `ErrNotFound` / `ErrConditionFailed` |
| `UpdateIfVersion` | `PutItem` + `version = :expected` | stored `Version == expectedVersion`; stores with `expectedVersion+1` | `ErrNotFound` / `ErrConditionFailed` |

- Wrap errors with context, so `errors.Is` still matches.
- A failed condition changes **nothing**.
- Store and return **copies** (`maps.Clone`), so callers can never change stored data without the lock.
- Everything is safe for concurrent use, and the tests hammer it under `-race`.

## Acceptance criteria

| Test | Steps | Expected |
|---|---|---|
| PutIfAbsent | put `ch_1`; put `ch_1` again with another email | nil, Version 1; then `ErrConditionFailed` and the original email kept |
| Get | `ch_1` expires at t0+15m | present at t0 and t0+14m59s; `ErrNotFound` at exactly t0+15m and at t0+1h |
| | zero `ExpiresAt`, a year later | present |
| | missing key | `ErrNotFound` |
| CopiesAreIndependent | change the map after `PutIfAbsent` / after `Get` | stored item unchanged |
| IncrementIfBelow | 3 increments, max 3 | 1, 2, 3; 4th gives `ErrConditionFailed`; counter 3; Version 4 |
| | other counter / missing key / max 0 | 1 / `ErrNotFound` / `ErrConditionFailed` |
| UpdateIfVersion | update at version 1 | ok, Version 2 |
| | stale update at version 1 again | `ErrConditionFailed`, data unchanged |
| | missing key | `ErrNotFound` |
| Concurrent_PutIfAbsentHasOneWinner | 100 goroutines put the same key | exactly 1 ok, 99 `ErrConditionFailed` |
| Concurrent_IncrementNeverPassesMax | 100 goroutines increment, max 5 | exactly 5 succeed, counter 5 |
| Concurrent_OptimisticLockingLosesNoUpdates | 50 goroutines read, modify and update with retry | `n == 50`, Version 51 |

## How to run

From `go-practice/`, always with `-race`:

```bash
go test -race ./exercises/13-conditional-store/
go test -race -v -run TestConcurrent ./exercises/13-conditional-store/
```

## Hints

1. Each method is "lock, check the condition, write, unlock". Use `s.mu.Lock()` and `defer s.mu.Unlock()` at the top. Never check under one lock and write under another.
2. A struct copy still shares its maps, because a map value is a reference. Write a `clone()` helper using `maps.Clone` for `Data` and `Counters`, and use it when storing **and** when returning.
3. "Expired" is `!it.ExpiresAt.IsZero() && !now.Before(it.ExpiresAt)`.
4. Reading `it.Counters[field]` on a nil map gives 0, but writing to a nil map panics. Make the map first if it's nil.
5. Wrap with context: `fmt.Errorf("update %q (version %d, expected %d): %w", key, cur.Version, expected, ErrConditionFailed)`.

## What to search for

- "DynamoDB conditional writes ConditionExpression attribute_not_exists"
- "DynamoDB optimistic locking version number"
- "DynamoDB TTL expired items still returned"
- "golang maps.Clone deep copy struct with map"
- "golang check then act race condition mutex"
- Docs: pkg.go.dev/sync, pkg.go.dev/maps, docs.aws.amazon.com/amazondynamodb/latest/developerguide/Expressions.ConditionExpressions.html

## Stretch goals

- Add `PutIfAbsentOrExpired(item, now)`, the real pattern for re-creating a challenge after the old one expired.
- Define a `ChallengeStore` interface with these methods, and write a second implementation against the AWS SDK (in your own project) that passes the same tests.
- Add `DeleteIfVersion` and a background sweeper that removes expired items.

## What you'll have learned

- Conditional writes: why "check then write" must be atomic, and how DynamoDB expresses it.
- Optimistic locking with version numbers, and the read-modify-write retry loop.
- Why maps inside structs need deep copies when shared across goroutines.
- Testing for race conditions by hammering code with goroutines under `-race`.
