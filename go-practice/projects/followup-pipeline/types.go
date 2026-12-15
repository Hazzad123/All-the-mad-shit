// Package pipeline is a medicine follow-up service built as an event-driven pipeline:
// delivered events → a queue with retries and a dead-letter queue → an idempotent processor →
// a claim-then-send email sender with one-time links → a response endpoint → a daily report.
//
// This file is provided complete: the shared types every milestone uses.
package pipeline

import "time"

// Clock returns the current time. Inject a fake in tests so time-based rules are deterministic.
type Clock func() time.Time

// DeliveredEvent is published when an order reaches a patient. It carries IDs and medicine codes only:
// no names or contact details (those belong to the customer profile service).
type DeliveredEvent struct {
	EventID     string    `json:"eventId"`
	PatientID   string    `json:"patientId"`
	VMPIDs      []string  `json:"vmpIds"`
	DeliveredAt time.Time `json:"deliveredAt"`
}

// Status is where a follow-up is in its life.
type Status string

const (
	StatusPending         Status = "pending"           // created by the processor, not invited yet
	StatusSending         Status = "sending"           // claimed by a sender run
	StatusInvited         Status = "invited"           // email sent, waiting for a response
	StatusOptedIn         Status = "opted_in"          // patient agreed to be contacted
	StatusOptedOut        Status = "opted_out"         // patient declined this time
	StatusOptedOutForever Status = "opted_out_forever" // patient never wants these invitations
)

// FollowUp is the record the service owns: one per patient per delivery day.
type FollowUp struct {
	ID          string
	PatientID   string
	VMPIDs      []string
	Status      Status
	TokenHash   string    // SHA-256 (hex) of the one-time link token. Never store the token itself.
	CreatedAt   time.Time // when the processor created it
	InvitedAt   time.Time // when the invitation email was sent
	ExpiresAt   time.Time // when the one-time link stops working
	RespondedAt time.Time // when the patient responded
}
