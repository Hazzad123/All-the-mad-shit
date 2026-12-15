// Command server runs the sign-up service locally with an in-memory store and
// a mailer that prints codes to stdout instead of sending email.
//
//	go run ./solutions/projects/otp-signup/cmd/server
//
// Environment:
//
//	ADDR                  listen address (default ":8080")
//	SIGNUP_CODE_SECRET    HMAC key for code hashes (random if unset)
//	SIGNUP_TOKEN_SECRET   HMAC key for onboarding tokens (random if unset)
package main

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	signup "github.com/Hazzad123/All-the-mad-shit/go-practice/solutions/projects/otp-signup"
)

// stdoutMailer pretends to send email by printing it. It writes to stdout,
// not the application log: the app log must never contain codes, and this
// stands in for the outside world (your inbox), not for the app.
type stdoutMailer struct{}

func (stdoutMailer) SendCode(_ context.Context, email, code string) error {
	fmt.Printf("[dev outbox] to=%s: your Juniper Health code is %s\n", email, code)
	return nil
}

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stderr, nil))

	svc := signup.New(signup.Config{
		CodeSecret:  secretFromEnv(logger, "SIGNUP_CODE_SECRET"),
		TokenSecret: secretFromEnv(logger, "SIGNUP_TOKEN_SECRET"),
	}, signup.Deps{
		Store:  signup.NewMemoryStore(),
		Mailer: stdoutMailer{},
		Logger: logger,
	})

	addr := os.Getenv("ADDR")
	if addr == "" {
		addr = ":8080"
	}
	srv := &http.Server{
		Addr:              addr,
		Handler:           svc.Handler(),
		ReadHeaderTimeout: 5 * time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	go func() {
		logger.Info("listening", "addr", addr)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			logger.Error("server failed", "err", err)
			os.Exit(1)
		}
	}()

	<-ctx.Done()
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		logger.Error("shutdown failed", "err", err)
	}
}

// secretFromEnv reads a secret, or makes a random one for local development.
func secretFromEnv(logger *slog.Logger, name string) []byte {
	if v := os.Getenv(name); v != "" {
		return []byte(v)
	}
	logger.Warn("secret not set; using a random one (tokens won't survive a restart)", "env", name)
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return b
}
