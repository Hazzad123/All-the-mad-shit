package ttlcache

import (
	"fmt"
	"sync"
	"testing"
	"time"
)

// clock is a fake clock the test moves by hand.
type clock struct {
	mu sync.Mutex
	t  time.Time
}

func newClock() *clock { return &clock{t: time.Date(2026, 6, 1, 12, 0, 0, 0, time.UTC)} }

func (c *clock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.t
}

func (c *clock) Advance(d time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.t = c.t.Add(d)
}

func TestGet_Missing(t *testing.T) {
	c := New[string, int](newClock().Now)
	v, ok := c.Get("nope")
	if ok || v != 0 {
		t.Errorf("Get on an empty cache = (%v, %v), want (0, false)", v, ok)
	}
}

func TestSetGet(t *testing.T) {
	c := New[string, string](newClock().Now)
	c.Set("session:42", "ann", time.Minute)
	v, ok := c.Get("session:42")
	if !ok || v != "ann" {
		t.Errorf("Get after Set = (%q, %v), want (%q, true)", v, ok, "ann")
	}
}

func TestExpiry(t *testing.T) {
	tests := []struct {
		name    string
		ttl     time.Duration
		advance time.Duration
		wantOK  bool
	}{
		{"well before expiry", 10 * time.Minute, time.Minute, true},
		{"one nanosecond before expiry", 10 * time.Minute, 10*time.Minute - time.Nanosecond, true},
		{"exactly at expiry", 10 * time.Minute, 10 * time.Minute, false},
		{"after expiry", 10 * time.Minute, time.Hour, false},
		{"zero ttl never expires", 0, 24 * 365 * time.Hour, true},
		{"negative ttl never expires", -time.Second, 24 * time.Hour, true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			clk := newClock()
			c := New[string, int](clk.Now)
			c.Set("k", 7, tt.ttl)
			clk.Advance(tt.advance)

			v, ok := c.Get("k")
			if ok != tt.wantOK {
				t.Fatalf("ttl %v, after %v: Get ok = %v, want %v", tt.ttl, tt.advance, ok, tt.wantOK)
			}
			if ok && v != 7 {
				t.Errorf("Get value = %d, want 7", v)
			}
			if !ok && v != 0 {
				t.Errorf("Get on an expired key returned value %d; return the zero value", v)
			}
		})
	}
}

func TestSet_OverwriteResetsTTL(t *testing.T) {
	clk := newClock()
	c := New[string, int](clk.Now)
	c.Set("k", 1, time.Minute)
	clk.Advance(50 * time.Second)
	c.Set("k", 2, time.Minute) // now expires 60s from here
	clk.Advance(50 * time.Second)

	v, ok := c.Get("k")
	if !ok || v != 2 {
		t.Errorf("Get = (%d, %v), want (2, true): setting a key again replaces the value and restarts its TTL", v, ok)
	}
}

func TestDelete(t *testing.T) {
	c := New[string, int](newClock().Now)
	c.Set("a", 1, time.Minute)
	c.Set("b", 2, time.Minute)
	c.Delete("a")
	c.Delete("never-there") // must not panic

	if _, ok := c.Get("a"); ok {
		t.Error("Get(\"a\") found a deleted key")
	}
	if v, ok := c.Get("b"); !ok || v != 2 {
		t.Errorf("Get(\"b\") = (%d, %v); Delete removed the wrong key", v, ok)
	}
}

func TestPurge(t *testing.T) {
	clk := newClock()
	c := New[string, int](clk.Now)
	c.Set("1m", 1, time.Minute)
	c.Set("2m", 2, 2*time.Minute)
	c.Set("5m", 5, 5*time.Minute)
	c.Set("forever", 0, 0)

	if n := c.Purge(); n != 0 {
		t.Errorf("Purge before anything expired removed %d, want 0", n)
	}
	clk.Advance(2 * time.Minute)
	if n := c.Purge(); n != 2 {
		t.Errorf("Purge at +2m removed %d, want 2 (1m and 2m; 2m expires exactly now)", n)
	}
	if n := c.Len(); n != 2 {
		t.Errorf("Len after Purge = %d, want 2 (5m and forever remain)", n)
	}
	if _, ok := c.Get("5m"); !ok {
		t.Error("Purge removed an entry that hadn't expired")
	}
	if n := c.Purge(); n != 0 {
		t.Errorf("second Purge removed %d, want 0", n)
	}
}

func TestGenericTypes(t *testing.T) {
	type patient struct {
		Name string
		Age  int
	}
	c := New[int, patient](newClock().Now)
	c.Set(1001, patient{"Ann", 34}, time.Hour)

	got, ok := c.Get(1001)
	if !ok || got != (patient{"Ann", 34}) {
		t.Errorf("Get(1001) = (%+v, %v), want ({Ann 34}, true)", got, ok)
	}
	if got, ok := c.Get(9999); ok || got != (patient{}) {
		t.Errorf("Get(missing) = (%+v, %v), want the zero patient and false", got, ok)
	}
}

func TestNilClockUsesRealTime(t *testing.T) {
	c := New[string, int](nil)
	c.Set("k", 1, time.Hour)
	if v, ok := c.Get("k"); !ok || v != 1 {
		t.Errorf("with a nil clock, Get = (%d, %v), want (1, true); default to time.Now", v, ok)
	}
}

func TestConcurrentUse(t *testing.T) {
	clk := newClock()
	c := New[string, int](clk.Now)

	var wg sync.WaitGroup
	for g := 0; g < 16; g++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for i := 0; i < 200; i++ {
				key := fmt.Sprintf("k%d", i%20)
				c.Set(key, i, time.Duration(i%5)*time.Second)
				c.Get(key)
				if i%10 == 0 {
					c.Delete(key)
				}
				if i%50 == 0 {
					clk.Advance(time.Second)
					c.Purge()
				}
				c.Len()
			}
		}()
	}
	wg.Wait()
	// The real assertion is the race detector: run with -race.
}
