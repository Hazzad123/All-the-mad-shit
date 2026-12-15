// Package ctxfetch fetches several URLs concurrently with timeouts.
package ctxfetch

import (
	"context"
	"errors"
	"net/http"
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
	// TODO: start one goroutine per URL that calls fetchOne and stores the
	// result at its index; wait for them all; return results and ctx.Err().
	return nil, errors.New("not implemented")
}

// fetchOne fetches a single URL. It never panics and always fills in URL.
func fetchOne(ctx context.Context, client *http.Client, url string, perRequest time.Duration) Result {
	// TODO: context.WithTimeout (and defer cancel), http.NewRequestWithContext,
	// client.Do, defer resp.Body.Close(), read at most MaxBodyBytes.
	return Result{URL: url, Err: errors.New("not implemented")}
}
