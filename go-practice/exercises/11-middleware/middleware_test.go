package middleware

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"regexp"
	"slices"
	"strings"
	"testing"
)

var hex32 = regexp.MustCompile(`^[0-9a-f]{32}$`)

// serve runs h for one request and returns the response. If a panic escapes
// h, the test fails instead of crashing the whole test binary.
func serve(t *testing.T, h http.Handler, r *http.Request) (rec *httptest.ResponseRecorder) {
	t.Helper()
	rec = httptest.NewRecorder()
	defer func() {
		if p := recover(); p != nil {
			t.Fatalf("panic escaped the middleware: %v", p)
		}
	}()
	h.ServeHTTP(rec, r)
	return rec
}

func TestChain_Order(t *testing.T) {
	var calls []string
	mark := func(name string) Middleware {
		return func(next http.Handler) http.Handler {
			return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				calls = append(calls, name+" in")
				next.ServeHTTP(w, r)
				calls = append(calls, name+" out")
			})
		}
	}
	h := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { calls = append(calls, "handler") })

	serve(t, Chain(h, mark("A"), mark("B"), mark("C")), httptest.NewRequest("GET", "/", nil))

	want := []string{"A in", "B in", "C in", "handler", "C out", "B out", "A out"}
	if !slices.Equal(calls, want) {
		t.Errorf("call order = %v\nwant %v\n(the first middleware passed to Chain must be the outermost)", calls, want)
	}
}

func TestChain_NoMiddleware(t *testing.T) {
	called := false
	h := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { called = true })
	serve(t, Chain(h), httptest.NewRequest("GET", "/", nil))
	if !called {
		t.Error("Chain(h) with no middleware didn't call h")
	}
}

// captureID returns a handler that stores the request ID it sees.
func captureID(got *string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		*got = RequestIDFrom(r.Context())
	})
}

func TestRequestID(t *testing.T) {
	tests := []struct {
		name     string
		incoming string
		wantSame bool // keep the incoming ID, or generate a new one?
	}{
		{"uses incoming ID", "req-7f3a.b_9", true},
		{"generates when missing", "", false},
		{"rejects newline (log injection)", "abc\nlevel=ERROR msg=forged", false},
		{"rejects spaces", "abc def", false},
		{"rejects over 128 chars", strings.Repeat("a", 129), false},
		{"accepts exactly 128 chars", strings.Repeat("a", 128), true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var got string
			req := httptest.NewRequest("GET", "/", nil)
			if tt.incoming != "" {
				req.Header.Set(HeaderRequestID, tt.incoming)
			}
			rec := serve(t, RequestID(captureID(&got)), req)

			if tt.wantSame && got != tt.incoming {
				t.Errorf("RequestIDFrom(ctx) = %q, want the incoming %q", got, tt.incoming)
			}
			if !tt.wantSame && !hex32.MatchString(got) {
				t.Errorf("RequestIDFrom(ctx) = %q, want a new 32-character lowercase hex ID", got)
			}
			if h := rec.Header().Get(HeaderRequestID); h != got {
				t.Errorf("response %s header = %q, want %q (the same ID the handler saw)", HeaderRequestID, h, got)
			}
		})
	}

	t.Run("generated IDs are unique", func(t *testing.T) {
		seen := map[string]bool{}
		for i := 0; i < 100; i++ {
			var got string
			serve(t, RequestID(captureID(&got)), httptest.NewRequest("GET", "/", nil))
			if seen[got] {
				t.Fatalf("ID %q generated twice; use crypto/rand", got)
			}
			seen[got] = true
		}
	})
}

func TestRequestIDFrom_Empty(t *testing.T) {
	if got := RequestIDFrom(context.Background()); got != "" {
		t.Errorf("RequestIDFrom(empty context) = %q, want \"\"", got)
	}
}

