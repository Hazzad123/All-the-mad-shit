// Package middleware provides the HTTP middleware every Juniper Health
// service uses: request IDs, panic recovery and access logs.
package middleware

import (
	"context"
	"log/slog"
	"net/http"
)

// HeaderRequestID is the header that carries the request ID, in both the
// request and the response.
const HeaderRequestID = "X-Request-ID"

// Middleware wraps a handler with extra behaviour.
type Middleware func(http.Handler) http.Handler

// Chain wraps h with mws so that the first middleware is the outermost:
// Chain(h, A, B) == A(B(h)). A request runs A, then B, then h.
func Chain(h http.Handler, mws ...Middleware) http.Handler {
	// TODO: wrap h with each middleware, in the right order.
	return h
}

// ctxKey is unexported, so no other package can read or overwrite our
// context value by accident.
type ctxKey struct{}

// RequestIDFrom returns the request ID stored by RequestID, or "" if none.
func RequestIDFrom(ctx context.Context) string {
	// TODO: read the value stored under ctxKey{} (use the two-value type
	// assertion so a missing value gives "").
	return ""
}

// RequestID gives every request an ID. It uses the incoming X-Request-ID if
// it is safe (1-128 characters of A-Z a-z 0-9 - _ .), otherwise it generates
// a random 32-character lowercase hex ID (16 bytes from crypto/rand). The ID
// is stored in the request context and set on the response's X-Request-ID
// header.
func RequestID(next http.Handler) http.Handler {
	// TODO
	return next
}

// Recover turns a panic in next into a 500 response with the JSON body
// {"message": "internal server error", "request_id": "<id>"}, so one bad
// request can't crash the server or leave the client hanging. Log the panic
// itself (slog.Error is fine) but never send it to the client.
//
// http.ErrAbortHandler should be re-panicked: it is net/http's deliberate
// way to abort a response.
func Recover(next http.Handler) http.Handler {
	// TODO: defer a func that calls recover().
	return next
}

// Logger logs one line per request after it finishes, at Info level with the
// message "request" and these attributes: method, path, status, bytes,
// duration and request_id.
func Logger(logger *slog.Logger) Middleware {
	// TODO: wrap the ResponseWriter in a type that remembers the status code
	// (200 if WriteHeader is never called) and counts bytes written.
	return func(next http.Handler) http.Handler { return next }
}
