package logs

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"runtime"
	"sort"
	"text/tabwriter"
	"time"
)

// Exit codes returned by Run.
const (
	ExitOK    = 0 // success (bad lines are warnings, not failures)
	ExitError = 1 // couldn't read the input
	ExitUsage = 2 // bad flags or arguments
)

// jsonReport is the -format json output. Durations are in milliseconds so
// other tools don't have to know Go's nanosecond time.Duration.
type jsonReport struct {
	Requests  int            `json:"requests"`
	BadLines  int            `json:"badLines"`
	ErrorRate float64        `json:"errorRate"`
	P50Ms     float64        `json:"p50Ms"`
	P95Ms     float64        `json:"p95Ms"`
	P99Ms     float64        `json:"p99Ms"`
	Classes   map[string]int `json:"classes"`
	TopPaths  []PathCount    `json:"topPaths"`
}

// Run is the whole command-line tool, written as a function so tests can
// call it with fake stdin/stdout/stderr and check the exit code.
//
//	loganalyser [-top N] [-format table|json] [-since RFC3339] [-workers N] [file]
//
// With no file (or "-") it reads stdin.
func Run(args []string, stdin io.Reader, stdout, stderr io.Writer) int {
	fs := flag.NewFlagSet("loganalyser", flag.ContinueOnError)
	fs.SetOutput(stderr)
	top := fs.Int("top", 5, "number of busiest paths to show")
	format := fs.String("format", "table", "output format: table or json")
	sinceStr := fs.String("since", "", "only count requests at or after this RFC 3339 time, e.g. 2026-01-04T10:00:00Z")
	workers := fs.Int("workers", runtime.NumCPU(), "parser goroutines")
	fs.Usage = func() {
		fmt.Fprintln(stderr, "usage: loganalyser [flags] [file]")
		fs.PrintDefaults()
	}

	if err := fs.Parse(args); err != nil {
		if errors.Is(err, flag.ErrHelp) {
			return ExitOK // -h asked for help; that's not a failure
		}
		return ExitUsage // the flag package has already printed the problem
	}

	usageErr := func(format string, a ...any) int {
		fmt.Fprintf(stderr, "error: "+format+"\n", a...)
		fs.Usage()
		return ExitUsage
	}
	if *top < 1 {
		return usageErr("-top must be at least 1, got %d", *top)
	}
	if *format != "table" && *format != "json" {
		return usageErr("-format must be table or json, got %q", *format)
	}
	if *workers < 1 {
		return usageErr("-workers must be at least 1, got %d", *workers)
	}
	var since time.Time
	if *sinceStr != "" {
		var err error
		if since, err = time.Parse(time.RFC3339, *sinceStr); err != nil {
			return usageErr("-since must be an RFC 3339 time like 2026-01-04T10:00:00Z, got %q", *sinceStr)
		}
	}
	if fs.NArg() > 1 {
		return usageErr("expected at most one file, got %d", fs.NArg())
	}

	in := stdin
	if name := fs.Arg(0); name != "" && name != "-" {
		f, err := os.Open(name)
		if err != nil {
			fmt.Fprintf(stderr, "error: %v\n", err)
			return ExitError
		}
		defer f.Close()
		in = f
	}

	rep, err := Analyse(context.Background(), in, Options{Workers: *workers, TopN: *top, Since: since})
	if err != nil {
		fmt.Fprintf(stderr, "error: %v\n", err)
		return ExitError
	}
	if rep.BadLines > 0 {
		fmt.Fprintf(stderr, "warning: skipped %d malformed line(s); first: %s\n", rep.BadLines, rep.FirstBadLine)
	}

	if *format == "json" {
		enc := json.NewEncoder(stdout)
		enc.SetIndent("", "  ")
		if err := enc.Encode(toJSON(rep)); err != nil {
			fmt.Fprintf(stderr, "error: %v\n", err)
			return ExitError
		}
		return ExitOK
	}
	writeTable(stdout, rep)
	return ExitOK
}

func toJSON(r Report) jsonReport {
	ms := func(d time.Duration) float64 { return float64(d) / float64(time.Millisecond) }
	paths := r.TopPaths
	if paths == nil {
		paths = []PathCount{} // "[]" reads better than "null"
	}
	return jsonReport{
		Requests: r.Total, BadLines: r.BadLines, ErrorRate: r.ErrorRate,
		P50Ms: ms(r.P50), P95Ms: ms(r.P95), P99Ms: ms(r.P99),
		Classes: r.Classes, TopPaths: paths,
	}
}

func writeTable(w io.Writer, r Report) {
	tw := tabwriter.NewWriter(w, 0, 0, 2, ' ', 0)
	fmt.Fprintf(tw, "requests:\t%d\n", r.Total)
	fmt.Fprintf(tw, "bad lines:\t%d\n", r.BadLines)
	fmt.Fprintf(tw, "error rate:\t%.1f%%\n", r.ErrorRate*100)
	fmt.Fprintf(tw, "p50:\t%v\n", r.P50)
	fmt.Fprintf(tw, "p95:\t%v\n", r.P95)
	fmt.Fprintf(tw, "p99:\t%v\n", r.P99)
	tw.Flush()

	fmt.Fprintln(w, "\nstatus classes:")
	classes := make([]string, 0, len(r.Classes))
	for c := range r.Classes {
		classes = append(classes, c)
	}
	sort.Strings(classes)
	for _, c := range classes {
		fmt.Fprintf(tw, "  %s\t%d\n", c, r.Classes[c])
	}
	tw.Flush()

	fmt.Fprintln(w, "\ntop paths:")
	for _, p := range r.TopPaths {
		fmt.Fprintf(tw, "  %s\t%d\n", p.Path, p.Count)
	}
	tw.Flush()
}
