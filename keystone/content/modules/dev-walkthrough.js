/* Module: dev-walkthrough — Ticket to Production: Worked Examples.  Schema: docs/CONTENT_GUIDE.md.  Check with: node tools/validate.mjs dev-walkthrough */

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('wt-feature-endpoint', {
  eli5: 'We take one real-looking ticket, an endpoint that emails someone a six-digit sign-in code, and walk it all the way from “what does this even mean?” to tested, reviewed code.',

  cards: [
    { kind: 'concept', title: 'The ticket lands on your board',
      body: 'Monday morning at Juniper Health. This is assigned to you. Read it once, slowly, and notice every word you would have to look up. **Tap the highlighted lines.**',
      code: { lang: 'text', src: `
        AUTH-1042 · Story · accounts-auth · Priority: High
        Passwordless sign-in: POST /v2/auth/code/start

        As a member, I want to sign in with a code sent to my
        email, so I don't need to remember a password.

        Acceptance criteria
        1. Valid email + known clientId -> 200 with challengeId,
           resendInSeconds (30) and expiresInSeconds (900).
        2. Invalid email or unknown clientId -> 400 + error code.
        3. Same email again within 30 s -> 429 with Retry-After.
           No new email is sent.
        4. The OTP is 6 digits, single use, valid for 15 min.
        5. Unknown emails get the same 200 (no enumeration);
           we create a "prospect" record instead of a user.
        6. Email service unavailable -> 503; anything else -> 500.

        Tech notes: v2 gateway is a thin proxy. Challenges live
        in the KV store with TTL. See Femi's design comment.
        Open question: max verify attempts? (see AUTH-1043)`,
        notes: {
          2: '`POST /v2/auth/code/start`: the **v2** prefix is the API version; this path is one of two steps (start, then verify in another ticket).',
          8: '**clientId** names *which app* is calling (web, iOS, Android). **challengeId** is the ID of this one sign-in attempt.',
          11: '**429 Too Many Requests** plus a **Retry-After** header telling the app how many seconds to wait.',
          13: '**OTP** = one-time password: a code that works once and then dies.',
          14: '**Enumeration**: an attacker trying emails to discover who has an account. Same response either way stops that.',
          18: '**Thin proxy**: the gateway passes the request through with almost no logic, so validation is *our* job.',
          19: '**KV store** = key-value store. **TTL** = time to live: the record deletes itself later.',
          20: 'An **open question** someone already spotted. It belongs to the verify ticket, so it doesn’t block you.'
        } } },

    { kind: 'example', title: 'The tech lead’s design comment',
      body: 'Under the ticket, the tech lead has left design notes. This is where most of the *how* lives. **Tap the lines.**',
      code: { lang: 'text', src: `
        Femi (tech lead):
        - Code: 6 digits from crypto/rand. Never math/rand.
        - Store HMAC-SHA256(secret, challengeId + code), never
          the code itself. Secret comes from the secrets manager.
        - Two records:
            CHALLENGE#<id>  hash, subject, attempts, expiresAt
            RESEND#<email>  written only if absent or expired
          The conditional write IS the rate limit.
        - Existing user -> subject user#<id>.
          New email -> create prospect#<id>, same response.
        - Send via notifications POST /v1/emails, 2 s timeout.
          Timeout or 5xx -> delete both records, return 503.
        - Log challengeId only. Never the code or full email.
        - Ship behind flag auth.code_signin. Small PRs please.`,
        notes: {
          2: '`crypto/rand` is unpredictable. `math/rand` is fine for games, not secrets: its output can be predicted.',
          3: '**HMAC** = a hash keyed with a secret. A leaked database can’t be brute-forced without the secret, and no plain codes sit on disk.',
          6: 'The record **is** the session of this sign-in attempt. `attempts` is for the verify endpoint (AUTH-1043).',
          7: 'One small record per email, living for 30 s. If it already exists, it’s too soon: 429.',
          8: 'A **conditional write** only succeeds if a condition holds. Two requests racing can’t both win, which a read-then-write could not promise.',
          12: 'If the email never went out, clean up, so the user can immediately try again instead of being told to wait 30 s for an email that never came.',
          14: 'A **feature flag** lets you merge unfinished work without users seeing it.'
        } } },

    { kind: 'metaphor', title: 'The cloakroom with a whisper',
      body: `Think of a cloakroom at a busy venue.

        - You hand over your coat and get a **numbered ticket**. That’s the **challengeId**: not secret, just a reference.
        - The attendant also whispers a **secret word** to your phone. That’s the **code**.
        - The attendant doesn’t write the word down. They write a **fingerprint** of it that only works with their private stamp: the **HMAC hash**.
        - After 15 minutes the hook is cleared (**expiry**). Ask for a second word within 30 seconds and you’re told to wait (**429**).

        Where it stops: a real cloakroom doesn’t care if strangers ask whether *you* have a coat there. We do, which is why everyone gets the same answer.` },

    { kind: 'concept', title: 'Questions to ask before you write code',
      body: `The ticket is good, but reading it carefully turns up gaps. Write these as comments on the ticket, to the person who can decide:

        - **Email matching:** is \`Sam@Example.com\` the same as \`sam@example.com\`? (Almost always yes: trim and lower-case before anything else.)
        - **Which clientIds are valid?** A config list? Who adds new apps?
        - **Rate limit scope:** only per email, or per IP address too? (Per email alone lets one attacker spray many emails.)
        - **Prospects:** who else reads prospect records, and do they expire?
        - **Metrics:** do product want "codes sent" split by user vs prospect?
        - **Secret rotation:** what happens to live codes when the HMAC secret changes?

        You don’t need every answer to start. You do need them before the PR that depends on them.` },

    { kind: 'code', title: 'The contract: what goes in and what comes out',
      body: 'Agree this first; everything else hangs off it. **Tap the lines.**',
      code: { lang: 'http', src: `
        POST /v2/auth/code/start
        Content-Type: application/json

        {"email": "sam@example.com", "clientId": "web"}

        HTTP/1.1 200 OK
        {"challengeId": "c_9f2e7a", "resendInSeconds": 30,
         "expiresInSeconds": 900}

        HTTP/1.1 429 Too Many Requests
        Retry-After: 21
        {"error": "resend_too_soon"}`,
        notes: {
          4: 'Two fields in. Both are validated by us, because the gateway is a thin proxy.',
          6: 'The same 200 whether `sam` is a member or a brand-new prospect. The body says nothing about which.',
          7: '`resendInSeconds` lets the app grey out its Resend button with a countdown, so most 429s never happen.',
          11: '**Retry-After** is in seconds: the time left in the 30 s window, not always 30.',
          12: 'A stable, machine-readable error code. The app switches on this, not on the human text.'
        } },
      note: '| Status | When |\n|---|---|\n| 200 | started (user or prospect) |\n| 400 | bad email or clientId |\n| 429 | too soon for this email |\n| 503 | email service down or timing out |\n| 500 | anything unexpected |' },

    { kind: 'sequence', title: 'One request, start to finish',
      body: 'The happy path, with the decisions on the way. Step through it.',
      actors: ['App', 'accounts-auth', 'KV store', 'notifications'],
      steps: [
        { from: 0, to: 1, label: 'POST /v2/auth/code/start', note: 'Through the gateway, untouched. First: parse JSON, normalise the email, check the clientId. Bad input → **400** before touching anything else.' },
        { from: 1, to: 2, label: 'put RESEND#email if absent/expired', note: 'The **conditional write**. If it fails, a code was sent less than 30 s ago → **429** with Retry-After.' },
        { from: 1, to: 2, label: 'get user by email', note: 'Known user → subject `user#123`. Unknown → create a **prospect**. The caller never learns which.' },
        { at: 1, label: '6 digits from crypto/rand, HMAC it', note: 'The plain code exists only in memory and in the email.' },
        { from: 1, to: 2, label: 'put CHALLENGE#id (hash, TTL)', note: 'Hash, subject, `attempts: 0`, `expiresAt` in 15 minutes.' },
        { from: 1, to: 3, label: 'POST /v1/emails (2 s timeout)', note: 'Timeout or 5xx → delete both records and return **503** so the user can try again straight away.' },
        { from: 1, to: 0, label: '200 {challengeId, …}', dashed: true, note: 'Done. Log the challengeId and the outcome, never the code.' }
      ] },

    { kind: 'code', title: 'Generating and hashing the code',
      body: 'Small, but every line matters. **Tap them.**',
      code: { lang: 'go', src: `
        import (
        	"crypto/hmac"
        	"crypto/rand"
        	"crypto/sha256"
        	"encoding/hex"
        	"fmt"
        	"math/big"
        )

        func newCode() (string, error) {
        	n, err := rand.Int(rand.Reader, big.NewInt(1_000_000))
        	if err != nil {
        		return "", fmt.Errorf("generate code: %w", err)
        	}
        	return fmt.Sprintf("%06d", n.Int64()), nil
        }

        func hashCode(secret []byte, challengeID, code string) string {
        	m := hmac.New(sha256.New, secret)
        	m.Write([]byte(challengeID + ":" + code))
        	return hex.EncodeToString(m.Sum(nil))
        }`,
        notes: {
          3: '**crypto/rand**, the cryptographically secure generator. Importing `math/rand` here is a classic review comment.',
          11: 'A uniform number from 0 to 999,999. Using `% 1000000` on random bytes would make some codes slightly more likely.',
          15: '`%06d` pads with zeros, so 4821 becomes `004821`. Without it, some codes would be 4 or 5 digits.',
          20: 'Including the challengeId means the same code in two challenges hashes differently.',
          21: 'Hex so it stores neatly as a string. Verifying later compares hashes with `hmac.Equal`, which takes the same time whether they match early or late.'
        } } },

    { kind: 'code', title: 'The storage records',
      body: 'What actually sits in the key-value store. **Tap the lines.**',
      code: { lang: 'json', src: `
        {
          "pk": "CHALLENGE#c_9f2e7a",
          "codeHash": "5b1f0c…e9",
          "subject": "prospect#p_71aa",
          "clientId": "web",
          "attempts": 0,
          "expiresAt": 1765716900,
          "ttl": 1765720500
        }
        {
          "pk": "RESEND#sam@example.com",
          "resendAt": 1765716030,
          "ttl": 1765716030
        }`,
        notes: {
          3: 'Only the hash. Someone reading the table can’t sign in as anyone.',
          4: '`subject` points at the user or prospect this code will sign in. Verify (AUTH-1043) uses it.',
          6: 'Verify increments this and gives up after the limit (the open question).',
          7: '**Your code checks this** on every verify. Unix seconds, 15 minutes from now.',
          8: 'The store’s **TTL** for clean-up, deliberately later. TTL deletion in many stores, DynamoDB included, runs in the background and can lag, so never rely on it for expiry.',
          12: 'The write condition is “no record, or `resendAt` has passed”, for the same reason: an expired record may still be lying around.'
        } } },

    { kind: 'code', title: 'Acceptance criteria → a test table',
      body: 'Each criterion becomes rows in a Go **table-driven test**. Add a row, get a test. **Tap the lines.**',
      code: { lang: 'go', src: `
        func TestStart_Validation(t *testing.T) {
        	tests := []struct {
        		name string
        		body string
        		want int
        	}{
        		{"valid", \`{"email":"sam@example.com","clientId":"web"}\`, 200},
        		{"upper case email", \`{"email":"Sam@Example.com","clientId":"web"}\`, 200},
        		{"missing email", \`{"clientId":"web"}\`, 400},
        		{"no domain", \`{"email":"sam@","clientId":"web"}\`, 400},
        		{"unknown client", \`{"email":"sam@example.com","clientId":"tv"}\`, 400},
        		{"not json", \`email=sam\`, 400},
        	}
        	for _, tt := range tests {
        		t.Run(tt.name, func(t *testing.T) {
        			srv := newTestServer(t) // fake store, fake mailer
        			rec := post(srv, "/v2/auth/code/start", tt.body)
        			if rec.Code != tt.want {
        				t.Errorf("got %d, want %d", rec.Code, tt.want)
        			}
        		})
        	}
        }`,
        notes: {
          7: 'Criterion 1, the happy path.',
          8: 'From your clarifying question about case. Tests record decisions.',
          11: 'Criterion 2: unknown clientId.',
          16: 'Fakes for the store and the mailer, so tests run fast and offline. Separate tests cover 429 (a fake clock), 503 (a mailer that times out) and "no code in the logs".'
        } } },

    { kind: 'steps', title: 'Slicing it into PRs',
      body: 'Each PR is small, tested, behind the flag, and mergeable on its own.',
      steps: [
        { title: 'PR 1: route, flag and contract', body: 'Handler behind `auth.code_signin`, JSON parsing, email and clientId validation, 400s. Validation test table. Returns a hard-coded 200 for now.' },
        { title: 'PR 2: code, hash and challenge record', body: '`newCode`, `hashCode`, the store method with `expiresAt` and TTL, user vs prospect lookup. Unit tests for zero-padding and hashing.' },
        { title: 'PR 3: the resend limit', body: 'Conditional write on `RESEND#`, 429 with Retry-After, tests with a fake clock at 29 s and 30 s.' },
        { title: 'PR 4: sending the email', body: 'notifications client with a 2 s timeout, 503 and clean-up on failure, tests with a failing fake mailer, log checks.' },
        { title: 'Then: turn the flag on in staging', body: 'Try it end to end with curl, check the dashboards and logs, then ask product to switch it on for real users.' }
      ] },

    { kind: 'pitfall', title: 'Gotchas that show up in review',
      body: `- **\`math/rand\`** for the code. Predictable. Use \`crypto/rand\`.
        - **Logging the code** or the full email "just while debugging". It ships.
        - **Read, then write** for the resend limit. Two fast requests both read "nothing there" and both send. Use the conditional write.
        - **Trusting TTL** to expire codes. Check \`expiresAt\` yourself.
        - **Different responses** for members and prospects (or a much slower one). That leaks who has an account.
        - **Forgetting to normalise** the email, so \`Sam@\` dodges the rate limit for \`sam@\`.
        - **Leaving the resend record** after the email failed, so the user waits 30 s for nothing.

        In the lab that follows, you can request codes, hit the resend limit, let codes expire, run out of attempts and see why only a hash is stored.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`go crypto/rand Int uniform random number\`
        - \`go hmac sha256 example\`
        - \`http 429 Retry-After header\`
        - \`user enumeration passwordless login\`
        - \`dynamodb conditional put attribute_not_exists\`
        - \`go table driven tests httptest\`

        Read the **crypto/rand**, **crypto/hmac** and **net/http/httptest** package docs on pkg.go.dev, and the **DynamoDB Developer Guide** on condition expressions and TTL. Practice: the \`otp-signup\` project in the Go practice folder builds this endpoint step by step.` }
  ],

  links: [
    { label: 'crypto/rand package docs', url: 'https://pkg.go.dev/crypto/rand' },
    { label: 'crypto/hmac package docs', url: 'https://pkg.go.dev/crypto/hmac' }
  ],

  activities: [
    { type: 'bucket', after: 1, prompt: 'Sort these lines from AUTH-1042 and its comments.', buckets: ['Acceptance criterion', 'Tech note / design', 'Open question'],
      items: [
        ['Same email within 30 s → 429 with Retry-After', 0],
        ['Unknown emails get the same 200 response', 0],
        ['Email service unavailable → 503', 0],
        ['Store HMAC-SHA256 of the code, never the code', 1],
        ['The conditional write is the rate limit', 1],
        ['Ship behind flag auth.code_signin', 1],
        ['Max verify attempts?', 2],
        ['Is the rate limit per email only, or per IP too?', 2]
      ],
      explain: 'Acceptance criteria describe behaviour you can test from outside. Tech notes describe *how* it’s built. Open questions are decisions nobody has made yet; they need an owner and an answer.' },

    { type: 'match', after: 2, prompt: 'Decode the ticket’s jargon.',
      pairs: [['OTP', 'A code that works once, then dies'], ['challengeId', 'The ID of this one sign-in attempt'], ['clientId', 'Which app is calling: web, iOS, Android'], ['Thin proxy', 'Passes requests on with almost no logic'], ['TTL', 'When the store deletes the record by itself'], ['Enumeration', 'Probing emails to learn who has an account']] },

    { type: 'short', after: 4, q: 'The same email asks for a code 12 seconds after the last one. What status code does the endpoint return?', accept: ['429'], hint: 'Too Many Requests.',
      explain: '**429 Too Many Requests**, with `Retry-After: 18`: the seconds left in the 30-second window.' },

    { type: 'cloze', code: true, text: `n, err := rand.Int(rand.{{Reader}}, big.NewInt(1_000_000))
if err != nil {
	return "", err
}
code := fmt.Sprintf("{{%06d}}", n.Int64())
m := hmac.New({{sha256.New}}, secret)`,
      distractors: ['%d', 'Seed', 'md5.New', '%6s'],
      explain: '`rand.Reader` is crypto/rand’s secure source. `%06d` keeps leading zeros so every code has 6 digits. `sha256.New` is the hash HMAC uses here; MD5 is broken for security.' },

    { type: 'spot', prompt: 'A PR for AUTH-1042. Which line would you block on?',
      code: { lang: 'go', src: `
        code, err := newCode()
        if err != nil {
        	return fmt.Errorf("start challenge: %w", err)
        }
        ch := Challenge{ID: newID(), Subject: subj, Attempts: 0}
        ch.CodeHash = hashCode(s.secret, ch.ID, code)
        ch.ExpiresAt = now.Add(15 * time.Minute).Unix()
        s.log.Info("challenge created", "id", ch.ID, "code", code)
        return s.store.PutChallenge(ctx, ch)` },
      lines: [8],
      explain: 'It logs the plain code. Anyone who can read the logs could sign in as that user, which undoes all the care taken to store only a hash. Log the challenge ID alone.' },

    { type: 'mcq', q: 'The store deletes records using TTL. Why must the code still check `expiresAt` itself?',
      options: ['TTL deletion runs in the background and can lag, so an expired record may still be read', 'TTL only works on records that have been read at least once', 'TTL deletes records immediately, so `expiresAt` is just for logging', 'TTL is measured in milliseconds but `expiresAt` is in seconds'],
      answer: 0,
      why: [null, 'TTL does not depend on reads; it is a background clean-up.', 'If it were exact the check would be redundant, but it isn’t exact. That is the trap.', 'Unit mix-ups are a real bug, but not the reason you check expiry in code.'],
      explain: 'TTL is **clean-up**, not a timer. In many stores, DynamoDB included, deletion happens some time after the TTL passes, so expiry must be enforced by your code.' },

    { type: 'order', prompt: 'Order the PRs so each one can merge safely on its own.',
      items: ['Route behind a feature flag, with request validation and 400s', 'Code generation, hashing and the challenge record', 'Resend limit with a conditional write and 429', 'Email sending with a timeout, 503 and clean-up', 'Turn the flag on in staging and test end to end'],
      explain: 'Contract first, so later PRs have something to plug into; then storage; then the rate limit and the external call, which have the trickiest failure cases; then switch it on where it’s safe to test.' },

    { type: 'scenario', title: 'AUTH-1042 in staging', intro: 'Your four PRs are merged and the flag is on in staging. QA starts testing, and a few surprises arrive.',
      meters: { 'security': 70, 'user experience': 60 },
      steps: [
        { text: 'QA notices that `POST /start` with an unknown email takes ~40 ms, but a known member takes ~400 ms (the user lookup calls another service). Does it matter?',
          choices: [
            { label: 'Yes: timing leaks who has an account. Make both paths do similar work, or send asynchronously', score: 2, effects: { 'security': 20 }, feedback: 'Exactly. Identical bodies don’t help if the clock gives the answer away. Ask the tech lead which fix they prefer and record it on the ticket.' },
            { label: 'No: the response body is identical, which is what the criterion says', score: 0, effects: { 'security': -25 }, feedback: 'The criterion’s *purpose* is to stop enumeration. A 10× timing gap lets a script tell members from strangers.' },
            { label: 'Add a random sleep to every response', score: 1, effects: { 'security': 5, 'user experience': -10 }, feedback: 'It blurs the gap but doesn’t remove it, and everyone waits longer. Better to make both paths do the same work.' }
          ] },
        { text: 'The notifications service times out for a minute during a deploy. Users see 503. One user immediately taps Resend and gets 429. Why, and what do you do?',
          choices: [
            { label: 'The resend record wasn’t deleted on failure. Fix the clean-up and add a test for it', score: 2, effects: { 'user experience': 20 }, feedback: 'Found it: the clean-up deleted the challenge but not `RESEND#`. One line, one test, one happy user.' },
            { label: 'Tell the app to wait 30 s after any 503', score: 0, effects: { 'user experience': -15 }, feedback: 'That hides a server bug in every client. Fix it where it lives.' },
            { label: 'Lower the resend window to 5 s', score: 1, effects: { 'security': -10 }, feedback: 'Shorter waits but more email spam, and a change to the acceptance criteria nobody agreed to.' }
          ] },
        { text: 'Product asks for the flag to go to 100% today. What do you check first?',
          choices: [
            { label: 'Dashboards and logs from staging: error rates, 429s and 503s, and that no codes appear in logs', score: 2, effects: { 'security': 10, 'user experience': 10 }, feedback: 'Evidence before rollout. You also suggest starting with a small percentage of users.' },
            { label: 'That all the unit tests pass', score: 1, feedback: 'Necessary, but the tests already passed before staging found two bugs.' },
            { label: 'Nothing; it’s behind a flag, so we can turn it off', score: 0, effects: { 'user experience': -10 }, feedback: 'A flag makes rollback quick, not unnecessary. Look before you leap.' }
          ] }
      ],
      outro: 'Shipping a feature is reading the ticket, asking questions, slicing it, testing each criterion and then **watching it in a real environment**.' },

    { type: 'explain', prompt: 'Write the clarifying question you would add to AUTH-1042 about rate limiting, and say why it matters.',
      model: 'Should the 30-second resend limit be per email only, or also per IP address or per client? Per email alone stops one user being spammed, but an attacker could still ask for codes for thousands of different emails from one machine, costing us email sends and looking like spam.',
      keywords: ['per email', 'per IP', 'attacker', 'many emails', 'cost', 'spam'] }
  ],

  flashcards: [
    { q: 'Why generate one-time codes with crypto/rand rather than math/rand?', a: 'crypto/rand is unpredictable. math/rand’s output can be predicted, so an attacker could guess codes.' },
    { q: 'Why store an HMAC of the code instead of the code?', a: 'Someone who reads the database can’t use the codes, and without the secret they can’t brute-force the 6-digit hashes either.' },
    { q: 'Why does the code check expiresAt when the store has TTL?', a: 'TTL deletion runs in the background and can lag, so expired records may still be read. TTL is clean-up, not a timer.' },
    { q: 'How does a conditional write enforce the resend limit?', a: 'The resend record is written only if absent or expired. If two requests race, only one write succeeds; the other gets 429.' },
    { q: 'What stops user enumeration on a start-sign-in endpoint?', a: 'The same response, status and similar timing for known and unknown emails.' },
    { q: 'Which statuses does POST /v2/auth/code/start return?', a: '200 started, 400 bad input, 429 too soon (with Retry-After), 503 email service down, 500 anything unexpected.' }
  ],

  glossary: [
    { term: 'One-time password', def: 'A short code that works once, for a short time, usually sent by email or SMS to prove you own that address or phone.', like: 'A raffle ticket that is torn up once it’s used.', aka: ['OTP', 'one-time code'] },
    { term: 'Challenge (sign-in)', def: 'One in-progress sign-in attempt, with its ID, the hashed code, an expiry and an attempt count.', like: 'A cloakroom ticket waiting to be collected.', aka: ['challengeId', 'auth challenge'] },
    { term: 'Client ID', def: 'An identifier for which app (web, iOS, Android) is calling an API, so it can be checked and configured.', like: 'The name badge on a delivery driver.', aka: ['clientId', 'app client'] },
    { term: 'Passwordless sign-in', def: 'Signing in by proving you control an email address or phone, using a one-time code or link, with no password.', like: 'Being let in because you answered the phone the host rang.' },
    { term: 'User enumeration', def: 'An attack that probes an endpoint with many emails or usernames to find out which ones have accounts.', like: 'Ringing every doorbell to see who’s home.' },
    { term: 'Prospect', def: 'A record for someone who has started signing up but is not yet a full user.', like: 'A name on the guest list before they’ve arrived.' },
    { term: 'Conditional write', def: 'A database write that only succeeds if a condition is true, such as “this key doesn’t exist yet”, checked atomically.', like: 'Grabbing the last seat only if it’s still empty when you sit down.', aka: ['conditional put', 'conditional update'] },
    { term: 'Thin proxy', def: 'A gateway or service that forwards requests with little or no logic of its own.', like: 'A letterbox: it passes post through without reading it.' }
  ],

  takeaways: [
    'Read the ticket **and** the design comment; mark every unknown word.',
    'Agree the contract first: fields, statuses (200, 400, 429, 500, 503), error codes.',
    'Codes from `crypto/rand`, stored as an HMAC, expiry checked in code.',
    'Each acceptance criterion becomes rows in a test table; each slice becomes a PR.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('wt-bug', {
  eli5: 'Some people get thrown out of the app at random, nobody can make it happen on purpose, and we follow the clues in the logs until we find one server whose clock was wrong.',

  cards: [
    { kind: 'concept', title: '“Randomly logged out”',
      body: 'A bug ticket created from support conversations. It is vague, and that is normal. **Tap the lines.**',
      code: { lang: 'text', src: `
        AUTH-1107 · Bug · accounts-auth · Severity: Major
        Users sometimes get logged out of the iOS app

        Support has had ~30 contacts this week: members say the
        app "randomly" logs them out, sometimes minutes after
        signing in. Can't reproduce on our test phones.
        Started "last week or so"?

        Steps to reproduce: unknown
        Expected: stay signed in while the refresh token is valid
        Actual: sent back to the sign-in screen
        Attachments: 4 support transcripts (user IDs + times)`,
        notes: {
          1: '**Severity** is how bad it is for users. Being thrown out of a health app mid-task is bad, but no data is lost.',
          5: '"Can’t reproduce" is not a dead end. It means the conditions are not ordinary, which is itself a clue.',
          6: '"Last week" hints that something **changed**. Deploys, config, infrastructure.',
          9: 'The **refresh token** is the long-lived token the app swaps for new short-lived access tokens, so users don’t sign in again.',
          12: 'Gold dust: **user IDs and times**. With those you can find the exact requests in the logs.'
        } } },

    { kind: 'metaphor', title: 'The patient who is “sometimes dizzy”',
      body: `A good doctor doesn’t say "can’t reproduce, come back when you’re dizzy in my office". They ask: *when* does it happen? What were you doing? Is it after meals? Then they ask you to keep a diary, and look for the pattern.

        Intermittent bugs are the same. Each report is a **data point**. On its own, useless. Twenty of them, with exact times and user IDs, and a pattern appears: always the same hour, the same app version, the same server.

        Where the metaphor stops: you have something a doctor would love. **Logs**, which recorded what happened to every request, whether anyone was watching or not.` },

    { kind: 'concept', title: 'From vague report to a reproduction',
      body: `Before any theory, gather facts. Ask support (or read the transcripts) for:

        - **Who:** user IDs, not names. Which app and version?
        - **When:** exact times, with time zone. "About 2pm" is fine; "this week" isn’t.
        - **What were they doing:** opening the app after a while? Mid-booking?
        - **What changed:** deploys, config changes, new infrastructure in the last two weeks.

        Then go looking for one affected request in the logs, using the user ID and time. Your goal is a **[[reproduction|Steps to reproduce]]**: a way to make it happen on purpose. Until you can, any fix is a guess.` },

    { kind: 'example', title: 'The evidence: three log lines',
      body: 'Searching the central logs for user `u_8812` around the reported time. **Tap the lines.**',
      code: { lang: 'text', src: `
        received=09:13:58Z host=auth-api-3 INFO token ok
          user=u_8812 req=7f1a exp=09:15:00
        received=09:14:05Z host=auth-api-7 WARN token rejected
          user=u_8812 req=7f1c reason=expired
          exp=09:15:00 now=09:16:07
        received=09:14:06Z host=auth-api-7 INFO response 401
          user=u_8812 req=7f1c error=invalid_token`,
        notes: {
          1: '`received` is when the **log system** got the line. `host` is which server instance handled the request.',
          3: 'Seven seconds later, a different server rejects the **same token**.',
          5: 'Look closely: the token expires at 09:15:00, and the server thinks it is **09:16:07**. But the log system received this at 09:14:05. **This host’s clock is about two minutes fast.**',
          7: 'And the response says `invalid_token`, not `token_expired`. Hold that thought.'
        } },
      note: 'Every affected user in the transcripts: same pattern, always `auth-api-7`, always in the last couple of minutes before their access token expired.' },

    { kind: 'compare', title: 'The suspects',
      body: 'Write hypotheses down and test one at a time. Here is the list before and after the logs.',
      cols: ['Would explain…', 'Evidence'],
      rows: [
        ['Access tokens expire too soon', 'logouts minutes after sign-in', '❌ Tokens are 15 min, and most users are fine'],
        ['Stale [[JWKS]] key cache', 'sudden "invalid signature" failures', '❌ The reason logged is `expired`, not signature'],
        ['Gateway caching a 401', 'one bad response repeated', '❌ Different request IDs, all reaching the service'],
        ['Clock skew on one server', 'only some requests, near expiry', '✅ `now` on auth-api-7 is ~2 min ahead'],
        ['App mishandles 401', 'logout instead of refresh', '✅ App signs out on `invalid_token`; refreshes on `token_expired`']
      ] },

    { kind: 'sequence', title: 'How a fast clock logs someone out',
      body: 'Two servers, one token, thirteen and a half minutes after sign-in. Step through it.',
      actors: ['iOS app', 'auth-api-3', 'auth-api-7 (+2 min)'],
      steps: [
        { from: 0, to: 1, label: 'GET /v1/me (token, exp 09:15)', note: 'Real time 09:13:58. The token has a minute left, so the app hasn’t refreshed yet.' },
        { from: 1, to: 0, label: '200 OK', dashed: true, note: 'auth-api-3’s clock is right. Token valid.' },
        { from: 0, to: 2, label: 'GET /v1/appointments (same token)', note: 'The load balancer happens to send the next request to auth-api-7.' },
        { at: 2, label: 'my clock says 09:16 → expired', note: 'Its clock is two minutes fast, so a token with a minute left looks a minute **past** expiry.' },
        { from: 2, to: 0, label: '401 invalid_token', dashed: true, note: 'And the service reports every failure as `invalid_token`.' },
        { at: 0, label: 'invalid → sign out', note: 'The app follows the API docs: `token_expired` means refresh quietly; `invalid_token` means sign out. The user lands on the sign-in screen.' }
      ] },

    { kind: 'code', title: 'Write the failing test first',
      body: 'Before fixing anything, capture the bug in a test that fails today. **Tap the lines.**',
      code: { lang: 'go', src: `
        func TestMiddleware_ExpiredTokenSaysExpired(t *testing.T) {
        	issued := time.Date(2026, 12, 2, 9, 0, 0, 0, time.UTC)
        	tok := testToken(t, issued, 15*time.Minute)
        	now := issued.Add(17 * time.Minute) // clearly expired
        	srv := newTestServer(t, func() time.Time { return now })

        	rec := get(srv, "/v1/me", tok)

        	if rec.Code != http.StatusUnauthorized {
        		t.Fatalf("status = %d, want 401", rec.Code)
        	}
        	if got := errorCode(t, rec); got != "token_expired" {
        		t.Errorf("error = %q, want token_expired", got)
        	}
        }`,
        notes: {
          2: 'A fixed time, so the test gives the same result every run.',
          5: 'The server takes its clock as a function. In production it is `time.Now`; in tests, whatever time you choose. That’s an [[injected clock|Injected clock]]: you test time without waiting.',
          12: 'Today this fails with `invalid_token`. That failure **is** the reproduction, in code. When it passes, the bug is fixed and can never quietly come back.'
        } } },

    { kind: 'code', title: 'The fix: say what went wrong, and allow a little drift',
      body: 'Two small changes in the middleware and the verifier. **Tap the lines.**',
      code: { lang: 'go', src: `
        const leeway = 30 * time.Second

        func (v *Verifier) checkExpiry(c Claims) error {
        	if v.now().After(c.ExpiresAt.Add(leeway)) {
        		return ErrTokenExpired
        	}
        	return nil
        }

        // in the middleware
        claims, err := h.verifier.Verify(token)
        switch {
        case errors.Is(err, ErrTokenExpired):
        	writeError(w, http.StatusUnauthorized, "token_expired")
        	return
        case err != nil:
        	writeError(w, http.StatusUnauthorized, "invalid_token")
        	return
        }`,
        notes: {
          1: '**Leeway**: a small tolerance for normal clock drift between machines. Keep it small: a minute or less is common. It does *not* excuse a two-minute fault.',
          13: '`errors.Is` checks whether the error is (or wraps) `ErrTokenExpired`. The old code had only the `err != nil` branch.',
          14: 'Now the app refreshes quietly instead of signing the user out, even if a clock is wrong.'
        } } },

    { kind: 'steps', title: 'The PR, and the follow-up',
      body: 'A bug isn’t done when the code merges.',
      steps: [
        { title: 'The PR', body: 'Title: "Return token_expired for expired tokens; add 30 s leeway". Link AUTH-1107. Paste the log lines as evidence. The failing test is the first commit, the fix the second, so reviewers can see it fail then pass.' },
        { title: 'The infrastructure fix', body: 'auth-api-7 was built from a new machine image where time synchronisation (NTP) was switched off. Raise it with the platform team with your evidence; they own the fix.' },
        { title: 'Follow-up tickets', body: 'An alert when any host’s clock drifts. A check that the app refreshes once on any 401 before giving up. Link both to AUTH-1107.' },
        { title: 'Close the loop', body: 'Write a short summary on the ticket: cause, fix, how you proved it. Tell support what to say to members. Check the logs a week later: no more `reason=expired` on fresh tokens.' }
      ] },

    { kind: 'pitfall', title: 'Gotchas on intermittent bugs',
      body: `- **Closing it as "can’t reproduce".** It usually means "can’t reproduce *the way I tried*". Get times and IDs.
        - **Treating the symptom.** Making tokens last 24 hours would have hidden this, and made stolen tokens far more valuable.
        - **Changing three things at once.** Then you don’t know which one worked, or which one broke something else.
        - **Trusting timestamps blindly.** Each line was stamped by *some* clock. Compare them and you find skew.
        - **Huge leeway.** Five minutes of leeway is five extra minutes for a stolen token.
        - **No test.** Without the failing test, the next refactor can bring it right back.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`jwt exp clock skew leeway\`
        - \`go errors.Is sentinel error\`
        - \`go inject clock for testing time.Now\`
        - \`ntp time sync drift linux\`
        - \`oauth refresh token flow 401 retry\`

        Read the **errors** and **time** package docs on pkg.go.dev, and the section on token expiry in your identity provider’s docs (for example the **Amazon Cognito Developer Guide** if you use Cognito).` }
  ],

  links: [
    { label: 'errors package docs', url: 'https://pkg.go.dev/errors' }
  ],

  activities: [
    { type: 'multi', after: 2, q: 'Support sends you this bug. Which details should you ask for before touching code? Pick all that apply.',
      options: ['User IDs of affected members', 'Exact times, with time zone', 'App name and version', 'Whether anything changed recently', 'The members’ passwords', 'A promise it won’t happen again'],
      answers: [0, 1, 2, 3],
      explain: 'IDs and times let you find the exact requests in the logs; versions and recent changes narrow down the cause. Never ask for passwords, and this is a passwordless app anyway.' },

    { type: 'spot', after: 3, prompt: 'Which log line shows the clue that one server’s clock is wrong?',
      code: { lang: 'text', src: `
        received=09:13:58Z host=auth-api-3 INFO token ok
        received=09:14:05Z host=auth-api-7 WARN token rejected
        reason=expired exp=09:15:00 now=09:16:07
        received=09:14:06Z host=auth-api-7 INFO response 401` },
      lines: [3],
      explain: 'The host says `now=09:16:07`, but the log system received the line at 09:14:05. A two-minute gap between the host’s clock and everyone else’s is **clock skew**.' },

    { type: 'estimate', q: 'The load balancer spreads requests evenly across 8 instances of auth-api, and only one has the wrong clock. Roughly what percentage of requests reach it?', answer: 12.5, unit: '%', tolerance: 1.6, min: 1, max: 100,
      explain: 'One in eight is 12.5%. And only requests in the last couple of minutes of a token’s life are affected, which is exactly why it looked random and nobody could reproduce it on a test phone.' },

    { type: 'bucket', prompt: 'Each suspect, given the log evidence: ruled out or still in?', buckets: ['Ruled out', 'Still a suspect'],
      items: [
        ['Stale JWKS key cache: errors would say signature, not expired', 0],
        ['Gateway caching a 401: each failure has its own request ID', 0],
        ['Tokens too short: most users stay signed in fine', 0],
        ['Clock skew: `now` on auth-api-7 is two minutes ahead', 1],
        ['Error mapping: expired tokens come back as `invalid_token`', 1]
      ],
      explain: 'A good hypothesis predicts something you can check. The signature, caching and lifetime theories each predict evidence that isn’t there; skew and the error mapping match every log line.' },

    { type: 'cloze', code: true, text: `claims, err := h.verifier.Verify(token)
switch {
case errors.{{Is}}(err, {{ErrTokenExpired}}):
	writeError(w, http.StatusUnauthorized, "{{token_expired}}")
	return
case err != nil:
	writeError(w, http.StatusUnauthorized, "invalid_token")
	return
}`,
      distractors: ['As', 'Equal', 'ErrInvalid', 'logged_out'],
      explain: '`errors.Is` matches a sentinel error even when it’s wrapped. Returning `token_expired` tells the app to refresh quietly instead of signing the user out.' },

    { type: 'order', prompt: 'Put the bug work in order.',
      items: ['Collect user IDs, times and app versions from support', 'Find the affected requests in the logs', 'List hypotheses and rule them out with evidence', 'Write a test that fails because of the bug', 'Fix the code until the test passes', 'Open the PR with evidence, then raise follow-up tickets'],
      explain: 'Facts, then evidence, then theories tested one at a time. The failing test turns the reproduction into code, so the fix is proven and protected.' },

    { type: 'tf', statement: 'Making access tokens last 24 hours instead of 15 minutes would be a good fix for this bug.', answer: false,
      explain: 'It would hide the symptom and make every stolen token useful for a whole day. The causes were a wrong clock and a misleading error code; fix those.' },

    { type: 'scenario', title: 'AUTH-1107: the first day', intro: 'The bug is yours. Support’s lead pings you every couple of hours, and your manager wants an update by stand-up tomorrow.',
      meters: { 'member trust': 50, 'confidence in the fix': 30 },
      steps: [
        { text: 'You can’t reproduce it on your phone. What next?',
          choices: [
            { label: 'Ask support for user IDs and exact times, then search the logs for those requests', score: 2, effects: { 'confidence in the fix': 25 }, feedback: 'Within an hour you have three log lines that point at one host.' },
            { label: 'Mark it "cannot reproduce" and ask support for more reports', score: 0, effects: { 'member trust': -20 }, feedback: 'Thirty members already reported it. The evidence is in the logs; go and get it.' },
            { label: 'Increase the access-token lifetime to 24 hours, just in case', score: 0, effects: { 'confidence in the fix': -10, 'member trust': -5 }, feedback: 'A guess with a security cost, and it doesn’t tell you the cause.' }
          ] },
        { text: 'The logs show auth-api-7’s clock is two minutes fast. What do you do about the server?',
          choices: [
            { label: 'Share the evidence with the platform team and ask them to fix time sync on that image', score: 2, effects: { 'member trust': 15, 'confidence in the fix': 15 }, feedback: 'They find NTP was disabled in a new machine image and roll out a fix. It was affecting two other services too.' },
            { label: 'Set leeway to 5 minutes so the skew doesn’t matter', score: 1, effects: { 'confidence in the fix': 5 }, feedback: 'It hides this case, but every token now lives five minutes longer than intended, and the broken clock is still broken.' },
            { label: 'Fix the clock yourself by logging in to the server', score: 0, effects: { 'confidence in the fix': -10 }, feedback: 'It isn’t yours to change, the fix won’t survive the next deploy from that image, and nobody knows you did it.' }
          ] },
        { text: 'Your PR is ready. What does it contain?',
          choices: [
            { label: 'The failing test as one commit, the fix as the next, evidence in the description, follow-ups linked', score: 2, effects: { 'confidence in the fix': 20, 'member trust': 10 }, feedback: 'Reviewers can see the test fail, then pass. Approved the same afternoon.' },
            { label: 'Just the fix; the bug is obvious now', score: 1, effects: { 'confidence in the fix': -5 }, feedback: 'Obvious to you today. Without the test, nothing stops it coming back.' }
          ] }
      ],
      outro: 'Intermittent bugs reward **patience with evidence**: IDs and times, logs, one hypothesis at a time, a failing test, then the fix.' }
  ],

  flashcards: [
    { q: 'What is clock skew?', a: 'A difference between the clocks of two machines. It breaks anything that compares times, such as token expiry.' },
    { q: 'Why write the failing test before the fix?', a: 'It proves you reproduced the bug, proves the fix works when it passes, and stops the bug returning later.' },
    { q: 'What turns a vague bug report into something you can investigate?', a: 'User IDs, exact times, app versions and recent changes, so you can find the actual requests in the logs.' },
    { q: 'What is leeway in token validation?', a: 'A small tolerance (often under a minute) for normal clock drift when checking expiry. Large leeway weakens security.' },
    { q: 'How do you test code that depends on the current time?', a: 'Inject the clock (a func returning time.Time) and use a fixed time in tests.' }
  ],

  glossary: [
    { term: 'Clock skew', def: 'A difference between the clocks of two computers, which breaks anything that compares timestamps across them.', like: 'Two kitchen clocks that disagree about when the roast is done.', aka: ['clock drift'] },
    { term: 'Leeway (token expiry)', def: 'A small tolerance allowed when checking a token’s expiry or issue time, to cope with normal clock drift.', like: 'A shop that still lets you in a minute after closing time.', aka: ['clock tolerance', 'clock skew allowance'] },
    { term: 'NTP', def: 'Network Time Protocol: the standard way computers keep their clocks in sync with accurate time servers.', like: 'Everyone setting their watch by the station clock.', aka: ['Network Time Protocol', 'time synchronisation'] },
    { term: 'Machine-readable error code', def: 'A short, stable string in an error response, such as `token_expired`, that client code can switch on, unlike the human-readable message.', like: 'The fault code on a boiler display, not the sentence in the manual.', aka: ['error code (API)'] },
    { term: 'Regression test', def: 'A test written for a bug that was fixed, so it fails loudly if the bug ever comes back.', like: 'A smoke alarm fitted right where the last fire started.' },
    { term: 'Follow-up ticket', def: 'A separate ticket for related work discovered while fixing something, linked to the original so it isn’t lost.', like: 'A note on the fridge: “also fix the dripping tap”.' },
    { term: 'Severity', def: 'How badly a bug affects users or the business, used with priority to decide what gets fixed first.', like: 'A&E triage: a broken arm before a splinter.' }
  ],

  takeaways: [
    '“Can’t reproduce” means you need **IDs and times**, not more guesses.',
    'Write hypotheses down; rule them in or out with evidence, one at a time.',
    'Clock skew, token expiry and caching are the usual suspects for random logouts.',
    'Failing test first, then the fix, then follow-ups for what isn’t yours.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('wt-migration', {
  eli5: 'We change how millions of stored phone numbers are written, while the app keeps running, by adding the new version next to the old one, filling it in bit by bit, and only then removing the old one.',

  cards: [
    { kind: 'concept', title: 'A ticket that touches 2.4 million rows',
      body: 'This one looks small. It isn’t, because the data is live and the app can’t stop. **Tap the lines.**',
      code: { lang: 'text', src: `
        ACC-233 · Story · accounts · Priority: Medium
        Store member phone numbers in E.164 format

        members.phone is free text today: "07700 900123",
        "+44 7700 900123", "(0)7700-900-123". The new SMS
        provider requires E.164, e.g. +447700900123.

        Acceptance criteria
        1. New and updated members get phone_e164 set.
        2. Existing members are backfilled. Numbers that can't
           be parsed go in a report; we don't guess.
        3. Profile API and SMS sending read phone_e164.
        4. No downtime. members has ~2.4M rows.
        5. Old phone column removed once nothing reads it.

        Tech notes: PostgreSQL. Migrations run on deploy.
        Deploys are rolling: old and new versions overlap.`,
        notes: {
          2: '**E.164** is the international phone format: a `+`, the country code, then the number, no spaces. One number, one spelling.',
          10: '**Backfill**: filling in a new field for rows that already exist.',
          11: 'A great criterion. Guessing would quietly corrupt data; a report lets a human decide.',
          13: '"No downtime" rules out "stop the app, convert everything, start again".',
          17: '**Rolling deploy**: instances are replaced a few at a time, so for a while **old and new code run together** against the same database. This line shapes the whole plan.'
        } } },

    { kind: 'metaphor', title: 'Build the new bridge before closing the old one',
      body: `A town needs a wider bridge. Nobody demolishes the old one first and leaves people stranded for a year. Instead:

        1. Build the new bridge **next to** the old one.
        2. Open it, and let traffic use both.
        3. Move the remaining traffic over, lane by lane.
        4. Check nothing still depends on the old bridge.
        5. Only then demolish it.

        That is **[[expand and contract|Expand and contract]]**: *expand* the schema so old and new live side by side, *migrate* the data and the code, then *contract* by removing the old. Each step is safe on its own, and you can stop between any two.` },

    { kind: 'compare', title: 'The plan, one deploy at a time',
      body: 'Each row is a separate PR and deploy. Old and new code must both work at every step.',
      cols: ['Writes go to', 'Reads come from'],
      rows: [
        ['1. Expand: add `phone_e164` (nullable)', '`phone`', '`phone`'],
        ['2. Dual write', '`phone` **and** `phone_e164`', '`phone`'],
        ['3. Backfill old rows in batches', 'both', '`phone`'],
        ['4. Verify', 'both', '`phone`'],
        ['5. Switch reads (behind a flag)', 'both', '`phone_e164`'],
        ['6. Contract: stop writing, then drop `phone`', '`phone_e164`', '`phone_e164`']
      ] },

    { kind: 'code', title: 'Step 1: expand with a nullable column',
      body: 'The first migration is tiny on purpose. **Tap the lines.**',
      code: { lang: 'sql', src: `
        -- 0042_add_phone_e164.sql
        ALTER TABLE members ADD COLUMN phone_e164 text;

        -- Not yet:
        -- ALTER TABLE members ALTER COLUMN phone_e164 SET NOT NULL;
        -- ALTER TABLE members DROP COLUMN phone;`,
        notes: {
          2: '**Nullable** (no `NOT NULL`) and no default: existing rows simply have no value yet. In PostgreSQL this is a quick change to the table’s definition, not a rewrite of 2.4M rows.',
          5: '`NOT NULL` now would break the **old** code still running mid-deploy: it inserts members without `phone_e164`.',
          6: 'Dropping `phone` now would break every old instance that reads it. This belongs in the very last step.'
        } },
      note: 'Using DynamoDB or another schemaless store? There is no ALTER: you just start writing a new attribute. The same rule applies: old items lack it, so code must cope with it missing until the backfill is done.' },

    { kind: 'sequence', title: 'Why dual writing comes before the backfill',
      body: 'During a rolling deploy, both versions write to the same table. Step through it.',
      actors: ['Old instance', 'New instance', 'members table'],
      steps: [
        { from: 1, to: 2, label: 'UPDATE phone, phone_e164', note: 'A member edits their number on a new instance: both columns are written.' },
        { from: 0, to: 2, label: 'UPDATE phone', note: 'Another member edits theirs on an old instance. Only `phone` changes; `phone_e164` is left empty, or worse, stale.' },
        { note: 'If the backfill had already run, that second member would now have a wrong or missing `phone_e164`, and nobody would notice.' },
        { at: 2, label: 'deploy finishes: all instances dual-write', note: 'From now on, every write keeps both columns in step.' },
        { at: 2, label: 'backfill runs', note: 'Now the backfill only has to fix rows written **before** dual writing. Nothing can undo its work behind its back.' }
      ] },

    { kind: 'code', title: 'Step 2: dual write in the repository',
      body: 'One function, both columns. **Tap the lines.**',
      code: { lang: 'go', src: `
        func (r *Repo) UpdatePhone(ctx context.Context, id int64, raw string) error {
        	e164, err := phone.ToE164(raw, "GB")
        	if err != nil {
        		return fmt.Errorf("%w: %v", ErrInvalidPhone, err)
        	}
        	_, err = r.db.ExecContext(ctx,
        		\`UPDATE members SET phone = $2, phone_e164 = $3 WHERE id = $1\`,
        		id, raw, e164)
        	if err != nil {
        		return fmt.Errorf("update phone %d: %w", id, err)
        	}
        	return nil
        }`,
        notes: {
          2: '`phone.ToE164` is the team’s helper wrapping a phone-number parsing library. "GB" is the default country for numbers written without one.',
          4: 'New input that can’t be parsed is rejected with a clear error (the handler turns it into a 400). Better than storing junk.',
          7: 'Both columns in **one statement**, so they can’t drift apart if something fails half way.'
        } } },

    { kind: 'code', title: 'Step 3: the batch backfill',
      body: 'A small Go program run once (or many times). **Tap the lines.**',
      code: { lang: 'go', src: `
        func backfill(ctx context.Context, db *sql.DB, dryRun bool) error {
        	var lastID int64
        	for {
        		batch, err := loadBatch(ctx, db, lastID, 500)
        		if err != nil {
        			return fmt.Errorf("load after id %d: %w", lastID, err)
        		}
        		if len(batch) == 0 {
        			return nil // done
        		}
        		for _, m := range batch {
        			e164, err := phone.ToE164(m.Phone, "GB")
        			if err != nil {
        				report(m.ID, m.Phone, err) // a human checks these
        				continue
        			}
        			if !dryRun {
        				if err := setE164(ctx, db, m.ID, e164); err != nil {
        					return err
        				}
        			}
        		}
        		lastID = batch[len(batch)-1].ID
        		log.Printf("backfilled up to id %d", lastID)
        		time.Sleep(100 * time.Millisecond) // be gentle
        	}
        }`,
        notes: {
          4: '`loadBatch` runs `SELECT id, phone FROM members WHERE id > $1 AND phone_e164 IS NULL ORDER BY id LIMIT $2`. Walking by ID (keyset) stays fast all the way through; OFFSET gets slower and skips rows when data changes.',
          14: 'Unparseable numbers are reported, never guessed: acceptance criterion 2.',
          17: 'A **dry run** does everything except write. Run it first and read the report.',
          18: '`setE164` runs `UPDATE … SET phone_e164 = $2 WHERE id = $1 AND phone_e164 IS NULL`, so it never overwrites a value dual writing has just set.',
          23: 'Progress is keyed on the last ID, so skipped rows don’t trap the loop, and a crash can resume from the last logged ID.',
          25: 'A pause between batches leaves room for real traffic. Small batches also mean short transactions and short locks.'
        } } },

    { kind: 'concept', title: 'Idempotent scripts: safe to run twice',
      body: `Backfills crash, get cancelled, or run against the wrong environment first. So write them to be **idempotent**: running them again does no harm and finishes the job.

        - **Only touch rows that still need it** (\`WHERE phone_e164 IS NULL\`).
        - **Deterministic**: the same input always gives the same output.
        - **Resumable**: progress by ID, logged, with a start-from flag.
        - **Dry run first**, and a report of anything skipped.
        - **Throttled**: small batches and pauses, watched on the database dashboard.
        - **Reviewed like code**, because it is code, with a test on a few sample rows.

        Practice: the \`job-queue\` project in the Go practice folder drills retries and resumable work like this.` },

    { kind: 'code', title: 'Step 4: verify before you trust it',
      body: 'Numbers, not feelings. Run these and paste the results on the ticket.',
      code: { lang: 'sql', src: `
        -- Anything with a phone but no E.164 yet?
        SELECT count(*) FROM members
        WHERE phone IS NOT NULL AND phone_e164 IS NULL;

        -- Does every E.164 value look right?
        SELECT count(*) FROM members
        WHERE phone_e164 IS NOT NULL
          AND phone_e164 !~ '^\\+[1-9][0-9]{6,14}$';

        -- Spot-check a random sample by eye
        SELECT phone, phone_e164 FROM members
        ORDER BY random() LIMIT 20;`,
        notes: {
          3: 'Should equal the number of rows in the "couldn’t parse" report. Anything else means a bug or new old-style writes.',
          8: '`!~` is PostgreSQL’s "doesn’t match this regular expression". E.164 is a `+`, a non-zero digit, and at most 15 digits in total.',
          12: 'Twenty rows read by a human catch things no query thought to check.'
        } } },

    { kind: 'steps', title: 'Steps 5 and 6: switch reads, then clean up',
      body: 'The careful part is at the end, when everyone is tired of this ticket.',
      steps: [
        { title: 'Switch reads behind a flag', body: 'Profile API and SMS sending read `phone_e164` when `accounts.read_e164` is on. Turn it on in staging, then for a slice of production traffic, then for all.' },
        { title: 'Watch', body: 'SMS delivery failures, profile API errors, support contacts. If anything looks wrong, turn the flag off: the old column is still there and still written.' },
        { title: 'Stop writing the old column', body: 'A release that writes only `phone_e164`. Search the codebase (and other services’ code) for any remaining reader of `phone`.' },
        { title: 'Contract', body: 'In a later release: `SET NOT NULL` if the ticket wants it, then drop `phone`. Delete the flag and archive the backfill script.' },
        { title: 'Close the ticket with evidence', body: 'Verify query results, the unparseable report and what was done with it, and links to each PR.' }
      ] },

    { kind: 'pitfall', title: 'Gotchas in live data changes',
      body: `- **One giant UPDATE** of 2.4M rows: a long transaction, locks, replication lag and a nervous on-call engineer. Batch it.
        - **Backfilling before dual writing** is fully deployed: old instances keep creating rows that need fixing.
        - **\`NOT NULL\` or DROP too early**, while old code still runs mid-deploy.
        - **Overwriting fresh values** because the backfill’s UPDATE didn’t check \`phone_e164 IS NULL\`.
        - **OFFSET pagination** while rows change: skipped or repeated rows, and slower every batch.
        - **Forgetting the contract step.** Two columns forever, and someone eventually writes to the wrong one.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`expand and contract database migration\`
        - \`postgres add column without downtime\`
        - \`backfill in batches keyset pagination\`
        - \`idempotent data migration script\`
        - \`E.164 phone number format\`
        - \`dynamodb add attribute existing items\`

        Read the **PostgreSQL documentation** on \`ALTER TABLE\` (it explains which changes rewrite the table), the **database/sql** package docs on pkg.go.dev, and your migration tool’s docs.` }
  ],

  links: [
    { label: 'database/sql package docs', url: 'https://pkg.go.dev/database/sql' }
  ],

  activities: [
    { type: 'order', after: 2, prompt: 'Put the expand-and-contract plan in order.',
      items: ['Add a nullable phone_e164 column', 'Deploy code that writes both columns', 'Backfill existing rows in batches', 'Verify with queries and a sample', 'Switch reads to phone_e164 behind a flag', 'Stop writing phone, then drop it'],
      explain: 'Expand so old and new can coexist, keep them in step with dual writes, fill in the past, prove it, move readers, and only then contract. Each step can be paused or rolled back.' },

    { type: 'spot', after: 4, prompt: 'This migration runs during a rolling deploy. Which lines will make the **old** version, still running, start failing?',
      code: { lang: 'sql', src: `
        ALTER TABLE members ADD COLUMN phone_e164 text;
        UPDATE members SET phone_e164 = phone;
        ALTER TABLE members ALTER COLUMN phone_e164 SET NOT NULL;
        ALTER TABLE members DROP COLUMN phone;` },
      lines: [3, 4],
      explain: 'Old code inserts members without `phone_e164`, so `NOT NULL` makes those inserts fail, and it still reads `phone`, which line 4 removes. (Line 2 is also bad, a giant unbatched copy of un-normalised text, but it doesn’t break the old version.)' },

    { type: 'tf', statement: 'In PostgreSQL, adding a nullable column with no default to a large table is a quick change that doesn’t rewrite every row.', answer: true,
      explain: 'Existing rows just read the new column as NULL, so it is a change to the table definition. Adding constraints such as NOT NULL or rewriting values is where the expensive, risky work happens.' },

    { type: 'ab', q: 'Which backfill UPDATE would you approve?',
      a: { lang: 'sql', label: 'Simple', src: `
        UPDATE members
        SET phone_e164 = $2
        WHERE id = $1;` },
      b: { lang: 'sql', label: 'Guarded', src: `
        UPDATE members
        SET phone_e164 = $2
        WHERE id = $1
          AND phone_e164 IS NULL;` },
      answer: 'b',
      explain: 'The guarded update never overwrites a value that dual writing set after the batch was loaded, and re-running it changes nothing. That makes the script **idempotent** and safe alongside live traffic.' },

    { type: 'cloze', code: true, text: `SELECT id, phone FROM members
WHERE id > {{$1}}
  AND phone_e164 IS {{NULL}}
ORDER BY {{id}}
LIMIT 500;`,
      distractors: ['NOT NULL', 'random()', 'OFFSET', 'phone'],
      explain: 'Keyset batching: start after the last ID you processed, take only rows still needing work, in ID order. It stays fast and never skips rows the way OFFSET can.' },

    { type: 'estimate', q: '2.4 million rows, 500 per batch, and each batch (with its pause) takes about 0.25 seconds. Roughly how many minutes will the backfill take?', answer: 20, unit: 'minutes', tolerance: 2, min: 1, max: 1000,
      explain: '2,400,000 ÷ 500 = 4,800 batches. 4,800 × 0.25 s = 1,200 s, about **20 minutes**. Short enough to watch, long enough that a single giant UPDATE would hold locks far too long.' },

    { type: 'bucket', prompt: 'Which phase does each task belong to?', buckets: ['Expand', 'Migrate', 'Contract'],
      items: [
        ['Add nullable `phone_e164`', 0],
        ['Write both columns on every update', 1],
        ['Backfill old rows in batches', 1],
        ['Switch reads behind a flag', 1],
        ['Stop writing `phone`', 2],
        ['Drop the `phone` column', 2],
        ['Delete the feature flag and archive the script', 2]
      ],
      explain: 'Expand adds without breaking anything; migrate moves data, writes and reads across; contract removes what is no longer used.' },

    { type: 'mcq', q: 'The backfill has finished. When is it safe to switch reads to `phone_e164`?',
      options: ['When verify queries find nothing missing beyond the report', 'As soon as the backfill script exits without an error', 'Right after the expand migration, since the column exists', 'Only after the old `phone` column is dropped'],
      answer: 0,
      why: [null, 'A clean exit means it didn’t crash, not that it was correct. Check the data.', 'The column exists but is empty for almost every row.', 'Dropping first would remove your way back if the switch goes wrong.'],
      explain: '**Verify, then switch.** Counts of missing and malformed values, plus a human-read sample, are your evidence. Switch behind a flag so you can switch back.' },

    { type: 'scenario', title: 'ACC-233: backfill night', intro: 'Dual writing has been live for two days. You are about to run the backfill in production, with the database dashboard open.',
      meters: { 'database health': 80, 'data quality': 60 },
      steps: [
        { text: 'How do you start?',
          choices: [
            { label: 'Dry run in production first, read the report, then run for real', score: 2, effects: { 'data quality': 15 }, feedback: 'The dry run finds 1,312 numbers it can’t parse, mostly landlines with typos. You share the report with product before writing anything.' },
            { label: 'Run it for real straight away; it worked in staging', score: 1, effects: { 'data quality': -5 }, feedback: 'Staging data is tidier than production. It works, but you only learn about the odd numbers afterwards.' },
            { label: 'Run one big UPDATE in a SQL console to save time', score: 0, effects: { 'database health': -40 }, feedback: 'Locks pile up, replication lags, and the on-call engineer gets paged. Cancel it and batch.' }
          ] },
        { text: 'Ten minutes in, database CPU climbs and profile API latency rises. What now?',
          choices: [
            { label: 'Stop it, increase the pause between batches, resume from the last logged ID', score: 2, effects: { 'database health': 20 }, feedback: 'Because it is resumable and idempotent, stopping costs nothing. Latency settles; the backfill finishes 15 minutes later.' },
            { label: 'Let it finish; it’s nearly done', score: 0, effects: { 'database health': -25 }, feedback: 'Real users are paying for your script. You can always go slower; you can’t take back an outage.' },
            { label: 'Increase the batch size so it finishes sooner', score: 0, effects: { 'database health': -30 }, feedback: 'Bigger batches mean longer transactions and more load at once: the opposite of what the dashboard is asking for.' }
          ] },
        { text: 'Done. The verify query shows 1,312 rows still missing `phone_e164`. What next?',
          choices: [
            { label: 'Check it matches the report, attach both to the ticket, and ask product how to handle those members', score: 2, effects: { 'data quality': 20 }, feedback: 'Product decides to ask those members to re-enter their number in the app. You switch reads next week.' },
            { label: 'Fill them with the raw `phone` value so nothing is empty', score: 0, effects: { 'data quality': -30 }, feedback: 'Now the "E.164" column contains things that aren’t E.164, and the SMS provider rejects them silently.' }
          ] }
      ],
      outro: 'Live data changes are slow on purpose: **expand, dual write, backfill in batches, verify, switch reads, then contract.**' }
  ],

  flashcards: [
    { q: 'What are the steps of expand and contract for a new field?', a: 'Add nullable field; dual write; backfill; verify; switch reads; stop writing and drop the old field.' },
    { q: 'Why must the new column start nullable?', a: 'Old code still running during a rolling deploy doesn’t write it, so a NOT NULL constraint would make its inserts fail.' },
    { q: 'What makes a backfill script idempotent?', a: 'It only touches rows that still need it (for example WHERE new_col IS NULL) and gives the same result each run, so it can be re-run safely.' },
    { q: 'Why batch by ID instead of using OFFSET?', a: 'Keyset batches stay fast and don’t skip or repeat rows when data changes. OFFSET gets slower and can miss rows.' },
    { q: 'Why does dual writing come before the backfill?', a: 'Otherwise old-version instances keep writing rows without the new field after the backfill has passed them.' }
  ],

  glossary: [
    { term: 'Nullable column', def: 'A column that is allowed to be empty (NULL). New columns start nullable so existing rows and old code keep working.', like: 'A new box on a form marked “optional”.', aka: ['nullable attribute', 'nullable field'] },
    { term: 'E.164', def: 'The international phone number format: a plus sign, country code and number, up to 15 digits, no spaces.', like: 'One agreed spelling for every phone number.' },
    { term: 'Rolling deploy', def: 'Releasing a new version by replacing instances a few at a time, so old and new versions run together for a while.', like: 'Replacing a fleet of buses one route at a time.', aka: ['rolling deployment'] },
    { term: 'Idempotent script', def: 'A script that can be run again safely: it only changes what still needs changing and finishes the job.', like: 'A “fill up to the line” instruction rather than “add a cup”.' },
    { term: 'Dry run', def: 'Running a script in a mode that does everything except make changes, to see what it would do.', like: 'A dress rehearsal before opening night.', aka: ['--dry-run'] },
    { term: 'Keyset batching', def: 'Processing rows in chunks by remembering the last ID seen and asking for IDs after it.', like: 'Reading a book by remembering the page number, not by counting pages from the start each time.', aka: ['batch by ID'] },
    { term: 'Switching reads', def: 'Moving code from reading the old field to the new one, usually behind a flag so it can be switched back.', like: 'Moving traffic onto the new bridge while the old one still stands.', aka: ['read cut-over'] }
  ],

  takeaways: [
    'Expand → dual write → backfill → verify → switch reads → contract.',
    'New fields start **nullable**; constraints and drops come last.',
    'Backfills: batched by ID, idempotent, dry-run first, throttled.',
    'Verify with queries and a sample before you trust the data.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('wt-performance', {
  eli5: 'An order screen is slow for some customers, so instead of guessing we time every step of a slow request, fix the step that takes longest, and prove it with numbers.',

  cards: [
    { kind: 'concept', title: '“The order summary takes forever”',
      body: 'A performance ticket. Notice it already has numbers in it: that’s a good sign. **Tap the lines.**',
      code: { lang: 'text', src: `
        ORD-455 · Bug · orders-api · Priority: High
        GET /v1/orders/{id}/summary is slow

        Some customers say the order summary screen takes
        "forever". Dashboard, last 7 days:
          p50 180 ms    p95 1.4 s    p99 4.2 s
        Team SLO for this endpoint: p99 under 800 ms.

        Acceptance criteria
        1. p95 < 400 ms and p99 < 800 ms over a normal week.
        2. Response body unchanged (the app depends on it).
        3. Before/after numbers in the PR.`,
        notes: {
          6: '**p50, p95, p99** are percentiles: 50%, 95% and 99% of requests were faster than this. Half the requests are quick; the slowest 1% take over 4 seconds.',
          7: 'An **[[SLO]]** (service level objective) is the team’s target for how fast or reliable something should be.',
          11: 'A performance fix must not change behaviour. Tests on the response body protect this.',
          12: 'The ticket demands evidence, not "it feels faster". Good.'
        } } },

    { kind: 'concept', title: 'Defining slow: why averages lie',
      body: `Imagine 100 requests: 95 take 150 ms and 5 take 4 seconds. The **average** is about 340 ms. Looks fine! But five people in every hundred waited four seconds.

        Percentiles show the shape:

        | Percentile | Means | Here |
        |---|---|---|
        | **p50** (median) | the typical request | 180 ms |
        | **p95** | 1 in 20 is slower | 1.4 s |
        | **p99** | 1 in 100 is slower | 4.2 s |

        A big gap between p50 and p99 says: **most requests are fine, but some kind of request is very slow.** Your first job is to find out what makes those ones different.` },

    { kind: 'metaphor', title: 'The waiter who fetches one thing per trip',
      body: `A table orders sixty tapas. The waiter walks to the kitchen, brings back one dish, walks back for the next… sixty round trips. Each trip is quick. The table waits forever.

        Then the kitchen looks for the bread in a pantry with no shelves labelled, rummaging through every box.

        That is this ticket in a nutshell: **many small round trips** (each fine on its own) and **one search with no index**. Neither shows up for a table that orders two dishes, which is why the median looks healthy.

        The fix isn’t a faster waiter. It’s a tray, and a labelled shelf.` },

    { kind: 'example', title: 'The trace of one slow request',
      body: 'Found by filtering traces for this endpoint over 3 s. This is a **[[trace waterfall|Trace waterfall]]**. **Tap the lines.**',
      code: { lang: 'text', src: `
        GET /v1/orders/o_552/summary                 3,940 ms
        ├─ db: SELECT order + 60 lines                  12 ms
        ├─ http: catalog GET /products/p_1              41 ms
        ├─ http: catalog GET /products/p_2              39 ms
        │    … 57 more, one after another …
        ├─ http: catalog GET /products/p_60             44 ms
        │                       (catalog calls ≈ 2,500 ms)
        ├─ db: SELECT * FROM delivery_slots …        1,310 ms
        └─ encode JSON                                   6 ms`,
        notes: {
          1: 'The whole request: almost 4 seconds. Each indented line below is a **span**: one timed step.',
          2: 'Order o_552 has **60 lines**. Fast orders in other traces have 2 or 3. That’s what makes the slow ones different.',
          3: 'One HTTP call to the `catalog` service per product, waiting for each before starting the next. **Chatty calls**: the N+1 pattern, over the network.',
          8: 'A single query taking 1.3 s. Suspicious: worth an `EXPLAIN`.',
          9: 'Encoding the response is tiny. Optimising this would be wasted effort.'
        } },
      note: 'Biggest first: the catalog calls (~2.5 s), then the query (~1.3 s). Everything else is noise.' },

    { kind: 'concept', title: 'Traces vs profiles: waiting vs working',
      body: `Two different tools answer two different questions:

        - A **trace** shows where a request **waits**: database calls, HTTP calls, queues. Most slow backend requests are slow because of waiting.
        - A **profile** shows where your process **works**: which functions burn CPU or allocate memory. Go has one built in, **pprof**.

        \`\`\`sh
        # CPU profile for 30 s from a service that serves net/http/pprof
        go tool pprof 'http://localhost:6060/debug/pprof/profile?seconds=30'
        \`\`\`

        Here, CPU is low and the trace is full of waiting, so the trace is the right tool. If CPU had been high with nothing waiting, a profile (often viewed as a **flame graph**) would show the hot function.` },

    { kind: 'compare', title: 'The usual suspects',
      cols: ['Looks like in a trace', 'Usual fix'],
      rows: [
        ['N+1 queries', 'one query, then N near-identical queries', 'one query with a JOIN or `WHERE id IN (…)`'],
        ['Chatty calls', 'N HTTP calls to another service, one after another', 'a batch endpoint, or bounded concurrency'],
        ['Missing index', 'one query that grows with table size', 'an index on the filtered column'],
        ['No timeout', 'a span that sometimes takes 30 s', 'a timeout and a fallback'],
        ['Big payload', 'fast query, slow encode or transfer', 'pagination or fewer fields']
      ],
      body: 'Most slow endpoints are one of these. Match the shape in the trace to the suspect.' },

    { kind: 'code', title: 'Fix 1: one batch call instead of sixty',
      body: 'The catalog team confirms they have a batch endpoint, `GET /v1/products?ids=…`, up to 100 IDs. **Tap the lines.**',
      code: { lang: 'go', src: `
        // Before: one round trip per line
        for i, line := range order.Lines {
        	p, err := h.catalog.Get(ctx, line.ProductID)
        	if err != nil {
        		return nil, fmt.Errorf("get product %s: %w", line.ProductID, err)
        	}
        	summary.Lines[i].Name = p.Name
        }

        // After: one round trip for the whole order
        ids := make([]string, len(order.Lines))
        for i, line := range order.Lines {
        	ids[i] = line.ProductID
        }
        products, err := h.catalog.GetMany(ctx, ids) // map[id]Product
        if err != nil {
        	return nil, fmt.Errorf("get products: %w", err)
        }
        for i, line := range order.Lines {
        	summary.Lines[i].Name = products[line.ProductID].Name
        }`,
        notes: {
          3: 'A network call inside a loop: the classic shape. Sixty lines means sixty waits of ~40 ms.',
          15: 'One call, ~50 ms whatever the order size (up to the 100-ID limit; above that, split into chunks).',
          20: 'Check what happens if a product is missing from the map. Ask: should the summary still render? Add a test.'
        } },
      note: 'No batch endpoint? Calls can run **concurrently**, but with a limit (say 8 at a time), or you’ll flood the other service. Ask its owners first.' },

    { kind: 'code', title: 'Fix 2: the missing index',
      body: 'Ask the database how it runs the slow query. **Tap the lines.**',
      code: { lang: 'sql', src: `
        EXPLAIN ANALYZE
        SELECT * FROM delivery_slots WHERE order_id = 'o_552';

        --  Seq Scan on delivery_slots
        --    Filter: (order_id = 'o_552')
        --    Rows Removed by Filter: 3,184,227
        --  Execution Time: 1309.8 ms

        CREATE INDEX CONCURRENTLY idx_delivery_slots_order_id
          ON delivery_slots (order_id);`,
        notes: {
          1: '`EXPLAIN ANALYZE` runs the query and reports the plan and real timings. (It really runs it, so be careful with writes.)',
          4: '**Seq Scan**: reading every row in the table to find a handful. Slower every week as the table grows.',
          6: 'Three million rows read and thrown away to return two.',
          9: '`CONCURRENTLY` builds the index without blocking writes to the table, which matters on a live system. It takes longer and can’t run inside a transaction, so check how your migration tool handles it.'
        } } },

    { kind: 'concept', title: 'Caching, with care',
      body: `"Just cache it" is tempting. Sometimes right, often a way to hide the real problem.

        Good candidates: **product names and images**. They change rarely, they’re the same for everyone, and being a few minutes stale is harmless. A small in-process cache with a 5-minute TTL could cut catalog calls further.

        Bad candidates: **prices at checkout, stock levels, a customer’s own delivery slot**. Stale means wrong, or one customer seeing another’s data if the cache key is careless.

        Before caching, answer: *What is the key? How stale is acceptable? How is it invalidated? What happens when it’s cold?* And fix the real cause first: a cache in front of 60 sequential calls is still 60 calls on every miss.` },

    { kind: 'example', title: 'Proving it with numbers',
      body: `Measure **the same way** before and after: same endpoint, same percentiles, comparable traffic. A load test in staging gives a quick answer; production dashboards a week later give the real one.

        | | Before | After batch call | After index too |
        |---|---|---|---|
        | p50 | 180 ms | 120 ms | 95 ms |
        | p95 | 1.4 s | 520 ms | 210 ms |
        | p99 | 4.2 s | 1.6 s | 380 ms |

        These go in the PR description and on the ticket, with links to the dashboards. Notice each fix shows its own effect: that’s why they were **separate PRs**, merged one at a time.` },

    { kind: 'pitfall', title: 'Gotchas when making things faster',
      body: `- **Optimising before measuring.** You will speed up the wrong thing. The JSON encoding was 6 ms.
        - **Fixing the smallest thing first** because it’s easiest.
        - **Testing with tiny data.** Your test order had two lines; the slow ones had sixty.
        - **Unbounded concurrency.** Sixty goroutines at once can overload the catalog service, or hit its rate limit and return 429s.
        - **Caching to hide a bug**, then a cold cache brings the slowness straight back.
        - **Averages in the PR.** Report p50, p95 and p99.
        - **Changing behaviour.** Keep the response-body tests passing.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`p95 p99 latency percentiles explained\`
        - \`postgres explain analyze seq scan\`
        - \`postgres create index concurrently\`
        - \`go pprof cpu profile flame graph\`
        - \`n+1 http calls batch endpoint\`
        - \`golang bounded concurrency semaphore\`

        Read the **runtime/pprof** and **net/http/pprof** package docs on pkg.go.dev, the **PostgreSQL documentation** on \`EXPLAIN\` and \`CREATE INDEX\`, and your tracing tool’s docs. Practice: the \`log-analyser\` project in the Go practice folder computes percentiles from access logs.` }
  ],

  links: [
    { label: 'net/http/pprof package docs', url: 'https://pkg.go.dev/net/http/pprof' }
  ],

  activities: [
    { type: 'estimate', after: 1, q: 'An endpoint serves 10,000 requests in an hour. About how many of them were slower than its p99?', answer: 100, unit: 'requests', tolerance: 1.5, min: 1, max: 10000,
      explain: 'p99 means 99% were faster, so 1% (about **100 requests**) were slower. That’s 100 people an hour having a bad time, even when the median looks great.' },

    { type: 'mcq', after: 3, q: 'p50 is 180 ms but p99 is 4.2 s. What does that most likely tell you?',
      options: ['Most requests are fine; some kind of request (here, big orders) is very slow', 'Every request is about 4 seconds slower than it should be', 'The server is overloaded at all times', 'The dashboard is broken, since both numbers can’t be true'],
      answer: 0,
      why: [null, 'Then p50 would be slow too.', 'Overload would usually push the median up as well.', 'A big gap is normal and informative; it points at a subset of requests.'],
      explain: 'A wide gap between median and tail points at **something different about the slow requests**. Find what it is: here, orders with many lines.' },

    { type: 'match', after: 4, prompt: 'Match each tool to the question it answers.',
      pairs: [['Latency dashboard (p50/p95/p99)', 'How slow, for how many requests?'], ['Trace', 'Where does one request spend its time waiting?'], ['CPU profile (pprof)', 'Which functions burn CPU inside the process?'], ['EXPLAIN ANALYZE', 'How does the database run this query?'], ['Load test', 'How does it behave under realistic traffic?']] },

    { type: 'spot', prompt: 'This handler is slow for big orders. Which line is the main problem?',
      code: { lang: 'go', src: `
        order, err := h.store.GetOrder(ctx, id)
        if err != nil {
        	return nil, err
        }
        for i, line := range order.Lines {
        	stock, err := h.inventory.Get(ctx, line.SKU)
        	if err != nil {
        		return nil, err
        	}
        	out.Lines[i].InStock = stock.Available > 0
        }
        return out, nil` },
      lines: [6],
      explain: 'A network call inside the loop: one round trip per line. With 60 lines that’s 60 waits. Look for a batch endpoint, or run the calls with bounded concurrency.' },

    { type: 'order', prompt: 'Put the performance work in order.',
      items: ['Read the percentiles and agree what “fast enough” means', 'Find slow traces and see what they have in common', 'Pick the biggest span and identify the suspect', 'Fix it in its own PR, with behaviour tests still passing', 'Measure again the same way and record the numbers', 'Repeat for the next biggest thing, if still needed'],
      explain: 'Measure, find, fix the biggest thing, prove it, repeat. Separate PRs let each fix show its own effect, and you stop as soon as the target is met.' },

    { type: 'bucket', prompt: 'Safe to cache for a few minutes on the order summary?', buckets: ['Reasonable to cache', 'Don’t cache'],
      items: [
        ['Product names', 0],
        ['Product image URLs', 0],
        ['The list of product categories', 0],
        ['Live stock levels', 1],
        ['The price charged at checkout', 1],
        ['This customer’s chosen delivery slot', 1]
      ],
      explain: 'Cache what is the same for everyone, changes rarely and is harmless when a little stale. Don’t cache what must be exactly right now, or what belongs to one customer, unless you have thought hard about keys and invalidation.' },

    { type: 'cloze', code: true, text: `EXPLAIN {{ANALYZE}}
SELECT * FROM delivery_slots WHERE order_id = 'o_552';
-- Seq Scan on delivery_slots ...

CREATE INDEX {{CONCURRENTLY}} idx_delivery_slots_order_id
  ON delivery_slots ({{order_id}});`,
      distractors: ['QUICKLY', 'id', 'VERBOSE', 'LOCK'],
      explain: '`EXPLAIN ANALYZE` shows the real plan and timing. Index the column the query filters on, and build it `CONCURRENTLY` so writes aren’t blocked on a live table.' },

    { type: 'ab', q: 'Which PR description would you rather approve for ORD-455?',
      a: { lang: 'text', label: 'Feels faster', src: `
        Batched the catalog calls. Tested locally and the
        summary loads way faster now. Should fix the issue.` },
      b: { lang: 'text', label: 'With numbers', src: `
        Batch catalog lookups (GetMany) instead of one call
        per line. Staging load test, 60-line orders:
          p50 180 -> 120 ms, p95 1.4 s -> 520 ms,
          p99 4.2 s -> 1.6 s. Body unchanged (golden tests).
        Index PR follows separately.` },
      answer: 'b',
      explain: 'The numbered description measures what the ticket asked for, on the kind of order that was slow, and shows behaviour is unchanged. "Loads way faster locally" was probably measured on a two-line order.' },

    { type: 'scenario', title: 'ORD-455: the slow summary', intro: 'You have the ticket, a dashboard and a tracing tool. Your tech lead says: “No rush, but I’d like this before the January sale.”',
      meters: { 'customer experience': 40, 'system safety': 80 },
      steps: [
        { text: 'Where do you start?',
          choices: [
            { label: 'Filter traces for requests over 3 s and compare them with fast ones', score: 2, effects: { 'customer experience': 10 }, feedback: 'Every slow trace has a big order and dozens of catalog spans. The fast ones have two or three lines.' },
            { label: 'Add a cache in front of the whole endpoint', score: 0, effects: { 'system safety': -15 }, feedback: 'You don’t know what’s slow yet, and you’ve just risked serving one customer’s summary to another.' },
            { label: 'Rewrite the JSON encoding to be faster', score: 0, feedback: 'The trace says encoding takes 6 ms. Measure first.' }
          ] },
        { text: 'The catalog calls are the biggest span. The catalog team has no batch endpoint yet. What do you do?',
          choices: [
            { label: 'Run the calls concurrently with a limit of 8, after checking with the catalog team', score: 2, effects: { 'customer experience': 20 }, feedback: 'p99 drops a lot. The catalog team is happy because you asked, and they add a batch endpoint to their backlog.' },
            { label: 'Launch one goroutine per line, with no limit', score: 0, effects: { 'system safety': -25, 'customer experience': 5 }, feedback: 'A 200-line order fires 200 requests at once. The catalog service starts returning 429s and its on-call gets paged.' },
            { label: 'Wait for the batch endpoint before doing anything', score: 1, feedback: 'Cleanest long-term, but customers wait weeks. A bounded fix now plus the batch call later is better.' }
          ] },
        { text: 'You also add the index. How do you show the ticket is done?',
          choices: [
            { label: 'Before/after p50, p95 and p99 from the dashboard over a normal week, linked on the ticket', score: 2, effects: { 'customer experience': 15, 'system safety': 5 }, feedback: 'p99 is 380 ms. The acceptance criteria are met, with evidence anyone can check.' },
            { label: 'Ask a teammate whether it feels faster now', score: 0, feedback: 'Their order has two lines. It always felt fast.' }
          ] }
      ],
      outro: 'Performance work is a loop: **measure, find the biggest thing, fix it, prove it with the same measurement.**' }
  ],

  flashcards: [
    { q: 'What do p50, p95 and p99 mean?', a: 'The time that 50%, 95% and 99% of requests were faster than. p99 shows the slowest 1 in 100.' },
    { q: 'Why are averages misleading for latency?', a: 'A few very slow requests barely move the average, so it hides the people waiting longest.' },
    { q: 'Trace or profile: which for “where does this request wait”?', a: 'A trace. A profile (pprof) shows where CPU or memory is spent inside the process.' },
    { q: 'What does a Seq Scan in EXPLAIN usually point to on a large table?', a: 'A missing index on the filtered column: the database reads every row to find a few.' },
    { q: 'What are “chatty calls” and the usual fix?', a: 'Many small calls to another service in a loop. Use a batch endpoint, or bounded concurrency if there isn’t one.' },
    { q: 'How do you prove a performance fix?', a: 'Measure before and after the same way (same percentiles, comparable traffic) and put the numbers in the PR.' }
  ],

  glossary: [
    { term: 'Chatty calls', def: 'Making many small calls to another service, often one per item in a loop, so round-trip time adds up.', like: 'A waiter fetching sixty dishes one per trip.', aka: ['chatty API', 'N+1 calls'] },
    { term: 'Batch endpoint', def: 'An API endpoint that handles many items in one request, such as fetching products by a list of IDs.', like: 'Carrying everything on one tray.', aka: ['bulk endpoint'] },
    { term: 'CPU profile', def: 'A record of which functions a program spent its CPU time in, gathered by sampling while it runs.', like: 'A time-and-motion study of a kitchen.' },
    { term: 'Flame graph', def: 'A picture of a profile where each bar is a function and its width shows how much time was spent in it.', like: 'A skyline where the widest buildings are where the time went.' },
    { term: 'Load test', def: 'Sending realistic, sustained traffic to a system to measure its latency and limits before real users do.', like: 'A fire drill with a full building.' },
    { term: 'Online index build', def: 'Creating a database index without blocking writes, such as PostgreSQL’s CREATE INDEX CONCURRENTLY.', like: 'Adding shelf labels while the shop stays open.', aka: ['CREATE INDEX CONCURRENTLY'] }
  ],

  takeaways: [
    'Define slow with **p50, p95, p99**, never the average.',
    'Traces show waiting; profiles show working. Look before you fix.',
    'Usual suspects: N+1, chatty calls, missing index. Fix the **biggest** first.',
    'Cache with care, and prove every fix with before/after numbers.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('wt-integration', {
  eli5: 'A courier company will send our server a message every time a parcel moves, so we check each message really came from them, store it once, say “thanks” straight away, and do the actual work later.',

  cards: [
    { kind: 'concept', title: 'Someone else is going to call *you*',
      body: 'Most tickets have you calling other services. This one is the other way round. **Tap the lines.**',
      code: { lang: 'text', src: `
        ORD-501 · Story · orders-api · Priority: High
        Consume Parcelwise delivery webhooks

        Parcelwise (our new courier) will POST delivery events
        to us. Update the order status and notify the member.

        Acceptance criteria
        1. POST /v1/webhooks/parcelwise accepts events with a
           valid signature; missing or invalid -> 401.
        2. We reply within 2 s.
        3. Duplicate events never cause duplicate notifications.
        4. If notifications is down we retry; after 5 failures
           the event goes to a dead-letter queue and alerts.
        5. Out-of-order events never move an order backwards.

        Tech notes: signing secret in the secrets manager.
        Use the existing jobs queue. Docs: Parcelwise
        "Webhooks" guide (linked).`,
        notes: {
          2: 'A **[[webhook|Webhook]]** is an HTTP request another company’s system sends to *your* API when something happens, instead of you asking them repeatedly.',
          8: 'Anyone on the internet can POST to this URL. The **signature** proves it was Parcelwise.',
          10: 'Fast replies, because the sender has a timeout and will retry if you’re slow.',
          11: 'This criterion exists because webhooks **do** arrive twice. That’s normal, not a bug at their end.',
          13: 'A **[[dead-letter queue|Dead-letter queue]]** (DLQ) holds messages that failed too many times, so a human can look.',
          18: 'The third party’s docs are the real spec. Read them before writing a line.'
        } } },

    { kind: 'example', title: 'Reading the third party’s docs',
      body: 'An excerpt from the (fictional) Parcelwise webhook guide. Every sentence is a requirement for you. **Tap the lines.**',
      code: { lang: 'text', src: `
        Every request includes a header:
          Parcelwise-Signature: t=1765716000,v1=5e8c41…
        v1 = hex(HMAC-SHA256(signing_secret, t + "." + body))
        where body is the raw request body, byte for byte.
        Reject requests where t is over 5 minutes old.

        Reply 2xx within 10 s. Otherwise we retry with
        backoff for up to 24 hours.
        Delivery is at least once: an event id may repeat.
        Events are not guaranteed to arrive in order.

        {"id": "evt_8KQ2", "type": "parcel.delivered",
         "occurredAt": "2026-12-14T10:02:11Z",
         "data": {"orderRef": "o_552", "parcelId": "pcl_19"}}`,
        notes: {
          3: 'An **HMAC** over the timestamp and body, with a secret only you and Parcelwise know.',
          4: '**Raw** body: the exact bytes received. Parse and re-encode the JSON and the bytes change, and the signature won’t match.',
          5: 'The timestamp check stops a **replay attack**: someone who captured an old, validly signed request can’t resend it next week.',
          7: 'Anything other than a fast 2xx means "try again". Including a 500 you returned because a downstream service was slow.',
          9: '**At least once**: you will see duplicates. Deduplicate on `id`.',
          10: 'A "delivered" event can arrive before "out for delivery". Don’t let the order go backwards.',
          12: 'Keep a few real payloads like this one. They become your test data.'
        } } },

    { kind: 'metaphor', title: 'The post room at reception',
      body: `A courier drops parcels at your office reception all day. A good receptionist:

        - **checks the tamper seal** before accepting anything (the signature),
        - **signs for it once**, noting the tracking number, so a second delivery of the same parcel is recognised (deduplication),
        - **puts it in the post room** and says "thanks" at once, so the courier isn’t kept waiting (respond fast, queue it),
        - lets the post-room staff **deliver it to desks later**, trying again if someone’s out (worker with retries),
        - and puts parcels nobody can deliver on a **returns shelf** for a human to sort out (dead-letter queue).

        A receptionist who walks every parcel upstairs personally keeps the courier waiting, and the courier leaves and comes back with it again.` },

    { kind: 'code', title: 'The handler: verify, record, reply',
      body: 'Everything slow happens later. **Tap the lines.**',
      code: { lang: 'go', src: `
        func (h *Handler) Parcelwise(w http.ResponseWriter, r *http.Request) {
        	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 1<<20))
        	if err != nil {
        		http.Error(w, "bad body", http.StatusBadRequest)
        		return
        	}
        	sig := r.Header.Get("Parcelwise-Signature")
        	if err := verify(h.secret, sig, body, h.now()); err != nil {
        		http.Error(w, "invalid signature", http.StatusUnauthorized)
        		return
        	}
        	var ev Event
        	if err := json.Unmarshal(body, &ev); err != nil || ev.ID == "" {
        		http.Error(w, "bad event", http.StatusBadRequest)
        		return
        	}
        	// one DB transaction: insert event (if new) + enqueue job
        	if err := h.inbox.SaveAndEnqueue(r.Context(), ev.ID, body); err != nil {
        		http.Error(w, "try again", http.StatusInternalServerError)
        		return
        	}
        	w.WriteHeader(http.StatusOK)
        }`,
        notes: {
          2: 'Read the **raw bytes** first (with a size cap, so nobody can send you a gigabyte). You need them unchanged for the signature.',
          8: 'Verify **before** parsing or trusting anything in the body.',
          18: 'Saving the event and creating its job in **one transaction** means they can’t get out of step: no saved-but-never-processed events. (This is the idea behind the [[transactional outbox|Transactional outbox]].) A duplicate event inserts nothing and creates no job.',
          19: 'A 500 here is fine: Parcelwise will retry, and dedupe makes the retry harmless.',
          22: 'Typically a few milliseconds. The member’s notification happens in the worker.'
        } } },

    { kind: 'code', title: 'Verifying the signature',
      body: 'Follow the docs exactly. **Tap the lines.**',
      code: { lang: 'go', src: `
        func verify(secret []byte, header string, body []byte, now time.Time) error {
        	ts, sig, err := parseSigHeader(header) // "t=…,v1=…"
        	if err != nil {
        		return ErrBadSignature
        	}
        	age := now.Sub(time.Unix(ts, 0))
        	if age > 5*time.Minute || age < -5*time.Minute {
        		return ErrStaleTimestamp
        	}
        	mac := hmac.New(sha256.New, secret)
        	fmt.Fprintf(mac, "%d.", ts)
        	mac.Write(body)
        	got, err := hex.DecodeString(sig)
        	if err != nil || !hmac.Equal(got, mac.Sum(nil)) {
        		return ErrBadSignature
        	}
        	return nil
        }`,
        notes: {
          6: 'Too old (or from the future): reject, even if the signature is valid. This is the replay protection.',
          11: 'Exactly what the docs say is signed: the timestamp, a dot, then the raw body.',
          14: '`hmac.Equal` compares in **constant time**. A normal `==` can stop at the first differing byte, and the timing difference can leak how much of a forged signature was right.'
        } } },

    { kind: 'sequence', title: 'Fast reply now, real work later',
      body: 'Two halves, joined by the queue. Step through it.',
      actors: ['Parcelwise', 'orders-api', 'jobs queue', 'Worker'],
      steps: [
        { from: 0, to: 1, label: 'POST event evt_8KQ2 (signed)', note: 'Read raw body, verify signature and timestamp.' },
        { from: 1, to: 2, label: 'save event + enqueue job', note: 'One transaction. If `evt_8KQ2` already exists, nothing is added.' },
        { from: 1, to: 0, label: '200 OK (in a few ms)', dashed: true, note: 'Parcelwise is happy and won’t retry.' },
        { from: 0, to: 1, label: 'POST evt_8KQ2 again', note: 'Their network blipped and they didn’t see our 200. A duplicate, as promised in their docs.' },
        { from: 1, to: 0, label: '200 OK (already have it)', dashed: true, note: 'Recognised by event ID. No new job, no second notification.' },
        { from: 3, to: 2, label: 'take job', note: 'Later (milliseconds or minutes), a worker picks the job up.' },
        { at: 3, label: 'update order, notify member', note: 'Only moves the order forward; sends the notification with an idempotency key. Fails? The job is retried with backoff.' }
      ] },

    { kind: 'concept', title: 'Duplicates and out-of-order events',
      body: `Two rules make the worker safe to run any number of times, in any order:

        \`\`\`sql
        -- In SaveAndEnqueue: one row per event, ever
        INSERT INTO webhook_events (event_id, body)
        VALUES ($1, $2)
        ON CONFLICT (event_id) DO NOTHING;

        -- In the worker: an order only moves forward
        UPDATE orders SET status = $2, status_rank = $3
        WHERE id = $1 AND status_rank < $3;
        \`\`\`

        \`ON CONFLICT DO NOTHING\` makes the duplicate a no-op. The \`status_rank\` check (say, *shipped* = 2, *out for delivery* = 3, *delivered* = 4) means a late "out for delivery" can’t undo "delivered". That makes the worker an [[idempotent consumer|Idempotent consumer]].` },

    { kind: 'diagram', title: 'Retries and the dead-letter queue',
      body: 'What happens when the worker’s call to `notifications` fails.',
      nodes: [
        { id: 'q', label: 'jobs queue', icon: '📬', x: 1, y: 0 },
        { id: 'w', label: 'Worker', icon: '⚙️', x: 1, y: 1, tone: 'accent' },
        { id: 'n', label: 'notifications', icon: '✉️', x: 3, y: 1 },
        { id: 'r', label: 'Retry with backoff', icon: '⏳', x: 0, y: 2, tone: 'warn' },
        { id: 'd', label: 'Dead-letter queue', icon: '🪦', x: 1, y: 3, tone: 'bad' },
        { id: 'a', label: 'Alert + runbook', icon: '🚨', x: 2, y: 3, tone: 'info' },
        { id: 'h', label: 'Human fixes, redrives', icon: '🧑‍🔧', x: 1, y: 4, tone: 'good' }
      ],
      edges: [
        { from: 'q', to: 'w', label: 'take job' },
        { from: 'w', to: 'n', label: 'send' },
        { from: 'w', to: 'r', label: 'fails' },
        { from: 'r', to: 'q', label: 'later', dashed: true },
        { from: 'w', to: 'd', label: 'after 5 tries' },
        { from: 'd', to: 'a' },
        { from: 'd', to: 'h' },
        { from: 'h', to: 'q', label: 'redrive', dashed: true }
      ],
      caption: 'Retries handle blips. The dead-letter queue catches what retries can’t, so nothing is silently lost, and someone is told.' },

    { kind: 'code', title: 'Testing with recorded payloads',
      body: 'Real example bodies saved in `testdata/`, signed in the test with a test secret. **Tap the lines.**',
      code: { lang: 'go', src: `
        func TestParcelwise_RecordedPayloads(t *testing.T) {
        	files := []string{
        		"testdata/out_for_delivery.json",
        		"testdata/delivered.json",
        		"testdata/unknown_type.json",
        	}
        	for _, f := range files {
        		t.Run(f, func(t *testing.T) {
        			body, err := os.ReadFile(f)
        			if err != nil {
        				t.Fatal(err)
        			}
        			req := signedRequest(t, testSecret, body, fixedNow)
        			rec := httptest.NewRecorder()
        			newTestHandler(t).ServeHTTP(rec, req)
        			if rec.Code != http.StatusOK {
        				t.Errorf("status = %d, want 200", rec.Code)
        			}
        		})
        	}
        }`,
        notes: {
          3: 'Copied from the docs’ examples or captured from their sandbox, with any personal data removed. `go test` ignores the `testdata` folder when building, so it’s the standard home for these.',
          5: 'An event type you don’t handle yet should still get **200** (and be ignored or logged), or Parcelwise will retry it for 24 hours.',
          13: 'A helper that signs the body exactly as the docs describe. Other tests flip one byte (→ 401), use an old timestamp (→ 401) and send the same file twice (→ one job).'
        } } },

    { kind: 'pitfall', title: 'Gotchas with webhooks',
      body: `- **Parsing before verifying**, or verifying re-encoded JSON instead of the raw bytes.
        - **Comparing signatures with \`==\`.** Use \`hmac.Equal\`.
        - **Doing the work in the handler.** Slow downstream → timeout → retry → duplicates, and a storm of them during an outage.
        - **Returning 4xx/5xx for event types you don’t know.** They’ll be retried for a day.
        - **Trusting arrival order.** Use \`occurredAt\` or a status rank.
        - **No alert on the dead-letter queue.** A DLQ nobody watches is a bin.
        - **Logging the signing secret** or full payloads with personal data.

        Practice: the \`webhook-receiver\` project in the Go practice folder builds exactly this, step by step.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`verify webhook signature hmac sha256 go\`
        - \`go hmac.Equal constant time compare\`
        - \`webhook idempotency duplicate events\`
        - \`postgres insert on conflict do nothing\`
        - \`dead letter queue redrive\`
        - \`go testdata directory golden files\`

        Read the **crypto/hmac**, **net/http** and **net/http/httptest** package docs on pkg.go.dev, and the provider’s own webhook docs, start to finish, before you write code.` }
  ],

  links: [
    { label: 'net/http/httptest package docs', url: 'https://pkg.go.dev/net/http/httptest' }
  ],

  activities: [
    { type: 'match', after: 1, prompt: 'Match each line of the provider’s docs to what you must build.',
      pairs: [['“HMAC of t + \".\" + raw body”', 'Verify the signature on the exact bytes'], ['“Reject t over 5 minutes old”', 'A timestamp check against replays'], ['“Reply 2xx within 10 s”', 'Respond fast; do the work later'], ['“Delivery is at least once”', 'Deduplicate on the event ID'], ['“Not guaranteed to arrive in order”', 'Never move an order backwards']] },

    { type: 'bucket', after: 3, prompt: 'In the webhook handler (before replying), or later in the worker?', buckets: ['In the handler', 'In the worker'],
      items: [
        ['Read the raw body', 0],
        ['Verify the signature and timestamp', 0],
        ['Save the event ID and enqueue a job', 0],
        ['Update the order status', 1],
        ['Call notifications to email the member', 1],
        ['Retry with backoff when notifications is down', 1]
      ],
      explain: 'The handler does only what’s needed to accept the event safely and quickly. Anything that calls other services, or might be slow or fail, belongs in the worker, where it can be retried.' },

    { type: 'spot', prompt: 'This signature check fails for real Parcelwise requests. Which line is the cause?',
      code: { lang: 'go', src: `
        var ev Event
        if err := json.Unmarshal(body, &ev); err != nil {
        	return ErrBadEvent
        }
        canonical, _ := json.Marshal(ev)
        mac := hmac.New(sha256.New, secret)
        fmt.Fprintf(mac, "%d.", ts)
        mac.Write(canonical)
        if !hmac.Equal(mac.Sum(nil), sig) {
        	return ErrBadSignature
        }` },
      lines: [5, 8],
      explain: 'It signs **re-encoded** JSON. Field order, spacing and unknown fields change, so the bytes differ from what Parcelwise signed. Sign the raw body exactly as received, and verify before parsing.' },

    { type: 'short', q: 'Which Go function compares two MACs in constant time? (package.Function)', accept: ['hmac.Equal'], hint: 'It lives in crypto/hmac.',
      explain: '`hmac.Equal` takes the same time however many bytes match, so an attacker can’t learn a forged signature byte by byte from response times.' },

    { type: 'tf', statement: 'If your webhook handler works correctly, you will never receive the same event twice.', answer: false,
      explain: 'Most providers deliver **at least once**. If they don’t see your 2xx (a timeout, a network blip), they send it again. Deduplicating on the event ID is your job.' },

    { type: 'cloze', code: true, text: `INSERT INTO webhook_events (event_id, body)
VALUES ($1, $2)
ON CONFLICT (event_id) DO {{NOTHING}};

UPDATE orders SET status = $2, status_rank = $3
WHERE id = $1 AND status_rank {{<}} $3;`,
      distractors: ['UPDATE', '>', '=', 'DELETE'],
      explain: '`DO NOTHING` turns a duplicate event into a no-op. Updating only when the new rank is **higher** means late, out-of-order events can’t move an order backwards.' },

    { type: 'mcq', q: 'Parcelwise starts sending a new event type, `parcel.weighed`, that you don’t handle. What should your endpoint return?',
      options: ['200, and log or ignore it', '400, because the type is not recognised', '501 Not Implemented', '500, so someone notices'],
      answer: 0,
      why: [null, 'Any non-2xx means "retry". You’d get the same event for 24 hours.', 'Still not 2xx, so still retried for a day.', 'Retries, alerts and noise, for an event you could safely ignore.'],
      explain: 'Accept what you don’t need with **200** and log it. New event types are normal; turning them into errors creates a day of retries.' },

    { type: 'order', prompt: 'Put the handler’s steps in order.',
      items: ['Read the raw body with a size limit', 'Verify the signature and timestamp', 'Parse the JSON and check the event ID', 'Save the event and enqueue a job in one transaction', 'Reply 200'],
      explain: 'Raw bytes first (you need them exactly), trust nothing until the signature checks out, then record it durably, and only then say yes.' },

    { type: 'scenario', title: 'ORD-501: the first week live', intro: 'The Parcelwise integration went live on Monday. It’s Thursday.',
      meters: { 'member trust': 70, 'courier relationship': 70 },
      steps: [
        { text: 'A member complains they got three “Your parcel was delivered” emails. Where do you look first?',
          choices: [
            { label: 'Logs for that event ID: was it received three times, and were three jobs created?', score: 2, effects: { 'member trust': 10 }, feedback: 'Received three times, one job. But the worker retried after a timeout *after* notifications had already sent. The notification call needs an idempotency key too.' },
            { label: 'Email Parcelwise asking them to stop sending duplicates', score: 0, effects: { 'courier relationship': -15 }, feedback: 'Their docs say at least once. Duplicates are part of the deal; handling them is your job.' },
            { label: 'Turn off retries in the worker', score: 0, effects: { 'member trust': -15 }, feedback: 'Now a brief notifications outage means members get nothing at all.' }
          ] },
        { text: 'notifications has a 20-minute outage. What do you want to happen?',
          choices: [
            { label: 'The handler keeps replying 200; jobs retry with backoff; nothing reaches the DLQ unless it fails 5 times', score: 2, effects: { 'member trust': 10, 'courier relationship': 10 }, feedback: 'The queue absorbs the outage. Emails arrive a bit late, and Parcelwise never sees an error.' },
            { label: 'The handler returns 503 so Parcelwise holds the events', score: 1, effects: { 'courier relationship': -10 }, feedback: 'It works, but it pushes your outage onto them, and their retries arrive all at once when you recover.' }
          ] },
        { text: 'The DLQ alert fires: 14 events failed 5 times. They’re for orders that don’t exist in your system. What now?',
          choices: [
            { label: 'Look at the payloads, find the cause (test parcels from their sandbox using the live URL), fix config, then decide whether to redrive or discard', score: 2, effects: { 'courier relationship': 10 }, feedback: 'You raise it with Parcelwise with examples; they fix their config. The 14 are discarded with a note on the ticket.' },
            { label: 'Redrive them all straight away', score: 0, feedback: 'They fail five more times. Redrive after fixing the cause, not before.' },
            { label: 'Delete the DLQ messages; it’s only 14', score: 1, effects: { 'member trust': -5 }, feedback: 'Probably harmless this time, but you don’t know why they failed. Look first.' }
          ] }
      ],
      outro: 'Webhooks are someone else’s retries landing on your server. **Verify, deduplicate, reply fast, process later, and watch the dead letters.**' }
  ],

  flashcards: [
    { q: 'Why must webhook signatures be checked on the raw body?', a: 'The sender signed the exact bytes. Parsing and re-encoding JSON changes the bytes, so the signature won’t match.' },
    { q: 'What does the timestamp in a webhook signature protect against?', a: 'Replay attacks: resending an old, validly signed request. Reject timestamps outside a short window.' },
    { q: 'Why respond fast and process later?', a: 'Senders time out and retry. Slow processing in the handler causes duplicates; a queue lets work be retried safely.' },
    { q: 'How do you make duplicate webhook deliveries harmless?', a: 'Record each event ID once (for example INSERT … ON CONFLICT DO NOTHING) and make the worker idempotent.' },
    { q: 'What should happen to an event that keeps failing?', a: 'Retry with backoff; after a limit, move it to a dead-letter queue, alert, fix the cause, then redrive or discard.' },
    { q: 'What status should you return for an event type you don’t handle?', a: '200 (and log it). Anything else gets retried.' }
  ],

  glossary: [
    { term: 'Webhook signature', def: 'A value the sender computes over a request (usually an HMAC of a timestamp and the raw body) so the receiver can check who sent it and that it wasn’t changed.', like: 'A tamper-evident seal on a parcel.' },
    { term: 'Signing secret', def: 'The shared secret a webhook provider and receiver both use to compute and check signatures. Kept in a secrets manager, never in code or logs.', like: 'The stamp only you and the courier own.', aka: ['webhook secret'] },
    { term: 'Replay attack', def: 'Capturing a genuine, valid request and sending it again later to repeat its effect.', like: 'Photocopying a signed cheque and cashing it twice.' },
    { term: 'Raw body', def: 'The exact bytes of an HTTP request body as received, before any parsing.', like: 'The original letter, not your typed-up copy of it.' },
    { term: 'Out-of-order delivery', def: 'Events arriving in a different order from the one in which they happened.', like: 'Postcards from a holiday arriving in the wrong order.' },
    { term: 'Redrive', def: 'Moving messages from a dead-letter queue back to the main queue to be processed again, after fixing the cause.', like: 'Putting returned parcels back in the van once you have the right address.' },
    { term: 'Recorded payload', def: 'A real example request body saved as a test file, used to test a handler against what the provider actually sends.', like: 'A sample letter kept to practise opening the post.', aka: ['test fixture', 'testdata'] }
  ],

  takeaways: [
    'Read the provider’s docs first: signature, timeouts, retries, ordering.',
    'Verify the signature on the **raw body** with `hmac.Equal`, plus a timestamp window.',
    'Dedupe on event ID, reply 200 fast, process in a worker.',
    'Retries with backoff, then a dead-letter queue with an alert. Test with recorded payloads.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.boss('dev-walkthrough', {
  title: 'The Sprint Board Golem',
  intro: 'Five tickets, stacked into one stone giant: a feature, a bug, a migration, a slow endpoint and a webhook. Read carefully, ask the right questions and prove every fix.',
  questions: [
    { type: 'match', prompt: 'Match each status code from POST /v2/auth/code/start to when it is returned.',
      pairs: [['200', 'Challenge started, for a member or a prospect'], ['400', 'Invalid email or unknown clientId'], ['429', 'Same email again within 30 seconds'], ['503', 'The email service is down or timing out'], ['500', 'Anything unexpected went wrong']] },

    { type: 'ab', q: 'Which function would you approve for generating sign-in codes?',
      a: { lang: 'go', label: 'crypto/rand', src: `
        func newCode() (string, error) {
        	n, err := rand.Int(rand.Reader, big.NewInt(1_000_000))
        	if err != nil {
        		return "", err
        	}
        	return fmt.Sprintf("%06d", n.Int64()), nil
        }` },
      b: { lang: 'go', label: 'math/rand', src: `
        func newCode() string {
        	n := rand.Intn(1_000_000) // math/rand
        	return strconv.Itoa(n)
        }` },
      answer: 'a',
      explain: 'The crypto/rand version is unpredictable and zero-pads to six digits. The math/rand version is predictable, and `strconv.Itoa` turns 4821 into a four-digit "code".' },

    { type: 'estimate', q: 'How many different 6-digit codes are there (000000 to 999999)?', answer: 1000000, unit: 'codes', tolerance: 2, min: 1000, max: 1000000000,
      explain: 'Ten choices per digit, six digits: 10⁶ = **1,000,000**. That’s why codes must expire, allow few attempts and be stored only as an HMAC: a million is small for a computer.' },

    { type: 'multi', q: 'Which belong in the stored challenge record? Pick all that apply.',
      options: ['An HMAC of the code', 'The subject (user or prospect) it signs in', 'An attempts counter', 'An expiresAt time checked by the code', 'The plain 6-digit code', 'The HMAC secret'],
      answers: [0, 1, 2, 3],
      explain: 'Store the hash, who it is for, how many tries are left and when it expires. Never the plain code, and never the secret, which lives in the secrets manager.' },

    { type: 'tf', statement: 'During a rolling deploy, old and new versions of a service can write to the same database at the same time.', answer: true,
      explain: 'Instances are replaced a few at a time, so both versions run together for a while. That is why new columns start nullable and drops come last.' },

    { type: 'tf', statement: 'A wide gap between p50 and p99 usually means some kind of request is much slower than the rest.', answer: true,
      explain: 'If everything were slow, the median would be slow too. A wide gap points at something different about the slow requests, like big orders.' },

    { type: 'bucket', prompt: 'Which worked ticket does each clue belong to?', buckets: ['Intermittent bug', 'Data migration', 'Performance', 'Webhook integration'],
      items: [
        ['`now=09:16:07` logged at 09:14:05', 0],
        ['Error says `invalid_token` for an expired token', 0],
        ['`WHERE phone_e164 IS NULL` in the UPDATE', 1],
        ['Old instances still insert without the new column', 1],
        ['Sixty catalog spans, one after another', 2],
        ['`Seq Scan` with 3 million rows removed by filter', 2],
        ['The same event ID arrives twice', 3],
        ['`t=` timestamp checked against a 5-minute window', 3]
      ],
      explain: 'Clock evidence and misleading error codes point at the logout bug; nullable columns and guarded updates at the migration; spans and query plans at performance; duplicates and signatures at the webhook.' },

    { type: 'spot', prompt: 'This webhook handler causes duplicate events during a notifications outage. Which line is the problem?',
      code: { lang: 'go', src: `
        body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 1<<20))
        if err != nil {
        	http.Error(w, "bad body", http.StatusBadRequest)
        	return
        }
        if err := verify(h.secret, sig, body, h.now()); err != nil {
        	http.Error(w, "invalid signature", http.StatusUnauthorized)
        	return
        }
        if err := h.notify.Delivered(r.Context(), body); err != nil {
        	http.Error(w, "try again", http.StatusInternalServerError)
        	return
        }
        w.WriteHeader(http.StatusOK)` },
      lines: [10],
      explain: 'It calls notifications **inside** the handler. When notifications is slow or down, the sender times out or gets a 500 and retries, creating duplicates. Save and enqueue, reply 200, and notify from a worker.' },

    { type: 'order', prompt: 'Order the work on a feature ticket, from landing on your board to switched on.',
      items: ['Read the ticket and the design comment, marking unknown words', 'Ask clarifying questions in the ticket', 'Agree the request/response contract and statuses', 'Turn acceptance criteria into test tables', 'Ship small PRs behind a feature flag', 'Turn the flag on in staging and check logs and dashboards'],
      explain: 'Understand, ask, agree the contract, write down how you will prove it, build in small slices, then switch it on where it is safe to watch.' },

    { type: 'cloze', text: 'To add a field to live data: add it as {{nullable}}, deploy {{dual}} writes, backfill in {{batches}} with an idempotent script, verify, switch reads behind a flag, and finally {{drop}} the old field.',
      distractors: ['NOT NULL', 'single', 'one go', 'rename'],
      explain: 'That is expand and contract: every step works with both old and new code running, and each can be paused or reversed.' },

    { type: 'mcq', q: 'The backfill crashed after 1.1 million of 2.4 million rows. What is the best next step?',
      options: ['Fix the cause and re-run it; it is resumable and only touches unfilled rows', 'Restore the database from last night’s backup and start again', 'Write a new script for the remaining rows by hand', 'Switch reads now, since nearly half the rows are done'],
      answer: 0,
      why: [null, 'You would lose a day of real member changes to undo a script that is safe to re-run.', 'The existing script already handles this; a hand-written one is new risk.', 'More than half the rows have no value yet. Verify before switching reads.'],
      explain: 'This is why backfills are **idempotent and resumable**: `WHERE phone_e164 IS NULL` plus progress by ID mean re-running simply carries on.' },

    { type: 'short', q: 'Which Go package do you use for unpredictable random numbers, such as one-time codes? (package path)', accept: ['crypto/rand'], hint: 'Not math/rand.',
      explain: '`crypto/rand` uses the operating system’s secure random source. `math/rand` is fast but predictable, which is fine for games and tests, never for secrets.' }
  ]
});

KS.sheet('dev-walkthrough', {
  title: 'Ticket to production cheat sheet',
  sections: [
    { title: 'Every ticket, every time', md: `1. Read the ticket **and** the design comments. Mark every unknown word.
      2. Decode the jargon (glossary, docs, ask).
      3. Write clarifying questions **in the ticket**, to the person who decides.
      4. Agree the contract or the plan (fields, statuses, phases).
      5. Acceptance criteria → test table rows.
      6. Slice into small PRs, behind a flag if half-finished.
      7. Prove it: tests, curl, dashboards, numbers.
      8. Close the loop: summary, follow-up tickets, check a week later.` },
    { title: 'Feature: start sign-in endpoint', md: `| Need | Do |
      |---|---|
      | Code | 6 digits, \`crypto/rand\`, \`%06d\` |
      | Storage | HMAC of code, subject, attempts, \`expiresAt\`; TTL only for clean-up |
      | Resend limit | conditional write on \`RESEND#email\` → 429 + Retry-After |
      | Enumeration | same 200 and similar timing for members and prospects |
      | Email down | clean up both records → 503 |
      | Statuses | 200, 400, 429, 500, 503 |

      Never log the code. Normalise the email first.` },
    { title: 'Bug: intermittent', md: `- "Can’t reproduce" → get **user IDs, exact times, versions, recent changes**.
      - Find those requests in the logs; compare host clocks and timestamps.
      - Write hypotheses; rule each in or out with evidence.
      - Logout suspects: **clock skew**, token expiry and refresh, stale caches (JWKS, gateway).
      - Failing test first (inject the clock), then fix.
      - Small leeway (under a minute) for drift; fix the real clock.
      - PR: evidence, test commit then fix commit, follow-up tickets.` },
    { title: 'Data: expand and contract', md: `| Step | Writes | Reads |
      |---|---|---|
      | Add nullable field | old | old |
      | Dual write | both | old |
      | Backfill + verify | both | old |
      | Switch reads (flag) | both | new |
      | Contract (drop old) | new | new |

      Backfill: keyset batches (\`id > $1 … LIMIT 500\`), \`WHERE new IS NULL\`, dry run, throttle, report what can’t convert. No NOT NULL or DROP while old code runs.` },
    { title: 'Performance: measure first', md: `- Define slow with **p50 / p95 / p99**, never the average.
      - Trace = where it **waits**; profile (pprof) = where it **works**.
      - Suspects: **N+1** queries, **chatty calls** in a loop, **missing index** (\`EXPLAIN ANALYZE\` → Seq Scan).
      - Fix the biggest span first, one PR per fix.
      - Batch endpoint, or bounded concurrency; \`CREATE INDEX CONCURRENTLY\`.
      - Cache only shared, rarely-changing data; decide key, TTL, invalidation.
      - Prove it: same percentiles before and after.` },
    { title: 'Integration: consuming a webhook', md: `1. Read the provider’s docs: signature, timeout, retries, ordering.
      2. Read the **raw body** (size-capped).
      3. Verify HMAC over \`t + "." + body\` with \`hmac.Equal\`; reject old \`t\`.
      4. Save event ID **once** (\`ON CONFLICT DO NOTHING\`) + enqueue, one transaction.
      5. Reply **200** fast, including unknown event types.
      6. Worker: idempotent, only moves state forward, retries with backoff.
      7. After N failures → DLQ + alert → fix → redrive.
      8. Test with recorded payloads in \`testdata/\`.` },
    { title: 'Go test table template', md: `\`\`\`go
      tests := []struct {
      	name string
      	body string
      	want int
      }{
      	{"valid", \`{"email":"a@b.com"}\`, 200},
      	{"missing email", \`{}\`, 400},
      }
      for _, tt := range tests {
      	t.Run(tt.name, func(t *testing.T) { /* call, compare */ })
      }
      \`\`\`
      One row per acceptance criterion, plus edge cases. Fake the clock, store and mailer.` }
  ]
});
