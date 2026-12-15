# 03 · validate-email: sign-up validation as acceptance criteria

**Keystone lessons (Go in Practice):** Table-Driven Tests (`go-test-basics`), Errors Are Values (`go-errors`), JSON In, JSON Out (`go-json`, on validation and helpful 400s).

## Context

Juniper Health is launching passwordless sign-up: you type your email and we send you a code. The product owner has written the email rules as acceptance criteria, and QA will test against exactly these rules. Your job is to turn the ticket into code **and** into a test table that anyone can read.

You'll also validate the delivery **target** (`"email"` or `"sms"`) that the client sends with the request.

## What to build

In `exercises/03-validate-email/validate.go`:

```go
type ValidationError struct {
    Field  string
    Reason string
}
func (e *ValidationError) Error() string

func ValidateEmail(s string) error
func ValidateTarget(target string, allowed []string) error
```

`ValidateEmail` rules, after trimming surrounding whitespace:

1. Length is 6–255 characters.
2. No spaces inside.
3. Only ASCII 33–126, and none of `"` `(` `)` `[` `]` `;` `:` `<` `>` `\` `,`.
4. Exactly one `@`, and it isn't the first or last character.
5. No two dots in a row, and no dot as the first or last character.

Both functions return `nil` or a `*ValidationError` (`Field` is `"email"` or `"target"`) that callers can find with `errors.As`. `Error()` mentions both the field and the reason. `ValidateTarget` ignores case and surrounding spaces, and its reason lists the allowed values.

## Acceptance criteria

`TestValidateEmail_Valid`, all return `nil`:

| Input | Why it's valid |
|---|---|
| `ann@example.com` | normal address |
| `"  ann@example.com  "` | surrounding spaces trimmed |
| `"\tann@example.com\n"` | tabs/newlines trimmed too |
| `a.b-c_d+tag@sub.example.co.uk` | `.` `-` `_` `+` allowed |
| `x@y.io` | exactly 6 characters |
| `UPPER@EXAMPLE.COM` | case doesn't matter |
| `o'brien@example.ie` | `'` isn't forbidden |
| `1234@5678` | no dot needed in the domain |
| `!#$%&*@example.com` | these symbols aren't forbidden |
| 64 `a` + `@` + 186 `b` + `.com` | exactly 255 characters |

`TestValidateEmail_Invalid`, all return a `*ValidationError{Field: "email"}` with a non-empty reason:

| Input | Why it's invalid |
|---|---|
| `""`, `"     "` | empty |
| `a@b.c` | 5 characters |
| 64 `a` + `@` + 187 `b` + `.com` | 256 characters |
| `ann smith@example.com`, `ann@exa mple.com` | space inside |
| `"ann\t@example.com"` | tab is below ASCII 33 |
| `"ann@example.com\x7f"` | DEL is above 126 |
| `ann@exämple.com` | not ASCII |
| `"ann"@example.com`, `ann(x)@…`, `ann@[10.0.0.1]`, `ann;x@…`, `ann:x@…`, `<ann@example.com>`, `ann\x@…`, `ann,bob@…` | forbidden characters |
| `annexample.com` | no `@` |
| `ann@@example.com`, `a@b@example.com` | two `@` |
| `@example.com`, `annabel@` | `@` first / last |
| `ann..x@example.com`, `ann@example..com` | `..` |
| `.ann@example.com`, `ann@example.com.` | dot first / last |

`TestValidationError_Message`: `Error()` contains the field and the reason.

`TestValidateTarget`, with allowed `["email", "sms"]`:

| Input | Expected |
|---|---|
| `email`, `sms`, `" SMS "` | `nil` |
| `""`, `"   "`, `push`, `e-mail` | `*ValidationError{Field: "target"}` |
| `email` with allowed `nil` | error |
| `push` | the reason mentions `email` and `sms` |

## How to run

From `go-practice/`:

```bash
go test ./exercises/03-validate-email/
go test -v -run TestValidateEmail_Invalid ./exercises/03-validate-email/
```

## Hints

1. Do the cheap checks first (empty, length), then the character loop, then the `@` and dot rules.
2. A small closure such as `invalid := func(reason string) error { return &ValidationError{Field: "email", Reason: reason} }` keeps each rule on one line.
3. `for _, r := range s` gives you runes, so `ä` arrives as one value greater than 126. `strings.ContainsRune(forbidden, r)` checks the forbidden list.
4. `strings.Count(s, "@")`, `strings.Contains(s, "..")`, `strings.HasPrefix` and `strings.HasSuffix` cover rules 4 and 5.
5. `Error()` has a pointer receiver, so return `&ValidationError{...}`. `errors.As(err, &ve)` needs `ve` to be a `*ValidationError`.

## What to search for

- "golang custom error type errors.As"
- "golang table driven tests t.Run"
- "golang iterate string runes vs bytes"
- "golang strings.EqualFold"
- "email validation regex vs rules"
- Docs: pkg.go.dev/strings, pkg.go.dev/errors, go.dev/wiki/TableDrivenTests

## Stretch goals

- Return **all** the problems, not just the first, using `errors.Join`.
- Write a fuzz test (`FuzzValidateEmail`) that checks `ValidateEmail` never panics and never accepts a string containing a space.
- Add a rule that the domain part must contain a dot, then update the table. Notice how the tests show you exactly which rows change.

## What you'll have learned

- Writing acceptance criteria as a table-driven test that non-Go people can read.
- Custom error types with fields, and finding them with `errors.As`.
- Bytes vs runes in Go strings.
- Ordering validation rules so error messages are helpful.
