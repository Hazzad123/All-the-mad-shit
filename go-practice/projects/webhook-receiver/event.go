// Package webhook receives Pennypost webhooks: it verifies each delivery,
// acknowledges it fast, drops duplicates, and processes events in the
// background with retries and a dead-letter store.
package webhook

import (
	"encoding/json"
	"errors"
	"time"
)

// Clock tells the receiver what time it is. Tests pass a fake one.
type Clock interface {
	Now() time.Time
}

// ClockFunc adapts a plain function to the Clock interface.
type ClockFunc func() time.Time

// Now implements Clock.
func (f ClockFunc) Now() time.Time { return f() }

// Event is Pennypost's event envelope. Data is kept raw: each handler
// decodes the shape it expects for its event type.
type Event struct {
	ID      string          `json:"id"`
	Type    string          `json:"type"`
	Created int64           `json:"created"` // Unix seconds
	Data    json.RawMessage `json:"data"`
}

// ErrMalformedEvent is wrapped by every error ParseEvent returns.
var ErrMalformedEvent = errors.New("malformed event")

// ParseEvent decodes a delivery body. The body must be a JSON object with a
// non-empty "id" and "type"; otherwise return an error wrapping
// ErrMalformedEvent.
func ParseEvent(body []byte) (Event, error) {
	// TODO: implement (M2).
	return Event{}, errors.New("not implemented")
}
