# Drill: curl & jq against a real API

**Practises:** On the Job → *curl & jq: Talking to APIs*; Project Bootcamp → *Adding an Endpoint, Step by Step*.

## Setup

Start the drill API in one terminal (from `go-practice/`):

```bash
go run ./drills/02-curl-jq/server
```

It listens on `http://localhost:8080` and prints its dev token. Use a second terminal for the tasks, and save the token in a variable first:

```bash
export TOKEN=dev-token-123
```

| Endpoint | Notes |
|---|---|
| `GET /health` | Health check |
| `GET /v1/orders` | All orders: `{"items": [...], "count": n}`. Optional `?status=` filter |
| `GET /v1/orders/{id}` | One order, or 404 |
| `POST /v1/orders` | Needs `Authorization: Bearer $TOKEN` and a JSON body `{"patientId": "...", "items": [{"vmpId": "...", "quantity": 28}]}` |

`total` is in **pence**.

## Tasks

Write the command for each, run it, and note the answer. Then check `ANSWERS.md`.

1. Call `/health` and show the **status line and headers**. What status code comes back, and which header carries a request ID?
2. How many orders are there? Use **jq**, not your eyes.
3. List the IDs of **delivered** orders, one per line, without quotes.
4. What is the total value of delivered orders, in **pounds**?
5. Fetch order `ord_99`. What status and body do you get?
6. `POST /v1/orders` with no token. What status? Now add the token but leave out `Content-Type`. What status now?
7. Send a valid order for patient `pat_9`. What status do you get, and what does the `Location` header say?
8. Send `{"patientId":"pat_1","items":[]}` with the right headers. What happens, and why?
9. Use the `?status=dispatched` filter. How many orders are dispatched?
10. Run one request with `curl -v`. Find the line showing the `Authorization` header you sent. Why must you remove it before pasting this output into Slack?

## Stretch

- Write a one-liner that prints `id,status,total` as CSV for every order (`@csv`).
- Add a `make drill-orders` target that starts the server, and a shell script that runs tasks 2–4 and prints the answers.
- Read `server/main.go` and add an endpoint `PATCH /v1/orders/{id}` that cancels a pending order (409 if it isn’t pending). Test it with curl.
