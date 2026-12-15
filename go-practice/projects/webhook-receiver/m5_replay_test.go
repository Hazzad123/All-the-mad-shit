package webhook

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"testing"
	"time"
)

// Regenerate the golden file after an intended change with:
//
//	go test ./projects/webhook-receiver/ -run M5 -update
var update = flag.Bool("update", false, "rewrite testdata/replay.golden")

// TestM5_ReplayRecordedDeliveries posts every file in testdata/deliveries
// (in name order) through the real pipeline (Handler, MemoryDedupe,
// MemoryQueue, Worker, MemoryDeadLetters), then compares a transcript of what
// happened with testdata/replay.golden.
//
// Each file is a body exactly as Pennypost sent it. The test signs it with
// the test secret, except files named *_forged_*, which it signs with the
// wrong secret, the way an attacker without the secret would have to.
func TestM5_ReplayRecordedDeliveries(t *testing.T) {
	ctx := context.Background()
	clock := &fakeClock{now: testNow}
	queue := NewMemoryQueue(100)
	handler := NewHandler(HandlerConfig{
		Secret: testSecret,
		Queue:  queue,
		Dedupe: NewMemoryDedupe(24*time.Hour, clock),
		Clock:  clock,
	})

	var out strings.Builder
	out.WriteString("deliveries:\n")

	files, err := filepath.Glob(filepath.Join("testdata", "deliveries", "*.json"))
	if err != nil || len(files) == 0 {
		t.Fatalf("no fixtures in testdata/deliveries (err %v)", err)
	}
	sort.Strings(files)
	for _, path := range files {
		body, err := os.ReadFile(path)
		if err != nil {
			t.Fatal(err)
		}
		name := filepath.Base(path)
		secret := testSecret
		if strings.Contains(name, "_forged_") {
			secret = []byte("whsec_attacker_guess")
		}
		rec := post(handler, body, sign(secret, body, clock.Now()))
		fmt.Fprintf(&out, "  %s -> %d\n", name, rec.Code)
		clock.Advance(time.Second)
	}

	// The business handlers a real service would have, recording instead
	// of touching a database.
	type money struct {
		Amount   int64  `json:"amount"`
		Currency string `json:"currency"`
	}
	var processed []string
	record := func(format string, args ...any) { processed = append(processed, fmt.Sprintf(format, args...)) }
	handlers := map[string]EventHandler{
		"payment.succeeded": func(_ context.Context, e Event) error {
			var d struct {
				money
				PaymentID string `json:"payment_id"`
			}
			if err := json.Unmarshal(e.Data, &d); err != nil {
				return err
			}
			record("%s payment.succeeded %s %s", e.ID, d.PaymentID, formatMoney(d.Amount, d.Currency))
			return nil
		},
		"payment.failed": func(_ context.Context, e Event) error {
			var d struct {
				PaymentID     string `json:"payment_id"`
				FailureReason string `json:"failure_reason"`
			}
			if err := json.Unmarshal(e.Data, &d); err != nil {
				return err
			}
			record("%s payment.failed %s reason=%s", e.ID, d.PaymentID, d.FailureReason)
			return nil
		},
		"refund.created": func(_ context.Context, e Event) error {
			var d struct {
				money
				RefundID string `json:"refund_id"`
			}
			if err := json.Unmarshal(e.Data, &d); err != nil {
				return err
			}
			record("%s refund.created %s %s", e.ID, d.RefundID, formatMoney(d.Amount, d.Currency))
			return nil
		},
		"payout.paid": func(context.Context, Event) error {
			return errors.New("ledger unavailable")
		},
	}

	sleeps := &sleepRecorder{}
	dlq := &MemoryDeadLetters{}
	worker := &Worker{
		Queue:       queue,
		Handlers:    handlers,
		DeadLetters: dlq,
		MaxAttempts: 3,
		BaseDelay:   time.Second,
		MaxDelay:    time.Minute,
		Sleep:       sleeps.Sleep,
		Jitter:      func() float64 { return 0 },
		Clock:       clock,
	}
	queue.Close()
	if err := worker.Run(ctx); err != nil {
		t.Fatalf("worker.Run = %v, want nil after draining a closed queue", err)
	}

	out.WriteString("processed:\n")
	for _, p := range processed {
		fmt.Fprintf(&out, "  %s\n", p)
	}
	out.WriteString("dead_letters:\n")
	for _, d := range dlq.List() {
		fmt.Fprintf(&out, "  %s %s attempts=%d error=%q\n", d.Event.ID, d.Event.Type, d.Attempts, d.LastError)
	}
	out.WriteString("backoff_sleeps:\n")
	for _, d := range sleeps.Delays() {
		fmt.Fprintf(&out, "  %s\n", d)
	}

	golden := filepath.Join("testdata", "replay.golden")
	if *update {
		if err := os.WriteFile(golden, []byte(out.String()), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	want, err := os.ReadFile(golden)
	if err != nil {
		t.Fatalf("read golden file: %v", err)
	}
	if got := out.String(); got != string(want) {
		t.Errorf("replay transcript differs from %s.\n--- got ---\n%s--- want ---\n%s", golden, got, want)
	}
}

func formatMoney(minor int64, currency string) string {
	return fmt.Sprintf("%d.%02d %s", minor/100, minor%100, currency)
}

func TestM5_EveryFixtureIsUsed(t *testing.T) {
	// Guard against a fixture silently not being covered by the golden file.
	golden, err := os.ReadFile(filepath.Join("testdata", "replay.golden"))
	if err != nil {
		t.Fatal(err)
	}
	files, _ := filepath.Glob(filepath.Join("testdata", "deliveries", "*.json"))
	for _, f := range files {
		if !strings.Contains(string(golden), filepath.Base(f)) {
			t.Errorf("fixture %s is not in replay.golden; run the M5 test with -update and review the diff", filepath.Base(f))
		}
	}
	// And the pipeline must at least compile against the real types.
	var _ Queue = NewMemoryQueue(1)
	var _ Deduper = NewMemoryDedupe(time.Hour, ClockFunc(time.Now))
	var _ DeadLetterStore = &MemoryDeadLetters{}
}
