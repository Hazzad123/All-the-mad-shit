# 08 · ctx-fetch: concurrent HTTP calls with timeouts

**Keystone lessons (Go in Practice):** Context: Cancellation & Deadlines (`go-context`), Goroutines & Channels (`go-goroutines`), Fakes, Stubs & httptest (`go-test-doubles`), Defer, Panic & Recover (`go-defer-panic`, on closing response bodies).

## Context

Juniper Health's patient dashboard shows data from four internal services: appointments, prescriptions, test results and messages. The current code calls them one after another, so the page is as slow as all four added together, and when the test-results service hangs, the whole page hangs with it. You'll write the helper that calls them **concurrently**, gives each call its **own timeout**, and reports each one's success or failure separately.

## What to build

In `exercises/08-ctx-fetch/fetch.go`:

```go
type Result struct {
    URL    string
    Status int     // 0 if there was no response
    Body   string  // at most MaxBodyBytes (1 MB)
    Err    error
}

func FetchAll(ctx context.Context, client *http.Client, urls []string,
    perRequest time.Duration) ([]Result, error)
```

- One `Result` per URL, **in input order**, with `URL` always filled in.
- Requests run concurrently, each with its own `perRequest` timeout (`<= 0` means none) derived from `ctx`.
- Transport problems (a bad URL, a refused connection, a timeout) go in that URL's `Err`. A 404 or 500 is a **response**, so `Err` is nil and you set `Status`.
- Read at most `MaxBodyBytes` of each body, and always close it.
- The second return value is `ctx.Err()`. It's only non-nil if the *caller's* context was cancelled or timed out.
- A nil client means `http.DefaultClient`.

## Acceptance criteria

| Test | URLs | Expected |
|---|---|---|
| ResultsInOrder | 8 × `/ok/<name>` | each `{URL, 200, "hello <name>", nil}`, in order |
| HTTPErrorStatusIsNotAnErr | `/missing` | `Status 404`, `Err nil`, body `not found` |
| SlowURLTimesOut | fast, `/slow`, fast with 50 ms timeout | returned error nil; slow `Err` wraps `context.DeadlineExceeded`, `Status 0`; both fast ones 200; done in < 1 s |
| BadURL | `://not-a-url`, `/ok/x` | first has `Err` and its URL; second succeeds |
| BodyIsLimited | `/big` (2 MB) | body is exactly 1,048,576 bytes |
| RunsConcurrently | 4 URLs on a server that waits for all 4 to arrive | all 200 |
| ParentContextCancelled | ctx already cancelled | returned error is `context.Canceled`; 2 results, both with `Err` |
| NoURLs | `nil` | empty result, nil error |

## How to run

From `go-practice/`:

```bash
go test -race ./exercises/08-ctx-fetch/
go test -race -v -run TestFetchAll_SlowURLTimesOut ./exercises/08-ctx-fetch/
```

## Hints

1. Make `results := make([]Result, len(urls))` first. Each goroutine writes `results[i]`, which keeps the order and needs no mutex. Wait with a `sync.WaitGroup`.
2. In `fetchOne`: `ctx, cancel := context.WithTimeout(ctx, perRequest)` then `defer cancel()`. Build the request with `http.NewRequestWithContext(ctx, http.MethodGet, url, nil)`.
3. `client.Do` returns a `*url.Error` that wraps the real cause, so `errors.Is(err, context.DeadlineExceeded)` works if you wrap it again with `%w`.
4. `defer resp.Body.Close()` straight after checking the error from `Do`. Then use `io.ReadAll(io.LimitReader(resp.Body, MaxBodyBytes))`.
5. From Go 1.22, each loop iteration gets its own `i` and `u`, so `go func() { ... results[i] ... }()` is safe. On older Go you'd pass them in as arguments.

## What to search for

- "golang http.NewRequestWithContext timeout"
- "golang context.WithTimeout per request"
- "golang always close response body"
- "golang httptest.NewServer test http client"
- "golang errors.Is context.DeadlineExceeded url.Error"
- Docs: pkg.go.dev/net/http/httptest, pkg.go.dev/context, pkg.go.dev/net/http#Client

## Stretch goals

- Limit concurrency to N requests at once (combine with exercise 06).
- Retry a failed request once with a short backoff, but only for timeouts and 5xx responses, never 4xx.
- Return early with whatever you have when `ctx` is cancelled, instead of waiting for every goroutine. (What does that do to the "no leaks" guarantee?)

## What you'll have learned

- Propagating `context.Context` into HTTP requests, and timeouts per request.
- The difference between a transport error and an HTTP error status.
- Always closing response bodies, and limiting how much you read.
- Testing HTTP clients with `httptest.NewServer`, including slow servers, without real network.