func TestRecover(t *testing.T) {
	t.Run("turns a panic into a JSON 500", func(t *testing.T) {
		boom := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			var m map[string]int
			m["x"] = 1 // panic: assignment to entry in nil map
		})
		req := httptest.NewRequest("GET", "/", nil)
		req.Header.Set(HeaderRequestID, "req-123")
		rec := serve(t, Chain(boom, RequestID, Recover), req)

		if rec.Code != http.StatusInternalServerError {
			t.Errorf("status = %d, want 500", rec.Code)
		}
		if ct := rec.Header().Get("Content-Type"); ct != "application/json" {
			t.Errorf("Content-Type = %q, want application/json", ct)
		}
		var body map[string]string
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
			t.Fatalf("body is not JSON (%v): %s", err, rec.Body)
		}
		if body["message"] == "" {
			t.Errorf(`body %s has no "message"`, rec.Body)
		}
		if body["request_id"] != "req-123" {
			t.Errorf(`body "request_id" = %q, want "req-123" so support can find the logs`, body["request_id"])
		}
		if strings.Contains(rec.Body.String(), "nil map") {
			t.Errorf("body %s leaks the panic message; keep it in the logs only", rec.Body)
		}
	})

	t.Run("passes normal requests through", func(t *testing.T) {
		ok := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusTeapot)
			io.WriteString(w, "fine")
		})
		rec := serve(t, Recover(ok), httptest.NewRequest("GET", "/", nil))
		if rec.Code != http.StatusTeapot || rec.Body.String() != "fine" {
			t.Errorf("got %d %q, want 418 \"fine\": Recover must not change normal responses", rec.Code, rec.Body)
		}
	})
}

// logLine builds a handler chain with a JSON logger writing to a buffer,
// serves one request, and returns the single log record.
func logLine(t *testing.T, build func(*slog.Logger) http.Handler, req *http.Request) map[string]any {
	t.Helper()
	var buf bytes.Buffer
	logger := slog.New(slog.NewJSONHandler(&buf, nil))
	serve(t, build(logger), req)

	lines := strings.Split(strings.TrimSpace(buf.String()), "\n")
	if len(lines) != 1 || lines[0] == "" {
		t.Fatalf("Logger wrote %d log lines, want exactly 1:\n%s", len(lines), buf.String())
	}
	var rec map[string]any
	if err := json.Unmarshal([]byte(lines[0]), &rec); err != nil {
		t.Fatalf("log line is not JSON: %v\n%s", err, lines[0])
	}
	return rec
}

func TestLogger(t *testing.T) {
	t.Run("logs method, path, status and bytes", func(t *testing.T) {
		created := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusCreated)
			io.WriteString(w, "hello")
		})
		rec := logLine(t, func(l *slog.Logger) http.Handler { return Chain(created, Logger(l)) },
			httptest.NewRequest("POST", "/v1/signups?x=1", nil))

		checks := map[string]any{"msg": "request", "level": "INFO", "method": "POST", "path": "/v1/signups", "status": 201.0, "bytes": 5.0}
		for k, want := range checks {
			if rec[k] != want {
				t.Errorf("log %q = %v, want %v\nfull record: %v", k, rec[k], want, rec)
			}
		}
		if _, ok := rec["duration"]; !ok {
			t.Errorf("log record has no \"duration\": %v", rec)
		}
	})

	t.Run("status defaults to 200", func(t *testing.T) {
		plain := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { io.WriteString(w, "ok") })
		rec := logLine(t, func(l *slog.Logger) http.Handler { return Chain(plain, Logger(l)) },
			httptest.NewRequest("GET", "/health", nil))
		if rec["status"] != 200.0 {
			t.Errorf("status = %v, want 200: a handler that only calls Write sends 200", rec["status"])
		}
	})

	t.Run("includes the request ID", func(t *testing.T) {
		plain := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {})
		req := httptest.NewRequest("GET", "/", nil)
		req.Header.Set(HeaderRequestID, "req-abc")
		rec := logLine(t, func(l *slog.Logger) http.Handler { return Chain(plain, RequestID, Logger(l)) }, req)
		if rec["request_id"] != "req-abc" {
			t.Errorf("request_id = %v, want req-abc (Logger reads it with RequestIDFrom)", rec["request_id"])
		}
	})

	t.Run("full stack logs a recovered panic as 500", func(t *testing.T) {
		boom := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { panic("boom") })
		rec := logLine(t, func(l *slog.Logger) http.Handler { return Chain(boom, RequestID, Logger(l), Recover) },
			httptest.NewRequest("GET", "/", nil))
		if rec["status"] != 500.0 {
			t.Errorf("status = %v, want 500: with Recover inside Logger, the log sees the 500", rec["status"])
		}
	})
}
