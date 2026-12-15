package shortener

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"sync"
)

// fileFormat is what FileStore writes:
//
//	{"links": [{"code": "aB3", "url": "https://...", "visits": 2}]}
type fileFormat struct {
	Links []Link `json:"links"`
}

// FileStore is a Store that keeps every link in memory and saves them all to
// a JSON file after each change.
type FileStore struct {
	mu    sync.Mutex
	path  string
	links map[string]Link
}

var _ Store = (*FileStore)(nil)

// OpenFileStore loads links from path. A missing file is fine (you start
// with no links); a file that isn't valid JSON is an error.
func OpenFileStore(path string) (*FileStore, error) {
	s := &FileStore{path: path, links: make(map[string]Link)}
	data, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		return s, nil
	}
	if err != nil {
		return nil, fmt.Errorf("reading %s: %w", path, err)
	}
	var f fileFormat
	if err := json.Unmarshal(data, &f); err != nil {
		return nil, fmt.Errorf("parsing %s: %w", path, err)
	}
	for _, l := range f.Links {
		s.links[l.Code] = l
	}
	return s, nil
}

// Create implements Store.
func (s *FileStore) Create(code, url string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.links[code]; ok {
		return fmt.Errorf("%w: %q", ErrCodeTaken, code)
	}
	s.links[code] = Link{Code: code, URL: url}
	if err := s.save(); err != nil {
		delete(s.links, code) // keep memory in step with the file
		return err
	}
	return nil
}

// Get implements Store.
func (s *FileStore) Get(code string) (Link, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	l, ok := s.links[code]
	if !ok {
		return Link{}, ErrNotFound
	}
	return l, nil
}

// IncrementVisits implements Store. Rewriting the whole file on every visit
// is fine for a small service; see the README's stretch goals.
func (s *FileStore) IncrementVisits(code string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	l, ok := s.links[code]
	if !ok {
		return ErrNotFound
	}
	l.Visits++
	s.links[code] = l
	if err := s.save(); err != nil {
		l.Visits--
		s.links[code] = l
		return err
	}
	return nil
}

// save writes every link to disk. The caller must hold s.mu.
func (s *FileStore) save() error {
	f := fileFormat{Links: make([]Link, 0, len(s.links))}
	for _, l := range s.links {
		f.Links = append(f.Links, l)
	}
	// Map order is random; sorting keeps the file stable and diff-friendly.
	sort.Slice(f.Links, func(i, j int) bool { return f.Links[i].Code < f.Links[j].Code })
	data, err := json.MarshalIndent(f, "", "  ")
	if err != nil {
		return err
	}
	return WriteFileAtomic(s.path, data, 0o600)
}

// WriteFileAtomic replaces the file at path with data so that a reader (or
// a crash) sees either the old file or the new one, never half of each.
//
// It writes to a temporary file in the same directory, flushes it to disk,
// then renames it over path. Rename is atomic on the same filesystem, which
// is why the temp file must live next to the target, not in os.TempDir.
func WriteFileAtomic(path string, data []byte, perm os.FileMode) (err error) {
	dir, base := filepath.Split(path)
	if dir == "" {
		dir = "."
	}
	tmp, err := os.CreateTemp(dir, "."+base+".tmp-*")
	if err != nil {
		return fmt.Errorf("creating temp file: %w", err)
	}
	// If anything below fails, don't leave the temp file lying around.
	defer func() {
		if err != nil {
			tmp.Close()
			os.Remove(tmp.Name())
		}
	}()

	if _, err = tmp.Write(data); err != nil {
		return fmt.Errorf("writing temp file: %w", err)
	}
	if err = tmp.Sync(); err != nil {
		return fmt.Errorf("syncing temp file: %w", err)
	}
	if err = tmp.Close(); err != nil {
		return fmt.Errorf("closing temp file: %w", err)
	}
	if err = os.Chmod(tmp.Name(), perm); err != nil {
		return fmt.Errorf("setting permissions: %w", err)
	}
	if err = os.Rename(tmp.Name(), path); err != nil {
		return fmt.Errorf("replacing %s: %w", path, err)
	}
	return nil
}
