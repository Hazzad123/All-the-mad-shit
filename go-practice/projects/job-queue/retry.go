package jobs

import "time"

// PermanentError marks an error that retrying can't fix (bad input, a 4xx
// from another service). Wrap errors with Permanent to stop retries.
type PermanentError struct {
	Err error
}

func (e *PermanentError) Error() string { return "permanent: " + e.Err.Error() }

// Unwrap lets errors.Is and errors.As see the wrapped error.
func (e *PermanentError) Unwrap() error {
	// TODO
	return nil
}

// Permanent wraps err so the queue won't retry it. Permanent(nil) is nil.
func Permanent(err error) error {
	// TODO
	return err
}

// IsPermanent reports whether err, or any error it wraps, is a
// *PermanentError.
func IsPermanent(err error) bool {
	// TODO: errors.As
	return false
}

// Backoff returns how long to wait after the given failed attempt (1 for the
// first failure) before trying again.
//
// The delay doubles each attempt (base, 2*base, 4*base, ...) up to max, then
// "equal jitter" is applied: half the delay is fixed and the other half is
// scaled by r, a random number in [0, 1):
//
//	d = min(base * 2^(attempt-1), max)
//	return d/2 + r * (d - d/2)
//
// Watch out for overflow with large attempt numbers.
func Backoff(attempt int, base, max time.Duration, r float64) time.Duration {
	// TODO
	return 0
}
