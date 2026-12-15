package jsonhandler

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

// fakeStore is an in-memory Store that records calls and can be told to fail.
type fakeStore struct {
	calls  int
	gotArg [2]string // name, email of the last call
	err    error     // returned from Create if set
}

func (f *fakeStore) Create(_ context.Context, name, email string) (Signup, error) {
	f.calls++
	f.gotArg = [2]string{name, email}
	if f.err != nil {
		return Signup{}, f.err
	}
	return Signup{
		ID:        "sgn_1",
		Name:      name,
		Email:     email,
		CreatedAt: time.Date(2026, 4, 1, 9, 30, 0, 0, time.UTC),
	}, nil
}

// do sends a request through the handler and returns the recorder.
func do(t *testing.T, store Store, method, path, contentType, body string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	rec := httptest.NewRecorder()
	NewHandler(store, nil).ServeHTTP(rec, req)
	return rec
}

func TestCreateSignup_Success(t *testing.T) {
	store := &fakeStore{}
	rec := do(t, store, "POST", "/v1/signups", "application/json",
		`{"name": "  Ann Lee ", "email": " Ann@Example.COM "}`)

	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d, want 201; body: %s", rec.Code, rec.Body)
	}
	if ct := rec.Header().Get("Content-Type"); ct != "application/json" {
		t.Errorf("Content-Type = %q, want application/json", ct)
	}
	if loc := rec.Header().Get("Location"); loc != "/v1/signups/sgn_1" {
		t.Errorf("Location = %q, want /v1/signups/sgn_1", loc)
	}
	if store.gotArg != [2]string{"Ann Lee", "ann@example.com"} {
		t.Errorf("store got (name, email) = %q; trim both and lower-case the email before storing", store.gotArg)
	}

	var got map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("response is not JSON: %v\n%s", err, rec.Body)
	}
	want := map[string]any{
		"id":         "sgn_1",
		"name":       "Ann Lee",
		"email":      "ann@example.com",
		"created_at": "2026-04-01T09:30:00Z",
	}
	for k, v := range want {
		if got[k] != v {
			t.Errorf("response %q = %v, want %v (check the json struct tags)", k, got[k], v)
		}
	}
}

func TestCreateSignup_ContentTypeWithCharset(t *testing.T) {
	rec := do(t, &fakeStore{}, "POST", "/v1/signups", "application/json; charset=utf-8",
		`{"name":"Ann","email":"ann@example.com"}`)
	if rec.Code != http.StatusCreated {
		t.Errorf("status = %d, want 201; \"application/json; charset=utf-8\" is valid JSON (use mime.ParseMediaType)", rec.Code)
	}
}

func TestCreateSignup_Errors(t *testing.T) {
	valid := `{"name":"Ann","email":"ann@example.com"}`
	tests := []struct {
		name        string
		contentType string
		body        string
		wantStatus  int
		why         string
	}{
		{"no content type", "", valid, 415, "we only accept JSON"},
		{"text/plain", "text/plain", valid, 415, "we only accept JSON"},
		{"form data", "application/x-www-form-urlencoded", "name=Ann", 415, "we only accept JSON"},
		{"empty body", "application/json", "", 400, "a body is required"},
		{"malformed JSON", "application/json", `{"name": "Ann",`, 400, "unexpected end of JSON"},
		{"not an object", "application/json", `["Ann"]`, 400, "the body must be an object"},
		{"wrong type", "application/json", `{"name": 42, "email": "ann@example.com"}`, 400, "name must be a string"},
		{"unknown field", "application/json", `{"name":"Ann","email":"ann@example.com","admin":true}`, 400, "DisallowUnknownFields: clients can't sneak in extra fields"},
		{"two objects", "application/json", valid + valid, 400, "exactly one JSON object"},
		{"missing name", "application/json", `{"email":"ann@example.com"}`, 400, "name is required"},
		{"blank name", "application/json", `{"name":"   ","email":"ann@example.com"}`, 400, "name is required after trimming"},
		{"name too long", "application/json", `{"name":"` + strings.Repeat("a", 101) + `","email":"ann@example.com"}`, 400, "names are at most 100 characters"},
		{"missing email", "application/json", `{"name":"Ann"}`, 400, "email is required"},
		{"invalid email", "application/json", `{"name":"Ann","email":"not-an-email"}`, 400, "email must be an address"},
		{"display-name email", "application/json", `{"name":"Ann","email":"Ann <ann@example.com>"}`, 400, "only a bare address is allowed"},
		{"body too large", "application/json", `{"name":"` + strings.Repeat("a", 1<<20) + `","email":"ann@example.com"}`, 413, "bodies are limited to 1 MB with http.MaxBytesReader"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			store := &fakeStore{}
			rec := do(t, store, "POST", "/v1/signups", tt.contentType, tt.body)

			if rec.Code != tt.wantStatus {
				t.Errorf("status = %d, want %d (%s); body: %.200s", rec.Code, tt.wantStatus, tt.why, rec.Body)
			}
			checkErrorBody(t, rec)
			if store.calls != 0 {
				t.Errorf("the store was called for an invalid request; validate before storing")
			}
		})
	}
}

