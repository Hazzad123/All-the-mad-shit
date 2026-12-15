package webhook

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"testing"
	"time"
)

func TestM1_VerifySignature(t *testing.T) {
	body := eventBody("evt_1", "payment.succeeded")
	ts := testNow.Unix()
	good := sigHex(testSecret, ts, body)

	tests := []struct {
		name    string
		header  string
		body    []byte
		now     time.Time
		wantErr error // nil means valid
		why     string
	}{
		{"valid", fmt.Sprintf("t=%d,v1=%s", ts, good), body, testNow, nil, "correct secret, body and time"},
		{"spaces after commas", fmt.Sprintf("t=%d, v1=%s", ts, good), body, testNow, nil, "trim spaces around each item"},
		{"v1 first", fmt.Sprintf("v1=%s,t=%d", good, ts), body, testNow, nil, "item order doesn't matter"},
		{"secret rotation: second v1 matches", fmt.Sprintf("t=%d,v1=%s,v1=%s", ts, sigHex([]byte("old"), ts, body), good), body, testNow, nil, "accept if any v1 matches"},
		{"unknown scheme ignored", fmt.Sprintf("t=%d,v0=abc,v1=%s", ts, good), body, testNow, nil, "ignore schemes you don't know"},
		{"5 minutes old exactly", fmt.Sprintf("t=%d,v1=%s", ts, good), body, testNow.Add(5 * time.Minute), nil, "tolerance is inclusive"},
		{"4 minutes in the future", fmt.Sprintf("t=%d,v1=%s", ts, good), body, testNow.Add(-4 * time.Minute), nil, "clocks drift both ways"},

		{"missing header", "", body, testNow, ErrMissingSignature, "no header at all"},
		{"garbage", "hello", body, testNow, ErrMalformedSignature, "items must be key=value"},
		{"no timestamp", "v1=" + good, body, testNow, ErrMalformedSignature, "t= is required"},
		{"no v1", fmt.Sprintf("t=%d", ts), body, testNow, ErrMalformedSignature, "at least one v1= is required"},
		{"timestamp not a number", "t=yesterday,v1=" + good, body, testNow, ErrMalformedSignature, "t must be Unix seconds"},

		{"wrong secret", fmt.Sprintf("t=%d,v1=%s", ts, sigHex([]byte("wrong"), ts, body)), body, testNow, ErrSignatureMismatch, "signed with another secret"},
		{"tampered body", fmt.Sprintf("t=%d,v1=%s", ts, good), eventBody("evt_1", "payment.refunded"), testNow, ErrSignatureMismatch, "body changed after signing"},
		{"timestamp changed", fmt.Sprintf("t=%d,v1=%s", ts+60, good), body, testNow, ErrSignatureMismatch, "the timestamp is part of the signed message"},
		{"body signed without timestamp", fmt.Sprintf("t=%d,v1=%s", ts, hmacOnlyBody(body)), body, testNow, ErrSignatureMismatch, `sign "t.body", not just body`},
		{"v1 not hex", fmt.Sprintf("t=%d,v1=zzzz", ts), body, testNow, ErrSignatureMismatch, "can never match"},

		{"too old", fmt.Sprintf("t=%d,v1=%s", ts, good), body, testNow.Add(5*time.Minute + time.Second), ErrTimestampOutOfRange, "a replayed old request"},
		{"too far in the future", fmt.Sprintf("t=%d,v1=%s", ts, good), body, testNow.Add(-5*time.Minute - time.Second), ErrTimestampOutOfRange, "more than 5 minutes ahead"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := VerifySignature(tt.header, tt.body, testSecret, tt.now, DefaultTolerance)
			if tt.wantErr == nil {
				if err != nil {
					t.Errorf("VerifySignature = %v, want nil (%s)", err, tt.why)
				}
				return
			}
			if !errors.Is(err, tt.wantErr) {
				t.Errorf("VerifySignature = %v, want %v (%s)", err, tt.wantErr, tt.why)
			}
		})
	}
}

// hmacOnlyBody is HMAC(secret, body) without the "t." prefix: a common mistake.
func hmacOnlyBody(body []byte) string {
	mac := hmac.New(sha256.New, testSecret)
	mac.Write(body)
	return hex.EncodeToString(mac.Sum(nil))
}

func TestM1_ToleranceIsAParameter(t *testing.T) {
	body := eventBody("evt_1", "payment.succeeded")
	header := sign(testSecret, body, testNow)
	if err := VerifySignature(header, body, testSecret, testNow.Add(90*time.Second), time.Minute); !errors.Is(err, ErrTimestampOutOfRange) {
		t.Errorf("90s old with 1m tolerance: got %v, want ErrTimestampOutOfRange", err)
	}
	if err := VerifySignature(header, body, testSecret, testNow.Add(90*time.Second), 2*time.Minute); err != nil {
		t.Errorf("90s old with 2m tolerance: got %v, want nil", err)
	}
}
