// Module: go-concurrency — Concurrency in Go
// World: Go in Practice. Lessons: go-goroutines, go-select-patterns, go-sync, go-context, go-races-leaks.

KS.lesson('go-goroutines', {
  eli5: 'A goroutine is a function Go runs alongside everything else, and a channel is the pipe goroutines use to pass results to each other without stepping on each other’s toes.',

  cards: [
    { kind: 'concept', title: 'Three slow calls, one after another',
      body: `Your first ticket at Juniper Health: *"address-lookup p95 is 900 ms. Make it faster."* (p95 means 95% of requests are quicker than that.)

        You open the handler. It asks **three** postcode providers for matches, one after another. Each takes about 300 ms, and almost all of that is *waiting* on the network.

        Nothing about provider B depends on provider A’s answer. So why wait? If all three calls ran at the same time, the whole thing would take roughly as long as the **slowest one**, not the sum.

        In Go, "run this at the same time" is two letters: \`go\`. This lesson is about that keyword and the pipes, called **channels**, that bring the results back.` },

    { kind: 'metaphor', title: 'Kitchen tickets and the pass',
      body: `Think of a restaurant kitchen. The head chef does not cook every dish personally. They shout "one risotto!" and a cook starts on it. That cook is a **goroutine**: a task running independently.

        Finished dishes come back through **the pass**, the hatch between kitchen and waiters. That hatch is a **channel**.

        - An **unbuffered** channel is a pass with no shelf: the cook holds the plate until a waiter takes it, hand to hand.
        - A **buffered** channel has a shelf with a few slots: the cook can put a plate down and go back to cooking, until the shelf is full.

        Goroutines are cheap, like hiring a cook for ten seconds. Go programs routinely run thousands.` },

    { kind: 'code', title: 'Fan the calls out, collect the answers',
      body: 'This is the address-lookup fix in miniature. Tap the highlighted lines.',
      code: { lang: 'go', src: `
        func lookupAll(postcode string) []Match {
            providers := []Provider{provA, provB, provC}
            ch := make(chan []Match, len(providers))

            for _, p := range providers {
                go func() {
                    ch <- p.Lookup(postcode)
                }()
            }

            var all []Match
            for range providers {
                all = append(all, <-ch...)
            }
            return all
        }`,
        notes: {
          3: '`make(chan T, n)` creates a **buffered** channel with room for `n` values. Here: one slot per provider, so no sender ever has to wait.',
          6: '`go` starts the function in a new goroutine and moves on **immediately**. The loop finishes in microseconds.',
          7: '`ch <- v` **sends** a value into the channel.',
          12: 'Receive exactly as many results as goroutines we started.',
          13: '`<-ch` **receives**. It blocks (waits) until a value is there. The `...` spreads the slice into `append`.'
        } },
      note: 'Since Go 1.22, each loop iteration gets its own `p`, so capturing it in the goroutine is safe. Older code passed it as an argument: `go func(p Provider) {…}(p)`.' },

    { kind: 'compare', title: 'Unbuffered vs buffered channels',
      body: 'Both are channels of the same type. The only difference is whether there is a shelf.',
      cols: ['Unbuffered `make(chan T)`', 'Buffered `make(chan T, 3)`'],
      rows: [
        ['Send blocks until…', 'a receiver takes the value', 'there is a free slot'],
        ['Receive blocks until…', 'a sender arrives', 'there is a value in the buffer'],
        ['What it gives you', 'a handshake: both sides meet', 'some slack between fast and slow sides'],
        ['Typical use', 'signalling “done”, strict hand-offs', 'collecting a known number of results'],
        ['Common mistake', 'nobody receives, sender stuck forever', 'using a big buffer to hide a slow consumer']
      ] },

    { kind: 'sequence', title: 'An unbuffered hand-off, step by step',
      body: 'Two goroutines meet at an unbuffered channel. Watch who waits for whom.',
      actors: [{ name: 'main', icon: '🧑‍🍳' }, { name: 'channel', icon: '🪟' }, { name: 'worker', icon: '👩‍🍳' }],
      steps: [
        { at: 0, label: 'ch := make(chan int)', note: 'main makes an **unbuffered** channel: no shelf at all.' },
        { at: 0, label: 'go worker(ch)', note: 'main starts the worker goroutine. Both now run independently.' },
        { from: 0, to: 1, label: 'v := <-ch  (waiting…)', dashed: true, note: 'main reaches the receive first. Nothing has been sent, so main **blocks** right here.' },
        { at: 2, label: 'computes the answer', note: 'Meanwhile the worker does its job. main is parked, using no CPU.' },
        { from: 2, to: 1, label: 'ch <- 42', note: 'The worker sends. Because main is already waiting, the hand-off happens at once.' },
        { from: 1, to: 0, label: '42', note: 'main receives 42 and carries on. **Both** sides were at the hatch at the same moment: that is the handshake.' },
        { note: 'If the worker had sent first, *it* would have been the one waiting. With no shelf, whoever arrives first waits for the other.' }
      ] },

    { kind: 'code', title: 'Closing a channel and ranging over it',
      body: 'When a sender has no more values, it can **close** the channel. Receivers can then tell "no more is coming".',
      code: { lang: 'go', src: `
        func produce(ids []string) <-chan string {
            out := make(chan string)
            go func() {
                defer close(out)
                for _, id := range ids {
                    out <- id
                }
            }()
            return out
        }

        for id := range produce(ids) {
            fmt.Println("resending to", id)
        }

        v, ok := <-out // ok == false: closed and empty`,
        notes: {
          1: '`<-chan string` is a **receive-only** channel type. Callers can read from it but cannot send or close.',
          4: 'The goroutine that sends is the one that closes, and `defer` makes sure it happens even on an early return.',
          12: '`range` over a channel keeps receiving until the channel is **closed and empty**. Forget to close and this loop waits forever.',
          16: 'The two-value receive. After close, you get the zero value (`""`) and `ok == false`.'
        } } },

    { kind: 'pitfall', title: 'Who closes? The sender. Only once.',
      body: `Closing is a message to **receivers**: "nothing else is coming". So the rule is:

        - **The sender closes**, never the receiver. A receiver cannot know whether another value is on its way.
        - **Sending on a closed channel panics** (crashes the goroutine, and the program with it).
        - **Closing twice panics** too.
        - Receiving from a closed channel never blocks: you get any leftover buffered values, then zero values with \`ok == false\`.

        With **several senders**, none of them can safely close alone. The usual fix is a separate goroutine that waits for all senders to finish, then closes once. You will build exactly that in the next lesson.

        And you do not *have* to close every channel. Close only when a receiver needs to know the stream has ended.` },

    { kind: 'deep', title: 'Nil channels block forever (on purpose)',
      body: `A channel variable you declared but never \`make\`-d is **nil**: \`var ch chan int\`.

        | Operation | On a nil channel |
        |---|---|
        | send \`ch <- v\` | blocks forever |
        | receive \`<-ch\` | blocks forever |
        | \`close(ch)\` | panics |

        That sounds like a bug factory, and by accident it is: a struct field you forgot to initialise will freeze whoever touches it.

        But it is also a tool. In the next lesson’s \`select\`, setting a channel variable to \`nil\` **switches off** that case, which is handy when one input has finished and you want to keep reading the others.` },

    { kind: 'pitfall', title: 'When main returns, everyone goes home',
      body: `A Go program ends when \`main\` returns. Any goroutines still running are **stopped mid-sentence**, with no clean-up and no warning.

        \`\`\`go
        func main() {
            go sendWelcomeEmail(user)
        } // program exits; the email may never be sent
        \`\`\`

        The same trap exists in servers and tests: if nothing **waits** for a goroutine, you have no idea whether it finished. A channel receive is one way to wait. \`sync.WaitGroup\` (two lessons on) is another.

        Rule of thumb from experienced Go teams: **before you write \`go\`, know how that goroutine will end**, and who is waiting for it.` },

    { kind: 'tip', title: 'What to search for',
      body: `When you meet goroutines and channels at work, these searches find good answers fast:

        - \`go buffered vs unbuffered channel\`
        - \`go who should close a channel\`
        - \`go range over channel close\`
        - \`go nil channel block forever\`
        - \`go 1.22 loop variable goroutine\`

        Read **"Concurrency" in Effective Go** and the channel section of **the Go language specification** on go.dev. The Practice page has a worker-pool exercise (06) that uses all of this.` }
  ],

  activities: [
    { type: 'tf', after: 1, statement: 'Starting a goroutine is expensive, so Go programs should keep to a handful of them.', answer: false,
      explain: 'Goroutines are cheap: they start small and are scheduled by the Go runtime, not the operating system. Programs routinely run thousands. The real limits are usually what the goroutines *do*, such as how many calls they make to a downstream service.' },

    { type: 'cloze', after: 2, code: true, text: 'ch := {{make}}(chan Result, 3)\nfor _, p := range providers {\n    {{go}} func() {\n        ch {{<-}} p.Lookup(postcode)\n    }()\n}',
      distractors: ['new', 'async', 'defer', '->'],
      explain: '`make` creates the channel (here with a buffer of 3), `go` starts each call in its own goroutine, and `ch <- v` sends. Go has no `async` keyword and no `->` operator.' },

    { type: 'mcq', after: 4, q: 'On an **unbuffered** channel, a worker sends a value but nothing is receiving yet. What does the worker do?',
      options: ['Waits at the send until a receiver takes the value', 'Drops the value and carries on with its work', 'Panics, because nobody is listening on the channel', 'Stores the value and continues, like a buffer of one'],
      answer: 0,
      why: [null, 'Channels never silently drop values.', 'Panics come from sending on a *closed* channel, not an empty-handed one.', 'That is what a buffered channel of size 1 would do. Unbuffered has no shelf.'],
      explain: 'An unbuffered channel is a handshake: the sender blocks until a receiver is there. Whoever arrives first waits for the other.' },

    { type: 'bucket', prompt: 'What happens? Sort each channel operation.', buckets: ['Blocks (waits)', 'Panics', 'Returns straight away'],
      items: [['Send on a nil channel', 0], ['Receive from a nil channel', 0], ['Send on a full buffered channel', 0], ['Send on a closed channel', 1], ['Close a channel that is already closed', 1], ['Close a nil channel', 1], ['Receive from a closed, empty channel', 2], ['Send on a buffered channel with free slots', 2]],
      explain: 'Nil channels block forever; closed channels panic on send or close but return zero values on receive; buffered channels only block when full (send) or empty (receive).' },

    { type: 'spot', prompt: 'This code will crash in production sooner or later. Tap the line that breaks the closing rule.',
      code: { lang: 'go', src: `
        func consume(jobs chan Job) {
            for j := range jobs {
                if j.Last {
                    close(jobs)
                    return
                }
                handle(j)
            }
        }` },
      lines: [4],
      explain: 'The **receiver** is closing the channel. The sender has no idea, and its next `jobs <- j` will panic with "send on closed channel". Only the sending side should close, once it knows nothing else is coming.' },

    { type: 'ab', q: 'A function starts one goroutine per provider and returns all the results. Which version is safer?',
      a: { lang: 'go', label: 'Collect exactly n', src: `
        ch := make(chan []Match, len(ps))
        for _, p := range ps {
            go func() { ch <- p.Lookup(pc) }()
        }
        for range ps {
            all = append(all, <-ch...)
        }` },
      b: { lang: 'go', label: 'Range until closed', src: `
        ch := make(chan []Match)
        for _, p := range ps {
            go func() { ch <- p.Lookup(pc) }()
        }
        for m := range ch {
            all = append(all, m...)
        }` },
      answer: 'a',
      explain: 'Nobody ever closes the channel in "Range until closed", so the `range` loop waits forever after the last result: the function never returns. "Collect exactly n" receives one value per goroutine and stops, and its buffer means no sender is ever stuck.' },

    { type: 'short', q: 'Which built-in function tells receivers that no more values will be sent on a channel?', accept: ['close', 'close()'], hint: 'Five letters.',
      explain: '`close(ch)` marks the channel as finished. `range` loops then end, and two-value receives report `ok == false`. Only the sender should call it.' },

    { type: 'scenario', title: 'The welcome email that never arrives', intro: 'A ticket lands: *"Bug: some new sign-ups never get the welcome email. No errors in the logs."* The handler in `accounts-auth` looks like this: it saves the user, then runs `go sendWelcome(u)` and returns `201 Created`.',
      meters: { 'emails delivered': 70, 'confidence': 50 },
      steps: [
        { text: 'You suspect the goroutine. What do you check first?',
          choices: [
            { label: 'Whether anything waits for the goroutine or handles its error', score: 2, effects: { confidence: 20 }, feedback: 'Right question. `sendWelcome` returns an error, but nobody receives it: failures vanish. And during a deploy, the process can exit before the goroutine finishes.' },
            { label: 'Whether the email provider is down', score: 1, effects: { confidence: 5 }, feedback: 'Worth a glance, but it would not explain *no errors in the logs*. The errors are being thrown away, which is the deeper bug.' },
            { label: 'Add `time.Sleep(2 * time.Second)` after the `go` line', score: 0, effects: { confidence: -15, 'emails delivered': -5 }, feedback: 'That slows every sign-up by two seconds and still does not guarantee delivery or report failures. Sleeping is never synchronisation.' }
          ] },
        { text: 'The tech lead asks how the email should be sent so failures are visible and nothing is lost on shutdown.',
          choices: [
            { label: 'Put a "send welcome" job on a queue; a worker sends it and retries', score: 2, effects: { 'emails delivered': 25, confidence: 10 }, feedback: 'A durable queue survives restarts and gives you retries and visibility. Fire-and-forget goroutines are fine for truly optional work, not for things a ticket promises.' },
            { label: 'Keep the goroutine but log the error inside it', score: 1, effects: { 'emails delivered': 5, confidence: 10 }, feedback: 'Better: failures become visible. But an email still disappears if the pod (container) is stopped mid-send.' },
            { label: 'Start ten goroutines so at least one succeeds', score: 0, effects: { 'emails delivered': -10, confidence: -20 }, feedback: 'Now some users get ten welcome emails, and nobody is still waiting for any of them.' }
          ] }
      ],
      outro: 'Before writing `go`, answer two questions: **how does this goroutine end, and who finds out if it fails?**' }
  ],

  flashcards: [
    { q: 'What does the `go` keyword do?', a: 'Starts a function call in a new goroutine and returns immediately, without waiting for it.' },
    { q: 'Unbuffered vs buffered channel?', a: 'Unbuffered: a send waits until a receiver takes it (a handshake). Buffered: a send only waits when the buffer is full.' },
    { q: 'Who should close a channel, and why?', a: 'The sender, because only the sender knows nothing else is coming. Sending on or re-closing a closed channel panics.' },
    { q: 'What happens to `for v := range ch` if nobody closes `ch`?', a: 'After the last value it waits forever, because range only ends when the channel is closed and empty.' },
    { q: 'What do operations on a nil channel do?', a: 'Send and receive block forever; close panics.' }
  ],

  glossary: [
    { term: 'go statement', def: 'The `go` keyword in front of a function call, which starts that call in a new goroutine and carries on without waiting.', like: 'Shouting an order to a cook and walking away.' },
    { term: 'Unbuffered channel', def: 'A channel made with `make(chan T)`, with no storage: each send waits until a receiver takes the value.', like: 'Handing a plate directly to a waiter.' },
    { term: 'Buffered channel', def: 'A channel made with `make(chan T, n)` that can hold up to n values, so sends only wait when it is full.', like: 'A shelf at the pass with a few slots.' },
    { term: 'Closed channel', def: 'A channel on which `close` has been called. Receives drain what is left, then return the zero value with ok false; sends panic.', like: 'A shop with the sign turned to “closed”: you can collect old orders, not place new ones.' },
    { term: 'Nil channel', def: 'A channel variable that was declared but never made. Sending or receiving on it blocks forever; closing it panics.', like: 'A hatch that has been bricked up.' },
    { term: 'Blocking', def: 'When a goroutine pauses at an operation (a send, a receive, a lock) until something else happens. It uses no CPU while it waits.', like: 'Standing at the bus stop until the bus comes.' },
    { term: 'Receive-only channel', def: 'A channel type written `<-chan T` that can only be read from, used to stop callers sending or closing.', aka: ['<-chan', 'directional channel'], like: 'A letterbox you can take post out of but not post into.' }
  ],

  takeaways: [
    '`go f()` starts f in a goroutine and moves on at once. Goroutines are cheap.',
    'Unbuffered channels are a handshake; buffered ones add a shelf of slack.',
    'The **sender** closes, once. `range` over a channel ends only when it is closed.',
    'Before writing `go`, know how the goroutine ends and who waits for it.'
  ],

  links: [
    { label: 'Effective Go', url: 'https://go.dev/doc/effective_go' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.lesson('go-select-patterns', {
  eli5: '`select` lets a goroutine wait on several channels at once and react to whichever is ready first, and a few standard shapes built from it (worker pools, pipelines, timeouts) cover most real concurrent code.',

  cards: [
    { kind: 'concept', title: 'The SMS provider that sometimes just… hangs',
      body: `The \`notifications\` service sends one-time codes by SMS through an outside provider. Usually it answers in 200 ms. Twice a week it does not answer **at all**, and the goroutine waiting for it sits there forever while the user stares at "Sending code…".

        What you want is: *"wait for the reply **or** for 3 seconds, whichever comes first."*

        A plain receive \`<-reply\` can only wait for one thing. Go’s \`select\` statement waits for **several** channel operations at once and runs the first one that is ready.

        That one statement is the building block of timeouts, worker pools, pipelines and most other patterns in this lesson.` },

    { kind: 'metaphor', title: 'The receptionist with three phone lines',
      body: `A receptionist sits in front of three phone lines and a kitchen timer. They do not decide in advance which line to answer. They wait, and **whichever rings first** gets picked up.

        - If two ring at the same moment, they pick one at random (no line gets favoured forever).
        - If the timer goes off first, they give up waiting and do something else.
        - If they have a "do something else if nothing is ringing" rule, they never wait at all.

        That is \`select\`: several \`case\`s, each a send or receive, and Go runs whichever is ready. A **nil** channel is a line that has been unplugged: it never rings.` },

    { kind: 'code', title: 'A timeout with select and time.After',
      body: 'Wait for the provider’s answer, or give up after 3 seconds. Tap the lines.',
      code: { lang: 'go', src: `
        func sendCode(p SMSProvider, to, code string) error {
            done := make(chan error, 1)
            go func() { done <- p.Send(to, code) }()

            select {
            case err := <-done:
                return err
            case <-time.After(3 * time.Second):
                return errors.New("sms provider timed out")
            }
        }`,
        notes: {
          2: 'A buffer of **1** matters: if we time out and leave, the goroutine can still drop its result on the shelf and exit, instead of waiting forever. (Lesson 5 calls that a leak.)',
          5: '`select` blocks until **one** case can proceed, then runs only that case.',
          8: '`time.After(d)` returns a channel that receives a value once `d` has passed. It is a kitchen timer you can put in a `select`.',
          9: 'We stop *waiting*, but the provider call itself is still running. Proper cancellation needs `context` (two lessons on).'
        } },
      note: 'Add `default:` to a select and it never blocks: if no case is ready, `default` runs at once. Useful for "try to send, otherwise drop and count it".' },

    { kind: 'diagram', title: 'A worker pool',
      body: 'A fixed number of workers take jobs from one channel and put results on another. The pool size caps how much happens at once.',
      nodes: [
        { id: 'prod', label: 'Producer', icon: '📥', x: 1, y: 0 },
        { id: 'jobs', label: 'jobs channel', icon: '📬', x: 1, y: 1, tone: 'info' },
        { id: 'w1', label: 'worker 1', icon: '👷', x: 0, y: 2, tone: 'accent' },
        { id: 'w2', label: 'worker 2', icon: '👷', x: 1, y: 2, tone: 'accent' },
        { id: 'w3', label: 'worker 3', icon: '👷', x: 2, y: 2, tone: 'accent' },
        { id: 'res', label: 'results channel', icon: '📤', x: 1, y: 3, tone: 'info' },
        { id: 'coll', label: 'Collector', icon: '🧺', x: 1, y: 4 }
      ],
      edges: [
        { from: 'prod', to: 'jobs', label: 'send jobs' },
        { from: 'jobs', to: 'w1' }, { from: 'jobs', to: 'w2', label: 'fan-out' }, { from: 'jobs', to: 'w3' },
        { from: 'w1', to: 'res' }, { from: 'w2', to: 'res', label: 'fan-in' }, { from: 'w3', to: 'res' },
        { from: 'res', to: 'coll', label: 'range' }
      ],
      caption: 'Fan-out: one channel feeds many workers. Fan-in: many workers feed one channel.' },

    { kind: 'code', title: 'The worker pool in Go',
      body: 'Three workers, one jobs channel, one results channel. `sync.WaitGroup` counts running goroutines; the next lesson covers it properly.',
      code: { lang: 'go', src: `
        jobs := make(chan Order)
        results := make(chan Receipt)

        var wg sync.WaitGroup
        for w := 0; w < 3; w++ {
            wg.Add(1)
            go func() {
                defer wg.Done()
                for o := range jobs {
                    results <- process(o)
                }
            }()
        }

        go func() {
            for _, o := range orders { jobs <- o }
            close(jobs)
        }()
        go func() { wg.Wait(); close(results) }()

        for r := range results { save(r) }`,
        notes: {
          9: 'Each worker loops until `jobs` is closed. Three workers pulling from one channel is **fan-out**: each job goes to exactly one worker.',
          10: 'All workers send to the same `results` channel: **fan-in**.',
          17: 'The producer is the only sender on `jobs`, so it closes it.',
          19: 'Three senders share `results`, so none can close it. A separate goroutine waits for all of them, then closes once.',
          21: 'Ends cleanly because `results` gets closed.'
        } } },

    { kind: 'concept', title: 'Pipelines: stages joined by channels',
      body: `A **pipeline** is a chain of stages. Each stage is a goroutine that receives from one channel, does one job and sends to the next.

        \`\`\`go
        rows := readCSV(file)          // <-chan Row
        valid := validate(rows)        // <-chan Row
        saved := saveBatches(valid)    // <-chan Result
        \`\`\`

        Each function starts a goroutine and returns its output channel. Stages run **at the same time**: while row 900 is being saved, row 901 is being validated and row 902 read.

        Unbuffered channels between stages give you **backpressure** for free: if saving is slow, validation waits, and reading waits behind it. Nothing piles up in memory.

        Each stage closes its output when its input is closed, so the "end" signal flows down the line.` },

    { kind: 'code', title: 'Bounded concurrency with a semaphore channel',
      body: 'Sometimes you want "a goroutine per item, but no more than 10 at a time". A buffered channel of empty structs does it.',
      code: { lang: 'go', src: `
        sem := make(chan struct{}, 10)
        var wg sync.WaitGroup

        for _, id := range userIDs {
            wg.Add(1)
            sem <- struct{}{}
            go func() {
                defer wg.Done()
                defer func() { <-sem }()
                refreshProfile(id)
            }()
        }
        wg.Wait()`,
        notes: {
          1: 'A **semaphore**: a counter of permits. Here, 10 slots. `struct{}` takes no memory; only the count matters.',
          6: 'Take a permit before starting. When all 10 are taken, this send blocks, so the loop pauses until someone finishes.',
          9: 'Give the permit back when the work is done, even if it panics or returns early.'
        } },
      note: 'Pool or semaphore? A pool keeps a few long-lived workers; a semaphore starts one goroutine per item but caps how many run at once. Both bound concurrency; pick whichever reads more clearly.' },

    { kind: 'pitfall', title: 'Unbounded fan-out throttles your own database',
      body: `A real-looking incident. A ticket says: *"Backfill \`marketing_opt_in\` for all 80,000 existing users."* Someone writes:

        \`\`\`go
        for _, u := range users {
            go updateUser(ctx, u) // 80,000 at once
        }
        \`\`\`

        Goroutines are cheap, so Go copes. The **database does not**. Eighty thousand simultaneous writes hit DynamoDB, most get **throttled** (rejected with a "slow down" error), the retries pile on, and the live \`accounts-auth\` traffic sharing that table starts failing too.

        Cheap goroutines do not mean cheap downstream calls. When a loop talks to a network service, **bound it**: a pool or a semaphore sized to what the other side can take, and ideally a rate limit.` },

    { kind: 'tip', title: 'What to search for',
      body: `Useful searches for this lesson:

        - \`go select statement timeout time.After\`
        - \`go worker pool pattern\`
        - \`go concurrency patterns pipelines and cancellation\`
        - \`go semaphore buffered channel limit goroutines\`
        - \`go fan-in fan-out channels\`

        Read the **Go blog** posts on pipelines and on concurrency patterns (search the titles on go.dev/blog), and the \`select\` section of **the Go language specification**. The Practice page has exercises for a worker pool (06) and a rate limiter (07).` }
  ],

  activities: [
    { type: 'match', after: 1, prompt: 'Match each `select` behaviour to what it means.',
      pairs: [['Two cases ready at once', 'Go picks one of them at random'], ['No case ready, no default', 'The select blocks until one is ready'], ['No case ready, has a default', 'default runs immediately'], ['A case on a nil channel', 'That case can never be chosen'], ['A case on `time.After(2*time.Second)`', 'Fires once two seconds have passed']] },

    { type: 'cloze', after: 2, code: true, text: '{{select}} {\ncase r := <-replies:\n    return r, nil\ncase <-{{time.After}}(2 * time.Second):\n    return nil, ErrTimeout\n}',
      distractors: ['switch', 'time.Sleep', 'wait', 'time.Now'],
      explain: '`select` waits on channel operations; `switch` compares values. `time.After` returns a channel that fires after the delay, whereas `time.Sleep` just pauses and cannot be one case among several.' },

    { type: 'estimate', after: 4, q: 'A worker pool has **5 workers**. There are **100 jobs**, each taking about **200 ms** of waiting on the network. Roughly how long does the whole batch take?', answer: 4, unit: 'seconds', min: 0.2, max: 100, tolerance: 1.6,
      explain: 'Five run at a time, so 100 ÷ 5 = 20 rounds of 200 ms ≈ **4 seconds**. One at a time would take 20 s; 100 goroutines at once about 0.2 s, if the downstream service could take it.' },

    { type: 'spot', prompt: 'This worker pool sometimes loses results, and sometimes panics with "send on closed channel". Tap the line causing it.',
      code: { lang: 'go', src: `
        var wg sync.WaitGroup
        for w := 0; w < 4; w++ {
            wg.Add(1)
            go func() {
                defer wg.Done()
                for j := range jobs {
                    results <- handle(j)
                }
            }()
        }
        close(results)
        wg.Wait()` },
      lines: [11],
      explain: '`results` is closed **before** the workers have finished. Any worker still sending panics. Close it only after `wg.Wait()` returns, usually in its own goroutine so the caller can keep ranging over `results`.' },

    { type: 'order', prompt: 'Put the stages of this import pipeline in the order the data flows.',
      items: ['Read lines from the uploaded CSV', 'Parse each line into a Patient struct', 'Validate the fields and drop bad rows', 'Write valid rows to the database in batches', 'Report how many rows succeeded and failed'],
      explain: 'Each stage receives from the previous stage’s channel and sends to the next. All stages run at once, each working on a different row.' },

    { type: 'ab', q: 'You need to call the `address-lookup` service for 20,000 postcodes. It can handle about 20 requests at a time. Which is better?',
      a: { lang: 'go', label: 'Goroutine per item', src: `
        for _, pc := range postcodes {
            wg.Add(1)
            go func() {
                defer wg.Done()
                lookup(pc)
            }()
        }
        wg.Wait()` },
      b: { lang: 'go', label: 'Semaphore of 20', src: `
        sem := make(chan struct{}, 20)
        for _, pc := range postcodes {
            wg.Add(1)
            sem <- struct{}{}
            go func() {
                defer wg.Done()
                defer func() { <-sem }()
                lookup(pc)
            }()
        }
        wg.Wait()` },
      answer: 'b',
      explain: 'The semaphore caps in-flight calls at 20, which is what the service can take. A goroutine per item fires 20,000 requests at once and gets you throttled, or takes `address-lookup` down for everyone else.' },

    { type: 'mcq', q: 'In a worker pool with several workers sending to one `results` channel, who should close `results`?',
      options: ['A separate goroutine that waits for every worker to finish, then closes', 'Each worker, just before it exits its loop', 'The collector, after it has received the first result', 'Nobody: Go closes channels automatically when no longer used'],
      answer: 0,
      why: [null, 'The second worker to finish would close an already-closed channel and panic, and the others would panic on send.', 'The collector is a receiver, and other results are still on their way.', 'Go never closes channels for you, and a range loop over an unclosed channel never ends.'],
      explain: 'With many senders, no single sender knows it is last. A goroutine that runs `wg.Wait()` then `close(results)` closes it exactly once, at the right moment.' },

    { type: 'scenario', title: 'The nightly reminder job', intro: 'Ticket: *"Appointment reminders: send an SMS to every patient with an appointment tomorrow. Currently a loop sends them one by one and takes 3 hours. Must finish before 8am."* The SMS provider allows a limited number of requests per second and replies **429 Too Many Requests** above it.',
      meters: { 'job speed': 20, 'provider goodwill': 80 },
      steps: [
        { text: 'First change: how do you speed the loop up?',
          choices: [
            { label: 'A worker pool of a fixed size reading from a jobs channel', score: 2, effects: { 'job speed': 40 }, feedback: 'Bounded concurrency: the pool size is the dial. Start modest and measure.' },
            { label: '`go send(p)` for every patient', score: 0, effects: { 'job speed': 10, 'provider goodwill': -45 }, feedback: 'Thousands of requests in the same second. The provider answers 429 to most of them, and you have now got a pile of failures to untangle.' },
            { label: 'Leave it sequential and start it earlier, at midnight', score: 1, effects: { 'job speed': 5 }, feedback: 'It works until the patient list grows again. Fine as a stop-gap, not as a fix.' }
          ] },
        { text: 'With 10 workers you start seeing a few 429s at peak. What now?',
          choices: [
            { label: 'Add a shared rate limiter and retry 429s with a backoff', score: 2, effects: { 'provider goodwill': 20, 'job speed': 10 }, feedback: 'The pool limits how many requests are *in flight*; a rate limiter limits *requests per second*. You often want both. Backing off on 429 respects the provider.' },
            { label: 'Raise the pool to 100 workers so the retries finish sooner', score: 0, effects: { 'provider goodwill': -30 }, feedback: 'More pressure on a provider that is already saying "slow down" means more 429s, not fewer.' },
            { label: 'Ignore 429s; those patients simply miss their reminder', score: 0, effects: { 'provider goodwill': 5, 'job speed': 5 }, feedback: 'Silent failures in a patient-facing feature. Someone misses an appointment and nobody knows why.' }
          ] },
        { text: 'Last thing: the job must stop cleanly if it is still running at 8am.',
          choices: [
            { label: 'Stop feeding jobs, close the jobs channel and let workers finish', score: 2, effects: { 'job speed': 5, 'provider goodwill': 5 }, feedback: 'Closing `jobs` lets every worker’s `range` loop end naturally. The context lesson shows the standard way to signal "stop now" too.' },
            { label: 'Call `os.Exit(0)` at 8am', score: 0, effects: { 'provider goodwill': -10 }, feedback: 'Messages mid-send are cut off, results are never saved, and you cannot tell who got a reminder.' }
          ] }
      ],
      outro: 'Concurrency is a dial, not a switch. **Bound it** to what the slowest thing downstream can take.' }
  ],

  flashcards: [
    { q: 'What does `select` do?', a: 'Waits on several channel operations and runs the first one that is ready (choosing randomly if several are).' },
    { q: 'How do you add a timeout to a channel receive?', a: 'Put it in a `select` with a second case `<-time.After(d)`. For request work, prefer a context deadline.' },
    { q: 'What is a worker pool?', a: 'A fixed number of goroutines that each loop over a shared jobs channel, which caps how much work runs at once.' },
    { q: 'Fan-out vs fan-in?', a: 'Fan-out: one channel feeds many workers. Fan-in: many goroutines send into one channel.' },
    { q: 'How do you limit concurrency with a channel?', a: 'A buffered channel used as a semaphore: send to take a permit before starting, receive to give it back when done.' }
  ],

  glossary: [
    { term: 'select statement', def: 'A Go statement that waits on several channel sends or receives and runs whichever is ready first.', like: 'A receptionist answering whichever phone rings first.', aka: ['select'] },
    { term: 'Worker pool', def: 'A fixed number of goroutines that take jobs from a shared channel, so at most that many jobs run at once.', like: 'Three cashiers serving one queue.' },
    { term: 'Fan-in (Go)', def: 'Merging the output of several goroutines into one channel.', like: 'Several streams flowing into one river.' },
    { term: 'Pipeline (Go)', def: 'A chain of goroutines joined by channels, where each stage receives from the previous one, does one job and sends to the next.', like: 'A car wash: soap, rinse, dry, each bay busy with a different car.' },
    { term: 'Semaphore', def: 'A counter of permits that limits how many things run at once. In Go, often a buffered channel of `struct{}`.', like: 'A car park with 10 spaces and a barrier.' },
    { term: 'Bounded concurrency', def: 'Running work in parallel but with a fixed maximum in flight, so you do not overload yourself or the services you call.', like: 'A club letting people in only as others leave.' },
    { term: 'Throttling', def: 'A service deliberately rejecting or slowing requests because a caller is sending too many, often with HTTP 429.', aka: ['throttled', 'rate limited'], like: 'A bouncer saying “wait outside for a bit”.' }
  ],

  takeaways: [
    '`select` waits on many channels; add `time.After` for a timeout or `default` to never block.',
    'Worker pool = fixed workers ranging over one jobs channel. Close results after `wg.Wait()`.',
    'Pipelines are stages joined by channels; each stage closes its output when its input ends.',
    'Cheap goroutines do not make downstream calls cheap: **bound** fan-out with a pool or semaphore.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.lesson('go-sync', {
  eli5: 'When several goroutines touch the same data, you need a rule for taking turns; Go’s `sync` package gives you locks, a way to wait for a group to finish, and counters that can be updated safely.',

  cards: [
    { kind: 'concept', title: '“fatal error: concurrent map writes”',
      body: `Monday, 09:14. \`accounts-auth\` crashes and restarts. The log’s last line:

        \`\`\`text
        fatal error: concurrent map writes
        \`\`\`

        Someone added a little in-memory cache: a plain \`map[string]Session\` shared by every request. Each HTTP request runs in its own goroutine, so two requests wrote to the map **at the same moment**. Go’s maps are not safe for that, and the runtime kills the program rather than let the map corrupt itself.

        This is a **data race**: two goroutines touch the same memory at the same time, and at least one is writing. Channels are one way to avoid sharing. This lesson is the other way: **share, but take turns**.` },

    { kind: 'metaphor', title: 'One marker pen for the whiteboard',
      body: `A team shares one whiteboard. If two people write on the same spot at once, you get scribble.

        So they agree on a rule: **only whoever holds the marker pen may write.** Want to write? Wait for the pen. Finished? Put it back. That pen is a **mutex** (from *mutual exclusion*).

        Now suppose fifty people mostly just *read* the board and only occasionally someone updates it. Making readers queue for the pen is wasteful. A better rule: **anyone may read at once, but a writer gets the room to themselves.** That is a **read-write mutex** (\`sync.RWMutex\`).

        The pen only works if *everyone* follows the rule. One person writing without it ruins it for all.` },

    { kind: 'code', title: 'A cache guarded by a mutex',
      body: 'The fix for Monday’s crash. Tap the lines.',
      code: { lang: 'go', src: `
        type SessionCache struct {
            mu    sync.RWMutex
            items map[string]Session
        }

        func (c *SessionCache) Get(id string) (Session, bool) {
            c.mu.RLock()
            defer c.mu.RUnlock()
            s, ok := c.items[id]
            return s, ok
        }

        func (c *SessionCache) Put(id string, s Session) {
            c.mu.Lock()
            defer c.mu.Unlock()
            c.items[id] = s
        }`,
        notes: {
          2: 'Put the mutex **next to the data it protects**, and keep both unexported. Nobody outside can touch `items` without going through the lock.',
          6: 'Pointer receiver (`*SessionCache`). With a value receiver, each call would get a **copy** of the mutex, which protects nothing.',
          7: '`RLock` is a read lock: many readers can hold it at once.',
          8: '`defer` unlocks however the function returns, so an early `return` cannot leave it locked forever.',
          14: '`Lock` is exclusive: it waits for all readers and writers to finish, and blocks new ones.'
        } },
      note: 'Is an RWMutex always faster? No. It has more overhead than a plain Mutex, and it only pays off when reads greatly outnumber writes. Many teams start with `sync.Mutex` and measure.' },

    { kind: 'code', title: 'sync.WaitGroup: wait for a group to finish',
      body: 'A WaitGroup is a counter: add before starting, done when finished, wait until zero.',
      code: { lang: 'go', src: `
        var wg sync.WaitGroup

        for _, c := range clinics {
            wg.Add(1)
            go func() {
                defer wg.Done()
                syncClinic(c)
            }()
        }

        wg.Wait()
        log.Println("all clinics synced")`,
        notes: {
          4: 'Call `Add` **before** the `go` statement. If you call it inside the goroutine, `Wait` might run first, see zero and return too early.',
          6: '`Done` subtracts one. `defer` makes sure it runs even if `syncClinic` returns early.',
          11: '`Wait` blocks until the counter reaches zero.'
        } },
      note: 'A WaitGroup tells you *when* they finished, not *whether* they succeeded. For errors, see errgroup below.' },

    { kind: 'compare', title: 'Which tool for which job?',
      body: 'A rough guide. Experienced Go developers argue about the edges; that is fine.',
      cols: ['Reach for it when…', 'Example'],
      rows: [
        ['`sync.Mutex`', 'several goroutines read and write shared state', 'an in-memory cache'],
        ['`sync.RWMutex`', 'reads hugely outnumber writes, and measuring shows contention', 'a config map reloaded hourly'],
        ['`sync/atomic`', 'a single number or pointer updated very often', 'a request counter'],
        ['`sync.WaitGroup`', 'you just need to wait for N goroutines', 'sync all clinics, then log'],
        ['`sync.Once`', 'something must happen exactly once, lazily', 'create a client on first use'],
        ['`errgroup`', 'a group of tasks where any one can fail', 'fetch user, orders and address in parallel'],
        ['channels', 'you are passing data or ownership between goroutines', 'jobs to a worker pool']
      ] },

    { kind: 'code', title: 'sync.Once and atomic counters',
      body: 'Two small tools that remove a lot of hand-written locking.',
      code: { lang: 'go', src: `
        var (
            clientOnce sync.Once
            client     *dynamodb.Client
        )

        func dynamo() *dynamodb.Client {
            clientOnce.Do(func() {
                client = newDynamoClient()
            })
            return client
        }

        var codesSent atomic.Int64

        func recordSend() {
            codesSent.Add(1)
        }`,
        notes: {
          7: '`Once.Do` runs the function **exactly once**, even if a hundred goroutines call `dynamo()` at the same moment. The others wait until it has finished, then all see the same client.',
          13: '`atomic.Int64` from `sync/atomic`: a number whose updates are indivisible. No lock needed.',
          16: '`Add(1)` is safe from any goroutine. A plain `codesSent++` on an `int64` would be a data race.'
        } },
      note: 'Atomics are for single values. The moment two values must change together (a count *and* a total), use a mutex.' },

    { kind: 'code', title: 'errgroup: parallel tasks that can fail',
      body: 'From the `golang.org/x/sync/errgroup` module (maintained by the Go team, outside the standard library).',
      code: { lang: 'go', src: `
        func loadProfile(ctx context.Context, id string) (*Profile, error) {
            g, ctx := errgroup.WithContext(ctx)
            var user User
            var orders []Order

            g.Go(func() (err error) {
                user, err = users.Get(ctx, id)
                return err
            })
            g.Go(func() (err error) {
                orders, err = ordersAPI.List(ctx, id)
                return err
            })

            if err := g.Wait(); err != nil {
                return nil, err
            }
            return &Profile{User: user, Orders: orders}, nil
        }`,
        notes: {
          2: '`WithContext` also returns a context that is **cancelled as soon as one task fails**, so the others can stop early (context is the next lesson).',
          6: '`g.Go` starts a goroutine and tracks it, like `wg.Add` + `go` + `wg.Done` in one.',
          15: '`Wait` waits for all of them and returns the **first** error, or nil.'
        } },
      note: '`g.SetLimit(n)` caps how many run at once: a worker pool in one line.' },

    { kind: 'pitfall', title: 'Copied locks and forgotten unlocks',
      body: `Three mutex mistakes you will see in code review:

        1. **Copying a mutex.** Passing a struct that contains a \`sync.Mutex\` *by value* copies the lock, so the two copies protect nothing together. \`go vet\` reports this ("passes lock by value"). Use pointers.
        2. **Unlocking on only some paths.** \`mu.Lock()\` then an early \`return\` before \`mu.Unlock()\` leaves it locked forever; the next caller freezes. Pair every \`Lock\` with an immediate \`defer Unlock\` unless you have a reason not to.
        3. **Holding a lock during slow work.** Locking, then calling DynamoDB inside the lock makes every other request queue behind one network call. Copy what you need, unlock, then do the slow bit.` },

    { kind: 'tip', title: 'What to search for',
      body: `Searches that turn up good answers:

        - \`go fatal error concurrent map writes\`
        - \`go sync.Mutex vs sync.RWMutex\`
        - \`go waitgroup add inside goroutine\`
        - \`go errgroup WithContext SetLimit\`
        - \`go vet copylocks passes lock by value\`

        Read the package docs on pkg.go.dev for \`sync\`, \`sync/atomic\` and \`golang.org/x/sync/errgroup\`, and **"The Go Memory Model"** on go.dev when you want the precise rules.` }
  ],

  activities: [
    { type: 'tf', after: 0, statement: 'A data race needs two goroutines to touch the same memory at the same time, with at least one of them writing.', answer: true,
      explain: 'That is the definition. Two goroutines only *reading* the same data is fine. The moment one writes while another reads or writes, the result depends on timing, and in Go’s maps it can crash the program.' },

    { type: 'cloze', after: 3, code: true, text: 'for _, f := range files {\n    wg.{{Add}}(1)\n    go func() {\n        {{defer}} wg.Done()\n        upload(f)\n    }()\n}\nwg.{{Wait}}()',
      distractors: ['Lock', 'Close', 'Go', 'Join'],
      explain: '`Add(1)` before starting each goroutine, a deferred `Done()` inside it, and `Wait()` to block until the counter is back to zero.' },

    { type: 'bucket', after: 4, prompt: 'Pick the simplest tool for each job.', buckets: ['sync.Mutex', 'atomic', 'sync.Once', 'errgroup'],
      items: [['Count every login attempt across all requests', 1], ['Create the database connection pool on first use only', 2], ['Fetch a user and their orders in parallel; fail if either fails', 3], ['Update a cart’s item list and its total together', 0], ['Load a signing key the first time any token is checked', 2], ['Track the number of jobs currently in flight', 1], ['Protect an in-memory map of rate-limit buckets', 0], ['Call three providers at once and return the first error', 3]],
      explain: 'Single numbers: atomic. Several values that change together, or maps: a mutex. "Exactly once, lazily": Once. Parallel tasks that return errors: errgroup.' },

    { type: 'spot', prompt: 'Under load, `accounts-auth` freezes completely after a few minutes. Tap the line that eventually causes it.',
      code: { lang: 'go', src: `
        func (l *Limiter) Allow(user string) bool {
            l.mu.Lock()
            b, ok := l.buckets[user]
            if !ok {
                return true
            }
            allowed := b.Take()
            l.mu.Unlock()
            return allowed
        }` },
      lines: [5],
      explain: 'For a new user the function returns while still holding the lock. The next call to `Allow` waits forever, and so does every request after it. `defer l.mu.Unlock()` straight after `Lock()` makes this impossible.' },

    { type: 'ab', q: 'Which version actually protects the counter?',
      a: { lang: 'go', label: 'Value receiver', src: `
        type Stats struct {
            mu    sync.Mutex
            count int
        }

        func (s Stats) Inc() {
            s.mu.Lock()
            defer s.mu.Unlock()
            s.count++
        }` },
      b: { lang: 'go', label: 'Pointer receiver', src: `
        type Stats struct {
            mu    sync.Mutex
            count int
        }

        func (s *Stats) Inc() {
            s.mu.Lock()
            defer s.mu.Unlock()
            s.count++
        }` },
      answer: 'b',
      explain: 'With a value receiver, every call gets its own copy of the struct, mutex and count included: it locks a copy and increments a copy, so the real count never changes. The pointer receiver locks and updates the one shared value. `go vet` flags the value-receiver version.' },

    { type: 'match', prompt: 'Match the tool to what it guarantees.',
      pairs: [['`sync.Mutex`', 'Only one goroutine in the critical section at a time'], ['`sync.RWMutex`', 'Many readers together, or one writer alone'], ['`sync.WaitGroup`', 'Wait until N goroutines have called Done'], ['`sync.Once`', 'A function runs exactly one time'], ['`atomic.Int64`', 'Indivisible updates to a single number'], ['`errgroup.Group`', 'Wait for tasks and get the first error']] },

    { type: 'mcq', q: 'A handler locks a mutex, then calls DynamoDB (about 20 ms), then unlocks. Traffic doubles and latency explodes. Why?',
      options: ['Every request waits in line for the one in front to finish its network call', 'Mutexes become slower the more goroutines exist in the program', 'DynamoDB rejects calls made while a mutex is held', 'The mutex is copied on each request, so it locks twice'],
      answer: 0,
      why: [null, 'The lock itself is cheap; the problem is what happens while it is held.', 'DynamoDB has no idea about your in-process locks.', 'Nothing in the description copies the mutex.'],
      explain: 'Holding a lock during slow I/O turns parallel requests into a single-file queue: at 20 ms each, you can serve at most about 50 per second. Read what you need, unlock, then make the call.' },

    { type: 'scenario', title: 'The flaky metrics counter', intro: 'Ticket: *"`orders-api` dashboard shows fewer orders than the database. Off by a few percent, worse at peak."* You find a package-level `var ordersPlaced int` and `ordersPlaced++` in the handler.',
      meters: { 'accuracy': 40, 'code health': 60 },
      steps: [
        { text: 'Why is the count too low?',
          choices: [
            { label: 'Concurrent `++` is read, add, write; two goroutines can overwrite each other', score: 2, effects: { accuracy: 10 }, feedback: 'Exactly a lost update: both read 41, both write 42. One order disappears from the count. Busier means more collisions, which matches "worse at peak".' },
            { label: 'Some orders fail and are not counted', score: 0, effects: { 'code health': -5 }, feedback: 'Failed orders would not be in the database either, so they would not explain the gap.' },
            { label: 'The dashboard rounds the numbers', score: 0, feedback: 'Rounding would not grow with traffic. The pattern points at timing.' }
          ] },
        { text: 'How do you prove it before changing anything?',
          choices: [
            { label: 'Write a test that increments from 100 goroutines and run it with `go test -race`', score: 2, effects: { 'code health': 15 }, feedback: 'The race detector reports the exact lines involved. Lesson 5 covers it in depth.' },
            { label: 'Deploy a fix and see if the numbers match next week', score: 1, effects: { accuracy: 5 }, feedback: 'It might work, but you will never know if you fixed *the* cause.' }
          ] },
        { text: 'Which fix?',
          choices: [
            { label: 'Make it an `atomic.Int64` and call `Add(1)`', score: 2, effects: { accuracy: 50, 'code health': 15 }, feedback: 'One number, updated often: atomics are the simplest correct tool. (Many teams would use their metrics library’s counter, which does this for you.)' },
            { label: 'Wrap `ordersPlaced++` in a mutex', score: 2, effects: { accuracy: 50, 'code health': 10 }, feedback: 'Also correct. Slightly more code than an atomic, but easy to extend if more fields join it later.' },
            { label: 'Send each increment over an unbuffered channel to a counting goroutine', score: 1, effects: { accuracy: 50, 'code health': -10 }, feedback: 'Correct, but heavy machinery for a counter: an extra goroutine and a hand-off per request. Save channels for passing work around.' }
          ] }
      ],
      outro: 'If two goroutines write the same variable, **something** must make them take turns: a mutex, an atomic or a channel.' }
  ],

  flashcards: [
    { q: 'What is a data race?', a: 'Two goroutines accessing the same memory at the same time, at least one of them writing, with nothing ordering them.' },
    { q: 'Mutex vs RWMutex?', a: 'Mutex: one holder at a time. RWMutex: many readers at once or one writer. RWMutex only helps when reads far outnumber writes.' },
    { q: 'Where must `wg.Add(1)` go?', a: 'Before the `go` statement, not inside the goroutine, or Wait may return early.' },
    { q: 'What does `sync.Once` guarantee?', a: 'The function passed to Do runs exactly once, even with many concurrent callers; the others wait for it to finish.' },
    { q: 'What does errgroup add over WaitGroup?', a: 'It collects the first error from a group of tasks and, with WithContext, cancels the rest when one fails.' }
  ],

  glossary: [
    { term: 'Data race', def: 'Two goroutines accessing the same memory at the same time, at least one writing, with nothing ordering the accesses. The result depends on timing.', like: 'Two people editing the same sentence at once.' },
    { term: 'Critical section', def: 'The stretch of code between Lock and Unlock that only one goroutine may run at a time.', like: 'The single-person changing room.' },
    { term: 'Read-write mutex', def: 'A lock that lets many readers in together but gives a writer exclusive access. In Go, `sync.RWMutex`.', aka: ['RWMutex'], like: 'A museum room: many visitors can look, but it closes while the exhibit is changed.' },
    { term: 'WaitGroup', def: 'A counter in Go’s `sync` package used to wait until a set of goroutines has finished.', aka: ['sync.WaitGroup'], like: 'A teacher counting children back onto the coach.' },
    { term: 'sync.Once', def: 'A Go type whose Do method runs a function exactly once, however many goroutines call it.', like: 'The first person in switches the lights on; everyone else just walks in.' },
    { term: 'Atomic operation', def: 'An update to a single value that happens all at once, so no other goroutine can see it half done. Go’s `sync/atomic` package provides them.', aka: ['atomic'], like: 'A turnstile clicking: one person, one click, never half.' },
    { term: 'errgroup', def: 'A Go package (`golang.org/x/sync/errgroup`) that runs a group of goroutines, waits for them and returns the first error.', like: 'A team leader who calls everyone back the moment one person hits a problem.' },
    { term: 'Lost update', def: 'When two concurrent writers read the same old value and each writes its own result, so one change is silently lost.', like: 'Two flatmates each adding milk to an old copy of the list.' }
  ],

  takeaways: [
    'Shared memory + at least one writer + no coordination = **data race**.',
    'Mutex next to the data, pointer receivers, `defer Unlock()`, no slow I/O while locked.',
    'WaitGroup waits; errgroup waits **and** reports the first error; Once runs once; atomics count.',
    '`Add` before `go`, never inside the goroutine.'
  ],

  links: [
    { label: 'sync package docs', url: 'https://pkg.go.dev/sync' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.lesson('go-context', {
  eli5: 'A context is a small object you pass down through every call in a request, carrying a deadline and a “stop” signal, so when the caller gives up, all the work underneath stops too.',

  cards: [
    { kind: 'concept', title: 'Work that nobody is waiting for',
      body: `A patient opens the Juniper Health app, taps **My orders**, gets bored and closes the app.

        Behind the scenes, \`orders-api\` is still busy: querying DynamoDB, calling \`address-lookup\`, calling the pharmacy partner’s API. Eight seconds of work, three services, and the person who asked has **gone**.

        Multiply by every impatient user at peak and a good chunk of your capacity is spent on answers nobody will read.

        Go’s answer is \`context.Context\`: a value passed into every function on the request’s path that says **"stop now"** when the caller gives up, and carries a **deadline** so slow work cannot run on forever.` },

    { kind: 'metaphor', title: 'The job ticket with a “cancelled” stamp',
      body: `A building firm gets a job. The foreman writes a **job ticket** and hands a copy to every subcontractor: the electrician, the plumber, the tiler. The ticket says **"must be done by Friday 5pm"**.

        If the customer cancels, the office stamps **CANCELLED** on the master ticket, and every copy shows the stamp at once. The plumber glances at it between jobs, sees the stamp and packs up.

        - The ticket is the **context**.
        - The Friday deadline is a **deadline**.
        - The stamp is **cancellation**.
        - Subcontractors can be given a *tighter* deadline than the foreman’s, never a looser one.

        Where the metaphor stops: nobody is *forced* to stop. Each worker must **look at the ticket**. In Go, code has to check.` },

    { kind: 'code', title: 'Context goes first, every time',
      body: 'The convention every Go codebase follows. Tap the lines.',
      code: { lang: 'go', src: `
        func (h *Handler) ListOrders(w http.ResponseWriter, r *http.Request) {
            ctx := r.Context()
            orders, err := h.store.ListOrders(ctx, userID(r))
            // ...
        }

        func (s *Store) ListOrders(ctx context.Context, user string) ([]Order, error) {
            out, err := s.db.Query(ctx, &dynamodb.QueryInput{ /* ... */ })
            // ...
        }

        func (c *AddressClient) Lookup(ctx context.Context, pc string) (*Address, error) {
            req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.url(pc), nil)
            // ...
        }`,
        notes: {
          2: '`net/http` gives each request a context. It is cancelled when the client disconnects or the request finishes.',
          3: 'Pass it down. Never invent a new one here.',
          7: 'The convention: `ctx context.Context` is the **first parameter**, named `ctx`. Reviewers will ask you to change it if it is not.',
          8: 'The AWS SDK for Go v2 takes a context on every call, so cancellation reaches all the way to DynamoDB.',
          13: 'For outgoing HTTP, build the request **with** the context, so cancelling the context aborts the call.'
        } } },

    { kind: 'diagram', title: 'A tree of contexts',
      body: 'Each context is derived from a parent. Cancellation flows **down** the tree, never up.',
      nodes: [
        { id: 'bg', label: 'context.Background()', icon: '🌳', x: 1, y: 0, tone: 'muted' },
        { id: 'req', label: 'request ctx (net/http)', icon: '📨', x: 1, y: 1, tone: 'info' },
        { id: 'to', label: 'WithTimeout 2s', icon: '⏱️', x: 1, y: 2, tone: 'accent' },
        { id: 'db', label: 'DynamoDB query', icon: '🗄️', x: 0, y: 3 },
        { id: 'addr', label: 'address-lookup call', icon: '📮', x: 1, y: 3 },
        { id: 'ph', label: 'WithTimeout 500ms', icon: '⏱️', x: 2, y: 3, tone: 'accent' },
        { id: 'pharm', label: 'pharmacy API call', icon: '💊', x: 2, y: 4 }
      ],
      edges: [
        { from: 'bg', to: 'req', label: 'server derives' }, { from: 'req', to: 'to', label: 'handler derives' },
        { from: 'to', to: 'db' }, { from: 'to', to: 'addr' }, { from: 'to', to: 'ph', label: 'tighter limit' },
        { from: 'ph', to: 'pharm' }
      ],
      caption: 'Cancel the request context and everything below it is cancelled. A child timing out does not cancel its parent.' },

    { kind: 'code', title: 'WithTimeout, WithCancel and the cancel function',
      body: 'Deriving a context always gives you back a `cancel` function. Tap the lines.',
      code: { lang: 'go', src: `
        func (c *AddressClient) Lookup(ctx context.Context, pc string) (*Address, error) {
            ctx, cancel := context.WithTimeout(ctx, 500*time.Millisecond)
            defer cancel()

            req, err := http.NewRequestWithContext(ctx, http.MethodGet, c.url(pc), nil)
            if err != nil {
                return nil, err
            }
            resp, err := c.http.Do(req)
            if errors.Is(err, context.DeadlineExceeded) {
                return nil, fmt.Errorf("address-lookup: %w", err)
            }
            // ...
        }`,
        notes: {
          2: 'The new context ends after 500 ms **or** when the parent ends, whichever comes first. If the parent had only 200 ms left, you get 200 ms.',
          3: '**Always** `defer cancel()`. It releases the timer and resources straight away when you are done. `go vet` warns if you drop it.',
          9: 'If the deadline passes mid-call, `Do` returns an error that wraps the context’s error.',
          10: '`context.DeadlineExceeded` means time ran out; `context.Canceled` means someone called cancel (or the client went away).'
        } },
      note: '`context.WithCancel(parent)` is the same idea without a timer: you decide when to call `cancel()`, for example "the first provider answered, stop the others".' },

    { kind: 'sequence', title: 'A deadline propagating through a request',
      body: 'The app gives up; watch the stop signal travel. Step through it.',
      actors: [{ name: 'Phone app', icon: '📱' }, { name: 'orders-api', icon: '🖥️' }, { name: 'address-lookup', icon: '📮' }],
      steps: [
        { from: 0, to: 1, label: 'GET /orders', note: 'The request arrives. `net/http` creates a request context for it.' },
        { at: 1, label: 'WithTimeout(ctx, 2s)', note: 'The handler derives a context with a 2-second deadline and passes it down.' },
        { from: 1, to: 2, label: 'GET /lookup (ctx)', note: 'The outgoing call is built with that context.' },
        { at: 2, label: 'slow… 1.5 s and counting', note: '`address-lookup` is having a bad day.' },
        { from: 0, to: 1, label: 'connection closed', dashed: true, note: 'The user closes the app. The server notices the client went away and **cancels the request context**.' },
        { at: 1, label: 'ctx.Done() closes', note: 'Every context derived from it is cancelled too. The in-flight HTTP call is aborted with `context.Canceled`.' },
        { from: 1, to: 2, label: 'connection aborted', dashed: true, note: 'The outgoing request is torn down. If `address-lookup` also respects *its* request context, it stops working too.' },
        { note: 'No goroutine is left waiting, and nobody computes an answer for an empty room.' }
      ] },

    { kind: 'code', title: 'Checking ctx.Done() in your own loops',
      body: 'Library calls check the context for you. **Your** long-running loops must check it themselves.',
      code: { lang: 'go', src: `
        func (j *Exporter) Run(ctx context.Context, ids <-chan string) error {
            for {
                select {
                case <-ctx.Done():
                    return ctx.Err()
                case id, ok := <-ids:
                    if !ok {
                        return nil
                    }
                    if err := j.export(ctx, id); err != nil {
                        return err
                    }
                }
            }
        }`,
        notes: {
          4: '`ctx.Done()` returns a channel that is **closed** when the context is cancelled or its deadline passes. A closed channel is always ready to receive, so this case fires.',
          5: '`ctx.Err()` says why: `context.Canceled` or `context.DeadlineExceeded`.',
          6: 'The two-value receive from lesson 1: `ok` is false once `ids` is closed.',
          10: 'Pass `ctx` on, so the export call itself can be cut short too.'
        } } },

    { kind: 'concept', title: 'Request-scoped values, and their limits',
      body: `A context can also carry **values**: \`context.WithValue(ctx, key, value)\`. It is meant for data that belongs to *this request* and must cross API boundaries untouched:

        - a **request ID** or **trace ID** for logs
        - the **authenticated user**, set by auth middleware

        It is **not** for optional parameters, database handles, loggers or config. Those hidden inputs make functions lie about what they need; pass them as real arguments or struct fields.

        Use an **unexported key type** (\`type ctxKey struct{}\`), so no other package can collide with your key. Values come back as \`any\` and need a type assertion, which is another reason to keep them few.` },

    { kind: 'pitfall', title: 'Three context mistakes in code review',
      body: `1. **\`context.Background()\` inside a handler.** It creates a fresh context that is never cancelled, silently cutting the request’s deadline and cancellation off from everything below. Use \`r.Context()\` or the \`ctx\` you were given. (\`context.TODO()\` is the honest placeholder when you have not plumbed a context through yet.)
        2. **Storing a context in a struct field.** Contexts belong to one call, so pass them as parameters. The \`context\` package docs say so directly.
        3. **Forgetting \`defer cancel()\`.** The context lives on until its parent ends, holding its timer. \`go vet\` reports "the cancel function is not used on all paths".

        Bonus: \`go\` + \`r.Context()\` for background work that should **outlive** the request will be cancelled when the response is sent.` },

    { kind: 'tip', title: 'What to search for',
      body: `Searches that help when a ticket mentions timeouts or cancellation:

        - \`go context WithTimeout defer cancel\`
        - \`go http NewRequestWithContext\`
        - \`go context canceled vs deadline exceeded\`
        - \`go context WithValue best practices key type\`
        - \`go context Background vs TODO\`

        Read the \`context\` package docs on pkg.go.dev (short and very clear) and the Go blog post on context. The Practice page has a context-aware fetch exercise (08).` }
  ],

  activities: [
    { type: 'tf', after: 1, statement: 'Cancelling a context forcibly stops every goroutine that holds it.', answer: false,
      explain: 'Cancellation is cooperative. It closes the `Done()` channel; code has to notice (by checking `ctx.Done()` or by passing `ctx` to library calls that check it) and return. A loop that never looks will keep running.' },

    { type: 'cloze', after: 4, code: true, text: 'ctx, {{cancel}} := context.{{WithTimeout}}(ctx, 2*time.Second)\n{{defer}} cancel()\nresp, err := client.Do(req.WithContext(ctx))',
      distractors: ['stop', 'WithValue', 'go', 'Background'],
      explain: '`WithTimeout` returns a derived context and its `cancel` function; `defer cancel()` releases it when the function returns, whether or not the deadline fired.' },

    { type: 'order', after: 5, prompt: 'The user closes the app mid-request. Put what happens in order.',
      items: ['The client connection closes', 'net/http cancels the request’s context', 'ctx.Done() closes for that context and every child', 'The in-flight DynamoDB and HTTP calls return context errors', 'The handler returns early and its goroutines exit'],
      explain: 'Cancellation starts at the top (the request) and flows down to every derived context. Library calls see it and return; your code then returns too.' },

    { type: 'spot', prompt: 'This handler ignores the user’s cancellation and the gateway’s deadline. Tap the line responsible.',
      code: { lang: 'go', src: `
        func (h *Handler) Get(w http.ResponseWriter, r *http.Request) {
            id := r.PathValue("id")
            ctx := context.Background()
            order, err := h.orders.Get(ctx, id)
            if err != nil {
                h.fail(w, err)
                return
            }
            writeJSON(w, http.StatusOK, order)
        }` },
      lines: [3],
      explain: '`context.Background()` is a brand-new context with no deadline and no cancellation. Everything below it keeps running even after the client has gone. Use `r.Context()`.' },

    { type: 'bucket', prompt: 'Context value, or a normal parameter?', buckets: ['Fine in ctx values', 'Pass it explicitly'],
      items: [['The request ID for log lines', 0], ['The trace ID from the incoming headers', 0], ['The authenticated user set by middleware', 0], ['The DynamoDB client', 1], ['The page size for a list query', 1], ['A logger configured at start-up', 1], ['A feature flag that changes the result', 1]],
      explain: 'Context values are for request-scoped data that passes *through* layers, mostly for logging and auth. Anything a function needs to do its job (clients, options, config) should be visible in its signature.' },

    { type: 'ab', q: 'Which signature follows Go convention?',
      a: { lang: 'go', label: 'ctx in a field', src: `
        type Sender struct {
            ctx    context.Context
            client *sns.Client
        }

        func (s *Sender) Send(to, msg string) error` },
      b: { lang: 'go', label: 'ctx as a parameter', src: `
        type Sender struct {
            client *sns.Client
        }

        func (s *Sender) Send(ctx context.Context,
            to, msg string) error` },
      answer: 'b',
      explain: 'A context belongs to one call: one request, one deadline. Kept as a struct field, every call shares whichever context the struct was built with, often one that is already cancelled or never cancelled. Pass it first, as `ctx`.' },

    { type: 'short', q: 'Which error value does `ctx.Err()` return when a context’s deadline has passed? (Name only, without the package.)', accept: ['DeadlineExceeded', 'context.DeadlineExceeded'], hint: 'Deadline + a verb meaning “gone past”.',
      explain: '`context.DeadlineExceeded` means time ran out; `context.Canceled` means cancel was called. Check them with `errors.Is`, because they usually arrive wrapped.' },

    { type: 'scenario', title: 'The request pile-up', intro: 'Ticket (P1, priority one): *"orders-api latency spikes to 30 s and pods run out of memory whenever the pharmacy partner is slow."* The pharmacy client uses `http.DefaultClient` and `context.Background()`.',
      meters: { 'uptime': 50, 'user experience': 40 },
      steps: [
        { text: 'Why does a slow partner take *your* service down?',
          choices: [
            { label: 'Requests wait on the partner with no deadline, so goroutines and memory pile up', score: 2, effects: { 'uptime': 10 }, feedback: 'Right. `http.DefaultClient` has no timeout and `Background()` is never cancelled, so each request holds its goroutine and buffers until the partner answers.' },
            { label: 'The partner is sending too much data', score: 0, effects: { 'uptime': -5 }, feedback: 'Nothing points to that. The trigger is *slowness*, and the symptom is many requests stuck at once.' },
            { label: 'Go’s garbage collector cannot keep up at peak', score: 0, effects: { 'uptime': -5 }, feedback: 'The memory is not garbage: it is held by thousands of requests still waiting.' }
          ] },
        { text: 'What is the first change?',
          choices: [
            { label: 'Pass `r.Context()` down and wrap the call in `WithTimeout` of a sensible budget', score: 2, effects: { 'uptime': 30, 'user experience': 20 }, feedback: 'Now a slow partner costs at most the budget, and departed users stop costing anything.' },
            { label: 'Double the pods’ memory', score: 0, effects: { 'uptime': 5 }, feedback: 'It pushes the crash a few minutes later. Nothing stops the pile-up.' },
            { label: 'Retry the pharmacy call three times', score: 0, effects: { 'uptime': -20 }, feedback: 'Retrying with no deadline triples the load on a struggling partner and the wait for your users.' }
          ] },
        { text: 'The product manager asks what users see when the pharmacy times out.',
          choices: [
            { label: 'Show the orders without the pharmacy status, marked “updating”', score: 2, effects: { 'user experience': 30 }, feedback: 'Graceful degradation: a partial answer fast beats a full answer never. Your team can decide this per field.' },
            { label: 'A 500 error page', score: 1, effects: { 'user experience': -5 }, feedback: 'Honest and fast, which already beats 30 s of spinner, but you can do better when most of the data is available.' }
          ] }
      ],
      outro: 'Every call that crosses a network needs a **deadline**, and every function on the path should accept the caller’s `ctx`.' }
  ],

  flashcards: [
    { q: 'Where does `ctx` go in a Go function signature?', a: 'First parameter, named ctx: `func Do(ctx context.Context, …)`.' },
    { q: 'What does `context.WithTimeout` return, and what must you do with it?', a: 'A derived context and a cancel function. Always `defer cancel()`.' },
    { q: 'What is `ctx.Done()`?', a: 'A channel that is closed when the context is cancelled or times out, so you can select on it.' },
    { q: 'Canceled vs DeadlineExceeded?', a: 'Canceled: someone called cancel or the client went away. DeadlineExceeded: the deadline passed.' },
    { q: 'What belongs in context values?', a: 'Request-scoped data that crosses layers, like request ID, trace ID or the authenticated user. Not clients, config or optional parameters.' }
  ],

  glossary: [
    { term: 'context.Context', def: 'A Go interface passed down a call chain that carries a deadline, a cancellation signal and request-scoped values.', aka: ['ctx', 'Go context'], like: 'A job ticket copied to every subcontractor.' },
    { term: 'Deadline', def: 'A point in time after which work should stop. A context’s deadline is inherited by every context derived from it.', like: 'The kitchen closing time.' },
    { term: 'Cancel function', def: 'The function returned by WithCancel or WithTimeout; calling it cancels that context and its children and frees its resources.', aka: ['cancel()'], like: 'The office stamp that marks the job cancelled.' },
    { term: 'Cancellation propagation', def: 'Cancelling a parent context automatically cancelling every context derived from it, all the way down the call chain.', like: 'Turning off the mains switch turns off every socket.' },
    { term: 'Request-scoped value', def: 'Data that belongs to one request, such as its request ID or authenticated user, carried in a context with WithValue.', like: 'A wristband that follows the patient around the hospital.' },
    { term: 'context.Background', def: 'The empty root context: never cancelled, no deadline, no values. Used in main, initialisation and tests.', aka: ['Background()'], like: 'The blank pad that new job tickets are torn from.' },
    { term: 'Time budget', def: 'How much of a request’s total time a particular call is allowed to spend, enforced with a timeout.', aka: ['timeout budget', 'latency budget'], like: 'Your share of the restaurant bill.' }
  ],

  takeaways: [
    '`ctx context.Context` first, passed down every call on the request path.',
    'Derive with `WithTimeout`/`WithCancel`, and always `defer cancel()`.',
    'Cancellation is cooperative: loops check `ctx.Done()`; library calls need `ctx` passed in.',
    'Context values: request ID, trace ID, user. Never dependencies or options.'
  ],

  links: [
    { label: 'context package docs', url: 'https://pkg.go.dev/context' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.lesson('go-races-leaks', {
  eli5: 'Concurrent Go breaks in three ways: goroutines clash over data (a race), get stuck and pile up (a leak), or all wait on each other (a deadlock), and Go has tools to catch each.',

  cards: [
    { kind: 'concept', title: 'The service that needs restarting every night',
      body: `The \`notifications\` dashboard shows memory climbing in a neat staircase: up all day, every day. Nobody knows why, so a cron job restarts the pods at 3am. The team calls it "the nightly reboot", as if it were weather.

        It is not weather. It is almost always one of three bugs:

        - a **race**: two goroutines clash over the same data, giving wrong answers or crashes
        - a **leak**: goroutines that can never finish, each holding memory, piling up
        - a **deadlock**: goroutines all waiting on each other, so nothing moves

        Each has a recognisable symptom and a tool that finds it. By the end of this lesson you will know which is which, and how to prove it.` },

    { kind: 'metaphor', title: 'Three kitchen disasters',
      body: `Back in the restaurant kitchen:

        - **Race:** two chefs season the same pot without talking. Sometimes it is fine, sometimes it gets salted twice. It depends on **timing**, so it is maddening to reproduce.
        - **Leak:** a waiter is told to wait at the pass for a dish, but the order was cancelled. Nobody tells them. They stand there **forever**, still on the payroll. Every cancelled order adds another waiter standing there.
        - **Deadlock:** chef A holds the only frying pan and waits for the only spatula. Chef B holds the spatula and waits for the pan. **Neither will ever let go.** The kitchen freezes.

        Races give wrong results. Leaks slowly eat memory. Deadlocks freeze things outright.` },

    { kind: 'code', title: 'Reading the race detector’s report',
      body: 'Run tests with `go test -race ./...` and Go instruments every memory access. When two goroutines clash, you get this. Tap the lines.',
      code: { lang: 'text', src: `
        ==================
        WARNING: DATA RACE
        Write at 0x00c0001240b8 by goroutine 9:
          juniper/notifications/stats.(*Stats).Inc()
              /src/stats/stats.go:14 +0x4e

        Previous read at 0x00c0001240b8 by goroutine 8:
          juniper/notifications/stats.(*Stats).Inc()
              /src/stats/stats.go:14 +0x3a

        Goroutine 9 (running) created at:
          juniper/notifications/stats.TestInc()
              /src/stats/stats_test.go:11 +0x64
        ==================`,
        notes: {
          2: 'The headline. If you see this, take it seriously: the detector is designed not to raise false alarms.',
          3: 'The **write**: which goroutine, and the stack below it says where.',
          5: 'File and line. Here, `count++` in `Inc`.',
          7: 'The **other** access it clashed with, from a different goroutine, with nothing ordering the two.',
          11: 'Where the goroutine was started. Often the most useful clue.'
        } },
      note: 'The detector only finds races that actually **happen** while it is watching, so it needs tests that really run code concurrently. It also makes programs several times slower and hungrier, so it is mainly for tests and CI, not production.' },

    { kind: 'code', title: 'A goroutine leak hiding in plain sight',
      body: 'Ask three providers, return the first answer. Looks great. Tap the lines.',
      code: { lang: 'go', src: `
        func firstMatch(ctx context.Context, pc string) (*Address, error) {
            ch := make(chan *Address)
            for _, p := range providers {
                go func() {
                    if a, err := p.Lookup(ctx, pc); err == nil {
                        ch <- a
                    }
                }()
            }
            select {
            case a := <-ch:
                return a, nil
            case <-ctx.Done():
                return nil, ctx.Err()
            }
        }`,
        notes: {
          2: '**The bug.** Unbuffered: every send needs a receiver.',
          6: 'The first provider’s send is received. The other two block here **forever**: the function has returned and nobody will ever receive again.',
          12: 'Every call leaks up to two goroutines, plus whatever they hold. A thousand requests an hour adds up to the staircase on the dashboard.'
        } },
      note: 'Fix: `make(chan *Address, len(providers))`, so every sender has a slot and can exit. Better still, cancel a derived context once you have an answer, so the losers stop working too.' },

    { kind: 'concept', title: 'How to spot a leak',
      body: `Leaks do not crash; they **accumulate**. Look for:

        - **The goroutine count** (\`runtime.NumGoroutine()\`, which most Go metrics libraries export). Healthy services go up and down with traffic. Leaking ones only go up.
        - **Memory that never comes back down** after traffic drops.
        - **A goroutine profile.** Go’s built-in profiler, \`net/http/pprof\`, serves one at \`/debug/pprof/goroutine\`. It groups goroutines by where they are stuck. "1,800 goroutines blocked on \`chan send\` in \`firstMatch\`" points straight at the line.

        In tests, compare the goroutine count before and after, or use one of the open-source leak-checking libraries that fails a test if goroutines are left behind.

        Usual causes: a send nobody receives, a receive nobody sends to, a channel never closed, a missing \`ctx.Done()\` case.` },

    { kind: 'code', title: 'Deadlocks: when everyone is waiting',
      body: 'The simplest deadlock, and the message Go prints. Tap the lines.',
      code: { lang: 'go', src: `
        func main() {
            ch := make(chan int)
            ch <- 1
            fmt.Println(<-ch)
        }

        // fatal error: all goroutines are asleep - deadlock!
        //
        // goroutine 1 [chan send]:
        // main.main()
        //     /src/main.go:3 +0x36`,
        notes: {
          3: 'Unbuffered send with no other goroutine to receive. `main` waits for itself.',
          7: 'The runtime notices that **every** goroutine is blocked and stops the program.',
          9: 'It tells you what each goroutine was doing: here, stuck on a channel send.'
        } },
      note: 'The runtime only catches it when *all* goroutines are stuck. In a real server, other goroutines (the HTTP listener, timers) are still alive, so a deadlock just looks like **some requests hang forever**. A goroutine profile then shows them all parked on the same lock or channel.' },

    { kind: 'example', title: 'The lock-ordering deadlock',
      body: `A classic from real code. Moving credit between two patient accounts:

        \`\`\`go
        func transfer(from, to *Account, n int) {
            from.mu.Lock()
            defer from.mu.Unlock()
            to.mu.Lock()
            defer to.mu.Unlock()
            // ...
        }
        \`\`\`

        Request 1 calls \`transfer(alice, bob)\` and locks Alice. At the same moment request 2 calls \`transfer(bob, alice)\` and locks Bob. Now each waits for the lock the other holds. **Forever.** Only under load, only sometimes.

        The fix is a **consistent lock order**: always lock the account with the smaller ID first, whichever direction the money goes. Or avoid holding two locks at once.` },

    { kind: 'steps', title: 'Testing concurrent code',
      body: 'Concurrency bugs hide from a single green run. These habits flush them out.',
      steps: [
        { title: 'Always run with -race', body: '`go test -race ./...` locally and in CI. It is the single most effective concurrency tool Go has.' },
        { title: 'Run it many times', body: '`go test -race -count=100 -run TestCache ./cache` repeats the test, shaking out timing-dependent failures. `-count=1` also skips the test cache.' },
        { title: 'Synchronise, never sleep', body: 'Wait with channels or a WaitGroup, not `time.Sleep(100 * time.Millisecond)`. Sleeps are slow when generous and flaky when not.' },
        { title: 'Fail fast on hangs', body: 'A deadlocked test waits until the test timeout, 10 minutes by default. Pass `-timeout 30s` and you get a stack dump of every goroutine much sooner.' },
        { title: 'Check nothing is left behind', body: 'Compare goroutine counts before and after, or use a leak-checking library, so leaks fail tests instead of pagers.' }
      ] },

    { kind: 'tip', title: 'When not to use concurrency at all',
      body: `Concurrency is a cost: more code paths, harder tests, new bug types. Reach for it when it pays:

        - **Yes:** several independent network or disk calls that each spend most of their time waiting.
        - **Yes:** CPU-heavy work on a large dataset that splits cleanly across cores.
        - **No:** steps that depend on each other’s results. They are sequential by nature.
        - **No:** a loop over 12 items in memory. The goroutine bookkeeping can cost more than the work.
        - **No:** "it might be faster". Measure first; a benchmark (next module) settles it.

        Remember, too, that an HTTP server already runs **each request in its own goroutine**. Most handlers need no extra concurrency of their own.` },

    { kind: 'tip', title: 'What to search for',
      body: `Searches for when production misbehaves:

        - \`go race detector WARNING: DATA RACE\`
        - \`go goroutine leak pprof goroutine profile\`
        - \`go all goroutines are asleep deadlock\`
        - \`go test -race -count flaky\`
        - \`go lock ordering deadlock mutex\`

        Read **"Data Race Detector"** and **"Diagnostics"** in the Go documentation on go.dev, and the \`runtime/pprof\` and \`net/http/pprof\` package docs on pkg.go.dev.` }
  ],

  activities: [
    { type: 'bucket', after: 1, prompt: 'Race, leak or deadlock? Sort each symptom.', buckets: ['Race', 'Leak', 'Deadlock'],
      items: [['A counter is occasionally a few too low', 0], ['`fatal error: concurrent map writes`', 0], ['Goroutine count climbs all day and never falls', 1], ['Memory staircase fixed by a nightly restart', 1], ['A test hangs until the 10-minute timeout', 2], ['`all goroutines are asleep - deadlock!`', 2], ['Two requests freeze forever, each holding one account lock', 2], ['A test fails once in fifty runs with a different value', 0]],
      explain: 'Wrong or flickering results point at races. Slow, steady growth points at leaks. Things that stop and never move again point at deadlocks.' },

    { type: 'short', after: 2, q: 'Which flag turns on Go’s race detector for `go test`, `go run` and `go build`?', accept: ['-race', 'race', '--race'], hint: 'One word, after a dash.',
      explain: '`-race` instruments memory accesses and reports any two unsynchronised accesses that actually happen during the run. Use it on every test run in CI.' },

    { type: 'spot', after: 3, prompt: 'This “send the reminder, but give up after 2 seconds” helper leaks a goroutine every time it times out. Tap the line to change.',
      code: { lang: 'go', src: `
        func remindWithTimeout(p Patient) error {
            done := make(chan error)
            go func() {
                done <- sendReminder(p)
            }()
            select {
            case err := <-done:
                return err
            case <-time.After(2 * time.Second):
                return ErrTimeout
            }
        }` },
      lines: [2],
      explain: 'After a timeout nobody receives from `done`, so the goroutine blocks on line 4 forever. Make the channel buffered (`make(chan error, 1)`) so the send always succeeds and the goroutine can exit. Passing a context to `sendReminder` would also stop the work itself.' },

    { type: 'tf', statement: 'If `go test -race` passes, your code has no data races.', answer: false,
      explain: 'The detector reports only races that actually occur during that run. Code paths your tests never exercise concurrently stay unchecked. It is designed not to cry wolf, but silence is not proof.' },

    { type: 'mcq', q: 'A production pod has 40,000 goroutines and climbing. The `/debug/pprof/goroutine` profile shows 39,800 of them parked at `chan send` inside `firstMatch`. What is the most likely cause?',
      options: ['Senders on a channel that nobody receives from any more', 'The pod has too little CPU to run the goroutines', 'A data race corrupting the channel’s internals', 'The HTTP server creating too many request goroutines'],
      answer: 0,
      why: [null, 'Short of CPU, goroutines would be runnable, not parked on a send.', 'A race does not leave goroutines neatly blocked in one place.', 'Request goroutines finish when the request does; these are stuck on a send.'],
      explain: 'Thousands of goroutines blocked on the same send is the classic leak signature: the receiver returned (often on a timeout or the first answer) and the remaining senders can never finish.' },

    { type: 'spot', prompt: 'Under load, a few transfers freeze for ever. Tap the line that makes the deadlock possible.',
      code: { lang: 'go', src: `
        func transfer(from, to *Account, pence int) {
            from.mu.Lock()
            defer from.mu.Unlock()
            to.mu.Lock()
            defer to.mu.Unlock()
            from.balance -= pence
            to.balance += pence
        }` },
      lines: [2, 4],
      explain: 'Locks are taken in argument order. `transfer(a, b)` and `transfer(b, a)` running together can each hold one lock and wait for the other. Lock in a consistent order (for example, lower account ID first) regardless of direction.' },

    { type: 'ab', q: 'A handler needs to trim a name, lower-case an email and validate a postcode format, all in memory. Which is the better code?',
      a: { lang: 'go', label: 'Sequential', src: `
        name := strings.TrimSpace(in.Name)
        email := strings.ToLower(in.Email)
        if !postcodeRE.MatchString(in.Postcode) {
            return ErrBadPostcode
        }` },
      b: { lang: 'go', label: 'Three goroutines', src: `
        var wg sync.WaitGroup
        wg.Add(3)
        go func() { defer wg.Done(); name = strings.TrimSpace(in.Name) }()
        go func() { defer wg.Done(); email = strings.ToLower(in.Email) }()
        go func() { defer wg.Done(); ok = postcodeRE.MatchString(in.Postcode) }()
        wg.Wait()
        if !ok {
            return ErrBadPostcode
        }` },
      answer: 'a',
      explain: 'Each step takes nanoseconds and waits on nothing. Starting and coordinating three goroutines costs more than the work, and adds code to review and test. Concurrency pays off when tasks spend real time waiting.' },

    { type: 'order', prompt: 'Memory in `notifications` climbs all day. Put the investigation in a sensible order.',
      items: ['Check the goroutine count metric alongside memory', 'Grab a goroutine profile from /debug/pprof/goroutine', 'Find the stack where thousands of goroutines are parked', 'Write a test that reproduces the leak', 'Fix it, then confirm the count stays flat in a test and in production'],
      explain: 'Confirm it is goroutines, find where they are stuck, reproduce it in a test so it cannot come back, then fix and verify.' },

    { type: 'scenario', title: 'The test that fails on Thursdays', intro: 'Your PR (pull request) adds a background refresher to the session cache in `accounts-auth`. CI is red about one run in ten: `TestCacheRefresh` sees an old value. Locally it always passes. A reviewer comments: *"Flaky test? Just re-run it."*',
      meters: { 'confidence': 40, 'team trust': 60 },
      steps: [
        { text: 'What do you do first?',
          choices: [
            { label: 'Run it locally with `-race -count=200`', score: 2, effects: { confidence: 25 }, feedback: 'On run 37: `WARNING: DATA RACE`, the refresher writing the map while `Get` reads it. Repeating with the race detector turned "sometimes" into "here".' },
            { label: 'Re-run CI until it goes green', score: 0, effects: { confidence: -10, 'team trust': -10 }, feedback: 'It goes green. The race ships. Two weeks later it crashes production with `concurrent map writes`.' },
            { label: 'Add `time.Sleep(500 * time.Millisecond)` before the assertion', score: 0, effects: { confidence: -5 }, feedback: 'The test now passes more often and hides the real bug, and it is half a second slower forever.' }
          ] },
        { text: 'How do you fix the code?',
          choices: [
            { label: 'Guard the map with the cache’s mutex in both the refresher and `Get`', score: 2, effects: { confidence: 20, 'team trust': 10 }, feedback: 'Every access to shared state goes through the same lock. The race report disappears on 1,000 runs.' },
            { label: 'Lock only in the refresher, because only it writes', score: 0, effects: { confidence: -15 }, feedback: 'A race needs only one writer. Readers must take the lock too (a read lock with RWMutex).' }
          ] },
        { text: 'The test itself waits with `time.Sleep` for the refresher to run. How should it wait?',
          choices: [
            { label: 'Inject the refresh trigger (a channel or a fake clock) so the test controls it', score: 2, effects: { confidence: 15, 'team trust': 15 }, feedback: 'Now the test is fast and deterministic. The next module, on testing, shows how to inject clocks.' },
            { label: 'Keep the sleep but make it 2 seconds to be safe', score: 1, effects: { 'team trust': -5 }, feedback: 'Less flaky, much slower, and still timing-based. Slow CI is how teams start skipping tests.' }
          ] }
      ],
      outro: 'Flaky concurrent tests are usually **real bugs** knocking. Answer with `-race -count=N`, not the re-run button.' }
  ],

  flashcards: [
    { q: 'How do you run Go tests with the race detector?', a: '`go test -race ./...`. It reports races that actually happen during the run, with stacks for both accesses.' },
    { q: 'What is a goroutine leak?', a: 'A goroutine that can never finish, usually blocked on a channel or lock nobody will release, so it and its memory stay forever.' },
    { q: 'How do you find where goroutines are stuck in production?', a: 'Take a goroutine profile (for example from `net/http/pprof` at /debug/pprof/goroutine) and look for many goroutines parked at the same line.' },
    { q: 'When does Go print "all goroutines are asleep - deadlock!"?', a: 'Only when every goroutine is blocked. In a server, a deadlock usually just shows up as hanging requests.' },
    { q: 'How do you avoid lock-ordering deadlocks?', a: 'Always take multiple locks in one consistent order (for example by ID), or avoid holding two at once.' }
  ],

  glossary: [
    { term: 'Race detector', def: 'Go’s built-in tool, enabled with `-race`, that watches memory accesses while code runs and reports any unsynchronised conflicting ones.', aka: ['-race', 'go test -race'], like: 'A CCTV camera that catches collisions, but only in rooms you walk through.' },
    { term: 'Goroutine leak', def: 'A goroutine that can never finish, typically blocked forever on a channel or lock, holding its memory until the program exits.', like: 'A waiter left standing at the pass for a cancelled order.' },
    { term: 'Goroutine profile', def: 'A snapshot of every goroutine and where it is blocked, grouped by stack, served by Go’s pprof tooling.', aka: ['pprof goroutine'], like: 'A headcount showing where everybody in the building is standing.' },
    { term: 'pprof', def: 'Go’s profiling tools and data format, used for CPU, memory and goroutine profiles. `net/http/pprof` exposes them over HTTP.', like: 'A medical scan for a running program.' },
    { term: 'Lock ordering', def: 'A rule that multiple locks are always acquired in the same order, which prevents two goroutines each holding the lock the other wants.', like: 'Everyone takes the pan before the spatula.' },
    { term: 'Test timeout (go test)', def: 'The limit after which `go test` stops a hung test binary and prints every goroutine’s stack. 10 minutes by default; set with `-timeout`.', aka: ['-timeout'], like: 'A referee’s final whistle.' }
  ],

  takeaways: [
    'Race = wrong or flickering results. Leak = slow growth. Deadlock = frozen.',
    '`go test -race ./...` everywhere; repeat with `-count=N` to flush out timing bugs.',
    'Every goroutine needs a way to finish: buffered result channels, closed channels, `ctx.Done()`.',
    'Concurrency is a cost. Use it for real waiting, not tiny in-memory steps.'
  ],

  links: [
    { label: 'Go documentation', url: 'https://go.dev/doc/' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.boss('go-concurrency', {
  title: 'The Goroutine Hydra',
  intro: 'Cut off one goroutine and two more appear, all blocked on the same channel. Channels, select, locks, context, races, leaks and deadlocks: show the Hydra you know how every goroutine ends.',
  questions: [
    { type: 'bucket', prompt: 'What does each operation do?', buckets: ['Blocks', 'Panics', 'Returns at once'],
      items: [['Receive from a nil channel', 0], ['Send on an unbuffered channel with no receiver', 0], ['Send on a closed channel', 1], ['Close a closed channel', 1], ['Receive from a closed, drained channel', 2], ['`select` with no ready case but a `default`', 2]],
      explain: 'Nil and unready channels block; misuse of closed channels panics; closed channels hand out zero values; `default` makes a select non-blocking.' },

    { type: 'spot', prompt: 'This function returns the first provider’s answer. Tap the line that makes it leak goroutines.',
      code: { lang: 'go', src: `
        func fastest(ctx context.Context, pc string) Match {
            ch := make(chan Match)
            for _, p := range providers {
                go func() { ch <- p.Lookup(ctx, pc) }()
            }
            return <-ch
        }` },
      lines: [2],
      explain: 'Only one value is ever received, so the other senders block forever on the unbuffered channel. A buffer of `len(providers)` lets them all finish.' },

    { type: 'cloze', code: true, text: 'ctx, cancel := context.WithTimeout(r.{{Context}}(), 2*time.Second)\ndefer {{cancel}}()\nselect {\ncase res := <-results:\n    return res, nil\ncase <-ctx.{{Done}}():\n    return nil, ctx.Err()\n}',
      distractors: ['Background', 'Close', 'Wait', 'Stop'],
      explain: 'Derive from the request’s context, always defer the cancel, and select on `ctx.Done()` so the wait ends when the deadline passes or the client leaves.' },

    { type: 'ab', q: 'A worker pool’s results channel has four senders. Which closing code is correct?',
      a: { lang: 'go', label: 'Close after Wait', src: `
        go func() {
            wg.Wait()
            close(results)
        }()
        for r := range results {
            save(r)
        }` },
      b: { lang: 'go', label: 'Each worker closes', src: `
        go func() {
            defer wg.Done()
            defer close(results)
            for j := range jobs {
                results <- handle(j)
            }
        }()` },
      answer: 'a',
      explain: 'With four senders, letting each one close means the second close panics and the other workers panic on send. A single goroutine that waits for every worker and then closes once is the standard pattern.' },

    { type: 'match', prompt: 'Match the problem to the tool.',
      pairs: [['Count requests from many goroutines', '`atomic.Int64`'], ['Build an expensive client on first use', '`sync.Once`'], ['Run three fetches, fail on the first error', '`errgroup.WithContext`'], ['Stop a call that is taking too long', '`context.WithTimeout`'], ['Cap concurrent calls at 20', 'A buffered channel used as a semaphore'], ['Wait on a reply or a timer', '`select`']] },

    { type: 'tf', statement: 'Receiving from a closed channel never blocks: once any buffered values are drained, it returns the zero value straight away.', answer: true,
      explain: 'That is why `range` can end and why `<-ctx.Done()` fires for everyone at once: a closed channel is always ready. The two-value form `v, ok := <-ch` reports `ok == false` once it is drained.' },

    { type: 'mcq', q: 'An `orders-api` handler passes `context.Background()` to its DynamoDB and HTTP calls. What is the main consequence?',
      options: ['Calls keep running after the client disconnects or the deadline passes', 'Every call fails immediately with context.Canceled', 'The calls can no longer carry request IDs in their logs', 'The AWS SDK refuses to accept a background context'],
      answer: 0,
      why: [null, 'Background is never cancelled, so it never fails anything.', 'True that values are lost, but the big problem is losing cancellation and deadlines.', 'The SDK accepts any context.'],
      explain: '`Background()` cuts the link to the request’s context: no cancellation, no deadline. Slow downstream calls then pile up instead of stopping.' },

    { type: 'spot', prompt: 'This cache crashes with `concurrent map writes` under load. Tap the line that is unprotected.',
      code: { lang: 'go', src: `
        func (c *Cache) Get(k string) (string, bool) {
            c.mu.RLock()
            defer c.mu.RUnlock()
            v, ok := c.m[k]
            return v, ok
        }

        func (c *Cache) Set(k, v string) {
            c.m[k] = v
        }` },
      lines: [9],
      explain: '`Set` writes the map without taking the lock. Readers are protected from each other, but nothing stops two writers, or a writer and a reader, colliding. `Set` needs `c.mu.Lock()` and `defer c.mu.Unlock()`.' },

    { type: 'estimate', q: 'A semaphore allows **10** calls at once. You have **600** calls, each waiting about **0.5 s** on the network. Roughly how many seconds does the batch take?', answer: 30, unit: 'seconds', min: 1, max: 1000, tolerance: 1.6,
      explain: '600 ÷ 10 = 60 rounds of 0.5 s ≈ **30 seconds**. Sequentially it would be 300 s; unbounded, about 0.5 s, if the other side survived.' },

    { type: 'order', prompt: 'A CI test fails one run in twenty. Order the steps to deal with it properly.',
      items: ['Reproduce locally with `go test -race -count=200 -run TestX`', 'Read the race report’s two stacks to find the shared variable', 'Protect the shared state (mutex, atomic or channel)', 'Replace any `time.Sleep` in the test with real synchronisation', 'Re-run many times with `-race` to confirm it is gone'],
      explain: 'Reproduce, diagnose with the detector, fix the code, fix the test’s timing assumptions, then prove it with repetition.' },

    { type: 'short', q: 'Which method of `context.Context` returns a channel that is closed when the context is cancelled?', accept: ['Done', 'Done()', 'ctx.Done()', 'ctx.Done'],
      explain: '`Done()` returns a channel closed on cancellation or deadline; select on it in loops that must stop early. `Err()` then says why.' },

    { type: 'multi', q: 'Which of these are good reasons **not** to add goroutines?',
      options: ['Each step needs the previous step’s result', 'The work is a few nanoseconds of in-memory string handling', 'It is an HTTP handler, which already runs in its own goroutine per request, and has one DB call', 'You need to call five slow, independent services', 'A large CPU-heavy job splits cleanly across cores'],
      answers: [0, 1, 2],
      explain: 'Dependent steps, tiny in-memory work and a single call gain nothing from extra goroutines. Independent slow I/O and divisible CPU-heavy work are where concurrency pays.' }
  ]
});

KS.sheet('go-concurrency', {
  title: 'Go concurrency cheat sheet',
  sections: [
    { title: 'Channels', md: `| Operation | Open | Closed | Nil |
|---|---|---|---|
| send | blocks if no room | **panics** | blocks forever |
| receive | blocks if empty | zero value, \`ok=false\` | blocks forever |
| close | fine | **panics** | **panics** |

- \`make(chan T)\` unbuffered = handshake; \`make(chan T, n)\` = n slots of slack
- \`for v := range ch\` ends only when ch is closed
- **The sender closes, once.** Many senders: \`wg.Wait()\` then \`close\` in one goroutine
- \`<-chan T\` receive-only, \`chan<- T\` send-only` },
    { title: 'select & patterns', md: `\`\`\`go
select {
case v := <-ch:          // whichever is ready first
case <-time.After(2*time.Second): // timeout
case <-ctx.Done():       // cancelled
default:                 // never block
}
\`\`\`
- **Worker pool:** N goroutines \`range jobs\`, send to \`results\`
- **Fan-out:** one channel → many workers. **Fan-in:** many → one
- **Pipeline:** stages joined by channels; each closes its output
- **Semaphore:** \`sem := make(chan struct{}, 10)\`; \`sem <- struct{}{}\` before, \`<-sem\` after` },
    { title: 'sync toolbox', md: `| Need | Use |
|---|---|
| Shared map/struct | \`sync.Mutex\` + \`defer Unlock()\` |
| Mostly reads | \`sync.RWMutex\` (measure first) |
| One hot number | \`atomic.Int64\` |
| Wait for N goroutines | \`sync.WaitGroup\` (\`Add\` before \`go\`) |
| Exactly once, lazily | \`sync.Once\` |
| Parallel tasks + first error | \`errgroup.WithContext\`, \`SetLimit\` |

Mutex next to its data, pointer receivers, no slow I/O while locked.` },
    { title: 'context', md: `- \`ctx context.Context\` is the **first parameter**, never a struct field
- In handlers: \`ctx := r.Context()\`, never \`context.Background()\`
- \`ctx, cancel := context.WithTimeout(ctx, d)\` then **\`defer cancel()\`**
- Outgoing HTTP: \`http.NewRequestWithContext(ctx, …)\`; AWS SDK v2 takes ctx on every call
- Your loops: \`case <-ctx.Done(): return ctx.Err()\`
- \`errors.Is(err, context.DeadlineExceeded)\` (time ran out) vs \`context.Canceled\`
- \`WithValue\`: request ID, trace ID, user. Not clients, config or options. Unexported key type` },
    { title: 'Races, leaks, deadlocks', md: `| Bug | Symptom | Tool |
|---|---|---|
| Race | wrong/flickering values, \`concurrent map writes\` | \`go test -race\` |
| Leak | goroutines and memory only go up | goroutine metric, \`/debug/pprof/goroutine\` |
| Deadlock | requests hang; \`all goroutines are asleep\` | goroutine profile, \`-timeout\` stack dump |

Leak fixes: buffer result channels, close channels, select on \`ctx.Done()\`. Deadlock fix: consistent lock order.` },
    { title: 'Commands & habits', md: `- \`go test -race ./...\` in CI, always
- \`go test -race -count=100 -run TestX ./pkg\` to shake out flakes
- \`go test -timeout 30s\` to fail fast on hangs (default 10m)
- \`go vet ./...\` catches copied locks and lost cancel funcs
- Synchronise with channels/WaitGroup, **never** \`time.Sleep\`
- Before writing \`go\`: how does it end, who waits, who sees its error?
- Bound every fan-out that calls a network service` }
  ]
});

