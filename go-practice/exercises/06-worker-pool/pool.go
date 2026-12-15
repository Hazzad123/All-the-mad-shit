// Package workerpool runs a function over many inputs with bounded
// concurrency.
package workerpool

import (
	"context"
	"errors"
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
	// TODO:
	//   1. Validate workers.
	//   2. Derive a cancellable context (context.WithCancel) and defer cancel().
	//   3. Start `workers` goroutines reading input indexes from a channel.
	//   4. Feed the indexes in, stopping if ctx is done; then close the channel.
	//   5. Wait for every worker (sync.WaitGroup), then return results or the
	//      first error.
	return nil, errors.New("not implemented")
}
