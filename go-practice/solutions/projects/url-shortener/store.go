package shortener

import (
	"crypto/rand"
	"errors"
	"fmt"
	"io"
	"sync"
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
	mu    sync.RWMutex
	links map[string]Link
}

// Compile-time check that MemoryStore satisfies Store.
var _ Store = (*MemoryStore)(nil)

// NewMemoryStore returns an empty MemoryStore.
func NewMemoryStore() *MemoryStore {
	return &MemoryStore{links: make(map[string]Link)}
}

// Create implements Store.
func (s *MemoryStore) Create(code, url string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	// Check and insert under the same lock, otherwise two requests could
	// both see "free" and the second would overwrite the first.
	if _, ok := s.links[code]; ok {
		return fmt.Errorf("%w: %q", ErrCodeTaken, code)
	}
	s.links[code] = Link{Code: code, URL: url}
	return nil
}

// Get implements Store.
func (s *MemoryStore) Get(code string) (Link, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	l, ok := s.links[code]
	if !ok {
		return Link{}, ErrNotFound
	}
	return l, nil
}

// IncrementVisits implements Store.
func (s *MemoryStore) IncrementVisits(code string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	l, ok := s.links[code]
	if !ok {
		return ErrNotFound
	}
	l.Visits++
	s.links[code] = l // l is a copy: write it back
	return nil
}

// Defaults used by Service when a field is zero.
const (
	DefaultCodeLength  = 7
	DefaultMaxAttempts = 5
)

// NewCode returns a random code of length characters from Alphabet, reading
// randomness from r.
//
// Bytes 248..255 are skipped: 248 is the largest multiple of 62 that fits in
// a byte, so b%62 over 0..247 gives every character exactly the same chance
// (no "modulo bias").
func NewCode(r io.Reader, length int) (string, error) {
	if length <= 0 {
		return "", fmt.Errorf("code length must be positive, got %d", length)
	}
	code := make([]byte, 0, length)
	buf := make([]byte, length)
	for len(code) < length {
		need := length - len(code)
		if _, err := io.ReadFull(r, buf[:need]); err != nil {
			return "", fmt.Errorf("reading randomness: %w", err)
		}
		for _, b := range buf[:need] {
			if b < 248 {
				code = append(code, Alphabet[b%62])
			}
		}
	}
	return string(code), nil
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
	r := s.Rand
	if r == nil {
		r = rand.Reader
	}
	length := s.CodeLength
	if length == 0 {
		length = DefaultCodeLength
	}
	attempts := s.MaxAttempts
	if attempts == 0 {
		attempts = DefaultMaxAttempts
	}

	for i := 0; i < attempts; i++ {
		code, err := NewCode(r, length)
		if err != nil {
			return "", err
		}
		err = s.Store.Create(code, url)
		if err == nil {
			return code, nil
		}
		// Only a collision is worth retrying; anything else (disk full,
		// database down) should reach the caller straight away.
		if !errors.Is(err, ErrCodeTaken) {
			return "", fmt.Errorf("saving link: %w", err)
		}
	}
	return "", fmt.Errorf("%w after %d attempts", ErrNoFreeCode, attempts)
}
