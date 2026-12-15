// Package jsonhandler implements the POST /v1/signups endpoint.
package jsonhandler

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"time"
)

// MaxBodyBytes is the largest request body the handler accepts.
const MaxBodyBytes = 1 << 20 // 1 MB

// Signup is a stored sign-up, as returned in the 201 response.
type Signup struct {
	ID        string    `json:"id"`
	Name      string    `json:"name"`
	Email     string    `json:"email"`
	CreatedAt time.Time `json:"created_at"`
}

// ErrDuplicate is returned by a Store when the email is already signed up.
var ErrDuplicate = errors.New("store: email already signed up")

// Store saves sign-ups. The real one talks to a database; tests use a fake.
// Create assigns the ID and CreatedAt.
type Store interface {
	Create(ctx context.Context, name, email string) (Signup, error)
}

// signupRequest is the JSON body we accept. Keeping it separate from Signup
// means a client can't set fields like id or created_at.
type signupRequest struct {
	Name  string `json:"name"`
	Email string `json:"email"`
}

// errorResponse is the body of every error response.
type errorResponse struct {
	Message string `json:"message"`
}

// handler holds the dependencies. Handlers as structs with fields is the
// usual way to give them a database, logger, clock and so on.
type handler struct {
	store  Store
	logger *slog.Logger
}

// NewHandler returns an http.Handler serving POST /v1/signups. Other methods
// on that path get 405; other paths get 404. A nil logger discards logs.
// (The routing is done for you: Go 1.22's ServeMux understands "METHOD /path".)
func NewHandler(store Store, logger *slog.Logger) http.Handler {
	if logger == nil {
		logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	}
	h := &handler{store: store, logger: logger}
	mux := http.NewServeMux()
	mux.HandleFunc("POST /v1/signups", h.createSignup)
	return mux
}

// createSignup handles POST /v1/signups:
//
//  1. 415 unless Content-Type is application/json (a charset is fine).
//  2. Decode one JSON object, at most MaxBodyBytes (413 if bigger), with
//     unknown fields rejected (400).
//  3. Trim name and email; lower-case email. 400 if name is empty or over
//     100 characters, or email is empty or not a bare address.
//  4. store.Create: 409 for ErrDuplicate, 500 (with a generic message) for
//     anything else, otherwise 201 with the Signup as JSON and a Location
//     header of /v1/signups/<id>.
//
// Every error response is JSON: {"message": "..."}.
func (h *handler) createSignup(w http.ResponseWriter, r *http.Request) {
	// TODO: implement the four steps above.
	writeError(w, http.StatusNotImplemented, "not implemented")
}

// writeJSON writes v as JSON with the given status code.
func writeJSON(w http.ResponseWriter, status int, v any) {
	// TODO: set Content-Type, write the status, encode v.
	w.WriteHeader(status)
}

// writeError writes {"message": msg} with the given status code.
func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, errorResponse{Message: msg})
}
