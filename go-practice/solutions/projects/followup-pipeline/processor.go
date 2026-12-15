package pipeline

// M2: the processor turns delivered events into follow-ups — once per patient per day, however many
// times an event is delivered.

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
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
// duplicate events and several deliveries on one day map to the same record.
func FollowUpID(ev DeliveredEvent) string {
	return "fu-" + ev.PatientID + "-" + ev.DeliveredAt.UTC().Format("20060102")
}

// Handle processes one event. It returns true if it created a new follow-up. An event with no medicine
// that is both eligible and new (not supplied in the last 6 months) creates nothing. A follow-up that
// already exists is not an error: duplicates are expected.
func (p *Processor) Handle(ctx context.Context, ev DeliveredEvent) (bool, error) {
	if ev.PatientID == "" {
		return false, errors.New("event has no patient ID")
	}
	var meds []string
	seen := map[string]bool{}
	for _, vmp := range ev.VMPIDs {
		if !p.eligible[vmp] || seen[vmp] {
			continue
		}
		seen[vmp] = true
		recent, err := p.history.SuppliedWithinMonths(ctx, ev.PatientID, vmp, 6)
		if err != nil {
			return false, fmt.Errorf("check history for %s: %w", vmp, err)
		}
		if !recent {
			meds = append(meds, vmp)
		}
	}
	if len(meds) == 0 {
		return false, nil
	}
	err := p.store.Create(ctx, FollowUp{
		ID: FollowUpID(ev), PatientID: ev.PatientID, VMPIDs: meds, Status: StatusPending, CreatedAt: p.clock(),
	})
	if errors.Is(err, ErrConditionFailed) {
		return false, nil // already created by an earlier copy of this event: success
	}
	if err != nil {
		return false, fmt.Errorf("create follow-up: %w", err)
	}
	return true, nil
}

// Drain receives up to max messages, handles each, and deletes the ones that succeeded. Messages that
// fail (bad JSON or a handler error) are left on the queue so they are retried, and eventually reach
// the dead-letter queue. It returns how many succeeded and failed.
func (p *Processor) Drain(ctx context.Context, q *Queue, max int) (ok, failed int) {
	for _, msg := range q.Receive(max) {
		var ev DeliveredEvent
		if err := json.Unmarshal(msg.Body, &ev); err != nil {
			failed++
			continue
		}
		if _, err := p.Handle(ctx, ev); err != nil {
			failed++
			continue
		}
		q.Delete(msg.ID)
		ok++
	}
	return ok, failed
}
