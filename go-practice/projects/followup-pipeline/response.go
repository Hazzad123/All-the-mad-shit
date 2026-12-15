package pipeline

// M4: the endpoint the response web page calls when a patient taps their one-time link.

import "net/http"

type responseRequest struct {
	Token    string `json:"token"`
	Response string `json:"response"`
}

// responseStatus maps the allowed response values to the status they record.
var responseStatus = map[string]Status{
	"opt_in":          StatusOptedIn,
	"opt_out":         StatusOptedOut,
	"opt_out_forever": StatusOptedOutForever,
}

// ResponseHandler serves POST /v1/followups/{id}/response with a JSON body
// {"token": "...", "response": "opt_in" | "opt_out" | "opt_out_forever"}.
//
//	400 bad JSON (including unknown fields), missing token, or an unknown response value
//	404 no such follow-up
//	403 the token doesn't match (compare hashes in constant time)
//	410 the link has expired (now at or after ExpiresAt), or a response was already recorded
//	204 recorded (status updated, RespondedAt set)
//
// Errors use writeError, so the body is {"message": "..."}. The update must be conditional, so two taps
// at the same moment record exactly one response.
func ResponseHandler(store Store, clock Clock) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("POST /v1/followups/{id}/response", func(w http.ResponseWriter, r *http.Request) {
		// TODO: decode (MaxBytesReader + DisallowUnknownFields), validate, Get, compare the token hash
		// with crypto/subtle, then UpdateIf(status == invited && now before ExpiresAt).
		writeError(w, http.StatusNotImplemented, "not implemented")
	})
	return mux
}
