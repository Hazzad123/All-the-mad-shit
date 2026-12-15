// A small local orders API for the curl & jq drill. Run it from go-practice/ with:
//
//	go run ./drills/02-curl-jq/server
//
// It listens on http://localhost:8080 and keeps everything in memory.
package main

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strings"
	"sync"
	"time"
)

const devToken = "dev-token-123"

type item struct {
	VMPID    string `json:"vmpId"`
	Quantity int    `json:"quantity"`
}

type order struct {
	ID        string    `json:"id"`
	PatientID string    `json:"patientId"`
	Status    string    `json:"status"`
	Total     int       `json:"total"` // pence
	Items     []item    `json:"items"`
	CreatedAt time.Time `json:"createdAt"`
}

type server struct {
	mu     sync.Mutex
	orders []order
	nextID int
	reqID  int
}

func newServer() *server {
	day := time.Date(2027, 1, 5, 9, 0, 0, 0, time.UTC)
	statuses := []string{"delivered", "dispatched", "delivered", "pending", "delivered", "cancelled",
		"delivered", "dispatched", "pending", "delivered", "delivered", "dispatched"}
	totals := []int{1299, 450, 2399, 875, 650, 1999, 3150, 720, 999, 1840, 560, 1275}
	s := &server{}
	for i, st := range statuses {
		s.orders = append(s.orders, order{
			ID: fmt.Sprintf("ord_%d", i+1), PatientID: fmt.Sprintf("pat_%d", (i%5)+1), Status: st, Total: totals[i],
			Items:     []item{{VMPID: "vmp-amlo", Quantity: 28}},
			CreatedAt: day.Add(time.Duration(i) * 47 * time.Minute),
		})
	}
	s.nextID = len(s.orders) + 1
	return s
}

func (s *server) writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func (s *server) fail(w http.ResponseWriter, status int, msg string) {
	s.writeJSON(w, status, map[string]string{"message": msg})
}

// withRequestID adds an X-Request-Id header to every response, like real services do.
func (s *server) withRequestID(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		s.mu.Lock()
		s.reqID++
		id := fmt.Sprintf("req_%06d", s.reqID)
		s.mu.Unlock()
		w.Header().Set("X-Request-Id", id)
		next.ServeHTTP(w, r)
	})
}

func (s *server) health(w http.ResponseWriter, _ *http.Request) {
	s.writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (s *server) list(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	defer s.mu.Unlock()
	want := r.URL.Query().Get("status")
	out := []order{}
	for _, o := range s.orders {
		if want == "" || o.Status == want {
			out = append(out, o)
		}
	}
	s.writeJSON(w, http.StatusOK, map[string]any{"items": out, "count": len(out)})
}

func (s *server) get(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, o := range s.orders {
		if o.ID == r.PathValue("id") {
			s.writeJSON(w, http.StatusOK, o)
			return
		}
	}
	s.fail(w, http.StatusNotFound, "order not found")
}

func (s *server) create(w http.ResponseWriter, r *http.Request) {
	if r.Header.Get("Authorization") != "Bearer "+devToken {
		s.fail(w, http.StatusUnauthorized, "missing or invalid bearer token")
		return
	}
	if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
		s.fail(w, http.StatusUnsupportedMediaType, "Content-Type must be application/json")
		return
	}
	var req struct {
		PatientID string `json:"patientId"`
		Items     []item `json:"items"`
	}
	dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<16))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&req); err != nil {
		s.fail(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	if req.PatientID == "" || len(req.Items) == 0 {
		s.fail(w, http.StatusBadRequest, "patientId and at least one item are required")
		return
	}
	s.mu.Lock()
	o := order{ID: fmt.Sprintf("ord_%d", s.nextID), PatientID: req.PatientID, Status: "pending", Items: req.Items,
		CreatedAt: time.Now().UTC().Truncate(time.Second)}
	s.nextID++
	s.orders = append(s.orders, o)
	s.mu.Unlock()
	w.Header().Set("Location", "/v1/orders/"+o.ID)
	s.writeJSON(w, http.StatusCreated, o)
}

func main() {
	s := newServer()
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", s.health)
	mux.HandleFunc("GET /v1/orders", s.list)
	mux.HandleFunc("GET /v1/orders/{id}", s.get)
	mux.HandleFunc("POST /v1/orders", s.create)
	addr := "localhost:8080"
	log.Printf("orders drill API on http://%s (token: %s)", addr, devToken)
	log.Fatal(http.ListenAndServe(addr, s.withRequestID(mux)))
}
