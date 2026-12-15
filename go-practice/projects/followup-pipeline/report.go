package pipeline

// M5: the daily report for the pharmacy team, written to object storage and shared as a
// time-limited link instead of an email attachment.

import (
	"context"
	"errors"
	"time"
)

// ObjectStore stores files, like an S3 bucket.
type ObjectStore interface {
	Put(ctx context.Context, key string, body []byte) error
}

// Linker creates a time-limited link to a stored file, like an S3 presigned URL.
type Linker interface {
	Link(ctx context.Context, key string, ttl time.Duration) (string, error)
}

// Reporter builds the daily opt-in report.
type Reporter struct {
	Store    Store
	Profiles Profiles
	Objects  ObjectStore
	Links    Linker
	LinkTTL  time.Duration
}

// Run writes the report for one UTC day and returns its key and a link to it.
//
// The report lists follow-ups with status opted_in whose RespondedAt falls on that UTC day, as CSV with
// the header patient_id,email,medicines,opted_in_at. medicines is the VMP IDs joined with ";", and
// opted_in_at is RFC 3339 in UTC. Rows are sorted by opted_in_at, then patient_id. The key is
// reports/YYYY/MM/DD/report.csv. A day with no opt-ins still gets a report with just the header.
// If any email lookup fails, return an error and store nothing.
func (r *Reporter) Run(ctx context.Context, day time.Time) (key, link string, err error) {
	// TODO: use encoding/csv (it handles commas and quotes for you), then Objects.Put and Links.Link.
	return "", "", errors.New("not implemented")
}
