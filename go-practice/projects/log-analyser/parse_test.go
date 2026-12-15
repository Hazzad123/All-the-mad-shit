package logs

import (
	"errors"
	"strings"
	"testing"
	"time"
)

// sampleLog is used by several milestones. Six requests:
// 4x 2xx, 1x 4xx, 1x 5xx; durations 8, 12, 35, 40, 95, 120ms.
const sampleLog = `2026-01-04T10:15:02Z GET /v1/orders 200 35ms req=a1
2026-01-04T10:15:03Z POST /v1/orders 201 120ms req=a2
2026-01-04T10:15:04Z GET /v1/users/7 404 8ms req=a3
2026-01-04T10:16:00Z GET /v1/orders 500 95ms req=a4
2026-01-04T10:17:00Z GET /v1/users/7 200 12ms req=a5
2026-01-04T10:18:00Z GET /v1/orders 200 40ms req=a6
`

func TestM1_ParseLine(t *testing.T) {
	got, err := ParseLine("2026-01-04T10:15:02Z GET /v1/orders 200 35ms req=ab12")
	if err != nil {
		t.Fatalf("ParseLine returned error: %v", err)
	}
	want := Entry{
		Time:      time.Date(2026, 1, 4, 10, 15, 2, 0, time.UTC),
		Method:    "GET",
		Path:      "/v1/orders",
		Status:    200,
		Duration:  35 * time.Millisecond,
		RequestID: "ab12",
	}
	if !got.Time.Equal(want.Time) || got.Method != want.Method || got.Path != want.Path ||
		got.Status != want.Status || got.Duration != want.Duration || got.RequestID != want.RequestID {
		t.Errorf("ParseLine =\n  %+v\nwant\n  %+v", got, want)
	}
}

func TestM1_ParseLineVariants(t *testing.T) {
	tests := []struct {
		line   string
		status int
		dur    time.Duration
	}{
		{"2026-01-04T10:15:02+01:00 DELETE /v1/orders/9 204 1.5s req=x", 204, 1500 * time.Millisecond},
		{"2026-01-04T10:15:02Z  GET   /   301   0s   req=r-1", 301, 0}, // extra spaces are fine
		{"2026-01-04T10:15:02.123Z PATCH /a?b=c 599 250us req=z", 599, 250 * time.Microsecond},
	}
	for _, tt := range tests {
		e, err := ParseLine(tt.line)
		if err != nil {
			t.Errorf("ParseLine(%q) returned error: %v", tt.line, err)
			continue
		}
		if e.Status != tt.status || e.Duration != tt.dur {
			t.Errorf("ParseLine(%q) = status %d, duration %v; want %d, %v", tt.line, e.Status, e.Duration, tt.status, tt.dur)
		}
	}
}

func TestM1_ParseLineErrors(t *testing.T) {
	tests := []struct {
		name  string
		line  string
		field string
	}{
		{"too few fields", "2026-01-04T10:15:02Z GET /v1/orders 200 35ms", "line"},
		{"too many fields", "2026-01-04T10:15:02Z GET /v1/orders 200 35ms req=a extra", "line"},
		{"bad time", "04/01/2026 GET /v1/orders 200 35ms req=a", "time"},
		{"lower-case method", "2026-01-04T10:15:02Z get /v1/orders 200 35ms req=a", "method"},
		{"path without slash", "2026-01-04T10:15:02Z GET v1/orders 200 35ms req=a", "path"},
		{"status not a number", "2026-01-04T10:15:02Z GET /v1/orders OK 35ms req=a", "status"},
		{"status out of range", "2026-01-04T10:15:02Z GET /v1/orders 999 35ms req=a", "status"},
		{"duration without unit", "2026-01-04T10:15:02Z GET /v1/orders 200 35 req=a", "duration"},
		{"negative duration", "2026-01-04T10:15:02Z GET /v1/orders 200 -5ms req=a", "duration"},
		{"missing req= prefix", "2026-01-04T10:15:02Z GET /v1/orders 200 35ms ab12", "request id"},
		{"empty request id", "2026-01-04T10:15:02Z GET /v1/orders 200 35ms req=", "request id"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := ParseLine(tt.line)
			if err == nil {
				t.Fatalf("ParseLine(%q) returned no error", tt.line)
			}
			var pe *ParseError
			if !errors.As(err, &pe) {
				t.Fatalf("error %v (%T) is not a *ParseError", err, err)
			}
			if pe.Field != tt.field {
				t.Errorf("ParseError.Field = %q, want %q: the error should point at the part that's wrong", pe.Field, tt.field)
			}
			if pe.Reason == "" {
				t.Error("ParseError.Reason is empty; say what the field should look like")
			}
		})
	}
}

func TestM1_ParseErrorMessage(t *testing.T) {
	pe := &ParseError{Line: 3, Field: "status", Value: "abc", Reason: "must be a number from 100 to 599"}
	want := `line 3: bad status "abc": must be a number from 100 to 599`
	if got := pe.Error(); got != want {
		t.Errorf("Error() = %q, want %q", got, want)
	}
	pe.Line = 0
	want = `bad status "abc": must be a number from 100 to 599`
	if got := pe.Error(); got != want {
		t.Errorf("Error() with Line 0 = %q, want %q (no line prefix when the line is unknown)", got, want)
	}
}

func TestM1_ParseAll(t *testing.T) {
	input := "2026-01-04T10:15:02Z GET /a 200 1ms req=1\n" +
		"\n" + // blank lines are skipped, but still counted for line numbers
		"garbage\n" +
		"2026-01-04T10:15:03Z GET /b 200 2ms req=2\n" +
		"2026-01-04T10:15:04Z GET /c 2O0 3ms req=3\n" +
		"2026-01-04T10:15:05Z GET /d 200 4ms req=4" // no trailing newline
	entries, bad, err := ParseAll(strings.NewReader(input))
	if err != nil {
		t.Fatalf("ParseAll returned error: %v", err)
	}
	var paths []string
	for _, e := range entries {
		paths = append(paths, e.Path)
	}
	if strings.Join(paths, ",") != "/a,/b,/d" {
		t.Errorf("good entries have paths %v, want [/a /b /d] in order", paths)
	}
	if len(bad) != 2 {
		t.Fatalf("got %d bad lines, want 2", len(bad))
	}
	if bad[0].Line != 3 || bad[1].Line != 5 {
		t.Errorf("bad lines are numbered %d and %d, want 3 and 5 (1-based, blank lines count)", bad[0].Line, bad[1].Line)
	}
	if !strings.HasPrefix(bad[1].Error(), "line 5: bad status") {
		t.Errorf("bad[1].Error() = %q, want it to start with \"line 5: bad status\"", bad[1].Error())
	}
}

func TestM1_ParseAllSample(t *testing.T) {
	entries, bad, err := ParseAll(strings.NewReader(sampleLog))
	if err != nil || len(bad) != 0 || len(entries) != 6 {
		t.Errorf("ParseAll(sampleLog) = %d entries, %d bad, err %v; want 6, 0, nil", len(entries), len(bad), err)
	}
}
