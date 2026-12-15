/* Module: go-tooling — Go Tooling & Performance.  Schema: docs/CONTENT_GUIDE.md.  Check with: node tools/validate.mjs go-tooling */

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('go-toolchain', {
  eli5: 'Go teams run the same handful of automatic checkers on every change, to fix formatting, catch likely bugs, keep dependencies tidy and flag known security holes before a human even looks.',

  cards: [
    { kind: 'concept', title: 'Your first PR, and CI is red',
      body: `You open your first pull request (PR) at Juniper Health. Within two minutes, **CI** (continuous integration: the robot that checks every change) posts this:

        \`\`\`text
        ✗ make check
        gofmt: internal/links/handler.go needs formatting
        go vet: handler.go:42:14: fmt.Sprintf format %d
                has arg code of wrong type string
        golangci-lint: handler.go:51:23: Error return
                value of \`enc.Encode\` is not checked (errcheck)
        go mod tidy: go.mod/go.sum not tidy
        \`\`\`

        Four tools, four complaints, zero humans involved yet. This is normal and it is a **good** thing: the robots catch the boring stuff so the reviewer can think about your design. This lesson is a tour of those tools, so red CI stops being scary.` },

    { kind: 'metaphor', title: 'The checks before a manuscript goes to print',
      body: `A publisher runs every book through the same people before printing:

        - The **typesetter** makes every page look the same. Nobody argues about fonts. (**gofmt**)
        - The **proofreader** catches sentences that are grammatical but probably wrong: "the the", a date that cannot exist. (**go vet**)
        - The **copy editor** applies the house style guide and flags weaker writing. (**golangci-lint**, **staticcheck**)
        - The **stock clerk** makes sure the bibliography lists exactly what is cited, no more, no less. (**go mod tidy**)
        - The **safety inspector** checks no recalled materials went in. (**govulncheck**)

        The author still writes the book. The checks just stop silly mistakes reaching the reader.` },

    { kind: 'code', title: 'Formatting: gofmt and goimports',
      body: 'Go has one official layout, and a tool applies it. Nobody on a Go team argues about tabs or brace placement.',
      code: { lang: 'sh', src: `
        gofmt -l .           # list files that are not formatted
        gofmt -w .           # rewrite them in place
        go fmt ./...         # same idea, via the go command

        # goimports = gofmt + fixes your import list
        go install golang.org/x/tools/cmd/goimports@latest
        goimports -w .`,
        notes: {
          1: '`-l` only **lists**. CI uses it: if the list is not empty, the check fails.',
          2: '`-w` **writes** the changes. Most editors run this every time you save.',
          6: '`go install pkg@version` builds a tool and puts it in your Go bin folder. Teams often pin an exact version instead of `latest` so everyone gets the same results.',
          7: '`goimports` also adds missing imports, removes unused ones and groups the standard library separately. Unused imports are a **compile error** in Go, so this saves a lot of round trips.'
        } } },

    { kind: 'code', title: 'go vet: compiles fine, almost certainly wrong',
      body: '`go vet ./...` comes with Go. It looks for code that is legal but suspicious. Tap the lines it would flag.',
      code: { lang: 'go', src: `
        func describe(code string, clicks int) string {
            return fmt.Sprintf("link %d has %d clicks", code, clicks)
        }

        type Counter struct {
            mu sync.Mutex
            n  int
        }

        func (c Counter) Inc() {
            c.mu.Lock()
            defer c.mu.Unlock()
            c.n++
        }`,
        notes: {
          2: 'vet’s **printf** check: `%d` expects a number but `code` is a string. The program would print `%!d(string=abc)` to a customer.',
          10: 'vet’s **copylocks** check: a value receiver copies the struct, mutex included. Each call locks its own copy, so nothing is protected (and `n++` changes the copy too). Use `func (c *Counter)`.'
        } },
      note: '`go test` runs a small, high-confidence subset of vet checks automatically before your tests.' },

    { kind: 'compare', title: 'Which tool catches what',
      body: 'Each tool has a different job. CI usually runs all of them.',
      cols: ['Catches', 'Comes with Go?'],
      rows: [
        ['`gofmt` / `goimports`', 'Layout; missing or unused imports', '`gofmt` yes; `goimports` is an add-on'],
        ['`go vet`', 'Wrong printf verbs, copied locks, bad struct tags, unreachable code', 'Yes'],
        ['`staticcheck`', 'Deeper bugs: unused results, deprecated APIs, simplifications', 'No, separate tool'],
        ['`golangci-lint`', 'Runs many linters at once (errcheck, staticcheck, govet…) from one config', 'No, separate tool'],
        ['`go mod tidy`', 'Missing or unused entries in `go.mod` / `go.sum`', 'Yes'],
        ['`govulncheck`', 'Known vulnerabilities in code paths you actually call', 'No, official add-on']
      ] },

    { kind: 'code', title: 'golangci-lint: many linters, one command',
      body: 'Most Go teams run linters through **golangci-lint**, configured by a `.golangci.yml` file in the repo. Its output looks roughly like this:',
      code: { lang: 'text', src: `
        $ golangci-lint run ./...
        internal/links/handler.go:51:23: Error return value of
            \`enc.Encode\` is not checked (errcheck)
        internal/links/store.go:88:2: SA4006: this value of \`err\`
            is never used (staticcheck)
        internal/links/code.go:15:6: func \`oldCode\` is unused (unused)
        internal/links/repo.go:30:2: ineffectual assignment to
            \`n\` (ineffassign)`,
        notes: {
          2: 'Every finding is `file:line:column: message (linter)`. Click-through in your editor works the same way.',
          3: '**errcheck**: you called something that returns an error and ignored it. The most common finding in Go codebases.',
          4: '**staticcheck** codes start with letters: `SA` (bugs), `S` (simplifications), `ST` (style). Search the code to read the explanation.',
          6: '**unused**: dead code. Delete it; Git remembers it if you ever need it back.'
        } },
      note: 'The team’s config decides which linters are on. Read `.golangci.yml` before arguing with a finding.' },

    { kind: 'code', title: 'Dependencies: go mod tidy and govulncheck',
      body: '`go.mod` lists the modules you depend on; `go.sum` holds checksums so nobody can swap their contents.',
      code: { lang: 'sh', src: `
        go mod tidy            # add missing, remove unused
        git diff --exit-code go.mod go.sum   # CI: fail if tidy changed anything

        go install golang.org/x/vuln/cmd/govulncheck@latest
        govulncheck ./...

        # a finding names the vulnerability, the module, the
        # fixed version, and the call path from YOUR code to it.
        go get example.com/somelib@v1.4.2   # upgrade to the fix
        go mod tidy`,
        notes: {
          1: '`go mod tidy` makes `go.mod` match your imports exactly. Run it after adding or removing an import.',
          2: 'Exits non-zero if the files differ from what is committed: the standard CI check for "you forgot to tidy".',
          5: '`govulncheck` checks the Go vulnerability database and, by analysing your code, reports the vulnerabilities in functions you **actually call**, so you are not drowned in irrelevant alerts.',
          9: '`go get module@version` changes which version you depend on. Always follow with tidy and a full test run.'
        } } },

    { kind: 'code', title: 'One command for humans and CI',
      body: 'Teams wrap the checks in a **Makefile** (or a similar task runner), so `make check` locally runs exactly what CI runs.',
      code: { lang: 'sh', src: `
        .PHONY: check fmt vet lint test vuln

        check: fmt vet lint test vuln

        fmt:
        	test -z "$$(gofmt -l .)"
        vet:
        	go vet ./...
        lint:
        	golangci-lint run ./...
        test:
        	go test -race ./...
        vuln:
        	govulncheck ./...`,
        notes: {
          1: '`.PHONY` tells `make` these are command names, not files to build.',
          3: '`make check` runs every target in order and stops at the first failure.',
          6: 'Recipe lines in a Makefile **must start with a tab**. `$$` is how you write a literal `$` for the shell.',
          12: '`-race` turns on the race detector. Slower, but catches data races your tests happen to trigger.'
        } },
      note: 'The CI pipeline then has one job step: `make check`. If it passes on your machine, it should pass in CI.' },

    { kind: 'pitfall', title: 'Ways teams undermine their own checks',
      body: `- **Blanket \`//nolint\`.** Silencing a finding without a reason hides real bugs. If you must, be specific and explain: \`//nolint:errcheck // best-effort close on a read-only file\`.
        - **Different versions locally and in CI.** You pass, CI fails, nobody knows why. Pin tool versions (in the Makefile or a \`tools\` file) and match the Go version in \`go.mod\`.
        - **Fixing CI by editing the config.** Turning a linter off to get green is a team decision, not a PR side effect.
        - **Ignoring govulncheck because "it is only a library".** If your code calls the vulnerable function, you are affected.
        - **Pushing to find out.** Run \`make check\` before you push. CI is the safety net, not the first line.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`gofmt vs goimports\`
        - \`go vet analyzers list printf copylocks\`
        - \`golangci-lint errcheck nolint directive\`
        - \`staticcheck SA4006\` (paste the exact code from the finding)
        - \`go mod tidy check in CI git diff\`
        - \`govulncheck how to fix a finding\`

        Read **\`go help vet\`**, the **Go Modules Reference** in the docs at go.dev, and the **vulnerability management** pages there (they explain govulncheck). For golangci-lint and staticcheck, use their official documentation sites: each linter has a page explaining every finding.` }
  ],

  activities: [
    { type: 'match', after: 4, prompt: 'Match each tool to its job.',
      pairs: [['`gofmt`', 'Lays out code the one official way'], ['`goimports`', 'Formats and fixes the import list'], ['`go vet`', 'Flags legal code that is probably a bug'], ['`golangci-lint`', 'Runs many linters from one config'], ['`go mod tidy`', 'Syncs go.mod with your actual imports'], ['`govulncheck`', 'Finds known vulnerabilities you actually call']] },

    { type: 'spot', after: 3, prompt: 'Which line will `go vet` complain about?',
      code: { lang: 'go', src: `
        func remind(phone string, mins int) error {
            msg := fmt.Sprintf("Your code expires in %d minutes", mins)
            log.Printf("sending reminder to %s", phone)
            log.Printf("attempt %s of 3", 1)
            return sms.Send(phone, msg)
        }` },
      lines: [4],
      explain: '`%s` expects a string but `1` is an int. vet’s printf check catches mismatched verbs and arguments in `Printf`-style calls, including `log.Printf` and `fmt.Errorf`.' },

    { type: 'mcq', q: 'You deleted the only use of the `strings` package from a file and now it will not compile. Which tool fixes that automatically on save?',
      options: ['`goimports`', '`gofmt`', '`go vet`', '`go mod tidy`'],
      answer: 0,
      why: [null, '`gofmt` only changes layout; it never adds or removes imports.', '`go vet` reports problems; it does not edit your code.', '`go mod tidy` edits `go.mod`, not the imports in your `.go` files.'],
      explain: 'An unused import is a compile error in Go. `goimports` removes unused imports and adds missing ones, as well as formatting like `gofmt`.' },

    { type: 'bucket', prompt: 'CI printed these lines. Which tool produced each?', buckets: ['`gofmt -l`', '`go vet`', '`golangci-lint`', '`govulncheck`'],
      items: [['`internal/otp/codes.go` (just a file name)', 0], ['`Sprintf format %d has arg code of wrong type string`', 1], ['`func passes lock by value: Counter contains sync.Mutex`', 1], ['`Error return value of rows.Close is not checked (errcheck)`', 2], ['`func oldCode is unused (unused)`', 2], ['`Your code is affected by 1 vulnerability`', 3]],
      explain: '`gofmt -l` only lists unformatted files. vet messages describe suspicious calls; golangci-lint ends each line with the linter’s name; govulncheck talks about vulnerabilities and call paths.' },

    { type: 'short', q: 'Which command adds missing and removes unused requirements in `go.mod`?', accept: ['go mod tidy'], hint: 'go mod …',
      explain: '`go mod tidy` makes `go.mod` and `go.sum` match the imports in your code. CI often runs it and fails if the files changed.' },

    { type: 'tf', statement: '`govulncheck` can report that a vulnerable module is in your dependencies but your code never calls the affected function.', answer: true,
      explain: 'It analyses which functions your code reaches. Vulnerabilities you actually call are shown first; ones in modules you import but whose affected code you never call are listed separately, so you can prioritise.' },

    { type: 'order', prompt: 'A sensible order for checks before you push.',
      items: ['`goimports -w .`', '`go mod tidy`', '`go vet ./...`', '`golangci-lint run ./...`', '`go test -race ./...`', '`govulncheck ./...`'],
      explain: 'Format and tidy first (they change files), then the cheap static checks, then the slower tests, then the vulnerability scan. Or just run `make check`, which does the same.' },

    { type: 'cloze', code: true, prompt: 'Complete the Makefile target CI uses to fail on unformatted code and untidy modules.',
      text: `
        check-fmt:
        	test -z "$$(gofmt {{-l}} .)"
        	go mod {{tidy}}
        	git diff {{--exit-code}} go.mod go.sum`,
      distractors: ['-w', 'vendor', '--stat', 'download'],
      explain: '`gofmt -l` lists unformatted files (empty output means all good); `-w` would rewrite them, hiding the problem in CI. `git diff --exit-code` fails if `go mod tidy` changed anything.' },

    { type: 'scenario', title: 'Getting your first PR green', intro: 'Your PR for the `short-links` service has the red CI output from the start of the lesson. Your reviewer is in a meeting for an hour.',
      meters: { 'reviewer goodwill': 60, 'code health': 50 },
      steps: [
        { text: 'golangci-lint says: `Error return value of enc.Encode is not checked (errcheck)`. What do you do?',
          choices: [
            { label: 'Check the error and log it (the status has already been sent, so logging is all you can do)', score: 2, effects: { 'code health': 15 }, feedback: 'Right fix. An encoding failure is rare but worth seeing in the logs.' },
            { label: 'Add `//nolint` to the line so CI goes green', score: 0, effects: { 'code health': -15, 'reviewer goodwill': -10 }, feedback: 'The reviewer will ask why. Silencing without a reason is how real bugs hide.' },
            { label: 'Write `_ = enc.Encode(v)` to show you meant it', score: 1, effects: { 'code health': -5 }, feedback: 'Explicitly ignoring is better than silently ignoring, but here logging costs one line and might save an afternoon.' }
          ] },
        { text: 'go vet flags `Sprintf format %d has arg code of wrong type string`. The tests pass. Why bother?',
          choices: [
            { label: 'Fix it: the message a customer sees would contain `%!d(string=…)`', score: 2, effects: { 'code health': 15, 'reviewer goodwill': 5 }, feedback: 'Your tests did not cover the message text, so vet found a real bug that your tests missed.' },
            { label: 'Leave it; passing tests mean it works', score: 0, effects: { 'code health': -15 }, feedback: 'Tests only prove what they check. vet findings are high-confidence: treat them as bugs.' }
          ] },
        { text: 'Next day, govulncheck fails on `main` for everyone: a vulnerability in a JSON library you call. A fixed version exists. What now?',
          choices: [
            { label: 'Raise a small separate PR: `go get` the fixed version, `go mod tidy`, run the tests, link the advisory', score: 2, effects: { 'code health': 20, 'reviewer goodwill': 10 }, feedback: 'Small, focused and easy to review. Mixing it into your feature PR would make both harder to review and to revert.' },
            { label: 'Add the vulnerability ID to an ignore list so CI passes', score: 0, effects: { 'code health': -20 }, feedback: 'Your code calls the vulnerable function. Ignoring it is a risk decision for the team, not a CI workaround.' },
            { label: 'Upgrade it inside your feature PR', score: 1, effects: { 'reviewer goodwill': -5, 'code health': 10 }, feedback: 'Fixed, but now the dependency bump is tangled with unrelated work.' }
          ] }
      ],
      outro: 'Treat the tools as colleagues: fix what they find, explain any exception, and keep dependency upgrades small and separate.' }
  ],

  flashcards: [
    { q: 'gofmt vs goimports?', a: '`gofmt` applies Go’s one standard layout. `goimports` does that and also adds missing and removes unused imports.' },
    { q: 'What does `go vet` look for?', a: 'Code that compiles but is probably wrong: mismatched printf verbs, copied mutexes, malformed struct tags, unreachable code and more.' },
    { q: 'What is golangci-lint?', a: 'A runner that executes many Go linters (errcheck, staticcheck, govet, unused…) in one pass, configured by `.golangci.yml`.' },
    { q: 'What does `go mod tidy` do?', a: 'Adds any missing module requirements and removes unused ones, so `go.mod` and `go.sum` match the code’s imports.' },
    { q: 'What makes govulncheck less noisy than a plain dependency scanner?', a: 'It checks whether your code actually calls the vulnerable functions, and highlights those first.' },
    { q: 'Why have a `make check` target?', a: 'So developers run exactly the same checks locally that CI runs, with one command.' }
  ],

  glossary: [
    { term: 'gofmt', def: 'Go’s official formatter. It rewrites code into the single standard layout, so formatting is never debated.', like: 'A typesetter who makes every page of every book look the same.', aka: ['go fmt'] },
    { term: 'goimports', def: 'A tool that formats Go code like gofmt and also adds missing imports and removes unused ones.' },
    { term: 'go vet', def: 'A checker shipped with Go that reports code which compiles but is probably a bug, such as wrong printf verbs or copied locks.', like: 'A proofreader who flags sentences that are grammatical but cannot be what you meant.', aka: ['vet'] },
    { term: 'golangci-lint', def: 'A popular tool that runs many Go linters in one pass, using a shared config file in the repository.', aka: ['golangci'] },
    { term: 'staticcheck', def: 'A widely used Go static-analysis tool that finds bugs, deprecated API use and simplifications. Its findings have codes like SA4006.' },
    { term: 'errcheck', def: 'A linter that reports calls whose returned error is ignored.' },
    { term: 'go mod tidy', def: 'The command that makes `go.mod` and `go.sum` list exactly the modules your code needs.', aka: ['go.mod', 'go.sum'] },
    { term: 'govulncheck', def: 'Go’s official vulnerability scanner. It matches your dependencies against the Go vulnerability database and reports the vulnerable functions your code can reach.', like: 'A recall notice that also checks whether you ever used the faulty part.' }
  ],

  takeaways: [
    'Format with `gofmt`/`goimports`; nobody argues about layout in Go.',
    '`go vet` and linters catch real bugs. Fix findings; justify any `//nolint`.',
    '`go mod tidy` after changing imports; `govulncheck` for known security holes.',
    'One `make check` runs locally exactly what CI runs.'
  ],

  links: [
    { label: 'The Go documentation', url: 'https://go.dev/doc/' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('go-debugging', {
  eli5: 'When a Go program crashes it prints exactly where and how it died; learning to read that printout, and to pause a program with a debugger to look inside, turns scary failures into a few minutes of detective work.',

  cards: [
    { kind: 'concept', title: 'The worker that keeps restarting',
      body: `A message in \`#notifications-alerts\`: *reminder-worker restarted 14 times in the last hour (crash loop)*. You open the logs and find a wall of text that starts:

        \`\`\`text
        panic: runtime error: invalid memory address or nil
        pointer dereference
        [signal SIGSEGV: segmentation violation ...]
        \`\`\`

        A **panic** is Go stopping the program because something happened that must never happen. It looks frightening, but it is the most helpful crash report you will ever get: it says **what** went wrong and **exactly where**, line by line. Learning to read it is the single biggest debugging skill in Go.` },

    { kind: 'metaphor', title: 'The breadcrumb trail',
      body: `A **stack trace** is like the trail of receipts in your pocket after a bad shopping trip, with the most recent on top.

        - **Top receipt**: the shop where it all went wrong (the function that panicked).
        - **Below it**: the shop that sent you there, and the one before that, back to where you left home (\`main\`).

        You do not read every receipt. You start at the top and walk down until you reach **the first shop you chose yourself**, meaning the first line in *your* code rather than the standard library or a dependency. That is usually where the bug lives, or where a bad value was handed on.` },

    { kind: 'code', title: 'Reading a real panic',
      body: 'This is the full trace from the crashing worker. Tap the highlighted lines.',
      code: { lang: 'text', src: `
        panic: runtime error: invalid memory address or nil pointer dereference
        [signal SIGSEGV: segmentation violation code=0x1 addr=0x0 pc=0x6b1f3a]

        goroutine 41 [running]:
        notifications/internal/sms.(*Sender).Send(0x0, {0xc000124000, 0xd})
                /app/internal/sms/sender.go:57 +0x3a
        notifications/internal/reminders.(*Job).Run(0xc0001a2000, {...})
                /app/internal/reminders/job.go:112 +0x1c5
        main.main.func2()
                /app/cmd/worker/main.go:64 +0x45
        created by main.main in goroutine 1
                /app/cmd/worker/main.go:61 +0x2f1
        exit status 2`,
        notes: {
          1: '**What** went wrong: something tried to use a nil pointer.',
          4: '**Which goroutine** panicked. A panic in any goroutine kills the whole program.',
          5: 'The top frame: `Send`, a method on `*Sender`. The first argument is the receiver, and it is `0x0`: **the `*Sender` itself is nil**.',
          6: 'File and line: `sender.go:57`. The `+0x3a` is an offset in machine code; ignore it.',
          8: 'Who called it: `job.go:112`. The bug is probably here or earlier: why did `Job` hold a nil `Sender`?',
          11: '`created by`: where this goroutine was started. Handy when the trace is from a background worker.',
          13: 'Exit status 2 is what an unrecovered panic produces. The platform sees a crash and restarts it: the crash loop.'
        } } },

    { kind: 'compare', title: 'The panics you will meet most',
      body: 'Most production panics are one of these. The message tells you which.',
      cols: ['Usual cause', 'Fix'],
      rows: [
        ['`assignment to entry in nil map`', '`var m map[K]V` declared but never made', '`m := make(map[K]V)`, or make it in the constructor'],
        ['`invalid memory address or nil pointer dereference`', 'A pointer, interface or struct field never set; often after an ignored error', 'Handle the error; set dependencies in a constructor'],
        ['`index out of range [2] with length 2`', 'Assuming a slice is longer than it is, e.g. after `strings.Split`', 'Check `len` first'],
        ['`slice bounds out of range [:10] with capacity 4`', 'Slicing past the end, like `s[:10]` on a short string', 'Clamp with `min(10, len(s))`'],
        ['`interface conversion: interface {} is string, not int`', 'An unchecked type assertion `v.(int)`', 'Use `n, ok := v.(int)`']
      ] },

    { kind: 'code', title: 'Where nil pointers really come from',
      body: 'The panic line is where the nil was *used*. The bug is usually where it was *created*.',
      code: { lang: 'go', src: `
        func NewJob(cfg Config, db *sql.DB) *Job {
            j := &Job{db: db}
            if cfg.SMSEnabled {
                j.sender = sms.NewSender(cfg.SMSKey)
            }
            return j // sender is nil when SMS is disabled!
        }

        func (j *Job) Run(ctx context.Context) error {
            patient, _ := j.lookup(ctx, id) // error ignored
            return j.sender.Send(patient.Phone, msg)
        }`,
        notes: {
          3: 'A conditional dependency: in staging someone set `SMS_ENABLED=false`, so `sender` stayed nil. Better: always set it, using a fake or no-op sender when disabled.',
          10: 'Second trap: if `lookup` fails, `patient` may be nil, and the ignored error was the explanation. `patient.Phone` would panic next.',
          11: 'Line 112 in the trace. The crash happens here, but neither bug is on this line.'
        } } },

    { kind: 'steps', title: 'A calm routine for any crash',
      body: 'Do the same steps every time, and resist "fixing" before you understand.',
      steps: [
        { title: 'Read the first line', body: 'Which kind of panic? Nil pointer, nil map, index out of range…' },
        { title: 'Find the first frame in your code', body: 'Walk down from the top until the path is your repository, not the standard library or a dependency.' },
        { title: 'Ask where the bad value came from', body: 'Not "how do I stop this line panicking" but "why was this nil, or this short?" Follow it backwards.' },
        { title: 'Reproduce it in a test', body: 'Write a failing test with the same input. Now you can try ideas in seconds instead of deploys.' },
        { title: 'Fix the cause, keep the test', body: 'The test proves the fix and stops it coming back.' }
      ] },

    { kind: 'code', title: 'Delve: pause the program and look inside',
      body: '**Delve** (`dlv`) is Go’s debugger. Editors like VS Code and GoLand use it under the hood when you click "Debug".',
      code: { lang: 'sh', src: `
        go install github.com/go-delve/delve/cmd/dlv@latest
        dlv debug ./cmd/worker           # build and start under the debugger
        (dlv) break internal/reminders/job.go:110
        (dlv) condition 1 id == "p_81c"  # only stop for this patient
        (dlv) continue                   # run until a breakpoint
        (dlv) print j.sender             # nil? there's your answer
        (dlv) locals                     # every local variable
        (dlv) next                       # run one line, stepping over calls
        (dlv) step                       # step into the call
        (dlv) stack                      # the current stack trace`,
        notes: {
          3: 'A **breakpoint** stops the program when it reaches this line, with everything still in memory.',
          4: 'A **conditional breakpoint** only stops when the expression is true. Essential when a loop runs ten thousand times.',
          6: '`print` (or `p`) shows any variable or expression, including struct fields.',
          8: '`next` runs the current line and stops on the next. `step` goes *into* a function call instead.'
        } } },

    { kind: 'code', title: 'Debugging a failing test',
      body: 'Most debugging at work happens in tests, not in a running service.',
      code: { lang: 'sh', src: `
        go test ./internal/reminders -run 'TestRun/sms_disabled' -v
        go test ./internal/reminders -run TestRun -count=1 -v
        go test ./... -race
        go test ./internal/reminders -run TestRun -failfast

        dlv test ./internal/reminders -- -test.run 'TestRun/sms_disabled'`,
        notes: {
          1: '`-run` takes a regular expression; `/` selects a **subtest** of a table-driven test. `-v` prints each test name and your `t.Log` output.',
          2: '`-count=1` skips the test cache, so the test really runs again.',
          3: '`-race` turns on the race detector. Bugs that only appear "sometimes" are often data races.',
          6: '`dlv test` runs the tests under Delve. Flags after `--` go to the test binary, which spells them `-test.run`.'
        } },
      note: 'Inside a test, `t.Logf("patient=%+v", p)` prints only when the test fails (or with `-v`), so it is safe to leave useful logs in.' },

    { kind: 'code', title: 'Logs and errors that carry context',
      body: 'The best debugging happens before the bug: errors and logs that already say *which* thing failed.',
      code: { lang: 'go', src: `
        log := j.logger.With("job_id", j.id, "patient_id", id)

        patient, err := j.lookup(ctx, id)
        if err != nil {
            return fmt.Errorf("lookup patient %s: %w", id, err)
        }
        if err := j.sender.Send(ctx, patient.Phone, msg); err != nil {
            log.ErrorContext(ctx, "send reminder failed", "err", err)
            return fmt.Errorf("send reminder: %w", err)
        }
        log.Info("reminder sent")`,
        notes: {
          1: '`logger.With` returns a logger that adds these fields to **every** line it writes. No more "which job was that?"',
          5: 'Each layer adds what it was doing. The final error reads like a sentence: `send reminder: sms: provider timeout`.',
          8: '`ErrorContext` passes the context to the log handler, which some setups use to add a request or trace ID.'
        } },
      note: 'Log an error **or** return it, not both at every level, or one failure shows up five times in the logs.' },

    { kind: 'pitfall', title: 'Fixes that hide the bug',
      body: `- **The nil check plaster.** \`if j.sender == nil { return nil }\` stops the panic and silently stops sending reminders. Find out why it was nil.
        - **\`recover\` everywhere.** Recovering in business code turns crashes into wrong answers. Recover at the edge (HTTP middleware) and let the trace be logged.
        - **Ignored errors.** \`x, _ := f()\` is where most nil pointers are born. Handle the error.
        - **"It works in the debugger."** Pausing changes timing, so races can vanish. Use \`-race\` for those.
        - **Leftover \`fmt.Println("HERE 2")\`.** Fine while hunting; delete before the PR, or turn it into a proper \`slog\` line.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`go panic assignment to entry in nil map\` (paste the exact first line of any panic)
        - \`go read stack trace goroutine created by\`
        - \`delve conditional breakpoint\`
        - \`dlv test run single subtest\`
        - \`go test -run subtest regex -count=1\`
        - \`go slog logger.With attributes\`

        Read the **Delve documentation** (its command reference lists every command) and the **\`testing\`** and **\`log/slog\`** package docs on pkg.go.dev. The go.dev docs also have a guide to debugging Go code with your editor.` }
  ],

  activities: [
    { type: 'mcq', after: 2, q: 'A trace’s top frame is `orders.(*Notifier).Notify(0x0, {...})`. What does the `0x0` tell you?',
      options: ['The `*Notifier` receiver itself is nil', 'The function returned zero errors', 'The panic happened on line zero of the file', 'The first argument after the receiver was empty'],
      answer: 0,
      why: [null, 'Traces show arguments, not return values.', 'Line numbers appear on the next line, after the file path.', 'For a method, the first value shown is the receiver.'],
      explain: 'For methods, the receiver is shown as the first argument. `0x0` is a nil pointer, so someone called `Notify` on a `Notifier` that was never created.' },

    { type: 'spot', after: 2, prompt: 'Tap the line that points to the first frame in **your** code (the service lives in `/app`).',
      code: { lang: 'text', src: `
        panic: runtime error: index out of range [1] with length 1
        goroutine 12 [running]:
        strings.(*Builder).WriteString(...)
                /usr/local/go/src/strings/builder.go:108
        addresslookup/internal/postcode.Normalise({0xc0000160a8, 0x6})
                /app/internal/postcode/normalise.go:23 +0x1d4
        addresslookup/internal/api.(*Handler).lookup(...)
                /app/internal/api/handler.go:41 +0x88` },
      lines: [5, 6],
      explain: 'The `strings` frame is the standard library (path under `/usr/local/go`). The first frame from your repository is `postcode.Normalise` at `normalise.go:23`: start there.' },

    { type: 'bucket', prompt: 'Which kind of panic will each line cause when it goes wrong?', buckets: ['Nil map', 'Nil pointer', 'Index out of range'],
      items: [['`var counts map[string]int; counts["a"]++`', 0], ['`parts := strings.Split(s, ":"); port := parts[1]`', 2], ['`var cfg *Config; fmt.Println(cfg.Port)`', 1], ['`user, _ := find(id); user.Email`, when `find` failed', 1], ['`first := items[0]` on an empty slice', 2], ['`seen := map[string]bool(nil); seen[k] = true`', 0]],
      explain: 'Writing to a map that was never made panics. Reading a field through a nil pointer panics. Indexing past the end of a slice panics. Note that *reading* a nil map is fine: it just returns the zero value.' },

    { type: 'cloze', code: true, prompt: 'Fix both crashes.',
      text: `
        func countByHost(urls []string) map[string]int {
            counts := {{make}}(map[string]int)
            for _, u := range urls {
                parts := strings.SplitN(u, "/", 4)
                if {{len}}(parts) < 3 {
                    continue
                }
                counts[parts[2]]++
            }
            return counts
        }`,
      distractors: ['new', 'cap', 'append', 'nil'],
      explain: '`make` creates a usable map (a nil map panics on write). Checking `len(parts)` before indexing `parts[2]` avoids index out of range for strings without enough slashes.' },

    { type: 'order', prompt: 'Order the debugging routine.',
      items: ['Read the panic’s first line', 'Find the first stack frame in your own code', 'Work out where the bad value came from', 'Reproduce it with a failing test', 'Fix the cause and keep the test'],
      explain: 'Understand, locate, explain, reproduce, fix. Jumping straight to a fix usually means patching the symptom on the panicking line.' },

    { type: 'match', prompt: 'Match each Delve command to what it does.',
      pairs: [['`break file.go:42`', 'Stop when execution reaches that line'], ['`continue`', 'Run until the next breakpoint'], ['`next`', 'Run one line, stepping over calls'], ['`step`', 'Go into the function being called'], ['`print x`', 'Show the value of a variable'], ['`stack`', 'Show how you got here']] },

    { type: 'short', q: 'Which `go test` flag runs only tests whose names match a pattern, such as `TestRun/sms_disabled`?', accept: ['-run', 'run'], hint: 'A three-letter verb with a dash.',
      explain: '`-run` takes a regular expression; a `/` separates the parent test from a subtest name.' },

    { type: 'ab', q: 'The worker panics because `j.sender` is nil when SMS is disabled. Which fix would a reviewer approve?',
      a: { lang: 'go', label: 'Guard', src: `
        func (j *Job) Run(ctx context.Context) error {
            if j.sender == nil {
                return nil
            }
            return j.sender.Send(ctx, phone, msg)
        }` },
      b: { lang: 'go', label: 'Always set it', src: `
        func NewJob(cfg Config) *Job {
            var s Sender = sms.NoopSender{}
            if cfg.SMSEnabled {
                s = sms.NewSender(cfg.SMSKey)
            }
            return &Job{sender: s}
        }` },
      answer: 'b',
      explain: 'Setting the dependency in the constructor means `Job` can never be half-built, and "disabled" becomes an explicit, logged choice (a no-op sender). The guard silently skips reminders and leaves every other method open to the same nil.' },

    { type: 'scenario', title: 'The crash-looping reminder worker', intro: '`reminder-worker` has restarted 14 times in an hour. Patients are not getting appointment reminders. You are on call.',
      meters: { 'reminders sent': 30, 'confidence in the fix': 40 },
      steps: [
        { text: 'The logs show the panic from earlier in the lesson. Where do you look first?',
          choices: [
            { label: '`sender.go:57`, then `job.go:112`, asking why `Sender` was nil', score: 2, effects: { 'confidence in the fix': 20 }, feedback: 'You read the receiver `0x0`, so you know the Sender itself is nil, and you go to where the Job was built.' },
            { label: 'The bottom of the trace, `main.go:61`', score: 1, effects: { 'confidence in the fix': 5 }, feedback: 'That is where the goroutine started: useful context, but the problem is near the top.' },
            { label: 'Restart the worker by hand to see if it clears', score: 0, effects: { 'reminders sent': -10 }, feedback: 'It is already restarting itself every few minutes. The trace has the answer.' }
          ] },
        { text: 'You find that a config change this morning set `SMS_ENABLED=false` in production by mistake, and `NewJob` leaves `sender` nil in that case. What do you do right now?',
          choices: [
            { label: 'Revert the config change to stop the bleeding, then fix the code properly in a PR', score: 2, effects: { 'reminders sent': 40, 'confidence in the fix': 10 }, feedback: 'Mitigate first, fix second. Reminders flow again within minutes, and the code fix gets a proper review.' },
            { label: 'Hot-fix: add `if j.sender == nil { return nil }` and deploy', score: 0, effects: { 'reminders sent': -10 }, feedback: 'The crash stops, and so do all reminders, silently. Worse than a crash: nobody is alerted.' },
            { label: 'Write the full code fix and test before touching anything', score: 1, effects: { 'confidence in the fix': 15, 'reminders sent': -10 }, feedback: 'A good fix, but patients miss reminders for the hour it takes. A config revert was available immediately.' }
          ] },
        { text: 'For the code fix, how do you prove it works?',
          choices: [
            { label: 'A table-driven test with an `sms_disabled` case that runs a job and asserts no panic and a logged skip', score: 2, effects: { 'confidence in the fix': 25 }, feedback: 'You reproduced the exact crash in a test, saw it fail, then pass. It can never silently come back.' },
            { label: 'Run it under Delve once and watch it work', score: 1, effects: { 'confidence in the fix': 5 }, feedback: 'Useful for understanding, but it proves nothing for the next person who changes `NewJob`.' }
          ] }
      ],
      outro: 'Read the trace, follow the bad value back to where it was born, stop the bleeding, then fix the cause with a test.' }
  ],

  flashcards: [
    { q: 'How do you read a Go stack trace?', a: 'First line: what kind of panic. Then frames, most recent first: walk down to the first frame in your own code and look at its file and line.' },
    { q: 'What causes `assignment to entry in nil map`?', a: 'Writing to a map that was declared but never created with `make` (or a literal).' },
    { q: 'In a trace, what does a method’s first argument `0x0` mean?', a: 'The receiver is a nil pointer: the method was called on something never created.' },
    { q: 'What is a conditional breakpoint?', a: 'A Delve breakpoint that only pauses when an expression is true, e.g. `condition 1 id == "p_81c"`.' },
    { q: 'How do you run one subtest, uncached, with output?', a: '`go test ./pkg -run "TestName/subtest" -count=1 -v`.' },
    { q: 'Why add fields with `logger.With`?', a: 'Every later log line from that logger carries them (job ID, patient ID), so you can tell which thing failed.' }
  ],

  glossary: [
    { term: 'Stack trace', def: 'The list of function calls that were active when a program crashed, most recent first, with a file and line for each.', like: 'Receipts in your pocket, newest on top, showing every shop you visited.', aka: ['stack trace (Go)', 'traceback', 'goroutine dump'] },
    { term: 'Stack frame', def: 'One entry in a stack trace: a function that was running, plus the file and line it had reached.', aka: ['frame'] },
    { term: 'Nil pointer dereference', def: 'Using a pointer (or interface) that points at nothing, for example reading a field through it. In Go this panics.', like: 'Following directions to an address that was never filled in.', aka: ['nil pointer', 'SIGSEGV'] },
    { term: 'Index out of range', def: 'A panic when code reads or writes a slice or array position that does not exist, such as `s[3]` on a slice of length 3.' },
    { term: 'Delve', def: 'The standard debugger for Go, run as `dlv`, and used by editors behind their Debug buttons.', aka: ['dlv'] },
    { term: 'Breakpoint', def: 'A marker telling a debugger to pause the program when it reaches a particular line, so you can inspect variables.', like: 'A pause button that presses itself at a chosen moment.', aka: ['conditional breakpoint'] },
    { term: 'Crash loop', def: 'When a service crashes on start or soon after, is restarted by the platform, and crashes again, over and over.', aka: ['crashloop', 'CrashLoopBackOff'] }
  ],

  takeaways: [
    'Read a panic top-down: kind of panic, then the first frame in your code.',
    'The panic line is where the nil was used; the bug is where it was born.',
    'Reproduce with a failing test (`-run`, `-count=1`, `-race`); use Delve to look inside.',
    'Errors wrapped with context and logs with fields make tomorrow’s debugging easy.'
  ],

  links: [
    { label: 'runtime/debug package documentation', url: 'https://pkg.go.dev/runtime/debug' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('go-profiling', {
  eli5: 'Before making Go code faster, you measure where the time and memory actually go with a profiler, change the one thing that matters, and prove the improvement with a benchmark run before and after.',

  cards: [
    { kind: 'concept', title: 'A performance ticket with no obvious cause',
      body: `\`\`\`text
        JH-2520  address-lookup is slow at peak
        Type: Performance    Service: address-lookup (Go)
        p99 latency went from ~80ms to ~900ms after the
        new postcode data was loaded. CPU at 90%.
        AC: p99 back under 150ms at current traffic.
        Notes: please profile before changing anything.
        \`\`\`

        **p99** is the 99th [[percentile]]: 99 in every 100 requests are faster than this. **Latency** is how long one request takes.

        Your instinct says "the database is slow" or "add caching". The tech note is wiser: *profile first*. Developers are famously bad at guessing where time goes. Go ships with tools that **show** you.` },

    { kind: 'metaphor', title: 'The slow restaurant',
      body: `A restaurant’s orders are taking 40 minutes. The owner could hire another chef, buy a bigger oven, or redecorate.

        Or they could stand in the kitchen with a stopwatch for one evening and write down where each minute goes. Perhaps every order waits 25 minutes because one person is hand-grating all the cheese.

        A **profiler** is that stopwatch. It samples what your program is doing many times a second and adds it up. The fix is then usually small and obvious: buy a cheese grater, not a new kitchen.` },

    { kind: 'code', title: 'Turning on pprof in a service',
      body: 'Go’s built-in profiler is **pprof**. One import exposes it over HTTP. Keep it on a private port.',
      code: { lang: 'go', src: `
        import _ "net/http/pprof"

        func main() {
            // ... build the real server on :8080 with its own mux ...

            go func() {
                // DefaultServeMux now has /debug/pprof/ handlers.
                log.Println(http.ListenAndServe("localhost:6060", nil))
            }()
        }`,
        notes: {
          1: 'A blank import: the package registers its handlers on `http.DefaultServeMux` as a side effect.',
          4: 'Your public API uses its **own** `ServeMux`, so the profiling endpoints are not on it.',
          8: '`localhost` only, on a separate port. Profiles reveal internals and can cost CPU: **never** expose them to the internet. Reach them through a tunnel or port-forward.'
        } } },

    { kind: 'code', title: 'Collecting and reading a profile',
      body: 'Grab a profile while the service is under realistic load, then explore it.',
      code: { lang: 'sh', src: `
        # 30 seconds of CPU samples, opened in a browser UI
        go tool pprof -http=:8081 \\
          "http://localhost:6060/debug/pprof/profile?seconds=30"

        # memory: what is allocated (heap), right now
        go tool pprof -http=:8081 http://localhost:6060/debug/pprof/heap

        # or profile a benchmark instead of a live service
        go test -bench=Lookup -cpuprofile cpu.out -memprofile mem.out
        go tool pprof -http=:8081 cpu.out

        # in the text UI: top functions, then annotated source
        (pprof) top 10
        (pprof) list Normalise`,
        notes: {
          3: 'The **CPU profile**: where time is spent. It samples the running goroutines about a hundred times a second for the duration.',
          6: 'The **heap profile**: which lines allocated the memory still in use. Switch to `alloc_space` in the UI to see all allocations, including short-lived ones.',
          9: 'Profiling a benchmark is easier to repeat and needs no running service.',
          13: '`top` lists the functions using the most. `flat` is time in the function itself; `cum` includes everything it calls.',
          14: '`list` shows the source of a function with the cost next to each line.'
        } } },

    { kind: 'code', title: 'Reading a flame graph',
      body: `pprof’s web UI has a **flame graph** view. Each box is a function; **width is its share of the time**; boxes sit on top of the function that called them. Here is a simplified one from JH-2520:

        Look for **wide boxes near the top**: functions doing a lot of work themselves.`,
      code: { lang: 'text', src: `
        [ regexp.compile 55% ][ ]
        [ regexp.MustCompile 56% ][ strings.. ]
        [ postcode.Normalise 62%             ][ json.Marshal 25% ][ db 9% ]
        [ api.(*Handler).lookup 100%                                       ]`,
        notes: {
          1: 'The top of this tower: compiling a regular expression takes **over half** of all CPU time.',
          3: '`Normalise` is wide, and most of its width is the regexp compile above it. That is where to look.',
          4: 'The bottom row is the entry point, so it is 100% wide. Width matters; left-to-right order and colour mean nothing.'
        } } },

    { kind: 'code', title: 'The fix the profile pointed at',
      body: 'The flame graph says: stop compiling the same pattern on every request.',
      code: { lang: 'go', src: `
        // Before: compiled on every call (the 55%).
        func Normalise(s string) string {
            re := regexp.MustCompile(\`[^A-Z0-9]\`)
            return re.ReplaceAllString(strings.ToUpper(s), "")
        }

        // After: compiled once, when the package loads.
        var nonAlnum = regexp.MustCompile(\`[^A-Z0-9]\`)

        func Normalise(s string) string {
            return nonAlnum.ReplaceAllString(strings.ToUpper(s), "")
        }`,
        notes: {
          3: 'Compiling a pattern is far more work than using one. Inside a hot function, it runs thousands of times a second.',
          8: 'A package-level `var` is initialised once. A compiled `*regexp.Regexp` is safe to use from many goroutines.'
        } },
      note: 'Notice what we did **not** do: add a cache, rewrite the database layer or reach for a faster library. One line, chosen by evidence.' },

    { kind: 'concept', title: 'Allocations and escape analysis, in plain English',
      body: `Go puts values in two places:

        - The **stack**: scratch space for one function call. Free to use, cleaned up instantly when the function returns.
        - The **heap**: for values that must outlive the call. Every heap **allocation** costs a little, and the [[garbage collector|Garbage collection]] has to find and free it later.

        The compiler decides which, using **escape analysis**: if a value might be used after the function returns (you return a pointer to it, store it somewhere long-lived, or hand it to an \`any\`), it "escapes" to the heap. You can ask it:

        \`\`\`sh
        go build -gcflags=-m ./internal/postcode
        # ./normalise.go:14:6: moved to heap: buf
        \`\`\`

        Do not chase every escape. Look at allocations only when the **memory profile** shows a hot spot.` },

    { kind: 'code', title: 'Fewer copies: strings.Builder and pre-sizing',
      body: 'Strings in Go are immutable, so `+=` in a loop builds a brand-new string every time.',
      code: { lang: 'go', src: `
        // Slow: each += copies everything so far. Quadratic work.
        func joinSlow(lines []string) string {
            out := ""
            for _, l := range lines {
                out += l + "\\n"
            }
            return out
        }

        // Fast: one growing buffer.
        func joinFast(lines []string) string {
            var b strings.Builder
            for _, l := range lines {
                b.WriteString(l)
                b.WriteByte('\\n')
            }
            return b.String()
        }

        // Pre-size slices when you know the length.
        ids := make([]string, 0, len(rows))`,
        notes: {
          5: 'With 10,000 lines, this copies the growing string 10,000 times.',
          12: 'The zero value of `strings.Builder` is ready to use. `b.Grow(n)` can reserve space up front if you know roughly how big it gets.',
          21: 'Length 0, capacity `len(rows)`: `append` never has to reallocate and copy. For simple joins, `strings.Join` does all this for you.'
        } } },

    { kind: 'code', title: 'Benchmarks before and after',
      body: 'A benchmark proves the change helped, and by how much. Run it on the old code, save the output, then run it on the new.',
      code: { lang: 'go', src: `
        func BenchmarkNormalise(b *testing.B) {
            b.ReportAllocs()
            for i := 0; i < b.N; i++ {
                sink = Normalise("sw1a 1aa")
            }
        }

        var sink string

        // $ go test -bench=Normalise -benchmem -count=10 > old.txt
        // ... make the change ...
        // $ go test -bench=Normalise -benchmem -count=10 > new.txt
        // $ benchstat old.txt new.txt`,
        notes: {
          2: '`ReportAllocs` (or the `-benchmem` flag) adds **allocs/op** and **B/op**: how many heap allocations and bytes each call costs.',
          3: 'The framework picks `b.N` so the loop runs long enough to time reliably.',
          4: 'Storing the result in a package-level `sink` stops the compiler from deciding the call is pointless and removing it.',
          10: '`-count=10` repeats the run so you can see the noise. One run proves nothing.',
          13: '`benchstat` (from `golang.org/x/perf`) compares the two files and tells you whether the difference is real or noise.'
        } } },

    { kind: 'pitfall', title: 'Optimising without evidence',
      body: `- **Guessing.** The slow part is rarely where you expect. Profile first, every time.
        - **Micro-tuning cold code.** Making a function that is 2% of the profile twice as fast saves 1%. Spend effort where the flame graph is wide.
        - **Clever over clear.** An unreadable "optimisation" that saves nanoseconds in a request that waits 40ms for the database is a net loss.
        - **One noisy benchmark run.** Laptops throttle and background apps steal CPU. Repeat with \`-count\` and compare with \`benchstat\`.
        - **Profiling an idle service.** A profile with no load shows nothing useful. Profile under realistic traffic, or a benchmark that mimics it.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`go pprof net/http/pprof cpu profile\`
        - \`go tool pprof flame graph -http\`
        - \`go heap profile alloc_space vs inuse_space\`
        - \`go escape analysis gcflags -m\`
        - \`go strings.Builder vs string concatenation\`
        - \`benchstat compare benchmarks\`

        Read the **\`runtime/pprof\`** and **\`net/http/pprof\`** package docs on pkg.go.dev, the **\`testing\`** docs on benchmarks, and the **diagnostics** guide in the docs at go.dev. The \`log-analyser\` project in \`go-practice\` is a good place to try a before-and-after benchmark.` }
  ],

  activities: [
    { type: 'mcq', after: 4, q: 'In a flame graph, what does the **width** of a box tell you?',
      options: ['Its share of sampled time, callees included', 'How many lines of code the function contains', 'The order in which the functions were called', 'How much memory the function allocated'],
      answer: 0,
      why: [null, 'Code size is not measured at all.', 'Left-to-right position is not time order; boxes are usually sorted by name.', 'A CPU flame graph shows time. A memory profile can be drawn the same way, but then it would say so.'],
      explain: 'Width is proportion of samples. Wide boxes near the top are functions doing a lot of work themselves; that is where to look first.' },

    { type: 'estimate', after: 4, q: 'A function is 3% of the CPU flame graph. If you made it infinitely fast, roughly what percentage of total CPU time would you save at most?', answer: 3, unit: '%', tolerance: 2, min: 0.1, max: 100,
      explain: 'At most 3%: you can only save the time that function uses. This is [[Amdahl’s law]] in everyday form, and why you optimise the wide boxes first.' },

    { type: 'order', prompt: 'Put a performance fix in the right order.',
      items: ['Reproduce the slowness under realistic load', 'Capture a CPU or memory profile', 'Find the wide boxes and form a hypothesis', 'Write a benchmark and save the baseline', 'Make one change', 'Re-run the benchmark and compare with benchstat'],
      explain: 'Measure, explain, baseline, change one thing, measure again. Without the baseline you cannot prove the change helped; with several changes at once you cannot tell which one did.' },

    { type: 'spot', prompt: 'A profile shows this handler spending most of its time in `regexp.compile`. Tap the line.',
      code: { lang: 'go', src: `
        func (h *Handler) validatePhone(w http.ResponseWriter, r *http.Request) {
            phone := r.URL.Query().Get("phone")
            ok := regexp.MustCompile(\`^\\+44\\d{10}$\`).MatchString(phone)
            if !ok {
                writeError(w, http.StatusBadRequest, "invalid phone")
                return
            }
            writeJSON(w, http.StatusOK, map[string]bool{"valid": true})
        }` },
      lines: [3],
      explain: 'The pattern is compiled on every request. Move it to a package-level `var phoneRE = regexp.MustCompile(...)`, compiled once and safe to share between goroutines.' },

    { type: 'ab', q: 'This builds a CSV export of 50,000 rows. Which version allocates far less?',
      a: { lang: 'go', label: 'Builder', src: `
        var b strings.Builder
        for _, r := range rows {
            b.WriteString(r.ID)
            b.WriteByte(',')
            b.WriteString(r.Postcode)
            b.WriteByte('\\n')
        }
        return b.String()` },
      b: { lang: 'go', label: 'Concatenation', src: `
        out := ""
        for _, r := range rows {
            out += r.ID + "," + r.Postcode + "\\n"
        }
        return out` },
      answer: 'a',
      explain: 'Strings are immutable, so each `+=` allocates a new string and copies everything built so far: the work grows with the square of the row count. `strings.Builder` appends into one growing buffer.' },

    { type: 'bucket', prompt: 'Will the compiler usually put this value on the heap, or can it stay on the stack?', buckets: ['Escapes to the heap', 'Can stay on the stack'],
      items: [['`return &Address{...}` from a constructor', 0], ['A loop counter `i` used only inside the function', 1], ['A local captured by a goroutine started with `go func() {...}()`', 0], ['A small local struct passed by value and never referenced later', 1], ['A value stored in a package-level map that outlives the call', 0]],
      explain: 'If something might use the value after the function returns (a returned pointer, a goroutine, a long-lived map), it must live on the heap. Purely local values can stay on the stack. When in doubt, `go build -gcflags=-m` tells you.' },

    { type: 'short', q: 'Which `go test` flag adds allocations per operation (`allocs/op`) and bytes per operation to benchmark output?', accept: ['-benchmem', 'benchmem'], hint: 'bench + mem',
      explain: '`-benchmem` (or `b.ReportAllocs()` in the benchmark) adds `B/op` and `allocs/op`, which is how you check an allocation fix worked.' },

    { type: 'cloze', code: true, prompt: 'Complete the benchmark.',
      text: `
        func {{BenchmarkLookup}}(b *testing.B) {
            b.{{ReportAllocs}}()
            for i := 0; i < b.{{N}}; i++ {
                sink = lookup("SW1A 1AA")
            }
        }`,
      distractors: ['TestLookup', 'ResetTimer', 'Count', 'Run'],
      explain: 'Benchmarks are named `BenchmarkXxx` and take `*testing.B`. `ReportAllocs` adds allocation counts, and the loop runs `b.N` times, a number the framework chooses.' },

    { type: 'scenario', title: 'JH-2520: the slow address lookup', intro: 'You picked up the performance ticket from the start of the lesson. The tech note says *profile before changing anything*.',
      meters: { 'p99 latency': 20, 'team trust': 60 },
      steps: [
        { text: 'A teammate suggests adding a Redis cache in front of the lookup "because caching always helps". What do you do?',
          choices: [
            { label: 'Capture a 30-second CPU profile from a staging instance under load first', score: 2, effects: { 'team trust': 10 }, feedback: 'Evidence first. The flame graph shows 55% of CPU in `regexp.compile` inside `Normalise`.' },
            { label: 'Add the cache; it is a well-known fix', score: 0, effects: { 'team trust': -15, 'p99 latency': 5 }, feedback: 'A week of work, new infrastructure to run, and every cache miss is still slow because `Normalise` still recompiles a regexp on every call.' },
            { label: 'Double the number of instances', score: 1, effects: { 'p99 latency': 20, 'team trust': -5 }, feedback: 'It buys time and costs money, but the waste is still there and grows with traffic.' }
          ] },
        { text: 'The profile points at `Normalise`. Before you change it, what do you write?',
          choices: [
            { label: 'A `BenchmarkNormalise`, run with `-benchmem -count=10`, saved to `old.txt`', score: 2, effects: { 'team trust': 15 }, feedback: 'Now you have a baseline. Whatever you change, you can prove the difference.' },
            { label: 'Nothing; the fix is obvious', score: 1, effects: { 'team trust': -5 }, feedback: 'It is obvious here, but your PR will say "faster" without a number, and nobody can check.' }
          ] },
        { text: 'You moved the regexp to a package-level `var`. `benchstat` shows a big drop in time and allocations per call. What goes in the PR?',
          choices: [
            { label: 'The flame graph screenshot, the benchstat comparison, and a note to re-check p99 after deploy', score: 2, effects: { 'p99 latency': 70, 'team trust': 20 }, feedback: 'Reviewers can see why, what and how much. After deploy, p99 drops back under the target and you close the ticket with the graph.' },
            { label: 'Also rewrite `json.Marshal` calls with a faster library while you are there', score: 0, effects: { 'team trust': -15, 'p99 latency': 40 }, feedback: 'Unprofiled, unrequested and harder to review. Keep the PR to the change the evidence supports.' },
            { label: 'Just the one-line change', score: 1, effects: { 'p99 latency': 70 }, feedback: 'It works, but the evidence that justifies it lives only on your laptop.' }
          ] }
      ],
      outro: 'Profile, baseline, change one thing, compare. The fix is usually small once you know where to look.' }
  ],

  flashcards: [
    { q: 'How do you expose pprof in a Go service?', a: '`import _ "net/http/pprof"` and serve `http.DefaultServeMux` on a private address such as `localhost:6060`. Never on the public port.' },
    { q: 'How do you open a CPU profile in a browser?', a: '`go tool pprof -http=:8081 "http://localhost:6060/debug/pprof/profile?seconds=30"`, then choose the flame graph view.' },
    { q: 'What does width mean in a flame graph?', a: 'The share of sampled time spent in that function (including what it calls). Look for wide boxes near the top.' },
    { q: 'What is escape analysis?', a: 'The compiler working out whether a value can stay on the cheap stack or must go on the heap because it may outlive the function. See it with `go build -gcflags=-m`.' },
    { q: 'Why use `strings.Builder` instead of `+=` in a loop?', a: '`+=` copies the whole string every time (quadratic work); a Builder appends into one growing buffer.' },
    { q: 'How do you prove a performance change helped?', a: 'Run the benchmark with `-benchmem -count=10` before and after, and compare the two outputs with `benchstat`.' }
  ],

  glossary: [
    { term: 'pprof', def: 'Go’s built-in profiler and its viewer (`go tool pprof`), which show where a program spends CPU time and memory.', like: 'A stopwatch held over every station in the kitchen.', aka: ['go tool pprof', 'net/http/pprof'] },
    { term: 'CPU profile', def: 'A record of where a program spent processor time, built by sampling what it is doing many times a second.' },
    { term: 'Heap profile', def: 'A record of which code allocated memory on the heap, either still in use or allocated in total.', aka: ['memory profile'] },
    { term: 'Flame graph', def: 'A chart of a profile where each box is a function, its width is its share of the time, and boxes stack on top of their callers.', like: 'A city skyline where the widest buildings are where the money goes.' },
    { term: 'Allocation (Go)', def: 'Reserving memory on the heap for a value. Each one costs a little now and adds garbage-collector work later.', aka: ['heap allocation', 'allocs/op'] },
    { term: 'Escape analysis', def: 'The Go compiler’s check for whether a value may outlive its function; if so it "escapes" to the heap, otherwise it can stay on the stack.', aka: ['escapes to heap'] },
    { term: 'strings.Builder', def: 'A standard-library type for building a string piece by piece in one growing buffer, avoiding repeated copying.' },
    { term: 'benchstat', def: 'A tool from the Go team that compares two sets of benchmark results and reports whether differences are statistically meaningful.' }
  ],

  takeaways: [
    'Profile before you optimise: pprof shows where the time and memory really go.',
    'In a flame graph, wide boxes near the top are the work to look at.',
    'Fewer allocations and copies: compile once, `strings.Builder`, pre-sized slices.',
    'Prove it: benchmark before and after with `-benchmem -count` and `benchstat`.'
  ],

  links: [
    { label: 'runtime/pprof package documentation', url: 'https://pkg.go.dev/runtime/pprof' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('go-idioms', {
  eli5: 'Idiomatic Go is code written the way experienced Go developers expect: plain names, short functions that deal with problems first, every error handled, and types that work without setting up.',

  cards: [
    { kind: 'concept', title: 'Seven review comments, all "small"',
      body: `Your PR works and the tests pass. A senior Go developer still leaves seven comments:

        \`\`\`text
        links/service.go
         12  links.LinkService stutters. links.Service?
         18  receiver "this": use a short name, e.g. s
         25  GetOwner() -> Owner(); Go doesn't use Get
         31  userId -> userID
         40  err is ignored here
         44  nesting is 4 deep; early return?
         52  exported func needs a doc comment
        \`\`\`

        None of these is a bug. All of them are about **idiomatic Go**: the shared habits that make any Go codebase feel familiar to any Go developer. Learn the checklist once and these comments stop appearing.` },

    { kind: 'metaphor', title: 'Speaking like a local',
      body: `You can speak grammatically correct English and still sound like a phrasebook: "I would like to purchase one coffee of the large size." Everyone understands, but it takes them a moment, and it marks you out.

        Go is the same. Java-style getters, \`this\` receivers and deep nesting all compile. But Go readers spend their days in code that *doesn’t* look like that, so yours makes them stop and translate.

        Idioms are not about taste. They are about **reading speed** for everyone who comes after you, which on a team is most of the cost of code.` },

    { kind: 'compare', title: 'Naming, the Go way',
      body: 'Go names are short where the scope is small, descriptive where it is large, and always `MixedCaps`.',
      cols: ['Not this', 'This'],
      rows: [
        ['Getters', '`GetOwner()`', '`Owner()` (setter: `SetOwner`)'],
        ['Initialisms', '`userId`, `parseUrl`, `HttpClient`', '`userID`, `parseURL`, `HTTPClient`'],
        ['Receivers', '`func (this *Store)`', '`func (s *Store)`, the same letter everywhere'],
        ['Short scopes', '`for index, request := range requests`', '`for i, r := range reqs`'],
        ['Packages', '`util`, `common`, `link_utils`', '`links`, `postcode`: short, lower case, says what'],
        ['Errors', '`NotFoundErr`, `"Not found."`', '`ErrNotFound`, `"link not found"` (lower case, no full stop)'],
        ['One-method interfaces', '`IReader`, `ReaderInterface`', '`Reader`, `Notifier`: the verb plus -er']
      ] },

    { kind: 'code', title: 'No stuttering',
      body: 'Callers always see the package name in front of yours. Do not repeat it.',
      code: { lang: 'go', src: `
        package links

        // Stutters at the call site: links.LinkService, links.NewLinkService
        type LinkService struct{ /* ... */ }
        func NewLinkService() *LinkService { /* ... */ }

        // Reads cleanly: links.Service, links.New
        type Service struct{ /* ... */ }
        func New(store Store) *Service { /* ... */ }

        // The standard library does the same:
        // http.Server, not http.HTTPServer
        // bytes.Buffer, not bytes.ByteBuffer`,
        notes: {
          4: 'Inside the package it looks fine. The problem appears in every *other* file: `links.LinkService`.',
          9: 'When a package has one main type, `New` is the natural constructor name: `links.New(store)`.',
          12: 'If the standard library does it, it is a safe idiom to copy.'
        } } },

    { kind: 'code', title: 'Happy path on the left: early returns',
      body: 'Deal with each problem as soon as you find it and `return`. The successful path then reads straight down the left margin.',
      code: { lang: 'go', src: `
        func (s *Service) Redirect(ctx context.Context, code string) (string, error) {
            if code == "" {
                return "", ErrInvalidCode
            }
            link, err := s.store.Get(ctx, code)
            if err != nil {
                return "", fmt.Errorf("redirect %q: %w", code, err)
            }
            if link.Expired(s.now()) {
                return "", ErrExpired
            }
            return link.URL, nil
        }`,
        notes: {
          2: 'A [[guard clause]]: the odd case handled first and dismissed.',
          6: 'Errors are checked **right after** the call that produced them, every time.',
          12: 'The last line is the success. No `else` anywhere: after a `return` you do not need one.'
        } },
      note: 'If a function needs scrolling or has nesting more than two or three deep, it probably wants splitting into smaller, well-named functions.' },

    { kind: 'code', title: 'Errors are handled, not ignored',
      body: 'In Go, errors are ordinary values. Every one gets a decision: handle it, or wrap it and return it.',
      code: { lang: 'go', src: `
        n, _ := strconv.Atoi(r.URL.Query().Get("limit")) // ✗ silent 0

        n, err := strconv.Atoi(raw)                       // ✓
        if err != nil {
            return fmt.Errorf("parse limit %q: %w", raw, err)
        }

        if err := s.audit.Record(ctx, ev); err != nil {   // ✓ deliberate
            s.log.Warn("audit write failed", "err", err)  // best effort
        }

        defer f.Close() // fine for files you only read`,
        notes: {
          1: 'The blank identifier throws the error away. A bad `limit` silently becomes 0, which might mean "return nothing" or "return everything".',
          5: 'Wrap with `%w` and add what you were doing, so callers can still use `errors.Is` and logs read like a story.',
          8: 'Sometimes carrying on **is** the right handling. Then say so: log it and leave a comment, so the next reader knows it was a choice.',
          12: 'Ignoring the error from closing a file you only read is a widely accepted exception. For files you write, check it: that is when buffered data is flushed.'
        } } },

    { kind: 'code', title: 'Make the zero value useful',
      body: 'A Go type is nicest when `var x T` is ready to use, with no constructor needed.',
      code: { lang: 'go', src: `
        var mu sync.Mutex      // an unlocked mutex, ready to use
        var buf bytes.Buffer   // an empty buffer, ready to write
        var sb strings.Builder // ready
        var ids []string       // nil slice: append works fine
        ids = append(ids, "a")

        var seen map[string]bool // nil map: reading works, writing PANICS

        // Designing your own:
        type Counter struct {
            mu sync.Mutex
            m  map[string]int
        }

        func (c *Counter) Inc(key string) {
            c.mu.Lock()
            defer c.mu.Unlock()
            if c.m == nil {
                c.m = make(map[string]int) // lazily made
            }
            c.m[key]++
        }`,
        notes: {
          1: 'The standard library is designed this way on purpose. Embed a `sync.Mutex` in a struct and it just works.',
          4: 'Appending to a nil slice allocates as needed. Return `nil` rather than an empty slice unless JSON output needs `[]`.',
          7: 'Maps are the big exception. A nil map can be read (you get the zero value) but writing panics.',
          18: 'The fix inside the type: create the map on first use, so `var c Counter` is ready.'
        } } },

    { kind: 'code', title: 'Doc comments on everything exported',
      body: 'Anything starting with a capital letter is part of your package’s public face, and `go doc` and pkg.go.dev show its comment.',
      code: { lang: 'go', src: `
        // Package links creates and resolves short links for
        // appointment reminders.
        package links

        // ErrExpired is returned when a link's expiry time has passed.
        var ErrExpired = errors.New("link expired")

        // Redirect returns the destination URL for code. It returns
        // ErrNotFound for unknown codes and ErrExpired for old ones.
        func (s *Service) Redirect(ctx context.Context, code string) (string, error)`,
        notes: {
          1: 'A **package comment** starts with "Package links" and says what the package is for.',
          5: 'Doc comments are full sentences that **start with the name** being documented.',
          8: 'Say what callers need: what it returns, and which errors they should check for. Not how it works inside.'
        } },
      note: 'Inside functions, comment **why**, not **what**. `// retry once: the provider drops the first call after idle` earns its place; `// increment i` does not.' },

    { kind: 'concept', title: 'The Go proverbs, in plain English',
      body: `The **Go proverbs** are a short list of sayings from one of Go’s creators. Reviewers quote them. A few you will hear:

        - *Clear is better than clever.* Boring, obvious code wins.
        - *Errors are values.* Handle them with ordinary code, not as afterthoughts.
        - *Make the zero value useful.* See the last card.
        - *The bigger the interface, the weaker the abstraction.* Prefer one- or two-method interfaces.
        - *A little copying is better than a little dependency.* Do not import a library for one small function.
        - *Don’t communicate by sharing memory; share memory by communicating.* Prefer passing data over channels to locking shared state, where it fits.
        - *\`interface{}\` says nothing.* An \`any\` parameter tells the reader nothing about what is allowed.` },

    { kind: 'tip', title: 'A reviewer’s checklist you can run yourself',
      body: `Before you ask for review, read your diff once against this list:

        1. \`make check\` is green (fmt, vet, lint, tests, vuln).
        2. Names: no stutter, no \`Get\`, initialisms in capitals, short receivers.
        3. Every error checked, wrapped with context, handled once.
        4. Happy path on the left; no \`else\` after \`return\`; functions fit on a screen.
        5. Zero values usable; maps made before writing.
        6. Exported names have doc comments; comments say *why*.
        7. Small interfaces, defined where they are used; \`context.Context\` first parameter where needed.
        8. No unexplained \`//nolint\`, no leftover debug prints.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`go code review comments\` (the Go wiki page every Go team quotes)
        - \`effective go getters naming\`
        - \`go package names stutter\`
        - \`go doc comments\`
        - \`go proverbs\`
        - \`go make the zero value useful\`

        Read **Effective Go** and **Go Doc Comments** in the docs at go.dev, and the **Go Code Review Comments** page on the Go wiki. When in doubt, look at how the standard library does it: open the source from pkg.go.dev.` }
  ],

  activities: [
    { type: 'match', after: 2, prompt: 'Match each name to its idiomatic Go version.',
      pairs: [['`GetEmail()`', '`Email()`'], ['`patientId`', '`patientID`'], ['`func (self *Repo)`', '`func (r *Repo)`'], ['`package string_utils`', '`package textfmt` (says what it does)'], ['`NotFoundError` (a sentinel var)', '`ErrNotFound`'], ['`type ISender interface`', '`type Sender interface`']] },

    { type: 'short', after: 3, q: 'Package `postcode` has a type called `PostcodeValidator`. What should the type be renamed to so callers do not see a stutter?', accept: ['Validator', 'postcode.Validator'], hint: 'Callers write postcode.____',
      explain: 'Callers write `postcode.Validator`; the package name already says "postcode". The same rule gives us `http.Server` and `bytes.Buffer`.' },

    { type: 'ab', after: 4, q: 'Which version would a Go reviewer prefer?',
      a: { lang: 'go', label: 'Nested', src: `
        func (s *Service) Cancel(ctx context.Context, id string) error {
            if id != "" {
                appt, err := s.store.Get(ctx, id)
                if err == nil {
                    if !appt.Started(s.now()) {
                        return s.store.Delete(ctx, id)
                    } else {
                        return ErrAlreadyStarted
                    }
                } else {
                    return err
                }
            }
            return ErrInvalidID
        }` },
      b: { lang: 'go', label: 'Early returns', src: `
        func (s *Service) Cancel(ctx context.Context, id string) error {
            if id == "" {
                return ErrInvalidID
            }
            appt, err := s.store.Get(ctx, id)
            if err != nil {
                return fmt.Errorf("cancel %s: %w", id, err)
            }
            if appt.Started(s.now()) {
                return ErrAlreadyStarted
            }
            return s.store.Delete(ctx, id)
        }` },
      answer: 'b',
      explain: 'Each problem is dealt with and dismissed as soon as it appears, so the success path reads straight down with no `else`. The early-return version also wraps the error with context.' },

    { type: 'spot', prompt: 'A reviewer leaves one comment: "this will bite us". Tap the line.',
      code: { lang: 'go', src: `
        func (h *Handler) list(w http.ResponseWriter, r *http.Request) {
            limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
            links, err := h.svc.List(r.Context(), limit)
            if err != nil {
                writeError(w, http.StatusInternalServerError, "internal error")
                return
            }
            writeJSON(w, http.StatusOK, links)
        }` },
      lines: [2],
      explain: 'The parse error is thrown away, so `?limit=ten` or a missing limit silently becomes 0, which may mean "no results" or "no limit" depending on the store. Check the error, apply a default for missing, and return 400 for garbage.' },

    { type: 'bucket', prompt: 'Is the zero value (`var x T`) ready to use, or does it need setting up first?', buckets: ['Ready to use', 'Needs setting up'],
      items: [['`sync.Mutex`', 0], ['`bytes.Buffer`', 0], ['`strings.Builder`', 0], ['A nil `[]string` you `append` to', 0], ['A `map[string]int` you write to', 1], ['A `*sql.DB` field on a struct', 1], ['A `chan int` you send on', 1]],
      explain: 'Mutexes, buffers, builders and nil slices are designed to work from zero. Maps and channels must be made with `make` (a nil channel blocks for ever), and pointer dependencies must be set, ideally in a constructor.' },

    { type: 'tf', statement: 'Logging an error *and* returning it at every level is good practice, because more logs make debugging easier.', answer: false,
      explain: 'Handle each error once. If every layer logs and returns, one failure appears five times in the logs with no clear story. Wrap with context and return; log once, at the top (often the HTTP handler or middleware).' },

    { type: 'cloze', code: true, prompt: 'Add an idiomatic sentinel error and doc comment.',
      text: `
        // {{ErrSlotTaken}} is returned when the appointment slot
        // has already been booked by another patient.
        var ErrSlotTaken = errors.New("{{slot already taken}}")

        // {{Book}} reserves slot for patient. It returns ErrSlotTaken
        // if someone else got there first.
        func Book(ctx context.Context, slot, patient string) error`,
      distractors: ['SlotTakenError', 'Slot already taken.', 'This function', 'BookSlot'],
      explain: 'Sentinel errors are named `ErrXxx`; error strings are lower case with no full stop (they often end up mid-sentence after wrapping); doc comments start with the name they document.' },

    { type: 'mcq', q: 'A teammate wants to add a third-party module just for its 10-line `Contains` helper for slices. Which Go proverb fits the reply best?',
      options: ['A little copying is better than a little dependency', 'Clear is better than clever', 'Make the zero value useful', 'The bigger the interface, the weaker the abstraction'],
      answer: 0,
      why: [null, 'True in general, but the question is about adding a dependency.', 'Nothing here is about zero values.', 'There is no interface involved.'],
      explain: 'Every dependency is code you must update, audit (govulncheck) and trust. For a few lines, copy them. Here you would not even need to: the standard `slices` package already has `slices.Contains`.' },

    { type: 'scenario', title: 'Reviewing a new starter’s PR', intro: 'Six months on, you are the one reviewing. A new starter’s first PR adds `reminders.ReminderService` with getters, a `this` receiver, an ignored error and no doc comments. It works and the tests pass.',
      meters: { 'code health': 50, 'their confidence': 60 },
      steps: [
        { text: 'How do you approach the review?',
          choices: [
            { label: 'Comment on the one real risk (the ignored error) as blocking, and group the style points as "nits" with links to Effective Go', score: 2, effects: { 'code health': 15, 'their confidence': 10 }, feedback: 'Separating "must fix" from "nice to fix" tells them what matters, and the links teach the why, not just the what.' },
            { label: 'Leave fifteen separate comments, one per issue', score: 1, effects: { 'code health': 10, 'their confidence': -20 }, feedback: 'All correct, but a wall of red on a first PR is demoralising, and the important one gets lost.' },
            { label: 'Approve it; style does not matter if it works', score: 0, effects: { 'code health': -20 }, feedback: 'The ignored error is a real bug waiting to happen, and the next person copies these patterns.' }
          ] },
        { text: 'They reply: "Why does `ReminderService` matter? It is clearer to me." What do you say?',
          choices: [
            { label: 'Callers write `reminders.ReminderService`, so the word appears twice; `reminders.Service` reads the same with less noise, like `http.Server`', score: 2, effects: { 'their confidence': 15, 'code health': 5 }, feedback: 'You explained the reason from the caller’s point of view and gave a standard-library example. That sticks.' },
            { label: '"That’s just the Go way."', score: 0, effects: { 'their confidence': -15 }, feedback: 'Rules without reasons feel arbitrary, and they will not be able to apply the idea to the next case.' },
            { label: 'Let it go; it is only a name', score: 1, effects: { 'code health': -5 }, feedback: 'Picking battles is fine, but this one is cheap to fix now and spreads to every call site later.' }
          ] },
        { text: 'The same style points keep coming up across the team’s PRs. What would help most?',
          choices: [
            { label: 'Propose enabling a few linters (e.g. errcheck, and revive’s naming rules) in `.golangci.yml`, agreed with the team', score: 2, effects: { 'code health': 20, 'their confidence': 10 }, feedback: 'Let the robots make the boring comments, so human reviews focus on design. As a team decision, not a surprise in someone’s PR.' },
            { label: 'Write a long wiki page of rules', score: 1, effects: { 'code health': 5 }, feedback: 'Helpful as a reference, but nobody reads it before their first PR. Automation catches it every time.' }
          ] }
      ],
      outro: 'Good Go review: block on real risks, explain idioms from the reader’s point of view, and automate whatever a linter can catch.' }
  ],

  flashcards: [
    { q: 'What is "stutter" in Go naming?', a: 'Repeating the package name in an exported name, like `links.LinkService`. Prefer `links.Service`.' },
    { q: 'How should a getter for field `owner` be named in Go?', a: '`Owner()`, without `Get`. The setter, if needed, is `SetOwner`.' },
    { q: 'How are initialisms written in Go names?', a: 'All capitals or all lower case together: `userID`, `ServeHTTP`, `parseURL`, never `userId` or `Http`.' },
    { q: 'What does "make the zero value useful" mean?', a: 'Design types so `var x T` works without a constructor, like `sync.Mutex`, `bytes.Buffer` and `strings.Builder`.' },
    { q: 'How must a doc comment start?', a: 'With the name it documents, as a full sentence: `// Redirect returns the destination URL for code.`' },
    { q: 'What is the rule for handling an error?', a: 'Check it immediately; then either handle it (and say why) or wrap it with context using `%w` and return it. Log it only once.' }
  ],

  glossary: [
    { term: 'Idiomatic Go', def: 'Go written the way the language’s designers and community expect, so any Go developer can read it quickly.', like: 'Speaking like a local instead of from a phrasebook.', aka: ['Go idioms'] },
    { term: 'Stutter (Go naming)', def: 'Repeating the package name in an exported identifier, such as `links.LinkService`, which callers read as a repetition.', aka: ['stuttering name'] },
    { term: 'Initialism', def: 'A name made of initials, such as ID, URL or HTTP. Go keeps their letters in one case: `userID`, `ServeHTTP`.' },
    { term: 'Receiver name', def: 'The variable name for the value a method is called on, such as `s` in `func (s *Service)`. In Go it is short and consistent, never `this` or `self`.' },
    { term: 'Zero value', def: 'The value a Go variable has before you assign anything: `0`, `""`, `false`, `nil`, or a struct of those.', like: 'A new notebook: blank, but you can start writing straight away.' },
    { term: 'Sentinel error', def: 'A package-level error variable, such as `ErrNotFound`, that callers compare against with `errors.Is`.' },
    { term: 'Doc comment', def: 'A comment directly before an exported name (or the package clause) that starts with that name and is shown by `go doc` and pkg.go.dev.', aka: ['package comment'] },
    { term: 'Go proverbs', def: 'A short list of sayings that sum up Go’s design values, such as "clear is better than clever" and "errors are values".' }
  ],

  takeaways: [
    'Names: short, `MixedCaps`, `userID`, no `Get`, no stutter, short receivers.',
    'Happy path on the left: handle each problem early and return.',
    'Every error checked, wrapped with `%w` and context, handled once.',
    'Useful zero values, doc comments on exported names, and clear over clever.'
  ],

  links: [
    { label: 'Effective Go', url: 'https://go.dev/doc/effective_go' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.boss('go-tooling', {
  title: 'The Gopher Who Reads Every Diff',
  intro: 'Your PR is up, CI has opinions, production has a panic and the p99 is creeping up. Beat the reviewer gopher by reading tool output, traces and profiles, and writing Go the way Go teams expect.',
  questions: [
    { type: 'bucket', prompt: 'Which tool would catch this first?', buckets: ['`gofmt`/`goimports`', '`go vet`', '`golangci-lint`', '`govulncheck`'],
      items: [['Braces and spacing that differ from the standard layout', 0], ['An unused import that stops the build', 0], ['`log.Printf("%d", name)` where name is a string', 1], ['A method with a value receiver copying a `sync.Mutex`', 1], ['An ignored error from `rows.Close()`', 2], ['A known security hole in a JSON library you call', 3]],
      explain: 'Formatters handle layout and imports; vet catches high-confidence suspicious code; linters such as errcheck go further; govulncheck checks known vulnerabilities against what you call.' },

    { type: 'spot', prompt: 'Which line of this trace should you open first?',
      code: { lang: 'text', src: `
        panic: assignment to entry in nil map
        goroutine 7 [running]:
        orders/internal/pricing.(*Rules).Apply(0xc000010030, ...)
                /app/internal/pricing/rules.go:31 +0x6e
        orders/internal/api.(*Handler).quote(...)
                /app/internal/api/quote.go:58 +0x1a2
        net/http.HandlerFunc.ServeHTTP(...)
                /usr/local/go/src/net/http/server.go:2171` },
      lines: [3, 4],
      explain: 'The top frame is already in your code: `rules.go:31` in `(*Rules).Apply`. A map field there was never made. The `net/http` frame lower down is the standard library calling your handler.' },

    { type: 'mcq', q: 'Your profile shows `json.Marshal` at 4% of CPU and `regexp.compile` at 50%. The p99 target is far away. What do you work on first?',
      options: ['Stop recompiling the regexp on every call', 'Switch to a faster JSON library', 'Add more instances and leave the code', 'Rewrite the whole handler for speed'],
      answer: 0,
      why: [null, 'At most a 4% saving, plus a new dependency.', 'That pays for the waste rather than removing it.', 'Unfocused; the profile already told you where half the time goes.'],
      explain: 'Optimise the wide box. Removing a 50% cost can roughly halve CPU; perfecting a 4% cost saves at most 4%.' },

    { type: 'order', prompt: 'Order the work on a performance ticket.',
      items: ['Reproduce under realistic load', 'Capture a profile', 'Write a benchmark and save the baseline', 'Make one change', 'Compare before and after with benchstat'],
      explain: 'Measure, then baseline, then change, then prove. Skipping the baseline leaves you with "it feels faster".' },

    { type: 'match', prompt: 'Match the command to its job.',
      pairs: [['`go mod tidy`', 'Sync go.mod with your imports'], ['`dlv test ./pkg`', 'Run tests under the debugger'], ['`go test -run X -count=1`', 'Re-run one test, skipping the cache'], ['`go build -gcflags=-m`', 'Show what escapes to the heap'], ['`go tool pprof -http=:8081 cpu.out`', 'Explore a profile in the browser'], ['`gofmt -l .`', 'List files that need formatting']] },

    { type: 'ab', q: 'Which `Counter` is idiomatic?',
      a: { lang: 'go', label: 'Value receiver', src: `
        type Counter struct {
            mu sync.Mutex
            n  int
        }

        func (this Counter) Inc() {
            this.mu.Lock()
            this.n++
            this.mu.Unlock()
        }` },
      b: { lang: 'go', label: 'Pointer receiver', src: `
        type Counter struct {
            mu sync.Mutex
            n  int
        }

        func (c *Counter) Inc() {
            c.mu.Lock()
            defer c.mu.Unlock()
            c.n++
        }` },
      answer: 'b',
      explain: 'The pointer receiver changes the real counter and locks the real mutex (vet’s copylocks check flags the value-receiver version), uses a short receiver name instead of `this`, and `defer` keeps the unlock safe if the body grows.' },

    { type: 'tf', statement: 'Reading from a nil map returns the zero value, but writing to it panics.', answer: true,
      explain: 'A nil map behaves like an empty map for reads and `len`, but any assignment panics with "assignment to entry in nil map". Create it with `make` first.' },

    { type: 'tf', statement: 'If `go test` passes, `go vet` has nothing useful left to report.', answer: false,
      explain: '`go test` runs only a small subset of vet checks. Full `go vet ./...` finds more, such as copied locks, and many of its findings are bugs your tests simply did not exercise.' },

    { type: 'multi', q: 'Which of these would an experienced Go reviewer flag?',
      options: ['`func (s *Store) GetPatient(id string)`', '`var ErrNotFound = errors.New("not found")`', '`n, _ := strconv.Atoi(raw)` in a handler', '`package util`', '`for i, r := range reqs`'],
      answers: [0, 2, 3],
      explain: 'Drop the `Get` prefix, never silently drop a parse error, and give packages names that say what they hold. A sentinel `ErrNotFound` and short loop variables are idiomatic.' },

    { type: 'cloze', code: true, prompt: 'Complete the benchmark so it reports allocations and cannot be optimised away.',
      text: `
        var sink string

        func BenchmarkJoin(b *{{testing.B}}) {
            b.ReportAllocs()
            for i := 0; i < b.{{N}}; i++ {
                {{sink}} = join(lines)
            }
        }`,
      distractors: ['testing.T', 'Count', '_'],
      explain: 'Benchmarks take `*testing.B`, loop `b.N` times, and store results in a package-level variable so the compiler cannot drop the call. Assigning to `_` would allow it.' },

    { type: 'short', q: 'Which command reports only the known vulnerabilities your Go code can actually reach?', accept: ['govulncheck', 'govulncheck ./...'], hint: 'go + vuln + check',
      explain: '`govulncheck ./...` uses the Go vulnerability database and call-graph analysis, so you can prioritise what affects you.' },

    { type: 'estimate', q: 'A loop builds a string with `+=` from 1,000 pieces of 10 bytes each. Roughly how many bytes in total get copied along the way?', answer: 5000000, unit: 'bytes', tolerance: 4, min: 1000, max: 1e10,
      explain: 'Each `+=` copies everything so far: 10 + 20 + … + 10,000 bytes, about 5 million in total (it grows with the square of the count). A `strings.Builder` copies roughly the final 10,000 bytes plus some growth.' }
  ]
});

KS.sheet('go-tooling', {
  title: 'Go Tooling & Performance: cheat sheet',
  sections: [
    { title: 'Everyday checks',
      md: `| Command | Does |
        |---|---|
        | \`gofmt -l .\` / \`-w\` | List / fix formatting |
        | \`goimports -w .\` | Format + fix imports |
        | \`go vet ./...\` | Legal but suspicious code |
        | \`golangci-lint run ./...\` | Many linters (errcheck, staticcheck…) |
        | \`go mod tidy\` | Sync go.mod/go.sum |
        | \`govulncheck ./...\` | Known vulns you call |
        | \`go test -race ./...\` | Tests + race detector |

        Wrap in \`make check\`; CI runs the same. \`//nolint\` only with a reason.` },

    { title: 'Reading a panic',
      md: `1. First line = kind: nil map, nil pointer, index out of range, interface conversion.
        2. Frames go **newest first**; find the first one under **your** repo path.
        3. Method receiver \`0x0\` = called on a nil pointer.
        4. \`created by\` = where the goroutine started.
        5. Ask where the bad value was **born**; reproduce in a test.

        Fixes: \`make(map…)\`; set dependencies in constructors; check \`len\`; \`v, ok := x.(T)\`; never \`x, _ := f()\`.` },

    { title: 'Debugging',
      md: `| Delve | Does |
        |---|---|
        | \`dlv debug ./cmd/api\` | Run under debugger |
        | \`dlv test ./pkg -- -test.run X\` | Debug a test |
        | \`break file.go:42\` / \`condition 1 expr\` | (Conditional) breakpoint |
        | \`continue\` / \`next\` / \`step\` | Run / over / into |
        | \`print x\` / \`locals\` / \`stack\` | Inspect |

        Tests: \`-run 'TestX/sub' -count=1 -v -failfast\`. Logs: \`logger.With("id", id)\`, wrap errors with \`%w\`, log once.` },

    { title: 'Profiling',
      md: `- \`import _ "net/http/pprof"\` + \`localhost:6060\` only
        - CPU: \`go tool pprof -http=:8081 ".../debug/pprof/profile?seconds=30"\`
        - Memory: \`/debug/pprof/heap\` (\`inuse_space\` vs \`alloc_space\`)
        - Benchmarks: \`-cpuprofile\`, \`-memprofile\`
        - Text UI: \`top\`, \`list Func\`; \`flat\` = itself, \`cum\` = with callees
        - Flame graph: **width = share of time**; look at wide boxes near the top
        - Escapes: \`go build -gcflags=-m\`` },

    { title: 'Performance habits',
      md: `- Profile before optimising; change one thing at a time
        - Compile regexps once (package-level \`var\`)
        - \`strings.Builder\` / \`strings.Join\`, not \`+=\` in loops
        - \`make([]T, 0, n)\` when you know the size
        - Benchmarks: \`b.ReportAllocs()\`, loop \`b.N\`, store in a \`sink\`
        - \`-benchmem -count=10\` before and after, compare with \`benchstat\`
        - A 3% function can save at most 3%` },

    { title: 'Idiomatic Go checklist',
      md: `- \`Owner()\` not \`GetOwner()\`; \`userID\`, \`ServeHTTP\`; receivers \`s\`, not \`this\`
        - No stutter: \`links.Service\`, \`links.New\`
        - Packages: short, lower case, no \`util\`
        - \`ErrXxx\` sentinels; error strings lower case, no full stop
        - Early returns; no \`else\` after \`return\`
        - Every error: handle or wrap with \`%w\`; log once
        - Useful zero values; \`make\` maps
        - Doc comments start with the name; comments say why
        - Clear over clever; small interfaces; a little copying over a little dependency` }
  ]
});

