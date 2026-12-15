package shortener

import (
	"encoding/json"
	"log"
	"net/http"
)

// MaxURLLength is the longest URL the API accepts.
const MaxURLLength = 2048

// ValidateURL checks that raw is an absolute http or https URL with a host
// and at most MaxURLLength characters. The error message is safe to show to
// the API caller.
func ValidateURL(raw string) error {
	// TODO: use net/url.Parse, then check Scheme and Host.
	return nil
}

// Request and response bodies. You can use these as they are.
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

// NewHandler returns the HTTP API:
//
//	POST /v1/links        {"url": "..."} -> 201 {"code", "shortUrl"}, or 400
//	GET  /{code}          -> 302 to the long URL (counts a visit), or 404
//	GET  /v1/links/{code} -> 200 {"code", "url", "visits"}, or 404
//
// baseURL (for example "https://jnpr.link") is used to build shortUrl.
func NewHandler(svc *Service, baseURL string) http.Handler {
	// TODO: build an http.ServeMux with Go 1.22 method patterns
	// ("POST /v1/links") and read wildcards with r.PathValue("code").
	return http.NotFoundHandler()
}

// writeJSON is a helper you can use: it sets Content-Type, writes the status
// and encodes v.
func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(v); err != nil {
		log.Printf("write response: %v", err)
	}
}
