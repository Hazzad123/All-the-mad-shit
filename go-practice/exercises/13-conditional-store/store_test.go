package conditionalstore

import (
	"errors"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

var t0 = time.Date(2026, 2, 3, 10, 0, 0, 0, time.UTC)

func challenge(key string) Item {
	return Item{
		Key:       key,
		Data:      map[string]string{"email": "ann@example.com", "code_hash": "5bca4f06"},
		ExpiresAt: t0.Add(15 * time.Minute),
	}
}

func mustPut(t *testing.T, s *Store, it Item) {
	t.Helper()
	if err := s.PutIfAbsent(it); err != nil {
		t.Fatalf("setup: PutIfAbsent(%q) = %v; PutIfAbsent must work before this test can run", it.Key, err)
	}
}

func TestPutIfAbsent(t *testing.T) {
	s := New()

	if err := s.PutIfAbsent(challenge("ch_1")); err != nil {
		t.Fatalf("first PutIfAbsent = %v, want nil", err)
	}
	got, err := s.Get("ch_1", t0)
	if err != nil {
		t.Fatalf("Get after PutIfAbsent = %v", err)
	}
	if got.Data["email"] != "ann@example.com" || got.Version != 1 {
		t.Errorf("stored item = %+v, want the same data with Version 1", got)
	}

	second := challenge("ch_1")
	second.Data["email"] = "mallory@example.com"
	err = s.PutIfAbsent(second)
	if !errors.Is(err, ErrConditionFailed) {
		t.Errorf("second PutIfAbsent with the same key = %v, want ErrConditionFailed", err)
	}
	got, _ = s.Get("ch_1", t0)
	if got.Data["email"] != "ann@example.com" {
		t.Errorf("a failed PutIfAbsent overwrote the item: email is now %q", got.Data["email"])
	}
}

func TestGet(t *testing.T) {
	s := New()
	mustPut(t, s, challenge("ch_1"))
	forever := challenge("ch_forever")
	forever.ExpiresAt = time.Time{}
	mustPut(t, s, forever)

	tests := []struct {
		name    string
		key     string
		now     time.Time
		wantErr error
	}{
		{"present", "ch_1", t0, nil},
		{"one second before expiry", "ch_1", t0.Add(15*time.Minute - time.Second), nil},
		{"exactly at expiry", "ch_1", t0.Add(15 * time.Minute), ErrNotFound},
		{"after expiry", "ch_1", t0.Add(time.Hour), ErrNotFound},
		{"never expires", "ch_forever", t0.Add(24 * 365 * time.Hour), nil},
		{"missing key", "ch_nope", t0, ErrNotFound},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := s.Get(tt.key, tt.now)
			if tt.wantErr == nil && err != nil {
				t.Errorf("Get(%q) = %v, want nil", tt.key, err)
			}
			if tt.wantErr != nil && !errors.Is(err, tt.wantErr) {
				t.Errorf("Get(%q) = %v, want %v (expired items count as missing)", tt.key, err, tt.wantErr)
			}
		})
	}
}

func TestCopiesAreIndependent(t *testing.T) {
	s := New()
	it := challenge("ch_1")
	mustPut(t, s, it)

	it.Data["email"] = "changed-after-put@example.com"
	got, _ := s.Get("ch_1", t0)
	if got.Data["email"] != "ann@example.com" {
		t.Errorf("changing the caller's map after PutIfAbsent changed the stored item; store a copy (maps.Clone)")
	}

	got.Data["email"] = "changed-after-get@example.com"
	again, _ := s.Get("ch_1", t0)
	if again.Data["email"] != "ann@example.com" {
		t.Errorf("changing the map returned by Get changed the stored item; return a copy")
	}
}

func TestIncrementIfBelow(t *testing.T) {
	s := New()
	mustPut(t, s, challenge("ch_1"))

	for want := 1; want <= 3; want++ {
		got, err := s.IncrementIfBelow("ch_1", "attempts", 3)
		if err != nil || got != want {
			t.Fatalf("increment #%d = (%d, %v), want (%d, nil)", want, got, err, want)
		}
	}
	if _, err := s.IncrementIfBelow("ch_1", "attempts", 3); !errors.Is(err, ErrConditionFailed) {
		t.Errorf("4th increment with max 3 = %v, want ErrConditionFailed", err)
	}

	it, _ := s.Get("ch_1", t0)
	if it.Counters["attempts"] != 3 {
		t.Errorf("attempts = %d after a refused increment, want 3", it.Counters["attempts"])
	}
	if it.Version != 4 {
		t.Errorf("Version = %d, want 4 (1 from the put, +1 per successful increment)", it.Version)
	}

	if got, err := s.IncrementIfBelow("ch_1", "resends", 5); err != nil || got != 1 {
		t.Errorf("a different counter = (%d, %v), want (1, nil); counters are independent", got, err)
	}
	if _, err := s.IncrementIfBelow("ch_nope", "attempts", 3); !errors.Is(err, ErrNotFound) {
		t.Errorf("increment on a missing key = %v, want ErrNotFound", err)
	}
	if _, err := s.IncrementIfBelow("ch_1", "never", 0); !errors.Is(err, ErrConditionFailed) {
		t.Errorf("increment with max 0 = %v, want ErrConditionFailed (0 is not below 0)", err)
	}
}

