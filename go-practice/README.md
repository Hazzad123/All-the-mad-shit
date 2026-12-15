# Go practice

Real Go code to write, with tests that tell you when you've got it right. Standard library only: no downloads, works offline.

Keystone's **Practice** page lists every exercise and project, links each one to the lessons that teach it, and lets you tick them off so they count towards your plan.

## How it works

Every exercise and project has:

- **`README.md`**: the task, written like a work ticket, with hints and **what to search for** if you get stuck.
- **Starter code**: functions with the right signatures that don't work yet (`// TODO`).
- **Tests**: they fail now, and pass once your code is right.
- **A reference solution** in `solutions/`, at the same path. Look only after you've had a proper go (or got stuck for 30+ minutes); compare, don't copy.

Run everything from this folder (`go-practice/`). You need Go 1.22 or newer; the latest version is best (`go version`).

## Drills: hands-on terminal and Git practice (45–60 minutes)

Each drill folder has a `README.md` with tasks and an `ANSWERS.md` to check yourself against.

| Drill | What you do |
|---|---|
| `drills/01-log-detective` | Interrogate a morning of JSON logs with `grep`, `jq`, `sort` and `uniq`; find what failed and the personal data that leaked |
| `drills/02-curl-jq` | Run a local orders API (`go run ./drills/02-curl-jq/server`) and drive it with `curl` and `jq` |
| `drills/03-git-rescue` | `bash drills/03-git-rescue/setup.sh` builds a practice repo: resolve a rebase conflict, cherry-pick a hotfix, find a bug with `git bisect`, recover with `reflog` |

## Exercises: one skill each (20–60 minutes)

```bash
go test ./exercises/01-wordfreq/          # run one exercise's tests
go test -v ./exercises/01-wordfreq/       # see each test case
go test -race ./exercises/06-worker-pool/ # concurrency exercises: always use -race
```

| # | Exercise | Skills |
|---|---|---|
| 01 | `wordfreq` | maps, strings, sorting |
| 02 | `bank` | structs, methods, sentinel errors |
| 03 | `validate-email` | validation rules, table-driven tests |
| 04 | `config-errors` | custom error types, wrapping, `errors.As` |
| 05 | `notifier` | interfaces, fakes, dependency injection |
| 06 | `worker-pool` | goroutines, channels, `WaitGroup` |
| 07 | `rate-limiter` | mutexes, time, per-key limits |
| 08 | `ctx-fetch` | `context`, timeouts, `httptest` |
| 09 | `ttl-cache` | generics, injected clocks |
| 10 | `json-handler` | `net/http`, JSON, status codes |
| 11 | `middleware` | middleware chains, request IDs, `slog` |
| 12 | `otp-codes` | `crypto/rand`, HMAC, constant-time comparison |
| 13 | `conditional-store` | DynamoDB-style conditional writes, TTL, concurrency |

## Projects: small real services, built in milestones (3–8 hours each)

Each milestone has its own tests, named `TestM1…`, `TestM2…` and so on. Finish them in order:

```bash
go test ./projects/otp-signup/... -run M1    # just milestone 1
go test ./projects/otp-signup/...            # everything so far
```

| Project | What you build |
|---|---|
| `followup-pipeline` | An event-driven pipeline like real backend work: SQS-style queue with a DLQ, idempotent processor, claim-then-send emails with one-time links, a response endpoint and a daily report |
| `otp-signup` | Passwordless sign-up: validation, one-time codes, resend limits (429), verification with attempt limits, a signed onboarding token |
| `url-shortener` | A URL shortener API: base62 codes, a store interface, JSON persistence, rate limiting |
| `webhook-receiver` | Receive another company's webhooks safely: signatures, idempotency, a queue, retries, dead letters |
| `job-queue` | A background job runner: worker pool, retries with backoff, dead-letter queue, graceful shutdown |
| `log-analyser` | A CLI that crunches access logs: parsing, statistics, a concurrent pipeline, flags and output formats |

## When you're stuck

1. Read the failing test. Its name and message say what's expected.
2. Run just that test: `go test -run 'TestName' -v ./exercises/…`.
3. Check the README's **What to search for** list.
4. Timebox: 30 minutes stuck, then peek at one function in `solutions/`.
