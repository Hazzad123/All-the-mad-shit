package logs

import (
	"context"
	"errors"
	"io"
	"time"
)

// Options control an analysis.
type Options struct {
	Workers int       // parser goroutines; default 1
	TopN    int       // busiest paths to report; <= 0 means all
	Since   time.Time // if set, skip entries before this time
}

// AnalyseSequential reads, parses and aggregates r in one goroutine: blank
// lines are ignored, bad lines are counted with AddBad (with their line
// number), and entries before opts.Since are skipped. It is the reference
// that Analyse must agree with.
func AnalyseSequential(r io.Reader, opts Options) (Report, error) {
	// TODO
	return Report{}, errors.New("not implemented")
}

// Analyse does the same as AnalyseSequential as a concurrent pipeline:
//
//	reader goroutine -> lines -> N parser goroutines -> parsed -> aggregator
//
// It must give exactly the same Report as AnalyseSequential, never hold the
// whole input in memory, and stop (returning ctx.Err()) if ctx is
// cancelled, leaving no goroutines running.
func Analyse(ctx context.Context, r io.Reader, opts Options) (Report, error) {
	// TODO
	return Report{}, errors.New("not implemented")
}
