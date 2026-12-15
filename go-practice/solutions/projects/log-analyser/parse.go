// Package logs parses and summarises HTTP access logs.
//
// One request per line, six space-separated fields:
//
//	2026-01-04T10:15:02Z GET /v1/orders 200 35ms req=ab12
//	<RFC 3339 time>      <method> <path> <status> <duration> req=<request id>
package logs

import (
	"bufio"
	"errors"
	"fmt"
	"io"
	"strconv"
	"strings"
	"time"
)

// Entry is one parsed log line.
type Entry struct {
	Time      time.Time
	Method    string
	Path      string
	Status    int
	Duration  time.Duration
	RequestID string
}

// ParseError describes a line that couldn't be parsed.
type ParseError struct {
	Line   int    // 1-based line number; 0 if unknown (ParseLine doesn't know it)
	Field  string // which part was wrong: "line", "time", "method", "path", "status", "duration" or "request id"
	Value  string // the text that was wrong
	Reason string // what it should look like
}

// Error formats the problem like:
//
//	line 3: bad status "abc": must be a number from 100 to 599
func (e *ParseError) Error() string {
	msg := fmt.Sprintf("bad %s %q: %s", e.Field, e.Value, e.Reason)
	if e.Line > 0 {
		return fmt.Sprintf("line %d: %s", e.Line, msg)
	}
	return msg
}

// ParseLine parses a single log line. Errors are *ParseError with Line 0.
func ParseLine(line string) (Entry, error) {
	f := strings.Fields(line)
	if len(f) != 6 {
		return Entry{}, &ParseError{Field: "line", Value: line,
			Reason: fmt.Sprintf("expected 6 space-separated fields (time method path status duration req=id), got %d", len(f))}
	}

	t, err := time.Parse(time.RFC3339, f[0])
	if err != nil {
		return Entry{}, &ParseError{Field: "time", Value: f[0], Reason: "must be an RFC 3339 time like 2026-01-04T10:15:02Z"}
	}
	if !isMethod(f[1]) {
		return Entry{}, &ParseError{Field: "method", Value: f[1], Reason: "must be an upper-case HTTP method like GET"}
	}
	if !strings.HasPrefix(f[2], "/") {
		return Entry{}, &ParseError{Field: "path", Value: f[2], Reason: "must start with /"}
	}
	status, err := strconv.Atoi(f[3])
	if err != nil || status < 100 || status > 599 {
		return Entry{}, &ParseError{Field: "status", Value: f[3], Reason: "must be a number from 100 to 599"}
	}
	d, err := time.ParseDuration(f[4])
	if err != nil || d < 0 {
		return Entry{}, &ParseError{Field: "duration", Value: f[4], Reason: "must be a non-negative duration like 35ms"}
	}
	id, found := strings.CutPrefix(f[5], "req=")
	if !found || id == "" {
		return Entry{}, &ParseError{Field: "request id", Value: f[5], Reason: "must look like req=ab12"}
	}

	return Entry{Time: t, Method: f[1], Path: f[2], Status: status, Duration: d, RequestID: id}, nil
}

func isMethod(s string) bool {
	if s == "" {
		return false
	}
	for i := 0; i < len(s); i++ {
		if s[i] < 'A' || s[i] > 'Z' {
			return false
		}
	}
	return true
}

// newScanner returns a line scanner that allows lines up to 1 MiB (the
// default limit is 64 KiB, and a single huge line would stop the scan).
func newScanner(r io.Reader) *bufio.Scanner {
	sc := bufio.NewScanner(r)
	sc.Buffer(make([]byte, 64*1024), 1024*1024)
	return sc
}

// ParseAll parses every line of r. Blank lines are skipped. Good lines are
// returned in order; each bad line gives a *ParseError with its line number.
// err is only for reading problems, not parse problems.
func ParseAll(r io.Reader) (entries []Entry, bad []*ParseError, err error) {
	sc := newScanner(r)
	lineNo := 0
	for sc.Scan() {
		lineNo++
		text := sc.Text()
		if strings.TrimSpace(text) == "" {
			continue
		}
		e, err := ParseLine(text)
		if err != nil {
			var pe *ParseError
			if !errors.As(err, &pe) {
				pe = &ParseError{Field: "line", Value: text, Reason: err.Error()}
			}
			pe.Line = lineNo
			bad = append(bad, pe)
			continue
		}
		entries = append(entries, e)
	}
	if err := sc.Err(); err != nil {
		return entries, bad, fmt.Errorf("reading line %d: %w", lineNo+1, err)
	}
	return entries, bad, nil
}
