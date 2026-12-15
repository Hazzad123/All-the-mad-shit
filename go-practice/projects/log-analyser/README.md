# Project: Access log analyser

**Ticket JH-2405 · Juniper Health · Reliability squad**
**Estimate:** 5–7 hours, in five milestones

## Context

After last month's outage at Juniper Health, the post-incident review asked
a simple question nobody could answer quickly: *which endpoints were slow and
how many requests failed?* The answer was sitting in our gateway's access
logs, but they're a few million lines a day and grepping them by hand took an
afternoon.

Build `loganalyser`: a CLI that reads an access log (from a file or stdin)
and prints request counts per status class, the error rate, latency
percentiles and the busiest paths, as a table for humans or JSON for
scripts. It has to be quick on big files without needing a big machine.

## The log format

One request per line, six fields separated by spaces:

```
2026-01-04T10:15:02Z GET /v1/orders 200 35ms req=ab12
```

| # | Field | Rule |
|---|---|---|
| 1 | time | RFC 3339 (`time.RFC3339`), any offset, optional fractional seconds |
| 2 | method | upper-case letters only (`GET`, `POST`, …) |
| 3 | path | starts with `/` (a query string is part of the path) |
| 4 | status | integer 100–599 |
| 5 | duration | a Go duration (`35ms`, `1.5s`, `250us`), not negative |
| 6 | request id | `req=` followed by at least one character |

Extra spaces between fields are fine. Blank lines are ignored. Any other
line that breaks a rule is a *bad line*: it's counted and reported, never
fatal.

## What to build

Package `logs` in this folder, plus `cmd/loganalyser/main.go` (already
written: it just calls `Run`).

| Milestone | File | What |
|---|---|---|
| M1 | `parse.go` | `ParseLine(line) (Entry, error)`, `(*ParseError).Error()`, `ParseAll(r) (entries, bad, err)` |
| M2 | `stats.go` | `Aggregator` (`NewAggregator`, `Add`, `AddBad`, `Report(topN)`), `NearestRank(durations, p)`, `Summarise(entries, topN)` |
| M3 | `pipeline.go` | `AnalyseSequential(r, opts)` and the concurrent `Analyse(ctx, r, opts)` |
| M4 | `cli.go` | `Run(args, stdin, stdout, stderr) int` |
| M5 | (no new API) | make `Analyse` handle ~1 million lines in bounded memory; benchmark it |

**Statistics (M2):**

- `Classes`: requests per status class, keyed `"2xx"`, `"4xx"` and so on. Never nil.
- `ErrorRate`: 5xx requests ÷ all requests (a 404 is the caller's mistake, not
  ours). 0 when there are no requests.
- `P50`, `P95`, `P99`: **nearest-rank percentiles**. Sort the durations; the
  p-th percentile is the value at 1-based position `ceil(p/100 × n)`. For
  `8, 12, 35, 40, 95, 120ms`: p50 is position 3 (35ms), p95 is position
  `ceil(5.7) = 6` (120ms). Nearest rank always returns a value that really
  occurred, never an average of two. Use integer maths for the rank:
  `(p*n + 99) / 100`.
- `TopPaths`: most requests first, ties broken by path (A→Z) so the output is
  stable; at most `topN` (`topN <= 0` means all).
- `BadLines` and `FirstBadLine` (the error text of the bad line with the
  lowest line number).

**CLI (M4):**

```
loganalyser [-top N] [-format table|json] [-since RFC3339] [-workers N] [file]
```

| Flag | Default | Meaning |
|---|---|---|
| `-top` | 5 | how many paths to list (must be ≥ 1) |
| `-format` | `table` | `table` or `json` |
| `-since` | none | only count entries at or after this time, e.g. `2026-01-04T10:00:00Z` |
| `-workers` | CPU count | parser goroutines (must be ≥ 1) |

No file, or `-`, means stdin. Exit codes: **0** success (bad lines only
produce a warning on stderr: `warning: skipped N malformed line(s); first: line 7: …`),
**1** the input couldn't be read (for example a missing file), **2** bad
flags or arguments (print the problem and usage on stderr). `-h` prints usage
and exits 0. Nothing goes to stdout on failure.

Table output (column spacing is up to you; the tests ignore it):

```
requests:    6
bad lines:   0
error rate:  16.7%
p50:         35ms
p95:         120ms
p99:         120ms

status classes:
  2xx  4
  4xx  1
  5xx  1

top paths:
  /v1/orders   4
  /v1/users/7  2
```

JSON output (durations in milliseconds, `errorRate` as a fraction):

```json
{"requests": 6, "badLines": 0, "errorRate": 0.1667, "p50Ms": 35, "p95Ms": 120, "p99Ms": 120,
 "classes": {"2xx": 4, "4xx": 1, "5xx": 1}, "topPaths": [{"path": "/v1/orders", "count": 4}]}
```

## Acceptance criteria

