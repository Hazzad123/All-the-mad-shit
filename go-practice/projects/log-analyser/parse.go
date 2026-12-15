// Package logs parses and summarises HTTP access logs.
//
// One request per line, six space-separated fields:
//
//	2026-01-04T10:15:02Z GET /v1/orders 200 35ms req=ab12
//	<RFC 3339 time>      <method> <path> <status> <duration> req=<request id>
package logs

import (
	"errors"
	"io"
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
//
// leaving out the "line N: " prefix when Line is 0.
func (e *ParseError) Error() string {
	// TODO
	return ""
}

// ParseLine parses a single log line. Errors are *ParseError with Line 0.
//
// Rules: exactly 6 fields (Field "line"); time is RFC 3339; method is
// upper-case letters only; path starts with "/"; status is 100..599;
// duration parses with time.ParseDuration and isn't negative; the last
// field is "req=" followed by a non-empty ID ("request id").
func ParseLine(line string) (Entry, error) {
	// TODO
	return Entry{}, errors.New("not implemented")
}

// ParseAll parses every line of r. Blank lines are skipped (but still
// counted for line numbers). Good lines are returned in order; each bad line
// gives a *ParseError with its line number. err is only for reading
// problems, not parse problems.
func ParseAll(r io.Reader) (entries []Entry, bad []*ParseError, err error) {
	// TODO: bufio.Scanner
	return nil, nil, errors.New("not implemented")
}
