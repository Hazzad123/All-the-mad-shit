package jobs

import (
	"errors"
	"time"
)

// PermanentError marks an error that retrying can't fix (bad input, a 4xx
// from another service). Wrap errors with Permanent to stop retries.
type PermanentError struct {
	Err error
}

func (e *PermanentError) Error() string { return "permanent: " + e.Err.Error() }

// Unwrap lets errors.Is and errors.As see the wrapped error.
func (e *PermanentError) Unwrap() error { return e.Err }

// Permanent wraps err so the queue won't retry it. Permanent(nil) is nil.
func Permanent(err error) error {
	if err == nil {
		return nil
	}
	return &PermanentError{Err: err}
}

// IsPermanent reports whether err, or any error it wraps, is a
// *PermanentError.
func IsPermanent(err error) bool {
	var pe *PermanentError
	return errors.As(err, &pe)
}

// Backoff returns how long to wait after the given failed attempt (1 for the
// first failure) before trying again.
//
// The delay doubles each attempt (base, 2*base, 4*base, ...) up to max, then
// "equal jitter" is applied: half the delay is fixed and the other half is
// scaled by r, a random number in [0, 1). Jitter stops many failing jobs
// retrying in lockstep and hammering a struggling service together.
func Backoff(attempt int, base, max time.Duration, r float64) time.Duration {
	d := base
	for i := 1; i < attempt && d < max; i++ {
		d *= 2
	}
	if d > max {
		d = max
	}
	half := d / 2
	return half + time.Duration(r*float64(d-half))
}

// runWithRetries calls job.Run until it succeeds, fails permanently, or
// runs out of attempts. interrupted is true if a shutdown deadline cut it
// off (in which case the job neither succeeded nor failed).
func (q *Queue) runWithRetries(job Job) (attempts int, interrupted bool, err error) {
	for attempt := 1; ; attempt++ {
		err = job.Run(q.runCtx)
		if err == nil {
			return attempt, false, nil
		}
		if q.runCtx.Err() != nil {
			return attempt, true, err
		}
		if IsPermanent(err) || attempt >= q.cfg.MaxAttempts {
			return attempt, false, err
		}
		d := Backoff(attempt, q.cfg.BaseDelay, q.cfg.MaxDelay, q.cfg.Rand())
		if q.cfg.Sleep(q.runCtx, d) != nil {
			return attempt, true, err
		}
	}
}