func TestCreateSignup_Duplicate(t *testing.T) {
	store := &fakeStore{err: ErrDuplicate}
	rec := do(t, store, "POST", "/v1/signups", "application/json", `{"name":"Ann","email":"ann@example.com"}`)
	if rec.Code != http.StatusConflict {
		t.Errorf("status = %d, want 409 when the store returns ErrDuplicate", rec.Code)
	}
	checkErrorBody(t, rec)
}

func TestCreateSignup_WrappedDuplicate(t *testing.T) {
	store := &fakeStore{err: errors.Join(errors.New("insert signups"), ErrDuplicate)}
	rec := do(t, store, "POST", "/v1/signups", "application/json", `{"name":"Ann","email":"ann@example.com"}`)
	if rec.Code != http.StatusConflict {
		t.Errorf("status = %d, want 409; stores wrap errors, so use errors.Is, not ==", rec.Code)
	}
}

func TestCreateSignup_StoreFailure(t *testing.T) {
	store := &fakeStore{err: errors.New("pq: password authentication failed for user signup_rw")}
	rec := do(t, store, "POST", "/v1/signups", "application/json", `{"name":"Ann","email":"ann@example.com"}`)
	if rec.Code != http.StatusInternalServerError {
		t.Errorf("status = %d, want 500", rec.Code)
	}
	checkErrorBody(t, rec)
	if strings.Contains(rec.Body.String(), "password") || strings.Contains(rec.Body.String(), "signup_rw") {
		t.Errorf("500 body %q leaks the internal error; log it, and send the client a generic message", rec.Body)
	}
}

func TestRouting(t *testing.T) {
	tests := []struct {
		method, path string
		want         int
	}{
		{"GET", "/v1/signups", http.StatusMethodNotAllowed},
		{"PUT", "/v1/signups", http.StatusMethodNotAllowed},
		{"POST", "/v1/other", http.StatusNotFound},
	}
	for _, tt := range tests {
		t.Run(tt.method+" "+tt.path, func(t *testing.T) {
			rec := do(t, &fakeStore{}, tt.method, tt.path, "application/json", `{}`)
			if rec.Code != tt.want {
				t.Errorf("status = %d, want %d", rec.Code, tt.want)
			}
		})
	}
}

// checkErrorBody asserts the response is {"message": "<something>"} JSON.
func checkErrorBody(t *testing.T, rec *httptest.ResponseRecorder) {
	t.Helper()
	if ct := rec.Header().Get("Content-Type"); ct != "application/json" {
		t.Errorf("error response Content-Type = %q, want application/json", ct)
	}
	var body struct {
		Message string `json:"message"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Errorf("error body is not JSON (%v): %.200s", err, rec.Body)
		return
	}
	if body.Message == "" {
		t.Errorf(`error body %.200s has no "message"; clients show this to the user`, rec.Body)
	}
}
