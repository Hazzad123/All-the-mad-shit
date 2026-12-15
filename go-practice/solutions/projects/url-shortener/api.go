package shortener

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"net/url"
	"strings"
)

// MaxURLLength is the longest URL the API accepts.
const MaxURLLength = 2048

// ValidateURL checks that raw is an absolute http or https URL with a host.
// The error message is safe to show to the API caller.
func ValidateURL(raw string) error {
	if strings.TrimSpace(raw) == "" {
		return errors.New("url is required")
	}
	if len(raw) > MaxURLLength {
		return errors.New("url is too long (max 2048 characters)")
	}
	u, err := url.Parse(raw)
	if err != nil {
		return errors.New("url is not a valid URL")
	}
	// url.Parse lower-cases the scheme, so "HTTPS://" is fine.
	if u.Scheme != "http" && u.Scheme != "https" {
		return errors.New("url must start with http:// or https://")
	}
	if u.Host == "" {
		return errors.New("url must include a host, like https://example.com")
	}
	return nil
}

type createRequest struct {
	URL string `json:"url"`
}

type createResponse struct {
	Code     string `json:"code"`
	ShortURL string `json:"shortUrl"`
}

type errorResponse struct {
	Error string `json:"error"`
}

type api struct {
	svc     *Service
	baseURL string
}

// NewHandler returns the HTTP API:
//
//	POST /v1/links        {"url": "..."} -> 201 {"code", "shortUrl"}, or 400
//	GET  /{code}          -> 302 to the long URL (counts a visit), or 404
//	GET  /v1/links/{code} -> 200 {"code", "url", "visits"}, or 404
//
// baseURL (for example "https://jnpr.link") is used to build shortUrl.
func NewHandler(svc *Service, baseURL string) http.Handler {
	a := &api{svc: svc, baseURL: strings.TrimRight(baseURL, "/")}
	mux := http.NewServeMux()
	// Go 1.22 patterns: method + path, with {name} wildcards read by
	// r.PathValue. "/{code}" only matches a single path segment, so it does
	// not clash with "/v1/links/{code}".
	mux.HandleFunc("POST /v1/links", a.create)
	mux.HandleFunc("GET /v1/links/{code}", a.info)
	mux.HandleFunc("GET /{code}", a.redirect)
	return mux
}

func (a *api) create(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	var req createRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, errorResponse{`request body must be JSON like {"url": "https://example.com"}`})
		return
	}
	if err := ValidateURL(req.URL); err != nil {
		writeJSON(w, http.StatusBadRequest, errorResponse{err.Error()})
		return
	}
	code, err := a.svc.Shorten(req.URL)
	if err != nil {
		// Log the detail for us; give the caller a generic message.
		log.Printf("shorten %q: %v", req.URL, err)
		writeJSON(w, http.StatusInternalServerError, errorResponse{"could not create link"})
		return
	}
	writeJSON(w, http.StatusCreated, createResponse{Code: code, ShortURL: a.baseURL + "/" + code})
}

func (a *api) redirect(w http.ResponseWriter, r *http.Request) {
	code := r.PathValue("code")
	link, err := a.svc.Store.Get(code)
	if err != nil {
		a.lookupError(w, code, err)
		return
	}
	if err := a.svc.Store.IncrementVisits(code); err != nil {
		// A missed visit count shouldn't stop the user getting where
		// they're going, so log it and redirect anyway.
		log.Printf("count visit %q: %v", code, err)
	}
	http.Redirect(w, r, link.URL, http.StatusFound)
}

func (a *api) info(w http.ResponseWriter, r *http.Request) {
	code := r.PathValue("code")
	link, err := a.svc.Store.Get(code)
	if err != nil {
		a.lookupError(w, code, err)
		return
	}
	writeJSON(w, http.StatusOK, link)
}

func (a *api) lookupError(w http.ResponseWriter, code string, err error) {
	if errors.Is(err, ErrNotFound) {
		writeJSON(w, http.StatusNotFound, errorResponse{"no link with code " + code})
		return
	}
	log.Printf("get %q: %v", code, err)
	writeJSON(w, http.StatusInternalServerError, errorResponse{"could not look up link"})
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(v); err != nil {
		log.Printf("write response: %v", err)
	}
}
