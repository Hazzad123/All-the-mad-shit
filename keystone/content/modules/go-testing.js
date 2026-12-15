// Module: go-testing — Testing in Go
// World: Go in Practice. Lessons: go-test-basics, go-test-doubles, go-test-integration, go-test-advanced.

KS.lesson('go-test-basics', {
  eli5: 'In Go you write each test as a list of examples (input and expected answer) and one loop that checks them all, so adding a new case is just adding a line.',

  cards: [
    { kind: 'concept', title: 'The ticket already wrote your tests',
      body: `A ticket for \`accounts-auth\` arrives with an [[acceptance criteria]] table:

        \`\`\`text
        JH-2214  Validate email on sign-up
        | Input                  | Result            |
        |------------------------|-------------------|
        | ana@example.com        | accepted          |
        | (empty)                | error: required   |
        | ana.example.com        | error: format     |
        | ana@@example.com       | error: format     |
        | "  ana@example.com "   | accepted (trimmed)|
        \`\`\`

        Look at it again: each row is an **input** and an **expected result**. That is exactly the shape of a Go **table-driven test**. You copy the rows into a slice, write one loop, and every acceptance criterion becomes a test case the reviewer can tick off line by line.

        This lesson is how that works, how to run it, and how to make failures explain themselves.` },

    { kind: 'metaphor', title: 'The marking sheet',
      body: `A teacher marking 30 maths papers does not invent a new method for each one. They have an **answer key**: question, correct answer. Same procedure every time: read the answer, compare with the key, tick or cross.

        A table-driven test is that answer key. The **table** lists the questions and right answers. The **loop** is the teacher’s routine. When a new edge case turns up (a bug report, a new rule), you add one row to the key; the routine does not change.

        And a good teacher writes *why* next to a cross ("you forgot to carry the 1"), not just ✗. Good test messages do the same.` },

    { kind: 'code', title: 'The testing package in 30 seconds',
      body: 'Go’s test tool is built in. No framework to install. Tap the lines.',
      code: { lang: 'go', src: `
        // file: email_test.go  (same folder as email.go)
        package validate

        import "testing"

        func TestValidateEmail_Valid(t *testing.T) {
            err := ValidateEmail("ana@example.com")
            if err != nil {
                t.Errorf("ValidateEmail(valid) = %v, want nil", err)
            }
        }`,
        notes: {
          1: 'Test files end in `_test.go`. They are compiled only by `go test`, never into your binary.',
          4: 'The standard library `testing` package is all you need.',
          6: 'A test is any function named `TestXxx` taking `*testing.T`. `go test` finds and runs them all.',
          9: '`t.Errorf` marks the test failed and **keeps going**. `t.Fatalf` marks it failed and **stops this test** now; use it when carrying on would be pointless (for example, setup failed).'
        } },
      note: 'Go has no built-in `assert`. Plain `if` plus `t.Errorf` is idiomatic. Some teams add an assertion library; others prefer the standard style. Both are common.' },

    { kind: 'code', title: 'Acceptance criteria → table → loop',
      body: 'The JH-2214 table, turned into Go. Each row from the ticket is one line. Tap the lines.',
      code: { lang: 'go', src: `
        func TestValidateEmail(t *testing.T) {
            tests := []struct {
                name    string
                input   string
                wantErr error
            }{
                {"valid address", "ana@example.com", nil},
                {"empty", "", ErrRequired},
                {"missing at sign", "ana.example.com", ErrFormat},
                {"two at signs", "ana@@example.com", ErrFormat},
                {"surrounding spaces trimmed", "  ana@example.com ", nil},
            }
            for _, tt := range tests {
                t.Run(tt.name, func(t *testing.T) {
                    err := ValidateEmail(tt.input)
                    if !errors.Is(err, tt.wantErr) {
                        t.Errorf("ValidateEmail(%q) = %v, want %v",
                            tt.input, err, tt.wantErr)
                    }
                })
            }
        }`,
        notes: {
          2: 'An **anonymous struct** slice: the table. One field per column of the ticket.',
          3: '`name` describes the case in words. It becomes the subtest name in the output.',
          7: 'One row per acceptance criterion. A reviewer can check the ticket against this block line by line.',
          14: '`t.Run` starts a **subtest** for each row. A failing row does not stop the others.',
          16: '`errors.Is` handles wrapped errors, and `errors.Is(nil, nil)` is true, so one check covers valid and invalid rows.',
          17: 'The message names the function, the input, what you got and what you wanted.'
        } } },

    { kind: 'example', title: 'What a failure looks like',
      body: `Someone “simplifies” the validator and breaks the double-@ rule. \`go test\` prints:

        \`\`\`text
        --- FAIL: TestValidateEmail (0.00s)
            --- FAIL: TestValidateEmail/two_at_signs (0.00s)
                email_test.go:17: ValidateEmail("ana@@example.com") = <nil>, want invalid email format
        FAIL
        FAIL    juniper/accounts-auth/validate   0.004s
        \`\`\`

        Read it top down: which test, which **subtest** (spaces in names become underscores), which file and line, then the message. Without opening any code you know the input, the result and the expectation.

        Compare that with a lazy \`t.Error("wrong")\`: you would be rerunning things with print statements to find out what went wrong.` },

    { kind: 'concept', title: 'Error messages that explain',
      body: `The Go team’s own advice for test failures: say **what was called, with what, what it returned, and what was expected**, in that order.

        \`\`\`go
        t.Errorf("Normalise(%q) = %q, want %q", in, got, want)
        \`\`\`

        Habits that make failures readable at 2am:

        - **got before want**, every time, so readers never have to guess which is which.
        - \`%q\` for strings, so empty strings and stray spaces are visible: \`""\`, \`" ana"\`.
        - Include the **input**, since in a table the line number alone does not tell you which row.
        - One clear message per problem. Do not stop at the first mismatch if the others are useful too: \`Errorf\`, not \`Fatalf\`.` },

    { kind: 'code', title: 't.Helper: blame the right line',
      body: 'Shared checking code is fine, but failures should point at the *caller*, not the helper. Tap the lines.',
      code: { lang: 'go', src: `
        func assertStatus(t *testing.T, got, want int) {
            t.Helper()
            if got != want {
                t.Errorf("status = %d, want %d", got, want)
            }
        }

        func TestResend(t *testing.T) {
            rec := doResend(t, "challenge-1")
            assertStatus(t, rec.Code, http.StatusTooManyRequests)
        }`,
        notes: {
          2: '`t.Helper()` marks this function as a helper. Failures are reported at the line that **called** it.',
          4: 'Without `t.Helper()`, every failure would say "line 4": useless when twenty tests share this helper.',
          10: 'With it, the failure points here, at the test that actually broke.'
        } } },

    { kind: 'compare', title: 'Running exactly what you want',
      body: 'The `go test` flags you will use daily.',
      cols: ['Command', 'What it does'],
      rows: [
        ['Everything', '`go test ./...`', 'every package under this folder'],
        ['Verbose', '`go test -v ./validate`', 'prints each test and subtest as it runs'],
        ['One test', '`go test -run TestValidateEmail ./validate`', '`-run` takes a regular expression'],
        ['One subtest', '`go test -run "TestValidateEmail/two_at" ./validate`', 'slash separates test and subtest patterns'],
        ['No cache', '`go test -count=1 ./...`', 'Go caches passing results; this forces a real run'],
        ['Races', '`go test -race ./...`', 'turns on the race detector'],
        ['Coverage', '`go test -cover ./...`', 'prints “coverage: 87.5% of statements”'],
        ['Coverage map', '`go test -coverprofile=c.out` then `go tool cover -html=c.out`', 'opens a page with untested lines in red']
      ] },

    { kind: 'pitfall', title: 'Coverage tells you what ran, not what was checked',
      body: `[[Code coverage]] is the percentage of statements your tests **executed**. It is useful for finding code no test touches at all: the red lines in \`go tool cover -html\` are often the error paths nobody tried.

        But a test can run every line and check nothing:

        \`\`\`go
        func TestValidateEmail(t *testing.T) {
            ValidateEmail("ana@example.com") // no check at all
        }
        \`\`\`

        Coverage: high. Value: zero. So treat coverage as a **flashlight for gaps**, not a score. Teams that set a hard target (say, “85% or the build fails”) often get tests written to hit the number. Experienced developers disagree about whether a target helps; almost all agree that reading the red lines does.` },

    { kind: 'tip', title: 'What to search for',
      body: `Searches that help when writing Go tests:

        - \`go table driven tests t.Run subtests\`
        - \`go test -run subtest regex\`
        - \`go test -count=1 disable test cache\`
        - \`go t.Helper example\`
        - \`go test coverprofile go tool cover html\`

        Read the \`testing\` package docs on pkg.go.dev and the \`go test\` section of the **go command documentation** (\`go help test\` and \`go help testflag\` in your terminal). The Practice page has an email-validation exercise (03) built exactly like JH-2214.` }
  ],

  activities: [
    { type: 'tf', after: 2, statement: '`t.Errorf` marks the test as failed but lets the rest of the test keep running.', answer: true,
      explain: '`Errorf` records a failure and continues, so you can see several problems in one run. `Fatalf` records the failure and stops the current test immediately.' },

    { type: 'cloze', after: 3, code: true, text: 'for _, tt := range {{tests}} {\n    t.{{Run}}(tt.name, func(t *testing.T) {\n        got := Normalise(tt.in)\n        if got != tt.want {\n            t.{{Errorf}}("Normalise(%q) = %q, want %q", tt.in, got, tt.want)\n        }\n    })\n}',
      distractors: ['Test', 'Logf', 'Fail', 'cases()'],
      explain: 'Loop over the table, run each row as a subtest with `t.Run`, and report mismatches with `t.Errorf` so the other rows still run. `Logf` only prints; it never fails the test.' },

    { type: 'short', after: 7, q: 'Which `go test` flag runs only the tests whose names match a pattern?', accept: ['-run', 'run', '--run'], hint: 'Three letters after the dash.',
      explain: '`-run` takes a regular expression, and a slash matches subtests: `-run "TestValidateEmail/empty"`.' },

    { type: 'bucket', prompt: 'You are turning ticket JH-2301 (“Postcode lookup input”) into a table-driven test. Which lines become test rows?', buckets: ['A test case row', 'Not a test case'],
      items: [['"SW1A 1AA" → accepted', 0], ['"sw1a1aa" → normalised to "SW1A 1AA"', 0], ['Empty input → 400 with code POSTCODE_REQUIRED', 0], ['"12345" → 400 with code POSTCODE_FORMAT', 0], ['Context: support keeps getting address complaints', 1], ['Tech note: reuse the existing normaliser package', 1], ['Open question: do we accept Crown Dependency postcodes?', 1]],
      explain: 'Rows with a concrete input and expected output become cases. Context and tech notes guide the work but are not checkable. An open question must be answered first; then it becomes a row too.' },

    { type: 'ab', q: 'A test fails. Which message helps you more?',
      a: { lang: 'go', label: 'Vague', src: `
        if got != tt.want {
            t.Error("wrong result")
        }` },
      b: { lang: 'go', label: 'Explains', src: `
        if got != tt.want {
            t.Errorf("Normalise(%q) = %q, want %q",
                tt.in, got, tt.want)
        }` },
      answer: 'b',
      explain: 'The explaining message names the function, the input, what came back and what was expected. `%q` makes stray spaces and empty strings visible. "wrong result" forces you to rerun with print statements.' },

    { type: 'spot', prompt: 'Every failure from this suite is reported at the same unhelpful line. Tap the line that is missing.',
      code: { lang: 'go', src: `
        func checkErr(t *testing.T, got, want error) {
            if !errors.Is(got, want) {
                t.Errorf("err = %v, want %v", got, want)
            }
        }` },
      lines: [1],
      explain: 'The helper should call `t.Helper()` as its first statement (right after line 1). Without it, Go reports every failure at line 3 inside the helper rather than at the test that called it.' },

    { type: 'mcq', q: 'You fixed a bug, but `go test ./...` prints `ok ... (cached)` and you want to be sure the tests truly ran. What do you add?',
      options: ['`-count=1`', '`-v`', '`-cover`', '`-short`'],
      answer: 0,
      why: [null, 'Verbose output can still come from a cached result.', 'Coverage is about which lines ran, not about the cache.', '`-short` skips slow tests; it does not bypass the cache.'],
      explain: 'Go caches successful test results when nothing relevant has changed. `-count=1` is the idiomatic way to force a fresh run (useful when tests depend on things Go cannot see, like a local database).' },

    { type: 'scenario', title: 'The coverage gate', intro: 'Your PR adds `ValidateEmail`. CI fails: *"coverage 71% < required 80%"*. The red lines are the `ErrTooLong` branch and an error path when the domain list cannot load.',
      meters: { 'test quality': 50, 'reviewer trust': 60 },
      steps: [
        { text: 'How do you get over the line?',
          choices: [
            { label: 'Add table rows for a too-long address and for the domain-list error', score: 2, effects: { 'test quality': 30, 'reviewer trust': 15 }, feedback: 'The coverage report did its job: it showed two real behaviours nobody had checked. Each new row asserts the right error.' },
            { label: 'Add a test that calls the function with odd inputs but checks nothing', score: 0, effects: { 'test quality': -20, 'reviewer trust': -20 }, feedback: 'The number goes green and the reviewer spots it in seconds. Coverage without assertions is theatre.' },
            { label: 'Ask the team to lower the threshold for this package', score: 1, effects: { 'reviewer trust': -5 }, feedback: 'Sometimes a threshold is wrong, but here the red lines are genuine untested behaviour.' }
          ] },
        { text: 'The reviewer asks: *"How do I know every acceptance criterion in JH-2214 is covered?"*',
          choices: [
            { label: 'Point out the table: one named row per criterion, in the ticket’s order', score: 2, effects: { 'reviewer trust': 20 }, feedback: 'Table-driven tests make this review trivial. Many teams paste the ticket ID in a comment above the table, too.' },
            { label: 'Say coverage is now above 80%', score: 0, effects: { 'reviewer trust': -10 }, feedback: 'Coverage says lines ran, not that each criterion was asserted.' }
          ] }
      ],
      outro: 'Acceptance criteria → table rows → subtests. Coverage then shows you what you **forgot**.' }
  ],

  flashcards: [
    { q: 'What makes a function a Go test?', a: 'It lives in a `_test.go` file, is named `TestXxx`, and takes `t *testing.T`.' },
    { q: 'What is a table-driven test?', a: 'A slice of cases (name, input, expected output) and one loop that runs each case, usually as a subtest with `t.Run`.' },
    { q: 'Errorf vs Fatalf?', a: 'Errorf records a failure and continues; Fatalf records it and stops the current test.' },
    { q: 'What does `t.Helper()` do?', a: 'Marks a function as a test helper, so failures are reported at the caller’s line instead of inside the helper.' },
    { q: 'How do you run one subtest, uncached?', a: '`go test -count=1 -run "TestName/subtest_name" ./pkg`.' },
    { q: 'What does coverage measure?', a: 'Which statements ran during tests. It shows gaps, not whether anything was checked.' }
  ],

  glossary: [
    { term: 'testing package', def: 'Go’s standard library package for tests, benchmarks and fuzz tests, run by the `go test` command.', aka: ['testing.T', '*testing.T'], like: 'The exam hall and invigilator, provided by the school.' },
    { term: 'Subtest', def: 'A named test inside another test, started with `t.Run`. Each one passes or fails on its own and can be run alone with `-run`.', aka: ['t.Run'], like: 'Each question on an exam paper, marked separately.' },
    { term: 't.Helper', def: 'A call that marks a function as a test helper, so failures inside it are reported at the line that called it.', like: 'Forwarding a complaint to whoever actually made the mistake.' },
    { term: 'Test cache (go test)', def: 'Go remembers passing test results and skips rerunning them when nothing relevant has changed. `-count=1` bypasses it.', aka: ['(cached)', '-count=1'], like: 'A teacher not re-marking a paper that has not changed.' },
    { term: 'Coverage profile', def: 'A file written by `go test -coverprofile` recording which statements ran, viewable as a colour-coded page with `go tool cover -html`.', aka: ['-coverprofile', 'cover.out'], like: 'A floor plan with every room the inspector walked through shaded in.' },
    { term: 'got/want message', def: 'The Go convention for test failures: name the call and input, then what it returned (got) and what was expected (want).', like: 'A receipt query that says “charged £12, expected £10”.' },
    { term: 'Test case row', def: 'One entry in a test table: a name, the inputs and the expected result, often copied straight from an acceptance-criteria table.', aka: ['test case'], like: 'One line of the answer key.' }
  ],

  takeaways: [
    'Each acceptance-criteria row becomes one named row in a test table.',
    'Loop with `t.Run` so each row is a subtest you can run alone with `-run`.',
    'Messages: `Func(input) = got, want want`. Helpers call `t.Helper()`.',
    'Coverage finds untested code; it does not prove anything was checked.'
  ],

  links: [
    { label: 'testing package docs', url: 'https://pkg.go.dev/testing' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.lesson('go-test-doubles', {
  eli5: 'To test code that sends texts, calls APIs or checks the time, you hide each of those behind a small interface and, in tests, plug in a pretend version you control completely.',

  cards: [
    { kind: 'concept', title: '“Resend allowed after 30 seconds”',
      body: `Ticket JH-2240 for \`accounts-auth\`:

        \`\`\`text
        Resend OTP
        AC1  Resend within 30s of the last send → 429, code RESEND_TOO_SOON
        AC2  Resend at or after 30s → new code sent by SMS, 202 Accepted
        AC3  SMS provider error → 502, code SMS_UNAVAILABLE
        \`\`\`

        (OTP is a one-time password: the six-digit code texted to you.)

        Try testing that against the real code. AC1 is easy. AC2 means the test **sleeps 30 seconds**. Every run texts a real phone and costs money. AC3 needs the SMS provider to fail on demand, which you cannot arrange.

        The fix is not cleverer tests. It is code with **seams**: places where the test can swap the clock, the SMS sender and the random code generator for versions it controls.` },

    { kind: 'metaphor', title: 'The flight simulator',
      body: `Pilots do not practise engine failures in a real plane over the Atlantic. They use a **simulator**: same cockpit, same controls, but an instructor can make it night, add a storm or fail an engine **on cue**.

        A test double is your simulator. The code under test sees an \`SMSSender\` and calls \`Send\`, exactly as in production. Behind it, your test is the instructor: "this time, fail with a timeout", "this time, record the message so I can check it".

        The clock works the same way. In a simulator it can be 03:00 or 15:29:59 whenever the instructor says. In your test, \`now()\` returns whatever time the test needs, instantly.` },

    { kind: 'code', title: 'Interfaces as seams',
      body: 'The service depends on small interfaces, not on concrete AWS or HTTP clients. Tap the lines.',
      code: { lang: 'go', src: `
        type SMSSender interface {
            Send(ctx context.Context, to, msg string) error
        }

        type ChallengeStore interface {
            Get(ctx context.Context, id string) (Challenge, error)
            Save(ctx context.Context, c Challenge) error
        }

        type OTPService struct {
            store   ChallengeStore
            sms     SMSSender
            now     func() time.Time
            newCode func() string
        }`,
        notes: {
          1: 'Defined **where it is used** (in the OTP package), with only the method this code needs. In production it is satisfied by a real SMS client; in tests, by a fake.',
          5: 'The DynamoDB-backed store satisfies this in production. Tests use an in-memory map.',
          13: 'The clock is a seam too. Production passes `time.Now`; tests pass a function returning a fixed time.',
          14: 'Randomness is a seam. Production generates a random six digits; tests return `"123456"` so they can check the SMS text.'
        } },
      note: 'Go interfaces are satisfied implicitly: the real client does not need to mention `SMSSender` at all. That is what makes small, consumer-defined interfaces so cheap.' },

    { kind: 'code', title: 'Controlling time: the 30-second rule',
      body: 'The rule uses `s.now()`, never `time.Now()` directly. Now the test can be anywhere in time. Tap the lines.',
      code: { lang: 'go', src: `
        func (s *OTPService) Resend(ctx context.Context, id string) error {
            c, err := s.store.Get(ctx, id)
            if err != nil {
                return err
            }
            if s.now().Sub(c.SentAt) < 30*time.Second {
                return ErrResendTooSoon
            }
            code := s.newCode()
            if err := s.sms.Send(ctx, c.Phone, "Your code: "+code); err != nil {
                return fmt.Errorf("send sms: %w", err)
            }
            c.Code, c.SentAt = code, s.now()
            return s.store.Save(ctx, c)
        }`,
        notes: {
          6: 'The whole rule. `s.now()` is `time.Now` in production and a fixed time in tests.',
          9: 'Injected generator: tests know exactly which code was sent.',
          11: 'Wrapping with `%w` lets the handler use `errors.Is` to map this to a 502.'
        } },
      note: 'Boundary cases from the ticket become rows: sent 29 s ago → `ErrResendTooSoon`; exactly 30 s → allowed; 31 s → allowed. No sleeping, and the suite runs in milliseconds.' },

    { kind: 'code', title: 'A hand-written fake',
      body: 'Twelve lines, no library. It records what was sent and fails when told to.',
      code: { lang: 'go', src: `
        type fakeSMS struct {
            sent []string // messages, in order
            err  error    // if set, Send returns it
        }

        func (f *fakeSMS) Send(_ context.Context, to, msg string) error {
            if f.err != nil {
                return f.err
            }
            f.sent = append(f.sent, to+": "+msg)
            return nil
        }

        func TestResend_AllowedAfter30s(t *testing.T) {
            t0 := time.Date(2026, 1, 5, 9, 0, 0, 0, time.UTC)
            sms := &fakeSMS{}
            svc := newTestService(sms, sentAt(t0))
            svc.now = func() time.Time { return t0.Add(30 * time.Second) }
            svc.newCode = func() string { return "123456" }

            if err := svc.Resend(context.Background(), "c1"); err != nil {
                t.Fatalf("Resend() error = %v, want nil", err)
            }
            if len(sms.sent) != 1 {
                t.Fatalf("sent %d messages, want 1", len(sms.sent))
            }
        }`,
        notes: {
          2: 'A **spy** part: it remembers calls so the test can inspect them.',
          3: 'A **stub** part: canned behaviour. Set `err` to test AC3, the provider failing.',
          15: 'A fixed, readable time. No `time.Now()` anywhere in the test.',
          18: 'Exactly 30 seconds later: the boundary from AC2.'
        } } },

    { kind: 'compare', title: 'Hand-written fakes vs mocking libraries',
      body: 'Both are widely used in Go. Teams genuinely disagree; know both.',
      cols: ['Hand-written fake', 'Generated mock'],
      rows: [
        ['What it is', 'a small struct you write, often with in-memory state', 'code generated from the interface by a tool'],
        ['Test reads like', '“after the call, these messages were sent”', '“expect Send called once with these args”'],
        ['Good at', 'behaviour and state; reusable across many tests', 'checking exact calls on big interfaces'],
        ['Risk', 'drifts from real behaviour if nobody updates it', 'tests break on harmless refactors (they test *how*, not *what*)'],
        ['Typical Go advice', 'preferred for small interfaces', 'fine when an existing codebase already uses one']
      ] },

    { kind: 'code', title: 'httptest.NewRecorder: test a handler without a server',
      body: 'Handlers are just functions taking a writer and a request. A recorder is a writer that remembers everything. Tap the lines.',
      code: { lang: 'go', src: `
        func TestResendHandler_TooSoon(t *testing.T) {
            h := &Handler{otp: &fakeOTP{err: ErrResendTooSoon}}
            mux := http.NewServeMux()
            mux.HandleFunc("POST /v1/otp/{id}/resend", h.Resend)

            req := httptest.NewRequest(http.MethodPost, "/v1/otp/c1/resend", nil)
            rec := httptest.NewRecorder()
            mux.ServeHTTP(rec, req)

            if rec.Code != http.StatusTooManyRequests {
                t.Errorf("status = %d, want 429", rec.Code)
            }
            if !strings.Contains(rec.Body.String(), "RESEND_TOO_SOON") {
                t.Errorf("body = %s, want RESEND_TOO_SOON", rec.Body)
            }
        }`,
        notes: {
          2: 'The handler depends on an interface too, so a fake OTP service drives the error case.',
          4: 'Routing through a real mux (Go 1.22 method-and-path pattern) so `{id}` is filled in, just like production.',
          6: '`httptest.NewRequest` builds an incoming request in one line. No network involved.',
          7: '`NewRecorder` captures status, headers and body in memory.',
          10: '429 Too Many Requests: AC1 from the ticket, checked in microseconds.'
        } } },

    { kind: 'code', title: 'httptest.NewServer: test a client against a fake API',
      body: 'For code that *calls* HTTP, start a real local server that behaves however you like. Tap the lines.',
      code: { lang: 'go', src: `
        func TestSMSClient_RateLimited(t *testing.T) {
            srv := httptest.NewServer(http.HandlerFunc(
                func(w http.ResponseWriter, r *http.Request) {
                    if r.Header.Get("Authorization") == "" {
                        t.Error("missing Authorization header")
                    }
                    w.WriteHeader(http.StatusTooManyRequests)
                }))
            defer srv.Close()

            c := NewSMSClient(srv.URL, "test-key", srv.Client())
            err := c.Send(context.Background(), "+447700900123", "hi")
            if !errors.Is(err, ErrRateLimited) {
                t.Errorf("Send() error = %v, want ErrRateLimited", err)
            }
        }`,
        notes: {
          2: 'A real HTTP server on a random local port, running your handler function.',
          4: 'The fake can also **check the request**: headers, path, body.',
          7: 'Simulate the provider’s 429 on demand. Try that with the real provider!',
          11: 'The client takes its base URL as a parameter. If it hard-codes the provider’s URL, there is no seam and this test is impossible.'
        } } },

    { kind: 'pitfall', title: 'Fakes that lie, and tests that mirror the code',
      body: `Two ways test doubles go wrong:

        - **The fake drifts from reality.** Your in-memory store happily saves two challenges with the same ID; the real DynamoDB table uses a condition that rejects the second. Unit tests pass, production fails. Fakes need occasional checking against the real thing: that is what integration tests (next lesson) are for.
        - **Over-mocking.** A test that expects \`Get\` then \`Send\` then \`Save\`, in that order, with exact arguments, breaks whenever you tidy the code, even when behaviour is unchanged. Prefer checking **outcomes**: the status code, the message sent, the stored state.

        Rule of thumb: double the things that are **slow, costly, random or outside your control** (network, clock, randomness, third parties). Use real code for the rest.` },

    { kind: 'tip', title: 'What to search for',
      body: `Searches that help:

        - \`go httptest NewRecorder handler test\`
        - \`go httptest NewServer test http client\`
        - \`go fake vs mock interface testing\`
        - \`go inject clock time.Now testing\`
        - \`go accept interfaces return structs\`

        Read the \`net/http/httptest\` package docs on pkg.go.dev, and the "Interfaces" section of Effective Go. The Practice page’s rate-limiter exercise (07) uses an injected clock.` }
  ],

  activities: [
    { type: 'tf', after: 1, statement: 'A good unit test for “resend allowed after 30 seconds” sleeps for 30 seconds to be realistic.', answer: false,
      explain: 'Sleeping makes the suite slow and still timing-sensitive. Inject the clock (`now func() time.Time`) and set it to exactly 29, 30 and 31 seconds later. The test runs instantly and checks the boundaries precisely.' },

    { type: 'cloze', after: 3, code: true, text: 'type OTPService struct {\n    sms SMSSender\n    {{now}} func() time.Time\n}\n\n// production\nsvc := &OTPService{sms: realSMS, now: {{time.Now}}}\n\n// test\nsvc.now = func() time.Time { return {{t0}}.Add(29 * time.Second) }',
      distractors: ['time.Now()', 'clock.Sleep', 'time.Since'],
      explain: 'Production passes the function `time.Now` itself (no brackets: we pass the function, not its result). The test replaces it with a function returning a fixed base time plus 29 seconds, the "too soon" case.' },

    { type: 'match', after: 5, prompt: 'Match the double to what it does.',
      pairs: [['Stub', 'Returns canned answers, such as always failing'], ['Spy', 'Records the calls it received for later checks'], ['Fake', 'A simpler working version, such as an in-memory store'], ['Mock', 'Pre-programmed to expect certain calls, fails if they differ'], ['`httptest.NewServer`', 'A real local HTTP server standing in for an API']] },

    { type: 'bucket', prompt: 'In a unit test of `OTPService`, double it or use the real thing?', buckets: ['Replace with a double', 'Use the real code'],
      items: [['The SMS provider’s HTTP API', 0], ['`time.Now()`', 0], ['The random six-digit generator', 0], ['The DynamoDB table', 0], ['The function that formats the SMS text', 1], ['The 30-second comparison', 1], ['`errors.Is` and error wrapping', 1]],
      explain: 'Double what is slow, costly, random or outside your control. Pure logic in your own package (formatting, comparisons, error handling) is fast and deterministic, so test it for real.' },

    { type: 'spot', prompt: 'This code is impossible to test without waiting. Tap the line that needs a seam.',
      code: { lang: 'go', src: `
        func (s *OTPService) CanResend(c Challenge) bool {
            elapsed := time.Since(c.SentAt)
            return elapsed >= 30*time.Second
        }` },
      lines: [2],
      explain: '`time.Since` reads the real clock. Replace it with `s.now().Sub(c.SentAt)` so tests can pick the time. The comparison on line 3 is fine as it is.' },

    { type: 'ab', q: 'Which test is less likely to break when someone tidies `Resend` without changing behaviour?',
      a: { lang: 'go', label: 'Checks calls', src: `
        mockStore.EXPECT().Get(ctx, "c1").Return(c, nil)
        mockSMS.EXPECT().Send(ctx, phone, "Your code: 123456")
        mockStore.EXPECT().Save(ctx, anyChallenge).Return(nil)
        svc.Resend(ctx, "c1")` },
      b: { lang: 'go', label: 'Checks outcome', src: `
        err := svc.Resend(ctx, "c1")
        if err != nil {
            t.Fatalf("Resend() = %v", err)
        }
        if got := sms.sent; len(got) != 1 {
            t.Fatalf("sent %v, want 1 message", got)
        }
        if store.items["c1"].Code != "123456" {
            t.Errorf("stored code not updated")
        }` },
      answer: 'b',
      explain: 'Checking outcomes (one SMS sent, new code stored) survives refactoring. Scripting the exact calls ties the test to the current implementation: merge two store calls or reorder them and it fails although users see no difference.' },

    { type: 'mcq', q: 'You want to test how your `address-lookup` client handles the provider returning malformed JSON. What is the most direct tool?',
      options: ['`httptest.NewServer` with a handler that writes broken JSON', '`httptest.NewRecorder` passed to the client', 'Call the real provider until it fails', 'A mock of `encoding/json`'],
      answer: 0,
      why: [null, 'A recorder stands in for a *response writer* when testing handlers; clients need a server to call.', 'You cannot make a real provider misbehave on demand, and it is slow and costly.', 'You would be testing the mock, not how your client handles a real bad response.'],
      explain: 'A local test server lets you serve exactly the bad response you need, while your client does real HTTP and real JSON decoding.' },

    { type: 'scenario', title: 'The untestable handler', intro: 'You inherit `notifications`’ `SendReminder` handler. Inside it: `sns.NewFromConfig(cfg)` built on the spot, `time.Now()` in three places and `rand.Intn` for a message ID. There are no tests. A ticket asks you to change the quiet-hours rule (“no texts between 21:00 and 08:00”).',
      meters: { 'confidence': 30, 'delivery speed': 70 },
      steps: [
        { text: 'Where do you start?',
          choices: [
            { label: 'Introduce seams first: an `SMSSender` interface, a `now` func, an ID generator, passed in', score: 2, effects: { confidence: 25, 'delivery speed': -10 }, feedback: 'A small refactor with no behaviour change. Now the quiet-hours rule can be tested at 20:59, 21:00, 07:59 and 08:00 without waiting for night.' },
            { label: 'Change the rule and test it by hand at 9pm tonight', score: 0, effects: { confidence: -15, 'delivery speed': 5 }, feedback: 'One manual check of one boundary, and nothing to stop the next change breaking it.' },
            { label: 'Mock the AWS SDK’s internals so the handler can run in a test', score: 1, effects: { confidence: 5, 'delivery speed': -20 }, feedback: 'Possible, but painful and brittle. A small interface of your own is far easier to fake than the SDK.' }
          ] },
        { text: 'For the quiet-hours rule, which test cases do you write?',
          choices: [
            { label: 'A table: 20:59 sends, 21:00 waits, 07:59 waits, 08:00 sends, plus one midday case', score: 2, effects: { confidence: 25 }, feedback: 'Boundaries on both sides of both edges. Ticket edges are where bugs live.' },
            { label: 'One case at midday, one at midnight', score: 1, effects: { confidence: 5 }, feedback: 'Better than nothing, but off-by-one bugs (`>` vs `>=`) live exactly at 21:00 and 08:00.' }
          ] },
        { text: 'A reviewer asks for a test that the SMS failure path returns 502.',
          choices: [
            { label: 'Set the fake sender’s `err` and check the recorder’s status and body', score: 2, effects: { confidence: 15, 'delivery speed': 5 }, feedback: 'The fake makes the provider fail on demand; `httptest.NewRecorder` shows what the user would receive.' },
            { label: 'Turn off Wi-Fi and run the handler', score: 0, effects: { confidence: -10 }, feedback: 'Not repeatable in CI, and it tests a network error, not the provider’s error response.' }
          ] }
      ],
      outro: 'Testable Go code takes its dependencies **in**: interfaces for services, functions for time and randomness.' }
  ],

  flashcards: [
    { q: 'What is a seam in Go code?', a: 'A place where a dependency can be swapped, usually a small interface or a function field passed in, so tests can supply a double.' },
    { q: 'How do you make time-based rules testable?', a: 'Inject the clock (for example `now func() time.Time`) and set it to fixed times in tests instead of sleeping.' },
    { q: 'httptest.NewRecorder vs httptest.NewServer?', a: 'NewRecorder tests a handler by capturing its response in memory. NewServer starts a local HTTP server to test code that makes HTTP calls.' },
    { q: 'Fake vs mock?', a: 'A fake is a simpler working implementation (checks outcomes); a mock expects specific calls (checks interactions).' },
    { q: 'What should you replace with doubles?', a: 'Things that are slow, costly, random or outside your control: networks, third parties, clocks, randomness.' }
  ],

  glossary: [
    { term: 'httptest.NewRecorder', def: 'A Go test helper that acts as an `http.ResponseWriter` and records the status, headers and body a handler writes.', aka: ['ResponseRecorder'], like: 'A tape recorder left on the counter while the shop assistant talks.' },
    { term: 'httptest.NewServer', def: 'A Go test helper that starts a real HTTP server on a local port with a handler you supply, for testing HTTP clients.', aka: ['test server'], like: 'A stage set of the shop, built for rehearsals.' },
    { term: 'Injected clock', def: 'Passing the source of the current time into code (as a function or interface) so tests can fix or move time.', aka: ['fake clock', 'now func'], like: 'A film set’s painted sky: always the hour the director wants.' },
    { term: 'Consumer-defined interface', def: 'A small Go interface declared in the package that uses it, listing only the methods it needs.', like: 'A job advert describing the skills you need, not a particular person.' },
    { term: 'Hand-written fake', def: 'A small struct written by hand that implements an interface for tests, often recording calls and returning configured errors.', like: 'A cardboard cut-out made for this one rehearsal.' },
    { term: 'Generated mock', def: 'A test double produced by a code-generation tool from an interface, used to set expectations about calls.', aka: ['mocking library'], like: 'A robot actor programmed with exact lines.' },
    { term: 'Over-mocking', def: 'Tests that script every internal call, so they fail when the code is tidied even though behaviour is unchanged.', like: 'A driving test that fails you for using a different but legal route.' }
  ],

  takeaways: [
    'Seams: small interfaces for services, functions for time and randomness, passed **in**.',
    'Fake the clock; never sleep in a unit test.',
    '`NewRecorder` tests handlers; `NewServer` tests clients.',
    'Prefer hand-written fakes and outcome checks; double only what is slow, costly, random or external.'
  ],

  links: [
    { label: 'net/http/httptest docs', url: 'https://pkg.go.dev/net/http/httptest' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.lesson('go-test-integration', {
  eli5: 'Integration tests run your code against a real database or service (usually a copy running on your laptop) to catch the mistakes a pretend version would never notice.',

  cards: [
    { kind: 'concept', title: 'Green tests, broken production',
      body: `JH-2251 shipped on Tuesday: *"Creating a challenge must fail if one already exists for that ID (DynamoDB conditional write)."* The unit tests, using an in-memory fake store, were all green.

        On Wednesday, duplicate challenges appeared in production. The condition expression had a typo in the attribute name. DynamoDB treated it as "this attribute does not exist", so **every** write succeeded.

        The fake never parsed the expression at all; it just checked a Go map. Nothing in the unit tests could have caught it.

        That is the job of an **[[integration test]]**: run your real code against the real thing (or a faithful local copy) and check they actually agree.` },

    { kind: 'metaphor', title: 'Rehearsal vs dress rehearsal',
      body: `A theatre company rehearses scenes in a bare room with tape on the floor for doors. Fast, cheap, and great for learning lines. Those are your **unit tests** with fakes.

        But before opening night there is a **dress rehearsal**: real set, real costumes, real lighting. It is slow and expensive, so they do not do it every hour. And it is where they discover the door sticks and the cape catches on the stairs.

        Integration tests are the dress rehearsal. Fewer of them, slower, but they test the joins between your code and the database, queue or API, which the bare-room rehearsal cannot.` },

    { kind: 'compare', title: 'Unit vs integration tests in Go',
      body: 'Same `go test` tool, same `testing` package. What differs is what they touch.',
      cols: ['Unit test', 'Integration test'],
      rows: [
        ['Touches', 'your code plus fakes', 'your code plus a real DB, queue or emulator'],
        ['Speed', 'microseconds to milliseconds', 'milliseconds to seconds'],
        ['Needs', 'nothing but Go', 'Docker or an emulator running'],
        ['Catches', 'logic and edge cases', 'wrong queries, expressions, schemas, config, serialisation'],
        ['Runs', 'on every save and every CI build', 'in CI and before merging; locally on demand'],
        ['How many', 'lots', 'fewer: one or two per real interaction']
      ] },

    { kind: 'code', title: 'Keeping slow tests out of the quick loop',
      body: 'Two standard ways to separate them. Tap the lines.',
      code: { lang: 'go', src: `
        //go:build integration

        package store

        func TestChallengeStore_RejectsDuplicate(t *testing.T) {
            // only compiled with: go test -tags=integration ./...
        }

        // --- in another file, no build tag ---

        func TestExport_LargeFile(t *testing.T) {
            if testing.Short() {
                t.Skip("slow: skipped with -short")
            }
            // ...
        }`,
        notes: {
          1: 'A **build constraint** (build tag). This file only compiles when you pass `-tags=integration`. It must come before `package`, followed by a blank line.',
          6: 'So `go test ./...` stays fast and needs no Docker. CI runs a separate step with the tag.',
          12: '`testing.Short()` is true when you run `go test -short`. The test then skips itself.',
          13: '`t.Skip` marks the test as skipped, not passed or failed. `-v` shows it as `SKIP`.'
        } },
      note: 'Teams pick one convention. Build tags keep integration files out of normal builds entirely; `-short` keeps everything in one place. Check the repo’s README or Makefile before inventing a third.' },

    { kind: 'concept', title: 'Local emulators and test containers',
      body: `You do not want tests hitting the shared dev AWS account: slow, costly, and other people’s data. Instead, run a copy **on your machine**:

        - **DynamoDB Local**: an official downloadable version of DynamoDB, often run as a Docker container on port 8000.
        - **LocalStack**: an emulator for many AWS services (S3, SQS, SNS and more), usually on port 4566.
        - **PostgreSQL in Docker**: the real database, just local.

        Point the SDK at it by overriding the endpoint. Start it with \`docker compose up\`, or let the test start it with **[[Testcontainers]] for Go**, which launches a throwaway container from inside the test and removes it afterwards.

        Emulators are close, not identical: limits, IAM permissions and some newer features may differ. Check the emulator’s docs for gaps.` },

    { kind: 'code', title: 'Setup and teardown with t.Cleanup',
      body: 'Each test gets its own fresh table, and it is deleted afterwards, even if the test fails. Tap the lines.',
      code: { lang: 'go', src: `
        func newTestStore(t *testing.T) *ChallengeStore {
            t.Helper()
            cfg, err := config.LoadDefaultConfig(context.Background())
            if err != nil {
                t.Fatalf("load aws config: %v", err)
            }
            db := dynamodb.NewFromConfig(cfg, func(o *dynamodb.Options) {
                o.BaseEndpoint = aws.String("http://localhost:8000")
            })
            table := fmt.Sprintf("challenges-test-%d", time.Now().UnixNano())
            createChallengeTable(t, db, table)
            t.Cleanup(func() {
                deleteTable(db, table)
            })
            return &ChallengeStore{db: db, table: table}
        }`,
        notes: {
          3: 'DynamoDB Local accepts any credentials, but the SDK still wants some configured. CI usually sets dummy environment variables.',
          8: 'Point the client at the local emulator instead of AWS.',
          10: 'A **unique table name** per test, so tests never see each other’s data, even in parallel.',
          12: '`t.Cleanup` registers a function that runs when the test (and its subtests) finish, pass or fail. Cleanups run last-registered first.',
          15: 'Because setup and cleanup live in the helper, each test needs just one line: `store := newTestStore(t)`.'
        } } },

    { kind: 'code', title: 'The test that would have caught JH-2251',
      body: 'Real code, real condition expression, real (local) DynamoDB.',
      code: { lang: 'go', src: `
        //go:build integration

        func TestChallengeStore_CreateRejectsDuplicate(t *testing.T) {
            t.Parallel()
            store := newTestStore(t)
            ctx := context.Background()
            c := Challenge{ID: "c1", Phone: "+447700900123"}

            if err := store.Create(ctx, c); err != nil {
                t.Fatalf("first Create() = %v, want nil", err)
            }
            err := store.Create(ctx, c)
            if !errors.Is(err, ErrChallengeExists) {
                t.Fatalf("second Create() = %v, want ErrChallengeExists", err)
            }
        }`,
        notes: {
          4: '`t.Parallel()` lets this test run at the same time as other parallel tests. Safe here because each has its own table.',
          12: 'The second write must hit the condition. With the typo, DynamoDB accepts it, and this line fails the test.',
          13: 'Inside `Create`, the store turns the SDK’s `ConditionalCheckFailedException` (found with `errors.As`) into your own error.'
        } },
      note: 'The Practice page has a conditional-store exercise (13) built around exactly this behaviour.' },

    { kind: 'sequence', title: 'One integration test run',
      body: 'What happens when CI runs `go test -tags=integration ./store`.',
      actors: [{ name: 'CI job', icon: '🤖' }, { name: 'test', icon: '🧪' }, { name: 'DynamoDB Local', icon: '🗄️' }],
      steps: [
        { from: 0, to: 2, label: 'start container (port 8000)', note: 'A compose file or Testcontainers starts the emulator before the tests need it.' },
        { from: 0, to: 1, label: 'go test -tags=integration', note: 'The build tag includes the integration files.' },
        { from: 1, to: 2, label: 'CreateTable challenges-test-…', note: 'Setup: a fresh, uniquely named table for this test.' },
        { from: 1, to: 2, label: 'PutItem (condition)', note: 'The real code runs its real condition expression.' },
        { from: 2, to: 1, label: 'ConditionalCheckFailed', dashed: true, note: 'The emulator evaluates the expression, just as DynamoDB would.' },
        { at: 1, label: 'assert ErrChallengeExists', note: 'The test checks your code translated the SDK error correctly.' },
        { from: 1, to: 2, label: 'DeleteTable (t.Cleanup)', note: 'Teardown runs whether the test passed or failed.' }
      ] },

    { kind: 'steps', title: 'Fixing a flaky test',
      body: 'A [[flaky test]] passes and fails on the same code. Integration tests are especially prone. A routine that works:',
      steps: [
        { title: 'Reproduce it', body: '`go test -tags=integration -count=50 -run TestX ./store` (add `-race` too). If it never fails locally, compare CI: slower machines, parallel packages, a shared database.' },
        { title: 'Find the shared thing', body: 'Usual suspects: tests sharing a table or row, relying on test order, the real clock, `time.Sleep`, random ports, or an external service.' },
        { title: 'Isolate the data', body: 'Unique table names, unique IDs per test, `t.Cleanup` to tidy up. No test should depend on another having run.' },
        { title: 'Wait for conditions, not durations', body: 'Instead of sleeping 2 s for a queue message, poll until it arrives or a deadline passes.' },
        { title: 'Fix it or quarantine it, visibly', body: 'If you cannot fix it today, skip it with a ticket number in the skip message. A test everyone ignores is worse than none.' }
      ] },

    { kind: 'tip', title: 'What to search for',
      body: `Searches for integration testing in Go:

        - \`go build tags integration tests\`
        - \`go testing.Short skip\`
        - \`dynamodb local docker go sdk v2 endpoint\`
        - \`testcontainers go postgres example\`
        - \`go t.Cleanup t.Parallel\`

        Read the \`testing\` package docs on pkg.go.dev (\`Cleanup\`, \`Parallel\`, \`Short\`, \`Skip\`), the "Build constraints" section of the \`go/build\` docs, and the DynamoDB Local pages in the **DynamoDB Developer Guide**.` }
  ],

  activities: [
    { type: 'bucket', after: 2, prompt: 'Which kind of test should catch each bug?', buckets: ['Unit test', 'Integration test'],
      items: [['Resend allowed at 29 seconds instead of 30', 0], ['Email validator accepts two @ signs', 0], ['A typo in a DynamoDB condition expression', 1], ['A SQL query referencing a renamed column', 1], ['Struct field not saved because the attribute name is wrong', 1], ['Wrong HTTP status mapped from ErrResendTooSoon', 0], ['A missing index makes a query fail in Postgres', 1]],
      explain: 'Logic you own is cheapest to check with unit tests. Anything that depends on how the database or service actually interprets your request needs the real thing (or a faithful emulator).' },

    { type: 'cloze', after: 3, code: true, text: '//go:build {{integration}}\n\npackage store\n\n// run with:  go test {{-tags}}=integration ./...\n\nfunc TestSlow(t *testing.T) {\n    if testing.{{Short}}() {\n        t.Skip("slow")\n    }\n}',
      distractors: ['-run', 'Long', '-short', 'test'],
      explain: 'A `//go:build integration` line plus `-tags=integration` includes the file; `testing.Short()` reports whether `-short` was passed so a slow test can skip itself.' },

    { type: 'tf', after: 5, statement: 'Functions registered with `t.Cleanup` run even when the test fails.', answer: true,
      explain: 'That is their point. Whether the test passes, fails with `t.Fatal` or is skipped, cleanups run afterwards, last-registered first, so temporary tables and containers are always removed.' },

    { type: 'order', prompt: 'Put one integration test’s life in order.',
      items: ['The emulator container is started', '`go test -tags=integration` compiles the tagged files', 'The test creates a uniquely named table', 'The real store code runs against the emulator', 'The test asserts on the result', '`t.Cleanup` deletes the table'],
      explain: 'Infrastructure first, then compile, then per-test setup, exercise, assert, and finally cleanup, which runs even if the assertion failed.' },

    { type: 'spot', prompt: 'These two tests pass alone but fail randomly together. Tap the line causing it.',
      code: { lang: 'go', src: `
        const table = "challenges-test"

        func TestCreate(t *testing.T) {
            t.Parallel()
            store := storeFor(t, table)
            // creates c1, expects 1 item
        }

        func TestDelete(t *testing.T) {
            t.Parallel()
            store := storeFor(t, table)
            // deletes c1, expects 0 items
        }` },
      lines: [1],
      explain: 'Both parallel tests share one fixed table name, so each sees the other’s data. Generate a unique table (or unique IDs) per test and clean up with `t.Cleanup`.' },

    { type: 'mcq', q: 'An integration test against SQS in LocalStack waits `time.Sleep(2 * time.Second)` before checking for a message. It fails about once a week in CI. Best fix?',
      options: ['Poll for the message until it arrives or a deadline passes', 'Increase the sleep to 10 seconds to give CI more headroom', 'Mark it as skipped forever so the pipeline stays green', 'Run it only on developers’ laptops, never in CI'],
      answer: 0,
      why: [null, 'Slower every single run, and still a guess.', 'You lose the check entirely, and nobody will un-skip it.', 'Then it stops protecting the main branch.'],
      explain: 'Waiting for a **condition** with a deadline is both faster (it returns as soon as the message is there) and more reliable than any fixed sleep.' },

    { type: 'ab', q: 'Which setup is more reliable for a suite of integration tests?',
      a: { lang: 'go', label: 'Shared dev account', src: `
        // uses the team's dev AWS account
        db := dynamodb.NewFromConfig(devCfg)
        store := &Store{db: db, table: "challenges-dev"}` },
      b: { lang: 'go', label: 'Local emulator', src: `
        db := dynamodb.NewFromConfig(cfg,
            func(o *dynamodb.Options) {
                o.BaseEndpoint = aws.String(localEndpoint)
            })
        store := newIsolatedStore(t, db) // unique table` },
      answer: 'b',
      explain: 'A local emulator with a unique table per test is fast, free and isolated. A shared dev table mixes your test data with colleagues’ manual testing, needs credentials and network, and fails whenever someone else changes it.' },

    { type: 'scenario', title: 'Adding integration tests to orders-api', intro: 'Your tech lead says: *"`orders-api` has only unit tests and we keep shipping DynamoDB bugs. Can you add integration tests this sprint without slowing everyone down?"*',
      meters: { 'bugs caught': 30, 'CI speed': 80 },
      steps: [
        { text: 'How do you run the database in tests?',
          choices: [
            { label: 'DynamoDB Local in Docker, started by compose in CI and locally', score: 2, effects: { 'bugs caught': 25, 'CI speed': -5 }, feedback: 'Real expression parsing, no AWS account, no cost. A few seconds of startup.' },
            { label: 'The shared staging table', score: 0, effects: { 'bugs caught': 10, 'CI speed': -15 }, feedback: 'Slow, flaky and it pollutes staging. Tests fail whenever someone else is testing manually.' },
            { label: 'Improve the in-memory fake to parse condition expressions', score: 1, effects: { 'bugs caught': 5, 'CI speed': 0 }, feedback: 'You would be re-implementing DynamoDB, and your copy would have its own bugs.' }
          ] },
        { text: 'How do you keep the normal `go test ./...` fast?',
          choices: [
            { label: 'Put integration tests behind `//go:build integration` and add a separate CI step', score: 2, effects: { 'CI speed': 10 }, feedback: 'Developers keep their instant loop; CI runs both. Document the command in the README.' },
            { label: 'Run everything together on every save', score: 0, effects: { 'CI speed': -25 }, feedback: 'Everyone now needs Docker running just to test a string function. People stop running tests.' }
          ] },
        { text: 'Two weeks later, one integration test is flaky. What do you do?',
          choices: [
            { label: 'Reproduce with `-count=50`, find the shared table, give each test its own', score: 2, effects: { 'bugs caught': 20, 'CI speed': 5 }, feedback: 'Shared state is the most common cause. Unique data per test plus `t.Cleanup` fixes most flakes for good.' },
            { label: 'Add a CI retry so it passes on the second go', score: 0, effects: { 'bugs caught': -15 }, feedback: 'Retries hide flakes, and sometimes the flake is a real race in the code.' }
          ] }
      ],
      outro: 'A few well-isolated integration tests on the real joins catch the bugs fakes cannot, without slowing the everyday loop.' }
  ],

  flashcards: [
    { q: 'Unit vs integration test?', a: 'Unit: your code with fakes, fast. Integration: your code with a real (often local) database or service, slower, catches wrong queries and config.' },
    { q: 'How do you keep integration tests out of normal runs?', a: 'A `//go:build integration` line (run with `-tags=integration`), or `if testing.Short() { t.Skip() }` with `-short`.' },
    { q: 'What does `t.Cleanup` do?', a: 'Registers a function that runs after the test and its subtests finish, pass or fail, last registered first.' },
    { q: 'What makes `t.Parallel()` safe?', a: 'Tests that share nothing: unique tables, unique IDs, no global state.' },
    { q: 'Top causes of flaky tests?', a: 'Shared data, test order, the real clock, fixed sleeps, and external services.' }
  ],

  glossary: [
    { term: 'Build tag', def: 'A `//go:build` line at the top of a Go file that includes the file only when its condition holds, for example `-tags=integration`.', aka: ['build constraint', '//go:build'], like: 'A “staff only” sign on a door.' },
    { term: 'Short mode', def: 'Running `go test -short`, which makes `testing.Short()` return true so slow tests can skip themselves.', aka: ['-short', 'testing.Short'], like: 'The express lane at the supermarket.' },
    { term: 'Local emulator', def: 'A program that imitates a cloud service on your machine, such as DynamoDB Local or LocalStack, so tests need no real account.', aka: ['emulator', 'DynamoDB Local', 'LocalStack'], like: 'A flight simulator for one airport.' },
    { term: 't.Cleanup', def: 'A testing method that registers a function to run when the test finishes, whatever the outcome.', like: 'Booking the cleaners before the party starts.' },
    { term: 't.Parallel', def: 'A testing method that marks a test as safe to run at the same time as other parallel tests.', like: 'Opening extra checkouts, which only works if shoppers do not share trolleys.' },
    { term: 'Endpoint override', def: 'Configuring an SDK client to send requests to a different address, such as a local emulator, instead of the real cloud service.', aka: ['BaseEndpoint'], like: 'Forwarding your post to a friend’s house for a week.' },
    { term: 'Test isolation', def: 'Each test creating and cleaning up its own data so it passes or fails regardless of which other tests run, or in what order.', like: 'Every pupil sitting the exam at their own desk.' }
  ],

  takeaways: [
    'Fakes cannot catch wrong queries or expressions; integration tests against the real thing can.',
    'Use local emulators or containers, not shared cloud accounts.',
    'Separate slow tests with a build tag or `-short`; run both in CI.',
    'Isolate data per test, tidy with `t.Cleanup`, wait for conditions not durations.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.lesson('go-test-advanced', {
  eli5: 'Beyond normal tests, Go can time your code (benchmarks), throw random inputs at it to find crashes (fuzzing), compare output with a saved “known good” copy (golden files) and run the examples in your docs as tests.',

  cards: [
    { kind: 'concept', title: '“Is it actually faster?”',
      body: `Your PR rewrites the postcode normaliser in \`address-lookup\`. The description says *"more efficient"*. A reviewer replies:

        > Do you have numbers?

        Fair question, and in Go it is cheap to answer, because the \`testing\` package that runs your tests also runs **benchmarks**. It can also **fuzz** your code (feed it thousands of generated inputs looking for crashes), compare output against **golden files**, and run **examples** that double as documentation.

        None of these replace table-driven tests. They are extra tools for specific questions: *how fast? what input breaks it? did this big output change? how do I use this?*` },

    { kind: 'metaphor', title: 'Stopwatch, monkey, master copy, recipe card',
      body: `Four tools, four everyday ideas:

        - **Benchmark:** a stopwatch. Run the lap many times and report the average, because one lap is noise.
        - **Fuzzing:** a monkey at the keyboard. It hammers your function with strange inputs you would never think of, and shouts when something breaks.
        - **Golden file:** the master copy at the printer’s. Each new print is laid on top; any difference is spotted at once.
        - **Example test:** the recipe card on the packet. It shows how to use the thing, and Go checks the recipe actually works.` },

    { kind: 'code', title: 'Writing a benchmark',
      body: 'Benchmarks live in `_test.go` files next to your tests. Tap the lines.',
      code: { lang: 'go', src: `
        func BenchmarkNormalise(b *testing.B) {
            input := "  sw1a 1aa "
            for i := 0; i < b.N; i++ {
                Normalise(input)
            }
        }

        // run benchmarks only, with memory stats:
        // go test -bench=Normalise -benchmem -run='^$' ./postcode`,
        notes: {
          1: 'Named `BenchmarkXxx`, taking `*testing.B`.',
          3: '`b.N` is chosen by Go. It runs your loop with growing N until the timing is stable, then divides the total time by N.',
          4: 'The code being measured. Setup outside the loop is not part of the result (for expensive setup, call `b.ResetTimer()` after it).',
          9: '`-bench` takes a regex. `-run=\'^$\'` matches no tests, so only benchmarks run. `-benchmem` adds allocation counts.'
        } },
      note: 'Newer Go versions also offer `for b.Loop() { … }` as an alternative to the `b.N` loop. You will see both in real codebases.' },

    { kind: 'code', title: 'Reading benchmark output',
      body: 'Numbers here are made up for illustration. Tap the lines.',
      code: { lang: 'text', src: `
        goos: linux
        goarch: amd64
        pkg: juniper/address-lookup/postcode
        BenchmarkNormalise-8        1250000    952 ns/op    64 B/op    3 allocs/op
        BenchmarkNormaliseOld-8      400000   2981 ns/op   208 B/op    9 allocs/op
        PASS
        ok   juniper/address-lookup/postcode   3.214s`,
        notes: {
          4: '`-8` is how many CPUs Go was allowed to use (GOMAXPROCS). `1250000` is the final `b.N`: how many times the loop ran.',
          5: 'Compare like for like: about 3× the time per call and three times the allocations. Fewer allocations usually means less garbage-collection work.'
        } },
      note: '`ns/op` is nanoseconds per call. `B/op` bytes allocated per call. `allocs/op` separate allocations per call. One run on a laptop is noisy: run with `-count=10` and compare with the `benchstat` tool from the Go team’s `golang.org/x/perf` module.' },

    { kind: 'code', title: 'Fuzz tests: let Go find the weird inputs',
      body: 'A fuzz test states a **property** that must hold for any input. Tap the lines.',
      code: { lang: 'go', src: `
        func FuzzNormalise(f *testing.F) {
            f.Add("SW1A 1AA")
            f.Add("  sw1a1aa ")
            f.Add("")

            f.Fuzz(func(t *testing.T, in string) {
                once := Normalise(in)
                twice := Normalise(once)
                if once != twice {
                    t.Errorf("Normalise not stable: %q -> %q -> %q",
                        in, once, twice)
                }
            })
        }

        // go test -fuzz=FuzzNormalise -fuzztime=30s ./postcode`,
        notes: {
          1: 'Named `FuzzXxx`, taking `*testing.F`.',
          2: '`f.Add` gives **seed** inputs. Plain `go test` runs just these, like a small table test.',
          6: 'With `-fuzz`, Go mutates the seeds into endless new strings and calls this function with each.',
          9: 'You rarely know the exact output for random input, so check a **property**: normalising twice changes nothing, and it never panics.',
          16: 'When it finds a failing input, Go saves it under `testdata/fuzz/FuzzNormalise/`. Commit that file: it becomes a permanent regression case.'
        } } },

    { kind: 'code', title: 'Golden files for big outputs',
      body: 'When the output is a whole email body or JSON document, keep the expected version in a file. Tap the lines.',
      code: { lang: 'go', src: `
        var update = flag.Bool("update", false, "rewrite golden files")

        func TestRenderReminderEmail(t *testing.T) {
            got := RenderReminder(Appointment{Name: "Ana", At: fixedTime})
            path := filepath.Join("testdata", "reminder.golden")

            if *update {
                if err := os.WriteFile(path, []byte(got), 0o644); err != nil {
                    t.Fatal(err)
                }
            }
            want, err := os.ReadFile(path)
            if err != nil {
                t.Fatal(err)
            }
            if got != string(want) {
                t.Errorf("email differs from %s; rerun with -update and review the diff", path)
            }
        }`,
        notes: {
          1: 'A custom test flag. `go test -run TestRenderReminderEmail -update` rewrites the file.',
          5: '`testdata` is a folder the Go tool ignores when building packages: the standard home for fixtures and golden files.',
          8: 'Updating is deliberate. Then **read the diff in git** before committing: that diff is the review.',
          16: 'Any change to the rendered email, intended or not, fails here.'
        } },
      note: 'Golden files are powerful and easy to abuse: running `-update` and committing without reading the diff turns the test into a rubber stamp.' },

    { kind: 'code', title: 'Example tests: documentation that cannot go stale',
      body: 'Examples show up on pkg.go.dev **and** run as tests. Tap the lines.',
      code: { lang: 'go', src: `
        func ExampleNormalise() {
            fmt.Println(postcode.Normalise("  sw1a1aa "))
            fmt.Println(postcode.Normalise("ec1a 1bb"))
            // Output:
            // SW1A 1AA
            // EC1A 1BB
        }`,
        notes: {
          1: '`ExampleXxx` attaches the example to `Xxx` in the docs. No parameters.',
          4: 'The `// Output:` comment makes it a test: `go test` checks the printed text matches exactly.',
          5: 'Change the behaviour and forget the docs? This fails. Without an `Output` comment, the example is compiled but not run.'
        } } },

    { kind: 'compare', title: 'Which tool for which question?',
      body: 'Reach for the special tools when a normal table test does not answer the question.',
      cols: ['Question it answers', 'Run with'],
      rows: [
        ['Table-driven test', 'Does it do the right thing for these cases?', '`go test`'],
        ['Benchmark', 'How fast, and how many allocations?', '`go test -bench=. -benchmem`'],
        ['Fuzz test', 'What input makes it panic or break a rule?', '`go test -fuzz=FuzzX`'],
        ['Golden file', 'Did this big output change at all?', '`go test` (and `-update`)'],
        ['Example test', 'How do I use it, and is that still true?', '`go test`; shown on pkg.go.dev']
      ] },

    { kind: 'pitfall', title: 'Benchmarks that measure nothing',
      body: `Three ways to fool yourself with benchmarks:

        - **Noise.** Laptop on battery, browser open, one run each. Small differences are meaningless. Run \`-count=10\` and let \`benchstat\` tell you if the difference is real.
        - **Dead code.** If the result is never used, the compiler may optimise parts of the work away. Assign it to a package-level variable to be safe.
        - **Micro vs macro.** Making a function 3× faster is irrelevant if it is 0.1% of a request dominated by a 40 ms DynamoDB call. Profile the whole request first (pprof again), then benchmark the hot spot.

        "Is it faster?" is a good question. "Does it matter?" is the better one.` },

    { kind: 'tip', title: 'What to search for',
      body: `Searches for the rest of the toolbox:

        - \`go benchmark b.N benchmem\`
        - \`benchstat compare benchmarks\`
        - \`go fuzzing tutorial testing.F\`
        - \`go golden files testdata update flag\`
        - \`go example tests Output comment\`

        Read the \`testing\` package docs on pkg.go.dev (Benchmarks, Fuzzing and Examples sections) and the **fuzzing tutorial** in the Go documentation on go.dev.` }
  ],

  activities: [
    { type: 'match', after: 1, prompt: 'Match the function name to the kind of test.',
      pairs: [['`TestNormalise(t *testing.T)`', 'An ordinary test'], ['`BenchmarkNormalise(b *testing.B)`', 'Measures time and allocations per call'], ['`FuzzNormalise(f *testing.F)`', 'Feeds generated inputs looking for failures'], ['`ExampleNormalise()`', 'Documentation checked against `// Output:`']] },

    { type: 'cloze', after: 2, code: true, text: 'func BenchmarkHashToken(b *{{testing.B}}) {\n    tok := makeToken()\n    b.ResetTimer()\n    for i := 0; i < b.{{N}}; i++ {\n        HashToken(tok)\n    }\n}',
      distractors: ['testing.T', 'Count', 'Loops', 'testing.F'],
      explain: 'Benchmarks take `*testing.B` and loop `b.N` times; Go picks N. `ResetTimer` keeps the setup out of the measurement.' },

    { type: 'estimate', after: 3, q: 'A benchmark reports **1000 ns/op** for your token check. Roughly how many calls per second is that on one core?', answer: 1000000, unit: 'calls/second', min: 1000, max: 1000000000, tolerance: 3,
      explain: '1000 ns is 1 µs, and there are 1,000,000 µs in a second, so about **a million calls per second** per core. Compare that with a DynamoDB round trip measured in milliseconds: this function is unlikely to be your bottleneck.' },

    { type: 'tf', statement: 'Plain `go test` (without `-fuzz`) still runs a fuzz test’s seed inputs and any saved failing inputs.', answer: true,
      explain: 'Seeds from `f.Add` and files in `testdata/fuzz/FuzzXxx/` run as normal cases every time. Only `-fuzz` starts generating new inputs.' },

    { type: 'spot', prompt: 'This example appears in the docs but is never actually checked. Tap the line to fix.',
      code: { lang: 'go', src: `
        func ExampleFormatPhone() {
            fmt.Println(FormatPhone("07700900123"))
            // prints:
            // +44 7700 900123
        }` },
      lines: [3],
      explain: 'Go only runs an example and compares output when it ends with a comment starting `// Output:`. With `// prints:`, it compiles but never runs, so the docs can silently go stale.' },

    { type: 'ab', q: 'Which fuzz target checks something useful?',
      a: { lang: 'go', label: 'Exact output', src: `
        f.Fuzz(func(t *testing.T, in string) {
            if Normalise(in) != "SW1A 1AA" {
                t.Error("wrong result")
            }
        })` },
      b: { lang: 'go', label: 'Property', src: `
        f.Fuzz(func(t *testing.T, in string) {
            out := Normalise(in)
            if Normalise(out) != out {
                t.Errorf("not stable: %q -> %q", in, out)
            }
        })` },
      answer: 'b',
      explain: 'With random inputs you cannot know the exact answer, so the exact-output version fails on almost every input. Checking a property that must hold for any input (stable when re-applied, never panics) is what fuzzing is for.' },

    { type: 'multi', q: 'Your benchmark shows the new version is 4% faster. Which steps make that claim trustworthy?',
      options: ['Run both with `-count=10` and compare using `benchstat`', 'Close other heavy programs and keep the machine on power', 'Make sure the benchmarked result is actually used', 'Run each version once and trust the bigger number', 'Remove `-benchmem` because it slows things down'],
      answers: [0, 1, 2],
      explain: 'Small differences need repeated runs and a statistical comparison, a quiet machine and a benchmark the compiler cannot optimise away. `-benchmem` only reports allocations; it does not distort the comparison.' },

    { type: 'scenario', title: 'The template change', intro: 'Ticket JH-2290: *"Appointment reminder email: add the clinic’s phone number under the address."* The template is covered by a golden-file test, which now fails.',
      meters: { 'email quality': 60, 'review confidence': 50 },
      steps: [
        { text: 'The golden test fails as expected. What next?',
          choices: [
            { label: 'Run with `-update`, then read the git diff of the golden file line by line', score: 2, effects: { 'review confidence': 25 }, feedback: 'The diff shows the new phone line… and that the date format changed too, by accident. Golden files catch the change you did not mean.' },
            { label: 'Run with `-update` and commit straight away', score: 0, effects: { 'email quality': -20, 'review confidence': -20 }, feedback: 'The accidental date change ships to every patient. The golden test passed because you told it the new output was correct.' },
            { label: 'Delete the golden test; it keeps failing', score: 0, effects: { 'email quality': -10, 'review confidence': -25 }, feedback: 'It failed because the output changed, which is its whole job.' }
          ] },
        { text: 'The reviewer also asks whether phone numbers with odd spacing render properly. How do you gain confidence?',
          choices: [
            { label: 'Add a fuzz test for the phone formatter: never panics and is stable when re-applied', score: 2, effects: { 'email quality': 20, 'review confidence': 10 }, feedback: 'Within a minute the fuzzer finds an input that panics on a slice index. Fixed, and the failing input is saved as a regression case.' },
            { label: 'Add three more table rows for spacing you can think of', score: 1, effects: { 'email quality': 10 }, feedback: 'Good, and worth having. The fuzzer is better at inputs you would not think of.' }
          ] }
      ],
      outro: 'Golden files show **what changed**; fuzzing finds **what breaks**. Neither works if you skip reading the results.' }
  ],

  flashcards: [
    { q: 'What is `b.N` in a benchmark?', a: 'The number of loop iterations, chosen by Go and increased until the timing is stable; results are reported per iteration.' },
    { q: 'What do ns/op, B/op and allocs/op mean?', a: 'Nanoseconds per call, bytes allocated per call and number of allocations per call (the last two need `-benchmem`).' },
    { q: 'How do you start fuzzing, and where do failures go?', a: '`go test -fuzz=FuzzXxx`. Failing inputs are saved in `testdata/fuzz/FuzzXxx/` and rerun by plain `go test`.' },
    { q: 'What is a golden file?', a: 'A saved copy of known-good output in `testdata/`, compared with the current output; updated deliberately with a flag and reviewed as a diff.' },
    { q: 'What makes an `Example` function a test?', a: 'A final `// Output:` comment; go test compares the printed output with it.' }
  ],

  glossary: [
    { term: 'Benchmark (Go)', def: 'A function `BenchmarkXxx(b *testing.B)` that runs code b.N times so `go test -bench` can report time and allocations per call.', aka: ['go test -bench'], like: 'A stopwatch averaged over many laps.' },
    { term: 'b.N', def: 'The iteration count Go picks for a benchmark loop, increased until the measurement is stable.', like: 'The number of laps the coach decides you run.' },
    { term: 'ns/op', def: 'Nanoseconds per operation: the average time one loop iteration took in a Go benchmark.', aka: ['allocs/op', 'B/op'], like: 'Seconds per lap.' },
    { term: 'benchstat', def: 'A tool from the Go team that compares repeated benchmark runs and says whether a difference is statistically meaningful.', like: 'A referee checking a photo finish.' },
    { term: 'Fuzz test', def: 'A test `FuzzXxx(f *testing.F)` that runs a property check against many automatically generated inputs to find failures.', aka: ['fuzzing', 'go test -fuzz'], like: 'A monkey hammering the keyboard, but one that writes down what broke.' },
    { term: 'Seed corpus', def: 'The starting inputs for a fuzz test, added with `f.Add` or stored in `testdata/fuzz`, which the fuzzer mutates.', like: 'The first few ingredients a chef riffs on.' },
    { term: 'Golden file', def: 'A file holding known-good output that a test compares against, regenerated only on purpose and reviewed as a diff.', aka: ['.golden', 'snapshot test'], like: 'The master copy at the printer’s.' },
    { term: 'Example test', def: 'A function `ExampleXxx()` shown as documentation on pkg.go.dev and, when it has an `// Output:` comment, run as a test.', like: 'The recipe on the packet that the factory actually cooks.' }
  ],

  takeaways: [
    'Benchmarks: `BenchmarkXxx`, loop `b.N`, run `-bench -benchmem`, compare with `benchstat`.',
    'Fuzz with properties (never panics, stable), and commit the failing inputs it saves.',
    'Golden files catch unintended changes, but only if you read the `-update` diff.',
    'Examples with `// Output:` are docs that fail when they go stale.'
  ],

  links: [
    { label: 'testing package docs', url: 'https://pkg.go.dev/testing' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.boss('go-testing', {
  title: 'The Red Bar Basilisk',
  intro: 'One look from the Basilisk turns your CI red. Table tests, fakes, httptest, injected clocks, integration tests, benchmarks and fuzzing: prove you can turn it green for the right reasons.',
  questions: [
    { type: 'order', prompt: 'Turn an acceptance-criteria table into a passing test. Put the steps in order.',
      items: ['Read each AC row: input and expected result', 'Write one named struct row per criterion', 'Loop over the rows with `t.Run`', 'Compare got and want, reporting with `t.Errorf`', 'Run `go test -run TestX -v` and watch each subtest'],
      explain: 'The table comes from the ticket, the loop makes each row a subtest, the message explains failures, and `-run` focuses on your test while you work.' },

    { type: 'short', q: 'Which `go test` flag value forces tests to run again instead of printing `(cached)`? Give the flag with its value.', accept: ['-count=1', 'count=1', '-count 1', '--count=1'],
      explain: '`-count=1` bypasses the test cache. Useful when tests depend on things Go cannot see, such as a local database.' },

    { type: 'spot', prompt: 'This rule cannot be tested without waiting. Tap the line that reads the real clock.',
      code: { lang: 'go', src: `
        func (l *Lockout) Locked(u User) bool {
            if u.FailedAttempts < 5 {
                return false
            }
            return time.Now().Before(u.LockedUntil)
        }` },
      lines: [5],
      explain: '`time.Now()` reads the real clock. Use an injected `l.now()` so tests can set the time just before and just after `LockedUntil`.' },

    { type: 'match', prompt: 'Match the testing need to the tool.',
      pairs: [['Test a handler’s status and body', '`httptest.NewRecorder`'], ['Test a client against a fake API', '`httptest.NewServer`'], ['Delete a temp table after the test', '`t.Cleanup`'], ['Report failures at the caller’s line', '`t.Helper()`'], ['Keep slow tests out of `go test ./...`', '`//go:build integration`'], ['Find inputs that make it panic', '`go test -fuzz`']] },

    { type: 'tf', statement: '100% test coverage means every behaviour of the code has been checked.', answer: false,
      explain: 'Coverage only says each statement ran. A test with no assertions can reach 100%. Use coverage to find untested code, not as proof of correctness.' },

    { type: 'bucket', prompt: 'Unit test with a double, or integration test against an emulator?', buckets: ['Unit test + double', 'Integration test'],
      items: [['SMS provider returns 429 → our code returns 502', 0], ['Resend blocked at 29 s, allowed at 30 s', 0], ['DynamoDB condition rejects a duplicate challenge', 1], ['A Postgres migration adds the right column', 1], ['Handler maps ErrNotFound to 404', 0], ['TTL attribute is written with the right name and type', 1]],
      explain: 'Logic and error mapping you own: fast unit tests with fakes. Anything that depends on how the database actually interprets your request: an integration test.' },

    { type: 'ab', q: 'Which test helper is better?',
      a: { lang: 'go', label: 'Helper + Cleanup', src: `
        func newStore(t *testing.T) *Store {
            t.Helper()
            name := uniqueTable(t)
            createTable(t, name)
            t.Cleanup(func() { dropTable(name) })
            return &Store{table: name}
        }` },
      b: { lang: 'go', label: 'Shared table', src: `
        var shared = &Store{table: "test"}

        func newStore(t *testing.T) *Store {
            return shared
        }` },
      answer: 'a',
      explain: 'A unique table per test with cleanup keeps tests isolated, so they can run in parallel and in any order. A shared table makes tests depend on each other: the classic source of flaky failures.' },

    { type: 'cloze', code: true, text: 'srv := httptest.{{NewServer}}(http.HandlerFunc(\n    func(w http.ResponseWriter, r *http.Request) {\n        w.WriteHeader(http.StatusServiceUnavailable)\n    }))\ndefer srv.{{Close}}()\nc := NewClient(srv.{{URL}})',
      distractors: ['NewRecorder', 'Stop', 'Addr', 'Listen'],
      explain: '`NewServer` starts a local server running your handler; `srv.URL` is its address, passed into the client; `Close` shuts it down. A recorder is for testing handlers, not clients.' },

    { type: 'mcq', q: 'An integration test passes alone but fails about one run in ten in CI, where tests run in parallel. What is the most likely cause?',
      options: ['Tests share data, such as one fixed table or record ID', 'DynamoDB Local is too slow for CI machines', 'The `-race` flag changes query results', '`t.Cleanup` runs before the test body'],
      answer: 0,
      why: [null, 'Slowness would cause timeouts, not wrong data only when run with other tests.', 'The race detector does not change results; it reports races.', 'Cleanup always runs after the test finishes.'],
      explain: '"Passes alone, fails with others" is the fingerprint of shared state. Unique tables or IDs per test plus `t.Cleanup` fix it.' },

    { type: 'estimate', q: 'A benchmark prints **250 ns/op**. Roughly how many calls per second can one core do?', answer: 4000000, unit: 'calls/second', min: 10000, max: 1000000000, tolerance: 3,
      explain: 'One second is 1,000,000,000 ns; divided by 250 gives **4 million** calls per second. Network calls are measured in milliseconds, so this is rarely the bottleneck.' },

    { type: 'tf', statement: 'An `Example` function without an `// Output:` comment is still run and checked by `go test`.', answer: false,
      explain: 'Without `// Output:` it is compiled (so it cannot refer to things that no longer exist) but not run, so its printed output is never checked.' },

    { type: 'multi', q: 'Which practices make time-based or concurrent tests reliable?',
      options: ['Inject the clock and set exact times', 'Wait for a condition with a deadline instead of sleeping', 'Run with `-race -count=50` to flush out flakes', 'Add `time.Sleep` until the test passes', 'Retry failing tests automatically in CI'],
      answers: [0, 1, 2],
      explain: 'Controlled time, condition-based waiting and repeated race-detected runs remove the sources of flakiness. Sleeps and retries hide them.' }
  ]
});

KS.sheet('go-testing', {
  title: 'Go testing cheat sheet',
  sections: [
    { title: 'Table-driven test', md: `\`\`\`go
tests := []struct {
    name, in string
    wantErr  error
}{
    {"valid", "ana@example.com", nil},
    {"empty", "", ErrRequired},
}
for _, tt := range tests {
    t.Run(tt.name, func(t *testing.T) {
        if err := Validate(tt.in); !errors.Is(err, tt.wantErr) {
            t.Errorf("Validate(%q) = %v, want %v", tt.in, err, tt.wantErr)
        }
    })
}
\`\`\`
One AC row → one table row. Helpers call \`t.Helper()\`. \`Errorf\` continues, \`Fatalf\` stops.` },
    { title: 'go test flags', md: `| Flag | Does |
|---|---|
| \`./...\` | all packages |
| \`-v\` | list every test |
| \`-run 'TestX/sub_name'\` | regex; slash = subtest |
| \`-count=1\` | skip the cache |
| \`-race\` | race detector |
| \`-short\` | \`testing.Short()\` true |
| \`-tags=integration\` | include tagged files |
| \`-cover\`, \`-coverprofile=c.out\` | coverage; \`go tool cover -html=c.out\` |
| \`-timeout 30s\` | fail fast on hangs |` },
    { title: 'Test doubles & seams', md: `- Small **consumer-defined interfaces** for services; pass them in
- \`now func() time.Time\` for time; generator funcs for randomness
- Hand-written fake: struct recording calls + configurable \`err\`
- Stub = canned answers · Spy = records calls · Fake = working simple version · Mock = expects calls
- Check **outcomes**, not call scripts
- Double what is slow, costly, random or external; keep your own logic real` },
    { title: 'httptest', md: `| Testing | Use |
|---|---|
| A handler | \`req := httptest.NewRequest(...)\`, \`rec := httptest.NewRecorder()\`, \`mux.ServeHTTP(rec, req)\`, check \`rec.Code\`, \`rec.Body\` |
| A client | \`srv := httptest.NewServer(handler)\`, \`defer srv.Close()\`, pass \`srv.URL\` |

The fake server can assert on headers and body, and return 429/500/bad JSON on demand. Clients must take their base URL as a parameter.` },
    { title: 'Integration tests', md: `- \`//go:build integration\` (blank line before \`package\`) + \`go test -tags=integration\`
- Or \`if testing.Short() { t.Skip("slow") }\`
- Run DynamoDB Local / LocalStack / Postgres in Docker or via Testcontainers; override the SDK endpoint
- Unique table or IDs per test; \`t.Cleanup\` to tidy; then \`t.Parallel()\` is safe
- Flaky? \`-count=50 -race\`, find shared state, wait for conditions not durations, never just retry` },
    { title: 'Benchmarks, fuzzing, golden, examples', md: `| Tool | Signature | Run |
|---|---|---|
| Benchmark | \`BenchmarkX(b *testing.B)\`, loop \`b.N\` | \`-bench=. -benchmem -run='^$'\` |
| Fuzz | \`FuzzX(f *testing.F)\`, \`f.Add\`, \`f.Fuzz\` | \`-fuzz=FuzzX -fuzztime=30s\` |
| Golden | compare with \`testdata/x.golden\` | \`-update\`, then read the diff |
| Example | \`ExampleX()\` + \`// Output:\` | plain \`go test\` |

Compare benchmarks with \`-count=10\` + \`benchstat\`. Commit fuzz failures in \`testdata/fuzz/\`.` }
  ]
});

