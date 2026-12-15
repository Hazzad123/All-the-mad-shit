// Package validateemail checks sign-up input before it reaches the rest of
// the system.
package validateemail

import (
	"fmt"
	"strings"
)

// ValidationError describes one invalid input field. Handlers can turn it
// into a 400 response: {"field": "email", "message": "..."}.
//
// Callers find it with errors.As:
//
//	var ve *ValidationError
//	if errors.As(err, &ve) { ... ve.Field ... }
type ValidationError struct {
	Field  string // which input was wrong, e.g. "email"
	Reason string // a human-readable explanation, e.g. "must contain exactly one @"
}

// Error implements the error interface. It has a pointer receiver, so it is
// *ValidationError (not ValidationError) that satisfies error.
func (e *ValidationError) Error() string {
	return e.Field + " " + e.Reason
}

// forbidden lists printable ASCII characters that are not allowed.
const forbidden = `"()[];:<>\,`

// ValidateEmail checks s against Juniper Health's sign-up rules. It returns
// nil if s is acceptable, or a *ValidationError with Field "email".
//
// Rules, after trimming surrounding spaces:
//   - length 6 to 255 characters
//   - no spaces inside
//   - only ASCII 33-126, and none of " ( ) [ ] ; : < > \ ,
//   - exactly one @, not first or last
//   - no consecutive dots, and no dot first or last
func ValidateEmail(s string) error {
	s = strings.TrimSpace(s)

	// invalid is a tiny helper so each rule below is one readable line.
	invalid := func(reason string) error {
		return &ValidationError{Field: "email", Reason: reason}
	}

	if s == "" {
		return invalid("is required")
	}
	if len(s) < 6 {
		return invalid("must be at least 6 characters")
	}
	if len(s) > 255 {
		return invalid("must be at most 255 characters")
	}
	if strings.Contains(s, " ") {
		return invalid("must not contain spaces")
	}
	// Ranging over a string gives runes, so a multi-byte character like "é"
	// arrives as one value above 126 and is rejected.
	for _, r := range s {
		if r < 33 || r > 126 {
			return invalid(fmt.Sprintf("contains a character that is not allowed: %q", r))
		}
		if strings.ContainsRune(forbidden, r) {
			return invalid(fmt.Sprintf("must not contain %q", r))
		}
	}
	if strings.Count(s, "@") != 1 {
		return invalid("must contain exactly one @")
	}
	if strings.HasPrefix(s, "@") || strings.HasSuffix(s, "@") {
		return invalid("must have text before and after the @")
	}
	if strings.Contains(s, "..") {
		return invalid("must not contain two dots in a row")
	}
	if strings.HasPrefix(s, ".") || strings.HasSuffix(s, ".") {
		return invalid("must not start or end with a dot")
	}
	return nil
}

// ValidateTarget checks that target (for example the channel a code is sent
// to, such as "email" or "sms") is one of allowed. Matching ignores case and
// surrounding spaces. It returns a *ValidationError with Field "target".
func ValidateTarget(target string, allowed []string) error {
	t := strings.TrimSpace(target)
	if t == "" {
		return &ValidationError{Field: "target", Reason: "is required"}
	}
	for _, a := range allowed {
		if strings.EqualFold(t, a) {
			return nil
		}
	}
	return &ValidationError{
		Field:  "target",
		Reason: "must be one of: " + strings.Join(allowed, ", "),
	}
}
