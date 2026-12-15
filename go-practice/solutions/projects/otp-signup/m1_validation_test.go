package signup

import (
	"errors"
	"net/http"
	"strings"
	"testing"
)

func TestM1_ValidateEmail_Valid(t *testing.T) {
	tests := []struct {
		name, in, want string
	}{
		{"plain address", "ana@juniper.health", "ana@juniper.health"},
		{"surrounding whitespace is trimmed", "  ana@juniper.health\t\n", "ana@juniper.health"},
		{"case is kept", "Ana.Silva@Juniper.Health", "Ana.Silva@Juniper.Health"},
		{"shortest allowed (6 chars)", "a@b.co", "a@b.co"},
		{"plus tag", "ana+signup@juniper.health", "ana+signup@juniper.health"},
		{"apostrophe is allowed", "o'brien@juniper.health", "o'brien@juniper.health"},
		{"other printable symbols", "a!#$%&*=?^_`{|}~-@x.io", "a!#$%&*=?^_`{|}~-@x.io"},
		{"dots inside both parts", "ana.b.silva@mail.juniper.health", "ana.b.silva@mail.juniper.health"},
		{"longest allowed (255 chars)", strings.Repeat("a", 250) + "@x.io", strings.Repeat("a", 250) + "@x.io"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := ValidateEmail(tt.in)
			if err != nil {
				t.Fatalf("ValidateEmail(%q) returned error %v; this address should be accepted", tt.in, err)
			}
			if got != tt.want {
				t.Errorf("ValidateEmail(%q) = %q, want %q (trimmed, otherwise unchanged)", tt.in, got, tt.want)
			}
		})
	}
}

func TestM1_ValidateEmail_Invalid(t *testing.T) {
	tests := []struct {
		name, in, why string
	}{
		{"empty", "", "shorter than 6 characters"},
		{"only whitespace", "      ", "empty after trimming"},
		{"too short", "a@b.c", "5 characters; the minimum is 6"},
		{"too long", strings.Repeat("a", 251) + "@x.io", "256 characters; the maximum is 255"},
		{"space inside", "ana silva@x.io", "space (ASCII 32) is outside 33..126"},
		{"tab inside", "ana\tsilva@x.io", "tab is outside 33..126"},
		{"non-ASCII letter", "anä@juniper.health", "ä is not ASCII"},
		{"DEL character", "ana\x7f@x.io", "DEL (127) is outside 33..126"},
		{"double quote", `"ana"@x.io`, `" is forbidden`},
		{"comma", "ana,b@x.io", ", is forbidden"},
		{"parentheses", "ana(b)@x.io", "( and ) are forbidden"},
		{"square brackets", "ana@[10.0.0.1]", "[ and ] are forbidden"},
		{"semicolon", "ana;b@x.io", "; is forbidden"},
		{"colon", "ana:b@x.io", ": is forbidden"},
		{"angle brackets", "<ana@x.io>", "< and > are forbidden"},
		{"backslash", `ana\b@x.io`, `\ is forbidden`},
		{"no @", "ana.juniper.health", "needs exactly one @"},
		{"two @", "ana@b@x.io", "needs exactly one @"},
		{"@@", "ana@@x.io", "needs exactly one @"},
		{"@ at start", "@juniper.health", "nothing before the @"},
		{"@ at end", "ana.silva@", "nothing after the @"},
		{"consecutive dots in local part", "ana..silva@x.io", "no consecutive dots"},
		{"consecutive dots in domain", "ana@juniper..health", "no consecutive dots"},
		{"starts with dot", ".ana@x.io", "no dot at the start"},
		{"ends with dot", "ana@x.io.", "no dot at the end"},
		{"dot before @", "ana.@x.io", "local part can't end with a dot"},
		{"dot after @", "ana@.x.io", "domain can't start with a dot"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := ValidateEmail(tt.in)
			if err == nil {
				t.Fatalf("ValidateEmail(%q) = %q, nil; want an error because %s", tt.in, got, tt.why)
			}
			if !errors.Is(err, ErrInvalidEmail) {
				t.Errorf("ValidateEmail(%q) error = %v; want it to wrap ErrInvalidEmail (fmt.Errorf with %%w) so callers can use errors.Is", tt.in, err)
			}
			if got != "" {
				t.Errorf("ValidateEmail(%q) returned %q with an error; return \"\" when invalid", tt.in, got)
			}
		})
	}
}

func TestM1_ValidateTarget(t *testing.T) {
	tests := []struct {
		target string
		ok     bool
	}{
		{"juniper-ios", true},
		{"juniper-android", true},
		{"", false},
		{"juniper-web", false},
		{"Juniper-IOS", false},
		{" juniper-ios", false},
	}
	for _, tt := range tests {
		t.Run(tt.target, func(t *testing.T) {
			err := ValidateTarget(tt.target)
			switch {
			case tt.ok && err != nil:
				t.Errorf("ValidateTarget(%q) = %v, want nil: it is in AllowedTargets", tt.target, err)
			case !tt.ok && err == nil:
				t.Errorf("ValidateTarget(%q) = nil, want an error: only exact matches from AllowedTargets are allowed", tt.target)
			case !tt.ok && !errors.Is(err, ErrInvalidTarget):
				t.Errorf("ValidateTarget(%q) error = %v, want it to wrap ErrInvalidTarget", tt.target, err)
			}
		})
	}
}

func TestM1_StartRejectsBadInput(t *testing.T) {
	tests := []struct {
		name, body string
	}{
		{"malformed JSON", `{"email": "ana@x.io",`},
		{"not an object", `"ana@x.io"`},
		{"empty body", ``},
		{"missing email", `{"target": "juniper-ios"}`},
		{"invalid email", `{"email": "ana..silva@x.io", "target": "juniper-ios"}`},
		{"missing target", `{"email": "ana@juniper.health"}`},
		{"unknown target", `{"email": "ana@juniper.health", "target": "juniper-web"}`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			env := newTestEnv(t)
			rec := env.do(http.MethodPost, "/v1/auth/code/start", tt.body)
			wantError(t, rec, http.StatusBadRequest)
			if n := len(env.mailer.Sent()); n != 0 {
				t.Errorf("mailer sent %d messages for a bad request; it must not send anything", n)
			}
		})
	}
}

func TestM1_StartErrorMessageExplainsEmailProblem(t *testing.T) {
	env := newTestEnv(t)
	rec := env.do(http.MethodPost, "/v1/auth/code/start", `{"email": "ana@@x.io", "target": "juniper-ios"}`)
	msg := wantError(t, rec, http.StatusBadRequest)
	if !strings.Contains(strings.ToLower(msg), "email") {
		t.Errorf("message = %q; want it to mention the email, so the app can show the user what to fix", msg)
	}
}
