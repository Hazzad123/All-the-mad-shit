package webhook

import (
	"encoding/json"
	"errors"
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
// little as possible before replying, because Pennypost times out slow
// endpoints and retries them: verify, parse, dedupe, enqueue, 202.
//
//	202 {"status":"accepted"}   new event queued
//	200 {"status":"duplicate"}  already accepted; not queued again
//	400 {"error":...}           body isn't a valid event
//	401 {"error":...}           bad or missing signature
//	405                         not a POST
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
func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", http.MethodPost)
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}
	ctx := r.Context()
	log := h.cfg.Logger

	// Read the raw bytes: the signature covers the body exactly as sent,
	// so we must verify before (and separately from) decoding JSON.
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, h.cfg.MaxBodyBytes))
	if err != nil {
		var tooBig *http.MaxBytesError
		if errors.As(err, &tooBig) {
			writeJSON(w, http.StatusRequestEntityTooLarge, map[string]string{"error": "body too large"})
			return
		}
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "could not read body"})
		return
	}

	if err := VerifySignature(r.Header.Get(SignatureHeader), body, h.cfg.Secret, h.cfg.Clock.Now(), h.cfg.Tolerance); err != nil {
		// Log why; tell the caller nothing useful.
		log.WarnContext(ctx, "rejected webhook", "reason", err)
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid signature"})
		return
	}

	event, err := ParseEvent(body)
	if err != nil {
		log.WarnContext(ctx, "malformed webhook", "err", err)
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "malformed event"})
		return
	}

	if h.cfg.Dedupe != nil {
		first, err := h.cfg.Dedupe.Claim(ctx, event.ID)
		if err != nil {
			log.ErrorContext(ctx, "dedupe failed", "event_id", event.ID, "err", err)
			writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "try again later"})
			return
		}
		if !first {
			// Acknowledge with a 2xx, or Pennypost keeps redelivering.
			log.InfoContext(ctx, "duplicate webhook", "event_id", event.ID)
			writeJSON(w, http.StatusOK, map[string]string{"status": "duplicate"})
			return
		}
	}

	if err := h.cfg.Queue.Enqueue(ctx, event); err != nil {
		// We claimed the id but never queued the event: release it, or
		// Pennypost's retry would be wrongly dropped as a duplicate.
		if h.cfg.Dedupe != nil {
			if rerr := h.cfg.Dedupe.Release(ctx, event.ID); rerr != nil {
				log.ErrorContext(ctx, "dedupe release failed", "event_id", event.ID, "err", rerr)
			}
		}
		log.ErrorContext(ctx, "enqueue failed", "event_id", event.ID, "err", err)
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "try again later"})
		return
	}

	log.InfoContext(ctx, "webhook accepted", "event_id", event.ID, "type", event.Type)
	writeJSON(w, http.StatusAccepted, map[string]string{"status": "accepted"})
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
