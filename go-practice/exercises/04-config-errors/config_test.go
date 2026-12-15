package configerrors

import (
	"errors"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"
)

// env turns a map into a getenv function, so tests never touch the real
// environment (and can run in parallel).
func env(m map[string]string) func(string) string {
	return func(key string) string { return m[key] }
}

func TestLoad_Defaults(t *testing.T) {
	cfg, err := Load(env(map[string]string{"ENV": "dev"}))
	if err != nil {
		t.Fatalf("Load with only ENV set returned %v; every other setting has a default", err)
	}
	want := Config{Env: "dev", Port: 8080, CodeExpiry: 900 * time.Second, ResendLimit: 30 * time.Second}
	if cfg != want {
		t.Errorf("Load defaults:\n got: %+v\nwant: %+v", cfg, want)
	}
}

func TestLoad_Overrides(t *testing.T) {
	cfg, err := Load(env(map[string]string{
		"ENV":                  "prod",
		"PORT":                 "9090",
		"CODE_EXPIRY_SECONDS":  "300",
		"RESEND_LIMIT_SECONDS": " 0 ",
	}))
	if err != nil {
		t.Fatalf("Load returned %v, want nil", err)
	}
	want := Config{Env: "prod", Port: 9090, CodeExpiry: 5 * time.Minute, ResendLimit: 0}
	if cfg != want {
		t.Errorf("Load overrides:\n got: %+v\nwant: %+v\n(values are trimmed, and RESEND_LIMIT_SECONDS=0 means no limit)", cfg, want)
	}
}

func TestLoad_MissingEnv(t *testing.T) {
	for _, value := range []string{"", "   "} {
		t.Run(strconv.Quote(value), func(t *testing.T) {
			cfg, err := Load(env(map[string]string{"ENV": value}))
			if err == nil {
				t.Fatal("Load without ENV returned nil error; ENV is required")
			}
			var me *MissingError
			if !errors.As(err, &me) {
				t.Fatalf("errors.As(err, *MissingError) = false for %v (%T)", err, err)
			}
			if me.Key != "ENV" {
				t.Errorf("MissingError.Key = %q, want %q", me.Key, "ENV")
			}
			if !strings.Contains(err.Error(), "ENV") {
				t.Errorf("error message %q should name the missing key", err)
			}
			if cfg != (Config{}) {
				t.Errorf("on error Load should return the zero Config, got %+v", cfg)
			}
		})
	}
}

func TestLoad_InvalidValues(t *testing.T) {
	tests := []struct {
		name    string
		key     string
		value   string
		wantIs  error
		whyText string
	}{
		{"port not a number", "PORT", "eighty", strconv.ErrSyntax, "Atoi fails with ErrSyntax"},
		{"port with decimal", "PORT", "80.5", strconv.ErrSyntax, "ports are whole numbers"},
		{"port too big for int", "PORT", "99999999999999999999", strconv.ErrRange, "Atoi fails with ErrRange"},
		{"port zero", "PORT", "0", ErrOutOfRange, "ports are 1-65535"},
		{"port too high", "PORT", "70000", ErrOutOfRange, "ports are 1-65535"},
		{"expiry not a number", "CODE_EXPIRY_SECONDS", "15m", strconv.ErrSyntax, "the value is seconds, not a duration string"},
		{"expiry zero", "CODE_EXPIRY_SECONDS", "0", ErrOutOfRange, "a code that expires immediately is useless"},
		{"expiry negative", "CODE_EXPIRY_SECONDS", "-5", ErrOutOfRange, "negative expiry makes no sense"},
		{"resend negative", "RESEND_LIMIT_SECONDS", "-1", ErrOutOfRange, "0 is allowed, negative isn't"},
		{"resend not a number", "RESEND_LIMIT_SECONDS", "thirty", strconv.ErrSyntax, "Atoi fails with ErrSyntax"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := Load(env(map[string]string{"ENV": "dev", tt.key: tt.value}))
			if err == nil {
				t.Fatalf("Load with %s=%q returned nil error (%s)", tt.key, tt.value, tt.whyText)
			}
			var ie *InvalidError
			if !errors.As(err, &ie) {
				t.Fatalf("errors.As(err, *InvalidError) = false for %v (%T)", err, err)
			}
			if ie.Key != tt.key || ie.Value != tt.value {
				t.Errorf("InvalidError{Key: %q, Value: %q}, want {Key: %q, Value: %q}", ie.Key, ie.Value, tt.key, tt.value)
			}
			if !errors.Is(err, tt.wantIs) {
				t.Errorf("errors.Is(err, %v) = false for %v\n(%s; keep the cause in InvalidError.Err and add an Unwrap method)", tt.wantIs, err, tt.whyText)
			}
			if !strings.Contains(err.Error(), tt.key) {
				t.Errorf("error message %q should name the key %s", err, tt.key)
			}
		})
	}
}

func TestLoad_NumErrorIsReachable(t *testing.T) {
	_, err := Load(env(map[string]string{"ENV": "dev", "PORT": "abc"}))
	var ne *strconv.NumError
	if !errors.As(err, &ne) {
		t.Fatalf("errors.As(err, *strconv.NumError) = false for %v; wrap the strconv error, don't replace it", err)
	}
	if ne.Func != "Atoi" {
		t.Errorf("NumError.Func = %q, want %q", ne.Func, "Atoi")
	}
}

func TestLoad_ReportsEveryProblem(t *testing.T) {
	_, err := Load(env(map[string]string{
		"PORT":                 "abc",
		"CODE_EXPIRY_SECONDS":  "0",
		"RESEND_LIMIT_SECONDS": "-1",
	}))
	if err == nil {
		t.Fatal("Load returned nil error with four problems")
	}
	got := problemKeys(err)
	want := []string{"ENV", "PORT", "CODE_EXPIRY_SECONDS", "RESEND_LIMIT_SECONDS"}
	if !slices.Equal(got, want) {
		t.Errorf("problems reported for keys %v, want %v\n(check every setting and combine the errors with errors.Join instead of returning at the first one)", got, want)
	}
}

// problemKeys walks a joined error and returns the key of each
// *MissingError or *InvalidError, in order. errors.Join returns an error
// with an Unwrap() []error method; that's how you get at each one.
func problemKeys(err error) []string {
	var errs []error
	if joined, ok := err.(interface{ Unwrap() []error }); ok {
		errs = joined.Unwrap()
	} else {
		errs = []error{err}
	}
	var keys []string
	for _, e := range errs {
		var me *MissingError
		var ie *InvalidError
		switch {
		case errors.As(e, &me):
			keys = append(keys, me.Key)
		case errors.As(e, &ie):
			keys = append(keys, ie.Key)
		}
	}
	return keys
}
