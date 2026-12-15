package logs

import (
	"context"
	"fmt"
	"io"
	"reflect"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"
)

// genReader is an io.Reader that produces n log lines on demand. Nothing is
// built up front, so the input itself takes no memory; if Analyse is
// streaming properly, neither should the analysis.
//
// Line i: path /v1/items/<i%5>; status 500 if i%20==0, 404 if i%10==5,
// otherwise 200; duration (i%100)+1 ms.
type genReader struct {
	i, n int
	buf  []byte
	line []byte
}

var genBase = time.Date(2026, 1, 4, 0, 0, 0, 0, time.UTC)

func (g *genReader) Read(p []byte) (int, error) {
	written := 0
	for written < len(p) {
		if len(g.buf) == 0 {
			if g.i >= g.n {
				if written == 0 {
					return 0, io.EOF
				}
				return written, nil
			}
			g.buf = g.nextLine()
		}
		c := copy(p[written:], g.buf)
		g.buf = g.buf[c:]
		written += c
	}
	return written, nil
}

func (g *genReader) nextLine() []byte {
	i := g.i
	g.i++
	status := 200
	switch {
	case i%20 == 0:
		status = 500
	case i%10 == 5:
		status = 404
	}
	l := g.line[:0]
	l = genBase.Add(time.Duration(i)*time.Second).AppendFormat(l, time.RFC3339)
	l = append(l, " GET /v1/items/"...)
	l = strconv.AppendInt(l, int64(i%5), 10)
	l = append(l, ' ')
	l = strconv.AppendInt(l, int64(status), 10)
	l = append(l, ' ')
	l = strconv.AppendInt(l, int64(i%100+1), 10)
	l = append(l, "ms req="...)
	l = strconv.AppendInt(l, int64(i), 16)
	l = append(l, '\n')
	g.line = l
	return l
}

func TestM5_MillionLinesBoundedMemory(t *testing.T) {
	const n = 1_000_000
	runtime.GC()

	// Sample the live heap while Analyse runs and remember the peak.
	var peak uint64
	stop := make(chan struct{})
	var wg sync.WaitGroup
	wg.Add(1)
	go func() {
		defer wg.Done()
		var ms runtime.MemStats
		for {
			runtime.ReadMemStats(&ms)
			if ms.HeapInuse > peak {
				peak = ms.HeapInuse
			}
			select {
			case <-stop:
				return
			case <-time.After(10 * time.Millisecond):
			}
		}
	}()

	r, err := Analyse(context.Background(), &genReader{n: n}, Options{Workers: 4, TopN: 3})
	close(stop)
	wg.Wait()
	if err != nil {
		t.Fatalf("Analyse: %v", err)
	}

	want := Report{
		Total:     n,
		Classes:   map[string]int{"2xx": 850_000, "4xx": 100_000, "5xx": 50_000},
		ErrorRate: 0.05,
		P50:       50 * time.Millisecond,
		P95:       95 * time.Millisecond,
		P99:       99 * time.Millisecond,
		TopPaths:  []PathCount{{"/v1/items/0", 200_000}, {"/v1/items/1", 200_000}, {"/v1/items/2", 200_000}},
	}
	if !reflect.DeepEqual(r, want) {
		t.Errorf("Report for 1M generated lines =\n  %+v\nwant\n  %+v", r, want)
	}

	const limit = 64 << 20
	t.Logf("peak heap in use: %.1f MiB", float64(peak)/(1<<20))
	if peak > limit {
		t.Errorf("peak heap was %.0f MiB, want under %d MiB: the input is ~55 MB, so something is holding every line or entry in memory. "+
			"Stream lines through the pipeline and keep latencies in a histogram (duration -> count)", float64(peak)/(1<<20), limit>>20)
	}
}

const benchLine = "2026-01-04T10:15:02Z GET /v1/orders 200 35ms req=ab12"

// BenchmarkParse measures ParseLine. Run it with:
//
//	go test ./projects/log-analyser/ -run '^$' -bench Parse -benchmem
func BenchmarkParse(b *testing.B) {
	b.ReportAllocs()
	for i := 0; i < b.N; i++ {
		if _, err := ParseLine(benchLine); err != nil {
			b.Fatal(err)
		}
	}
}

// BenchmarkAnalyse measures the whole pipeline on 100,000 lines.
func BenchmarkAnalyse(b *testing.B) {
	for _, workers := range []int{1, 4} {
		b.Run(fmt.Sprintf("workers=%d", workers), func(b *testing.B) {
			b.ReportAllocs()
			for i := 0; i < b.N; i++ {
				if _, err := Analyse(context.Background(), &genReader{n: 100_000}, Options{Workers: workers}); err != nil {
					b.Fatal(err)
				}
			}
		})
	}
}

func TestM5_GenReaderSanity(t *testing.T) {
	// Checks the test's own generator (and ParseAll) on a few lines, so a
	// failure in the big test isn't a mystery.
	var sb strings.Builder
	buf := make([]byte, 7) // tiny reads exercise partial copies
	g := &genReader{n: 3}
	for {
		k, err := g.Read(buf)
		sb.Write(buf[:k])
		if err != nil {
			break
		}
	}
	want := "2026-01-04T00:00:00Z GET /v1/items/0 500 1ms req=0\n" +
		"2026-01-04T00:00:01Z GET /v1/items/1 200 2ms req=1\n" +
		"2026-01-04T00:00:02Z GET /v1/items/2 200 3ms req=2\n"
	if sb.String() != want {
		t.Fatalf("generator output:\n%s\nwant:\n%s", sb.String(), want)
	}
	r, err := Analyse(context.Background(), &genReader{n: 3}, Options{Workers: 2})
	if err != nil || r.Total != 3 {
		t.Errorf("Analyse(3 generated lines) = Total %d, err %v; want 3, nil", r.Total, err)
	}
}
