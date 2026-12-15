# 06 · worker-pool: bounded concurrency that stops cleanly

**Keystone lessons (Go in Practice):** Goroutines & Channels (`go-goroutines`), Select & Concurrency Patterns (`go-select-patterns`), Sharing Memory Safely (`go-sync`), Context: Cancellation & Deadlines (`go-context`), Races, Leaks & Deadlocks (`go-races-leaks`).

## Context

Juniper Health's nightly job re-scores 40,000 patient records by calling a risk-scoring service. Doing them one at a time takes four hours. Doing them all at once took the scoring service down last Tuesday. You need the middle ground: a worker pool with a fixed number of workers, results in the original order, and a clean stop as soon as anything goes wrong.

## What to build

In `exercises/06-worker-pool/pool.go`:

```go
func Process(ctx context.Context, inputs []int, workers int,
    fn func(context.Context, int) (int, error)) ([]int, error)
```

- `results[i]` is `fn(inputs[i])`, whatever order the calls finish in.
- At most `workers` calls run at once, and they really do run concurrently. `workers < 1` is an error.
- On the first error:
  - cancel the context passed to the other calls
  - start no new calls
  - return that error wrapped (`errors.Is` must still match) with `nil` results
- If `ctx` is cancelled, do the same and return an error wrapping `ctx.Err()`. If it's already cancelled, never call `fn`.
- No goroutine leaks: every goroutine has finished by the time `Process` returns.

## Acceptance criteria

| Test | Situation | Expected |
|---|---|---|
| ResultsInInputOrder | 20 inputs, later ones finish first, 4 workers | squares in input order |
| EmptyInputs | `nil` inputs | empty result, `nil` error |
| InvalidWorkers | workers 0 or -1 | error |
| ConcurrencyLimit | workers 1/3/8/10 over 10/30/40/4 inputs | never more than `workers` in flight; with >1 worker, calls overlap |
| StopsOnFirstError | 200 inputs, input 3 fails, 2 workers | `errors.Is(err, errBoom)`, `nil` results, ≤ 20 calls |
| CancelsOtherCallsOnError | input 0 fails, others wait on `ctx.Done()` | errBoom (the *first* error), returns in < 500 ms |
| ContextCancelled | caller cancels at input 5 | `errors.Is(err, context.Canceled)`, `nil` results, ≤ 20 calls |
| AlreadyCancelled | ctx cancelled before calling | `context.Canceled`, `fn` called 0 times |
| NoGoroutineLeaks | 40 runs, half failing | goroutine count back to where it started |

## How to run

From `go-practice/`, and **always with `-race`**:

```bash
go test -race ./exercises/06-worker-pool/
go test -race -v -run TestProcess_ConcurrencyLimit ./exercises/06-worker-pool/
```

## Hints

1. The classic shape: an unbuffered `jobs` channel of **indexes**, `workers` goroutines doing `for i := range jobs`, and one loop sending `0..len-1` and then calling `close(jobs)`.
2. Write `results[i] = out` into a slice you made up front with `make([]int, len(inputs))`. Each goroutine writes a different element, so that isn't a race.
3. `ctx, cancel := context.WithCancel(ctx)` gives you a context you can cancel on the first error. Use `sync.Once` (or a mutex) to keep only the **first** error.
4. The sending loop should `select` between `jobs <- i` and `<-ctx.Done()`, so it stops feeding when something fails.
5. Workers should check `ctx.Err()` before calling `fn`. Keep draining `jobs` (`continue`) rather than returning, so the sender can never block. Call `wg.Wait()` before you return.

## What to search for

- "golang worker pool pattern"
- "golang bounded concurrency semaphore channel"
- "golang errgroup SetLimit" (the library version of this exercise; it's in golang.org/x/sync, so read it but don't import it here)
- "golang goroutine leak detection test"
- "golang sync.Once first error"
- Docs: pkg.go.dev/context, pkg.go.dev/sync, go.dev/blog/pipelines

## Stretch goals

- Make it generic: `Process[In, Out any](ctx, inputs []In, workers int, fn func(context.Context, In) (Out, error)) ([]Out, error)`.
- Return a partial result with the per-index errors instead of stopping (a "best effort" mode).
- Rewrite it using a buffered channel as a semaphore instead of a fixed set of workers, and compare the two.

## What you'll have learned

- The worker-pool pattern: a jobs channel, N goroutines, close to finish, WaitGroup to wait.
- Writing results by index to keep order without locks.
- Using context cancellation to stop sibling work on the first failure.
- How to test concurrency limits, cancellation and goroutine leaks deterministically.
