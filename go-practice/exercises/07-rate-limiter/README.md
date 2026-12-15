# 07 · rate-limiter: "you can resend a code in 20 seconds"

**Keystone lessons (Go in Practice):** Sharing Memory Safely (`go-sync`), Fakes, Stubs & httptest (`go-test-doubles`, on controlling time), Races, Leaks & Deadlocks (`go-races-leaks`).

## Context

Juniper Health's sign-up sends a one-time code by email. Someone wrote a script that pressed "Resend" 4,000 times in a minute, which cost us money and got our sending domain flagged. Product wants two limits per email address: **one code every 30 seconds** and **at most 5 codes per hour**. When a request is refused, the app must tell the user how long to wait, which becomes the `Retry-After` header on a 429.

## What to build

In `exercises/07-rate-limiter/limiter.go`:

```go
func New(minInterval time.Duration, maxPerWindow int, window time.Duration,
    now func() time.Time) *Limiter
func (l *Limiter) Allow(key string) (ok bool, retryAfter time.Duration)
```

- **Interval rule:** at least `minInterval` between two *allowed* requests for a key.
- **Window rule:** at most `maxPerWindow` allowed requests in any sliding window of `window`. A request at `t` stops counting at exactly `t + window`.
- Denied requests don't count towards either rule.
- When denied, `retryAfter` is the time until the request *would* be allowed, which is the **longer** of the two rules' waits. When allowed, it's 0.
- `minInterval == 0` or `maxPerWindow <= 0` switches that rule off. `now == nil` means `time.Now`.
- Safe for concurrent use. Run with `-race`.

## Acceptance criteria

Times are relative to the first request. Expected results are `(ok, retryAfter)`.

| Test | Limiter | Calls | Expected |
|---|---|---|---|
| MinInterval | 30s, off | t=0, 0, 10s, 30s, 59s, 60s | ok · (no, 30s) · (no, 20s) · ok · (no, 1s) · ok |
| DeniedRequestsDontCount | 30s, off | t=0, 10s, 30s | ok · (no, 20s) · ok |
| KeysAreIndependent | 30s, off | ann, bo, ann, bo at t=0 | ok · ok · (no, 30s) · (no, 30s) |
| SlidingWindow | off, 3/hour | 0, 1m, 2m, 3m, 59m, 60m, 60m | ok · ok · ok · (no, 57m) · (no, 1m) · ok · (no, 1m) |
| BothRules | 30s, 5/hour | every 30s from 0 to 120s, then 150s, 160s | 5 × ok · (no, 57m30s) · (no, 57m20s) |
| LongerWaitWins | 10m, 2 per 15m | 0, 10m, 12m | ok · ok · (no, 8m) |
| RulesOff | off, off | 100 calls | all ok |
| Concurrent | off, 10/min | 200 goroutines at once on one key | exactly 10 allowed |

## How to run

From `go-practice/`:

```bash
go test -race ./exercises/07-rate-limiter/
go test -race -v -run TestAllow_SlidingWindow ./exercises/07-rate-limiter/
```

## Hints

1. Keep a `map[string][]time.Time` of the *allowed* times for each key, oldest first. Every rule can be answered from that slice.
2. Lock the mutex at the top of `Allow` and `defer` the unlock. "Is there room?" and "record it" must happen under the same lock, or two goroutines can both take the last slot.
3. Pruning: drop times from the front while `!t.After(now.Add(-window))`. That makes a request at 09:00 stop counting at exactly 10:00.
4. Interval wait: `last.Add(minInterval).Sub(now)`, if positive. Window wait (only when the window is full): `oldest.Add(window).Sub(now)`. Return the larger.
5. Call `l.now()` once per `Allow` and use that value everywhere, so the answer is consistent.

## What to search for

- "golang rate limiter per key mutex map"
- "sliding window log vs fixed window rate limiting"
- "token bucket algorithm explained"
- "HTTP 429 Retry-After header"
- "golang inject clock testing time"
- Docs: pkg.go.dev/sync#Mutex, pkg.go.dev/time, golang.org/x/time/rate (read it to compare; don't import it here)

## Stretch goals

- Memory: keys that haven't been seen for a `window` are never removed. Add a `Cleanup()` method that deletes them, and a test for it.
- Wrap it in HTTP middleware that returns 429 with a `Retry-After` header in whole seconds (rounded **up**).
- Store the history in a fixed-size ring buffer instead of a growing slice.

## What you'll have learned

- Protecting a map with a `sync.Mutex`, and why check-then-act needs one lock.
- Sliding-window limits and how to compute a useful `retryAfter`.
- Testing time-based code with a fake clock: no sleeps, no flakiness.
- Proving thread safety with many goroutines and `-race`.
