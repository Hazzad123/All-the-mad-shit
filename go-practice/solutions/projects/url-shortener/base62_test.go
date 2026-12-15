package shortener

import (
	"errors"
	"math"
	"testing"
)

func TestM1_Encode(t *testing.T) {
	tests := []struct {
		n    uint64
		want string
		why  string
	}{
		{0, "0", "zero is the first character of the alphabet"},
		{9, "9", "digits come first"},
		{10, "A", "upper case follows the digits"},
		{35, "Z", "Z is 35"},
		{36, "a", "lower case follows upper case"},
		{61, "z", "z is the last digit (61)"},
		{62, "10", "62 needs two digits, like 10 in decimal"},
		{3843, "zz", "62*62-1 is the largest two-digit number"},
		{3844, "100", "62*62 needs three digits"},
		{125, "21", "2*62 + 1"},
	}
	for _, tt := range tests {
		got := Encode(tt.n)
		if got != tt.want {
			t.Errorf("Encode(%d) = %q, want %q (%s)", tt.n, got, tt.want, tt.why)
		}
	}
}

func TestM1_Decode(t *testing.T) {
	tests := []struct {
		in   string
		want uint64
	}{
		{"0", 0},
		{"z", 61},
		{"10", 62},
		{"zz", 3843},
		{"100", 3844},
		{"007", 7}, // leading zeros are allowed, like in decimal
	}
	for _, tt := range tests {
		got, err := Decode(tt.in)
		if err != nil {
			t.Errorf("Decode(%q) returned error %v, want %d", tt.in, err, tt.want)
			continue
		}
		if got != tt.want {
			t.Errorf("Decode(%q) = %d, want %d", tt.in, got, tt.want)
		}
	}
}

func TestM1_DecodeErrors(t *testing.T) {
	tests := []struct {
		name string
		in   string
	}{
		{"empty", ""},
		{"dash", "ab-c"},
		{"space", "ab c"},
		{"unicode", "café"},
		{"overflow", "zzzzzzzzzzzz"}, // 12 digits is bigger than any uint64
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := Decode(tt.in)
			if err == nil {
				t.Fatalf("Decode(%q) returned no error; want one wrapping ErrInvalidCode", tt.in)
			}
			if !errors.Is(err, ErrInvalidCode) {
				t.Errorf("Decode(%q) error = %v; want it to wrap ErrInvalidCode so callers can use errors.Is", tt.in, err)
			}
		})
	}
}

func TestM1_RoundTrip(t *testing.T) {
	values := []uint64{0, 1, 61, 62, 63, 1000, 123456789, 1 << 32, 1<<63 + 12345, math.MaxUint64 - 1, math.MaxUint64}
	for _, n := range values {
		s := Encode(n)
		got, err := Decode(s)
		if err != nil {
			t.Errorf("Decode(Encode(%d)) = Decode(%q) returned error %v", n, s, err)
			continue
		}
		if got != n {
			t.Errorf("Decode(Encode(%d)) = %d (via %q); a round trip must give back the same number", n, got, s)
		}
	}
	if got := len(Encode(math.MaxUint64)); got != 11 {
		t.Errorf("len(Encode(MaxUint64)) = %d, want 11 digits", got)
	}
}
