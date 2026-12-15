package jobs

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"
	"time"
)

// jobClock is a fake clock that jobs move forward while they "work".
type jobClock struct {
	mu sync.Mutex
	t  time.Time
}

func (c *jobClock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.t
}

func (c *jobClock) Advance(d time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.t = c.t.Add(d)
}

func TestM5_StatsAfterRun(t *testing.T) {
	q := New(Config{Workers: 2, MaxAttempts: 2, Sleep: noSleep})
	for i := 0; i < 3; i++ {
		q.Submit(Job{ID: fmt.Sprint("ok-", i), Run: ok})
	}
	for i := 0; i < 2; i++ {
		q.Submit(Job{ID: fmt.Sprint("bad-", i), Run: func(ctx context.Context) error { return errors.New("nope") }})
	}
	q.Start(context.Background())
	q.Close()
	collect(t, q)

	got := q.Stats()
	want := Stats{Queued: 0, Running: 0, Succeeded: 3, Failed: 2, Dead: 2}
	got.AvgDurationMs = 0 // real clock: checked separately
	if got != want {
		t.Errorf("Stats() = %+v, want %+v", got, want)
	}
}

func TestM5_StatsWhileRunning(t *testing.T) {
	q := New(Config{Workers: 2})
	release := make(chan struct{})
	for i := 0; i < 5; i++ {
		q.Submit(Job{ID: fmt.Sprint(i), Run: func(ctx context.Context) error { <-release; return nil }})
	}
	if s := q.Stats(); s.Queued != 5 {
		t.Errorf("before Start: Queued = %d, want 5", s.Queued)
	}
	q.Start(context.Background())
	waitFor(t, "Stats().Running to reach 2", func() bool { return q.Stats().Running == 2 })
	if s := q.Stats(); s.Queued != 3 {
		t.Errorf("with 2 running: Queued = %d, want 3", s.Queued)
	}
	close(release)
	q.Close()
	collect(t, q)
	if s := q.Stats(); s.Succeeded != 5 || s.Running != 0 || s.Queued != 0 {
		t.Errorf("after the run: %+v, want 5 succeeded and nothing queued or running", s)
	}
}

func TestM5_AverageDuration(t *testing.T) {
	clock := &jobClock{t: time.Date(2026, 1, 4, 10, 0, 0, 0, time.UTC)}
	q := New(Config{Workers: 1, Now: clock.Now})
	for _, d := range []time.Duration{10 * ms, 20 * ms, 60 * ms} {
		d := d
		q.Submit(Job{ID: d.String(), Run: func(ctx context.Context) error { clock.Advance(d); return nil }})
	}
	q.Start(context.Background())
	q.Close()
	results := collect(t, q)
	for _, r := range results {
		if r.Duration.String() != r.JobID {
			t.Errorf("job %s: Duration = %v; measure it with Config.Now before and after the job", r.JobID, r.Duration)
		}
	}
	if got := q.Stats().AvgDurationMs; got != 30 {
		t.Errorf("AvgDurationMs = %v, want 30 ((10+20+60)/3)", got)
	}
}

func TestM5_CountsAreConsistentUnderConcurrency(t *testing.T) {
	const n = 200
	q := New(Config{Workers: 8, QueueSize: n})
	for i := 0; i < n; i++ {
		i := i
		q.Submit(Job{ID: fmt.Sprint(i), Run: func(ctx context.Context) error {
			if i%4 == 0 {
				return Permanent(errors.New("bad"))
			}
			return nil
		}})
	}

	stop := make(chan struct{})
	pollerDone := make(chan string, 1)
	go func() {
		for {
			select {
			case <-stop:
				pollerDone <- ""
				return
			default:
			}
			s := q.Stats()
			if sum := s.Queued + s.Running + s.Succeeded + s.Failed; sum != n || s.Queued < 0 || s.Running < 0 {
				pollerDone <- fmt.Sprintf("Stats() = %+v: queued+running+succeeded+failed = %d, want %d at every moment "+
					"(update the counters together, under one lock)", s, sum, n)
				return
			}
		}
	}()

	q.Start(context.Background())
	q.Close()
	collect(t, q)
	close(stop)
	if msg := <-pollerDone; msg != "" {
		t.Fatal(msg)
	}
	if s := q.Stats(); s.Succeeded != 150 || s.Failed != 50 || s.Dead != 50 {
		t.Errorf("final Stats() = %+v, want 150 succeeded, 50 failed, 50 dead", s)
	}
}

func TestM5_StatsHandler(t *testing.T) {
	q := New(Config{})
	q.Submit(Job{ID: "a", Run: ok})
	q.Submit(Job{ID: "b", Run: ok})
	h := q.StatsHandler()

	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/stats", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("GET status = %d, want 200", rec.Code)
	}
	if ct := rec.Header().Get("Content-Type"); ct != "application/json" {
		t.Errorf("Content-Type = %q, want application/json", ct)
	}
	var body map[string]float64
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("body is not a JSON object of numbers: %v\n%s", err, rec.Body)
	}
	for _, key := range []string{"queued", "running", "succeeded", "failed", "dead", "avgDurationMs"} {
		if _, found := body[key]; !found {
			t.Errorf("JSON is missing %q: %s", key, rec.Body)
		}
	}
	if body["queued"] != 2 {
		t.Errorf("queued = %v, want 2", body["queued"])
	}

	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("POST", "/stats", nil))
	if rec.Code != http.StatusMethodNotAllowed {
		t.Errorf("POST status = %d, want 405", rec.Code)
	}
}
