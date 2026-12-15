package logs

import (
	"context"
	"errors"
	"fmt"
	"io"
	"strings"
	"sync"
	"time"
)

// Options control an analysis.
type Options struct {
	Workers int       // parser goroutines; default 1
	TopN    int       // busiest paths to report; <= 0 means all
	Since   time.Time // if set, skip entries before this time
}

// batchSize is how many lines travel together through the pipeline. Sending
// one line per channel operation spends more time on channel handoffs than
// on parsing; batches amortise that.
const batchSize = 512

type rawLine struct {
	no   int
	text string
}

type parsedLine struct {
	entry Entry
	err   *ParseError
	blank bool
}

// AnalyseSequential reads, parses and aggregates r in one goroutine. It is
// the reference that Analyse must agree with.
func AnalyseSequential(r io.Reader, opts Options) (Report, error) {
	agg := NewAggregator()
	sc := newScanner(r)
	no := 0
	for sc.Scan() {
		no++
		addParsed(agg, parse(rawLine{no, sc.Text()}), opts.Since)
	}
	if err := sc.Err(); err != nil {
		return Report{}, fmt.Errorf("reading line %d: %w", no+1, err)
	}
	return agg.Report(opts.TopN), nil
}

// Analyse does the same as AnalyseSequential as a concurrent pipeline:
//
//	reader goroutine -> lines -> N parser goroutines -> parsed -> aggregator (this goroutine)
//
// Only one goroutine touches the Aggregator, so it needs no lock. Memory
// stays bounded because the channels are small and lines are never all held
// at once. If ctx is cancelled, every goroutine stops and Analyse returns
// ctx.Err().
func Analyse(ctx context.Context, r io.Reader, opts Options) (Report, error) {
	workers := opts.Workers
	if workers < 1 {
		workers = 1
	}
	// Our own cancel lets us stop the other stages if we return early.
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()

	lines := make(chan []rawLine, workers)
	parsed := make(chan []parsedLine, workers)

	// Stage 1: read.
	var readErr error
	readDone := make(chan struct{})
	go func() {
		defer close(readDone)
		defer close(lines)
		readErr = readBatches(ctx, r, lines)
	}()

	// Stage 2: parse, N at a time.
	var wg sync.WaitGroup
	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for batch := range lines {
				out := make([]parsedLine, len(batch))
				for i, l := range batch {
					out[i] = parse(l)
				}
				select {
				case parsed <- out:
				case <-ctx.Done():
					return
				}
			}
		}()
	}
	go func() {
		wg.Wait()
		close(parsed) // only once every sender is done
	}()

	// Stage 3: aggregate. Ranging until parsed is closed means we don't
	// return while any goroutine is still running: no leaks.
	agg := NewAggregator()
	for batch := range parsed {
		for _, p := range batch {
			addParsed(agg, p, opts.Since)
		}
	}
	<-readDone // readErr is safe to read after this

	if err := ctx.Err(); err != nil {
		return Report{}, err
	}
	if readErr != nil {
		return Report{}, readErr
	}
	return agg.Report(opts.TopN), nil
}

// readBatches scans r and sends lines in batches, stopping early if ctx is
// cancelled.
func readBatches(ctx context.Context, r io.Reader, out chan<- []rawLine) error {
	sc := newScanner(r)
	batch := make([]rawLine, 0, batchSize)
	no := 0
	send := func() bool {
		select {
		case out <- batch:
			batch = make([]rawLine, 0, batchSize) // the receiver owns the old one now
			return true
		case <-ctx.Done():
			return false
		}
	}
	for sc.Scan() {
		no++
		batch = append(batch, rawLine{no, sc.Text()})
		if len(batch) == batchSize && !send() {
			return ctx.Err()
		}
	}
	if err := sc.Err(); err != nil {
		return fmt.Errorf("reading line %d: %w", no+1, err)
	}
	if len(batch) > 0 && !send() {
		return ctx.Err()
	}
	return nil
}

// parse turns one raw line into an entry or an error. Blank lines are
// marked so addParsed can ignore them.
func parse(l rawLine) parsedLine {
	if strings.TrimSpace(l.text) == "" {
		return parsedLine{blank: true}
	}
	e, err := ParseLine(l.text)
	if err != nil {
		var pe *ParseError
		if !errors.As(err, &pe) {
			pe = &ParseError{Field: "line", Value: l.text, Reason: err.Error()}
		}
		pe.Line = l.no
		return parsedLine{err: pe}
	}
	return parsedLine{entry: e}
}

func addParsed(agg *Aggregator, p parsedLine, since time.Time) {
	switch {
	case p.err != nil:
		agg.AddBad(p.err)
	case p.blank:
		// nothing to count
	case !since.IsZero() && p.entry.Time.Before(since):
		// too old
	default:
		agg.Add(p.entry)
	}
}
