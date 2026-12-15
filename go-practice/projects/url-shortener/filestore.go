package shortener

import (
	"errors"
	"os"
)

// fileFormat is what FileStore writes:
//
//	{"links": [{"code": "aB3", "url": "https://...", "visits": 2}]}
//
// Sort the links by code so the file is stable between writes.
type fileFormat struct {
	Links []Link `json:"links"`
}

// FileStore is a Store that keeps every link in memory and saves them all to
// a JSON file after each change.
type FileStore struct {
	// TODO: the file path, the links, and a mutex.
}

var _ Store = (*FileStore)(nil)

// OpenFileStore loads links from path. A missing file is fine (you start
// with no links); a file that isn't valid JSON is an error.
func OpenFileStore(path string) (*FileStore, error) {
	// TODO
	return nil, errors.New("not implemented")
}

// Create implements Store.
func (s *FileStore) Create(code, url string) error {
	// TODO: like MemoryStore, then save the file.
	return errors.New("not implemented")
}

// Get implements Store.
func (s *FileStore) Get(code string) (Link, error) {
	// TODO
	return Link{}, errors.New("not implemented")
}

// IncrementVisits implements Store.
func (s *FileStore) IncrementVisits(code string) error {
	// TODO: like MemoryStore, then save the file.
	return errors.New("not implemented")
}

// WriteFileAtomic replaces the file at path with data so that a reader (or
// a crash) sees either the old file or the new one, never half of each.
//
// Write to a temporary file in the same directory, flush it to disk, then
// rename it over path. Don't leave the temp file behind if anything fails.
func WriteFileAtomic(path string, data []byte, perm os.FileMode) error {
	// TODO
	return errors.New("not implemented")
}
