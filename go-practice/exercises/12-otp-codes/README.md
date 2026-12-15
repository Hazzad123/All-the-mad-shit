# 12 · otp-codes: one-time codes done safely

**Keystone lessons (Go in Practice):** Interfaces the Go Way (`go-interfaces`, on `io.Reader`), Fakes, Stubs & httptest (`go-test-doubles`, on controlling randomness), Table-Driven Tests (`go-test-basics`), Errors Are Values (`go-errors`).

## Context

Juniper Health's passwordless sign-in emails a 6-digit code. A security review of the first version found three problems:

1. It used `math/rand`, so the codes were predictable.
2. `n % 1000000` on a random number made some codes more likely than others.
3. It stored the codes in plain text and compared them with `==`.

You're writing the small, well-tested crypto helpers that the sign-in service will use instead. You aren't inventing crypto, just using the standard library correctly.

## What to build

In `exercises/12-otp-codes/otp.go`:

```go
func GenerateCode(r io.Reader) (string, error)
func HashCode(secret []byte, code string) string
func VerifyCode(secret []byte, code, hash string) bool
func NewChallengeID(r io.Reader) (string, error)
```

- **GenerateCode** works like this:
  - read exactly 4 bytes from `r` as a big-endian `uint32`
  - if the value is ≥ 4,294,000,000 (the largest multiple of 1,000,000 that fits), throw it away and read 4 more
  - otherwise return `n % 1000000` as 6 zero-padded digits
  - not enough bytes gives an error and `""`; a `nil` `r` means `crypto/rand.Reader`
- **HashCode** returns the lowercase hex of HMAC-SHA256, with `secret` as the key and the code as the message.
- **VerifyCode** is `true` only if the code matches. Compare with `hmac.Equal` (constant time). A malformed hash gives `false`, never a panic.
- **NewChallengeID** reads 16 bytes and sets the UUID version-4 and variant bits:
  - `b[6] = b[6]&0x0f | 0x40`
  - `b[8] = b[8]&0x3f | 0x80`

  Format the result as lowercase `8-4-4-4-12` hex. `nil` means `crypto/rand.Reader`.

## Acceptance criteria

`TestGenerateCode_KnownBytes`:

| Bytes | Code | Why |
|---|---|---|
| `00 00 00 00` | `000000` | zero-padded |
| `00 00 00 2A` | `000042` | 42 |
| `00 0F 42 3F` | `999999` | 999,999 |
| `00 0F 42 40` | `000000` | 1,000,000 wraps |
| `01 00 00 00` | `777216` | big-endian: 16,777,216 |
| `FF F1 3D 7F` | `999999` | 4,293,999,999 is accepted |
| `FF F1 3D 80` then `00 00 00 07` | `000007` | 4,294,000,000 is rejected; redraw |
| `FF FF FF FF`, `FF FF FF FE`, `00 00 30 39` | `012345` | redraw until accepted |

| Test | Situation | Expected |
|---|---|---|
| ReaderErrors | empty, 3 bytes, rejected value then EOF, a failing reader | error and `""` |
| | bytes arrive one per `Read` | still `000042` |
| RealRandomness | `GenerateCode(nil)` × 500 | always 6 digits, ≥ 450 different |
| HashCode | secret `juniper-test-secret`, code `042137` | `5bca4f06…2836ab` (see test) |
| | same input twice / different code / different secret | same / different / different |
| VerifyCode | right code | `true` |
| | wrong code, `42137`, wrong secret, empty code, non-hex hash, empty hash, truncated hash | `false` |
| NewChallengeID | 16 × `00` | `00000000-0000-4000-8000-000000000000` |
| | `00 01 … 0f` | `00010203-0405-4607-8809-0a0b0c0d0e0f` |
| | 16 × `FF` | `ffffffff-ffff-4fff-bfff-ffffffffffff` |
| | 3 bytes | error |
| | `crypto/rand` × 200 | valid, unique UUIDv4s |

## How to run

From `go-practice/`:

```bash
go test ./exercises/12-otp-codes/
go test -v -run TestGenerateCode ./exercises/12-otp-codes/
```

## Hints

1. Use `io.ReadFull(r, buf[:])`, not `r.Read(buf)`. `Read` is allowed to return fewer bytes than you asked for, and one test checks this.
2. `binary.BigEndian.Uint32(buf[:])` turns 4 bytes into a number. The limit is `(1 << 32) / 1_000_000 * 1_000_000`.
3. `fmt.Sprintf("%06d", n)` zero-pads.
4. `mac := hmac.New(sha256.New, secret); mac.Write([]byte(code)); hex.EncodeToString(mac.Sum(nil))`. For verification, `hex.DecodeString` the stored hash and compare raw MACs with `hmac.Equal`.
5. For the UUID, `hex.EncodeToString(b[:])` gives 32 characters. Slice them at 8, 12, 16 and 20 and join with `-`.

## What to search for

- "modulo bias random number"
- "golang crypto/rand vs math/rand"
- "golang hmac sha256 example"
- "timing attack constant time comparison"
- "UUID version 4 format variant bits RFC 9562"
- Docs: pkg.go.dev/crypto/rand, pkg.go.dev/crypto/hmac, pkg.go.dev/encoding/binary, pkg.go.dev/testing/iotest

## Stretch goals

- Compare your `GenerateCode` with `rand.Int(rand.Reader, big.NewInt(1_000_000))`. It does the same rejection internally. Which would you use at work, and why?
- Bind the hash to the challenge: hash `challengeID + ":" + code`, so a code for one challenge can't verify another.
- Write a quick statistical test: generate 100,000 codes and check each leading digit appears about 10% of the time.

## What you'll have learned

- Why `crypto/rand` and rejection sampling matter for security codes.
- Taking an `io.Reader` so randomness can be faked in tests, and `io.ReadFull` vs `Read`.
- Storing HMACs, not secrets, and comparing them in constant time.
- What makes a UUID "version 4", down to the bits.
