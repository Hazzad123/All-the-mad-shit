// Command server runs the URL shortener API.
//
//	go run ./projects/url-shortener/cmd/server -addr :8080 -data links.json
package main

import (
	"flag"
	"log"
	"net/http"
	"time"

	shortener "github.com/Hazzad123/All-the-mad-shit/go-practice/solutions/projects/url-shortener"
)

func main() {
	addr := flag.String("addr", ":8080", "address to listen on")
	data := flag.String("data", "links.json", "JSON file to keep links in")
	baseURL := flag.String("base-url", "http://localhost:8080", "public base URL used in shortUrl")
	limit := flag.Int("limit", 30, "requests allowed per client per minute")
	flag.Parse()

	store, err := shortener.OpenFileStore(*data)
	if err != nil {
		log.Fatalf("opening store: %v", err)
	}
	svc := &shortener.Service{Store: store}
	limiter := shortener.NewRateLimiter(*limit, time.Minute, nil)

	srv := &http.Server{
		Addr:              *addr,
		Handler:           limiter.Middleware(shortener.NewHandler(svc, *baseURL)),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      10 * time.Second,
	}
	log.Printf("url-shortener listening on %s (data in %s)", *addr, *data)
	log.Fatal(srv.ListenAndServe())
}