func TestUpdateIfVersion(t *testing.T) {
	s := New()
	mustPut(t, s, challenge("ch_1"))

	it, _ := s.Get("ch_1", t0)
	it.Data["status"] = "verified"
	if err := s.UpdateIfVersion(it, 1); err != nil {
		t.Fatalf("UpdateIfVersion with the current version = %v, want nil", err)
	}
	got, _ := s.Get("ch_1", t0)
	if got.Data["status"] != "verified" || got.Version != 2 {
		t.Errorf("after update: status %q, Version %d; want \"verified\", 2", got.Data["status"], got.Version)
	}

	stale := it // still thinks it's version 1
	stale.Data = map[string]string{"status": "stale write"}
	if err := s.UpdateIfVersion(stale, 1); !errors.Is(err, ErrConditionFailed) {
		t.Errorf("UpdateIfVersion with an old version = %v, want ErrConditionFailed", err)
	}
	got, _ = s.Get("ch_1", t0)
	if got.Data["status"] != "verified" {
		t.Errorf("a stale update overwrote the item: status %q", got.Data["status"])
	}

	if err := s.UpdateIfVersion(Item{Key: "ch_nope"}, 1); !errors.Is(err, ErrNotFound) {
		t.Errorf("UpdateIfVersion on a missing key = %v, want ErrNotFound", err)
	}
}

func TestConcurrent_PutIfAbsentHasOneWinner(t *testing.T) {
	s := New()
	var wins, conflicts atomic.Int64
	var wg sync.WaitGroup
	for i := 0; i < 100; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			switch err := s.PutIfAbsent(challenge("ch_race")); {
			case err == nil:
				wins.Add(1)
			case errors.Is(err, ErrConditionFailed):
				conflicts.Add(1)
			}
		}()
	}
	wg.Wait()
	if wins.Load() != 1 || conflicts.Load() != 99 {
		t.Errorf("100 concurrent PutIfAbsent: %d succeeded, %d conflicted; want exactly 1 and 99", wins.Load(), conflicts.Load())
	}
}

func TestConcurrent_IncrementNeverPassesMax(t *testing.T) {
	s := New()
	mustPut(t, s, challenge("ch_1"))

	var ok atomic.Int64
	var wg sync.WaitGroup
	for i := 0; i < 100; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if _, err := s.IncrementIfBelow("ch_1", "attempts", 5); err == nil {
				ok.Add(1)
			}
			_, _ = s.Get("ch_1", t0) // readers at the same time
		}()
	}
	wg.Wait()

	it, _ := s.Get("ch_1", t0)
	if ok.Load() != 5 || it.Counters["attempts"] != 5 {
		t.Errorf("100 concurrent increments with max 5: %d succeeded, counter is %d; want 5 and 5", ok.Load(), it.Counters["attempts"])
	}
}

func TestConcurrent_OptimisticLockingLosesNoUpdates(t *testing.T) {
	s := New()
	mustPut(t, s, Item{Key: "counter", Counters: map[string]int{"n": 0}})

	const writers = 50
	var wg sync.WaitGroup
	for i := 0; i < writers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			// The classic read-modify-write retry loop.
			for {
				it, err := s.Get("counter", t0)
				if err != nil {
					t.Errorf("Get = %v", err)
					return
				}
				it.Counters["n"]++
				err = s.UpdateIfVersion(it, it.Version)
				if err == nil {
					return
				}
				if !errors.Is(err, ErrConditionFailed) {
					t.Errorf("UpdateIfVersion = %v", err)
					return
				}
				// Someone else won; read again and retry.
			}
		}()
	}
	wg.Wait()

	it, _ := s.Get("counter", t0)
	if it.Counters["n"] != writers {
		t.Errorf("n = %d after %d read-modify-write updates, want %d: updates were lost", it.Counters["n"], writers, writers)
	}
	if it.Version != writers+1 {
		t.Errorf("Version = %d, want %d", it.Version, writers+1)
	}
}
