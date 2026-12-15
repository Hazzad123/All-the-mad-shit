// Package otpcodes generates, hashes and verifies one-time sign-in codes.
package otpcodes

import (
	"errors"
	"io"
)

// GenerateCode returns a uniformly random 6-digit code such as "042137".
//
// It reads 4 bytes at a time from r as a big-endian uint32, rejects values
// >= 4,294,000,000 and tries again, and otherwise uses n % 1,000,000,
// zero-padded to 6 digits. A nil r means crypto/rand.Reader. Pass a
// fixed reader in tests to get predictable codes.
func GenerateCode(r io.Reader) (string, error) {
	// TODO: io.ReadFull 4 bytes, binary.BigEndian.Uint32, reject and redraw
	// at or above the limit, then fmt.Sprintf("%06d", ...).
	return "", errors.New("not implemented")
}

// HashCode returns the hex-encoded HMAC-SHA256 of code under secret. Store
// this, never the code itself.
func HashCode(secret []byte, code string) string {
	// TODO: hmac.New(sha256.New, secret), write the code, hex-encode the sum.
	return ""
}

// VerifyCode reports whether code matches hash (as made by HashCode with the
// same secret), using a constant-time comparison.
func VerifyCode(secret []byte, code, hash string) bool {
	// TODO: decode the hex hash, recompute the MAC, compare with hmac.Equal.
	return false
}

// NewChallengeID returns a random UUID version 4, such as
// "9b2e4c1a-7f3d-4e8b-a1c2-3d4e5f6a7b8c", made from 16 bytes of r.
// A nil r means crypto/rand.Reader.
func NewChallengeID(r io.Reader) (string, error) {
	// TODO: read 16 bytes, set the version and variant bits, format as
	// 8-4-4-4-12 lowercase hex.
	return "", errors.New("not implemented")
}
