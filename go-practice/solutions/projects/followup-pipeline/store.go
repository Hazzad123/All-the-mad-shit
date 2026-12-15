package pipeline

// This file is provided complete: an in-memory store with the same conditional-write semantics
// as DynamoDB, so every milestone can rely on "only if" updates being atomic.

import (
	"context"
	"errors"
	"sort"
	"sync"
)

var (
	// ErrNotFound is returned when no follow-up has the given ID.
	ErrNotFound = errors.New("follow-up not found")
	// ErrConditionFailed is returned when a conditional write's condition does not hold
	// (like DynamoDB's ConditionalCheckFailedException).
	ErrConditionFailed = errors.New("condition failed")
)

// Store is the follow-up table.
type Store interface {
	// Create inserts f only if no follow-up with f.ID exists; otherwise ErrConditionFailed.
	Create(ctx context.Context, f FollowUp) error
	// Get returns the follow-up with this ID, or ErrNotFound.
	Get(ctx context.Context, id string) (FollowUp, error)
	// UpdateIf atomically applies change to the follow-up if cond(current) is true and returns the new
	// value. ErrNotFound if it doesn't exist; ErrConditionFailed (with the current value) if cond is false.
	UpdateIf(ctx context.Context, id string, cond func(FollowUp) bool, change func(*FollowUp)) (FollowUp, error)
	// List returns every follow-up, sorted by ID.
	List(ctx context.Context) ([]FollowUp, error)
}

// MemoryStore is a Store kept in memory. Safe for concurrent use.
type MemoryStore struct {
	mu    sync.Mutex
	items map[string]FollowUp
}

// NewMemoryStore returns an empty MemoryStore.
func NewMemoryStore() *MemoryStore { return &MemoryStore{items: map[string]FollowUp{}} }

func clone(f FollowUp) FollowUp {
	f.VMPIDs = append([]string(nil), f.VMPIDs...)
	return f
}

func (s *MemoryStore) Create(_ context.Context, f FollowUp) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.items[f.ID]; ok {
		return ErrConditionFailed
	}
	s.items[f.ID] = clone(f)
	return nil
}

func (s *MemoryStore) Get(_ context.Context, id string) (FollowUp, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	f, ok := s.items[id]
	if !ok {
		return FollowUp{}, ErrNotFound
	}
	return clone(f), nil
}

func (s *MemoryStore) UpdateIf(_ context.Context, id string, cond func(FollowUp) bool, change func(*FollowUp)) (FollowUp, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	f, ok := s.items[id]
	if !ok {
		return FollowUp{}, ErrNotFound
	}
	if !cond(clone(f)) {
		return clone(f), ErrConditionFailed
	}
	change(&f)
	s.items[id] = clone(f)
	return clone(f), nil
}

func (s *MemoryStore) List(_ context.Context) ([]FollowUp, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make([]FollowUp, 0, len(s.items))
	for _, f := range s.items {
		out = append(out, clone(f))
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ID < out[j].ID })
	return out, nil
}
