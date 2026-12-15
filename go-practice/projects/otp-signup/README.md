# Project: Passwordless sign-up (`otp-signup`)

> **JUN-2147 · Passwordless sign-up: email code flow (backend)**
> Team: Identity · Estimate: 1 sprint · Labels: `backend`, `security`, `mobile-blocker`

## Context

Juniper Health is dropping passwords from sign-up. The new iOS and Android onboarding screens ask for an email address, we email a 6-digit code, the person types it in, and they get a short-lived **onboarding token** that lets them finish creating their account (name, date of birth, GP practice and so on: that's a later ticket).

The mobile team has built the screens against a mock. This ticket is the real backend.

### Tech lead's comment

> A few things I'll be looking for in review:
>
> 1. **The code is a password for 15 minutes.** It never goes in a response, a log line or the database. We store `HMAC-SHA256(server secret, code)`, so a leaked table is useless.
> 2. **No read-then-write.** Our store is DynamoDB: every check-and-update has to be *one* conditional write. The in-memory store you build mimics that: one mutex per call, methods that succeed or return `ErrConditionFailed`. Two phones tapping "Send code" at the same instant must send one email. Twenty guesses fired at once must count as twenty attempts.
> 3. **Inject everything that varies:** the clock, the random source, the store, the mailer. Tests can't wait 30 seconds, and they need repeatable "random" codes.
> 4. **The token is a plain HS256 JWT** built with the standard library. No JWT dependency for 60 lines of code. Check `alg`, check `purpose`, check `exp`, compare signatures with `hmac.Equal`.
>
> Status codes are in the table below; mobile already handles exactly these.

## What to build

Package `signup` in this folder (plus `cmd/server/main.go`, already written, which wires it to an in-memory store and a mailer that prints codes to stdout).

Already done for you, in `service.go`: `Clock`, `Mailer`, `Config` (with defaults), `Deps`, `New`, `Handler()` (the routes) and the `writeJSON` / `writeError` / `decodeJSON` helpers. Read it first.

You write:

| File | What |
|---|---|
| `validate.go` | `ValidateEmail(raw string) (string, error)`, `ValidateTarget(target string) error` |
| `store.go` | The `MemoryStore` methods: `CreateChallenge`, `GetChallenge`, `IncrementAttempts`, `DeleteChallenge`, `PutRateLimit`, `GetRateLimit` (the `Store` interface docs say exactly what each condition is) |
| `start.go` | `handleStart`, `RateLimitKey`, `generateCode`, `newChallengeID`, `hashCode`, `ceilSeconds` |
| `verify.go` | `handleVerify` |
| `token.go` | `SignOnboardingToken`, `ParseOnboardingToken`, `RequireOnboardingToken`, `EmailFromContext`, `handleMe` |

### API

Every error response is `{"message": "<human-readable reason>"}` with `Content-Type: application/json`.

**`POST /v1/auth/code/start`**

```json
// request
{"email": "ana@juniper.health", "target": "juniper-ios"}
// 200
{"challengeId": "2fb2a45d8f0720ef69400b195a614bfa", "resendInSeconds": 30, "expiresInSeconds": 900}
```

**`POST /v1/auth/code/verify`**

```json
// request
{"challengeId": "2fb2a45d8f0720ef69400b195a614bfa", "code": "529699"}
// 200
{"type": "prospect", "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIi..."}
```

**`GET /v1/onboarding/me`** with `Authorization: Bearer <token>`

```json
// 200
{"email": "ana@juniper.health"}
```

### Email validation rules

Trim surrounding whitespace first, then:

| Rule | Example that fails |
|---|---|
| 6–255 characters | `a@b.c` |
| Only ASCII 33–126 (no spaces, tabs, non-ASCII) | `ana silva@x.io`, `anä@x.io` |
| None of `" , ( ) [ ] ; : < > \` | `ana,b@x.io` |
| Exactly one `@` | `ana.x.io`, `ana@@x.io` |
| `@` not at the start or end | `@juniper.health`, `ana.silva@` |
| No `..` | `ana..silva@x.io` |
| Local part and domain don't start or end with `.` | `.ana@x.io`, `ana.@x.io`, `ana@x.io.` |

Return the trimmed address (case kept). Every error wraps `ErrInvalidEmail`.

`target` must be exactly `juniper-ios` or `juniper-android`.

### Design decisions (documented, as the ticket asked)

- **Unknown, expired or already-used challenge → 400**, all with the same message, so nobody can probe which challenge ids exist. (410 would also be defensible; we picked 400 because mobile already shows 400 messages verbatim.)
- **Too many attempts → 429.** Attempts are counted *before* the code is checked, so the 6th attempt is refused even if it's the right code.
- **A code is single use.** Delete the challenge (conditionally) on success; if two correct verifies race, only the one whose delete succeeds gets a token.
- The rate-limit record is claimed *before* the code is generated or mailed. If the mailer then fails, the person waits 30 s to retry. That's fine.

## Milestones and acceptance criteria

Do them in order. Each milestone's tests are named `TestM<n>_…`.

### M1: Validation

| Input | Expected |
|---|---|
| `ValidateEmail("  ana@juniper.health\n")` | `"ana@juniper.health", nil` |
| `ValidateEmail("a@b.co")` | OK (6 chars) |
| `ValidateEmail("o'brien@juniper.health")` | OK (`'` is allowed) |
| `ValidateEmail("ana..silva@x.io")` | error wrapping `ErrInvalidEmail` |
| `ValidateTarget("Juniper-IOS")` | error wrapping `ErrInvalidTarget` (exact match only) |
| `POST /start` with `{"email": "ana@@x.io", ...}` | 400, message mentions "email", no mail sent |
| `POST /start` with malformed JSON | 400 |

### M2: Start a challenge

| Situation | Expected |
|---|---|
| Valid start | 200 `{"challengeId", "resendInSeconds": 30, "expiresInSeconds": 900}`; one mail with a 6-digit code |
| The stored challenge | `Kind "prospect"`, trimmed email, `CodeHash = hex(HMAC-SHA256(CodeSecret, code))`, `Attempts 0`, `CreatedAt = now`, `ExpiresAt = now + 15m` |
| Response body, headers, logs | never contain the code |
| `Config.CodeTTL = 5m` | `"expiresInSeconds": 300` |
| Same `Deps.Rand` bytes twice | same codes and ids (you used the injected reader) |
| `Deps.Rand` fails | 500, no mail |
| Mailer fails | 500, internal error not leaked |

### M3: Resend limit

| Situation | Expected |
|---|---|
| Second start, same email, after 10 s | 429, `Retry-After: 20` |
| … after 29.5 s | 429, `Retry-After: 1` (round up) |
| … after 30 s | 200, a new `challengeId` |
| `Ana@Juniper.Health` then `ana@juniper.health` | 429 (same person) |
| `RateLimitKey("Ana@X.io")` | hex SHA-256 of `"ana@x.io"` |
| 10 concurrent starts for one email | exactly one 200, nine 429, one mail |

### M4: Verify

| Situation | Expected |
|---|---|
| Correct code | 200 `{"type": "prospect", "token": "..."}` |
| Wrong code | 400, `Attempts` goes up by one; the right code still works afterwards |
| Unknown id, or `now >= ExpiresAt` | 400 |
| 5 wrong codes, then the right one | 400 ×5, then 429 |
| Same correct code twice | 200, then 400 |
| 20 concurrent wrong guesses | exactly 5 × 400 and 15 × 429 |
| 10 concurrent correct verifies | exactly one 200 |

### M5: Onboarding token

| Situation | Expected |
|---|---|
| Token shape | `base64url(header).base64url(claims).base64url(sig)`, no `=` padding; header `{"alg":"HS256","typ":"JWT"}`; claims `sub`, `purpose: "onboarding"`, `iat`, `exp = iat + 12h` |
| `GET /v1/onboarding/me` with a valid token | 200 `{"email": "<sub>"}` |
| No header, `Basic …`, bad signature, `alg: none`, wrong purpose, `now >= exp` | 401 with `WWW-Authenticate: Bearer` |

## How to run

From `go-practice/`:

```bash
go test ./projects/otp-signup/... -run M1        # one milestone
go test -race ./projects/otp-signup/...          # everything (always -race: M3 and M4 test concurrency)
go test -race -v ./projects/otp-signup/... -run 'TestM4_Concurrent'
```

Run the real server once everything passes:

```bash
go run ./projects/otp-signup/cmd/server          # listens on :8080; codes are printed to stdout

curl -s -X POST localhost:8080/v1/auth/code/start \
  -d '{"email":"ana@juniper.health","target":"juniper-ios"}'
# copy the challengeId, and the code from the server's "[dev outbox]" line:
curl -s -X POST localhost:8080/v1/auth/code/verify \
  -d '{"challengeId":"<id>","code":"<code>"}'
curl -s localhost:8080/v1/onboarding/me -H "Authorization: Bearer <token>"
```

Set `SIGNUP_CODE_SECRET` and `SIGNUP_TOKEN_SECRET` to keep tokens valid across restarts.

## Hints

1. Read `service.go` and the `Store` interface docs in `store.go` before writing anything. The status-code table in `verify.go` is the spec for M4.
2. `MemoryStore`: lock the mutex at the top of each method and `defer` the unlock. That one line is what makes each call "atomic like DynamoDB". `Challenge` is a value, so after changing a copy (`c.Attempts++`) write it back into the map.
3. `crypto/rand.Int(r, big.NewInt(1_000_000))` takes *any* `io.Reader`, so you can pass `s.rand`. Format with `fmt.Sprintf("%06d", n)` to keep leading zeros. For the id: `io.ReadFull` 16 bytes and `hex.EncodeToString`.
4. In `handleStart`, call `PutRateLimit` *first*. On `ErrConditionFailed` it hands back the existing record: `existing.NextAllowedAt.Sub(now)`, rounded up with `math.Ceil`, is your `Retry-After`. In `handleVerify`: get → check expiry → `IncrementAttempts` → `hmac.Equal` → `DeleteChallenge` → sign.
5. JWT: `base64.RawURLEncoding` for all three parts; the signature is `HMAC-SHA256(secret, part0 + "." + part1)`. When parsing, check the signature before you trust anything in the header or claims. The context key should be an unexported struct type (`type emailKey struct{}`).

## What to search for

- "golang crypto/rand Int uniform random number"
- "hmac.Equal constant time comparison why"
- "DynamoDB conditional write ConditionExpression attribute_not_exists"
- "HTTP 429 Retry-After header seconds"
- "JWT HS256 structure base64url alg none attack"
- "golang context.WithValue key type best practice"
- Docs: pkg.go.dev/crypto/hmac, pkg.go.dev/crypto/rand, pkg.go.dev/encoding/base64, pkg.go.dev/net/http/httptest, pkg.go.dev/log/slog

## Stretch goals

- Bind the code hash to the challenge: `HMAC(secret, challengeID + ":" + code)`, so a stolen hash can't be replayed against another challenge.
- Add a per-IP rate limit on `/start` as well, so one attacker can't email-bomb a thousand addresses.
- Make `RateLimitKey` an HMAC with its own secret, so the table can't be checked against a list of known emails.

## What you'll have learned

- How to generate, store and compare one-time codes safely (`crypto/rand`, HMAC, `hmac.Equal`, never logging secrets).
- Why check-then-act races, and how single conditional writes (and a mutex in memory) fix them; tested under `-race`.
- How to design a JSON API with deliberate, documented status codes, including 429 with `Retry-After`.
- How a JWT really works, built from the standard library, and how to protect routes with middleware and request context.
- How injecting a clock, a random reader, a store and a mailer makes time-based security code fully testable.
