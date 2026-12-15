package shortener

import (
	"errors"
	"io"
)

// Link is one short link.
type Link struct {
	Code   string `json:"code"`
	URL    string `json:"url"`
	Visits int64  `json:"visits"`
}

var (
	// ErrNotFound means no link has the requested code.
	ErrNotFound = errors.New("link not found")
	// ErrCodeTaken means Create was asked to use a code that already exists.
	ErrCodeTaken = errors.New("code already taken")
	// ErrNoFreeCode means Shorten kept generating codes that were taken.
	ErrNoFreeCode = errors.New("could not find a free code")
)

// Store keeps links. Implementations must be safe for concurrent use.
type Store interface {
	// Create saves a new link. It returns ErrCodeTaken if code exists.
	Create(code, url string) error
	// Get returns the link for code, or ErrNotFound.
	Get(code string) (Link, error)
	// IncrementVisits adds one to the link's visit count, or returns ErrNotFound.
	IncrementVisits(code string) error
}

// MemoryStore is an in-memory Store. The zero value is not usable; call
// NewMemoryStore.
type MemoryStore struct {
	// TODO: a map from code to Link, and a mutex to guard it.
}

// Compile-time check that MemoryStore satisfies Store.
var _ Store = (*MemoryStore)(nil)

// NewMemoryStore returns an empty MemoryStore.
func NewMemoryStore() *MemoryStore {
	// TODO: initialise the map.
	return &MemoryStore{}
}

// Create implements Store.
func (s *MemoryStore) Create(code, url string) error {
	// TODO
	return errors.New("not implemented")
}

// Get implements Store.
func (s *MemoryStore) Get(code string) (Link, error) {
	// TODO
	return Link{}, errors.New("not implemented")
}

// IncrementVisits implements Store.
func (s *MemoryStore) IncrementVisits(code string) error {
	// TODO
	return errors.New("not implemented")
}

// Defaults used by Service when a field is zero.
const (
	DefaultCodeLength  = 7
	DefaultMaxAttempts = 5
)

// NewCode returns a random code of length characters from Alphabet, reading
// randomness from r.
//
// Each byte b becomes Alphabet[b%62], except bytes 248..255, which are
// skipped (see the README: this avoids "modulo bias"). If r runs out, return
// an error. length must be positive.
func NewCode(r io.Reader, length int) (string, error) {
	// TODO
	return "", errors.New("not implemented")
}

// Service creates short links.
type Service struct {
	Store       Store
	Rand        io.Reader // source of randomness; nil means crypto/rand.Reader
	CodeLength  int       // 0 means DefaultCodeLength
	MaxAttempts int       // 0 means DefaultMaxAttempts
}

// Shorten stores url under a new random code and returns the code. If a
// generated code is already taken it tries again, up to MaxAttempts times,
// then returns an error wrapping ErrNoFreeCode. It does not validate url.
func (s *Service) Shorten(url string) (string, error) {
	// TODO
	return "", errors.New("not implemented")
}
