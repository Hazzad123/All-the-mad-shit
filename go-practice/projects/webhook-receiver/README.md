# Project: Receiving another company's webhooks safely (`webhook-receiver`)

> **JUN-2210 · Pennypost webhooks: receiver service**
> Team: Payments · Estimate: 1 sprint · Labels: `backend`, `payments`, `security`

## Context

Juniper Health takes payments for private appointments through **Pennypost**, a (fictional) payments provider. When something happens (a payment succeeds, a card is declined, a refund is created, a payout lands), Pennypost sends an HTTP `POST` to a URL we give them: a **webhook**.

Pennypost's docs promise three things, and warn about three more:

- Every delivery is signed with our webhook secret (`Pennypost-Signature` header).
- They want a 2xx **within 10 seconds**, or they treat it as failed.
- On failure they retry, for up to three days.
- **Watch out:** So the **same event can arrive more than once**. Process it once.
- **Watch out:** Anyone on the internet can POST to our URL. **Unsigned or badly signed requests must be rejected**, and so must old, captured requests replayed later.
- **Watch out:** Our own systems will sometimes be down (the ledger, the email service). Don't drop events; retry them, and park the ones that never work.

So the receiver does as little as possible in the request (verify, parse, dedupe, queue, reply 202) and a background worker does the real work.

```
Pennypost ──POST──▶ Handler ──verify──parse──dedupe──▶ Queue ──▶ Worker ──▶ handlers by type
                      │                                              │
                   202 fast                                 retry with backoff
                                                                     │
                                                              dead-letter store
```

## What to build

Package `webhook` in this folder. `cmd/server/main.go` (already written) wires it into a runnable server. Already done for you: `Clock`, `Event`, the `Queue` / `Deduper` / `DeadLetterStore` interfaces, `HandlerConfig`, `NewHandler`, `Outcome` and the `Worker` struct with its default-value helpers.

You write:

| File | What |
|---|---|
| `signature.go` | `VerifySignature(header string, body, secret []byte, now time.Time, tolerance time.Duration) error` |
| `event.go` | `ParseEvent(body []byte) (Event, error)` |
| `handler.go` | `(*Handler).ServeHTTP` |
| `dedupe.go` | `(*MemoryDedupe).Claim`, `Release` |
| `queue.go` | `(*MemoryQueue).Enqueue`, `Dequeue`, `Close` |
| `worker.go` | `Backoff`, `(*Worker).Process`, `Run`, `sleep`; `MemoryDeadLetters.Add`, `List` |

### The signature header

```
Pennypost-Signature: t=1777896000,v1=9f2c…e81a
```

`v1` is the hex `HMAC-SHA256(secret, "<t>.<raw body>")`. During a secret rotation there can be several `v1` entries; accept if any matches. Ignore keys you don't know (`v0`). The timestamp must be within 5 minutes of now, either way.

### The event envelope

```json
{"id": "evt_1001", "type": "payment.succeeded", "created": 1777895400,
 "data": {"payment_id": "pay_7Hq2", "amount": 2500, "currency": "GBP"}}
```

`id` and `type` are required. Keep `data` as `json.RawMessage`; each handler decodes its own shape.

### Responses

| Status | Body | When |
|---|---|---|
| 202 | `{"status":"accepted"}` | new event queued |
| 200 | `{"status":"duplicate"}` | event id already accepted (within the 24 h TTL) |
| 400 | `{"error":"..."}` | signed correctly, but not a valid event |
| 401 | `{"error":"..."}` | missing, malformed, wrong or stale signature (checked **before** parsing) |
| 405 | | not a POST (`Allow: POST`) |
| 413 | `{"error":"..."}` | body over `MaxBodyBytes` |
| 503 | `{"error":"..."}` | couldn't dedupe or queue; Pennypost will retry |

## Milestones and acceptance criteria

### M1: Signatures

| Header / situation | Expected |
|---|---|
| Correct `t=…,v1=…` | `nil` |
| `t=…, v1=…` (spaces), `v1` first, extra `v0`, two `v1` (one right) | `nil` |
| Timestamp exactly 5 min old | `nil` (inclusive) |
| Empty header | `ErrMissingSignature` |
| `hello`, no `t`, no `v1`, `t=yesterday` | `ErrMalformedSignature` |
| Wrong secret, tampered body, changed `t`, HMAC of body without `t.`, non-hex `v1` | `ErrSignatureMismatch` |
| 5 min 1 s old, or 5 min 1 s in the future | `ErrTimestampOutOfRange` |

### M2: Fast ack

| Request | Expected |
|---|---|
| Valid, signed | 202 `{"status":"accepted"}`, event on the queue with raw `Data` |
| No/forged/stale signature | 401, nothing queued |
| Signed, but `{`, `[1,2,3]`, no `id`, no `type` | 400, nothing queued |
| Unsigned *and* malformed | 401 (signature first) |
| `GET` | 405 with `Allow: POST` |
| Body over the limit | 413 |
| `Enqueue` fails | 503 |

### M3: Idempotency

