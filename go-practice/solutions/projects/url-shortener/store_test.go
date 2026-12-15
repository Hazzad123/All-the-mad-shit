package shortener

import (
	"bytes"
	"errors"
	"fmt"
	"strings"
	"sync"
	"testing"
)

func TestM2_MemoryStoreCreateAndGet(t *testing.T) {
	s := NewMemoryStore()
	if err := s.Create("abc", "https://example.com"); err != nil {
		t.Fatalf("Create returned error: %v", err)
	}
	got, err := s.Get("abc")
	if err != nil {
		t.Fatalf("Get(abc) returned error: %v", err)
	}
	want := Link{Code: "abc", URL: "https://example.com", Visits: 0}
	if got != want {
		t.Errorf("Get(abc) = %+v, want %+v", got, want)
	}
}

func TestM2_MemoryStoreErrors(t *testing.T) {
	s := NewMemoryStore()
	if _, err := s.Get("nope"); !errors.Is(err, ErrNotFound) {
		t.Errorf("Get of a missing code: err = %v, want ErrNotFound", err)
	}
	if err := s.IncrementVisits("nope"); !errors.Is(err, ErrNotFound) {
		t.Errorf("IncrementVisits of a missing code: err = %v, want ErrNotFound", err)
	}
	if err := s.Create("abc", "https://one.example"); err != nil {
		t.Fatalf("first Create: %v", err)
	}
	err := s.Create("abc", "https://two.example")
	if !errors.Is(err, ErrCodeTaken) {
		t.Errorf("second Create with the same code: err = %v, want ErrCodeTaken", err)
	}
	got, _ := s.Get("abc")
	if got.URL != "https://one.example" {
		t.Errorf("after a failed Create the URL is %q; the original link must not be overwritten", got.URL)
	}
}

func TestM2_MemoryStoreConcurrentVisits(t *testing.T) {
	s := NewMemoryStore()
	if err := s.Create("abc", "https://example.com"); err != nil {
		t.Fatal(err)
	}
	var wg sync.WaitGroup
	for i := 0; i < 50; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for j := 0; j < 20; j++ {
				if err := s.IncrementVisits("abc"); err != nil {
					t.Error(err)
					return
				}
				if _, err := s.Get("abc"); err != nil {
					t.Error(err)
					return
				}
			}
		}()
	}
	wg.Wait()
	got, _ := s.Get("abc")
	if got.Visits != 1000 {
		t.Errorf("Visits = %d after 1000 concurrent increments; want 1000 (lost updates mean a missing lock)", got.Visits)
	}
}

func TestM2_NewCode(t *testing.T) {
	tests := []struct {
		name   string
		bytes  []byte
		length int
		want   string
	}{
		{"maps bytes to the alphabet", []byte{0, 1, 2, 10, 36, 61}, 6, "012Aaz"},
		{"wraps with modulo 62", []byte{62, 63, 124, 247}, 4, "010z"},
		{"skips bytes 248 and above", []byte{0, 248, 255, 1, 2, 3}, 4, "0123"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := NewCode(bytes.NewReader(tt.bytes), tt.length)
			if err != nil {
				t.Fatalf("NewCode returned error: %v", err)
			}
			if got != tt.want {
				t.Errorf("NewCode(%v, %d) = %q, want %q", tt.bytes, tt.length, got, tt.want)
			}
		})
	}
}

func TestM2_NewCodeErrors(t *testing.T) {
	if _, err := NewCode(bytes.NewReader([]byte{1, 2}), 5); err == nil {
		t.Error("NewCode with only 2 random bytes for a 5-char code returned no error; a short read must be reported, not padded")
	}
	if _, err := NewCode(bytes.NewReader([]byte{1, 2, 3}), 0); err == nil {
		t.Error("NewCode with length 0 returned no error")
	}
}

// failingStore fails every Create with a non-collision error.
type failingStore struct{ *MemoryStore }

func (failingStore) Create(code, url string) error { return errors.New("disk on fire") }

func TestM2_ServiceShorten(t *testing.T) {
	t.Run("stores the link under the generated code", func(t *testing.T) {
		store := NewMemoryStore()
		svc := &Service{Store: store, Rand: bytes.NewReader([]byte{10, 11, 12, 13}), CodeLength: 4}
		code, err := svc.Shorten("https://example.com/a")
		if err != nil {
			t.Fatalf("Shorten returned error: %v", err)
		}
		if code != "ABCD" {
			t.Errorf("code = %q, want %q (bytes 10,11,12,13)", code, "ABCD")
		}
		got, err := store.Get(code)
		if err != nil || got.URL != "https://example.com/a" {
			t.Errorf("store.Get(%q) = %+v, %v; want the URL to be saved", code, got, err)
		}
	})

	t.Run("retries on collision", func(t *testing.T) {
		store := NewMemoryStore()
		store.Create("AAA", "https://taken.example")
		// First code would be AAA (taken), second is BBB.
		svc := &Service{Store: store, Rand: bytes.NewReader([]byte{10, 10, 10, 11, 11, 11}), CodeLength: 3}
		code, err := svc.Shorten("https://example.com/b")
		if err != nil {
			t.Fatalf("Shorten returned error: %v", err)
		}
		if code != "BBB" {
			t.Errorf("code = %q, want %q: AAA was taken so Shorten should try again", code, "BBB")
		}
	})

	t.Run("gives up after MaxAttempts", func(t *testing.T) {
		store := NewMemoryStore()
		store.Create("AA", "https://taken.example")
		svc := &Service{Store: store, Rand: bytes.NewReader(bytes.Repeat([]byte{10}, 100)), CodeLength: 2, MaxAttempts: 3}
		_, err := svc.Shorten("https://example.com/c")
		if !errors.Is(err, ErrNoFreeCode) {
			t.Fatalf("err = %v, want ErrNoFreeCode when every attempt collides", err)
		}
		if !strings.Contains(err.Error(), "3") {
			t.Errorf("err = %q; mention how many attempts were made (3) to help whoever reads the logs", err)
		}
	})

	t.Run("does not retry other store errors", func(t *testing.T) {
		svc := &Service{Store: failingStore{NewMemoryStore()}, Rand: bytes.NewReader(bytes.Repeat([]byte{1}, 100)), CodeLength: 2}
		_, err := svc.Shorten("https://example.com/d")
		if err == nil || errors.Is(err, ErrNoFreeCode) {
			t.Errorf("err = %v; a store failure that isn't a collision should be returned straight away, not retried", err)
		}
	})

	t.Run("defaults", func(t *testing.T) {
		svc := &Service{Store: NewMemoryStore()} // real crypto/rand, default length
		seen := map[string]bool{}
		for i := 0; i < 20; i++ {
			code, err := svc.Shorten(fmt.Sprintf("https://example.com/%d", i))
			if err != nil {
				t.Fatalf("Shorten with defaults: %v", err)
			}
			if len(code) != DefaultCodeLength {
				t.Errorf("code %q has length %d, want DefaultCodeLength (%d)", code, len(code), DefaultCodeLength)
			}
			seen[code] = true
		}
		if len(seen) != 20 {
			t.Errorf("got %d distinct codes from 20 calls; random codes should (almost) never repeat", len(seen))
		}
	})
}
