package signup

import (
	"errors"
	"fmt"
	"slices"
	"strings"
)

// ErrInvalidEmail is wrapped by every error ValidateEmail returns, so callers
// can check it with errors.Is and still show the specific reason to the user.
var ErrInvalidEmail = errors.New("invalid email")

// ErrInvalidTarget is wrapped by every error ValidateTarget returns.
var ErrInvalidTarget = errors.New("invalid target")

// AllowedTargets lists the client apps that may start a sign-up.
var AllowedTargets = []string{"juniper-ios", "juniper-android"}

// forbiddenEmailChars are printable ASCII characters we still refuse, because
// they only appear in quoted or bracketed addresses that our mail provider
// rejects anyway.
const forbiddenEmailChars = `",()[];:<>\`

// ValidateEmail trims surrounding whitespace from raw and checks it against the
// sign-up rules. It returns the trimmed address, or an error wrapping
// ErrInvalidEmail that explains which rule failed.
//
// Rules:
//   - 6 to 255 characters (after trimming)
//   - only ASCII 33..126, excluding the characters in forbiddenEmailChars
//   - exactly one '@', with something on both sides
//   - no "..", and neither the local part nor the domain starts or ends with '.'
func ValidateEmail(raw string) (string, error) {
	email := strings.TrimSpace(raw)

	if n := len(email); n < 6 || n > 255 {
		return "", fmt.Errorf("%w: must be between 6 and 255 characters", ErrInvalidEmail)
	}

	// Index bytes, not runes: anything outside ASCII 33..126 is invalid, and
	// every byte of a multi-byte UTF-8 rune is >= 128, so it is caught here.
	for i := 0; i < len(email); i++ {
		c := email[i]
		if c < 33 || c > 126 {
			return "", fmt.Errorf("%w: contains a space or non-ASCII character", ErrInvalidEmail)
		}
		if strings.IndexByte(forbiddenEmailChars, c) >= 0 {
			return "", fmt.Errorf("%w: must not contain %q", ErrInvalidEmail, c)
		}
	}

	if strings.Count(email, "@") != 1 {
		return "", fmt.Errorf("%w: must contain exactly one '@'", ErrInvalidEmail)
	}
	local, domain, _ := strings.Cut(email, "@")
	if local == "" || domain == "" {
		return "", fmt.Errorf("%w: '@' cannot be at the start or end", ErrInvalidEmail)
	}

	if strings.Contains(email, "..") {
		return "", fmt.Errorf("%w: must not contain consecutive dots", ErrInvalidEmail)
	}
	for _, part := range []string{local, domain} {
		if strings.HasPrefix(part, ".") || strings.HasSuffix(part, ".") {
			return "", fmt.Errorf("%w: a dot cannot be next to '@' or at either end", ErrInvalidEmail)
		}
	}

	return email, nil
}

// ValidateTarget reports whether target is one of AllowedTargets (an exact,
// case-sensitive match).
func ValidateTarget(target string) error {
	if !slices.Contains(AllowedTargets, target) {
		return fmt.Errorf("%w: must be one of %s", ErrInvalidTarget, strings.Join(AllowedTargets, ", "))
	}
	return nil
}
