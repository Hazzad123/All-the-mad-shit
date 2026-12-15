# 04 · config-errors: settings from the environment, with errors you can inspect

**Keystone lessons (Go in Practice):** Errors Are Values (`go-errors`), Config, Health Checks & Shutdown (`go-config-shutdown`), Designing Go Code (`go-design`, on passing `getenv` in instead of reading global state).

## Context

Last week a Juniper Health deploy failed three times in a row. First `ENV` was missing, then `PORT` had a typo, then `CODE_EXPIRY_SECONDS` was `15m` instead of `900`. Each fix needed a new deploy, because the service stopped at the first problem. The team lead wants the config loader to report **every** problem at once, with errors that code (and tests) can inspect, not just read.

## What to build

In `exercises/04-config-errors/config.go`:

```go
type Config struct {
    Env         string
    Port        int
    CodeExpiry  time.Duration
    ResendLimit time.Duration
}

var ErrOutOfRange = errors.New("out of range")

type MissingError struct{ Key string }
type InvalidError struct{ Key, Value string; Err error }  // with Unwrap() error

func Load(getenv func(string) string) (Config, error)
```

| Variable | Default | Allowed |
|---|---|---|
| `ENV` | **required** | any non-empty string |
| `PORT` | 8080 | 1–65535 |
| `CODE_EXPIRY_SECONDS` | 900 | 1–86400 |
| `RESEND_LIMIT_SECONDS` | 30 | 0–3600 |

- Trim values. An empty value means "not set".
- A missing `ENV` gives `*MissingError`. A bad number gives `*InvalidError` whose `Err` is the `*strconv.NumError` (for "not a number") or wraps `ErrOutOfRange`.
- Collect **all** problems and return them with `errors.Join`, in the order shown above. On error, return the zero `Config`.

## Acceptance criteria

| Test | Environment | Expected |
|---|---|---|
| Defaults | `ENV=dev` | `{dev, 8080, 15m, 30s}` |
| Overrides | `ENV=prod PORT=9090 CODE_EXPIRY_SECONDS=300 RESEND_LIMIT_SECONDS=" 0 "` | `{prod, 9090, 5m, 0}` |
| MissingEnv | `ENV=""` or `"   "` | `*MissingError{Key: "ENV"}`, message names `ENV`, zero Config |
| InvalidValues | `PORT=eighty` | `*InvalidError{PORT, "eighty"}`, `errors.Is(err, strconv.ErrSyntax)` |
| | `PORT=80.5` | `strconv.ErrSyntax` |
| | `PORT=99999999999999999999` | `strconv.ErrRange` |
| | `PORT=0`, `PORT=70000` | `ErrOutOfRange` |
| | `CODE_EXPIRY_SECONDS=15m` | `strconv.ErrSyntax` |
| | `CODE_EXPIRY_SECONDS=0`, `-5` | `ErrOutOfRange` |
| | `RESEND_LIMIT_SECONDS=-1` | `ErrOutOfRange` |
| | `RESEND_LIMIT_SECONDS=thirty` | `strconv.ErrSyntax` |
| NumErrorIsReachable | `PORT=abc` | `errors.As(err, &numErr)` works, `numErr.Func == "Atoi"` |
| ReportsEveryProblem | no `ENV`, `PORT=abc`, `CODE_EXPIRY_SECONDS=0`, `RESEND_LIMIT_SECONDS=-1` | four problems, keys in order `ENV, PORT, CODE_EXPIRY_SECONDS, RESEND_LIMIT_SECONDS` |

Every invalid-value error message also names its key.

## How to run

From `go-practice/`:

```bash
go test ./exercises/04-config-errors/
go test -v -run TestLoad_ReportsEveryProblem ./exercises/04-config-errors/
```

## Hints

1. Write `Error()` for both types first. Many tests check the message.
2. `Unwrap() error { return e.Err }` is what lets `errors.Is(err, strconv.ErrSyntax)` see through your `InvalidError` into the `*strconv.NumError`, which itself unwraps to `ErrSyntax`.
3. A helper such as `intSetting(get, key, def, lo, hi) (int, error)` stops the three numeric settings becoming copy-paste.
4. For out-of-range values, `fmt.Errorf("%w: must be between %d and %d", ErrOutOfRange, lo, hi)` makes a nice cause.
5. Append each problem to `var errs []error`, then `return Config{}, err` if `err := errors.Join(errs...); err != nil`. `errors.Join` of nothing is `nil`.

## What to search for

- "golang errors.Join multiple errors"
- "golang custom error type Unwrap"
- "golang errors.As vs errors.Is"
- "golang strconv.NumError ErrSyntax"
- "twelve-factor app config environment variables"
- Docs: pkg.go.dev/errors, pkg.go.dev/strconv, pkg.go.dev/os#Getenv

## Stretch goals

- Use `os.LookupEnv` semantics: distinguish "unset" from "set to empty".
- Validate `ENV` against `dev`, `staging` and `prod` with a new sentinel `ErrNotAllowed`.
- Add a `String()` method on `Config` that's safe to log, and a `SIGNING_KEY` setting that it redacts.

## What you'll have learned

- Custom error types with fields, and `Unwrap` so wrapped causes stay inspectable.
- The difference between `errors.Is` (which value?) and `errors.As` (which type?).
- Reporting every problem at once with `errors.Join`.
- Making code testable by passing in `getenv` instead of reading the real environment.
