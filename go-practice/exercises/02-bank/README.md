# 02 · bank: balances, methods and sentinel errors

**Keystone lessons (Go in Practice):** Types, Structs & Zero Values (`go-types-structs`), Pointers & Methods (`go-pointers-methods`), Errors Are Values (`go-errors`).

## Context

Juniper Health is adding prepaid credit for prescriptions. Patients top up an account and pay from it, and family members can transfer credit to each other. Finance has one rule above all others: **money is never created or destroyed**. If a transfer fails, both balances must be exactly as they were.

## What to build

In `exercises/02-bank/bank.go`:

```go
var ErrInvalidAmount = errors.New(...)      // already declared
var ErrInsufficientFunds = errors.New(...)  // already declared

type Account struct{ balance int64 }        // pence; zero value = empty account

func (a *Account) Balance() int64
func (a *Account) Deposit(amount int64) error
func (a *Account) Withdraw(amount int64) error
func Transfer(from, to *Account, amount int64) error
```

- Amounts are in **pence** (`int64`). Zero or negative amounts return an error wrapping `ErrInvalidAmount`.
- Overdrawing returns an error wrapping `ErrInsufficientFunds`.
- Wrap the sentinel with context (`fmt.Errorf("withdraw %d from balance %d: %w", ...)`), so `errors.Is` still matches.
- Any failed operation leaves every balance unchanged.

## Acceptance criteria

| Test | Start | Call | Expected balance | Expected error |
|---|---|---|---|---|
| ZeroValueAccount | `var a Account` | `a.Balance()` | 0 | – |
| Deposit | 0 | `Deposit(500)` | 500 | nil |
| | 1000 | `Deposit(250)` | 1250 | nil |
| | 0 | `Deposit(1)` | 1 | nil |
| | 1000 | `Deposit(0)` | 1000 | `ErrInvalidAmount` |
| | 1000 | `Deposit(-50)` | 1000 | `ErrInvalidAmount` |
| Withdraw | 1000 | `Withdraw(300)` | 700 | nil |
| | 1000 | `Withdraw(1000)` | 0 | nil |
| | 1000 | `Withdraw(1001)` | 1000 | `ErrInsufficientFunds` |
| | 0 | `Withdraw(1)` | 0 | `ErrInsufficientFunds` |
| | 1000 | `Withdraw(0)` | 1000 | `ErrInvalidAmount` |
| | 1000 | `Withdraw(-1)` | 1000 | `ErrInvalidAmount` |
| Transfer | from 1000, to 200 | `Transfer(300)` | 700 / 500 | nil |
| | from 1000, to 0 | `Transfer(1000)` | 0 / 1000 | nil |
| | from 100, to 200 | `Transfer(101)` | 100 / 200 | `ErrInsufficientFunds` |
| | from 100, to 200 | `Transfer(0)` | 100 / 200 | `ErrInvalidAmount` |
| | from 100, to 200 | `Transfer(-100)` | 100 / 200 | `ErrInvalidAmount` |
| | 5000 + 5000 | many transfers, some failing | total stays 10000 | – |
| ErrorsAreWrappedWithContext | 100 | `Withdraw(250)` | – | wraps `ErrInsufficientFunds`, but isn't the bare sentinel |

## How to run

From `go-practice/`:

```bash
go test ./exercises/02-bank/
go test -v -run TestTransfer ./exercises/02-bank/
```

## Hints

1. Every method needs a pointer receiver (`*Account`). With a value receiver, `Deposit` would change a copy and the caller would never see it.
2. Validate first, change state last. If you return early on every problem, there's nothing to undo.
3. `fmt.Errorf("...: %w", ErrInsufficientFunds)` wraps; `%v` would only copy the text, and `errors.Is` would stop matching.
4. In `Transfer`, check the amount and `from`'s balance before touching either account. Inside the package you can read `from.balance` directly.

## What to search for

- "golang sentinel errors errors.Is"
- "golang pointer receiver vs value receiver"
- "golang fmt.Errorf %w wrap error"
- "why not use float for money"
- Docs: pkg.go.dev/errors, go.dev/blog/go1.13-errors

## Stretch goals

- Make `Account` safe for concurrent use with a `sync.Mutex`. Careful: `Transfer` locks two accounts. How do you avoid a deadlock when A→B and B→A happen at once?
- Add a `History()` method that returns a copy of every transaction (and make sure callers can't modify your internal slice).
- Add a `MaxBalance` limit with its own sentinel error.

## What you'll have learned

- Pointer receivers and why methods that change state need them.
- Useful zero values: `var a Account` just works.
- Sentinel errors, wrapping with `%w`, and checking with `errors.Is`.
- "Validate, then mutate" so failures leave no half-done changes.
