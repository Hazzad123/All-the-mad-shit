package webhook

import (
	"errors"
	"time"
)

// SignatureHeader is the header Pennypost signs every delivery with:
//
//	Pennypost-Signature: t=1767225600,v1=5257a869e7ecebeda32affa62cdca3fa51cad7e77a0e56ff536d0ce8e108d8bd
//
// v1 is the hex HMAC-SHA256, under your webhook secret, of the timestamp, a
// dot and the raw request body ("1767225600.{...}"). During a secret rotation
// Pennypost sends one v1 per active secret.
const SignatureHeader = "Pennypost-Signature"

// DefaultTolerance is how far a delivery's timestamp may be from our clock.
const DefaultTolerance = 5 * time.Minute

// Errors returned by VerifySignature.
var (
	ErrMissingSignature    = errors.New("missing signature header")
	ErrMalformedSignature  = errors.New("malformed signature header")
	ErrSignatureMismatch   = errors.New("signature does not match")
	ErrTimestampOutOfRange = errors.New("signature timestamp outside tolerance")
)

// VerifySignature checks a Pennypost-Signature header against body. It
// returns nil if any v1 signature matches and the timestamp is within
// tolerance of now (in either direction, inclusive). Otherwise:
//
//   - ErrMissingSignature: header is empty
//   - ErrMalformedSignature: an item isn't key=value, t isn't an integer,
//     or there is no t or no v1 (unknown keys like v0 are ignored)
//   - ErrSignatureMismatch: no v1 matches (compare in constant time)
//   - ErrTimestampOutOfRange: signature fine, but t is too old or too new
func VerifySignature(header string, body, secret []byte, now time.Time, tolerance time.Duration) error {
	// TODO: implement (M1).
	return errors.New("not implemented")
}
