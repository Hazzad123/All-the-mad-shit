package logs

import (
	"bytes"
	"encoding/json"
	"math"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

type cliResult struct {
	code           int
	stdout, stderr string
}

func runCLI(stdin string, args ...string) cliResult {
	var out, errOut bytes.Buffer
	code := Run(args, strings.NewReader(stdin), &out, &errOut)
	return cliResult{code, out.String(), errOut.String()}
}

// normalise collapses runs of spaces/tabs so table tests don't depend on
// exact column widths.
func normalise(s string) []string {
	var lines []string
	for _, l := range strings.Split(s, "\n") {
		lines = append(lines, strings.Join(strings.Fields(l), " "))
	}
	return lines
}

func hasLine(lines []string, want string) bool {
	for _, l := range lines {
		if l == want {
			return true
		}
	}
	return false
}

func TestM4_TableOutput(t *testing.T) {
	res := runCLI(sampleLog)
	if res.code != 0 {
		t.Fatalf("exit code %d, want 0; stderr: %s", res.code, res.stderr)
	}
	lines := normalise(res.stdout)
	for _, want := range []string{
		"requests: 6",
		"bad lines: 0",
		"error rate: 16.7%",
		"p50: 35ms",
		"p95: 120ms",
		"p99: 120ms",
		"status classes:",
		"2xx 4",
		"4xx 1",
		"5xx 1",
		"top paths:",
		"/v1/orders 4",
		"/v1/users/7 2",
	} {
		if !hasLine(lines, want) {
			t.Errorf("table output has no line %q (spacing is ignored). Output:\n%s", want, res.stdout)
		}
	}
}

func TestM4_JSONOutput(t *testing.T) {
	res := runCLI(sampleLog, "-format", "json", "-top", "1")
	if res.code != 0 {
		t.Fatalf("exit code %d, want 0; stderr: %s", res.code, res.stderr)
	}
	var got struct {
		Requests  int            `json:"requests"`
		BadLines  int            `json:"badLines"`
		ErrorRate float64        `json:"errorRate"`
		P50Ms     float64        `json:"p50Ms"`
		P95Ms     float64        `json:"p95Ms"`
		P99Ms     float64        `json:"p99Ms"`
		Classes   map[string]int `json:"classes"`
		TopPaths  []PathCount    `json:"topPaths"`
	}
	if err := json.Unmarshal([]byte(res.stdout), &got); err != nil {
		t.Fatalf("stdout is not JSON: %v\n%s", err, res.stdout)
	}
	if got.Requests != 6 || got.BadLines != 0 || got.P50Ms != 35 || got.P95Ms != 120 || got.P99Ms != 120 {
		t.Errorf("got %+v; want requests 6, badLines 0, p50Ms 35, p95Ms 120, p99Ms 120", got)
	}
	if math.Abs(got.ErrorRate-1.0/6) > 1e-9 {
		t.Errorf("errorRate = %v, want 1/6 as a fraction (not a percentage)", got.ErrorRate)
	}
	if !reflect.DeepEqual(got.Classes, map[string]int{"2xx": 4, "4xx": 1, "5xx": 1}) {
		t.Errorf("classes = %v", got.Classes)
	}
	if !reflect.DeepEqual(got.TopPaths, []PathCount{{"/v1/orders", 4}}) {
		t.Errorf("topPaths = %v, want just /v1/orders (-top 1)", got.TopPaths)
	}
}

func TestM4_Since(t *testing.T) {
	res := runCLI(sampleLog, "-since", "2026-01-04T10:16:00Z")
	if res.code != 0 {
		t.Fatalf("exit code %d; stderr: %s", res.code, res.stderr)
	}
	lines := normalise(res.stdout)
	if !hasLine(lines, "requests: 3") || !hasLine(lines, "error rate: 33.3%") {
		t.Errorf("with -since 10:16:00 want 3 requests and 33.3%% errors; got:\n%s", res.stdout)
	}
}

func TestM4_BadLinesWarn(t *testing.T) {
	res := runCLI(sampleLog + "2026-01-04T10:19:00Z GET /x ??? 1ms req=b\n")
	if res.code != 0 {
		t.Errorf("exit code %d, want 0: a few bad lines are a warning, not a failure", res.code)
	}
	if !strings.Contains(res.stderr, "1 malformed") || !strings.Contains(res.stderr, "line 7") {
		t.Errorf("stderr = %q; want a warning mentioning 1 malformed line and the first one (line 7)", res.stderr)
	}
	if !hasLine(normalise(res.stdout), "bad lines: 1") {
		t.Errorf("table should show \"bad lines: 1\"; got:\n%s", res.stdout)
	}
}

func TestM4_ReadsFile(t *testing.T) {
	path := filepath.Join(t.TempDir(), "access.log")
	if err := os.WriteFile(path, []byte(sampleLog), 0o600); err != nil {
		t.Fatal(err)
	}
	res := runCLI("this stdin should be ignored", path)
	if res.code != 0 || !hasLine(normalise(res.stdout), "requests: 6") {
		t.Errorf("reading %s: exit %d, stdout:\n%s\nstderr: %s", path, res.code, res.stdout, res.stderr)
	}
	res = runCLI(sampleLog, "-")
	if res.code != 0 || !hasLine(normalise(res.stdout), "requests: 6") {
		t.Errorf("\"-\" should mean stdin: exit %d, stdout:\n%s", res.code, res.stdout)
	}
}

func TestM4_ExitCodes(t *testing.T) {
	missing := filepath.Join(t.TempDir(), "nope.log")
	tests := []struct {
		name string
		args []string
		want int
		why  string
	}{
		{"ok", nil, 0, "valid input"},
		{"help", []string{"-h"}, 0, "asking for help isn't an error"},
		{"unknown flag", []string{"-colour"}, 2, "usage errors exit 2"},
		{"bad format", []string{"-format", "xml"}, 2, "only table and json exist"},
		{"top zero", []string{"-top", "0"}, 2, "-top must be at least 1"},
		{"top not a number", []string{"-top", "lots"}, 2, "the flag package rejects it"},
		{"bad since", []string{"-since", "yesterday"}, 2, "-since needs an RFC 3339 time"},
		{"two files", []string{"a.log", "b.log"}, 2, "at most one file"},
		{"missing file", []string{missing}, 1, "a file that can't be opened is a runtime error, exit 1"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			res := runCLI(sampleLog, tt.args...)
			if res.code != tt.want {
				t.Errorf("Run(%q) exit code = %d, want %d (%s); stderr: %s", tt.args, res.code, tt.want, tt.why, res.stderr)
			}
			if tt.want != 0 && res.stderr == "" {
				t.Errorf("Run(%q) failed without saying why on stderr", tt.args)
			}
			if tt.want != 0 && res.stdout != "" {
				t.Errorf("Run(%q) wrote to stdout on failure: %q (errors go to stderr)", tt.args, res.stdout)
			}
		})
	}
}
