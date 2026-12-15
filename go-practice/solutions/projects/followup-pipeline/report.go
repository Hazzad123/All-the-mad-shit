package pipeline

// M5: the daily report for the pharmacy team, written to object storage and shared as a
// time-limited link instead of an email attachment.

import (
	"bytes"
	"context"
	"encoding/csv"
	"fmt"
	"sort"
	"strings"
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
func (r *Reporter) Run(ctx context.Context, day time.Time) (key, link string, err error) {
	start := time.Date(day.Year(), day.Month(), day.Day(), 0, 0, 0, 0, time.UTC)
	end := start.AddDate(0, 0, 1)
	all, err := r.Store.List(ctx)
	if err != nil {
		return "", "", fmt.Errorf("list follow-ups: %w", err)
	}
	var rows []FollowUp
	for _, f := range all {
		if f.Status == StatusOptedIn && !f.RespondedAt.Before(start) && f.RespondedAt.Before(end) {
			rows = append(rows, f)
		}
	}
	sort.Slice(rows, func(i, j int) bool {
		if !rows[i].RespondedAt.Equal(rows[j].RespondedAt) {
			return rows[i].RespondedAt.Before(rows[j].RespondedAt)
		}
		return rows[i].PatientID < rows[j].PatientID
	})

	var buf bytes.Buffer
	cw := csv.NewWriter(&buf)
	_ = cw.Write([]string{"patient_id", "email", "medicines", "opted_in_at"})
	for _, f := range rows {
		email, err := r.Profiles.Email(ctx, f.PatientID)
		if err != nil {
			return "", "", fmt.Errorf("get email for %s: %w", f.PatientID, err)
		}
		_ = cw.Write([]string{f.PatientID, email, strings.Join(f.VMPIDs, ";"), f.RespondedAt.UTC().Format(time.RFC3339)})
	}
	cw.Flush()
	if err := cw.Error(); err != nil {
		return "", "", fmt.Errorf("write csv: %w", err)
	}

	key = "reports/" + start.Format("2006/01/02") + "/report.csv"
	if err := r.Objects.Put(ctx, key, buf.Bytes()); err != nil {
		return "", "", fmt.Errorf("store report: %w", err)
	}
	link, err = r.Links.Link(ctx, key, r.LinkTTL)
	if err != nil {
		return "", "", fmt.Errorf("link report: %w", err)
	}
	return key, link, nil
}
