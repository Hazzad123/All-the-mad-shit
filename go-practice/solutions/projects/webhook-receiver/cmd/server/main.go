// Command server receives Pennypost webhooks locally: it verifies and queues
// deliveries on POST /webhooks/pennypost and processes them in a background
// worker that just logs each event.
//
//	PENNYPOST_WEBHOOK_SECRET=whsec_dev go run ./solutions/projects/webhook-receiver/cmd/server
//
// Environment:
//
//	ADDR                      listen address (default ":8081")
//	PENNYPOST_WEBHOOK_SECRET  signing secret (required)
package main

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	webhook "github.com/Hazzad123/All-the-mad-shit/go-practice/solutions/projects/webhook-receiver"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stderr, nil))

	secret := os.Getenv("PENNYPOST_WEBHOOK_SECRET")
	if secret == "" {
		logger.Error("PENNYPOST_WEBHOOK_SECRET is required")
		os.Exit(1)
	}
	addr := os.Getenv("ADDR")
	if addr == "" {
		addr = ":8081"
	}

	clock := webhook.ClockFunc(time.Now)
	queue := webhook.NewMemoryQueue(1000)
	deadLetters := &webhook.MemoryDeadLetters{}

	logEvent := func(ctx context.Context, e webhook.Event) error {
		logger.InfoContext(ctx, "processing event", "event_id", e.ID, "type", e.Type, "data", json.RawMessage(e.Data))
		return nil
	}
	worker := &webhook.Worker{
		Queue: queue,
		Handlers: map[string]webhook.EventHandler{
			"payment.succeeded": logEvent,
			"payment.failed":    logEvent,
			"refund.created":    logEvent,
		},
		DeadLetters: deadLetters,
		Clock:       clock,
		Logger:      logger,
	}

	mux := http.NewServeMux()
	mux.Handle("/webhooks/pennypost", webhook.NewHandler(webhook.HandlerConfig{
		Secret: []byte(secret),
		Queue:  queue,
		Dedupe: webhook.NewMemoryDedupe(24*time.Hour, clock),
		Clock:  clock,
		Logger: logger,
	}))
	srv := &http.Server{Addr: addr, Handler: mux, ReadHeaderTimeout: 5 * time.Second}

	// The worker gets its own context: on shutdown we stop taking requests,
	// close the queue, and let it drain (up to a deadline).
	workerCtx, stopWorker := context.WithCancel(context.Background())
	workerDone := make(chan struct{})
	go func() {
		defer close(workerDone)
		if err := worker.Run(workerCtx); err != nil {
			logger.Error("worker stopped", "err", err)
		}
	}()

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
		logger.Error("http shutdown failed", "err", err)
	}
	queue.Close()
	select {
	case <-workerDone:
	case <-shutdownCtx.Done():
		stopWorker() // out of time: in-flight retries go to dead letters
		<-workerDone
	}
	stopWorker()
	logger.Info("stopped", "dead_letters", len(deadLetters.List()))
}
