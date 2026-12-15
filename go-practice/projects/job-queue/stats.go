package jobs

import "net/http"

// Stats is a snapshot of the queue.
type Stats struct {
	Queued        int     `json:"queued"`        // waiting to start
	Running       int     `json:"running"`       // being worked on now (including retry waits)
	Succeeded     int     `json:"succeeded"`     // finished successfully (all time)
	Failed        int     `json:"failed"`        // finished with an error (all time)
	Dead          int     `json:"dead"`          // in the dead letters right now
	AvgDurationMs float64 `json:"avgDurationMs"` // mean Result.Duration of finished jobs, in milliseconds
}

// Stats returns a consistent snapshot: at every moment
// Queued + Running + Succeeded + Failed equals the number of jobs
// successfully submitted (requeues count as submissions).
func (q *Queue) Stats() Stats {
	// TODO
	return Stats{}
}

// StatsHandler serves Stats as JSON on GET (405 for other methods).
func (q *Queue) StatsHandler() http.Handler {
	// TODO
	return http.NotFoundHandler()
}
