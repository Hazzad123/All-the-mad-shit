package logs

import (
	"math"
	"reflect"
	"strings"
	"testing"
	"time"
)

func mustParseAll(t *testing.T, s string) []Entry {
	t.Helper()
	entries, bad, err := ParseAll(strings.NewReader(s))
	if err != nil || len(bad) != 0 {
		t.Fatalf("ParseAll: %d bad lines, err %v", len(bad), err)
	}
	return entries
}

func TestM2_NearestRank(t *testing.T) {
	d := func(ms ...int) []time.Duration {
		out := make([]time.Duration, len(ms))
		for i, m := range ms {
			out[i] = time.Duration(m) * time.Millisecond
		}
		return out
	}
	tests := []struct {
		name   string
		values []time.Duration
		p      int
		want   time.Duration
		why    string
	}{
		{"empty", nil, 50, 0, "no data gives 0"},
		{"single", d(7), 99, 7 * time.Millisecond, "one value is every percentile"},
		{"p50 of 4", d(40, 10, 30, 20), 50, 20 * time.Millisecond, "rank ceil(0.5*4)=2 -> 2nd smallest"},
		{"p50 of 5", d(5, 1, 4, 2, 3), 50, 3 * time.Millisecond, "rank ceil(2.5)=3"},
		{"p95 of 10", d(1, 2, 3, 4, 5, 6, 7, 8, 9, 10), 95, 10 * time.Millisecond, "rank ceil(9.5)=10"},
		{"p90 of 10", d(1, 2, 3, 4, 5, 6, 7, 8, 9, 10), 90, 9 * time.Millisecond, "rank exactly 9: no rounding up"},
		{"p100", d(3, 1, 2), 100, 3 * time.Millisecond, "p100 is the max"},
		{"p1", d(3, 1, 2), 1, 1 * time.Millisecond, "rank ceil(0.03)=1 is the min"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			before := append([]time.Duration(nil), tt.values...)
			if got := NearestRank(tt.values, tt.p); got != tt.want {
				t.Errorf("NearestRank(%v, %d) = %v, want %v (%s)", tt.values, tt.p, got, tt.want, tt.why)
			}
			if !reflect.DeepEqual(before, tt.values) {
				t.Error("NearestRank changed the caller's slice; sort a copy")
			}
		})
	}
}

func TestM2_Summarise(t *testing.T) {
	r := Summarise(mustParseAll(t, sampleLog), 5)
	if r.Total != 6 {
		t.Errorf("Total = %d, want 6", r.Total)
	}
	if want := map[string]int{"2xx": 4, "4xx": 1, "5xx": 1}; !reflect.DeepEqual(r.Classes, want) {
		t.Errorf("Classes = %v, want %v", r.Classes, want)
	}
	if math.Abs(r.ErrorRate-1.0/6) > 1e-9 {
		t.Errorf("ErrorRate = %v, want 1/6 (only 5xx counts as an error; 404 is the client's problem)", r.ErrorRate)
	}
	if r.P50 != 35*time.Millisecond || r.P95 != 120*time.Millisecond || r.P99 != 120*time.Millisecond {
		t.Errorf("P50/P95/P99 = %v/%v/%v, want 35ms/120ms/120ms (nearest rank over 8,12,35,40,95,120)", r.P50, r.P95, r.P99)
	}
	want := []PathCount{{"/v1/orders", 4}, {"/v1/users/7", 2}}
	if !reflect.DeepEqual(r.TopPaths, want) {
		t.Errorf("TopPaths = %v, want %v (GET and POST to the same path count together)", r.TopPaths, want)
	}
	if r.BadLines != 0 || r.FirstBadLine != "" {
		t.Errorf("BadLines = %d, FirstBadLine = %q; want 0 and \"\"", r.BadLines, r.FirstBadLine)
	}
}

func TestM2_TopPathsOrderAndLimit(t *testing.T) {
	var b strings.Builder
	add := func(path string, n int) {
		for i := 0; i < n; i++ {
			b.WriteString("2026-01-04T10:00:00Z GET " + path + " 200 1ms req=x\n")
		}
	}
	add("/c", 2)
	add("/a", 3)
	add("/b", 2)
	add("/d", 1)
	entries := mustParseAll(t, b.String())

	got := Summarise(entries, 3).TopPaths
	want := []PathCount{{"/a", 3}, {"/b", 2}, {"/c", 2}}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("top 3 = %v, want %v (most requests first; ties sorted by path so output is stable)", got, want)
	}
	if got := Summarise(entries, 0).TopPaths; len(got) != 4 {
		t.Errorf("topN 0 returned %d paths, want all 4", len(got))
	}
}

func TestM2_Empty(t *testing.T) {
	r := Summarise(nil, 5)
	if r.Total != 0 || r.ErrorRate != 0 || r.P99 != 0 || len(r.TopPaths) != 0 {
		t.Errorf("Summarise(nil) = %+v; want zeros (and no division by zero)", r)
	}
	if r.Classes == nil {
		t.Error("Classes is nil; return an empty map so callers can range/index it safely")
	}
}

func TestM2_AggregatorMatchesNearestRank(t *testing.T) {
	// The aggregator may store latencies however it likes (a histogram is
	// smart), but it must give the same answer as the simple method.
	a := NewAggregator()
	var all []time.Duration
	for i := 0; i < 997; i++ {
		d := time.Duration((i*7919)%250) * time.Millisecond
		all = append(all, d)
		a.Add(Entry{Path: "/x", Status: 200, Duration: d})
	}
	r := a.Report(1)
	for _, c := range []struct {
		p   int
		got time.Duration
	}{{50, r.P50}, {95, r.P95}, {99, r.P99}} {
		if want := NearestRank(all, c.p); c.got != want {
			t.Errorf("p%d = %v, want %v", c.p, c.got, want)
		}
	}
}

func TestM2_AddBadKeepsEarliestLine(t *testing.T) {
	a := NewAggregator()
	a.AddBad(&ParseError{Line: 9, Field: "status", Value: "x", Reason: "r"})
	a.AddBad(&ParseError{Line: 4, Field: "time", Value: "y", Reason: "r"})
	a.AddBad(&ParseError{Line: 7, Field: "path", Value: "z", Reason: "r"})
	r := a.Report(5)
	if r.BadLines != 3 {
		t.Errorf("BadLines = %d, want 3", r.BadLines)
	}
	if !strings.HasPrefix(r.FirstBadLine, "line 4:") {
		t.Errorf("FirstBadLine = %q, want the error for line 4 (the earliest), whatever order they arrived in", r.FirstBadLine)
	}
}
