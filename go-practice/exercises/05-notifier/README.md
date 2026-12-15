# 05 · notifier: interfaces, fakes and dependency injection

**Keystone lessons (Go in Practice):** Interfaces the Go Way (`go-interfaces`), Designing Go Code (`go-design`), Fakes, Stubs & httptest (`go-test-doubles`), Errors Are Values (`go-errors`).

## Context

When someone signs up to Juniper Health we send a welcome email through an email provider. The old code called the provider's SDK directly and read `time.Now()` inline, so nobody could test it without sending real emails. Twice it emailed people who had opted out. You're rewriting it so the sender and the clock are **injected**, which makes it testable with simple hand-written fakes.

## What to build

In `exercises/05-notifier/notifier.go` (the types, `New` and the sentinel errors are already there):

```go
type Sender interface { Send(ctx context.Context, msg Message) error }
type Clock interface  { Now() time.Time }

func (n *Notifier) Welcome(ctx context.Context, u User) error
func (n *Notifier) WelcomeAll(ctx context.Context, users []User) (int, error)
```

`Welcome`:

- Opted out: return `ErrOptedOut` and **don't send**.
- No email: return an error wrapping `ErrNoEmail`.
- Otherwise send `Message{To: u.Email, Subject: "Welcome to Juniper Health", Body: "<Greeting>, <Name>! Your Juniper Health account is ready."}`.
  - The greeting is `Good morning` before 12:00, `Good afternoon` before 18:00, and `Good evening` after that, using `n.clock.Now().Hour()`.
  - An empty name becomes `there`.
- If the sender fails, wrap its error with `%w` and include the **user ID** but **not the email address**.

`WelcomeAll` welcomes each user, skips opted-out users silently, keeps going after failures, and returns the number sent plus all failures joined with `errors.Join`.

## Acceptance criteria

`TestWelcome_Message`:

| Clock | User | Body |
|---|---|---|
| 09:00 | Ann | `Good morning, Ann! Your Juniper Health account is ready.` |
| 11:59 | Ann | `Good morning, Ann! …` |
| 12:00 | Bo | `Good afternoon, Bo! …` |
| 18:00 | Cy | `Good evening, Cy! …` |
| 00:00 | Di | `Good morning, Di! …` |
| 15:30 | (no name) | `Good afternoon, there! …` |

| Test | Situation | Expected |
|---|---|---|
| OptedOut | `OptedOut: true` | `ErrOptedOut`, nothing sent |
| NoEmail | `Email: ""` | wraps `ErrNoEmail`, nothing sent |
| SenderErrorIsWrapped | sender fails for user `user-42` | `errors.Is(err, providerErr)`, message contains `user-42`, not the email |
| WelcomeAll | Ann ok, Bo opted out, Cy fails, Di ok, Ed no email | sent = 2 (Ann, Di, in order), error contains Cy's and Ed's failures, not `ErrOptedOut` |
| WelcomeAll_NoFailures | one ok, one opted out | sent = 1, error `nil` |

## How to run

From `go-practice/`:

```bash
go test ./exercises/05-notifier/
go test -v -run TestWelcomeAll ./exercises/05-notifier/
```

Read `notifier_test.go` too. The `fakeSender` and `fixedClock` there are the pattern to copy in your real work.

## Hints

1. Check the cheap things that mean "don't send" (opted out, no email) before building the message.
2. `fmt.Sprintf("%s, %s! Your Juniper Health account is ready.", greeting, name)` builds the body. A small `greeting(t time.Time) string` helper with a `switch` keeps `Welcome` short.
3. `fmt.Errorf("welcome user %s: %w", u.ID, err)` adds context without leaking personal data.
4. In `WelcomeAll`, use `errors.Is(err, ErrOptedOut)` to tell "skipped" from "failed", collect failures in a `[]error`, and finish with `errors.Join(errs...)`, which is `nil` if the slice is empty.

## What to search for

- "golang accept interfaces return structs"
- "golang dependency injection without framework"
- "golang fake vs mock testing"
- "golang inject clock for testing time.Now"
- "golang interface compile time check var _"
- Docs: pkg.go.dev/errors#Join, go.dev/doc/effective_go#interfaces

## Stretch goals

- Add a `Templates` dependency so the body text can be changed without a deploy.
- Make `WelcomeAll` stop early if `ctx` is cancelled, and return `ctx.Err()`.
- Send to several users concurrently with a limit of 5 at once (see exercise 06), and keep `sent` correct under `-race`.

## What you'll have learned

- Small interfaces defined by the consumer, satisfied implicitly.
- Constructor injection: pass dependencies in, don't reach for globals.
- Writing hand-written fakes that record calls and fail on demand.
- Wrapping errors with useful context while keeping personal data out of logs.
