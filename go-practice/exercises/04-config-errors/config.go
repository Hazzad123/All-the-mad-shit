// Package configerrors loads service settings from environment variables and
// reports every problem at once.
package configerrors

import (
	"errors"
	"time"
)

// Config holds the settings the sign-up service needs.
type Config struct {
	Env         string        // ENV: required, e.g. "dev", "staging", "prod"
	Port        int           // PORT: default 8080, 1-65535
	CodeExpiry  time.Duration // CODE_EXPIRY_SECONDS: default 900, 1-86400
	ResendLimit time.Duration // RESEND_LIMIT_SECONDS: default 30, 0-3600
}

// ErrOutOfRange is wrapped by an *InvalidError when a number parses but is
// outside the allowed range.
var ErrOutOfRange = errors.New("out of range")

// MissingError reports a required setting that was not set.
type MissingError struct {
	Key string
}

func (e *MissingError) Error() string {
	// TODO: return a message that names the missing key.
	return ""
}

// InvalidError reports a setting whose value could not be used. Err is the
// underlying cause, such as a *strconv.NumError or ErrOutOfRange.
type InvalidError struct {
	Key   string
	Value string
	Err   error
}

func (e *InvalidError) Error() string {
	// TODO: return a message with the key, the value and the cause.
	return ""
}

// Unwrap lets errors.Is and errors.As look inside, for example
// errors.Is(err, strconv.ErrSyntax).
func (e *InvalidError) Unwrap() error {
	// TODO: return the cause.
	return nil
}

// Load reads settings using getenv (pass os.Getenv in production, a map
// lookup in tests). Values are trimmed of surrounding spaces; an empty value
// means "not set".
//
// It checks every setting and returns all problems combined with errors.Join,
// so an engineer fixing a deployment sees everything wrong at once. On error
// it returns the zero Config.
func Load(getenv func(string) string) (Config, error) {
	// TODO: read ENV (required), PORT (default 8080, 1-65535),
	// CODE_EXPIRY_SECONDS (default 900, 1-86400) and
	// RESEND_LIMIT_SECONDS (default 30, 0-3600). Collect every problem in a
	// []error and return errors.Join(errs...).
	return Config{}, errors.New("not implemented")
}
