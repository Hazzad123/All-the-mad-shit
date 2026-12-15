package webhook

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"strconv"
	"strings"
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
// tolerance of now (in either direction, inclusive).
func VerifySignature(header string, body, secret []byte, now time.Time, tolerance time.Duration) error {
	if strings.TrimSpace(header) == "" {
		return ErrMissingSignature
	}

	var (
		ts      int64
		haveTS  bool
		sigs    [][]byte
		haveSig bool
	)
	for _, item := range strings.Split(header, ",") {
		key, value, ok := strings.Cut(strings.TrimSpace(item), "=")
		if !ok {
			return ErrMalformedSignature
		}
		switch key {
		case "t":
			n, err := strconv.ParseInt(value, 10, 64)
			if err != nil {
				return ErrMalformedSignature
			}
			ts, haveTS = n, true
		case "v1":
			haveSig = true
			// A v1 that isn't hex can never match; skip it rather than
			// fail, in case another v1 is fine.
			if sig, err := hex.DecodeString(value); err == nil {
				sigs = append(sigs, sig)
			}
		default:
			// Unknown schemes (v0, future v2) are ignored, so Pennypost
			// can add new ones without breaking us.
		}
	}
	if !haveTS || !haveSig {
		return ErrMalformedSignature
	}

	// Check the signature before trusting the timestamp: an unsigned
	// timestamp means nothing.
	want := expectedSignature(secret, ts, body)
	matched := false
	for _, sig := range sigs {
		// hmac.Equal is constant-time: comparing with == or bytes.Equal
		// returns sooner the earlier the first wrong byte, and an attacker
		// can measure that.
		if hmac.Equal(sig, want) {
			matched = true
		}
	}
	if !matched {
		return ErrSignatureMismatch
	}

	// The timestamp is signed, so an attacker can't refresh it: this
	// stops a captured request being replayed hours later.
	age := now.Sub(time.Unix(ts, 0))
	if age > tolerance || age < -tolerance {
		return ErrTimestampOutOfRange
	}
	return nil
}

// expectedSignature is HMAC-SHA256(secret, "<ts>.<body>").
func expectedSignature(secret []byte, ts int64, body []byte) []byte {
	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(strconv.FormatInt(ts, 10)))
	mac.Write([]byte("."))
	mac.Write(body)
	return mac.Sum(nil)
}
