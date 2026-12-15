package logs

import "time"

// PathCount is a path and how many requests it had.
type PathCount struct {
	Path  string `json:"path"`
	Count int    `json:"count"`
}

// Report summarises a set of log entries.
type Report struct {
	Total        int            // entries counted
	BadLines     int            // lines that failed to parse
	FirstBadLine string         // the error for the earliest bad line, "" if none
	Classes      map[string]int // requests per status class: "2xx" -> 120 (never nil)
	ErrorRate    float64        // share of requests with a 5xx status, 0..1
	P50          time.Duration  // latency percentiles (nearest rank)
	P95          time.Duration
	P99          time.Duration
	TopPaths     []PathCount // busiest paths, most requests first, ties by path
}

// Aggregator builds a Report one entry at a time. Its memory should depend
// on the number of distinct paths and durations, not the number of lines
// (that matters in milestone 5).
type Aggregator struct {
	// TODO: counters and maps.
}

// NewAggregator returns an empty Aggregator.
func NewAggregator() *Aggregator {
	// TODO
	return &Aggregator{}
}

// Add counts one entry.
func (a *Aggregator) Add(e Entry) {
	// TODO
}

// AddBad counts one bad line, remembering the one with the lowest line
// number (so the result doesn't depend on the order bad lines arrive in).
func (a *Aggregator) AddBad(pe *ParseError) {
	// TODO
}

// Report returns the summary with the topN busiest paths (topN <= 0 means
// all of them).
func (a *Aggregator) Report(topN int) Report {
	// TODO
	return Report{}
}

// NearestRank returns the p-th percentile (1..100) of durations using the
// nearest-rank method: sort, then take the value at position ceil(p/100*n)
// (1-based). It returns 0 for an empty slice and doesn't modify durations.
func NearestRank(durations []time.Duration, p int) time.Duration {
	// TODO
	return 0
}

// Summarise builds a Report from already-parsed entries.
func Summarise(entries []Entry, topN int) Report {
	// TODO: use an Aggregator.
	return Report{}
}
