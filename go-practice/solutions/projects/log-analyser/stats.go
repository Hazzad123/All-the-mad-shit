package logs

import (
	"fmt"
	"sort"
	"time"
)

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
	Classes      map[string]int // requests per status class: "2xx" -> 120
	ErrorRate    float64        // share of requests with a 5xx status, 0..1
	P50          time.Duration  // latency percentiles (nearest rank)
	P95          time.Duration
	P99          time.Duration
	TopPaths     []PathCount // busiest paths, most requests first, ties by path
}

// Aggregator builds a Report one entry at a time.
//
// Memory depends only on how many *distinct* paths and durations it has
// seen, not on how many lines: latencies are kept as a histogram
// (duration -> count) instead of a slice of every value. Log durations are
// usually whole milliseconds, so the histogram stays small.
type Aggregator struct {
	total    int
	serverEr int
	classes  map[string]int
	paths    map[string]int
	latency  map[time.Duration]int
	bad      int
	firstBad *ParseError
}

// NewAggregator returns an empty Aggregator.
func NewAggregator() *Aggregator {
	return &Aggregator{
		classes: make(map[string]int),
		paths:   make(map[string]int),
		latency: make(map[time.Duration]int),
	}
}

// Add counts one entry.
func (a *Aggregator) Add(e Entry) {
	a.total++
	a.classes[fmt.Sprintf("%dxx", e.Status/100)]++
	if e.Status >= 500 {
		a.serverEr++
	}
	a.paths[e.Path]++
	a.latency[e.Duration]++
}

// AddBad counts one bad line, remembering the one with the lowest line
// number (so the result doesn't depend on the order bad lines arrive in).
func (a *Aggregator) AddBad(pe *ParseError) {
	a.bad++
	if a.firstBad == nil || pe.Line < a.firstBad.Line {
		a.firstBad = pe
	}
}

// Report returns the summary with the topN busiest paths (topN <= 0 means
// all of them).
func (a *Aggregator) Report(topN int) Report {
	r := Report{
		Total:    a.total,
		BadLines: a.bad,
		Classes:  make(map[string]int, len(a.classes)),
	}
	for k, v := range a.classes {
		r.Classes[k] = v
	}
	if a.firstBad != nil {
		r.FirstBadLine = a.firstBad.Error()
	}
	if a.total > 0 {
		r.ErrorRate = float64(a.serverEr) / float64(a.total)
	}
	r.P50, r.P95, r.P99 = a.percentiles()

	r.TopPaths = make([]PathCount, 0, len(a.paths))
	for p, c := range a.paths {
		r.TopPaths = append(r.TopPaths, PathCount{Path: p, Count: c})
	}
	sort.Slice(r.TopPaths, func(i, j int) bool {
		if r.TopPaths[i].Count != r.TopPaths[j].Count {
			return r.TopPaths[i].Count > r.TopPaths[j].Count
		}
		return r.TopPaths[i].Path < r.TopPaths[j].Path // ties: stable, predictable order
	})
	if topN > 0 && len(r.TopPaths) > topN {
		r.TopPaths = r.TopPaths[:topN]
	}
	return r
}

// percentiles walks the histogram in duration order once, picking out the
// nearest-rank p50, p95 and p99.
func (a *Aggregator) percentiles() (p50, p95, p99 time.Duration) {
	if a.total == 0 {
		return 0, 0, 0
	}
	keys := make([]time.Duration, 0, len(a.latency))
	for d := range a.latency {
		keys = append(keys, d)
	}
	sort.Slice(keys, func(i, j int) bool { return keys[i] < keys[j] })

	targets := []int{rank(50, a.total), rank(95, a.total), rank(99, a.total)}
	out := make([]time.Duration, len(targets))
	seen, t := 0, 0
	for _, d := range keys {
		seen += a.latency[d]
		for t < len(targets) && seen >= targets[t] {
			out[t] = d
			t++
		}
	}
	return out[0], out[1], out[2]
}

// rank is the nearest-rank position (1-based) of percentile p among n
// sorted values: ceil(p/100 * n), done in integers to avoid float rounding.
func rank(p, n int) int {
	r := (p*n + 99) / 100
	if r < 1 {
		r = 1
	}
	return r
}

// NearestRank returns the p-th percentile (1..100) of durations using the
// nearest-rank method: sort, then take the value at position ceil(p/100*n).
// It returns 0 for an empty slice and doesn't modify durations.
func NearestRank(durations []time.Duration, p int) time.Duration {
	if len(durations) == 0 {
		return 0
	}
	sorted := append([]time.Duration(nil), durations...)
	sort.Slice(sorted, func(i, j int) bool { return sorted[i] < sorted[j] })
	return sorted[rank(p, len(sorted))-1]
}

// Summarise builds a Report from already-parsed entries.
func Summarise(entries []Entry, topN int) Report {
	a := NewAggregator()
	for _, e := range entries {
		a.Add(e)
	}
	return a.Report(topN)
}
