# 11 · middleware: request IDs, recovery and access logs

**Keystone lessons (Go in Practice):** Middleware & Logging (`go-middleware`), Defer, Panic & Recover (`go-defer-panic`), Context: Cancellation & Deadlines (`go-context`, on request-scoped values), Interfaces the Go Way (`go-interfaces`, on wrapping `http.ResponseWriter`).

## Context

A patient emailed Juniper Health support: "the app said something went wrong at 14:02". On-call spent an hour searching logs, because nothing tied the error the patient saw to a log line. The fix every Go service at Juniper will now share: each request gets an **ID**, the ID is in every log line and every error response, panics become clean JSON 500s, and every request writes one structured access log line.

## What to build

In `exercises/11-middleware/middleware.go`:

```go
type Middleware func(http.Handler) http.Handler

func Chain(h http.Handler, mws ...Middleware) http.Handler
func RequestID(next http.Handler) http.Handler
func RequestIDFrom(ctx context.Context) string
func Recover(next http.Handler) http.Handler
func Logger(logger *slog.Logger) Middleware
```

- **Chain**: the first middleware is the outermost. `Chain(h, A, B)` runs A, then B, then h.
- **RequestID**: keeps the incoming `X-Request-ID` if it is 1–128 characters of `A-Z a-z 0-9 - _ .`, otherwise generates 32 lowercase hex characters from `crypto/rand`. It stores the ID in the context and echoes it in the response header.
- **RequestIDFrom**: returns the ID, or `""` if there isn't one.
- **Recover**: a panic becomes `500` with `Content-Type: application/json` and `{"message": "...", "request_id": "..."}`. The panic text never goes to the client. Normal responses are untouched.
- **Logger**: after the request, logs `Info` `"request"` with `method`, `path`, `status` (200 if the handler never called `WriteHeader`), `bytes`, `duration` and `request_id`.

## Acceptance criteria

| Test | Setup | Expected |
|---|---|---|
| Chain_Order | `Chain(h, A, B, C)` | `A in, B in, C in, handler, C out, B out, A out` |
| Chain_NoMiddleware | `Chain(h)` | h is called |
| RequestID | incoming `req-7f3a.b_9` | kept, echoed in response header |
| | no header | new 32-hex ID |
| | `abc\nlevel=ERROR…`, `abc def`, 129 chars | replaced with a new ID |
| | exactly 128 chars | kept |
| | 100 requests | 100 different IDs |
| RequestIDFrom_Empty | `context.Background()` | `""` |
| Recover | handler writes to a nil map, ID `req-123` | 500, JSON, `message` set, `request_id` `req-123`, no "nil map" in body, panic doesn't escape |
| | handler returns 418 `fine` | unchanged |
| Logger | handler writes 201 + `hello` to `POST /v1/signups?x=1` | one JSON line: `msg request`, `level INFO`, `method POST`, `path /v1/signups`, `status 201`, `bytes 5`, has `duration` |
| | handler only writes | `status 200` |
| | `Chain(h, RequestID, Logger)` with `req-abc` | `request_id req-abc` |
| | `Chain(panics, RequestID, Logger, Recover)` | `status 500` |

## How to run

From `go-practice/`:

```bash
go test ./exercises/11-middleware/
go test -v -run TestLogger ./exercises/11-middleware/
```

## Hints

1. A middleware is just `return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { ...; next.ServeHTTP(w, r); ... })`.
2. For `Chain`, loop over `mws` **backwards**, doing `h = mws[i](h)`.
3. Store the ID with `context.WithValue(r.Context(), ctxKey{}, id)` and pass `r.WithContext(ctx)` on. Read it with `id, _ := ctx.Value(ctxKey{}).(string)`.
4. `Recover`: `defer func() { if p := recover(); p != nil { ... } }()` **before** calling `next.ServeHTTP`. `recover` only works inside a deferred function.
5. `Logger`: define `type statusRecorder struct { http.ResponseWriter; status, bytes int }` and override `WriteHeader` and `Write`. Embedding passes everything else (like `Header()`) through. Start `status` at 200.

## What to search for

- "golang http middleware pattern func(http.Handler) http.Handler"
- "golang context.WithValue key type best practice"
- "golang capture response status code middleware"
- "golang recover panic in http handler"
- "golang log/slog JSONHandler"
- Docs: pkg.go.dev/log/slog, pkg.go.dev/net/http#ResponseController, pkg.go.dev/context#WithValue

## Stretch goals

- If the handler already wrote headers before panicking, Recover can't send a 500. Detect that case and only log it.
- Add an `Auth` middleware that reads `Authorization: Bearer <token>`, returns 401 JSON when it is missing, and stores the user ID in the context.
- Log at `Warn` for 4xx and `Error` for 5xx.

## What you'll have learned

- The middleware signature and how chains compose (and why order matters).
- Request-scoped values in a context, with an unexported key type.
- `defer` + `recover` to contain panics.
- Wrapping `http.ResponseWriter` with embedding to observe what a handler writes, and structured logging with `slog`.
