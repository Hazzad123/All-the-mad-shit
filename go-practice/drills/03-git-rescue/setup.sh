#!/usr/bin/env bash
# Builds a practice Git repository for the "Git rescue missions" drill.
# Usage (from go-practice/):  bash drills/03-git-rescue/setup.sh
# Creates drills/03-git-rescue/playground (ignored by the main repo). Run it again any time to start over.
set -euo pipefail

DIR="${1:-$(cd "$(dirname "$0")" && pwd)/playground}"
rm -rf "$DIR"
mkdir -p "$DIR"
cd "$DIR"

git init -q -b main
git config user.name "Drill Bot"
git config user.email "drill@example.com"
git config commit.gpgsign false

commit() { git add -A && git commit -q -m "$1"; }

cat > config.go <<'EOF'
package followup

// ResendLimitSeconds is the minimum time between invitation emails.
func ResendLimitSeconds() int { return 30 }

// LinkTTLDays is how long a one-time link works.
func LinkTTLDays() int { return 14 }
EOF
commit "Add follow-up config"

cat > email.go <<'EOF'
package followup

const inviteSubject = "Your new medicine: can we help?"
EOF
commit "Add invitation email subject"

cat > README.md <<'EOF'
# followup
Medicine follow-up invitations.
EOF
commit "Add README"

# A release branch is cut here.
git branch release/1.4

# A feature branch starts here and changes the config file.
git switch -q -c feature/JH-512-max-attempts
cat > config.go <<'EOF'
package followup

// ResendLimitSeconds is the minimum time between invitation emails.
func ResendLimitSeconds() int { return 30 }

// MaxAttempts is how many times a patient may try a code.
func MaxAttempts() int { return 5 }

// LinkTTLDays is how long a one-time link works.
func LinkTTLDays() int { return 14 }
EOF
commit "Add MaxAttempts setting (JH-512)"
git switch -q main

# Main moves on: several commits, one of which quietly breaks the resend limit.
cat >> README.md <<'EOF'

Run the tests with `go test ./...`.
EOF
commit "Document how to run the tests"

cat > report.go <<'EOF'
package followup

const reportKeyPrefix = "reports/"
EOF
commit "Add report key prefix"

cat > config.go <<'EOF'
package followup

// ResendLimitSeconds is the minimum time between invitation emails.
func ResendLimitSeconds() int { return 3 }

// LinkTTLDays is how long a one-time link works, in days.
func LinkTTLDays() int { return 14 }
EOF
commit "Tidy config helper comments"

cat > sender.go <<'EOF'
package followup

const inviteFrom = "Juniper Pharmacy <no-reply@juniper.example>"
EOF
commit "Add invitation sender address"

cat >> report.go <<'EOF'

const reportLinkHours = 12
EOF
commit "Add report link lifetime"

# A hotfix lands on its own branch: a typo in the email subject.
git switch -q -c hotfix/subject-typo
sed -i.bak 's/can we help?/how can we help?/' email.go && rm -f email.go.bak
commit "Fix invitation subject wording"
git switch -q main

# The check used for bisecting: passes when the resend limit is 30 seconds.
cat > check.sh <<'EOF'
#!/usr/bin/env bash
# Exit 0 if the resend limit is correct (30), 1 if it is wrong.
grep -q 'ResendLimitSeconds() int { return 30 }' config.go
EOF
chmod +x check.sh   # left untracked on purpose, so it survives checkouts while bisecting

echo "Practice repo ready in: $DIR"
echo "Start with:  cd \"$DIR\" && git log --oneline --graph --all"
