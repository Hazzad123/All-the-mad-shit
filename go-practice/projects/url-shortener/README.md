# Project: URL shortener

**Ticket JH-2210 · Juniper Health · Patient Comms squad**
**Estimate:** 4–6 hours, in five milestones

## Context

Juniper Health texts patients links to appointment letters, test results and
forms. The URLs are long (`https://portal.juniper.example/letters/2026/01/…?token=…`),
eat SMS characters and get cut in half by some phones. We want our own
shortener: `https://jnpr.link/aB3xY9q` redirects to the real URL and counts
visits so the comms team can see whether patients open their letters.

It needs to survive restarts (no database yet, so a JSON file is fine for
now) and it must not be easy to hammer, so each client is rate limited.

## What to build

Package `shortener` in this folder, plus `cmd/server/main.go` (already
written; it works once the package does).

| Milestone | File | What |
|---|---|---|
| M1 | `base62.go` | `Encode(n uint64) string`, `Decode(s string) (uint64, error)` (errors wrap `ErrInvalidCode`) |
| M2 | `store.go` | `MemoryStore` (implements `Store`), `NewCode(r io.Reader, length int)`, `Service.Shorten(url)` with retry on collision |
| M3 | `api.go` | `ValidateURL(raw)`, `NewHandler(svc, baseURL) http.Handler` with the three endpoints below |
| M4 | `filestore.go` | `WriteFileAtomic(path, data, perm)`, `OpenFileStore(path)` returning a `*FileStore` that saves after every change |
| M5 | `ratelimit.go` | `NewRateLimiter(limit, window, now)`, `Allow(key)`, `ClientIP(r)`, `Middleware(next)` |

**Endpoints (M3)** use Go 1.22 `ServeMux` patterns:

| Request | Response |
|---|---|
| `POST /v1/links` `{"url": "https://…"}` | `201` `{"code": "ABCD", "shortUrl": "https://jnpr.link/ABCD"}` |
| `POST /v1/links` with bad JSON or a non-http(s) URL | `400` `{"error": "…"}` |
| `GET /{code}` | `302` with `Location: <long url>` (counts one visit), or `404` |
| `GET /v1/links/{code}` | `200` `{"code": "ABCD", "url": "…", "visits": 3}`, or `404` |

**Random codes (M2).** `NewCode` reads bytes from the injected reader. Each byte
`b` becomes `Alphabet[b%62]`, but bytes 248–255 are skipped: 248 is the
largest multiple of 62 that fits in a byte, so skipping the rest gives every
character the same chance. (Without that, `0`–`7` would come up slightly more
often: "modulo bias".) Tests pass a `bytes.Reader` so the codes are predictable.

**File format (M4):** `{"links": [{"code": "…", "url": "…", "visits": 0}]}`, sorted by code.

**Rate limit (M5):** a fixed window per client. The first request starts a
window of length `window`; up to `limit` requests are allowed in it; when it
ends the count resets. Over the limit: `429`, `Retry-After: <seconds left,
rounded up, at least 1>` and a JSON error. The client is the first
`X-Forwarded-For` address, otherwise the IP from `RemoteAddr`.

## Acceptance criteria

| Milestone | Input | Expected |
|---|---|---|
| M1 | `Encode(0)`, `Encode(61)`, `Encode(62)`, `Encode(3844)` | `"0"`, `"z"`, `"10"`, `"100"` |
| M1 | `Decode("zz")` / `Decode("ab-c")` / `Decode("zzzzzzzzzzzz")` | `3843` / error (bad char) / error (overflow), both wrapping `ErrInvalidCode` |
| M1 | `Decode(Encode(n))` for any `n`, including `math.MaxUint64` | `n` |
| M2 | `Create` the same code twice | second returns an error wrapping `ErrCodeTaken`; first link unchanged |
| M2 | 1000 concurrent `IncrementVisits` | `Visits == 1000` (with `-race`) |
| M2 | `NewCode(bytes {0,248,255,1,2,3}, 4)` | `"0123"` |
| M2 | `Shorten` when the first code is taken | tries again, returns the second code |
| M2 | every attempt collides (`MaxAttempts: 3`) | error wrapping `ErrNoFreeCode` that mentions 3 |
| M3 | `POST /v1/links {"url":"ftp://x"}` | `400` with `{"error": …}` |
| M3 | `GET /ABCD` three times, then `GET /v1/links/ABCD` | `302`s, then `{"code":"ABCD","url":…,"visits":3}` |
| M3 | `DELETE /v1/links` | `405` |
| M4 | create links, reopen the file | links and visit counts are still there |
| M4 | corrupt file | `OpenFileStore` returns an error |
| M4 | after `WriteFileAtomic` | only the target file in the directory (no temp files left) |
| M5 | limit 2/min: 3 requests at 0s, 10s, 10s | allowed, allowed, `429` with 50s left |
| M5 | 30.5s left in the window | `Retry-After: 31` |
| M5 | `X-Forwarded-For: 203.0.113.7, 10.0.0.2` | client is `203.0.113.7` |

