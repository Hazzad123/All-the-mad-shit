// Package configerrors loads service settings from environment variables and
// reports every problem at once.
package configerrors

import (
	"errors"
	"fmt"
	"strconv"
	"strings"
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
	return fmt.Sprintf("config: %s is required", e.Key)
}

// InvalidError reports a setting whose value could not be used. Err is the
// underlying cause, such as a *strconv.NumError or ErrOutOfRange.
type InvalidError struct {
	Key   string
	Value string
	Err   error
}

func (e *InvalidError) Error() string {
	return fmt.Sprintf("config: %s=%q is invalid: %v", e.Key, e.Value, e.Err)
}

// Unwrap lets errors.Is and errors.As look inside, for example
// errors.Is(err, strconv.ErrSyntax).
func (e *InvalidError) Unwrap() error {
	return e.Err
}

// Load reads settings using getenv (pass os.Getenv in production, a map
// lookup in tests). Values are trimmed of surrounding spaces; an empty value
// means "not set".
//
// It checks every setting and returns all problems combined with errors.Join,
// so an engineer fixing a deployment sees everything wrong at once. On error
// it returns the zero Config.
func Load(getenv func(string) string) (Config, error) {
	var (
		cfg  Config
		errs []error
	)
	get := func(key string) string { return strings.TrimSpace(getenv(key)) }

	cfg.Env = get("ENV")
	if cfg.Env == "" {
		errs = append(errs, &MissingError{Key: "ENV"})
	}

	port, err := intSetting(get, "PORT", 8080, 1, 65535)
	if err != nil {
		errs = append(errs, err)
	}
	cfg.Port = port

	expiry, err := intSetting(get, "CODE_EXPIRY_SECONDS", 900, 1, 24*60*60)
	if err != nil {
		errs = append(errs, err)
	}
	cfg.CodeExpiry = time.Duration(expiry) * time.Second

	resend, err := intSetting(get, "RESEND_LIMIT_SECONDS", 30, 0, 60*60)
	if err != nil {
		errs = append(errs, err)
	}
	cfg.ResendLimit = time.Duration(resend) * time.Second

	// errors.Join returns nil when there are no errors.
	if err := errors.Join(errs...); err != nil {
		return Config{}, err
	}
	return cfg, nil
}

// intSetting reads an integer setting with a default and an allowed range.
func intSetting(get func(string) string, key string, def, lo, hi int) (int, error) {
	raw := get(key)
	if raw == "" {
		return def, nil
	}
	n, err := strconv.Atoi(raw)
	if err != nil {
		// err is a *strconv.NumError that wraps strconv.ErrSyntax or
		// strconv.ErrRange. Keep it as the cause rather than flattening it
		// to a string, so callers can still inspect it.
		return 0, &InvalidError{Key: key, Value: raw, Err: err}
	}
	if n < lo || n > hi {
		return 0, &InvalidError{
			Key:   key,
			Value: raw,
			Err:   fmt.Errorf("%w: must be between %d and %d", ErrOutOfRange, lo, hi),
		}
	}
	return n, nil
}
