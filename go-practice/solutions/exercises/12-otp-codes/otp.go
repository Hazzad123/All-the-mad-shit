// Package otpcodes generates, hashes and verifies one-time sign-in codes.
package otpcodes

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"fmt"
	"io"
)

// codeSpace is how many different 6-digit codes there are.
const codeSpace = 1_000_000

// limit is the largest multiple of codeSpace that fits in a uint32
// (4,294,000,000). Values at or above it are thrown away: if we kept them,
// n % codeSpace would make codes 000000-967295 slightly more likely than the
// rest. That unevenness is called modulo bias.
const limit = (1 << 32) / codeSpace * codeSpace

// GenerateCode returns a uniformly random 6-digit code such as "042137".
//
// It reads 4 bytes at a time from r as a big-endian uint32, rejects values
// >= 4,294,000,000 and tries again, and otherwise uses n % 1,000,000,
// zero-padded to 6 digits. A nil r means crypto/rand.Reader. Pass a
// fixed reader in tests to get predictable codes.
func GenerateCode(r io.Reader) (string, error) {
	if r == nil {
		r = rand.Reader
	}
	var buf [4]byte
	for {
		// io.ReadFull, not r.Read: Read may return fewer bytes than asked.
		if _, err := io.ReadFull(r, buf[:]); err != nil {
			return "", fmt.Errorf("otp: read random bytes: %w", err)
		}
		n := binary.BigEndian.Uint32(buf[:])
		if n >= limit {
			continue // reject and redraw to avoid modulo bias
		}
		return fmt.Sprintf("%06d", n%codeSpace), nil
	}
}

// HashCode returns the hex-encoded HMAC-SHA256 of code under secret. Store
// this, never the code itself: if the database leaks, the codes don't, and
// without the secret nobody can brute-force a million hashes offline.
func HashCode(secret []byte, code string) string {
	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(code)) // a hash.Hash's Write never returns an error
	return hex.EncodeToString(mac.Sum(nil))
}

// VerifyCode reports whether code matches hash (as made by HashCode with the
// same secret). The comparison takes the same time however many bytes match,
// so an attacker can't learn the hash a byte at a time by measuring.
func VerifyCode(secret []byte, code, hash string) bool {
	want, err := hex.DecodeString(hash)
	if err != nil {
		return false
	}
	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(code))
	// hmac.Equal is constant-time; == or bytes.Equal stop at the first
	// difference.
	return hmac.Equal(mac.Sum(nil), want)
}

// NewChallengeID returns a random UUID version 4, such as
// "9b2e4c1a-7f3d-4e8b-a1c2-3d4e5f6a7b8c", made from 16 bytes of r.
// A nil r means crypto/rand.Reader.
func NewChallengeID(r io.Reader) (string, error) {
	if r == nil {
		r = rand.Reader
	}
	var b [16]byte
	if _, err := io.ReadFull(r, b[:]); err != nil {
		return "", fmt.Errorf("otp: read random bytes: %w", err)
	}
	b[6] = b[6]&0x0f | 0x40 // version 4: the 13th hex digit is "4"
	b[8] = b[8]&0x3f | 0x80 // RFC 4122 variant: the 17th hex digit is 8, 9, a or b

	h := hex.EncodeToString(b[:])
	return h[0:8] + "-" + h[8:12] + "-" + h[12:16] + "-" + h[16:20] + "-" + h[20:32], nil
}
