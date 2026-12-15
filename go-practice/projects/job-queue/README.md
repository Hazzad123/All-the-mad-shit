# Project: Background job queue

**Ticket JH-2317 · Juniper Health · Platform squad**
**Estimate:** 6–8 hours, in five milestones

## Context

Juniper Health's API does slow work inside HTTP requests: sending
confirmation emails, syncing invoices to the accounting system, generating
PDFs. When the email provider is slow, booking requests time out. We want a
small in-process job runner: handlers submit a job and return straight away,
and a pool of workers does the work in the background.

Jobs fail. Some failures are temporary (a timeout: try again later, without
hammering the provider), some are permanent (a bad email address: retrying
won't help). Jobs that fail for good must not vanish: they go to a
dead-letter list where someone can look at them and requeue them after a
fix. When we deploy, the runner must shut down cleanly: finish what it's
doing (up to a deadline), not start anything new, and tell us what didn't
finish. And on-call wants a `/stats` endpoint.

## What to build

Package `jobs` in this folder, plus `cmd/runner/main.go` (already written: a
demo that runs fake jobs and serves stats).

| Milestone | File | What |
|---|---|---|
| M1 | `queue.go` | `New(Config)`, `Submit(Job)`, `Start(ctx)`, `Results()`, `Close()`, `Wait()`: a bounded worker pool |
| M2 | `retry.go` | `Backoff(attempt, base, max, r)`, `PermanentError` + `Permanent(err)` + `IsPermanent(err)`, retrying inside the workers |
| M3 | `deadletter.go` | `DeadLetters()` and `Requeue(id)` |
| M4 | `shutdown.go` (+ `sleepCtx` in `queue.go`) | `Shutdown(ctx) (ShutdownReport, error)` and stopping when `Start`'s ctx is cancelled |
| M5 | `stats.go` | `Stats()` and `StatsHandler()` |

The rules, milestone by milestone:

- **M1.** `Config.Workers` goroutines (default 1) take jobs from a buffered
  channel (`QueueSize`, default 100). `Submit` never blocks: it returns
  `ErrQueueFull` if the buffer is full and `ErrClosed` after `Close`. Every
  finished job sends one `Result` on `Results()`. After `Close`, workers
  finish the queue, exit, and `Results()` is closed.
- **M2.** A job is tried up to `MaxAttempts` times (default 1). Between
  attempts the worker calls `Config.Sleep(ctx, Backoff(attempt, BaseDelay, MaxDelay, Config.Rand()))`.
  `Backoff` doubles from `base`, caps at `max`, then applies *equal jitter*:
  `d/2 + r*(d - d/2)`. An error that `IsPermanent` is never retried.
  `Result.Err` is the last error and `Result.Attempts` the number of tries.
- **M3.** A job that ends with an error (out of attempts, or permanent) is
  added to the dead letters with the last error, attempt count and
  `FailedAt` (from `Config.Now`). `Requeue(id)` puts it back on the queue
  and removes it from the dead letters, unless it can't be queued.
- **M4.** When `Start`'s ctx is cancelled, or `Shutdown` is called, no new jobs
  start (`Submit` returns `ErrClosed`). Jobs already running keep going: they
  run with their own context, not `Start`'s. `Shutdown(ctx)` waits for them
  until `ctx` ends, then cancels their context, waits for them to return and
  returns `ctx.Err()`. The report lists `NotStarted` and `Interrupted` job
  IDs. Interrupted jobs don't send a `Result` and aren't dead-lettered. No
  goroutine may outlive `Shutdown`.
- **M5.** `Stats()` returns `queued`, `running`, `succeeded`, `failed`,
  `dead` and `avgDurationMs` (average `Result.Duration`, measured with
  `Config.Now`). The counts must always add up:
  `queued + running + succeeded + failed` = jobs submitted. `StatsHandler`
  serves this as JSON on `GET` and returns `405` for anything else.

## Acceptance criteria

| Milestone | Scenario | Expected |
|---|---|---|
| M1 | 10 jobs, 3 workers, `Close` | 10 results, each job ran once, then `Results()` closes |
| M1 | 8 slow jobs, `Workers: 3` / `Workers: 0` | never more than 3 / 1 running at once |
| M1 | `QueueSize: 2`, third `Submit` before `Start` | `ErrQueueFull` |
| M1 | `Submit` after `Close` | `ErrClosed` (no panic) |
| M2 | `Backoff(1..4, 100ms, 10s, 0.5)` | 75ms, 150ms, 300ms, 600ms |
| M2 | `Backoff(3, 1s, 2s, 0.5)` | 1.5s (capped at 2s before jitter) |
| M2 | fails twice then succeeds, `MaxAttempts: 5` | `Attempts: 3`, `Err: nil`, slept 75ms then 150ms |
| M2 | always fails, `MaxAttempts: 4` | `Attempts: 4`, last error, 3 sleeps |
| M2 | returns `fmt.Errorf("…: %w", Permanent(err))` | `Attempts: 1`, no sleeps |
| M3 | one success, one retried-out failure, one permanent failure | 2 dead letters with the right errors and attempts |
| M3 | `Requeue` after the cause is fixed | dead letters empty, job succeeds |
| M3 | `Requeue("nope")` / `Requeue` after `Close` | `ErrNotFound` / `ErrClosed` and the job is still dead-lettered |
| M4 | job A running, B and C queued, ctx cancelled | A finishes, `NotStarted: [B C]`, `Shutdown` returns `nil` |
| M4 | jobs still running when the deadline passes | `Interrupted` lists them, error is `context.DeadlineExceeded` |
| M4 | job waiting 1 hour to retry when shutdown begins | the wait is cut short at the deadline |
| M4 | after `Shutdown` | goroutine count back to where it started |
| M5 | 3 succeed, 2 fail | `{queued:0 running:0 succeeded:3 failed:2 dead:2}` |
| M5 | jobs of 10, 20 and 60ms (fake clock) | `avgDurationMs: 30` |
| M5 | 200 jobs, 8 workers, stats polled throughout | the sum is always 200 |
| M5 | `GET` / `POST` the handler | `200` JSON with all six keys / `405` |

## How to run

From `go-practice/` (always use `-race` for this one):

```bash
go test -race ./projects/job-queue/... -run M1
go test -race ./projects/job-queue/...
go test -race -count=20 ./projects/job-queue/ -run M4    # shake out flaky timing
```

Run the demo once everything passes, then press Ctrl+C to watch a graceful shutdown:

```bash
go run ./projects/job-queue/cmd/runner -jobs 50 -workers 4
curl localhost:8081/stats
```

## Hints

1. Fill in the `Config` defaults in `New` so the rest of the code never
   checks for zero. The usual pool shape is: `Start` launches N goroutines
   that loop over the jobs channel, plus one goroutine that waits on a
   `sync.WaitGroup` and then closes `results`. Only that goroutine closes
   `results`; workers just send on it.
2. `Submit` and `Close` race each other: sending on a closed channel panics.
   Hold one mutex while you check "closed?" and do a non-blocking send
   (`select { case q.jobs <- job: … default: return ErrQueueFull }`), and take
   the same mutex in `Close` before `close(q.jobs)`.
3. For retries, write a loop: run, return on success, stop if
   `IsPermanent(err)` or out of attempts, otherwise sleep and go round.
   `IsPermanent` is `errors.As(err, &pe)` with `var pe *PermanentError`, and
   `Unwrap` makes the wrapping visible.
4. Use two contexts. A *stop* context, derived from `Start`'s ctx, tells
   workers to stop taking jobs. A *run* context, made from
   `context.Background()` in `New`, is what jobs get; `Shutdown` cancels it
   only when its deadline passes. A worker that receives a job after stop
   should record it as not started instead of running it. `select` picks a
   random ready case, so check `stopCtx.Err()` explicitly too.
5. Keep every counter (queued, running, succeeded, failed, total duration)
   in one struct guarded by the queue's mutex, and change related counters
   in the same critical section (`queued--; running++`). Then `Stats()`
   copies them under that lock and the sums always agree.

## What to search for

- "golang worker pool buffered channel waitgroup"
- "exponential backoff with jitter aws architecture blog"
- "golang errors.As custom error type Unwrap"
- "golang graceful shutdown context deadline in-flight requests"
- "golang detect goroutine leak test"
- "dead letter queue pattern"
- Docs: pkg.go.dev/context, pkg.go.dev/sync, pkg.go.dev/errors#As, pkg.go.dev/time#NewTimer, pkg.go.dev/net/http/httptest

## Stretch goals

- Add priorities: urgent jobs (password-reset emails) jump ahead of bulk ones.
- Persist the queue and dead letters so jobs survive a crash (combine with the URL shortener's atomic file writes).
- Let a job return `RetryAfter(d, err)` to ask for a specific delay, for example after a `429` with `Retry-After`.

## What you'll have learned

- Building a bounded worker pool with channels, `WaitGroup` and a clean close sequence.
- Retrying properly: exponential backoff, jitter, and telling temporary failures from permanent ones with `errors.As`.
- Keeping failed work visible and recoverable with a dead-letter list.
- Graceful shutdown with two contexts and a deadline, without leaking goroutines.
- Keeping shared counters consistent under concurrency, and exposing them over HTTP.
