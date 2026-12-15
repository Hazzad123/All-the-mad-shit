// Command loganalyser summarises an access log.
//
//	go run ./projects/log-analyser/cmd/loganalyser -top 3 access.log
//	cat access.log | go run ./projects/log-analyser/cmd/loganalyser -format json
package main

import (
	"os"

	logs "github.com/Hazzad123/All-the-mad-shit/go-practice/solutions/projects/log-analyser"
)

func main() {
	// All the logic lives in logs.Run so it can be tested; main only
	// connects it to the real process.
	os.Exit(logs.Run(os.Args[1:], os.Stdin, os.Stdout, os.Stderr))
}
