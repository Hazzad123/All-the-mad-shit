package signup

import (
	"context"
	"errors"
	"sync"
	"time"
)

// ErrNotFound is returned when a record does not exist.
var ErrNotFound = errors.New("not found")

// ErrConditionFailed is returned when a conditional write's condition is false,
// like DynamoDB's ConditionalCheckFailedException. Nothing is written.
var ErrConditionFailed = errors.New("condition failed")

// KindProspect marks a challenge for someone who does not have an account yet.
const KindProspect = "prospect"

// Challenge is one emailed code waiting to be verified.
type Challenge struct {
	ID        string
	Kind      string // always KindProspect in this service
	Email     string
	CodeHash  string // hex HMAC-SHA256 of the code; never the code itself
	Attempts  int
	CreatedAt time.Time
	ExpiresAt time.Time
}

// RateLimit records when an email address may next be sent a code.
type RateLimit struct {
	Key           string // RateLimitKey(email), never the email itself
	NextAllowedAt time.Time
}

// Store is the persistence the service needs. Each method is a single atomic
// operation with DynamoDB-style conditions, so the service never has to
// read-then-write (which would race between concurrent requests).
type Store interface {
	// CreateChallenge stores c only if no challenge with c.ID exists
	// (attribute_not_exists(id)); otherwise it returns ErrConditionFailed.
	CreateChallenge(ctx context.Context, c Challenge) error

	// GetChallenge returns the challenge with this id, or ErrNotFound.
	GetChallenge(ctx context.Context, id string) (Challenge, error)

	// IncrementAttempts atomically adds one to Attempts if Attempts < max
	// and returns the updated challenge. It returns ErrNotFound if there is
	// no such challenge and ErrConditionFailed if Attempts >= max.
	IncrementAttempts(ctx context.Context, id string, max int) (Challenge, error)

	// DeleteChallenge removes the challenge only if it exists
	// (attribute_exists(id)); otherwise it returns ErrNotFound. Exactly one
	// of several concurrent deletes of the same id succeeds.
	DeleteChallenge(ctx context.Context, id string) error

	// PutRateLimit writes rl only if there is no record for rl.Key or the
	// existing record's NextAllowedAt is not after now. If the condition
	// fails it returns the existing record and ErrConditionFailed (like
	// ReturnValuesOnConditionCheckFailure=ALL_OLD).
	PutRateLimit(ctx context.Context, rl RateLimit, now time.Time) (RateLimit, error)

	// GetRateLimit returns the record for key, or ErrNotFound.
	GetRateLimit(ctx context.Context, key string) (RateLimit, error)
}

// MemoryStore is an in-memory Store, safe for concurrent use. One mutex makes
// every method atomic, which is exactly the guarantee a conditional write in
// DynamoDB gives you.
type MemoryStore struct {
	mu         sync.Mutex
	challenges map[string]Challenge
	rateLimits map[string]RateLimit
}

// NewMemoryStore returns an empty MemoryStore.
func NewMemoryStore() *MemoryStore {
	return &MemoryStore{
		challenges: make(map[string]Challenge),
		rateLimits: make(map[string]RateLimit),
	}
}

// CreateChallenge implements Store.
func (m *MemoryStore) CreateChallenge(_ context.Context, c Challenge) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if _, exists := m.challenges[c.ID]; exists {
		return ErrConditionFailed
	}
	m.challenges[c.ID] = c
	return nil
}

// GetChallenge implements Store.
func (m *MemoryStore) GetChallenge(_ context.Context, id string) (Challenge, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	c, ok := m.challenges[id]
	if !ok {
		return Challenge{}, ErrNotFound
	}
	return c, nil
}

// IncrementAttempts implements Store.
func (m *MemoryStore) IncrementAttempts(_ context.Context, id string, max int) (Challenge, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	c, ok := m.challenges[id]
	if !ok {
		return Challenge{}, ErrNotFound
	}
	if c.Attempts >= max {
		return Challenge{}, ErrConditionFailed
	}
	c.Attempts++
	m.challenges[id] = c // Challenge is a value: write the copy back.
	return c, nil
}

// DeleteChallenge implements Store.
func (m *MemoryStore) DeleteChallenge(_ context.Context, id string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if _, ok := m.challenges[id]; !ok {
		return ErrNotFound
	}
	delete(m.challenges, id)
	return nil
}

// PutRateLimit implements Store.
func (m *MemoryStore) PutRateLimit(_ context.Context, rl RateLimit, now time.Time) (RateLimit, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if existing, ok := m.rateLimits[rl.Key]; ok && existing.NextAllowedAt.After(now) {
		return existing, ErrConditionFailed
	}
	m.rateLimits[rl.Key] = rl
	return RateLimit{}, nil
}

// GetRateLimit implements Store.
func (m *MemoryStore) GetRateLimit(_ context.Context, key string) (RateLimit, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	rl, ok := m.rateLimits[key]
	if !ok {
		return RateLimit{}, ErrNotFound
	}
	return rl, nil
}
