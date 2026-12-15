package logs

import "io"

// Exit codes returned by Run.
const (
	ExitOK    = 0 // success (bad lines are warnings, not failures)
	ExitError = 1 // couldn't read the input
	ExitUsage = 2 // bad flags or arguments
)

// Run is the whole command-line tool, written as a function so tests can
// call it with fake stdin/stdout/stderr and check the exit code.
//
//	loganalyser [-top N] [-format table|json] [-since RFC3339] [-workers N] [file]
//
// With no file (or "-") it reads stdin. See the README for the exact table
// and JSON output.
func Run(args []string, stdin io.Reader, stdout, stderr io.Writer) int {
	// TODO: flag.NewFlagSet with flag.ContinueOnError, then Analyse.
	return ExitOK
}
