// Package shortener is a small URL shortener: base62 codes, a pluggable
// store, a JSON HTTP API, file persistence and per-client rate limiting.
package shortener

import (
	"errors"
	"fmt"
	"math"
	"strings"
)

// Alphabet is the base62 digit set, in value order: '0' is 0, 'A' is 10,
// 'a' is 36 and 'z' is 61. Changing the order would change every code.
const Alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"

// ErrInvalidCode is returned (wrapped) by Decode for input that is not a
// valid base62 number.
var ErrInvalidCode = errors.New("invalid base62 code")

// Encode returns n written in base62 using Alphabet. Encode(0) is "0".
func Encode(n uint64) string {
	if n == 0 {
		return Alphabet[:1]
	}
	// The largest uint64 needs 11 base62 digits, so a fixed array avoids
	// allocating while we build the digits from the right.
	var buf [11]byte
	i := len(buf)
	for n > 0 {
		i--
		buf[i] = Alphabet[n%62]
		n /= 62
	}
	return string(buf[i:])
}

// Decode parses a base62 string produced by Encode. It returns an error
// wrapping ErrInvalidCode for an empty string, a character outside
// Alphabet, or a value too large for a uint64.
func Decode(s string) (uint64, error) {
	if s == "" {
		return 0, fmt.Errorf("%w: empty string", ErrInvalidCode)
	}
	var n uint64
	for i := 0; i < len(s); i++ {
		d := strings.IndexByte(Alphabet, s[i])
		if d < 0 {
			return 0, fmt.Errorf("%w: %q at position %d is not a base62 character", ErrInvalidCode, s[i], i)
		}
		// Check before multiplying: n*62 + d must not wrap around.
		if n > (math.MaxUint64-uint64(d))/62 {
			return 0, fmt.Errorf("%w: %q is too large for a uint64", ErrInvalidCode, s)
		}
		n = n*62 + uint64(d)
	}
	return n, nil
}
