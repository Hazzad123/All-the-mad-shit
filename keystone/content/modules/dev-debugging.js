// Keystone — On the Job → Debugging
// Lessons: dbg-method, dbg-errors, dbg-tools, dbg-production

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('dbg-method', {
  eli5: 'Debugging is detective work: make the bug happen on purpose, shrink it down, guess one cause at a time, and test each guess until only the truth is left.',

  cards: [
    { kind: 'concept', title: 'The ticket that makes your stomach drop',
      body: `It’s Tuesday morning at Juniper Health. This lands in your queue:

        \`\`\`text
        BUG-2231  Some users get "Something went wrong" when
                  saving their address
        Reporter: Support   Priority: High   Service: accounts-api
        "A few patients have reported it since last week.
         Can't reproduce on my phone."
        \`\`\`

        The urge is to open the code and start changing things that look suspicious. Resist it. Experienced developers aren’t faster because they guess better. They’re faster because they follow the **same calm loop every time**, and the loop stops them wandering. This lesson is that loop.` },

    { kind: 'metaphor', title: 'Be the doctor, not the panicking relative',
      body: `A good GP doesn’t hear "I feel ill" and prescribe antibiotics. They ask *when it started*, take your temperature, run one test, and rule things out one at a time. Only then do they treat.

        Debugging is the same job:

        - **Symptoms** are the bug report and the error message.
        - **Examination** is reproducing it yourself.
        - **Diagnosis** is a hypothesis you can test.
        - **Treatment** is the fix, *plus* a test so it can’t come back.

        A panicking relative, by contrast, tries five remedies at once and never learns which one worked. That’s shotgun debugging, and we’ll come back to it.` },

    { kind: 'steps', title: 'The debugging loop',
      body: 'Tap through each step. You’ll go round the middle of the loop several times on a hard bug.',
      steps: [
        { title: '1. Reproduce', body: 'Make the bug happen **on purpose**, on your machine or in a test environment. If you can’t make it happen, you can’t prove you fixed it.' },
        { title: '2. Shrink', body: 'Cut away everything that isn’t needed to trigger it: other inputs, other services, other steps. Smaller problems have fewer hiding places.' },
        { title: '3. Hypothesise', body: 'Write down **one** specific, testable guess: "It fails when the postcode is lowercase."' },
        { title: '4. Test, changing one thing', body: 'Design a check that would prove the guess wrong. Change one thing only, then look.' },
        { title: '5. Record and repeat', body: 'Note what you tried and what happened. Wrong guess? That’s progress: one suspect eliminated. Back to step 3.' },
        { title: '6. Fix and lock it in', body: 'Fix the cause, not the symptom, and keep the reproduction as a test so the bug can never quietly return.' }
      ] },

    { kind: 'example', title: 'Reproduce first: turn the report into a test',
      body: `Ask Support for the **steps to reproduce**: which user, what they typed, what time. Then find that request in the logs. Say it shows the patient typed \`sw1a 1aa\` in lowercase. Now write a test that fails the same way. In Go that’s a function in a \`_test.go\` file. Tap the lines.`,
      code: { lang: 'go', src: `
        func TestNormalisePostcode_Lowercase(t *testing.T) {
        	got, err := NormalisePostcode("sw1a 1aa")
        	if err != nil {
        		t.Fatalf("unexpected error: %v", err)
        	}
        	if got != "SW1A 1AA" {
        		t.Errorf("got %q, want %q", got, "SW1A 1AA")
        	}
        }`,
        notes: {
          1: 'Go runs any function named `TestXxx(t *testing.T)` in a `_test.go` file when you type `go test ./...`. The name says exactly which case it covers.',
          2: 'The **exact input** from the bug report. Not "some postcode", the one that broke.',
          4: '`t.Fatalf` fails the test and stops it. If this line fires, you’ve reproduced the bug.',
          7: '`%q` prints the value in quotes, so stray spaces show up.'
        } },
      note: 'A failing test is the gold standard of reproduction: anyone can run it, and it turns green when you’re done.' },

    { kind: 'concept', title: 'Shrink the problem until it can’t hide',
      body: `"Saving an address fails for some users" has a thousand possible causes. "\`NormalisePostcode\` errors on lowercase input" has about three.

        Ways to shrink:

        - **Halve the input.** Does it fail with just the postcode? Just the first line?
        - **Remove layers.** Call the function directly instead of going through the app, the gateway and the handler.
        - **Remove variety.** One user, one request, one goroutine (a Go lightweight thread), no cache.

        Stop when removing anything else makes the bug vanish. What’s left is a **minimal reproduction**, and very often the cause is staring at you from it.` },

    { kind: 'pitfall', title: 'Shotgun debugging: five changes, zero answers',
      body: `It’s 4pm, you’re tired, and you change the timeout, bump a library version, add a retry *and* rewrite the parser. The bug goes away. Hooray?

        Not really. You don’t know **which** change fixed it, whether the others broke something else, or whether the bug just went quiet because it’s intermittent.

        The rules:

        - **One hypothesis at a time.** Write it down before you touch anything.
        - **One change at a time.** Then look at the result.
        - **Undo changes that didn’t help.** Leftover "might as well" edits are how new bugs are born.

        It feels slower. It is almost always faster.` },

    { kind: 'compare', title: 'The usual suspects',
      body: 'Most bugs that look mysterious turn out to be one of these. Check them early, especially when "the code hasn’t changed".',
      cols: ['Smells like…', 'Check first'],
      rows: [
        ['**Config**', 'Works in staging, fails in production', 'Environment variables, secrets, feature flags'],
        ['**Data**', 'Fails for *some* users only', 'The exact record: nulls, odd characters, old formats'],
        ['**Time**', 'Fails at midnight, month-end, or after a clock change', 'Time zones, expiry, daylight saving, timeouts'],
        ['**Concurrency**', 'Fails sometimes, under load, never in a debugger', 'Two requests touching the same thing at once'],
        ['**Versions**', 'Broke after a deploy or upgrade nobody linked to it', 'Library, Go, database or API versions that changed']
      ] },

    { kind: 'example', title: 'Keep a debugging log',
      body: 'A few timestamped lines in a scratch file or the ticket. It stops you repeating checks, helps you explain the bug later, and makes handing over painless.',
      code: { lang: 'text', src: `
        10:05 Repro: PUT /v1/me/address with "sw1a 1aa" -> 500
        10:12 Uppercase "SW1A 1AA" -> 200. Case matters.
        10:20 H1: regex only allows A-Z. Checked: yes, no a-z.
        10:24 Unit test TestNormalisePostcode_Lowercase fails. Good.
        10:31 Fix: strings.ToUpper before match. Test passes.
        10:40 Why "since last week"? Mobile v3.2 stopped
              uppercasing input. Ask mobile team.`,
        notes: {
          1: 'Start with the reproduction, in exact terms.',
          3: '**H1** = hypothesis 1. Write the guess *and* how you checked it.',
          6: 'The last line is gold: it answers "why now?", which the ticket asked and the fix alone doesn’t.'
        } } },

    { kind: 'tip', title: 'Know when to step away',
      body: `If you’ve been going round in circles for an hour, the problem is often you, not the code. Tiredness makes you re-check the same thing and skip the obvious.

        - **Explain it out loud** to a colleague or a rubber duck. Halfway through the sentence "and this value is definitely set because…" you often realise it isn’t.
        - **Take a real break.** A walk or a night’s sleep regularly solves what three more hours couldn’t.
        - **Ask for help with your log in hand.** "Here’s what I’ve ruled out" gets a far better answer than "it’s broken".`,
      note: 'A common team rule: stuck for 30–60 minutes with no new information? Ask.' },

    { kind: 'tip', title: 'What to search for',
      body: `When a bug won’t reproduce or keeps moving, these searches find the classic advice:

        - \`minimal reproducible example\`
        - \`how to debug intermittent bug\`
        - \`go test run single test -run flag\`
        - \`rubber duck debugging\`
        - \`daylight saving time bug\`

        Read: the \`testing\` package docs on pkg.go.dev (how tests and \`-run\` work), and the "How to Write Go Code" page in the Go documentation.` }
  ],

  activities: [
    { type: 'order', after: 2, prompt: 'Put the debugging loop in order.',
      items: ['Reproduce the bug on purpose', 'Shrink it to the smallest case', 'Write down one hypothesis', 'Change one thing and observe', 'Record the result', 'Fix the cause and keep the test'],
      explain: 'Reproduction comes first because every later step needs a way to see the bug. The middle three repeat until a hypothesis survives; the fix comes last, with the reproduction kept as a test.' },

    { type: 'tf', after: 4, statement: 'Once you’ve shrunk a bug to a minimal reproduction, the cause is often obvious from what’s left.', answer: true,
      explain: 'That’s the point of shrinking. When removing anything else makes the bug vanish, the few remaining ingredients are your suspects, and there are far fewer of them.' },

    { type: 'mcq', after: 6, q: 'Same commit, same code. Password reset emails send fine in staging but fail in production. Which suspect do you check first?',
      options: ['Config: environment variables and secrets differ between the two', 'Concurrency: production has two requests at once', 'Data: one user has an odd email address', 'Time: production runs in a different time zone'],
      answer: 0,
      why: [null, 'Possible, but "fails in production and never in staging, same code" points at what *differs* between environments first.', 'That would fail for some users, not for everyone in production.', 'Rarely the first suspect for sending email; config is far more common.'],
      explain: 'When the code is identical, the difference must be in what surrounds it. Environment variables, secrets and flags are the most common thing that differs between environments.' },

    { type: 'bucket', prompt: 'Sort each clue into the suspect it points to.',
      buckets: ['Config', 'Data', 'Time', 'Concurrency'],
      items: [
        ['Only fails for patients registered before 2019', 1],
        ['Started failing at exactly 00:00 on the 1st of the month', 2],
        ['Works locally; production has a different `DB_HOST`', 0],
        ['Two taps on "Book" sometimes create two appointments', 3],
        ['A name with an apostrophe (O’Brien) breaks the export', 1],
        ['Fails only when 50+ requests arrive in the same second', 3],
        ['Feature flag `new-checkout` is on in prod but off in staging', 0],
        ['Reminder texts go out an hour late since the clocks changed', 2]
      ],
      explain: 'Ask what the failing cases have in common: a group of records (data), a moment (time), an environment (config) or simultaneous activity (concurrency).' },

    { type: 'spot', prompt: 'One line in this debugging log breaks the "one change at a time" rule. Tap it.',
      code: { lang: 'text', src: `
        14:02 Repro: POST /v1/bookings twice quickly -> 2 rows
        14:10 H1: no unique constraint on (patient, slot)
        14:15 Checked schema: confirmed, no constraint
        14:30 Added constraint, a retry, a mutex and new SDK
        14:45 Can't reproduce any more. Fixed?` },
      lines: [4],
      explain: 'Four changes at once. Now nobody knows which one fixed it, and the "fixed?" on the next line shows it: the bug may just have gone quiet. Add the constraint alone, re-run the reproduction, then decide about the rest.' },

    { type: 'cloze', text: 'Cut a bug down to a {{minimal reproduction}}, then test one {{hypothesis}} at a time. If you’ve been stuck for an hour with no new information, {{step away}} or ask for help.',
      distractors: ['full regression run', 'guess', 'add more logging everywhere', 'rewrite the module'],
      explain: 'Shrinking makes the problem small enough to reason about; a single written hypothesis keeps each experiment meaningful; stepping away breaks the loop of re-checking the same things.' },

    { type: 'scenario', title: 'The double booking',
      intro: 'Juniper Health’s clinic app occasionally books **two appointments** when a patient taps "Book". Nobody can make it happen on purpose. The ticket has been bounced around for two weeks and now it’s yours.',
      meters: { 'confidence': 30, 'time left': 80 },
      steps: [
        { text: 'Where do you start?',
          choices: [
            { label: 'Find two duplicate bookings in the data and look at their timestamps and request logs', score: 2, effects: { 'confidence': 20, 'time left': -10 }, feedback: 'Evidence first. Every duplicate pair was created within 200 milliseconds of each other, from the same phone. That’s a strong clue.' },
            { label: 'Read the whole booking service until something looks wrong', score: 0, effects: { 'time left': -30 }, feedback: 'Two hours later you have opinions about the code style and no idea what the bug is. Reading without a question rarely finds an intermittent bug.' },
            { label: 'Add a retry to the booking call in case it’s a network issue', score: 0, effects: { 'confidence': -15, 'time left': -10 }, feedback: 'A change with no hypothesis behind it, and a retry on a booking could make duplicates *more* likely.' }
          ] },
        { text: 'Duplicates arrive within 200 ms from the same device. What’s your hypothesis?',
          choices: [
            { label: 'Two requests run at the same time and both pass the "is this slot free?" check before either saves', score: 2, effects: { 'confidence': 25 }, feedback: 'A classic concurrency suspect: check-then-write with nothing stopping two requests interleaving. And it’s testable.' },
            { label: 'The database is corrupt', score: 0, effects: { 'confidence': -10 }, feedback: 'Very rarely the answer, and it doesn’t explain the 200 ms pattern at all.' },
            { label: 'Some patients just have shaky fingers', score: 1, effects: { 'confidence': 5 }, feedback: 'A double tap may be the *trigger*, but the bug is that the server accepts both. Keep digging on the server side.' }
          ] },
        { text: 'How do you test it?',
          choices: [
            { label: 'Write a test that fires two identical booking requests concurrently and asserts one booking exists', score: 2, effects: { 'confidence': 30, 'time left': -10 }, feedback: 'It fails about one run in three. You’ve **reproduced** the "unreproducible" bug, and the same test will prove the fix.' },
            { label: 'Tap the button twice on your phone a few hundred times', score: 1, effects: { 'time left': -25 }, feedback: 'It eventually happens, which supports the hypothesis, but you can’t run your thumb in CI.' },
            { label: 'Add a unique constraint and a lock and a debounce on the button, then see', score: 0, effects: { 'confidence': -10 }, feedback: 'Three changes at once. If duplicates stop, you won’t know which one mattered or whether you got lucky.' }
          ] }
      ],
      outro: 'Evidence → one hypothesis → a reproduction you can run on demand. The fix (a unique constraint on patient and slot) is now the easy part.' },

    { type: 'explain', prompt: 'A teammate says: "I can’t reproduce it, so I’ll just add some defensive checks and close the ticket." Explain why reproducing first matters.',
      model: 'Without a reproduction you can’t tell whether your change fixed the bug, did nothing, or broke something else; you’re guessing. Reproducing it on purpose (ideally as a failing test) lets you test one hypothesis at a time, proves the fix works when the test turns green, and stops the bug returning. If you can’t reproduce it yet, gather more data: exact inputs, logs, time and user.',
      keywords: ['reproduce', 'prove', 'failing test', 'guess', 'hypothesis', 'data'] }
  ],

  flashcards: [
    { q: 'What are the steps of the debugging loop?', a: 'Reproduce, shrink, hypothesise, test one change, record, repeat; then fix the cause and keep the reproduction as a test.' },
    { q: 'Why reproduce before fixing?', a: 'If you can’t make the bug happen on purpose, you can’t prove your fix worked, or that it was a fix at all.' },
    { q: 'What is shotgun debugging and why is it bad?', a: 'Making several changes at once in the hope one works. Even if the bug goes away, you don’t know which change mattered or what else broke.' },
    { q: 'Name the five usual suspects behind "mysterious" bugs.', a: 'Config, data, time, concurrency and versions.' },
    { q: 'What goes in a debugging log?', a: 'Timestamped lines: the reproduction, each hypothesis, how you tested it and what happened.' }
  ],

  glossary: [
    { term: 'Steps to reproduce', def: 'The exact actions and inputs that make a bug happen, written so someone else can trigger it too.', like: 'A recipe for the bug.', aka: ['STR', 'repro steps', 'repro'] },
    { term: 'Minimal reproduction', def: 'The smallest input, code or setup that still triggers a bug, with everything unnecessary removed.', like: 'Finding which single ingredient causes the allergy.', aka: ['minimal repro', 'minimal reproducible example', 'MRE'] },
    { term: 'Hypothesis (debugging)', def: 'One specific, testable guess about the cause of a bug, such as "it fails when the postcode is lowercase".', like: 'A detective naming one suspect and checking their alibi.' },
    { term: 'Root cause', def: 'The underlying reason a bug happens, as opposed to the symptom you first noticed.', like: 'The leaking pipe, not the damp patch on the ceiling.' },
    { term: 'Shotgun debugging', def: 'Changing several things at once, or at random, hoping the bug goes away. You learn nothing about the cause.', like: 'Taking five medicines at once and not knowing which one helped.' },
    { term: 'Intermittent bug', def: 'A bug that only happens some of the time, often because of timing, concurrency or particular data. A **heisenbug** is one that vanishes when you try to observe it.', like: 'A car noise that stops the moment you reach the garage.', aka: ['heisenbug', 'flaky bug'] },
    { term: 'Rubber duck debugging', def: 'Explaining your code line by line out loud (even to a toy duck) to spot the assumption you got wrong.', like: 'Realising the answer halfway through asking the question.' },
    { term: 'Debugging log', def: 'A timestamped list of what you tried while debugging and what happened, kept in a scratch file or the ticket.', like: 'A lab notebook for one bug.' }
  ],

  takeaways: [
    'Reproduce first. A failing test is the best reproduction.',
    'Shrink the problem, then test **one** hypothesis with **one** change at a time.',
    'Suspect config, data, time, concurrency and versions early.',
    'Keep a debugging log, and step away (or ask) when you stop learning anything new.'
  ],

  links: [
    { label: 'pkg.go.dev: the testing package', url: 'https://pkg.go.dev/testing' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('dbg-errors', {
  eli5: 'Error messages, stack traces and logs usually tell you exactly what went wrong and where; the skill is reading them slowly, in the right order, instead of panicking.',

  cards: [
    { kind: 'concept', title: 'The answer is usually already on the screen',
      body: `A message pops up in your team’s Slack channel:

        \`\`\`text
        @you the verify-code screen is throwing 500s in staging,
        can you take a look? log below
        create challenge: put item: operation error DynamoDB:
        PutItem, https response error StatusCode: 400, RequestID:
        R4NDQ8..., ConditionalCheckFailedException: The
        conditional request failed
        \`\`\`

        A wall of jargon. Most beginners skim it, decide it’s "an AWS thing", and start guessing. But that one line tells you **which feature** failed, **which function**, **which database call** and **the exact reason**. This lesson teaches you to read it like a sentence: slowly, every word, in the right order.` },

    { kind: 'metaphor', title: 'A returned parcel covered in depot stickers',
      body: `Imagine a parcel that couldn’t be delivered. It comes back covered in stickers, one added by every depot it passed through on the way back:

        > **Leeds depot:** returning order 1042 › **Sheffield hub:** van refused › **Address check:** house number 14 does not exist

        The **outer sticker** tells you which journey this was. The **innermost one** tells you the real reason. Every depot in between adds a little context.

        Go errors work the same way. Each layer of code that passes an error upwards can **wrap** it with a few words about what it was doing. The result is an **error chain**: read it left to right, outermost context first, true cause last.` },

    { kind: 'example', title: 'Reading a wrapped error chain',
      body: 'Here’s the error from Slack, split at each layer so you can see the stickers. In the real log it’s one long line. Tap each line.',
      code: { lang: 'text', src: `
        create challenge:
          put item:
            operation error DynamoDB: PutItem,
              https response error StatusCode: 400,
              RequestID: R4NDQ8...,
              ConditionalCheckFailedException:
                The conditional request failed`,
        notes: {
          1: 'Added by the **service layer**: the business action that failed. Search the code for this exact string to find where it was wrapped.',
          2: 'Added by the **store** (database) layer: it was writing a single item.',
          3: 'From the **AWS SDK** (the library for calling AWS): it was calling the DynamoDB `PutItem` operation.',
          4: 'AWS answered with HTTP 400: "your request was refused", not "we broke". So DynamoDB is fine.',
          5: 'AWS’s own **request ID**. Quote it if you ever need AWS support to look at this exact call.',
          6: 'The **actual cause**, at the very end. The write had a condition attached (such as "only if no challenge exists yet") and the condition was false.',
          7: 'In plain English: there was already an item there. Now the question is *why*, and that’s a much smaller question.'
        } } },

    { kind: 'code', title: 'Where the stickers come from',
      body: 'Each layer adds its words with `fmt.Errorf` and the `%w` verb, which **wraps** the original error instead of flattening it to text. The handler can then ask what’s inside the chain.',
      code: { lang: 'go', src: `
        // internal/store/challenges.go
        if _, err := s.db.PutItem(ctx, in); err != nil {
        	return fmt.Errorf("put item: %w", err)
        }

        // internal/service/challenge.go
        if err := s.store.Put(ctx, ch); err != nil {
        	return fmt.Errorf("create challenge: %w", err)
        }

        // internal/handlers/challenge.go
        var ccf *types.ConditionalCheckFailedException
        if errors.As(err, &ccf) {
        	http.Error(w, "challenge already exists", 409)
        	return
        }`,
        notes: {
          3: '`%w` wraps: the original error survives inside the new one. `%v` would only copy its text, and the chain would be lost.',
          8: 'The service adds its own context on top. Short, lower-case, no "error:" or "failed to", because every layer would say it.',
          12: 'A variable of the specific error type from the AWS SDK’s `types` package.',
          13: '`errors.As` walks the whole chain looking for that type. `errors.Is` does the same for one specific error *value*, such as `sql.ErrNoRows`.',
          14: 'So the handler can turn a known cause into an honest status code (409 Conflict) instead of a vague 500.'
        } } },

    { kind: 'example', title: 'Reading a Go panic’s stack trace',
      body: 'A **panic** is Go stopping because something impossible happened, like using a nil pointer. It prints a **stack trace**: the chain of function calls that led there, newest at the top. Arguments are trimmed here to fit.',
      code: { lang: 'text', src: `
        panic: runtime error: invalid memory address or nil
        pointer dereference
        [signal SIGSEGV: segmentation violation addr=0x28]

        goroutine 23 [running]:
        orders-api/internal/reminders.(*Sender).send(...)
        	/app/internal/reminders/sender.go:88 +0x4e
        orders-api/internal/reminders.(*Sender).Run(...)
        	/app/internal/reminders/sender.go:41 +0x1b2
        created by main.main in goroutine 1
        	/app/cmd/orders-api/main.go:63 +0x3c5`,
        notes: {
          1: '**Read this first.** A nil pointer: some variable held "nothing" and the code reached inside it.',
          3: 'The operating system’s view of the same crash (SIGSEGV = segmentation violation: touching memory you mustn’t). You can mostly skip it.',
          5: 'Which goroutine crashed. A goroutine is one of Go’s lightweight threads.',
          6: 'The **top frame**: the function that was running when it blew up.',
          7: '**File and line.** Open `sender.go` at line 88: that’s where to look first. Ignore the `+0x4e`.',
          8: 'Read downwards to see who called it: `Run` called `send`.',
          10: 'And who started this goroutine in the first place.'
        } },
      note: 'Inside an HTTP handler, Go’s `net/http` server catches the panic, logs `http: panic serving …` with the same kind of trace, and drops that one connection instead of crashing the whole program.' },

    { kind: 'example', title: 'When it hangs: the goroutine dump',
      body: `Not every bug crashes. Sometimes a service just stops responding. Then you want a **goroutine dump**: a stack trace for *every* goroutine, showing what each one is waiting for.

        Sending the process the \`SIGQUIT\` signal (\`kill -QUIT <pid>\`, or Ctrl+\\ in a terminal) makes a Go program print one and exit. Services that expose Go’s \`net/http/pprof\` debug endpoints can give you one without stopping.`,
      code: { lang: 'text', src: `
        goroutine 31 [sync.Mutex.Lock, 14 minutes]:
        orders-api/internal/cache.(*Store).Get(...)
        	/app/internal/cache/store.go:52

        goroutine 32 [chan send, 14 minutes]:
        orders-api/internal/cache.(*Store).refresh(...)
        	/app/internal/cache/store.go:97`,
        notes: {
          1: 'The square brackets say **what it’s waiting for** and **for how long**. Fourteen minutes waiting for a lock is not normal.',
          5: 'Another goroutine stuck sending on a channel, also for 14 minutes. Two goroutines waiting on each other is a classic **deadlock**.'
        } } },

    { kind: 'pitfall', title: 'Find the first error, not the loudest',
      body: `One failure often causes a flood of others. Search the logs and you might see 3,000 lines like this:

        \`\`\`text
        10:02:14 ERROR verify token: no signing key for kid "a1"
        10:02:14 ERROR verify token: no signing key for kid "a1"
        \`\`\`

        Scroll **up**, to the first error after things were last healthy:

        \`\`\`text
        10:02:11 ERROR load JWKS: config: COGNITO_POOL_ID is empty
        \`\`\`

        That’s the cause. Everything after it is fallout. (JWKS is the JSON Web Key Set: the public keys used to check sign-in tokens.) Fixing the fallout one message at a time is like mopping the floor while the tap’s still running.` },

    { kind: 'example', title: 'Follow one request by its ID',
      body: 'Busy services interleave thousands of requests in their logs. A **request ID** (a [[correlation ID|Correlation ID]]) is generated once at the edge and passed along in a header, so you can filter for one user’s journey across services.',
      code: { lang: 'json', src: `
        {"time":"10:14:02.118","level":"INFO","service":"gateway",
         "request_id":"9f2c71","msg":"POST /v4/challenges"}
        {"time":"10:14:02.131","level":"INFO","service":"accounts-auth",
         "request_id":"9f2c71","msg":"creating challenge","user":"u_8812"}
        {"time":"10:14:02.164","level":"ERROR","service":"accounts-auth",
         "request_id":"9f2c71","err":"create challenge: put item: ..."}
        {"time":"10:14:02.165","level":"INFO","service":"gateway",
         "request_id":"9f2c71","msg":"response","status":500}`,
        notes: {
          2: 'The same `request_id` on every line: filter your log search on it and the noise disappears.',
          3: 'Logs that are JSON objects (**structured logs**) let you filter by field, not just by text.',
          6: 'The error, with the full wrapped chain.',
          8: 'And the status the caller saw. Now you can reply to the Slack message with the request ID, the cause and the timeline.'
        } } },

    { kind: 'compare', title: 'Status codes as clues',
      body: 'When you call an API and it fails, the status code tells you **which side** to look at next.',
      cols: ['Usually means', 'Look next at'],
      rows: [
        ['`400` / `422`', 'Your request is malformed or invalid', 'The response body: it usually names the field'],
        ['`401`', 'No valid credentials', 'The `Authorization` header, token expiry'],
        ['`403`', 'Known caller, not allowed', 'Permissions, roles, scopes'],
        ['`404`', 'Wrong path or ID, or route not registered', 'The URL, version prefix (`/v1` vs `/v4`), the ID'],
        ['`409`', 'Clashes with current state', 'What already exists, or was changed by someone else'],
        ['`429`', 'Too many requests', 'Back off; check the `Retry-After` header'],
        ['`500`', 'Bug or unhandled error in the server', 'That service’s logs, by request ID'],
        ['`502` / `504`', 'A proxy got a bad or no answer from upstream', 'The service *behind* the gateway: down or slow?']
      ] },

    { kind: 'tip', title: 'What to search for',
      body: `Paste the **stable** part of an error into a search, never the IDs or timestamps:

        - \`"ConditionalCheckFailedException" dynamodb putitem\`
        - \`go errors.As vs errors.Is\`
        - \`go fmt.Errorf %w wrap errors\`
        - \`go "nil pointer dereference" stack trace\`
        - \`go goroutine dump SIGQUIT\`

        Read: the \`errors\` package and \`net/http/pprof\` docs on pkg.go.dev, the Go blog’s post on working with errors, and the error-handling page of the DynamoDB Developer Guide.` }
  ],

  activities: [
    { type: 'spot', after: 2, prompt: 'This wrapped error has been split at each layer. Tap the line that says what **actually** went wrong.',
      code: { lang: 'text', src: `
        update address:
          save patient 8812:
            exec update:
              ERROR: value too long for type
              character varying(8) (SQLSTATE 22001)` },
      lines: [4, 5],
      explain: 'The innermost part is the cause: PostgreSQL refused the value because the column only holds 8 characters. The outer layers only tell you where it happened: updating an address, saving patient 8812, running an UPDATE.' },

    { type: 'spot', after: 4, prompt: 'This service crashed. Tap the line that tells you **which file and line to open first**.',
      code: { lang: 'text', src: `
        panic: runtime error: index out of range [3] with length 3

        goroutine 51 [running]:
        orders-api/internal/pricing.ApplyBundle(...)
        	/app/internal/pricing/bundle.go:34 +0x1d4
        orders-api/internal/handlers.(*Orders).Quote(...)
        	/app/internal/handlers/orders.go:112 +0x2a8
        net/http.HandlerFunc.ServeHTTP(...)
        	/usr/local/go/src/net/http/server.go:2171 +0x29` },
      lines: [5],
      explain: 'The top frame is where it blew up, and the line under it gives the file and line: `bundle.go:34`. The message says it read item 4 of a 3-item list. Frames further down show who called it; the standard-library frame at the bottom is rarely where your bug lives.' },

    { type: 'tf', statement: 'In a log full of errors, the most recent one is usually the root cause.', answer: false,
      explain: 'One failure often triggers hundreds of follow-on errors. Scroll back to the **first** error after things were healthy; the later ones are usually fallout.' },

    { type: 'cloze', code: true, text: `
      if err := s.store.Put(ctx, ch); err != nil {
      	return fmt.Errorf("create challenge: {{%w}}", err)
      }
      // later, in the handler:
      var ccf *types.ConditionalCheckFailedException
      if errors.{{As}}(err, &ccf) {
      	http.Error(w, "challenge already exists", {{409}})
      }`,
      distractors: ['%v', 'Is', 'Unwrap', '500', '404'],
      explain: '`%w` keeps the original error inside the new one; `%v` would flatten it to text. `errors.As` searches the chain for an error of a given *type*. A condition failing because something already exists is a conflict: 409.' },

    { type: 'bucket', prompt: 'You called another team’s API and it failed. Where do you look next?',
      buckets: ['Your request or credentials', 'Their service’s own code', 'Whatever sits behind their gateway'],
      items: [
        ['`400 Bad Request` naming a field', 0],
        ['`401 Unauthorized`', 0],
        ['`404` on `/v1/orders`, but their docs say `/v4/orders`', 0],
        ['`500` with a stack trace in their logs', 1],
        ['`500` and their logs show an unhandled nil pointer', 1],
        ['`502 Bad Gateway`', 2],
        ['`504 Gateway Timeout`', 2]
      ],
      explain: '4xx says "the request was the problem", so check what you sent. 500 says their code failed. 502 and 504 come from a proxy or gateway that couldn’t get a good answer from the service behind it.' },

    { type: 'short', q: 'You need to follow one user’s failing request through three services’ logs. Which value do you filter on?', accept: ['request id', 'request_id', 'requestid', 'x-request-id', 'correlation id', 'correlation_id'], hint: 'It’s generated once at the edge and passed along in a header.',
      explain: 'A **request ID** (correlation ID) is attached at the edge and passed to every service, so filtering on it shows one request’s whole journey and hides everyone else’s.' },

    { type: 'mcq', q: 'A service has stopped responding but hasn’t crashed: no errors, no panics, CPU almost idle. What gives you the best first clue?',
      options: ['A goroutine dump showing what every goroutine is waiting for', 'Restarting it and watching whether it happens again', 'Turning the log level up to DEBUG', 'Reading the most recent ERROR line in the logs'],
      answer: 0,
      why: [null, 'Restarting may get users going again, but it destroys the evidence of what was stuck.', 'More logs won’t help if the goroutines are stuck and not running any code.', 'There are no errors; a hang usually doesn’t log anything.'],
      explain: 'A hang with idle CPU smells like goroutines waiting: on a lock, a channel or a slow call. A goroutine dump shows each one’s state and how long it has waited, which often points straight at a deadlock.' },

    { type: 'scenario', title: 'The 500s on verify-code',
      intro: 'Back to the Slack message. QA says **verify-code** returns 500 for some users in staging. You have the logs open.',
      meters: { 'understanding': 20, 'QA’s patience': 70 },
      steps: [
        { text: 'The log line is the long `create challenge: put item: … ConditionalCheckFailedException` chain. Where do you read first?',
          choices: [
            { label: 'Left to right: what was being done, then the cause at the very end', score: 2, effects: { 'understanding': 25 }, feedback: 'Outer context first (creating a challenge, writing an item), innermost cause last (a write condition was false). Now you know what *and* why.' },
            { label: 'Just the status code: it’s a 500, so the server is broken', score: 0, effects: { 'understanding': -5, 'QA’s patience': -10 }, feedback: 'The 500 is what the user saw. The chain inside says DynamoDB answered 400 because of a condition: very different from "broken".' },
            { label: 'Copy the whole line, IDs included, into a search engine', score: 1, effects: { 'QA’s patience': -5 }, feedback: 'The request ID makes the search find nothing. Search the stable part: `ConditionalCheckFailedException PutItem`.' }
          ] },
        { text: '`ConditionalCheckFailedException` on a PutItem that only writes "if no challenge exists yet". What does that tell you?',
          choices: [
            { label: 'A challenge already existed for this user when the new one was written', score: 2, effects: { 'understanding': 25 }, feedback: 'Exactly. The database did its job. The real question is now "why was there already one?"' },
            { label: 'DynamoDB is having an outage', score: 0, effects: { 'understanding': -10 }, feedback: 'An outage would look like 5xx responses or timeouts. A 400 with a named condition failure means DynamoDB is fine and said no on purpose.' },
            { label: 'The service lacks permission to write to the table', score: 0, effects: { 'understanding': -10 }, feedback: 'That would be an `AccessDeniedException`. Read the exception name: it says *conditional*.' }
          ] },
        { text: 'How do you find out where the existing challenge came from?',
          choices: [
            { label: 'Search the logs for this user and see the requests just before, by request ID', score: 2, effects: { 'understanding': 30, 'QA’s patience': 10 }, feedback: 'You find two `POST /v4/challenges` for the same user 300 ms apart: the app retries when the first call is slow. The second hits the condition. A clear, reportable cause.' },
            { label: 'Remove the condition from the PutItem so the error goes away', score: 0, effects: { 'understanding': -10, 'QA’s patience': -5 }, feedback: 'The error goes, and now a retry silently overwrites a code the user may already have received. You’ve hidden the bug and created a worse one.' },
            { label: 'Ask QA to stop testing so fast', score: 0, effects: { 'QA’s patience': -30 }, feedback: 'Real users have slow networks and apps that retry. QA found a genuine bug.' }
          ] }
      ],
      outro: 'You read the chain, found the true cause, and followed it by request ID to *why*. The fix is a team decision: treat the retry as idempotent and return the existing challenge, or return 409 and let the app handle it.' }
  ],

  flashcards: [
    { q: 'How do you read a wrapped Go error chain?', a: 'Left to right: each prefix is context added by a layer (outermost first); the true cause is at the end.' },
    { q: 'What does `%w` do in `fmt.Errorf`?', a: 'Wraps the original error inside the new one, so `errors.Is` and `errors.As` can still find it. `%v` only copies the text.' },
    { q: 'In a Go panic stack trace, where do you look first?', a: 'The panic message, then the top frame in your own code and the file:line under it.' },
    { q: 'Why look for the first error rather than the latest?', a: 'One failure often causes a flood of follow-on errors. The first one after things were healthy is usually the cause.' },
    { q: 'What does a goroutine dump show and when do you want one?', a: 'Every goroutine’s stack and what it’s waiting for. Use it when a Go service hangs rather than crashes.' },
    { q: 'What does a 502 or 504 tell you?', a: 'A gateway or proxy couldn’t get a good (502) or timely (504) answer from the service behind it.' }
  ],

  glossary: [
    { term: 'Error wrapping (Go)', def: 'Adding context to an error while keeping the original inside it, using `fmt.Errorf("doing x: %w", err)`.', like: 'Adding a depot sticker to a returned parcel without removing the others.', aka: ['wrapped error', '%w'] },
    { term: 'Error chain', def: 'An error plus everything wrapped inside it, printed as `outer: middle: cause`. `errors.Is` and `errors.As` search the whole chain.', like: 'A stack of stickers on a returned parcel.' },
    { term: 'Stack trace', def: 'The list of function calls that were in progress when an error or crash happened, newest first, each with a file and line number.', like: 'A breadcrumb trail back from where you got lost.', aka: ['stacktrace', 'traceback', 'backtrace'] },
    { term: 'Panic (Go)', def: 'Go stopping the current goroutine because something unrecoverable happened, such as a nil pointer or an index out of range. Unless recovered, it crashes the program with a stack trace.', like: 'Pulling the emergency brake.' },
    { term: 'Nil pointer dereference', def: 'Using a pointer that points at nothing (`nil`) as if it pointed at a value. In Go this causes a panic.', like: 'Following directions to a house that was never built.' },
    { term: 'Goroutine dump', def: 'A stack trace of every goroutine in a Go program, showing what each is doing or waiting for. The tool of choice for hangs and deadlocks.', like: 'A photo of every worker in the factory at one moment.' },
    { term: 'Deadlock', def: 'Two or more pieces of code each waiting for the other to finish or release something, so none ever can.', like: 'Two cars at a narrow bridge, each waiting for the other to reverse.' },
    { term: 'ConditionalCheckFailedException', def: 'The DynamoDB error returned when a write had a condition attached (such as "only if this item doesn’t exist") and the condition was false.', like: 'A bouncer saying "you’re already inside".' }
  ],

  takeaways: [
    'Read errors **slowly**: outer context first, true cause at the end of the chain.',
    'Panic? Read the message, then the top frame in your code and its file:line.',
    'Scroll back to the **first** error; later ones are often fallout.',
    'Filter logs by request ID, and let the status code tell you which side to look at.'
  ],

  links: [
    { label: 'pkg.go.dev: the errors package', url: 'https://pkg.go.dev/errors' },
    { label: 'pkg.go.dev: net/http/pprof', url: 'https://pkg.go.dev/net/http/pprof' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('dbg-tools', {
  eli5: 'Debugging tools let you look inside a running program: log lines show what happened, a debugger pauses time so you can look around, and git bisect finds the exact change that broke things.',

  cards: [
    { kind: 'concept', title: 'You have a hunch. Now you need evidence.',
      body: `A new ticket: **"WINTER20 discount is 1p short on some orders since the last release."** A £45.99 basket with 20% off should come to £36.79, but customers are charged £36.80.

        You’ve reproduced it and you have a hypothesis: something about rounding. But a hypothesis is just a guess until you **see** the numbers inside the program.

        That’s what tools are for. Each one answers a different question:

        - **What happened?** Targeted logging.
        - **What are the values right now?** A debugger.
        - **When did it break?** git bisect.
        - **Is it the API or the caller?** curl.
        - **What’s actually stored?** A database query.
        - **What’s different?** A diff.` },

    { kind: 'metaphor', title: 'A torch, a pause button and a string of fairy lights',
      body: `- **Logging is a torch.** You point it at a few spots in a dark house and see what’s there. Point it at the right spot, not everywhere.
        - **A debugger is the pause button** on a film. Freeze one frame, walk around the set, look in every pocket, then advance one frame at a time.
        - **git bisect is finding the dead bulb** in a string of old fairy lights. You don’t test 100 bulbs one by one; you check whether the first half lights, then half of the broken half, and you’ve found it in about seven checks.

        Good debuggers pick the tool that answers the current question, not the one they happen to like.` },

    { kind: 'code', title: 'Targeted logging: the right values, at the decision',
      body: 'Not "here" and "here 2". Log at the point where the program **makes the decision** you suspect, with every value that decision used, as key–value pairs. Go’s standard `log/slog` package does this.',
      code: { lang: 'go', src: `
        off := subtotal * pct / 100
        slog.Debug("applying discount",
        	"request_id", reqID,
        	"order_id", order.ID,
        	"code", code,
        	"subtotal_pence", subtotal,
        	"pct", pct,
        	"off_pence", off,
        )`,
        notes: {
          1: 'The line you suspect. Log right after it so you see its inputs **and** its output.',
          2: 'A short fixed message you can search for. `Debug` level means it’s hidden unless the service’s log level is set to show debug lines.',
          3: 'The request ID ties this line to everything else that request did.',
          6: 'Units in the key name (`_pence`) save someone an hour of confusion later.',
          8: 'Here it is: `4599 * 20 / 100` is `919` in integer maths. The `.8` was thrown away. Hypothesis confirmed.'
        } },
      note: 'Never log passwords, tokens, or personal or health data. Log IDs instead, and remove temporary debug lines once you’re done.' },

    { kind: 'concept', title: 'What a debugger gives you',
      body: `A **debugger** runs your program under its control so you can stop it and look around. For Go, the standard one is **Delve** (command \`dlv\`); VS Code’s Go extension and GoLand give you the same controls with buttons.

        - **Breakpoint:** "stop when you reach this line".
        - **Step over** (\`next\`): run the current line, stop at the next one.
        - **Step into** (\`step\`): go *inside* the function this line calls.
        - **Step out** (\`stepout\`): finish this function, stop in its caller.
        - **Inspect:** print any variable, or list all local ones.

        It’s brilliant locally and inside tests. It’s the wrong tool for a live production service: a breakpoint there freezes real users’ requests.` },

    { kind: 'example', title: 'A Delve session, inside a failing test',
      body: '`dlv test` runs a package’s tests under the debugger. Output is trimmed to the useful bits. Tap the lines.',
      code: { lang: 'text', src: `
        $ dlv test ./internal/pricing -- -test.run TestApplyDiscount
        (dlv) break discount.go:42
        Breakpoint 1 set at ... discount.go:42
        (dlv) continue
        > pricing.ApplyDiscount() ./discount.go:42
        (dlv) print subtotal
        4599
        (dlv) print pct
        20
        (dlv) next
        > pricing.ApplyDiscount() ./discount.go:43
        (dlv) print off
        919
        (dlv) locals`,
        notes: {
          1: 'Everything after `--` goes to the test binary: here, "only run `TestApplyDiscount`".',
          2: 'Set a breakpoint on the suspect line. `b` is the short form.',
          4: '`continue` (or `c`) runs until a breakpoint is hit.',
          6: '`print` (or `p`) shows any variable or expression in scope.',
          10: '`next` (or `n`) runs line 42 and stops on line 43. Use `step` to go inside a function call instead.',
          13: 'Seen it with your own eyes: 919, not 920. Integer division truncates.',
          14: '`locals` prints every local variable at once. `stack` would show the call stack, like a stack trace.'
        } } },

    { kind: 'example', title: 'git bisect: let Git find the commit that broke it',
      body: 'You know v1.14.0 was fine and today’s code is broken, with dozens of commits in between. **git bisect** binary-searches them: it checks out the middle commit, you say "good" or "bad", it halves the range, and so on.',
      code: { lang: 'sh', src: `
        git bisect start
        git bisect bad                # what's checked out now is broken
        git bisect good v1.14.0       # this release was fine
        # Bisecting: 37 revisions left to test (roughly 5 steps)
        go test ./internal/pricing/
        git bisect good               # or: git bisect bad
        # ...repeat until Git prints:
        # a91f3c2 is the first bad commit
        git bisect reset              # back to where you started

        # Or let Git run the test for you:
        git bisect run go test ./internal/pricing/`,
        notes: {
          2: 'Mark the known-bad commit. With no argument, that’s your current one.',
          3: 'Mark a known-good point: a tag, a commit hash or a branch.',
          5: 'Test the commit Git checked out. Use the reproduction you already wrote.',
          6: 'If a commit won’t even build, say `git bisect skip` and Git picks a neighbour.',
          8: 'The answer: one commit. Read its message, its diff and the pull request behind it.',
          12: '`bisect run` uses the command’s exit code: 0 means good, most other codes mean bad. Fully automatic.'
        } } },

    { kind: 'example', title: 'curl: call the API yourself',
      body: 'Is the bug in the mobile app or in the API? Take the app out of the picture and send the request yourself. [[curl]] is on every machine; Postman, Insomnia and HTTPie do the same with a friendlier face.',
      code: { lang: 'sh', src: `
        curl -i -X POST \\
          https://api.staging.juniper.example/v1/orders/8812/discount \\
          -H "Authorization: Bearer $TOKEN" \\
          -H "Content-Type: application/json" \\
          -d '{"code":"WINTER20"}'

        HTTP/1.1 200 OK
        X-Request-Id: 3be0a1

        {"subtotal":4599,"discount":919,"total":3680}`,
        notes: {
          1: '`-i` shows the response headers too. `-v` shows the request you sent as well: great for "am I really sending that header?"',
          3: 'Use a test account’s token from staging, never a real patient’s.',
          5: '`-d` sends a body. Pipe JSON output through `jq` to pretty-print it.',
          8: 'The request ID: search the service’s logs for it to see what happened inside.',
          10: 'The API itself returns 919. The bug is server-side; the app is innocent.'
        } } },

    { kind: 'example', title: 'Look at the data itself',
      body: `Many bugs are really **data** bugs: the code is fine, the record isn’t. Look at the actual row, with a **read-only** connection, in staging where you can. In production, use whatever read-only access your team provides, and never change data by hand without a ticket and a second pair of eyes.

        For DynamoDB the AWS CLI does the same job: \`aws dynamodb get-item --table-name discounts --key '{"code":{"S":"WINTER20"}}'\`.`,
      code: { lang: 'sql', src: `
        -- staging, read-only role
        SELECT code, percent, valid_until, rounding
        FROM discount_codes
        WHERE code = 'WINTER20';`,
        notes: {
          1: 'Write down where you ran it. "Which database was that?" is a classic debugging-log question.',
          2: 'Select the columns your hypothesis cares about, not `*`.'
        } } },

    { kind: 'compare', title: 'Diff the working against the broken',
      body: 'When one thing works and a near-identical thing doesn’t, the bug lives in the **difference**. Make the computer find it.',
      cols: ['How', 'Catches'],
      rows: [
        ['**Code**', '`git diff v1.14.0 v1.15.0 -- internal/pricing`', 'The logic that changed between releases'],
        ['**Dependencies**', '`git diff v1.14.0 v1.15.0 -- go.mod`', 'A library upgrade nobody mentioned'],
        ['**Config**', 'Diff the env vars or settings of two environments', 'A missing or different setting'],
        ['**Requests**', 'Compare the working and failing `curl -v` output', 'A header, field or casing difference'],
        ['**Data**', 'Put the working record next to the failing one', 'A null, an old format, an odd character']
      ] },

    { kind: 'tip', title: 'What to search for',
      body: `- \`delve dlv debug tutorial\`
        - \`dlv test breakpoint run single test\`
        - \`git bisect run exit code\`
        - \`go slog structured logging example\`
        - \`curl -v show request headers\`
        - \`aws dynamodb get-item cli example\`

        Read: the \`log/slog\` package docs on pkg.go.dev, Delve’s own documentation on GitHub (\`go-delve/delve\`), the \`git bisect\` page in the official Git documentation, and the DynamoDB section of the AWS CLI reference.` }
  ],

  activities: [
    { type: 'ab', after: 2, q: 'You’re adding a temporary log line to chase the discount bug. Which is more useful?',
      a: { lang: 'go', label: 'Breadcrumb', src: `
        log.Println("here 2")
        off := subtotal * pct / 100
        log.Println("here 3")` },
      b: { lang: 'go', label: 'Targeted', src: `
        off := subtotal * pct / 100
        slog.Debug("applying discount",
        	"order_id", order.ID,
        	"subtotal_pence", subtotal,
        	"pct", pct, "off_pence", off)` },
      answer: 'b',
      explain: 'The targeted line records the inputs and the result of the suspect calculation, with an ID to find it again. "here 2 / here 3" only proves the code ran, which you probably knew.' },

    { type: 'match', after: 4, prompt: 'Match each Delve command to what it does.',
      pairs: [
        ['break discount.go:42', 'Stop when execution reaches that line'],
        ['continue', 'Run until the next breakpoint'],
        ['next', 'Run this line, stop at the next one'],
        ['step', 'Go inside the function this line calls'],
        ['print off', 'Show the current value of a variable']
      ] },

    { type: 'estimate', after: 5, q: 'There are about **1,000 commits** between the last good release and today. Roughly how many test runs does git bisect need to find the first bad one?',
      answer: 10, unit: 'test runs', min: 1, max: 1000, tolerance: 1.6,
      explain: 'Each run halves the range: 1,000 → 500 → 250 → … → 1 takes about 10 steps (2¹⁰ = 1,024). That’s why bisect is so powerful: even 100,000 commits need only about 17.' },

    { type: 'order', prompt: 'Put a manual git bisect session in order.',
      items: ['`git bisect start`', '`git bisect bad` on the broken commit', '`git bisect good v1.14.0`', 'Run your test on the commit Git checks out', 'Mark it good or bad, and repeat', 'Read the "first bad commit" Git reports', '`git bisect reset`'],
      explain: 'Start, give Git one bad and one good point, then test and mark until it names the first bad commit. `reset` puts you back on the branch you started from.' },

    { type: 'mcq', q: 'Halfway through a bisect, Git checks out a commit that doesn’t compile, so you can’t test it. What do you do?',
      options: ['Run `git bisect skip` so Git tries a neighbour', 'Mark it bad, because code that won’t build is bad', 'Mark it good, so the search can move on', 'Abort the bisect and read every commit by hand'],
      answer: 0,
      why: [null, 'It might be "bad" for a different reason from your bug, which would send the search the wrong way.', 'You don’t know that, and a wrong mark sends the whole search to the wrong half.', 'You’d lose the huge speed-up bisect gives you.'],
      explain: '`skip` tells Git "can’t judge this one". It picks a nearby commit instead and the search carries on. Marking it good or bad would be a guess, and one wrong mark points bisect at the wrong commit.' },

    { type: 'spot', prompt: 'You’re investigating a ticket with a read-write connection to the **production** database. Which line should you never run as part of looking around?',
      code: { lang: 'sql', src: `
        -- production, investigating BUG-2240
        SELECT count(*) FROM orders WHERE status = 'stuck';
        SELECT id, updated_at FROM orders
          WHERE status = 'stuck' LIMIT 20;
        UPDATE orders SET status = 'paid' WHERE status = 'stuck';
        SELECT * FROM payments WHERE order_id = 99121;` },
      lines: [5],
      explain: 'Investigating means reading. That UPDATE changes real orders, maybe hundreds, with no ticket, no review and no way back, and some of those orders may not really be paid. Fixing data is a separate, reviewed change.' },

    { type: 'bucket', prompt: 'Which tool would you reach for first?',
      buckets: ['Targeted logging', 'Debugger', 'git bisect', 'curl'],
      items: [
        ['Watch a loop compute a wrong value step by step in a unit test', 1],
        ['See every local variable at the moment a test fails', 1],
        ['Worked in v1.14.0, broken in v1.15.0, 60 commits apart', 2],
        ['A test started failing on `main` this week and nobody knows why', 2],
        ['Only happens in staging under real traffic', 0],
        ['See which branch of an `if` real requests take over a day', 0],
        ['Is it the mobile app or the API? Call the API directly', 3],
        ['Check which headers the API really sends back', 3]
      ],
      explain: 'Debuggers shine locally and in tests. Bisect answers "when did it break?". Logging works where you can’t pause anything. curl removes the client from the picture.' },

    { type: 'scenario', title: 'The penny that went missing',
      intro: 'Support has three complaints: discounted orders are **1p short** since last week’s release. It’s small, but it’s money, and the finance team has noticed.',
      meters: { 'confidence': 30, 'time left': 80 },
      steps: [
        { text: 'First move?',
          choices: [
            { label: 'Reproduce it: `curl` the discount endpoint in staging with the same basket and code', score: 2, effects: { 'confidence': 20, 'time left': -5 }, feedback: 'The API returns 919p off instead of 920p. Reproduced in two minutes, and you know it’s server-side.' },
            { label: 'Read the whole pricing package from the top', score: 0, effects: { 'time left': -25 }, feedback: 'Forty minutes in, everything looks plausible. Without a reproduction you don’t know what you’re looking for.' },
            { label: 'Ask in the team channel whether anyone changed discounts', score: 1, effects: { 'time left': -10 }, feedback: 'Reasonable, but everyone’s busy and nobody remembers. Evidence you can gather yourself comes first.' }
          ] },
        { text: 'v1.14.0 was right; v1.15.0 is wrong. There are 40 commits between them, and you’ve written a failing test.',
          choices: [
            { label: '`git bisect run go test ./internal/pricing/`', score: 2, effects: { 'confidence': 30, 'time left': -5 }, feedback: 'Six automatic runs later: the first bad commit is "refactor: store prices as integer pence". Now you know exactly where to look.' },
            { label: 'Read all 40 diffs carefully', score: 1, effects: { 'time left': -30 }, feedback: 'It works eventually, but bisect does it in minutes without you having to spot the bug by eye.' },
            { label: 'Roll back the whole release', score: 0, effects: { 'time left': -15, 'confidence': -10 }, feedback: 'That would undo a week of other people’s work for a 1p bug, and you still wouldn’t know the cause.' }
          ] },
        { text: 'The commit switched from floats to integer pence. You suspect the rounding. How do you confirm it?',
          choices: [
            { label: 'Run the failing test under Delve, break on the discount line and print the values', score: 2, effects: { 'confidence': 30, 'time left': -5 }, feedback: '`4599 * 20 / 100` gives `919`: integer division truncates where the old code rounded. Seen, not guessed.' },
            { label: 'Add log lines and deploy to production to watch', score: 0, effects: { 'time left': -20 }, feedback: 'A deploy just to read a value you can see locally in a minute. Production isn’t your debugger.' },
            { label: 'Assume it’s rounding and rewrite the whole function', score: 1, effects: { 'confidence': -5, 'time left': -10 }, feedback: 'You might be right, but a rewrite can bring new bugs. Confirm first, then make the smallest fix.' }
          ] }
      ],
      outro: 'curl reproduced it, bisect found **when**, the debugger showed **why**. The fix is one line that rounds to the nearest penny, plus the test you already wrote.' }
  ],

  flashcards: [
    { q: 'What makes a log line "targeted"?', a: 'It sits at the decision you suspect and records the inputs and result as key–value pairs, with an ID to find it again.' },
    { q: 'Step over vs step into?', a: 'Step over (`next`) runs the current line and stops at the next. Step into (`step`) goes inside the function the line calls.' },
    { q: 'What does git bisect do?', a: 'Binary-searches the commits between a known-good and a known-bad point to find the first bad commit, in about log₂(N) tests.' },
    { q: 'Why not use a debugger on a production service?', a: 'A breakpoint pauses the program, freezing real users’ requests. Use logs, metrics and traces there.' },
    { q: 'What should you never do when inspecting a production database?', a: 'Change data. Look with read-only access; data fixes are separate, reviewed changes.' }
  ],

  glossary: [
    { term: 'Targeted logging', def: 'Adding log lines at the exact decision you suspect, recording the values it used, rather than sprinkling "here" everywhere.', like: 'Pointing a torch at one spot instead of waving it around.' },
    { term: 'Debugger', def: 'A tool that runs your program under its control so you can pause it, step through it line by line and inspect its variables.', like: 'The pause and frame-advance buttons on a film.' },
    { term: 'Breakpoint', def: 'A marker on a line of code telling the debugger to pause there.', like: 'A bookmark that also stops the clock.' },
    { term: 'Stepping (debugger)', def: 'Advancing a paused program a little at a time: **step over** runs one line, **step into** enters the called function, **step out** finishes the current one.', aka: ['step over', 'step into', 'step out'] },
    { term: 'Delve', def: 'The standard debugger for Go, run as `dlv` on the command line or through an editor such as VS Code or GoLand.', aka: ['dlv'] },
    { term: 'git bisect', def: 'A Git command that binary-searches your history between a good and a bad commit to find the commit that introduced a bug.', like: 'Finding the dead bulb in fairy lights by testing halves.' },
    { term: 'First bad commit', def: 'The earliest commit in which a bug appears: what git bisect reports at the end of a search.' },
    { term: 'jq', def: 'A small command-line tool for pretty-printing, filtering and reshaping JSON, often used after `curl`.', like: 'A sieve and a magnifying glass for JSON.' }
  ],

  takeaways: [
    'Pick the tool that answers the current question: what, when, which side, what’s stored, what’s different.',
    'Log the **values** at the decision point, not "here".',
    'Debuggers for local and tests; never pause production.',
    '**git bisect** finds the breaking commit in about log₂(N) tests.'
  ],

  links: [
    { label: 'pkg.go.dev: log/slog', url: 'https://pkg.go.dev/log/slog' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('dbg-production', {
  eli5: 'When something breaks for real users, you first ask what changed and stop the damage (often by undoing the change), then use dashboards, logs and traces to find the real cause, and write down what you learned.',

  cards: [
    { kind: 'concept', title: 'It works on every machine except the real one',
      body: `14:05 on a Thursday. The team channel lights up:

        \`\`\`text
        🔴 ALERT accounts-api  5xx rate 6.2% (threshold 1%)
           PUT /v1/me/address   p99 latency 2.4s
           runbook: wiki/accounts-api/high-error-rate
        \`\`\`

        Tests passed. Staging was fine. Your laptop is fine. But real patients can’t save their address.

        Production debugging is different in two ways. **Real people are affected right now**, so stopping the harm comes before understanding it. And **you can’t poke it** the way you poke your laptop: no breakpoints, no "let me just try something". You work from the evidence the system already gives you.` },

    { kind: 'metaphor', title: 'The car that made a new noise after its service',
      body: `Your car has driven fine for two years. You collect it from the garage, and on the way home it starts rattling.

        You don’t start by suspecting the engine design. You ask: **what did they touch?** New tyres? Something left loose under the bonnet?

        Production is the same. A system that worked yesterday and doesn’t today almost always broke because **something changed**: new code, a new setting, new traffic, or something it depends on. "What changed?" is the most powerful question in production debugging, and the fastest way to answer it is a list of recent changes with timestamps.` },

    { kind: 'compare', title: 'Four kinds of "what changed?"',
      body: 'Line each one up against **when the graphs went wrong**. A change a few minutes before is your prime suspect.',
      cols: ['Ask', 'Where to look'],
      rows: [
        ['**Deploys**', 'Did any service ship new code just before?', 'The deploy history in your CI/CD (continuous integration and delivery) tool, the team channel'],
        ['**Config**', 'Did a flag, setting, secret or bit of infrastructure change?', 'Feature-flag audit log, config repo history, infrastructure changes'],
        ['**Traffic**', 'More users, a new pattern, a bot, a marketing email?', 'Request-rate dashboard, broken down by endpoint and client'],
        ['**Dependencies**', 'Is something *we call* slow, failing or changed?', 'Their dashboards and status pages, outgoing error rates, library upgrades']
      ],
      note: 'And don’t forget **time**: certificates and secrets expire, and month-end jobs run, even when nobody touched anything.' },

    { kind: 'layers', title: 'From "something’s wrong" to "this line"',
      body: 'Production gives you three kinds of evidence. Move down the stack, narrowing each time.',
      layers: [
        { label: 'Dashboards (metrics)', icon: '📈', tone: 'info', note: '**Is** something wrong, **since when**, and **where**? Error rate, latency and traffic per service and endpoint.' },
        { label: 'Traces', icon: '🧵', tone: 'accent', note: '**Which hop** in a slow or failing request is the problem? One request’s journey across services, with timings.' },
        { label: 'Logs', icon: '📜', tone: 'warn', note: '**What exactly** happened inside that service for that request? The error chain, the values, the request ID.' }
      ] },

    { kind: 'example', title: 'Reading a trace waterfall',
      body: 'A [[trace|Trace]] shows one request as nested [[spans|Span]], each with a duration. Most tracing tools draw it as a waterfall like this. Tap the lines.',
      code: { lang: 'text', src: `
        PUT /v1/me/address                      2,410 ms
        ├─ accounts-api: auth middleware            4 ms
        ├─ accounts-api: validate body              1 ms
        ├─ address-lookup: GET /v2/postcodes    2,350 ms
        │  └─ postcode provider (external)      2,330 ms
        └─ accounts-api: UPDATE patients           18 ms`,
        notes: {
          1: 'The whole request took 2.4 seconds. Which part?',
          2: 'Our own work is fast: a few milliseconds.',
          4: '**Here.** The call to the `address-lookup` service is almost the entire time.',
          5: 'And inside that, it’s the external postcode provider. The problem isn’t in our code at all: it’s a **dependency** being slow.',
          6: 'The database write is fine. Without the trace, you might have spent an hour tuning this query.'
        } } },

    { kind: 'pitfall', title: 'Don’t operate on the patient to find the illness',
      body: `Tempting, under pressure: attach a debugger to the live service, try a quick fix directly on the server, or test with a real patient’s account. Don’t.

        - A **breakpoint** in production pauses the program and freezes everyone’s requests.
        - **Hand-made changes** on a server aren’t reviewed, aren’t recorded and vanish on the next deploy.
        - **Real personal and health data** must not leave production or be used for experiments.

        Instead: take the *shape* of the failing request (endpoint, headers, the kind of input, never the personal details) from the logs, and **reproduce it in staging or locally** with test accounts or anonymised data. Then use every tool from the last lesson freely.` },

    { kind: 'concept', title: 'Stop the bleeding first: rollbacks and flags',
      body: `When users are affected and a recent change is the likely cause, **mitigate first, diagnose second**. Understanding can wait twenty minutes; patients shouldn’t.

        - **Roll back:** redeploy the last good version. Usually the fastest fix for a bad deploy. Watch out for database changes the old version can’t cope with.
        - **Turn off the [[feature flag|Feature flag]]:** if the new behaviour is behind a flag, switching it off takes seconds and needs no deploy.
        - **Roll forward:** ship a small fix quickly. Only when the fix is tiny and obvious, or a rollback isn’t possible.

        Then confirm on the dashboard that things recovered, and only then dig into the root cause.`,
      note: 'Rolling back isn’t admitting defeat. It’s the professional move, and nobody is blamed for doing it.' },

    { kind: 'sequence', title: 'An incident, start to finish',
      body: 'How the alert from the first card plays out when it goes well. Step through it.',
      actors: [{ name: 'On-call dev', icon: '🧑‍💻' }, { name: 'Dashboards', icon: '📈' }, { name: 'Deploy pipeline', icon: '🚀' }],
      steps: [
        { at: 1, label: 'alert: 5xx at 6.2%', note: '14:05. The alert fires. The **on-call** developer acknowledges it so others know someone’s on it.' },
        { from: 0, to: 1, label: 'since when? which endpoint?', note: 'Errors began at **13:58**, only on `PUT /v1/me/address`.' },
        { from: 0, to: 2, label: 'what shipped around 13:58?', note: 'Ask: what changed?' },
        { from: 2, to: 0, label: 'accounts-api v2.8.0 at 13:57', dashed: true, note: 'A deploy one minute before the errors started. Prime suspect.' },
        { from: 0, to: 2, label: 'roll back to v2.7.3', note: '14:12. **Mitigate first.** No need to understand the bug yet.' },
        { from: 1, to: 0, label: '5xx back to 0.1%', dashed: true, note: '14:19. Recovery confirmed on the dashboard, not assumed.' },
        { note: 'Now, calmly: take the failing request’s shape from the logs, reproduce it in staging, find the root cause, fix it with a test, and write it up.' }
      ] },

    { kind: 'example', title: 'Write up what you found',
      body: 'Even a small production bug deserves a short write-up in the ticket or incident channel. Bigger incidents get a full [[postmortem|Postmortem]]. Keep it factual and **blameless**: describe what the system allowed, not who slipped.',
      code: { lang: 'text', src: `
        Summary: Address saves failed for some patients, 13:57-14:19
        Impact: 312 failed requests; no data lost; users could retry
        Trigger: accounts-api v2.8.0 deployed at 13:57
        Root cause: new postcode regex rejected lowercase input
        Mitigation: rolled back to v2.7.3 at 14:12
        Fix: uppercase before validating; regression test added
        Follow-ups: add lowercase cases to API tests (BUG-2244)`,
        notes: {
          2: '**Impact** in numbers if you have them. Readers want to know how bad it was.',
          4: 'The **root cause**, in one sentence anyone on the team can follow.',
          5: 'What stopped the harm, and when. Separate from the real fix.',
          7: 'Follow-ups as tickets, so they actually happen.'
        } } },

    { kind: 'tip', title: 'What to search for',
      body: `- \`what changed production incident checklist\`
        - \`rollback vs roll forward\`
        - \`distributed tracing waterfall slow span\`
        - \`feature flag kill switch incident\`
        - \`blameless postmortem template\`
        - \`go http client timeout default\`

        Read: your team’s **runbooks** first (they’re written for exactly this), the OpenTelemetry documentation on traces, the Amazon CloudWatch documentation on dashboards and alarms if you run on AWS, and the \`net/http\` package docs on pkg.go.dev for client timeouts.` }
  ],

  activities: [
    { type: 'bucket', after: 2, prompt: 'Errors started at 09:14. Sort each clue into the kind of change it points to.',
      buckets: ['Deploy', 'Config', 'Traffic', 'Dependency'],
      items: [
        ['`orders-api` v3.1.0 rolled out at 09:12', 0],
        ['A hotfix to `notifications` shipped at 09:10', 0],
        ['Someone set `MAX_DB_CONNS` from 50 to 5 at 09:13', 1],
        ['Feature flag `new-pricing` turned on for 100% at 09:14', 1],
        ['A marketing email went to 200,000 patients at 09:00', 2],
        ['Requests per second tripled, all from one partner’s API key', 2],
        ['The SMS provider’s status page shows "degraded"', 3],
        ['Calls to `address-lookup` started timing out at 09:13', 3]
      ],
      explain: 'Deploys are new code; config is settings and flags; traffic is how many and what kind of requests; dependencies are the things your service calls. A timestamp just before the graphs turned is the strongest clue.' },

    { type: 'spot', after: 4, prompt: 'Checkout is slow. Tap the span you would investigate first.',
      code: { lang: 'text', src: `
        POST /v1/orders                          1,960 ms
        ├─ orders-api: auth middleware               3 ms
        ├─ orders-api: load basket (Postgres)       22 ms
        ├─ pricing: POST /v2/quote                  41 ms
        ├─ payments: POST /v1/charges            1,840 ms
        └─ orders-api: PutItem orders (DynamoDB)    15 ms` },
      lines: [5],
      explain: 'The `payments` call takes 1,840 of the 1,960 ms. Speeding up anything else could save a few milliseconds at most. Next stop: the payments service’s own spans and logs for this trace.' },

    { type: 'tf', after: 6, statement: 'If a bad deploy is hurting users, you should find the root cause before rolling back, so you don’t lose the evidence.', answer: false,
      explain: 'Mitigate first. The logs, traces and the deploy diff are still there after a rollback, and you can reproduce the bug in staging. Users shouldn’t wait while you investigate.' },

    { type: 'order', prompt: 'Put the steps of handling a production bug in order.',
      items: ['Acknowledge the alert so others know you’re on it', 'Check dashboards: since when, and where?', 'Ask what changed around that time', 'Mitigate: roll back or turn off the flag', 'Confirm on the dashboard that it recovered', 'Reproduce safely and find the root cause', 'Write it up, with follow-up tickets'],
      explain: 'Understand the scope, link it to a change, stop the harm and confirm, *then* investigate properly away from production, and finally share what you learned.' },

    { type: 'mcq', q: 'Errors jumped at 13:58. `accounts-api` v2.8.0 went out at 13:57, and nothing else changed. Users are affected right now. Best next step?',
      options: ['Roll back to v2.7.3, confirm recovery, then investigate', 'Read the v2.8.0 diff until you find the bug, then fix forward', 'Attach a debugger to a production pod to see what’s happening', 'Restart all the pods in case it’s a memory problem'],
      answer: 0,
      why: [null, 'Users keep failing while you read. Fix forward only when the fix is tiny and obvious.', 'Breakpoints in production freeze real requests, and you shouldn’t experiment on live data.', 'A guess with no evidence behind it, and the new code is still running afterwards.'],
      explain: 'A deploy one minute before the errors is the prime suspect, and rollback is the quickest way to stop the harm. The evidence stays in the logs and the diff for later.' },

    { type: 'cloze', text: 'Under pressure: first ask what {{changed}}. Then {{mitigate}}, for example by rolling back or switching off the feature flag. Reproduce the bug in {{staging}} with test data, never by experimenting in production. Finally, write a {{blameless}} write-up with follow-ups.',
      distractors: ['broke', 'debug', 'production', 'detailed', 'restart'],
      explain: 'What changed → stop the harm → investigate safely → share what you learned, without blaming individuals.' },

    { type: 'scenario', title: 'Friday, 16:40: the reminder emails stop',
      intro: 'You’re on call. The `notifications` service’s error rate jumps from 0.2% to 35%. Appointment reminders aren’t going out, and tomorrow is a busy clinic day.',
      meters: { 'patients reached': 70, 'team calm': 70 },
      steps: [
        { text: 'The dashboard shows errors started at 16:31. What do you check first?',
          choices: [
            { label: 'What changed around 16:31: deploys, config, traffic and dependencies', score: 2, effects: { 'team calm': 10 }, feedback: 'No deploys and no config changes. But outgoing request volume to the email provider tripled at 16:30, and most responses are `429 Too Many Requests`.' },
            { label: 'Start reading the notifications code', score: 0, effects: { 'patients reached': -15 }, feedback: 'Nobody changed the code. Twenty minutes later you’re still reading, and the queue keeps growing.' },
            { label: 'Restart the service', score: 1, effects: { 'patients reached': -5 }, feedback: 'Errors carry on straight after the restart. At least you’ve ruled one thing out, but it cost time.' }
          ] },
        { text: 'A marketing campaign queued 150,000 emails at 16:30, so the provider is rate-limiting **all** your emails, reminders included. How do you mitigate?',
          choices: [
            { label: 'Pause the campaign sends (they have a flag) so reminders get through', score: 2, effects: { 'patients reached': 25, 'team calm': 10 }, feedback: 'Within minutes the 429s stop and reminders flow. The campaign can resume later at a gentler rate.' },
            { label: 'Retry every failed email immediately, in a loop', score: 0, effects: { 'patients reached': -20, 'team calm': -15 }, feedback: 'Retrying into a rate limit makes it worse: more requests, more 429s. This is how a retry storm starts.' },
            { label: 'Ask the provider to raise your limit', score: 1, effects: { 'team calm': -5 }, feedback: 'Worth asking, but it won’t happen on a Friday evening. Stop the harm with what you control first.' }
          ] },
        { text: 'Reminders are flowing again. It’s 17:30. What now?',
          choices: [
            { label: 'Post a short write-up: impact, cause, mitigation, and follow-ups such as separate sending limits for reminders', score: 2, effects: { 'team calm': 15 }, feedback: 'Factual and blameless: the system let marketing traffic starve critical traffic. The follow-up tickets mean it won’t happen again next campaign.' },
            { label: 'Go home; it’s fixed', score: 0, effects: { 'team calm': -15 }, feedback: 'The next campaign will cause exactly the same outage, and nobody will know why.' },
            { label: 'Message the marketing team asking who scheduled it', score: 0, effects: { 'team calm': -20 }, feedback: 'Blame doesn’t fix systems. They did nothing wrong: nothing stopped campaigns from sharing the reminders’ limit.' }
          ] }
      ],
      outro: 'What changed (traffic) → which dependency (the email provider) → mitigate with a flag → write it up. No code changed all afternoon, and that’s normal in production.' },

    { type: 'explain', prompt: 'You’re on call and just rolled back a bad deploy. Write the short update you’d post in the incident channel.',
      model: 'Since 13:58 about 6% of address saves were failing with 500 errors. The cause looks like accounts-api v2.8.0, deployed at 13:57. I rolled back to v2.7.3 at 14:12 and the error rate was back to normal by 14:19. No data was lost. I’m reproducing it in staging now and will post the root cause and follow-ups in the ticket.',
      keywords: ['impact', 'since', 'rolled back', 'recovered', 'cause', 'next steps'] }
  ],

  flashcards: [
    { q: 'What is the first question in production debugging?', a: 'What changed? Deploys, config, traffic and dependencies, lined up against when the graphs went wrong.' },
    { q: 'Dashboards vs traces vs logs?', a: 'Dashboards: is something wrong, since when, where. Traces: which hop. Logs: exactly what happened in that service.' },
    { q: 'Why mitigate before finding the root cause?', a: 'Users are affected now; the evidence survives a rollback, so you can investigate after the harm stops.' },
    { q: 'Rollback vs roll forward?', a: 'Rollback redeploys the last good version. Roll forward ships a new fix. Prefer rollback unless the fix is tiny or rollback is impossible.' },
    { q: 'What goes in a production bug write-up?', a: 'Summary, impact, trigger, root cause, mitigation, fix and follow-up tickets, written without blame.' }
  ],

  glossary: [
    { term: 'Rollback (deploy)', def: 'Redeploying the previous, known-good version of a service to undo a bad release.', like: 'Putting the old tyres back on when the new ones rattle.', aka: ['roll back', 'revert a deploy'] },
    { term: 'Roll forward', def: 'Fixing a bad release by shipping a new version with the fix, instead of going back to the old one.', aka: ['fix forward'] },
    { term: 'On-call', def: 'Being the person responsible for responding to alerts for a service during a set period, including out of hours.', like: 'The duty doctor for a hospital ward.', aka: ['on call', 'on-call rota'] },
    { term: 'Dashboard', def: 'A page of live graphs (error rate, latency, traffic) for a service, used to see whether something is wrong and since when.', like: 'A car’s instrument panel.' },
    { term: 'Trace waterfall', def: 'The usual way tracing tools draw a trace: nested bars, one per span, showing where a request spent its time.', like: 'A Gantt chart of one request.' },
    { term: 'Staging environment', def: 'A copy of production with test data, used to try changes and reproduce bugs safely before they reach real users.', like: 'A dress rehearsal.', aka: ['staging', 'pre-production', 'pre-prod'] },
    { term: 'Anonymised data', def: 'Data with personal details removed or replaced so it can be used for testing without exposing real people.', aka: ['masked data', 'de-identified data'] }
  ],

  takeaways: [
    'Ask **what changed**: deploys, config, traffic, dependencies, and time.',
    'Dashboards say when and where; traces say which hop; logs say what.',
    '**Mitigate first** (rollback or flag), then diagnose, away from production.',
    'Write it up: impact, cause, fix, follow-ups. Blameless.'
  ],

  links: [
    { label: 'pkg.go.dev: net/http', url: 'https://pkg.go.dev/net/http' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.boss('dev-debugging', {
  title: 'The Heisenbug of Ward 9',
  intro: 'A bug that only appears for real patients, only some of the time, and vanishes the moment you look. Reproduce it, read its errors, corner it with the right tools and handle it in production.',
  questions: [
    { type: 'order', prompt: 'A bug report lands. Put your first moves in order.',
      items: ['Get exact steps to reproduce and an example request ID', 'Reproduce it yourself, ideally as a failing test', 'Shrink it to a minimal reproduction', 'Write down one hypothesis', 'Change one thing and observe'],
      explain: 'Evidence, then a reproduction, then make it small, then test one guess at a time. Each step makes the next one cheaper.' },

    { type: 'spot', prompt: 'Tap the line that tells you the actual cause.',
      code: { lang: 'text', src: `
        book appointment:
          reserve slot:
            put item:
              operation error DynamoDB: PutItem,
              https response error StatusCode: 400,
              ConditionalCheckFailedException:
                The conditional request failed` },
      lines: [6, 7],
      explain: 'The innermost part is the cause: the write’s condition was false (for example, the slot was already reserved). The outer lines say where: booking an appointment, reserving a slot, writing an item.' },

    { type: 'cloze', code: true, text: `
      if err != nil {
      	return fmt.Errorf("reserve slot: {{%w}}", err)
      }
      // in the handler:
      if errors.{{Is}}(err, ErrSlotTaken) {
      	http.Error(w, "slot taken", http.StatusConflict)
      }`,
      distractors: ['%v', '%s', 'As', 'Unwrap'],
      explain: '`%w` keeps the original error in the chain. `errors.Is` checks the chain for one specific error *value* such as `ErrSlotTaken`; `errors.As` is for finding an error of a *type*.' },

    { type: 'bucket', prompt: 'Which usual suspect does each clue point to?',
      buckets: ['Config', 'Data', 'Time', 'Concurrency'],
      items: [
        ['Fails only in production; staging is identical code', 0],
        ['Only patients with two surnames are affected', 1],
        ['Broke on 29 February', 2],
        ['Happens under load, never when stepping in a debugger', 3],
        ['A secret was rotated yesterday', 0],
        ['Tokens issued just before midnight are rejected', 2]
      ],
      explain: 'Environment differences → config. A group of records → data. A date or moment → time. Load and timing-sensitive → concurrency.' },

    { type: 'mcq', q: 'Your logs show 4,000 `verify token: no signing key` errors. Scrolling up, the first error since the last healthy minute is `load JWKS: config: COGNITO_POOL_ID is empty`. What do you fix?',
      options: ['The missing `COGNITO_POOL_ID` setting', 'The token verification code', 'The clients sending bad tokens', 'The log level, to cut the noise'],
      answer: 0,
      why: [null, 'It’s failing because it never got any keys. The fallout, not the cause.', 'The tokens are probably fine; the service can’t load the keys to check them.', 'Quieter logs hide the problem; they don’t fix it.'],
      explain: 'The first error is the cause; the thousands after it are fallout. With the pool ID set, the keys load and the verification errors stop.' },

    { type: 'match', prompt: 'Match the question to the tool that answers it.',
      pairs: [
        ['When did it break?', 'git bisect'],
        ['What are the values at line 42?', 'A debugger such as Delve'],
        ['Is it the app or the API?', 'curl'],
        ['Which service in the chain is slow?', 'A trace'],
        ['Why is the service hanging?', 'A goroutine dump']
      ] },

    { type: 'estimate', q: 'git bisect between a good and a bad commit **4,000** commits apart. About how many test runs?',
      answer: 12, unit: 'test runs', min: 1, max: 4000, tolerance: 1.5,
      explain: 'log₂(4,000) is just under 12 (2¹² = 4,096). Each run halves what’s left.' },

    { type: 'short', q: 'Which `git bisect` subcommand do you use when the checked-out commit doesn’t build and can’t be tested?', accept: ['skip', 'git bisect skip', 'bisect skip'],
      explain: '`git bisect skip` tells Git you can’t judge this commit; it picks a neighbour so the search can continue without a wrong mark.' },

    { type: 'ab', q: 'Production checkout is failing after a deploy 5 minutes ago. Which first response is better?',
      a: { lang: 'text', label: 'Investigate first', src: `
        1. Open the diff of the new release
        2. Find the bug and write a fix
        3. Get it reviewed and deploy it
        4. Check the dashboard` },
      b: { lang: 'text', label: 'Mitigate first', src: `
        1. Roll back to the previous release
        2. Confirm recovery on the dashboard
        3. Reproduce the bug in staging
        4. Fix it with a test, then redeploy` },
      answer: 'b',
      explain: 'Rolling back stops the harm in minutes, and the evidence (logs, traces, the diff) is still there afterwards. Investigating first leaves users failing for as long as the fix takes.' },

    { type: 'multi', q: 'Which of these are safe ways to investigate a production-only bug? Pick all that apply.',
      options: ['Filter logs by the failing request’s ID', 'Read the trace for a slow request', 'Reproduce the request’s shape in staging with test data', 'Set a breakpoint in the live service', 'Edit the code directly on a production server', 'Try the fix with a real patient’s account'],
      answers: [0, 1, 2],
      explain: 'Read the evidence production already gives you, then reproduce away from it. Breakpoints freeze real requests, hand edits are unreviewed and vanish, and real patient data must not be used for experiments.' },

    { type: 'tf', statement: 'A 504 from your API gateway usually means the service behind the gateway was too slow to answer.', answer: true,
      explain: '504 Gateway Timeout means the proxy gave up waiting for the upstream service. Look at that service’s latency and its own dependencies.' },

    { type: 'tf', statement: 'In a Go goroutine dump, `[chan receive, 14 minutes]` tells you that goroutine has been waiting on a channel for about 14 minutes.', answer: true,
      explain: 'The brackets show what each goroutine is waiting for and, once it’s been more than a minute, roughly how long. Long waits on locks or channels are the classic sign of a deadlock or a stuck dependency.' }
  ]
});

KS.sheet('dev-debugging', {
  title: 'Debugging cheat sheet',
  sections: [
    { title: 'The loop', md: `1. **Reproduce** on purpose (best: a failing test)
      2. **Shrink** to a minimal reproduction
      3. **One hypothesis**, written down
      4. **One change**, then observe; undo what didn’t help
      5. **Record** it in a debugging log
      6. **Fix the cause**, keep the test

      Stuck 30–60 min with nothing new? Explain it out loud, take a break, or ask with your log in hand.` },
    { title: 'Usual suspects', md: `| Suspect | Smells like |
      |---|---|
      | Config | Works in staging, not prod |
      | Data | Only some users or records |
      | Time | Midnight, month-end, clock change, expiry |
      | Concurrency | Sometimes, under load, never in a debugger |
      | Versions | After an upgrade or deploy |` },
    { title: 'Reading errors', md: `- **Error chain** \`a: b: cause\`: outer context → true cause at the **end**
      - \`fmt.Errorf("doing x: %w", err)\` wraps; \`%v\` flattens
      - \`errors.Is(err, ErrX)\` = this value? \`errors.As(err, &t)\` = this type?
      - **Panic**: read the message, then the top frame in *your* code → \`file.go:line\`
      - **Hang**: goroutine dump (\`kill -QUIT <pid>\` or pprof)
      - Many errors? Find the **first** one
      - Follow one request by **request ID**` },
    { title: 'Status codes as clues', md: `| Code | Look at |
      |---|---|
      | 400/422 | Your request body; the error names the field |
      | 401 / 403 | Token / permissions |
      | 404 | Path, version prefix, ID |
      | 409 | Existing state (conditional write failed?) |
      | 429 | Back off, \`Retry-After\` |
      | 500 | Their logs, by request ID |
      | 502 / 504 | The service behind the gateway |` },
    { title: 'Tools', md: `| Need | Tool |
      |---|---|
      | What happened | Targeted \`slog\` line with values and IDs |
      | Values right now | \`dlv test ./pkg -- -test.run TestX\`; \`break\`, \`continue\`, \`next\`, \`step\`, \`print\`, \`locals\` |
      | When it broke | \`git bisect start / bad / good v1.14.0\`, \`run\`, \`skip\`, \`reset\` (≈ log₂N runs) |
      | App or API | \`curl -i\` / \`-v\`, pipe to \`jq\` |
      | What’s stored | Read-only \`SELECT\`, \`aws dynamodb get-item\` |
      | What differs | \`git diff v1 v2 -- path\`, env diff |` },
    { title: 'In production', md: `1. Acknowledge the alert
      2. Dashboards: since when, where?
      3. **What changed?** Deploys, config, traffic, dependencies (and time)
      4. **Mitigate**: rollback or flag off; confirm recovery
      5. Traces → which hop; logs → what exactly
      6. Reproduce in staging with test data. No breakpoints or hand edits in prod
      7. Write-up: impact, root cause, mitigation, fix, follow-ups. Blameless` }
  ]
});
