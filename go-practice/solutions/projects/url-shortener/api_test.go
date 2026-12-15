package shortener

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// newTestAPI returns a handler whose first generated code is "ABCD", the
// second "EFGH", and so on.
func newTestAPI(t *testing.T) (http.Handler, *MemoryStore) {
	t.Helper()
	var seq []byte
	for b := byte(10); b < 248; b++ {
		seq = append(seq, b)
	}
	store := NewMemoryStore()
	svc := &Service{Store: store, Rand: bytes.NewReader(seq), CodeLength: 4}
	return NewHandler(svc, "https://jnpr.link/"), store
}

func do(t *testing.T, h http.Handler, method, target, body string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(method, target, strings.NewReader(body))
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestM3_ValidateURL(t *testing.T) {
	tests := []struct {
		url string
		ok  bool
	}{
		{"https://example.com", true},
		{"http://example.com/path?q=1#frag", true},
		{"HTTPS://EXAMPLE.COM", true},
		{"", false},
		{"   ", false},
		{"example.com", false},
		{"ftp://example.com/file", false},
		{"javascript:alert(1)", false},
		{"https://", false},
		{"https://" + strings.Repeat("a", 2100) + ".com", false},
		{"http://exa mple.com", false},
	}
	for _, tt := range tests {
		err := ValidateURL(tt.url)
		if tt.ok && err != nil {
			t.Errorf("ValidateURL(%q) = %v, want nil", tt.url, err)
		}
		if !tt.ok && err == nil {
			t.Errorf("ValidateURL(%q) = nil, want an error (only absolute http(s) URLs with a host are allowed)", tt.url)
		}
	}
}

func TestM3_CreateLink(t *testing.T) {
	h, store := newTestAPI(t)
	rec := do(t, h, "POST", "/v1/links", `{"url": "https://juniper.example/reports/42"}`)
	if rec.Code != http.StatusCreated {
		t.Fatalf("POST /v1/links status = %d, want 201; body: %s", rec.Code, rec.Body)
	}
	if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
		t.Errorf("Content-Type = %q, want application/json", ct)
	}
	var resp struct {
		Code     string `json:"code"`
		ShortURL string `json:"shortUrl"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("response is not JSON: %v; body: %s", err, rec.Body)
	}
	if resp.Code != "ABCD" {
		t.Errorf("code = %q, want ABCD", resp.Code)
	}
	if resp.ShortURL != "https://jnpr.link/ABCD" {
		t.Errorf("shortUrl = %q, want https://jnpr.link/ABCD (base URL + / + code, no double slash)", resp.ShortURL)
	}
	if l, err := store.Get("ABCD"); err != nil || l.URL != "https://juniper.example/reports/42" {
		t.Errorf("store.Get(ABCD) = %+v, %v; the link should be saved", l, err)
	}
}

func TestM3_CreateLinkBadRequests(t *testing.T) {
	tests := []struct {
		name string
		body string
	}{
		{"not JSON", `url=https://example.com`},
		{"empty body", ``},
		{"missing url", `{}`},
		{"not http", `{"url": "ftp://example.com"}`},
		{"no scheme", `{"url": "example.com"}`},
		{"url is a number", `{"url": 42}`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			h, _ := newTestAPI(t)
			rec := do(t, h, "POST", "/v1/links", tt.body)
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("status = %d, want 400 for body %q", rec.Code, tt.body)
			}
			var resp struct {
				Error string `json:"error"`
			}
			if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil || resp.Error == "" {
				t.Errorf(`body = %s; want JSON like {"error": "..."} telling the caller what was wrong`, rec.Body)
			}
		})
	}
}

func TestM3_Redirect(t *testing.T) {
	h, _ := newTestAPI(t)
	do(t, h, "POST", "/v1/links", `{"url": "https://juniper.example/a"}`)

	rec := do(t, h, "GET", "/ABCD", "")
	if rec.Code != http.StatusFound {
		t.Fatalf("GET /ABCD status = %d, want 302", rec.Code)
	}
	if loc := rec.Header().Get("Location"); loc != "https://juniper.example/a" {
		t.Errorf("Location = %q, want https://juniper.example/a", loc)
	}

	rec = do(t, h, "GET", "/nope", "")
	if rec.Code != http.StatusNotFound {
		t.Errorf("GET /nope status = %d, want 404 for an unknown code", rec.Code)
	}
}

func TestM3_LinkInfoCountsVisits(t *testing.T) {
	h, _ := newTestAPI(t)
	do(t, h, "POST", "/v1/links", `{"url": "https://juniper.example/a"}`)
	for i := 0; i < 3; i++ {
		do(t, h, "GET", "/ABCD", "")
	}

	rec := do(t, h, "GET", "/v1/links/ABCD", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /v1/links/ABCD status = %d, want 200; body: %s", rec.Code, rec.Body)
	}
	var got Link
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("response is not JSON: %v", err)
	}
	want := Link{Code: "ABCD", URL: "https://juniper.example/a", Visits: 3}
	if got != want {
		t.Errorf("GET /v1/links/ABCD = %+v, want %+v (3 redirects = 3 visits)", got, want)
	}

	// Looking at the stats must not count as a visit.
	rec = do(t, h, "GET", "/v1/links/ABCD", "")
	json.Unmarshal(rec.Body.Bytes(), &got)
	if got.Visits != 3 {
		t.Errorf("visits = %d after reading the stats twice; only redirects should count", got.Visits)
	}

	if rec := do(t, h, "GET", "/v1/links/nope", ""); rec.Code != http.StatusNotFound {
		t.Errorf("GET /v1/links/nope status = %d, want 404", rec.Code)
	}
}

func TestM3_MethodNotAllowed(t *testing.T) {
	h, _ := newTestAPI(t)
	rec := do(t, h, "DELETE", "/v1/links", "")
	if rec.Code != http.StatusMethodNotAllowed {
		t.Errorf("DELETE /v1/links status = %d, want 405 (use method patterns like \"POST /v1/links\")", rec.Code)
	}
}
