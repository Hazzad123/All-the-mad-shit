package validateemail

import (
	"errors"
	"fmt"
	"strings"
	"testing"
)

// These tables are the acceptance criteria from the ticket. Each row says
// what we expect and why, so a failure tells you which rule is wrong.

func TestValidateEmail_Valid(t *testing.T) {
	tests := []struct {
		email string
		why   string
	}{
		{"ann@example.com", "a normal address"},
		{"  ann@example.com  ", "surrounding spaces are trimmed first"},
		{"\tann@example.com\n", "surrounding tabs and newlines count as spaces too"},
		{"a.b-c_d+tag@sub.example.co.uk", "dots, hyphens, underscores and + are allowed"},
		{"x@y.io", "exactly 6 characters is the minimum length"},
		{"UPPER@EXAMPLE.COM", "upper case is fine"},
		{"o'brien@example.ie", "an apostrophe is printable ASCII and not forbidden"},
		{"1234@5678", "the rules don't require letters or a dot in the domain"},
		{"!#$%&*@example.com", "these symbols are printable ASCII and not forbidden"},
		{strings.Repeat("a", 64) + "@" + strings.Repeat("b", 186) + ".com", "exactly 255 characters is the maximum length"},
	}

	for _, tt := range tests {
		t.Run(tt.email, func(t *testing.T) {
			if err := ValidateEmail(tt.email); err != nil {
				t.Errorf("ValidateEmail(%q) = %v, want nil\n why it's valid: %s", tt.email, err, tt.why)
			}
		})
	}
}

func TestValidateEmail_Invalid(t *testing.T) {
	tests := []struct {
		email string
		why   string
	}{
		{"", "empty input"},
		{"     ", "only spaces is empty after trimming"},
		{"a@b.c", "5 characters is below the minimum of 6"},
		{strings.Repeat("a", 64) + "@" + strings.Repeat("b", 187) + ".com", "256 characters is above the maximum of 255"},
		{"ann smith@example.com", "a space inside the address"},
		{"ann@exa mple.com", "a space inside the domain"},
		{"ann\t@example.com", "a tab (ASCII 9) is below 33"},
		{"ann@example.com\x7f", "DEL (ASCII 127) is above 126"},
		{"ann@exämple.com", "ä is not ASCII"},
		{`"ann"@example.com`, `" is forbidden`},
		{"ann(x)@example.com", "( and ) are forbidden"},
		{"ann@[10.0.0.1]", "[ and ] are forbidden"},
		{"ann;x@example.com", "; is forbidden"},
		{"ann:x@example.com", ": is forbidden"},
		{"<ann@example.com>", "< and > are forbidden"},
		{`ann\x@example.com`, `\ is forbidden`},
		{"ann,bob@example.com", ", is forbidden"},
		{"annexample.com", "no @ at all"},
		{"ann@@example.com", "two @ signs"},
		{"a@b@example.com", "two @ signs, apart"},
		{"@example.com", "@ at the start"},
		{"annabel@", "@ at the end"},
		{"ann..x@example.com", "two dots in a row before the @"},
		{"ann@example..com", "two dots in a row after the @"},
		{".ann@example.com", "a dot at the start"},
		{"ann@example.com.", "a dot at the end"},
	}

	for _, tt := range tests {
		t.Run(fmt.Sprintf("%q", tt.email), func(t *testing.T) {
			err := ValidateEmail(tt.email)
			if err == nil {
				t.Fatalf("ValidateEmail(%q) = nil, want an error\n why it's invalid: %s", tt.email, tt.why)
			}
			var ve *ValidationError
			if !errors.As(err, &ve) {
				t.Fatalf("ValidateEmail(%q) returned %T (%v); want a *ValidationError so handlers can use errors.As", tt.email, err, err)
			}
			if ve.Field != "email" {
				t.Errorf("ValidationError.Field = %q, want %q", ve.Field, "email")
			}
			if ve.Reason == "" {
				t.Errorf("ValidationError.Reason is empty; tell the user what's wrong (%s)", tt.why)
			}
		})
	}
}

func TestValidationError_Message(t *testing.T) {
	err := error(&ValidationError{Field: "email", Reason: "must contain exactly one @"})
	msg := err.Error()
	if !strings.Contains(msg, "email") || !strings.Contains(msg, "must contain exactly one @") {
		t.Errorf("Error() = %q; it should mention both the field and the reason", msg)
	}
}

func TestValidateTarget(t *testing.T) {
	allowed := []string{"email", "sms"}

	valid := []struct {
		target string
		why    string
	}{
		{"email", "exact match"},
		{"sms", "exact match"},
		{" SMS ", "case and surrounding spaces are ignored"},
	}
	for _, tt := range valid {
		t.Run("valid "+tt.target, func(t *testing.T) {
			if err := ValidateTarget(tt.target, allowed); err != nil {
				t.Errorf("ValidateTarget(%q, %v) = %v, want nil (%s)", tt.target, allowed, err, tt.why)
			}
		})
	}

	invalid := []struct {
		target  string
		allowed []string
		why     string
	}{
		{"", allowed, "empty target"},
		{"   ", allowed, "only spaces"},
		{"push", allowed, "not in the allowed list"},
		{"e-mail", allowed, "close isn't good enough"},
		{"email", nil, "nothing is allowed when the list is empty"},
	}
	for _, tt := range invalid {
		t.Run(fmt.Sprintf("invalid %q", tt.target), func(t *testing.T) {
			err := ValidateTarget(tt.target, tt.allowed)
			if err == nil {
				t.Fatalf("ValidateTarget(%q, %v) = nil, want an error (%s)", tt.target, tt.allowed, tt.why)
			}
			var ve *ValidationError
			if !errors.As(err, &ve) {
				t.Fatalf("ValidateTarget returned %T, want *ValidationError", err)
			}
			if ve.Field != "target" {
				t.Errorf("Field = %q, want %q", ve.Field, "target")
			}
		})
	}

	t.Run("reason lists the allowed values", func(t *testing.T) {
		err := ValidateTarget("push", allowed)
		var ve *ValidationError
		if !errors.As(err, &ve) {
			t.Fatalf("ValidateTarget returned %T, want *ValidationError", err)
		}
		if !strings.Contains(ve.Reason, "email") || !strings.Contains(ve.Reason, "sms") {
			t.Errorf("Reason = %q; it should list the allowed values so the caller can fix the request", ve.Reason)
		}
	})
}
