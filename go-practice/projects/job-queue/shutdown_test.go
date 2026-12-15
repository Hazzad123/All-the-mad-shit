package jobs

import (
	"context"
	"errors"
	"fmt"
	"reflect"
	"runtime"
	"testing"
	"time"
)

type shutdownResult struct {
	report ShutdownReport
	err    error
}

func TestM4_CancelStopsNewJobs(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	q := New(Config{})
	q.Start(ctx)
	cancel()
	if err := q.Submit(Job{ID: "late", Run: ok}); !errors.Is(err, ErrClosed) {
		t.Errorf("Submit after the Start context was cancelled: err = %v, want ErrClosed", err)
	}
	sctx, scancel := context.WithTimeout(context.Background(), time.Second)
	defer scancel()
	if _, err := q.Shutdown(sctx); err != nil {
		t.Errorf("Shutdown with nothing running: %v, want nil", err)
	}
	collect(t, q)
}

func TestM4_InFlightJobsFinish(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	q := New(Config{Workers: 1})
	started := make(chan struct{})
	release := make(chan struct{})
	q.Submit(Job{ID: "A", Run: func(ctx context.Context) error {
		close(started)
		<-release // a slow job that doesn't watch ctx
		return nil
	}})
	q.Submit(Job{ID: "B", Run: ok})
	q.Submit(Job{ID: "C", Run: ok})
	q.Start(ctx)
	waitChan(t, started, "job A to start")

	cancel() // e.g. SIGTERM arrived
	resultsCh := collectAsync(t, q)
	shutdownCh := make(chan shutdownResult, 1)
	go func() {
		sctx, scancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer scancel()
		rep, err := q.Shutdown(sctx)
		shutdownCh <- shutdownResult{rep, err}
	}()

	select {
	case <-shutdownCh:
		t.Fatal("Shutdown returned while job A was still running; it must wait for in-flight jobs")
	case <-time.After(20 * time.Millisecond):
	}
	close(release)

	var sr shutdownResult
	select {
	case sr = <-shutdownCh:
	case <-time.After(2 * time.Second):
		t.Fatal("Shutdown did not return after the in-flight job finished")
	}
	if sr.err != nil {
		t.Errorf("Shutdown err = %v, want nil: A finished before the deadline", sr.err)
	}
	if got := sorted(sr.report.NotStarted); !reflect.DeepEqual(got, []string{"B", "C"}) {
		t.Errorf("NotStarted = %v, want [B C]: queued jobs must not start once the context is cancelled", got)
	}
	if len(sr.report.Interrupted) != 0 {
		t.Errorf("Interrupted = %v, want none", sr.report.Interrupted)
	}
	results := <-resultsCh
	if len(results) != 1 || results[0].JobID != "A" || results[0].Err != nil {
		t.Errorf("results = %+v, want only A, successful", results)
	}
}

func TestM4_DeadlineInterruptsJobs(t *testing.T) {
	q := New(Config{Workers: 2})
	started := make(chan struct{}, 2)
	stuck := func(ctx context.Context) error {
		started <- struct{}{}
		<-ctx.Done() // well-behaved: gives up when its context is cancelled
		return ctx.Err()
	}
	q.Submit(Job{ID: "A", Run: stuck})
	q.Submit(Job{ID: "B", Run: stuck})
	q.Start(context.Background())
	waitChan(t, started, "job A or B to start")
	waitChan(t, started, "the other job to start")

	resultsCh := collectAsync(t, q)
	sctx, scancel := context.WithTimeout(context.Background(), 20*time.Millisecond)
	defer scancel()
	rep, err := q.Shutdown(sctx)

	if !errors.Is(err, context.DeadlineExceeded) {
		t.Errorf("Shutdown err = %v, want context.DeadlineExceeded (the jobs outlived the deadline)", err)
	}
	if got := sorted(rep.Interrupted); !reflect.DeepEqual(got, []string{"A", "B"}) {
		t.Errorf("Interrupted = %v, want [A B]", got)
	}
	if res := <-resultsCh; len(res) != 0 {
		t.Errorf("got results %+v; interrupted jobs didn't finish, so they shouldn't report a result", res)
	}
	if dl := q.DeadLetters(); len(dl) != 0 {
		t.Errorf("got %d dead letters; an interrupted job didn't fail, so it must not be dead-lettered", len(dl))
	}
}

func TestM4_DeadlineInterruptsBackoff(t *testing.T) {
	// The default sleeper must wake up when the job context is cancelled,
	// otherwise a job waiting an hour to retry would block shutdown.
	q := New(Config{MaxAttempts: 10, BaseDelay: time.Hour, MaxDelay: time.Hour})
	tried := make(chan struct{}, 1)
	q.Submit(Job{ID: "retrying", Run: func(ctx context.Context) error {
		select {
		case tried <- struct{}{}:
		default:
		}
		return errors.New("still down")
	}})
	q.Start(context.Background())
	waitChan(t, tried, "the job's first attempt")
	collectAsync(t, q)

	sctx, scancel := context.WithTimeout(context.Background(), 20*time.Millisecond)
	defer scancel()
	done := make(chan shutdownResult, 1)
	go func() {
		rep, err := q.Shutdown(sctx)
		done <- shutdownResult{rep, err}
	}()
	select {
	case sr := <-done:
		if !errors.Is(sr.err, context.DeadlineExceeded) || !reflect.DeepEqual(sr.report.Interrupted, []string{"retrying"}) {
			t.Errorf("Shutdown = (%+v, %v), want Interrupted [retrying] and DeadlineExceeded", sr.report, sr.err)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("Shutdown hung: the backoff sleep must stop when the job's context is cancelled")
	}
}

func TestM4_ShutdownWithoutCancel(t *testing.T) {
	q := New(Config{Workers: 2})
	q.Start(context.Background())
	q.Submit(Job{ID: "x", Run: ok})
	if r := next(t, q); r.JobID != "x" {
		t.Fatalf("got result for %q, want x", r.JobID)
	}
	sctx, scancel := context.WithTimeout(context.Background(), time.Second)
	defer scancel()
	if _, err := q.Shutdown(sctx); err != nil {
		t.Errorf("Shutdown: %v", err)
	}
	if err := q.Submit(Job{ID: "y", Run: ok}); !errors.Is(err, ErrClosed) {
		t.Errorf("Submit after Shutdown: err = %v, want ErrClosed", err)
	}
	if rest := collect(t, q); len(rest) != 0 {
		t.Errorf("unexpected results after shutdown: %+v", rest)
	}
}

func TestM4_NoGoroutineLeaks(t *testing.T) {
	before := runtime.NumGoroutine()

	ctx, cancel := context.WithCancel(context.Background())
	q := New(Config{Workers: 4, MaxAttempts: 3, BaseDelay: time.Millisecond, MaxDelay: 2 * time.Millisecond})
	q.Start(ctx)
	for i := 0; i < 20; i++ {
		i := i
		q.Submit(Job{ID: fmt.Sprint(i), Run: func(ctx context.Context) error {
			if i%3 == 0 {
				return errors.New("flaky")
			}
			return nil
		}})
	}
	collectAsync(t, q)
	time.Sleep(5 * time.Millisecond)
	cancel()
	sctx, scancel := context.WithTimeout(context.Background(), time.Second)
	q.Shutdown(sctx)
	scancel()

	waitFor(t, fmt.Sprintf("goroutines to drop back to %d (now %d): every worker and helper must exit after Shutdown", before, runtime.NumGoroutine()),
		func() bool { return runtime.NumGoroutine() <= before })
}
