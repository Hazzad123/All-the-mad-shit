package ctxfetch

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"
)

// newServer starts a test server that:
//
//	/ok/<name>      200 with body "hello <name>"
//	/missing        404 with body "not found"
//	/slow           waits until the test ends (or the client gives up)
//	/big            200 with a 2 MB body
func newServer(t *testing.T) *httptest.Server {
	t.Helper()
	release := make(chan struct{})

	mux := http.NewServeMux()
	mux.HandleFunc("/ok/", func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprintf(w, "hello %s", strings.TrimPrefix(r.URL.Path, "/ok/"))
	})
	mux.HandleFunc("/missing", func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "not found", http.StatusNotFound)
	})
	mux.HandleFunc("/slow", func(w http.ResponseWriter, r *http.Request) {
		select {
		case <-r.Context().Done(): // the client hung up
		case <-release: // the test is over
		}
	})
	mux.HandleFunc("/big", func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte(strings.Repeat("x", 2<<20)))
	})

	srv := httptest.NewServer(mux)
	// Cleanups run last-registered-first: release slow handlers, then close.
	t.Cleanup(srv.Close)
	t.Cleanup(func() { close(release) })
	return srv
}

func TestFetchAll_ResultsInOrder(t *testing.T) {
	srv := newServer(t)
	names := []string{"a", "b", "c", "d", "e", "f", "g", "h"}
	var urls []string
	for _, n := range names {
		urls = append(urls, srv.URL+"/ok/"+n)
	}

	results, err := FetchAll(context.Background(), srv.Client(), urls, time.Second)
	if err != nil {
		t.Fatalf("FetchAll returned %v, want nil", err)
	}
	if len(results) != len(urls) {
		t.Fatalf("got %d results, want %d (one per URL)", len(results), len(urls))
	}
	for i, r := range results {
		want := Result{URL: urls[i], Status: 200, Body: "hello " + names[i]}
		if r != want {
			t.Errorf("results[%d] = %+v\nwant %+v\n(results must be in the same order as urls)", i, r, want)
		}
	}
}

func TestFetchAll_HTTPErrorStatusIsNotAnErr(t *testing.T) {
	srv := newServer(t)
	results, err := FetchAll(context.Background(), srv.Client(), []string{srv.URL + "/missing"}, time.Second)
	requireLen(t, results, 1)
	if err != nil {
		t.Fatalf("FetchAll returned %v", err)
	}
	r := results[0]
	if r.Status != http.StatusNotFound {
		t.Errorf("Status = %d, want 404", r.Status)
	}
	if r.Err != nil {
		t.Errorf("Err = %v, want nil: a 404 is still a response; the caller decides what it means", r.Err)
	}
	if strings.TrimSpace(r.Body) != "not found" {
		t.Errorf("Body = %q, want %q", r.Body, "not found")
	}
}

func TestFetchAll_SlowURLTimesOut(t *testing.T) {
	srv := newServer(t)
	urls := []string{srv.URL + "/ok/fast", srv.URL + "/slow", srv.URL + "/ok/also-fast"}

	start := time.Now()
	results, err := FetchAll(context.Background(), srv.Client(), urls, 50*time.Millisecond)
	elapsed := time.Since(start)
	requireLen(t, results, len(urls))

	if err != nil {
		t.Errorf("FetchAll returned %v; one slow URL is a per-URL error, not a failure of the whole call", err)
	}
	if elapsed > time.Second {
		t.Errorf("FetchAll took %v with a 50ms per-request timeout; use context.WithTimeout for each request", elapsed)
	}
	if !errors.Is(results[1].Err, context.DeadlineExceeded) {
		t.Errorf("slow URL: Err = %v, want an error wrapping context.DeadlineExceeded", results[1].Err)
	}
	if results[1].Status != 0 {
		t.Errorf("slow URL: Status = %d, want 0 (no response)", results[1].Status)
	}
	for _, i := range []int{0, 2} {
		if results[i].Err != nil || results[i].Status != 200 {
			t.Errorf("results[%d] = %+v; fast URLs must succeed even though another URL timed out", i, results[i])
		}
	}
}

