# Project: Medicine follow-up pipeline

**Practises:** Project Bootcamp → *Anatomy of an Event-Driven Feature*, *Lambdas in Go*, *Debugging Across Lambdas, Queues & Tables*, *Health Data, Secrets & Safe Defaults*; AWS → SQS, DynamoDB conditional writes.

## The ticket

> **JH-640 — Medicine follow-up invitations (MVP)**
>
> When a patient’s order is delivered and it contains a medicine that is **on the eligible list** and **new for them** (not supplied in the last 6 months), invite them by email to a pharmacist follow-up. They respond through a **one-time link**: *Opt in*, *Opt out* or *Opt out forever*. Each morning the pharmacy team gets a **report of new opt-ins** through a time-limited link, never as an attachment.
>
> **Business rules**
> - One invitation per patient per delivery day, even if events are duplicated or several deliveries arrive.
> - One invitation can cover several medicines.
> - Links expire after 14 days and work once.
> - Contact details come from the customer profile service at send time. Never store or log them.

In production this would be EventBridge → SQS → Lambdas → DynamoDB → an email provider → S3. Here every AWS piece is an interface or an in-memory stand-in, so you can build and test the **logic** with only the standard library. The patterns are exactly the ones you would use with the real services.

## Files

| File | Status |
|---|---|
| `types.go`, `store.go`, `httpjson.go` | Provided: shared types, a store with DynamoDB-style conditional updates, JSON helpers. Read them first. |
| `queue.go` | **M1** — you implement |
| `processor.go` | **M2** — you implement |
| `sender.go` | **M3** — you implement |
| `response.go` | **M4** — you implement |
| `report.go` | **M5** — you implement |

## How to run

From `go-practice/`:

```bash
go test ./projects/followup-pipeline/ -run M1 -v      # one milestone
go test -race ./projects/followup-pipeline/           # everything, with the race detector
```

Concurrency matters in this project: always run with `-race` before ticking a milestone off.

## Milestones

### M1 · Queue with retries and a DLQ (`queue.go`)
Behave like SQS:

| Behaviour | Expected |
|---|---|
| `Send` | IDs `m-1`, `m-2`, … in order |
| `Receive(max)` | up to `max` visible messages in order; each becomes invisible for the visibility timeout and its `ReceiveCount` goes up by 1 |
| Not deleted in time | becomes visible again after the timeout |
| Received more than `maxReceive` times | moved to the DLQ instead of being delivered |
| `Redrive` | DLQ messages go back with `ReceiveCount` reset |
| 8 goroutines receiving | no message delivered twice within its visibility timeout |

### M2 · Idempotent processor (`processor.go`)
- `FollowUpID`: `fu-<patientID>-<YYYYMMDD>` using the **UTC** date of delivery.
- `Handle`: keep VMPs that are eligible, new (6-month rule via `History`) and not repeated; create one pending follow-up; a duplicate (`ErrConditionFailed`) is **success**.
- `Drain`: receive, handle, **delete only on success**; bad JSON and errors stay on the queue to be retried and eventually reach the DLQ.

### M3 · Claim-then-send sender (`sender.go`)
- **Claim** each pending follow-up (`pending → sending`) with `UpdateIf` before doing anything you can’t undo.
- Token: 32 random bytes, base64url without padding. Store only `HashToken(token)` (SHA-256 hex).
- Link: `BaseURL + "/followup/" + id + "?t=" + token`. `ExpiresAt = now + LinkTTL`.
- On failure after the claim: put it back to `pending`, carry on with the others, return all errors joined.
- Four overlapping runs must send each email **exactly once**.

### M4 · One-time response endpoint (`response.go`)
`POST /v1/followups/{id}/response` with `{"token": "...", "response": "opt_in" | "opt_out" | "opt_out_forever"}`:

| Case | Status |
|---|---|
| Recorded | 204 |
| Bad JSON, unknown field, missing token, unknown response | 400 |
| No such follow-up | 404 |
| Token doesn’t match | 403 |
| Already responded, or now ≥ `ExpiresAt` | 410 |
| 20 simultaneous taps | exactly one 204, nineteen 410 |

### M5 · Daily report (`report.go`)
CSV with header `patient_id,email,medicines,opted_in_at` for follow-ups **opted in on that UTC day**, sorted by time then patient ID; medicines joined with `;`; times RFC 3339 UTC. Store at `reports/YYYY/MM/DD/report.csv`, return a link with `LinkTTL`. An empty day still gets a header. If any email lookup fails, store nothing and return an error.

## Hints
1. M1: keep messages in a slice in send order, each with a `visibleAfter` time. A received message stays in the slice until `Delete`.
2. M2: a `map[string]bool` handles "eligible" and "seen already". `errors.Is(err, ErrConditionFailed)` spots duplicates.
3. M3: `UpdateIf(ctx, id, func(cur FollowUp) bool { return cur.Status == StatusPending }, func(cur *FollowUp) { cur.Status = StatusSending })` is the claim. If it returns `ErrConditionFailed`, another run got there first.
4. M4: compare `HashToken(req.Token)` with the stored hash using `crypto/subtle.ConstantTimeCompare`. Put the "invited and not expired" check *inside* the `UpdateIf` condition so it is atomic.
5. M5: work out the day’s start with `time.Date(y, m, d, 0, 0, 0, 0, time.UTC)`; the end is `start.AddDate(0, 0, 1)`.

## What to search for
- `sqs visibility timeout maxReceiveCount dead-letter queue`
- `idempotent consumer at least once delivery`
- `dynamodb conditional update claim pattern`
- `go crypto/rand base64 RawURLEncoding token`
- `go crypto/subtle ConstantTimeCompare`
- `go encoding/csv writer example`

Docs: `sync`, `crypto/rand`, `crypto/sha256`, `crypto/subtle`, `encoding/csv` and `net/http` on pkg.go.dev.

## Stretch goals
- Add a `Reminder` that re-invites patients who haven’t responded after 3 days (once only).
- Respect "opt out forever": the processor should never create follow-ups for those patients again.
- Wire it up for real: an SQS-triggered Lambda calling `Processor.Handle`, and an EventBridge schedule for the sender.

## What you’ll have learned
- How SQS-style delivery, retries and DLQs actually behave.
- Making every step of a pipeline idempotent with deterministic keys and conditional writes.
- The claim-then-act pattern for anything you can’t undo, like sending an email.
- One-time links done safely, and reporting without emailing health data.
