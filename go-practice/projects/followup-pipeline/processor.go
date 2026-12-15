package pipeline

// M2: the processor turns delivered events into follow-ups — once per patient per day, however many
// times an event is delivered.

import (
	"context"
	"errors"
)

// History answers "was this medicine supplied to this patient recently?" from previous deliveries
// (not counting the delivery being processed).
type History interface {
	SuppliedWithinMonths(ctx context.Context, patientID, vmpID string, months int) (bool, error)
}

// Processor creates follow-ups from delivered events.
type Processor struct {
	store    Store
	eligible map[string]bool // VMP IDs on the eligible-medicines list
	history  History
	clock    Clock
}

// NewProcessor returns a Processor. eligible lists the VMP IDs that qualify for a follow-up.
func NewProcessor(store Store, eligible []string, history History, clock Clock) *Processor {
	set := make(map[string]bool, len(eligible))
	for _, id := range eligible {
		set[id] = true
	}
	return &Processor{store: store, eligible: set, history: history, clock: clock}
}

// FollowUpID is the deterministic ID for a patient's follow-up on the (UTC) day of delivery, so
// duplicate events and several deliveries on one day map to the same record: "fu-<patient>-<YYYYMMDD>".
func FollowUpID(ev DeliveredEvent) string {
	// TODO: convert DeliveredAt to UTC before formatting the date.
	return ""
}

// Handle processes one event. It returns true if it created a new follow-up. An event with no medicine
// that is both eligible and new (not supplied in the last 6 months) creates nothing. A follow-up that
// already exists is not an error: duplicates are expected.
func (p *Processor) Handle(ctx context.Context, ev DeliveredEvent) (bool, error) {
	// TODO:
	//  - reject an event with no patient ID
	//  - keep VMP IDs that are eligible, not seen already in this event, and not supplied in 6 months
	//  - nothing left? return false, nil
	//  - Create a pending FollowUp with FollowUpID(ev); ErrConditionFailed means a duplicate: false, nil
	//  - wrap any other error with context (%w)
	return false, errors.New("not implemented")
}

// Drain receives up to max messages, handles each, and deletes the ones that succeeded. Messages that
// fail (bad JSON or a handler error) are left on the queue so they are retried, and eventually reach
// the dead-letter queue. It returns how many succeeded and failed.
func (p *Processor) Drain(ctx context.Context, q *Queue, max int) (ok, failed int) {
	// TODO: json.Unmarshal each body into a DeliveredEvent, call Handle, Delete on success.
	return 0, 0
}