| Situation | Expected |
|---|---|
| Same event delivered twice | 202, then 200 `{"status":"duplicate"}`; queued once |
| Redelivered after the 24 h TTL | 202 again |
| Forged delivery, then the real one | 401, then 202 (a rejected request doesn't claim the id) |
| `Enqueue` fails, then Pennypost retries | 503, then 202 (release the id on failure) |
| 20 concurrent copies | one 202, nineteen 200, queued once |

### M4: Worker

| Situation | Expected |
|---|---|
| `Backoff(1, 100ms, 2s, 0)` / `(1, …, 0.5)` / `(3, …, 0)` / `(100, …, 0)` | 50ms / 75ms / 200ms / 1s |
| Handler fails twice, then succeeds | 3 calls, slept `Backoff(1)`, `Backoff(2)`, `OutcomeHandled` |
| Handler always fails, `MaxAttempts 3` | 3 calls, 2 sleeps, one `DeadLetter{Attempts: 3, LastError, FailedAt}` |
| No handler for the type | `OutcomeSkipped`, not dead-lettered |
| `MemoryQueue` full / closed | `ErrQueueFull` / `ErrQueueClosed`; after `Close`, `Dequeue` drains, then `ErrQueueClosed` |
| `Run` on a closed queue | processes everything, returns `nil` |
| `Run`, then cancel the context | returns `nil` promptly |
| Cancelled during a backoff sleep | event dead-lettered with the attempts so far |
| 4 workers, 200 events | each processed exactly once |

### M5: Replays

`testdata/deliveries/` holds real-looking recorded bodies: several event types, a truncated (malformed) one, a duplicate of the first, a payout whose handler always fails, an event type we don't handle, and a forged refund (files named `*_forged_*` are signed with the wrong secret). The test posts them all through the real pipeline (`Handler` → `MemoryDedupe` → `MemoryQueue` → `Worker` → `MemoryDeadLetters`) and compares a transcript with `testdata/replay.golden`:

```
deliveries:
  001_payment_succeeded.json -> 202
  004_duplicate_of_001.json -> 200
  005_malformed_truncated.json -> 400
  008_forged_refund.json -> 401
  ...
processed:
  evt_1001 payment.succeeded pay_7Hq2 25.00 GBP
  ...
dead_letters:
  evt_1006 payout.paid attempts=3 error="ledger unavailable"
backoff_sleeps:
  500ms
  1s
```

If M1–M4 are right, M5 passes with no extra code. If you add a fixture, run with `-update` and review the golden diff before committing it.

## How to run

From `go-practice/`:

```bash
go test ./projects/webhook-receiver/... -run M1      # one milestone
go test -race ./projects/webhook-receiver/...        # everything
go test ./projects/webhook-receiver/ -run M5 -update # rewrite the golden file (then review the diff!)
```

Run the server and send it a signed event:

```bash
PENNYPOST_WEBHOOK_SECRET=whsec_dev go run ./projects/webhook-receiver/cmd/server   # listens on :8081

BODY='{"id":"evt_1","type":"payment.succeeded","created":1,"data":{"amount":2500}}'
TS=$(date +%s)
SIG=$(printf '%s' "$TS.$BODY" | openssl dgst -sha256 -hmac whsec_dev | sed 's/^.* //')
curl -i -X POST localhost:8081/webhooks/pennypost -H "Pennypost-Signature: t=$TS,v1=$SIG" -d "$BODY"
# run the curl again: {"status":"duplicate"}
```

## Hints

1. `VerifySignature`: `strings.Split(header, ",")`, then `strings.Cut(strings.TrimSpace(item), "=")` for each item. Collect `t` and all the `v1`s, then compute the expected MAC once and compare each with `hmac.Equal` (after `hex.DecodeString`).
2. In `ServeHTTP`, read the body with `io.ReadAll(http.MaxBytesReader(w, r.Body, limit))`; `errors.As(err, &maxBytesErr)` (`*http.MaxBytesError`) tells you it was too big. Verify the *raw bytes*: re-encoding the JSON would change them and break the signature.
3. `MemoryDedupe.Claim` stores an *expiry* per id; it's a duplicate if `now.Before(expiry)`. Do the check and the write under one lock. `MemoryQueue`: a buffered channel; `select` with a `default:` makes `Enqueue` non-blocking, and a closed flag under a mutex stops "send on closed channel" panics.
4. `Backoff`: double `base` in a loop until you hit `attempt` or `max` (a loop can't overflow; `base << attempt` can), cap at `max`, then `d/2 + time.Duration(r * float64(d - d/2))`.
5. `Process`: loop `attempt := 1..MaxAttempts`; on error, if it isn't the last attempt, `w.sleep(ctx, Backoff(...))`. If that returns an error (shutdown), stop and dead-letter. Save the dead letter with `context.WithoutCancel(ctx)` so a cancelled context doesn't stop the save. `Run`: loop on `Dequeue`; `ErrQueueClosed` or a done context means return `nil`.

## What to search for

- "webhook signature verification HMAC timestamp replay attack"
- "golang hmac.Equal vs bytes.Equal timing attack"
- "idempotent webhook processing event id dedupe"
- "exponential backoff with jitter AWS architecture blog"
- "dead letter queue pattern"
- "golang golden files testing -update flag"
- Docs: pkg.go.dev/crypto/hmac, pkg.go.dev/net/http#MaxBytesReader, pkg.go.dev/encoding/json#RawMessage, pkg.go.dev/context#WithoutCancel

## Stretch goals

- Recover from a panicking handler inside `Process` and treat it as a failed attempt.
- Let handlers return a `Permanent(err)` error that skips straight to the dead-letter store (no point retrying a malformed `data` object).
- Add a small admin endpoint that lists dead letters and re-enqueues one by id.

## What you'll have learned

- How to authenticate a request from another company: HMAC signatures over the raw body, constant-time comparison, timestamp tolerance against replays.
- The "ack fast, work later" shape of a webhook receiver, with honest status codes so the sender's retries do the right thing.
- Idempotency with an atomic claim and a TTL, and why a failed enqueue must release the claim.
- Retries with exponential backoff and jitter, dead letters, and graceful shutdown with `context`.
- Golden-file testing: replaying recorded traffic through a whole pipeline.
