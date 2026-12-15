package pipeline

import (
	"bytes"
	"context"
	"errors"
	"strings"
	"sync"
	"time"
)

// fakeClock is a clock tests can move forward.
type fakeClock struct {
	mu  sync.Mutex
	now time.Time
}

func newClock() *fakeClock {
	return &fakeClock{now: time.Date(2027, 1, 6, 7, 0, 0, 0, time.UTC)}
}
func (c *fakeClock) Now() time.Time { c.mu.Lock(); defer c.mu.Unlock(); return c.now }
func (c *fakeClock) Advance(d time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.now = c.now.Add(d)
}

// fakeHistory says which patient+medicine pairs were supplied recently.
type fakeHistory struct {
	recent map[string]bool // key: patientID + "|" + vmpID
	err    error
}

func (h fakeHistory) SuppliedWithinMonths(_ context.Context, patientID, vmpID string, months int) (bool, error) {
	if h.err != nil {
		return false, h.err
	}
	if months != 6 {
		return false, errors.New("the new-medicine rule looks back 6 months")
	}
	return h.recent[patientID+"|"+vmpID], nil
}

// fakeProfiles returns an email per patient.
type fakeProfiles struct {
	emails map[string]string
	fail   map[string]bool
}

func (p fakeProfiles) Email(_ context.Context, patientID string) (string, error) {
	if p.fail[patientID] {
		return "", errors.New("profile service unavailable")
	}
	e, ok := p.emails[patientID]
	if !ok {
		return "", errors.New("no such patient")
	}
	return e, nil
}

// fakeMailer records sent emails; it can be told to fail for an address.
type fakeMailer struct {
	mu   sync.Mutex
	sent []sentMail
	fail map[string]bool
}

type sentMail struct{ to, link string }

func (m *fakeMailer) SendInvite(_ context.Context, to, link string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.fail[to] {
		return errors.New("email provider error")
	}
	m.sent = append(m.sent, sentMail{to, link})
	return nil
}

func (m *fakeMailer) sentTo(addr string) []sentMail {
	m.mu.Lock()
	defer m.mu.Unlock()
	var out []sentMail
	for _, s := range m.sent {
		if s.to == addr {
			out = append(out, s)
		}
	}
	return out
}

// tokenFromLink pulls the t= value out of an invitation link.
func tokenFromLink(link string) string {
	i := strings.Index(link, "?t=")
	if i < 0 {
		return ""
	}
	return link[i+3:]
}

// fakeObjects and fakeLinker stand in for S3 and presigned URLs.
type fakeObjects struct{ files map[string][]byte }

func (o *fakeObjects) Put(_ context.Context, key string, body []byte) error {
	if o.files == nil {
		o.files = map[string][]byte{}
	}
	o.files[key] = bytes.Clone(body)
	return nil
}

type fakeLinker struct{ gotTTL time.Duration }

func (l *fakeLinker) Link(_ context.Context, key string, ttl time.Duration) (string, error) {
	l.gotTTL = ttl
	return "https://files.example/" + key + "?sig=abc", nil
}

var bg = context.Background()
