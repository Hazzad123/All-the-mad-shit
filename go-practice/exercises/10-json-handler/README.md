# 10 · json-handler: POST /v1/signups

**Keystone lessons (Go in Practice):** An HTTP Server with net/http (`go-http-server`), JSON In, JSON Out (`go-json`), Errors Are Values (`go-errors`, on mapping errors to status codes), Fakes, Stubs & httptest (`go-test-doubles`).

## Context

Juniper Health's mobile app is getting a new sign-up screen, and you own the endpoint behind it. The mobile team has one request: **"Please give us consistent errors."** The old endpoint sometimes returned HTML, sometimes plain text, and once a database error with a password in it. Every response from this endpoint must be JSON with the right status code.

## What to build

In `exercises/10-json-handler/handler.go`, implement `createSignup` (and finish `writeJSON`). The routing, types and `Store` interface are already there.

```go
type Store interface {
    Create(ctx context.Context, name, email string) (Signup, error)
}
func NewHandler(store Store, logger *slog.Logger) http.Handler
```

`POST /v1/signups` with `{"name": "...", "email": "..."}`:

1. **415** unless `Content-Type` is `application/json` (`; charset=utf-8` is fine).
2. Decode **one** JSON object:
   - at most 1 MB, using `http.MaxBytesReader`; bigger gives **413**
   - unknown fields rejected with `DisallowUnknownFields`
   - empty, malformed, wrong types, or trailing data all give **400**
3. Trim both fields and lower-case the email.
   - Name: required, ≤ 100 characters.
   - Email: required, a bare address (use `net/mail`).
   - A failure gives **400**, and the store is never called.
4. Call `store.Create`. `ErrDuplicate`, even wrapped, gives **409**. Any other error gives **500** with a generic message (log the real one). Success gives **201** with the `Signup` as JSON and `Location: /v1/signups/<id>`.

Every error body is `{"message": "..."}` with `Content-Type: application/json`.

## Acceptance criteria

| Test | Request | Status |
|---|---|---|
| Success | `{"name":"  Ann Lee ","email":" Ann@Example.COM "}` | 201, Location `/v1/signups/sgn_1`, store gets `("Ann Lee", "ann@example.com")`, body has `id`, `name`, `email`, `created_at` (`2026-04-01T09:30:00Z`) |
| ContentTypeWithCharset | `application/json; charset=utf-8` | 201 |
| Errors | no Content-Type / `text/plain` / form | 415 |
| | empty body | 400 |
| | `{"name": "Ann",` | 400 |
| | `["Ann"]` | 400 |
| | `{"name": 42, ...}` | 400 |
| | extra field `"admin": true` | 400 |
| | two objects back to back | 400 |
| | missing / blank / 101-character name | 400 |
| | missing email, `not-an-email`, `Ann <ann@example.com>` | 400 |
| | body over 1 MB | 413 |
| Duplicate | store returns `ErrDuplicate` | 409 |
| WrappedDuplicate | store returns an error wrapping `ErrDuplicate` | 409 |
| StoreFailure | store returns a DB error with a password in it | 500, body doesn't leak it |
| Routing | `GET`/`PUT /v1/signups`, `POST /v1/other` | 405, 405, 404 |

Every error response is JSON with a non-empty `message`, and invalid requests never reach the store.

## How to run

From `go-practice/`:

```bash
go test ./exercises/10-json-handler/
go test -v -run TestCreateSignup_Errors ./exercises/10-json-handler/
```

## Hints

1. Get `writeJSON` right first: set the header, **then** `w.WriteHeader(status)`, then `json.NewEncoder(w).Encode(v)`. Headers set after `WriteHeader` are silently ignored.
2. `mime.ParseMediaType(r.Header.Get("Content-Type"))` splits off parameters like `charset`.
3. `r.Body = http.MaxBytesReader(w, r.Body, MaxBodyBytes)`, then `dec := json.NewDecoder(r.Body)` and `dec.DisallowUnknownFields()`. A too-big body makes `Decode` return an error you can match with `errors.As(err, &maxErr)` where `var maxErr *http.MaxBytesError`.
4. To reject trailing data, call `dec.Decode(&struct{}{})` a second time and require `io.EOF`.
5. For the email, `a, err := mail.ParseAddress(email)` and then require `a.Address == email`, which rejects the `Name <addr>` form.

## What to search for

- "golang decode json request body MaxBytesReader DisallowUnknownFields"
- "golang http handler return json error"
- "golang ServeMux method pattern Go 1.22"
- "golang httptest.NewRecorder test handler"
- "HTTP 415 vs 400 vs 422 vs 409"
- Docs: pkg.go.dev/net/http, pkg.go.dev/encoding/json, pkg.go.dev/net/http/httptest, pkg.go.dev/net/mail

## Stretch goals

- Return all validation errors at once: `{"message": "...", "fields": {"name": "is required"}}`.
- Add `GET /v1/signups/{id}` using `r.PathValue("id")`, with 404 when it isn't found.
- Add an `Idempotency-Key` header so a retried POST returns the original 201 instead of a 409.

## What you'll have learned

- Writing a handler as a struct with injected dependencies.
- Decoding JSON safely: size limits, unknown fields, trailing data.
- Mapping validation and store errors to the right HTTP status codes.
- Keeping internal errors out of responses, and testing handlers with `httptest`.
