// Package jsonhandler implements the POST /v1/signups endpoint.
package jsonhandler

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"mime"
	"net/http"
	"net/mail"
	"strings"
	"time"
	"unicode/utf8"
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
func NewHandler(store Store, logger *slog.Logger) http.Handler {
	if logger == nil {
		logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	}
	h := &handler{store: store, logger: logger}
	mux := http.NewServeMux()
	mux.HandleFunc("POST /v1/signups", h.createSignup)
	return mux
}

func (h *handler) createSignup(w http.ResponseWriter, r *http.Request) {
	// 1. Content-Type. ParseMediaType copes with "application/json; charset=utf-8".
	mt, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || mt != "application/json" {
		writeError(w, http.StatusUnsupportedMediaType, "Content-Type must be application/json")
		return
	}

	// 2. Decode, strictly.
	var req signupRequest
	if status, msg := decodeJSON(w, r, &req); status != 0 {
		writeError(w, status, msg)
		return
	}

	// 3. Validate.
	name := strings.TrimSpace(req.Name)
	email := strings.ToLower(strings.TrimSpace(req.Email))
	switch {
	case name == "":
		writeError(w, http.StatusBadRequest, "name is required")
		return
	case utf8.RuneCountInString(name) > 100:
		writeError(w, http.StatusBadRequest, "name must be at most 100 characters")
		return
	case email == "":
		writeError(w, http.StatusBadRequest, "email is required")
		return
	case !validEmail(email):
		writeError(w, http.StatusBadRequest, "email is not a valid email address")
		return
	}

	// 4. Store, mapping errors to status codes.
	s, err := h.store.Create(r.Context(), name, email)
	switch {
	case errors.Is(err, ErrDuplicate):
		writeError(w, http.StatusConflict, "an account with this email already exists")
		return
	case err != nil:
		// Log the real error for us; tell the client nothing about it.
		h.logger.Error("create signup", "err", err)
		writeError(w, http.StatusInternalServerError, "internal server error")
		return
	}

	w.Header().Set("Location", "/v1/signups/"+s.ID)
	writeJSON(w, http.StatusCreated, s)
}

// decodeJSON decodes exactly one JSON object from r.Body into dst. On
// failure it returns a status code and a message safe to show the client.
func decodeJSON(w http.ResponseWriter, r *http.Request, dst any) (int, string) {
	r.Body = http.MaxBytesReader(w, r.Body, MaxBodyBytes)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()

	if err := dec.Decode(dst); err != nil {
		var syntaxErr *json.SyntaxError
		var typeErr *json.UnmarshalTypeError
		var maxErr *http.MaxBytesError
		switch {
		case errors.As(err, &maxErr):
			return http.StatusRequestEntityTooLarge, fmt.Sprintf("body must be at most %d bytes", MaxBodyBytes)
		case errors.Is(err, io.EOF):
			return http.StatusBadRequest, "body must not be empty"
		case errors.As(err, &syntaxErr), errors.Is(err, io.ErrUnexpectedEOF):
			return http.StatusBadRequest, "body contains malformed JSON"
		case errors.As(err, &typeErr) && typeErr.Field != "":
			return http.StatusBadRequest, fmt.Sprintf("field %q has the wrong type", typeErr.Field)
		case strings.HasPrefix(err.Error(), "json: unknown field "):
			// encoding/json has no typed error for this, so we match the text.
			field := strings.TrimPrefix(err.Error(), "json: unknown field ")
			return http.StatusBadRequest, "unknown field " + field
		default:
			return http.StatusBadRequest, "body must be a JSON object"
		}
	}
	// A second Decode should hit EOF; anything else means trailing data.
	if err := dec.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		return http.StatusBadRequest, "body must contain a single JSON object"
	}
	return 0, ""
}

// validEmail accepts a bare address such as ann@example.com. net/mail also
// accepts "Ann <ann@example.com>", so we insist the parsed address is the
// whole input.
func validEmail(s string) bool {
	if len(s) > 255 {
		return false
	}
	a, err := mail.ParseAddress(s)
	return err == nil && a.Address == s
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	// Headers must be set before WriteHeader; after it they're ignored.
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	// The status is already sent, so an encode error can't change the
	// response; there's nothing useful to do with it here.
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, errorResponse{Message: msg})
}
