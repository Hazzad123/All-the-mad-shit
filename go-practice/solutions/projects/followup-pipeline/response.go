package pipeline

// M4: the endpoint the response web page calls when a patient taps their one-time link.

import (
	"crypto/subtle"
	"encoding/json"
	"errors"
	"net/http"
)

type responseRequest struct {
	Token    string `json:"token"`
	Response string `json:"response"`
}

var responseStatus = map[string]Status{
	"opt_in":          StatusOptedIn,
	"opt_out":         StatusOptedOut,
	"opt_out_forever": StatusOptedOutForever,
}

// ResponseHandler serves POST /v1/followups/{id}/response with a JSON body
// {"token": "...", "response": "opt_in" | "opt_out" | "opt_out_forever"}.
//
//	400 bad JSON, missing token, or an unknown response value
//	404 no such follow-up
//	403 the token doesn't match
//	410 the link has expired, or a response was already recorded
//	204 recorded (status updated, RespondedAt set)
//
// The update is conditional, so two taps at the same moment record exactly one response.
func ResponseHandler(store Store, clock Clock) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("POST /v1/followups/{id}/response", func(w http.ResponseWriter, r *http.Request) {
		var req responseRequest
		dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<16))
		dec.DisallowUnknownFields()
		if err := dec.Decode(&req); err != nil {
			writeError(w, http.StatusBadRequest, "invalid JSON body")
			return
		}
		newStatus, ok := responseStatus[req.Response]
		if req.Token == "" || !ok {
			writeError(w, http.StatusBadRequest, "token and a valid response are required")
			return
		}
		id := r.PathValue("id")
		current, err := store.Get(r.Context(), id)
		if errors.Is(err, ErrNotFound) {
			writeError(w, http.StatusNotFound, "not found")
			return
		}
		if err != nil {
			writeError(w, http.StatusInternalServerError, "something went wrong")
			return
		}
		hash := HashToken(req.Token)
		if subtle.ConstantTimeCompare([]byte(hash), []byte(current.TokenHash)) != 1 {
			writeError(w, http.StatusForbidden, "this link is not valid")
			return
		}
		now := clock()
		_, err = store.UpdateIf(r.Context(), id,
			func(cur FollowUp) bool { return cur.Status == StatusInvited && now.Before(cur.ExpiresAt) },
			func(cur *FollowUp) {
				cur.Status = newStatus
				cur.RespondedAt = now
			})
		if errors.Is(err, ErrConditionFailed) {
			writeError(w, http.StatusGone, "this link is no longer valid")
			return
		}
		if err != nil {
			writeError(w, http.StatusInternalServerError, "something went wrong")
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
	return mux
}
