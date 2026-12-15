package shortener

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func TestM4_WriteFileAtomic(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "data.json")

	if err := WriteFileAtomic(path, []byte("first"), 0o600); err != nil {
		t.Fatalf("WriteFileAtomic (new file): %v", err)
	}
	if err := WriteFileAtomic(path, []byte("second"), 0o600); err != nil {
		t.Fatalf("WriteFileAtomic (replace): %v", err)
	}
	got, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != "second" {
		t.Errorf("file contains %q, want %q", got, "second")
	}

	entries, _ := os.ReadDir(dir)
	if len(entries) != 1 {
		var names []string
		for _, e := range entries {
			names = append(names, e.Name())
		}
		t.Errorf("directory contains %v; want only data.json (temp files must be renamed or removed)", names)
	}

	if err := WriteFileAtomic(filepath.Join(dir, "missing-dir", "x.json"), []byte("x"), 0o600); err == nil {
		t.Error("WriteFileAtomic into a directory that doesn't exist returned no error")
	}
}

func TestM4_FileStorePersists(t *testing.T) {
	path := filepath.Join(t.TempDir(), "links.json")

	s, err := OpenFileStore(path)
	if err != nil {
		t.Fatalf("OpenFileStore on a missing file: %v (a missing file should mean 'no links yet')", err)
	}
	if err := s.Create("abc", "https://example.com/a"); err != nil {
		t.Fatal(err)
	}
	if err := s.Create("xyz", "https://example.com/x"); err != nil {
		t.Fatal(err)
	}
	if err := s.IncrementVisits("abc"); err != nil {
		t.Fatal(err)
	}
	if err := s.Create("abc", "https://other.example"); !errors.Is(err, ErrCodeTaken) {
		t.Errorf("duplicate Create: err = %v, want ErrCodeTaken", err)
	}

	// "Restart": open the same file again.
	s2, err := OpenFileStore(path)
	if err != nil {
		t.Fatalf("reopening: %v", err)
	}
	got, err := s2.Get("abc")
	if err != nil {
		t.Fatalf("after reopening, Get(abc): %v; links must survive a restart", err)
	}
	if want := (Link{Code: "abc", URL: "https://example.com/a", Visits: 1}); got != want {
		t.Errorf("after reopening, Get(abc) = %+v, want %+v (visits must be saved too)", got, want)
	}
	if _, err := s2.Get("xyz"); err != nil {
		t.Errorf("after reopening, Get(xyz): %v", err)
	}
	if _, err := s2.Get("nope"); !errors.Is(err, ErrNotFound) {
		t.Errorf("Get(nope) err = %v, want ErrNotFound", err)
	}
}

func TestM4_FileFormat(t *testing.T) {
	path := filepath.Join(t.TempDir(), "links.json")
	s, err := OpenFileStore(path)
	if err != nil {
		t.Fatal(err)
	}
	s.Create("b", "https://example.com/b")
	s.Create("a", "https://example.com/a")

	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("reading the store file: %v", err)
	}
	var f struct {
		Links []Link `json:"links"`
	}
	if err := json.Unmarshal(data, &f); err != nil {
		t.Fatalf("store file is not valid JSON: %v\n%s", err, data)
	}
	if len(f.Links) != 2 || f.Links[0].Code != "a" || f.Links[1].Code != "b" {
		t.Errorf(`file has links %+v; want {"links": [...]} with both links sorted by code`, f.Links)
	}
}

func TestM4_OpenFileStoreLoadsExistingFile(t *testing.T) {
	path := filepath.Join(t.TempDir(), "links.json")
	os.WriteFile(path, []byte(`{"links": [{"code": "q1", "url": "https://example.com/q", "visits": 7}]}`), 0o600)
	s, err := OpenFileStore(path)
	if err != nil {
		t.Fatalf("OpenFileStore: %v", err)
	}
	got, err := s.Get("q1")
	if want := (Link{Code: "q1", URL: "https://example.com/q", Visits: 7}); err != nil || got != want {
		t.Errorf("Get(q1) = %+v, %v; want %+v loaded from the file", got, err, want)
	}
}

func TestM4_OpenFileStoreCorrupt(t *testing.T) {
	path := filepath.Join(t.TempDir(), "links.json")
	os.WriteFile(path, []byte(`{"links": [`), 0o600)
	if _, err := OpenFileStore(path); err == nil {
		t.Error("OpenFileStore on a corrupt file returned no error; starting empty would silently lose every link")
	}
}

func TestM4_ServerUsesFileStore(t *testing.T) {
	path := filepath.Join(t.TempDir(), "links.json")
	s, err := OpenFileStore(path)
	if err != nil {
		t.Fatal(err)
	}
	var seq []byte
	for b := byte(10); b < 248; b++ {
		seq = append(seq, b)
	}
	h := NewHandler(&Service{Store: s, Rand: newByteReader(seq), CodeLength: 4}, "https://jnpr.link")
	if rec := do(t, h, "POST", "/v1/links", `{"url": "https://example.com/persist"}`); rec.Code != 201 {
		t.Fatalf("POST status = %d, want 201", rec.Code)
	}
	do(t, h, "GET", "/ABCD", "")

	s2, err := OpenFileStore(path)
	if err != nil {
		t.Fatal(err)
	}
	got, err := s2.Get("ABCD")
	if err != nil || got.Visits != 1 {
		t.Errorf("after restart Get(ABCD) = %+v, %v; want the link with 1 visit", got, err)
	}
}

// newByteReader is a tiny io.Reader over a fixed byte slice.
func newByteReader(b []byte) *byteReader { return &byteReader{b: b} }

type byteReader struct{ b []byte }

func (r *byteReader) Read(p []byte) (int, error) {
	if len(r.b) == 0 {
		return 0, errors.New("out of bytes")
	}
	n := copy(p, r.b)
	r.b = r.b[n:]
	return n, nil
}
