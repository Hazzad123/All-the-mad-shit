// Package validateemail checks sign-up input before it reaches the rest of
// the system.
package validateemail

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

// Error implements the error interface.
func (e *ValidationError) Error() string {
	// TODO: return a message that includes both the field and the reason.
	return ""
}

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
	// TODO: trim s, then check each rule in turn, returning a
	// *ValidationError for the first one that fails.
	return nil
}

// ValidateTarget checks that target (for example the channel a code is sent
// to, such as "email" or "sms") is one of allowed. Matching ignores case and
// surrounding spaces. It returns a *ValidationError with Field "target".
func ValidateTarget(target string, allowed []string) error {
	// TODO: trim target, reject empty, then look for it in allowed.
	return nil
}