func TestFetchAll_BadURL(t *testing.T) {
	srv := newServer(t)
	urls := []string{"://not-a-url", srv.URL + "/ok/x"}

	results, err := FetchAll(context.Background(), srv.Client(), urls, time.Second)
	requireLen(t, results, len(urls))
	if err != nil {
		t.Errorf("FetchAll returned %v; a bad URL is a per-URL error", err)
	}
	if results[0].Err == nil {
		t.Errorf("results[0].Err = nil for an invalid URL")
	}
	if results[0].URL != urls[0] {
		t.Errorf("results[0].URL = %q, want %q (fill URL in even on error)", results[0].URL, urls[0])
	}
	if results[1].Err != nil || results[1].Body != "hello x" {
		t.Errorf("results[1] = %+v, want a successful fetch", results[1])
	}
}

func TestFetchAll_BodyIsLimited(t *testing.T) {
	srv := newServer(t)
	results, err := FetchAll(context.Background(), srv.Client(), []string{srv.URL + "/big"}, time.Second)
	requireLen(t, results, 1)
	if err != nil || results[0].Err != nil {
		t.Fatalf("FetchAll(/big) err = %v, result err = %v", err, results[0].Err)
	}
	if got := len(results[0].Body); got != MaxBodyBytes {
		t.Errorf("read %d bytes of a 2 MB body, want exactly MaxBodyBytes (%d); use io.LimitReader", got, MaxBodyBytes)
	}
}

func TestFetchAll_RunsConcurrently(t *testing.T) {
	// Each request waits (up to 1s) until all 4 have arrived. If FetchAll
	// fetches one at a time, the first request gives up and returns 503.
	const n = 4
	var (
		mu      sync.Mutex
		arrived int
		allIn   = make(chan struct{})
	)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		arrived++
		if arrived == n {
			close(allIn)
		}
		mu.Unlock()
		select {
		case <-allIn:
			fmt.Fprint(w, "together")
		case <-time.After(time.Second):
			http.Error(w, "requests arrived one at a time", http.StatusServiceUnavailable)
		}
	}))
	t.Cleanup(srv.Close)

	urls := make([]string, n)
	for i := range urls {
		urls[i] = fmt.Sprintf("%s/%d", srv.URL, i)
	}
	results, err := FetchAll(context.Background(), srv.Client(), urls, 5*time.Second)
	requireLen(t, results, n)
	if err != nil {
		t.Fatalf("FetchAll returned %v", err)
	}
	for i, r := range results {
		if r.Status != http.StatusOK {
			t.Errorf("results[%d]: status %d, body %q; start every request in its own goroutine", i, r.Status, r.Body)
		}
	}
}

func TestFetchAll_ParentContextCancelled(t *testing.T) {
	srv := newServer(t)
	ctx, cancel := context.WithCancel(context.Background())
	cancel()

	urls := []string{srv.URL + "/ok/a", srv.URL + "/ok/b"}
	results, err := FetchAll(ctx, srv.Client(), urls, time.Second)
	if !errors.Is(err, context.Canceled) {
		t.Errorf("FetchAll with a cancelled context returned %v, want context.Canceled", err)
	}
	if len(results) != len(urls) {
		t.Fatalf("got %d results, want %d: return a Result for every URL even when cancelled", len(results), len(urls))
	}
	for i, r := range results {
		if r.Err == nil {
			t.Errorf("results[%d].Err = nil; the request should fail because its context was cancelled", i)
		}
	}
}

func TestFetchAll_NoURLs(t *testing.T) {
	results, err := FetchAll(context.Background(), http.DefaultClient, nil, time.Second)
	if err != nil {
		t.Errorf("FetchAll(nil) returned %v, want nil", err)
	}
	if len(results) != 0 {
		t.Errorf("FetchAll(nil) = %v, want empty", results)
	}
}

// requireLen stops the test (rather than panicking on results[i]) if
// FetchAll didn't return one Result per URL.
func requireLen(t *testing.T, results []Result, n int) {
	t.Helper()
	if len(results) != n {
		t.Fatalf("FetchAll returned %d results, want %d (one per URL, in order)", len(results), n)
	}
}