## How to run

From `go-practice/`:

```bash
go test ./projects/url-shortener/... -run M1        # one milestone at a time
go test -race ./projects/url-shortener/...          # everything
go test -v -run TestM3_Redirect ./projects/url-shortener/
```

Run the server once all milestones pass:

```bash
go run ./projects/url-shortener/cmd/server -addr :8080 -data /tmp/links.json
curl -i -X POST localhost:8080/v1/links -d '{"url": "https://example.com/letters/42"}'
curl -i localhost:8080/<code>            # 302 Found
curl localhost:8080/v1/links/<code>      # {"code":..., "visits":1}
```

## Hints

1. Base62 is just like printing a number in decimal, with 62 instead of 10.
   Build digits from the right with `n % 62` and `n / 62`; decode with
   `n = n*62 + digit`. `strings.IndexByte(Alphabet, c)` gives a digit's value.
2. For overflow, check *before* multiplying: if `n > (math.MaxUint64 - d) / 62`
   then `n*62 + d` won't fit.
3. In `MemoryStore.Create`, check for the code and insert it while holding the
   same lock. Checking under `RLock` and then inserting under `Lock` lets two
   requests both think a code is free. Remember `map[string]Link` gives you a
   *copy* of the struct: write it back after `Visits++`.
4. `Shorten` should only retry when `errors.Is(err, ErrCodeTaken)`; any other
   store error goes straight back to the caller. For the handlers, decode with
   `json.NewDecoder(r.Body).Decode(&req)`, read wildcards with
   `r.PathValue("code")`, and redirect with `http.Redirect(w, r, url, http.StatusFound)`.
5. Atomic write: `os.CreateTemp(filepath.Dir(path), ".links-*")`, write, `Sync`,
   `Close`, `os.Chmod`, then `os.Rename(tmp, path)`. The temp file must be in
   the same directory because rename is only atomic within one filesystem.
   For `Retry-After`, round up with `(d + time.Second - 1) / time.Second`.

## What to search for

- "base62 encoding algorithm"
- "go 1.22 servemux method patterns PathValue"
- "golang atomic file write rename fsync"
- "modulo bias random string generation"
- "fixed window vs token bucket rate limiting"
- "X-Forwarded-For spoofing rate limit"
- Docs: pkg.go.dev/net/http (ServeMux), pkg.go.dev/net/http/httptest, pkg.go.dev/net/url#Parse, pkg.go.dev/os#CreateTemp, pkg.go.dev/os#Rename

## Stretch goals

- Writing the whole file on every visit is slow under load. Batch visit
  counts in memory and flush them every few seconds (and on shutdown).
- The rate limiter's map grows forever. Remove clients whose window ended
  long ago, without making `Allow` slow.
- Let callers choose a custom code (`{"url": …, "code": "flu-jab"}`), with
  validation and `409 Conflict` when it's taken.

## What you'll have learned

- How number bases work, and how to guard integer arithmetic against overflow.
- Designing a small `Store` interface so the API doesn't care where data lives, and testing with injected randomness.
- Building a JSON API with Go 1.22 routing, correct status codes and helpful error bodies.
- Writing files safely with temp-file-plus-rename.
- Writing HTTP middleware and testing time-based behaviour with a fake clock.
