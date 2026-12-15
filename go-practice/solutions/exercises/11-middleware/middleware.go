// Package middleware provides the HTTP middleware every Juniper Health
// service uses: request IDs, panic recovery and access logs.
package middleware

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"log/slog"
	"net/http"
	"time"
)

// HeaderRequestID is the header that carries the request ID, in both the
// request and the response.
const HeaderRequestID = "X-Request-ID"

// Middleware wraps a handler with extra behaviour.
type Middleware func(http.Handler) http.Handler

// Chain wraps h with mws so that the first middleware is the outermost:
// Chain(h, A, B) == A(B(h)). A request runs A, then B, then h.
func Chain(h http.Handler, mws ...Middleware) http.Handler {
	// Wrap from the last to the first, so the first ends up outermost.
	for i := len(mws) - 1; i >= 0; i-- {
		h = mws[i](h)
	}
	return h
}

// ctxKey is unexported, so no other package can read or overwrite our
// context value by accident.
type ctxKey struct{}

// RequestIDFrom returns the request ID stored by RequestID, or "" if none.
func RequestIDFrom(ctx context.Context) string {
	id, _ := ctx.Value(ctxKey{}).(string)
	return id
}

// RequestID gives every request an ID. It uses the incoming X-Request-ID if
// it is safe (1-128 characters of A-Z a-z 0-9 - _ .), otherwise it generates
// a random 32-character hex ID. The ID is stored in the request context and
// set on the response's X-Request-ID header.
func RequestID(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := r.Header.Get(HeaderRequestID)
		if !validRequestID(id) {
			// Never trust input that ends up in logs: a header with a
			// newline in it could forge log lines.
			id = newRequestID()
		}
		w.Header().Set(HeaderRequestID, id)
		ctx := context.WithValue(r.Context(), ctxKey{}, id)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func validRequestID(id string) bool {
	if len(id) == 0 || len(id) > 128 {
		return false
	}
	for _, c := range []byte(id) {
		ok := c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' || c >= '0' && c <= '9' ||
			c == '-' || c == '_' || c == '.'
		if !ok {
			return false
		}
	}
	return true
}

func newRequestID() string {
	b := make([]byte, 16)
	// crypto/rand.Read never returns an error on supported platforms.
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

// Recover turns a panic in next into a 500 response with the JSON body
// {"message": "internal server error", "request_id": "<id>"}, so one bad
// request can't crash the server or leave the client hanging.
//
// http.ErrAbortHandler is re-panicked: it is net/http's deliberate way to
// abort a response.
func Recover(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			p := recover()
			if p == nil {
				return
			}
			if p == http.ErrAbortHandler {
				panic(p)
			}
			// Log the panic for us; the client only gets a generic message.
			slog.Error("panic in handler", "panic", p, "request_id", RequestIDFrom(r.Context()))
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusInternalServerError)
			_ = json.NewEncoder(w).Encode(map[string]string{
				"message":    "internal server error",
				"request_id": RequestIDFrom(r.Context()),
			})
		}()
		next.ServeHTTP(w, r)
	})
}

// Logger logs one line per request after it finishes, at Info level with the
// message "request" and these attributes: method, path, status, bytes,
// duration and request_id.
func Logger(logger *slog.Logger) Middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			start := time.Now()
			rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
			next.ServeHTTP(rec, r)
			logger.Info("request",
				"method", r.Method,
				"path", r.URL.Path,
				"status", rec.status,
				"bytes", rec.bytes,
				"duration", time.Since(start),
				"request_id", RequestIDFrom(r.Context()),
			)
		})
	}
}

// statusRecorder wraps a ResponseWriter to remember the status code and the
// number of bytes written. Embedding the interface means every other method
// (Header, and so on) passes straight through.
type statusRecorder struct {
	http.ResponseWriter
	status      int
	bytes       int
	wroteHeader bool
}

func (s *statusRecorder) WriteHeader(code int) {
	if !s.wroteHeader {
		s.status = code
		s.wroteHeader = true
	}
	s.ResponseWriter.WriteHeader(code)
}

func (s *statusRecorder) Write(b []byte) (int, error) {
	// A Write without WriteHeader means 200, which is already the default.
	s.wroteHeader = true
	n, err := s.ResponseWriter.Write(b)
	s.bytes += n
	return n, err
}

// Unwrap lets http.ResponseController reach the original writer (for
// Flush, deadlines and so on).
func (s *statusRecorder) Unwrap() http.ResponseWriter {
	return s.ResponseWriter
}
