// Package workerpool runs a function over many inputs with bounded
// concurrency.
package workerpool

import (
	"context"
	"fmt"
	"sync"
)

// Process calls fn for every input using at most workers goroutines at once,
// and returns the outputs in the same order as inputs.
//
// If any call fails, Process cancels the context passed to the other calls,
// starts no new work, and returns the first error (wrapped with the index of
// the failing input) and nil results. If ctx is cancelled, Process stops in
// the same way and returns an error wrapping ctx.Err(). Process never returns
// while any goroutine it started is still running.
//
// workers must be at least 1.
func Process(ctx context.Context, inputs []int, workers int, fn func(context.Context, int) (int, error)) ([]int, error) {
	if workers < 1 {
		return nil, fmt.Errorf("workerpool: workers must be at least 1, got %d", workers)
	}

	// A child context lets us tell every in-flight call to stop as soon as
	// one fails. defer cancel() releases its resources whatever happens.
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()

	results := make([]int, len(inputs))
	jobs := make(chan int) // indexes into inputs

	var (
		wg       sync.WaitGroup
		errOnce  sync.Once
		firstErr error
	)
	fail := func(err error) {
		errOnce.Do(func() {
			firstErr = err
			cancel()
		})
	}

	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for i := range jobs {
				// Don't start new work once we've been told to stop.
				if ctx.Err() != nil {
					continue // keep draining so the sender never blocks
				}
				out, err := fn(ctx, inputs[i])
				if err != nil {
					fail(fmt.Errorf("input %d: %w", i, err))
					continue
				}
				// Each goroutine writes a different index, so no mutex is
				// needed: there is no shared element being written twice.
				results[i] = out
			}
		}()
	}

	// Feed the workers, stopping early if the context is cancelled.
feed:
	for i := range inputs {
		select {
		case jobs <- i:
		case <-ctx.Done():
			break feed
		}
	}
	close(jobs) // tells the workers' range loops to finish
	wg.Wait()   // no goroutine outlives Process

	if firstErr != nil {
		return nil, firstErr
	}
	// The parent context may have been cancelled without any fn failing.
	if err := ctx.Err(); err != nil {
		return nil, fmt.Errorf("workerpool: %w", err)
	}
	return results, nil
}
