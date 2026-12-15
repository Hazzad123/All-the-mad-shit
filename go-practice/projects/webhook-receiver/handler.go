package webhook

import (
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"time"
)

// HandlerConfig configures NewHandler.
type HandlerConfig struct {
	Secret       []byte        // the webhook signing secret from Pennypost's dashboard
	Queue        Queue         // where accepted events go
	Dedupe       Deduper       // optional: nil means no duplicate detection
	Clock        Clock         // default: real time
	Tolerance    time.Duration // default: DefaultTolerance
	MaxBodyBytes int64         // default: 1 MiB
	Logger       *slog.Logger  // default: discard
}

// Handler is the http.Handler Pennypost posts deliveries to. It does as
// little as possible before replying: verify, parse, dedupe, enqueue, 202.
//
//	202 {"status":"accepted"}   new event queued
//	200 {"status":"duplicate"}  already accepted; not queued again
//	400 {"error":...}           body isn't a valid event
//	401 {"error":...}           bad or missing signature
//	405                         not a POST (set an Allow: POST header)
//	413 {"error":...}           body larger than MaxBodyBytes
//	503 {"error":...}           couldn't queue it; Pennypost will retry
type Handler struct {
	cfg HandlerConfig
}

// NewHandler returns a Handler, filling in defaults.
func NewHandler(cfg HandlerConfig) *Handler {
	if cfg.Clock == nil {
		cfg.Clock = ClockFunc(time.Now)
	}
	if cfg.Tolerance == 0 {
		cfg.Tolerance = DefaultTolerance
	}
	if cfg.MaxBodyBytes == 0 {
		cfg.MaxBodyBytes = 1 << 20
	}
	if cfg.Logger == nil {
		cfg.Logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	}
	return &Handler{cfg: cfg}
}

// ServeHTTP implements http.Handler.
//
// M2: method check, read the raw body (with a size limit), VerifySignature,
// ParseEvent, Enqueue, 202.
// M3: between parsing and enqueueing, Claim the event id (if Dedupe is set);
// duplicates get 200. If Enqueue fails, Release the id.
func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	// TODO: implement (M2, M3).
	writeJSON(w, http.StatusNotImplemented, map[string]string{"error": "not implemented"})
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
