package jobs

import (
	"context"
	"errors"
	"fmt"
	"sort"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

// --- helpers shared by every milestone's tests ---

// collect reads Results until the channel is closed. It fails the test
// instead of hanging forever if that doesn't happen within 2 seconds.
func collect(t *testing.T, q *Queue) []Result {
	t.Helper()
	var out []Result
	timeout := time.After(2 * time.Second)
	for {
		select {
		case r, ok := <-q.Results():
			if !ok {
				return out
			}
			out = append(out, r)
		case <-timeout:
			t.Fatalf("timed out waiting for Results() to be closed (got %d results so far); "+
				"the results channel must be closed once every worker has exited", len(out))
			return nil
		}
	}
}

// collectAsync is collect for use in a background goroutine: it reports a
// timeout with t.Errorf (t.Fatal may only be called from the test's own
// goroutine) and delivers the results on the returned channel.
func collectAsync(t *testing.T, q *Queue) <-chan []Result {
	out := make(chan []Result, 1)
	go func() {
		var got []Result
		timeout := time.After(2 * time.Second)
		for {
			select {
			case r, ok := <-q.Results():
				if !ok {
					out <- got
					return
				}
				got = append(got, r)
			case <-timeout:
				t.Errorf("timed out waiting for Results() to be closed (got %d results so far)", len(got))
				out <- got
				return
			}
		}
	}()
	return out
}

// next reads a single Result, failing the test after 2 seconds.
func next(t *testing.T, q *Queue) Result {
	t.Helper()
	select {
	case r, ok := <-q.Results():
		if !ok {
			t.Fatal("Results() was closed while a result was still expected")
		}
		return r
	case <-time.After(2 * time.Second):
		t.Fatal("timed out waiting for a Result")
	}
	return Result{}
}

// waitFor polls cond every millisecond for up to 2 seconds.
func waitFor(t *testing.T, what string, cond func() bool) {
	t.Helper()
	deadline := time.Now().Add(2 * time.Second)
	for !cond() {
		if time.Now().After(deadline) {
			t.Fatalf("timed out waiting for %s", what)
		}
		time.Sleep(time.Millisecond)
	}
}

// waitChan waits for one value from ch, failing the test after 2 seconds
// rather than hanging.
func waitChan[T any](t *testing.T, ch <-chan T, what string) {
	t.Helper()
	select {
	case <-ch:
	case <-time.After(2 * time.Second):
		t.Fatalf("timed out waiting for %s", what)
	}
}

func byID(results []Result) map[string]Result {
	m := make(map[string]Result, len(results))
	for _, r := range results {
		m[r.JobID] = r
	}
	return m
}

func sorted(ids []string) []string {
	out := append([]string(nil), ids...)
	sort.Strings(out)
	return out
}

func ok(ctx context.Context) error { return nil }

// --- milestone 1 ---

func TestM1_ProcessesEveryJob(t *testing.T) {
	q := New(Config{Workers: 3})
	var mu sync.Mutex
	ran := map[string]int{}
	for i := 0; i < 10; i++ {
		id := fmt.Sprintf("job-%d", i)
		err := q.Submit(Job{ID: id, Run: func(ctx context.Context) error {
			mu.Lock()
			ran[id]++
			mu.Unlock()
			return nil
		}})
		if err != nil {
			t.Fatalf("Submit(%s): %v", id, err)
		}
	}
	q.Start(context.Background())
	q.Close()
	results := collect(t, q)

	if len(results) != 10 {
		t.Fatalf("got %d results, want 10 (one per job)", len(results))
	}
	got := byID(results)
	for i := 0; i < 10; i++ {
		id := fmt.Sprintf("job-%d", i)
		r, found := got[id]
		if !found {
			t.Errorf("no result for %s", id)
			continue
		}
		if r.Err != nil || r.Attempts != 1 {
			t.Errorf("result for %s = %+v, want Err nil and Attempts 1", id, r)
		}
		if ran[id] != 1 {
			t.Errorf("%s ran %d times, want exactly once", id, ran[id])
		}
	}
}

func TestM1_ReportsErrors(t *testing.T) {
	boom := errors.New("payment provider said no")
	q := New(Config{Workers: 2})
	q.Submit(Job{ID: "good", Run: ok})
	q.Submit(Job{ID: "bad", Run: func(ctx context.Context) error { return boom }})
	q.Start(context.Background())
	q.Close()
	got := byID(collect(t, q))

	if r := got["good"]; r.Err != nil {
		t.Errorf("good job: Err = %v, want nil", r.Err)
	}
	r, found := got["bad"]
	if !found {
		t.Fatal("no result for the failing job; failures must be reported too")
	}
	if !errors.Is(r.Err, boom) {
		t.Errorf("bad job: Err = %v, want the job's own error", r.Err)
	}
	if r.Attempts != 1 {
		t.Errorf("bad job: Attempts = %d, want 1 (MaxAttempts defaults to 1: no retries)", r.Attempts)
	}
}

func TestM1_BoundedWorkers(t *testing.T) {
	tests := []struct {
		workers, want int
	}{
		{3, 3},
		{0, 1}, // zero means the default: one worker
	}
	for _, tt := range tests {
		t.Run(fmt.Sprintf("workers=%d", tt.workers), func(t *testing.T) {
			q := New(Config{Workers: tt.workers})
			var active, maxActive atomic.Int32
			release := make(chan struct{})
			for i := 0; i < 8; i++ {
				q.Submit(Job{ID: fmt.Sprint(i), Run: func(ctx context.Context) error {
					n := active.Add(1)
					for {
						m := maxActive.Load()
						if n <= m || maxActive.CompareAndSwap(m, n) {
							break
						}
					}
					<-release
					active.Add(-1)
					return nil
				}})
			}
			q.Start(context.Background())
			waitFor(t, fmt.Sprintf("%d jobs to be running at once", tt.want), func() bool { return active.Load() == int32(tt.want) })
			time.Sleep(10 * time.Millisecond) // give any extra workers a chance to (wrongly) start
			close(release)
			q.Close()
			collect(t, q)
			if got := maxActive.Load(); got != int32(tt.want) {
				t.Errorf("at most %d jobs ran at once, want %d: the pool must use exactly Workers goroutines", got, tt.want)
			}
		})
	}
}

func TestM1_SubmitErrors(t *testing.T) {
	t.Run("invalid job", func(t *testing.T) {
		q := New(Config{})
		if err := q.Submit(Job{ID: "", Run: ok}); err == nil {
			t.Error("Submit with an empty ID returned no error")
		}
		if err := q.Submit(Job{ID: "x"}); err == nil {
			t.Error("Submit with a nil Run returned no error")
		}
	})
	t.Run("queue full", func(t *testing.T) {
		q := New(Config{QueueSize: 2})
		q.Submit(Job{ID: "1", Run: ok})
		q.Submit(Job{ID: "2", Run: ok})
		if err := q.Submit(Job{ID: "3", Run: ok}); !errors.Is(err, ErrQueueFull) {
			t.Errorf("third Submit into a queue of size 2 (not started): err = %v, want ErrQueueFull rather than blocking", err)
		}
	})
	t.Run("after close", func(t *testing.T) {
		q := New(Config{})
		q.Start(context.Background())
		q.Close()
		if err := q.Submit(Job{ID: "late", Run: ok}); !errors.Is(err, ErrClosed) {
			t.Errorf("Submit after Close: err = %v, want ErrClosed (and no panic from sending on a closed channel)", err)
		}
		collect(t, q)
	})
}
