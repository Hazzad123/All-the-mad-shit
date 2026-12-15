// Package shortener is a small URL shortener: base62 codes, a pluggable
// store, a JSON HTTP API, file persistence and per-client rate limiting.
package shortener

import "errors"

// Alphabet is the base62 digit set, in value order: '0' is 0, 'A' is 10,
// 'a' is 36 and 'z' is 61. Changing the order would change every code.
const Alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"

// ErrInvalidCode is returned (wrapped) by Decode for input that is not a
// valid base62 number.
var ErrInvalidCode = errors.New("invalid base62 code")

// Encode returns n written in base62 using Alphabet. Encode(0) is "0".
func Encode(n uint64) string {
	// TODO: repeatedly take n%62 (the last digit) and n/62 (the rest),
	// building the digits from right to left.
	return ""
}

// Decode parses a base62 string produced by Encode. It returns an error
// wrapping ErrInvalidCode for an empty string, a character outside
// Alphabet, or a value too large for a uint64.
func Decode(s string) (uint64, error) {
	// TODO: for each character, n = n*62 + its value. Check for overflow
	// before multiplying.
	return 0, errors.New("not implemented")
}
