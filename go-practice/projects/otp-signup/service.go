// Package signup is Juniper Health's passwordless sign-up service: it emails a
// one-time code, verifies it, and hands back a short-lived onboarding token.
package signup

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"time"
)

// Clock tells the service what time it is. Tests pass a fake one.
type Clock interface {
	Now() time.Time
}

// ClockFunc adapts a plain function to the Clock interface.
type ClockFunc func() time.Time

// Now implements Clock.
func (f ClockFunc) Now() time.Time { return f() }

// Mailer sends a sign-up code to an email address.
type Mailer interface {
	SendCode(ctx context.Context, email, code string) error
}

// Config holds the service's tunable settings. Zero values get defaults in New.
type Config struct {
	CodeSecret     []byte        // HMAC key for hashing codes before storing them
	TokenSecret    []byte        // HMAC key for signing onboarding tokens
	CodeTTL        time.Duration // how long a code is valid; default 15m
	ResendInterval time.Duration // minimum gap between codes to one email; default 30s
	MaxAttempts    int           // verify attempts allowed per challenge; default 5
	TokenTTL       time.Duration // onboarding token lifetime; default 12h
}

// Deps are the service's collaborators. Nil fields get production defaults
// in New (real clock, crypto/rand, a logger that discards everything).
type Deps struct {
	Store  Store
	Mailer Mailer
	Clock  Clock
	Rand   io.Reader
	Logger *slog.Logger
}

// Service handles the sign-up HTTP API.
type Service struct {
	cfg    Config
	store  Store
	mailer Mailer
	clock  Clock
	rand   io.Reader
	log    *slog.Logger
}

// New returns a Service, filling in defaults for zero-valued settings.
func New(cfg Config, d Deps) *Service {
	if cfg.CodeTTL == 0 {
		cfg.CodeTTL = 15 * time.Minute
	}
	if cfg.ResendInterval == 0 {
		cfg.ResendInterval = 30 * time.Second
	}
	if cfg.MaxAttempts == 0 {
		cfg.MaxAttempts = 5
	}
	if cfg.TokenTTL == 0 {
		cfg.TokenTTL = 12 * time.Hour
	}
	if d.Clock == nil {
		d.Clock = ClockFunc(time.Now)
	}
	if d.Rand == nil {
		d.Rand = rand.Reader
	}
	if d.Logger == nil {
		d.Logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	}
	return &Service{
		cfg:    cfg,
		store:  d.Store,
		mailer: d.Mailer,
		clock:  d.Clock,
		rand:   d.Rand,
		log:    d.Logger,
	}
}

// Handler returns the service's routes:
//
//	POST /v1/auth/code/start
//	POST /v1/auth/code/verify
//	GET  /v1/onboarding/me   (requires an onboarding token)
func (s *Service) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("POST /v1/auth/code/start", s.handleStart)
	mux.HandleFunc("POST /v1/auth/code/verify", s.handleVerify)
	mux.Handle("GET /v1/onboarding/me",
		RequireOnboardingToken(s.cfg.TokenSecret, s.clock)(http.HandlerFunc(s.handleMe)))
	return mux
}

// errorResponse is the body of every non-2xx response.
type errorResponse struct {
	Message string `json:"message"`
}

// writeJSON writes v as a JSON response with the given status.
func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

// writeError writes {"message": msg} with the given status.
func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, errorResponse{Message: msg})
}

// decodeJSON reads a small JSON object from the request body into dst.
func decodeJSON(w http.ResponseWriter, r *http.Request, dst any) error {
	r.Body = http.MaxBytesReader(w, r.Body, 64<<10)
	return json.NewDecoder(r.Body).Decode(dst)
}
