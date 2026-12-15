// Package ctxfetch fetches several URLs concurrently with timeouts.
package ctxfetch

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"sync"
	"time"
)

// MaxBodyBytes is the most of each response body that FetchAll reads.
const MaxBodyBytes = 1 << 20 // 1 MB

// Result is the outcome of fetching one URL. Err is set for anything that
// stopped us getting a response (bad URL, connection refused, timeout). An
// HTTP error status such as 404 is not an Err: it's a response, and Status
// tells you what it was.
type Result struct {
	URL    string
	Status int    // HTTP status code; 0 if there was no response
	Body   string // up to MaxBodyBytes of the body
	Err    error
}

// FetchAll GETs every URL concurrently and returns one Result per URL, in
// the same order as urls.
//
// Each request gets its own timeout of perRequest (no per-request timeout if
// perRequest <= 0), on top of ctx. A slow or failing URL only affects its own
// Result. If ctx itself is cancelled or times out, FetchAll still returns a
// Result for every URL, and also returns ctx.Err(). A nil client means
// http.DefaultClient.
func FetchAll(ctx context.Context, client *http.Client, urls []string, perRequest time.Duration) ([]Result, error) {
	if client == nil {
		client = http.DefaultClient
	}

	results := make([]Result, len(urls))
	var wg sync.WaitGroup
	for i, u := range urls {
		wg.Add(1)
		go func() {
			defer wg.Done()
			results[i] = fetchOne(ctx, client, u, perRequest)
		}()
	}
	wg.Wait()

	return results, ctx.Err()
}

func fetchOne(ctx context.Context, client *http.Client, url string, perRequest time.Duration) Result {
	res := Result{URL: url}

	if perRequest > 0 {
		// The child context ends at whichever comes first: our timeout or
		// the parent's cancellation.
		var cancel context.CancelFunc
		ctx, cancel = context.WithTimeout(ctx, perRequest)
		defer cancel() // always release the timer
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		res.Err = fmt.Errorf("build request for %s: %w", url, err)
		return res
	}

	resp, err := client.Do(req)
	if err != nil {
		// client.Do returns a *url.Error that wraps the cause, so
		// errors.Is(err, context.DeadlineExceeded) works for timeouts.
		res.Err = fmt.Errorf("get %s: %w", url, err)
		return res
	}
	// Always close the body, or the connection can't be reused and leaks.
	defer resp.Body.Close()

	res.Status = resp.StatusCode
	// The timeout covers reading the body too, because the body is read
	// through the same request context.
	body, err := io.ReadAll(io.LimitReader(resp.Body, MaxBodyBytes))
	if err != nil {
		res.Err = fmt.Errorf("read body of %s: %w", url, err)
		return res
	}
	res.Body = string(body)
	return res
}