| Milestone | Input | Expected |
|---|---|---|
| M1 | `2026-01-04T10:15:02Z GET /v1/orders 200 35ms req=ab12` | `Entry{Method: "GET", Path: "/v1/orders", Status: 200, Duration: 35ms, RequestID: "ab12", …}` |
| M1 | `… get /v1/orders …` / `… 999 …` / `… 35 req=a` | `*ParseError` with `Field` `"method"` / `"status"` / `"duration"` |
| M1 | `ParseError{Line: 3, Field: "status", Value: "abc", Reason: "must be …"}` | `line 3: bad status "abc": must be …` |
| M1 | input with a blank line 2 and bad lines 3 and 5 | good entries in order; bad lines numbered 3 and 5 |
| M2 | the six-line sample above | 6 requests; 2xx 4, 4xx 1, 5xx 1; error rate 1/6; p50/p95/p99 35/120/120ms |
| M2 | `NearestRank([1..10]ms, 90)` / `(…, 95)` | 9ms / 10ms |
| M2 | paths with counts c:2, a:3, b:2, d:1, top 3 | `a 3, b 2, c 2` |
| M3 | 20,000 generated lines, 1/2/4/8 workers | `Analyse` result identical (`reflect.DeepEqual`) to `AnalyseSequential` |
| M3 | endless input, ctx cancelled | returns `context.Canceled` and leaves no goroutines |
| M3 | `Since: 10:16:00` on the sample | 3 requests (10:16:00 itself counts), p50 40ms |
| M4 | sample on stdin | table above, exit 0 |
| M4 | `-format json -top 1` | JSON above with one path |
| M4 | `-format xml`, `-top 0`, `-since yesterday`, two files | exit 2 |
| M4 | a file that doesn't exist | exit 1 |
| M5 | 1,000,000 generated lines | correct totals and percentiles, peak heap under 64 MiB |

## How to run

From `go-practice/`:

```bash
go test ./projects/log-analyser/... -run M1
go test -race ./projects/log-analyser/...
go run ./projects/log-analyser/cmd/loganalyser -top 3 access.log
cat access.log | go run ./projects/log-analyser/cmd/loganalyser -format json
```

## Measuring performance (M5)

The M5 test feeds `Analyse` a million lines from an `io.Reader` that makes
them up on the fly, and samples the heap while it runs. If your code reads
the whole input into a slice, or keeps every `Entry` or every duration, the
heap grows with the input and the test fails. Keep memory proportional to
what you *report*: counts per class, counts per path, and a histogram of
durations (`map[time.Duration]int`). Durations in logs are whole
milliseconds, so the histogram has at most a few thousand keys even for
billions of lines, and you can still compute exact nearest-rank percentiles
by walking it in order.

Benchmarks tell you how fast each part is and how much it allocates:

```bash
go test ./projects/log-analyser/ -run '^$' -bench Parse -benchmem
go test ./projects/log-analyser/ -run '^$' -bench . -benchmem -count 5   # repeat for stable numbers
```

`-run '^$'` skips the normal tests. `-benchmem` adds two columns:
`B/op` (bytes allocated per call) and `allocs/op` (allocations per call).
For `BenchmarkParse`, fewer allocations usually means faster: `strings.Fields`
allocates a slice per line, while `strings.Cut` doesn't allocate at all.
Change one thing, rerun, compare. (The `benchstat` tool compares runs
properly, but it isn't in the standard library, so it's optional here.) To
see *where* time goes, add `-cpuprofile cpu.out` and run `go tool pprof cpu.out`.

## Hints

1. Use `strings.Fields` to split (it handles repeated spaces), check you got
   exactly 6, then check each field in order and return a `&ParseError{…}`
   for the first one that's wrong. `strings.CutPrefix(f[5], "req=")` is
   handy. `ParseAll` uses a `bufio.Scanner` and sets `pe.Line` on each error
   (get the `*ParseError` back with `errors.As`).
2. `Report` builds `TopPaths` from the path map, sorts with `sort.Slice`
   (count descending, then path ascending) and slices it to `topN`. Copy
   the `Classes` map so the caller can't change the aggregator's.
3. Write `AnalyseSequential` first; it's the reference. For `Analyse`: one
   goroutine scans lines and sends them on a channel; N goroutines parse;
   the calling goroutine aggregates (so the aggregator needs no lock). Close
   the parsed channel only after *all* parsers finish (a `WaitGroup` plus
   one goroutine that does `wg.Wait(); close(parsed)`).
4. Every channel send in the reader and parsers should be a `select` with
   `case <-ctx.Done(): return`, otherwise a cancelled pipeline leaves
   goroutines stuck on sends forever. Then range over the parsed channel
   until it's closed, and check `ctx.Err()` at the end. Sending lines one at
   a time works but is slow; send batches of a few hundred.
5. In `Run`, use `flag.NewFlagSet("loganalyser", flag.ContinueOnError)` and
   `fs.SetOutput(stderr)`. `fs.Parse` returns `flag.ErrHelp` for `-h`. For
   the table, `text/tabwriter` lines up columns. Keep `main` as a one-liner
   calling `Run`: that's what makes the CLI testable.

## What to search for

- "golang pipeline pattern fan-out fan-in cancellation"
- "nearest rank percentile method"
- "golang bufio scanner token too long"
- "golang flag NewFlagSet ContinueOnError testing"
- "golang benchmark benchmem allocs/op"
- "golang runtime.ReadMemStats HeapInuse"
- Docs: go.dev/blog/pipelines, pkg.go.dev/bufio#Scanner, pkg.go.dev/flag, pkg.go.dev/text/tabwriter, pkg.go.dev/testing#hdr-Benchmarks

## Stretch goals

- Per-path latency: p95 for each of the top paths, not just overall.
- Accept several files (or a directory) and analyse them concurrently, merging results.
- Cut allocations in `ParseLine` (hand-rolled splitting, no `strings.Fields`) and show the before/after `-benchmem` numbers.

## What you'll have learned

- Writing a strict parser with errors that point at the exact problem and line.
- Computing correct percentiles, and keeping memory bounded with a histogram.
- Building a cancellable concurrent pipeline that gives the same answer as the simple version.
- Making a CLI testable by putting it in `Run(args, stdin, stdout, stderr) int`, with proper exit codes.
- Measuring speed and allocations with benchmarks and `-benchmem`.
