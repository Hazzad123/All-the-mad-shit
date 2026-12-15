package jobs

import (
	"encoding/json"
	"net/http"
	"time"
)

// Stats is a snapshot of the queue.
type Stats struct {
	Queued        int     `json:"queued"`        // waiting to start
	Running       int     `json:"running"`       // being worked on now (including retry waits)
	Succeeded     int     `json:"succeeded"`     // finished successfully (all time)
	Failed        int     `json:"failed"`        // finished with an error (all time)
	Dead          int     `json:"dead"`          // in the dead letters right now
	AvgDurationMs float64 `json:"avgDurationMs"` // mean Result.Duration of finished jobs, in milliseconds
}

// counters live inside Queue and are guarded by Queue.mu.
type counters struct {
	queued, running, succeeded, failed int
	finished                           int
	totalDuration                      time.Duration
}

// Stats returns a consistent snapshot: all numbers are read under one lock,
// so (for example) a job is never counted as both running and succeeded.
func (q *Queue) Stats() Stats {
	q.mu.Lock()
	defer q.mu.Unlock()
	s := Stats{
		Queued:    q.stats.queued,
		Running:   q.stats.running,
		Succeeded: q.stats.succeeded,
		Failed:    q.stats.failed,
		Dead:      len(q.dead),
	}
	if q.stats.finished > 0 {
		avg := q.stats.totalDuration / time.Duration(q.stats.finished)
		s.AvgDurationMs = float64(avg) / float64(time.Millisecond)
	}
	return s
}

// StatsHandler serves Stats as JSON on GET (405 for other methods).
func (q *Queue) StatsHandler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			w.Header().Set("Allow", http.MethodGet)
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(q.Stats())
	})
}
