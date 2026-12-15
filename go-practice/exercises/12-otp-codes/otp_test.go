package otpcodes

import (
	"bytes"
	"crypto/rand"
	"errors"
	"io"
	"regexp"
	"testing"
	"testing/iotest"
)

// b is shorthand for a reader over fixed bytes, so "random" output is
// predictable in tests.
func b(bs ...byte) io.Reader { return bytes.NewReader(bs) }

func TestGenerateCode_KnownBytes(t *testing.T) {
	tests := []struct {
		name  string
		input io.Reader
		want  string
		why   string
	}{
		{"zero", b(0x00, 0x00, 0x00, 0x00), "000000", "0 is zero-padded to 6 digits"},
		{"small number", b(0x00, 0x00, 0x00, 0x2A), "000042", "42, zero-padded"},
		{"largest code", b(0x00, 0x0F, 0x42, 0x3F), "999999", "999,999"},
		{"wraps", b(0x00, 0x0F, 0x42, 0x40), "000000", "1,000,000 % 1,000,000 = 0"},
		{"big-endian", b(0x01, 0x00, 0x00, 0x00), "777216", "16,777,216 % 1,000,000; the first byte is the most significant"},
		{"just under the limit", b(0xFF, 0xF1, 0x3D, 0x7F), "999999", "4,293,999,999 is accepted"},
		{"at the limit: redraw", b(0xFF, 0xF1, 0x3D, 0x80, 0x00, 0x00, 0x00, 0x07), "000007",
			"4,294,000,000 would cause modulo bias, so read 4 more bytes"},
		{"max uint32: redraw twice", b(0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFE, 0x00, 0x00, 0x30, 0x39), "012345",
			"keep redrawing until a value is under the limit"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := GenerateCode(tt.input)
			if err != nil {
				t.Fatalf("GenerateCode returned error %v", err)
			}
			if got != tt.want {
				t.Errorf("GenerateCode = %q, want %q (%s)", got, tt.want, tt.why)
			}
		})
	}
}

func TestGenerateCode_ReaderErrors(t *testing.T) {
	tests := []struct {
		name  string
		input io.Reader
	}{
		{"empty reader", b()},
		{"only 3 bytes", b(1, 2, 3)},
		{"rejected value then nothing", b(0xFF, 0xFF, 0xFF, 0xFF)},
		{"reader fails", iotest.ErrReader(errors.New("entropy source unavailable"))},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			code, err := GenerateCode(tt.input)
			if err == nil {
				t.Errorf("GenerateCode = %q, nil; want an error when there aren't enough random bytes (use io.ReadFull)", code)
			}
			if code != "" {
				t.Errorf("GenerateCode returned code %q with an error; return \"\"", code)
			}
		})
	}

	t.Run("one byte at a time still works", func(t *testing.T) {
		// iotest.OneByteReader returns 1 byte per Read call. r.Read(buf) would
		// get only part of the 4 bytes; io.ReadFull keeps reading.
		got, err := GenerateCode(iotest.OneByteReader(b(0x00, 0x00, 0x00, 0x2A)))
		if err != nil || got != "000042" {
			t.Errorf("GenerateCode(one byte at a time) = %q, %v; want \"000042\", nil", got, err)
		}
	})
}

func TestGenerateCode_RealRandomness(t *testing.T) {
	sixDigits := regexp.MustCompile(`^[0-9]{6}$`)
	seen := map[string]bool{}
	for i := 0; i < 500; i++ {
		code, err := GenerateCode(nil)
		if err != nil {
			t.Fatalf("GenerateCode(nil) returned %v; nil should mean crypto/rand.Reader", err)
		}
		if !sixDigits.MatchString(code) {
			t.Fatalf("GenerateCode = %q, want exactly 6 digits", code)
		}
		seen[code] = true
	}
	if len(seen) < 450 {
		t.Errorf("only %d different codes in 500 draws; that's not random", len(seen))
	}
}

