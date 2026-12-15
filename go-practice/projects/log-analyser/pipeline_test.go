package logs

import (
	"context"
	"errors"
	"fmt"
	"io"
	"math/rand/v2"
	"reflect"
	"runtime"
	"strings"
	"testing"
	"time"
)

// generateLog builds n deterministic but varied lines, with roughly 1 in 50
// malformed.
func generateLog(n int, seed uint64) string {
	rng := rand.New(rand.NewPCG(seed, 1))
	paths := []string{"/v1/orders", "/v1/users", "/v1/users/7", "/v1/payments", "/healthz", "/v1/search"}
	methods := []string{"GET", "GET", "GET", "POST", "PUT", "DELETE"}
	statuses := []int{200, 200, 200, 200, 201, 204, 301, 400, 404, 429, 500, 503}
	base := time.Date(2026, 1, 4, 0, 0, 0, 0, time.UTC)
	var b strings.Builder
	for i := 0; i < n; i++ {
		if rng.IntN(50) == 0 {
			fmt.Fprintf(&b, "oops this line is broken %d\n", i)
			continue
		}
		fmt.Fprintf(&b, "%s %s %s %d %dms req=%x\n",
			base.Add(time.Duration(i)*time.Second).Format(time.RFC3339),
			methods[rng.IntN(len(methods))],
			paths[rng.IntN(len(paths))],
			statuses[rng.IntN(len(statuses))],
			rng.IntN(2000),
			i)
	}
	return b.String()
}

func TestM3_AnalyseSequentialSample(t *testing.T) {
	r, err := AnalyseSequential(strings.NewReader(sampleLog+"not a log line\n\n"), Options{TopN: 5})
	if err != nil {
		t.Fatalf("AnalyseSequential: %v", err)
	}
	if r.Total != 6 || r.BadLines != 1 || r.P50 != 35*time.Millisecond {
		t.Errorf("got Total %d, BadLines %d, P50 %v; want 6, 1 (blank lines aren't bad), 35ms", r.Total, r.BadLines, r.P50)
	}
	if !strings.HasPrefix(r.FirstBadLine, "line 7:") {
		t.Errorf("FirstBadLine = %q, want it to start with \"line 7:\"", r.FirstBadLine)
	}
}

func TestM3_Since(t *testing.T) {
	since := time.Date(2026, 1, 4, 10, 16, 0, 0, time.UTC)
	for _, name := range []string{"sequential", "pipeline"} {
		t.Run(name, func(t *testing.T) {
			opts := Options{TopN: 5, Since: since, Workers: 2}
			var r Report
			var err error
			if name == "sequential" {
				r, err = AnalyseSequential(strings.NewReader(sampleLog), opts)
			} else {
				r, err = Analyse(context.Background(), strings.NewReader(sampleLog), opts)
			}
			if err != nil {
				t.Fatal(err)
			}
			if r.Total != 3 || r.P50 != 40*time.Millisecond {
				t.Errorf("with Since 10:16:00: Total %d, P50 %v; want 3 (10:16:00 itself counts) and 40ms", r.Total, r.P50)
			}
		})
	}
}

func TestM3_PipelineMatchesSequential(t *testing.T) {
	input := generateLog(20000, 42)
	want, err := AnalyseSequential(strings.NewReader(input), Options{TopN: 4})
	if err != nil {
		t.Fatal(err)
	}
	if want.Total == 0 || want.BadLines == 0 {
		t.Fatalf("sequential result looks wrong (Total %d, BadLines %d); finish AnalyseSequential first", want.Total, want.BadLines)
	}
	for _, workers := range []int{1, 2, 4, 8} {
		t.Run(fmt.Sprintf("workers=%d", workers), func(t *testing.T) {
			got, err := Analyse(context.Background(), strings.NewReader(input), Options{TopN: 4, Workers: workers})
			if err != nil {
				t.Fatalf("Analyse: %v", err)
			}
			if !reflect.DeepEqual(got, want) {
				t.Errorf("Analyse with %d workers differs from AnalyseSequential:\n got  %+v\n want %+v", workers, got, want)
			}
		})
	}
}

func TestM3_EmptyInput(t *testing.T) {
	r, err := Analyse(context.Background(), strings.NewReader(""), Options{Workers: 4})
	if err != nil {
		t.Fatalf("Analyse(empty): %v", err)
	}
	if r.Total != 0 {
		t.Errorf("Total = %d, want 0", r.Total)
	}
}

// endless is an io.Reader that never runs out of log lines.
type endless struct{ buf []byte }

func (e *endless) Read(p []byte) (int, error) {
	if len(e.buf) == 0 {
		e.buf = []byte("2026-01-04T10:15:02Z GET /v1/orders 200 35ms req=ab12\n")
	}
	n := copy(p, e.buf)
	e.buf = e.buf[n:]
	return n, nil
}

func TestM3_Cancellation(t *testing.T) {
	before := runtime.NumGoroutine()
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() {
		_, err := Analyse(ctx, &endless{}, Options{Workers: 4})
		done <- err
	}()
	time.Sleep(20 * time.Millisecond)
	cancel()
	select {
	case err := <-done:
		if !errors.Is(err, context.Canceled) {
			t.Errorf("Analyse returned %v after cancel, want context.Canceled", err)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("Analyse kept running after its context was cancelled (input never ends, so it must watch ctx)")
	}
	deadline := time.Now().Add(2 * time.Second)
	for runtime.NumGoroutine() > before {
		if time.Now().After(deadline) {
			t.Fatalf("%d goroutines still running after Analyse returned (started with %d): every stage must exit", runtime.NumGoroutine(), before)
		}
		time.Sleep(time.Millisecond)
	}
}

type failingReader struct{ n int }

func (f *failingReader) Read(p []byte) (int, error) {
	if f.n > 0 {
		f.n--
		return copy(p, "2026-01-04T10:15:02Z GET /a 200 1ms req=1\n"), nil
	}
	return 0, errors.New("disk read failed")
}

func TestM3_ReadError(t *testing.T) {
	_, err := Analyse(context.Background(), &failingReader{n: 3}, Options{Workers: 2})
	if err == nil || !strings.Contains(err.Error(), "disk read failed") {
		t.Errorf("Analyse with a failing reader: err = %v, want the read error passed back", err)
	}
	var _ io.Reader = &failingReader{}
}
