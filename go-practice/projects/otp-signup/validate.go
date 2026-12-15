package signup

import (
	"errors"
)

// ErrInvalidEmail is wrapped by every error ValidateEmail returns, so callers
// can check it with errors.Is and still show the specific reason to the user.
var ErrInvalidEmail = errors.New("invalid email")

// ErrInvalidTarget is wrapped by every error ValidateTarget returns.
var ErrInvalidTarget = errors.New("invalid target")

// AllowedTargets lists the client apps that may start a sign-up.
var AllowedTargets = []string{"juniper-ios", "juniper-android"}

// forbiddenEmailChars are printable ASCII characters we still refuse.
const forbiddenEmailChars = `",()[];:<>\`

// ValidateEmail trims surrounding whitespace from raw and checks it against the
// sign-up rules. It returns the trimmed address, or "" and an error wrapping
// ErrInvalidEmail that explains which rule failed
// (e.g. fmt.Errorf("%w: must contain exactly one '@'", ErrInvalidEmail)).
//
// Rules:
//   - 6 to 255 characters (after trimming)
//   - only ASCII 33..126, excluding the characters in forbiddenEmailChars
//   - exactly one '@', with something on both sides
//   - no "..", and neither the local part nor the domain starts or ends with '.'
func ValidateEmail(raw string) (string, error) {
	// TODO: implement (M1).
	return "", errors.New("not implemented")
}

// ValidateTarget returns nil if target is exactly one of AllowedTargets, and
// otherwise an error wrapping ErrInvalidTarget.
func ValidateTarget(target string) error {
	// TODO: implement (M1).
	return errors.New("not implemented")
}