func TestHashCode(t *testing.T) {
	secret := []byte("juniper-test-secret")

	t.Run("known value", func(t *testing.T) {
		// Check it yourself: echo -n 042137 | openssl dgst -sha256 -hmac juniper-test-secret
		const want = "5bca4f06d21d8ad8852803af9c99d871dc933b61d445657fcc8bbed25e2836ab"
		if got := HashCode(secret, "042137"); got != want {
			t.Errorf("HashCode = %q\n          want %q\n(HMAC-SHA256 of the code with the secret as the key, hex-encoded in lower case)", got, want)
		}
	})

	t.Run("same input, same hash", func(t *testing.T) {
		if HashCode(secret, "123456") != HashCode(secret, "123456") {
			t.Error("HashCode is not deterministic")
		}
	})

	t.Run("different code or secret, different hash", func(t *testing.T) {
		base := HashCode(secret, "123456")
		if base == HashCode(secret, "123457") {
			t.Error("two codes gave the same hash")
		}
		if base == HashCode([]byte("other-secret"), "123456") {
			t.Error("two secrets gave the same hash; the secret must be the HMAC key")
		}
	})
}

func TestVerifyCode(t *testing.T) {
	secret := []byte("juniper-test-secret")
	// The known HMAC of "042137" (see TestHashCode), so this test doesn't
	// depend on HashCode being right.
	const hash = "5bca4f06d21d8ad8852803af9c99d871dc933b61d445657fcc8bbed25e2836ab"

	tests := []struct {
		name   string
		secret []byte
		code   string
		hash   string
		want   bool
	}{
		{"correct code", secret, "042137", hash, true},
		{"wrong code", secret, "042138", hash, false},
		{"code without leading zero", secret, "42137", hash, false},
		{"wrong secret", []byte("not-the-secret"), "042137", hash, false},
		{"empty code", secret, "", hash, false},
		{"hash not hex", secret, "042137", "not-hex!", false},
		{"empty hash", secret, "042137", "", false},
		{"truncated hash", secret, "042137", hash[:32], false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := VerifyCode(tt.secret, tt.code, tt.hash); got != tt.want {
				t.Errorf("VerifyCode(%q, %q, %.16s…) = %v, want %v", tt.secret, tt.code, tt.hash, got, tt.want)
			}
		})
	}
}

func TestNewChallengeID(t *testing.T) {
	t.Run("known bytes", func(t *testing.T) {
		tests := []struct {
			input []byte
			want  string
		}{
			{make([]byte, 16), "00000000-0000-4000-8000-000000000000"},
			{[]byte{0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15}, "00010203-0405-4607-8809-0a0b0c0d0e0f"},
			{bytes.Repeat([]byte{0xFF}, 16), "ffffffff-ffff-4fff-bfff-ffffffffffff"},
		}
		for _, tt := range tests {
			got, err := NewChallengeID(bytes.NewReader(tt.input))
			if err != nil {
				t.Fatalf("NewChallengeID returned %v", err)
			}
			if got != tt.want {
				t.Errorf("NewChallengeID(% x)\n got: %s\nwant: %s\n(set the version nibble of byte 6 to 4 and the top bits of byte 8 to 10)", tt.input, got, tt.want)
			}
		}
	})

	t.Run("short reader", func(t *testing.T) {
		if id, err := NewChallengeID(b(1, 2, 3)); err == nil {
			t.Errorf("NewChallengeID with 3 bytes = %q, nil; want an error", id)
		}
	})

	t.Run("real randomness", func(t *testing.T) {
		uuid4 := regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`)
		seen := map[string]bool{}
		for i := 0; i < 200; i++ {
			id, err := NewChallengeID(rand.Reader)
			if err != nil {
				t.Fatal(err)
			}
			if !uuid4.MatchString(id) {
				t.Fatalf("NewChallengeID = %q, not a lowercase UUIDv4", id)
			}
			if seen[id] {
				t.Fatalf("duplicate ID %q", id)
			}
			seen[id] = true
		}
	})
}
