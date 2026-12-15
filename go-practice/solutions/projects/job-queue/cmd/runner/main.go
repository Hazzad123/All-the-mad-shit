// Command runner is a demo of the job queue: it submits fake jobs (some of
// which fail), serves stats over HTTP and shuts down gracefully on Ctrl+C.
//
//	go run ./projects/job-queue/cmd/runner -jobs 50 -workers 4
//	curl localhost:8081/stats
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log"
	"math/rand/v2"
	"net/http"
	"os"
	"os/signal"
	"time"

	jobs "github.com/Hazzad123/All-the-mad-shit/go-practice/solutions/projects/job-queue"
)

func main() {
	addr := flag.String("addr", ":8081", "address for the stats endpoint")
	n := flag.Int("jobs", 50, "number of demo jobs to submit")
	workers := flag.Int("workers", 4, "worker goroutines")
	grace := flag.Duration("grace", 5*time.Second, "how long in-flight jobs get to finish on shutdown")
	flag.Parse()

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt)
	defer stop()

	q := jobs.New(jobs.Config{Workers: *workers, QueueSize: *n, MaxAttempts: 3, BaseDelay: 200 * time.Millisecond})
	q.Start(ctx)

	mux := http.NewServeMux()
	mux.Handle("GET /stats", q.StatsHandler())
	srv := &http.Server{Addr: *addr, Handler: mux, ReadHeaderTimeout: 5 * time.Second}
	go func() {
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Printf("stats server: %v", err)
		}
	}()
	log.Printf("stats on http://localhost%s/stats; Ctrl+C to stop", *addr)

	for i := 1; i <= *n; i++ {
		id := fmt.Sprintf("send-email-%03d", i)
		if err := q.Submit(jobs.Job{ID: id, Run: fakeWork}); err != nil {
			log.Printf("submit %s: %v", id, err)
		}
	}

	go func() {
		for r := range q.Results() {
			if r.Err != nil {
				log.Printf("%s failed after %d attempt(s): %v", r.JobID, r.Attempts, r.Err)
			} else {
				log.Printf("%s ok in %v (%d attempt(s))", r.JobID, r.Duration.Round(time.Millisecond), r.Attempts)
			}
		}
	}()

	<-ctx.Done()
	log.Printf("shutting down, giving in-flight jobs %v", *grace)
	shutdownCtx, cancel := context.WithTimeout(context.Background(), *grace)
	defer cancel()
	report, err := q.Shutdown(shutdownCtx)
	if err != nil {
		log.Printf("shutdown: %v", err)
	}
	log.Printf("not started: %v", report.NotStarted)
	log.Printf("interrupted: %v", report.Interrupted)
	log.Printf("final stats: %+v", q.Stats())
	srv.Shutdown(shutdownCtx)
}

// fakeWork pretends to send an email: it takes a while and sometimes fails.
func fakeWork(ctx context.Context) error {
	select {
	case <-time.After(time.Duration(200+rand.IntN(800)) * time.Millisecond):
	case <-ctx.Done():
		return ctx.Err()
	}
	switch rand.IntN(10) {
	case 0:
		return jobs.Permanent(errors.New("recipient address rejected"))
	case 1, 2:
		return errors.New("mail server timeout")
	}
	return nil
}
