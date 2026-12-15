package signup

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"
)

// Shared test fixtures. Nothing here is part of the exercise.

var (
	testCodeSecret  = []byte("test-code-secret")
	testTokenSecret = []byte("test-token-secret")
	testStart       = time.Date(2026, 3, 2, 9, 0, 0, 0, time.UTC)
)

// fakeClock is a Clock that only moves when the test says so.
type fakeClock struct {
	mu  sync.Mutex
	now time.Time
}

func (c *fakeClock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.now
}

func (c *fakeClock) Advance(d time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.now = c.now.Add(d)
}

// sentMail is one email the fake mailer "sent".
type sentMail struct {
	Email, Code string
}

// fakeMailer records codes instead of sending them.
type fakeMailer struct {
	mu   sync.Mutex
	sent []sentMail
	err  error
}

func (m *fakeMailer) SendCode(_ context.Context, email, code string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.err != nil {
		return m.err
	}
	m.sent = append(m.sent, sentMail{email, code})
	return nil
}

func (m *fakeMailer) Sent() []sentMail {
	m.mu.Lock()
	defer m.mu.Unlock()
	return append([]sentMail(nil), m.sent...)
}

// detReader is a deterministic, random-looking byte stream (SHA-256 in counter
// mode). Same seed, same bytes: tests stay repeatable.
type detReader struct {
	mu      sync.Mutex
	seed    string
	counter uint64
	buf     []byte
}

func newDetReader(seed string) *detReader { return &detReader{seed: seed} }

func (r *detReader) Read(p []byte) (int, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	for len(r.buf) < len(p) {
		var ctr [8]byte
		binary.BigEndian.PutUint64(ctr[:], r.counter)
		r.counter++
		sum := sha256.Sum256(append([]byte(r.seed), ctr[:]...))
		r.buf = append(r.buf, sum[:]...)
	}
	n := copy(p, r.buf)
	r.buf = r.buf[n:]
	return n, nil
}

// failingReader always fails, like a broken entropy source.
type failingReader struct{}

func (failingReader) Read([]byte) (int, error) { return 0, errors.New("entropy source unavailable") }

// syncBuffer is a bytes.Buffer safe for concurrent writes (for captured logs).
type syncBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (b *syncBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.Write(p)
}

func (b *syncBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.String()
}

// testEnv is a Service wired to fakes the test can inspect.
type testEnv struct {
	svc     *Service
	handler http.Handler
	store   *MemoryStore
	mailer  *fakeMailer
	clock   *fakeClock
	logs    *syncBuffer
}

// newTestEnv builds a Service with fakes. Pass a func to tweak the Config or
// Deps before New is called.
func newTestEnv(t *testing.T, tweak ...func(*Config, *Deps)) *testEnv {
	t.Helper()
	env := &testEnv{
		store:  NewMemoryStore(),
		mailer: &fakeMailer{},
		clock:  &fakeClock{now: testStart},
		logs:   &syncBuffer{},
	}
	cfg := Config{CodeSecret: testCodeSecret, TokenSecret: testTokenSecret}
	deps := Deps{
		Store:  env.store,
		Mailer: env.mailer,
		Clock:  env.clock,
		Rand:   newDetReader(t.Name()),
		Logger: slog.New(slog.NewTextHandler(env.logs, &slog.HandlerOptions{Level: slog.LevelDebug})),
	}
	for _, f := range tweak {
		f(&cfg, &deps)
	}
	env.svc = New(cfg, deps)
	env.handler = env.svc.Handler()
	return env
}

// do sends a request with a raw body and returns the recorded response.
func (e *testEnv) do(method, path, body string, headers ...string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	for i := 0; i+1 < len(headers); i += 2 {
		req.Header.Set(headers[i], headers[i+1])
	}
	rec := httptest.NewRecorder()
	e.handler.ServeHTTP(rec, req)
	return rec
}

// postJSON marshals v and POSTs it.
func (e *testEnv) postJSON(t *testing.T, path string, v any) *httptest.ResponseRecorder {
	t.Helper()
	b, err := json.Marshal(v)
	if err != nil {
		t.Fatalf("marshal request: %v", err)
	}
	return e.do(http.MethodPost, path, string(b))
}

func (e *testEnv) start(t *testing.T, email string) *httptest.ResponseRecorder {
	t.Helper()
	return e.postJSON(t, "/v1/auth/code/start", map[string]string{"email": email, "target": "juniper-ios"})
}

func (e *testEnv) verify(t *testing.T, challengeID, code string) *httptest.ResponseRecorder {
	t.Helper()
	return e.postJSON(t, "/v1/auth/code/verify", map[string]string{"challengeId": challengeID, "code": code})
}

// startChallenge starts a challenge that must succeed and returns its id and
// the code the fake mailer received.
func (e *testEnv) startChallenge(t *testing.T, email string) (id, code string) {
	t.Helper()
	before := len(e.mailer.Sent())
	rec := e.start(t, email)
	if rec.Code != http.StatusOK {
		t.Fatalf("POST /v1/auth/code/start for %q: status %d, want 200 (body %s)", email, rec.Code, rec.Body)
	}
	var resp struct {
		ChallengeID string `json:"challengeId"`
	}
	decodeBody(t, rec, &resp)
	sent := e.mailer.Sent()
	if len(sent) != before+1 {
		t.Fatalf("start for %q: mailer got %d new messages, want 1", email, len(sent)-before)
	}
	return resp.ChallengeID, sent[len(sent)-1].Code
}

// decodeBody decodes a JSON response body, failing the test if it isn't JSON.
func decodeBody(t *testing.T, rec *httptest.ResponseRecorder, dst any) {
	t.Helper()
	if err := json.Unmarshal(rec.Body.Bytes(), dst); err != nil {
		t.Fatalf("response body is not valid JSON (%v): %q", err, rec.Body.String())
	}
}

// wantError checks a response is the given status with a JSON
// {"message": "<non-empty>"} body, and returns the message.
func wantError(t *testing.T, rec *httptest.ResponseRecorder, status int) string {
	t.Helper()
	if rec.Code != status {
		t.Fatalf("status = %d, want %d (body %s)", rec.Code, status, rec.Body)
	}
	if ct := rec.Header().Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
		t.Errorf("Content-Type = %q, want application/json: clients parse every error body as JSON", ct)
	}
	var body struct {
		Message string `json:"message"`
	}
	decodeBody(t, rec, &body)
	if body.Message == "" {
		t.Errorf(`error body %s has no "message": the app shows it to the user`, rec.Body)
	}
	return body.Message
}

// hmacHex is the hash the store should hold for a code.
func hmacHex(secret []byte, s string) string {
	mac := hmac.New(sha256.New, secret)
	mac.Write([]byte(s))
	return hex.EncodeToString(mac.Sum(nil))
}
