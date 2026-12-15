/* Module: aws-compute-storage — Lambda, API Gateway, S3 & CloudWatch.  Schema: docs/CONTENT_GUIDE.md.  Check with: node tools/validate.mjs aws-compute-storage */

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('aws-lambda', {
  eli5: 'Lambda runs a small piece of your code only when something happens, such as an HTTP request, a message or a new file, and AWS handles the servers, the scaling and the switching off.',

  cards: [
    { kind: 'concept', title: 'There is no server to log in to',
      body: 'A ticket asks for a job that runs every 15 minutes. In older setups you would ask "which server does it run on?" Here, the answer is: none that you manage. Tap the lines.',
      code: { lang: 'text', src: `
        NOTIF-203  Send appointment reminder emails
        New Lambda: reminders-{env}, Go, arm64.
        Trigger: EventBridge schedule, every 15 minutes.
        Reads due reminders, queues one message per email
          on notifications-{env} (SQS).
        Timeout 60s, memory 256 MB. Env: TABLE_NAME, QUEUE_URL.
        AC: a failed run must not send duplicate emails.`,
        notes: {
          2: '**Lambda** runs a function you upload. You choose the language runtime and the processor type; AWS runs it when needed.',
          3: 'A **trigger** (or event source) decides *when* it runs. Here a timer; elsewhere an HTTP request, a queue message or a new file.',
          5: 'Another trigger in disguise: a second Lambda in the notifications service will be invoked by messages on this queue.',
          6: '**Timeout** and **memory** are the two main dials you set per function. Environment variables carry its settings.',
          7: 'Retries happen in event-driven systems, so the work must be safe to repeat ([[idempotent]]).'
        } } },

    { kind: 'metaphor', title: 'The on-call chef',
      body: `Imagine a restaurant with **no kitchen staff waiting around**. When an order slip arrives, an agency sends a chef.

        - The **first** order of a quiet morning is slow: the chef has to arrive, put on whites and light the stove. That is a **cold start**.
        - Once there, the chef handles the next orders quickly, and stays a while in case more come. That is a **warm** environment.
        - Each chef cooks **one order at a time**. Ten orders at once? The agency sends ten chefs.
        - Every chef has a strict **shift limit**. Run over and they walk out mid-dish: a **timeout**.
        - You pay for the minutes they actually cook, not for an empty kitchen.

        Where it breaks: chefs remember what they learned between orders, but a Lambda environment can disappear at any moment, so never rely on it for anything that must be kept.` },

    { kind: 'code', title: 'A Lambda handler in Go',
      body: 'A Go Lambda is an ordinary `main` package that hands one function to `lambda.Start`, from the `github.com/aws/aws-lambda-go` module. Tap the lines.',
      code: { lang: 'go', src: `
        type handler struct {
            db    *dynamodb.Client
            table string
        }

        func (h *handler) handle(ctx context.Context, e events.SQSEvent) error {
            for _, msg := range e.Records {
                if err := h.process(ctx, msg.Body); err != nil {
                    return fmt.Errorf("message %s: %w", msg.MessageId, err)
                }
            }
            return nil
        }

        func main() {
            cfg, err := config.LoadDefaultConfig(context.Background())
            if err != nil {
                log.Fatalf("load aws config: %v", err)
            }
            h := &handler{db: dynamodb.NewFromConfig(cfg), table: os.Getenv("TABLE_NAME")}
            lambda.Start(h.handle)
        }`,
        notes: {
          6: 'The **handler**: takes a context and an **event** (here a batch of SQS messages, typed by the `events` package) and returns an error. Other triggers have other event types.',
          9: 'Returning an error tells Lambda the invocation **failed**. What happens next depends on the trigger: more on that shortly.',
          16: 'Code in `main` before `lambda.Start` is the **init** phase: it runs once per cold start. Build SDK clients here, never inside the handler.',
          20: 'Settings come from **environment variables** configured on the function, so one binary serves dev and prod.',
          21: '`lambda.Start` never returns: it loops, receiving events and calling your handler.'
        } },
      note: 'Go is deployed as a compiled binary called `bootstrap` on Lambda’s OS-only runtime (`provided.al2023`). Your team’s build script or IaC handles this; you mostly see `GOOS=linux go build -o bootstrap`.' },

    { kind: 'sequence', title: 'A cold start, then a warm one',
      body: 'What Lambda does when events arrive. Step through it.',
      actors: ['Trigger', 'Lambda service', 'Execution environment'],
      steps: [
        { from: 0, to: 1, label: 'event #1', note: 'An event arrives and no environment is free.' },
        { from: 1, to: 2, label: 'create, load your code', note: 'Lambda creates a fresh **execution environment** (a small, isolated micro-VM) and loads your binary.' },
        { at: 2, label: 'init: run main()', note: 'Your `main` runs up to `lambda.Start`: config loaded, clients built. This is the **cold start** cost.' },
        { at: 2, label: 'handler(event #1)', note: 'Then your handler runs. Billing covers the time your code runs.' },
        { from: 0, to: 1, label: 'event #2', note: 'A second event arrives a moment later.' },
        { from: 1, to: 2, label: 'reuse warm environment', note: 'The environment is still there, so init is **skipped**. Your clients and any cached values are still in memory.' },
        { note: 'If two events arrive at the same instant, Lambda runs two environments side by side: each handles **one event at a time**. Quiet for a while? Environments are shut down, and the next event pays a cold start again.' }
      ] },

    { kind: 'pitfall', title: 'Cold starts, and what to do about them',
      body: `A cold start adds latency to whichever unlucky request triggers it. For a queue consumer, nobody notices. For a user tapping a button after a quiet night, they might.

        What actually helps:

        - **Keep init small**: build clients once, avoid loading huge files or making many network calls in \`main\`.
        - **Keep the package small**: fewer dependencies, smaller binary. Go’s single compiled binary already starts quickly compared with many runtimes.
        - **Provisioned concurrency**: pay to keep some environments initialised and ready. Real, effective, and it costs money even when idle.

        What does **not** help: creating SDK clients *inside* the handler. That makes every request pay part of a cold start.

        Do measure before worrying. The CloudWatch lesson shows how to count cold starts from the logs.` },

    { kind: 'concept', title: 'The dials: timeout, memory, environment',
      body: `Each function has a handful of settings, usually in your IaC:

        - **Timeout**: how long one invocation may run before Lambda kills it. The default is **3 seconds**; the maximum is **15 minutes**. You will see \`Task timed out after 3.00 seconds\` in logs when someone forgot to raise it.
        - **Memory**: how much RAM the environment gets. **CPU power scales with memory**, so raising memory can make a slow function faster, and sometimes cheaper overall.
        - **Environment variables**: plain settings like \`TABLE_NAME\`. Lambda also sets some itself, such as \`AWS_REGION\`.

        Your handler’s \`ctx\` carries a **deadline** matching the remaining time. Pass it to every SDK and HTTP call, so they give up before Lambda pulls the plug and you can log a useful error.

        Cost, roughly: you pay per request plus for duration × memory. Check the pricing page for real numbers.` },

    { kind: 'diagram', title: 'Common triggers',
      body: 'The same function shape, very different ways of being called. Each trigger sends its own event type (`events.APIGatewayV2HTTPRequest`, `events.SQSEvent`, `events.S3Event`…).',
      nodes: [
        { id: 'api', label: 'API Gateway (HTTP)', icon: '🚪', x: 0, y: 0, tone: 'info' },
        { id: 'sqs', label: 'SQS queue', icon: '📬', x: 1, y: 0, tone: 'info' },
        { id: 's3', label: 'S3: new file', icon: '🪣', x: 2, y: 0, tone: 'info' },
        { id: 'sch', label: 'EventBridge schedule', icon: '⏰', x: 3, y: 0, tone: 'info' },
        { id: 'fn', label: 'Your Lambda function', icon: '⚡', x: 1, y: 2, tone: 'accent' },
        { id: 'esm', label: 'Event source mapping', icon: '🔁', x: 1, y: 1, tone: 'muted' }
      ],
      edges: [
        { from: 'api', to: 'fn', label: 'sync: caller waits' },
        { from: 'sqs', to: 'esm', label: 'Lambda polls' },
        { from: 'esm', to: 'fn', label: 'batches' },
        { from: 's3', to: 'fn', label: 'async' },
        { from: 'sch', to: 'fn', label: 'async' }
      ],
      caption: 'API Gateway waits for your answer. S3 and schedules hand the event over and move on (Lambda retries async failures a couple of times). For SQS, Lambda itself reads the queue in batches.' },

    { kind: 'example', title: 'When a batch half-fails',
      body: `With an SQS trigger, Lambda hands you a **batch** of messages. If your handler returns an error, **the whole batch** goes back on the queue and is retried, including messages that already succeeded.

        The fix is a **partial batch response**: turn on *ReportBatchItemFailures* for the trigger and return only the failed message IDs.

        \`\`\`go
        func (h *handler) handle(ctx context.Context, e events.SQSEvent) (events.SQSEventResponse, error) {
            var resp events.SQSEventResponse
            for _, msg := range e.Records {
                if err := h.process(ctx, msg.Body); err != nil {
                    resp.BatchItemFailures = append(resp.BatchItemFailures,
                        events.SQSBatchItemFailure{ItemIdentifier: msg.MessageId})
                }
            }
            return resp, nil
        }
        \`\`\`

        A message that keeps failing should end up in a **[[dead-letter queue]]** after a set number of attempts, so one poison message cannot block the rest.` },

    { kind: 'compare', title: 'Lambda or a container?',
      body: 'Both run your Go code. The honest answer is often "either would work"; teams have strong and differing opinions. These are the usual deciding factors.',
      cols: ['Lambda fits well', 'A container fits better'],
      rows: [
        ['Traffic', 'Spiky, unpredictable or low; idle at night', 'Steady and high all day'],
        ['Run time', 'Seconds to a few minutes', 'Longer than 15 minutes, or always running'],
        ['Shape', 'Reacting to events: requests, messages, files, timers', 'Long-lived connections, background loops'],
        ['Startup', 'Fast init; cold starts acceptable', 'Heavy startup you want to pay once'],
        ['Operations', 'No servers or scaling to manage', 'More control over runtime, networking and cost'],
        ['On AWS', 'Lambda', 'ECS on Fargate, or Kubernetes (EKS)']
      ] },

    { kind: 'tip', title: 'What to search for',
      body: `Searches that answer most Lambda questions:

        - \`aws-lambda-go lambda.Start handler signature\`
        - \`lambda go provided.al2023 bootstrap\`
        - \`lambda sqs partial batch response ReportBatchItemFailures\`
        - \`lambda "Task timed out after"\`
        - \`lambda cold start provisioned concurrency\`
        - \`lambda asynchronous invocation retries destinations\`

        Read the **AWS Lambda Developer Guide** (especially "Building Lambda functions with Go" and the pages on event source mappings and invocation types) and the \`aws-lambda-go\` module’s \`events\` package docs on pkg.go.dev for every event type’s fields.` }
  ],

  activities: [
    { type: 'cloze', after: 2, code: true, text: `func (h *handler) handle(ctx context.{{Context}}, e events.{{SQSEvent}}) error {
          // …
      }

      func main() {
          h := newHandler()
          lambda.{{Start}}(h.handle)
      }`,
      distractors: ['Request', 'Run', 'Serve', 'SQSMessage', 'Background'],
      explain: 'A Go handler takes a `context.Context` and a typed event, and `lambda.Start` hands it to the runtime, which calls it once per event (or batch).' },

    { type: 'tf', after: 3, statement: 'Code in `main()` before `lambda.Start` runs again on every invocation.', answer: false,
      explain: 'It runs once per **cold start**, during init. Warm invocations reuse the environment and skip straight to the handler. That is why SDK clients belong in `main`.' },

    { type: 'estimate', after: 5, q: 'What is the maximum timeout you can set on a single Lambda invocation?', answer: 15, unit: 'minutes', min: 1, max: 240, tolerance: 2,
      explain: '15 minutes. Anything that might run longer should be split into smaller steps or run in a container instead. The **default** is only 3 seconds, which catches many people out.' },

    { type: 'order', prompt: 'Put the cold-start sequence in order.',
      items: ['An event arrives with no free environment', 'Lambda creates an execution environment and loads the binary', 'main() runs: config loaded, clients built', 'The handler processes the event', 'The environment stays warm for the next event'],
      explain: 'Init happens once, before the first handler call. Later events that find the environment warm skip straight to the handler.' },

    { type: 'bucket', prompt: 'How does each trigger invoke the function?', buckets: ['Synchronous: caller waits', 'Asynchronous: hand over and go', 'Polling: Lambda reads a queue or stream'],
      items: [['API Gateway route', 0], ['`aws lambda invoke` from the CLI (default)', 0], ['S3 object created', 1], ['EventBridge schedule every 15 minutes', 1], ['SQS queue', 2], ['DynamoDB stream', 2]],
      explain: 'Sync callers get your response or error directly. Async events are queued by Lambda and retried on failure. Queues and streams are read by an event source mapping, in batches.' },

    { type: 'spot', prompt: 'The function has a 10-second timeout, yet slow DynamoDB calls get killed with no useful error logged. Tap the line responsible.',
      code: { lang: 'go', src: `
        func (h *handler) handle(ctx context.Context, e events.SQSEvent) error {
            for _, msg := range e.Records {
                r, err := decodeReminder(msg.Body)
                if err != nil {
                    return fmt.Errorf("decode %s: %w", msg.MessageId, err)
                }
                _, err = h.db.PutItem(context.Background(), r.toPutInput(h.table))
                if err != nil {
                    return fmt.Errorf("save %s: %w", r.ID, err)
                }
            }
            return nil
        }` },
      lines: [7],
      explain: 'Line 7 passes `context.Background()`, which has no deadline, instead of the handler’s `ctx`. The SDK call cannot know the function is about to time out, so Lambda kills it mid-call. Pass `ctx` everywhere.' },

    { type: 'ab', q: 'Ten SQS messages arrive in one batch and message 4 fails. Which handler behaves better?',
      a: { lang: 'go', label: 'Report failures', src: `
        var resp events.SQSEventResponse
        for _, m := range e.Records {
            if err := h.process(ctx, m.Body); err != nil {
                resp.BatchItemFailures = append(resp.BatchItemFailures,
                    events.SQSBatchItemFailure{ItemIdentifier: m.MessageId})
            }
        }
        return resp, nil` },
      b: { lang: 'go', label: 'Return the error', src: `
        for _, m := range e.Records {
            if err := h.process(ctx, m.Body); err != nil {
                return events.SQSEventResponse{}, err
            }
        }
        return events.SQSEventResponse{}, nil` },
      answer: 'a',
      explain: 'Returning an error makes the **whole batch** visible again: messages 1–3 are processed twice and 5–10 wait. Reporting only message 4 as failed (with ReportBatchItemFailures enabled) retries just that one.' },

    { type: 'mcq', q: 'Which job is the poorest fit for Lambda?',
      options: ['A nightly import that takes about two hours to run', 'Resizing a photo every time one is uploaded to S3', 'An HTTP endpoint used a few hundred times a day', 'Sending an email for each message on a queue'],
      answer: 0,
      why: [null, 'Short, event-driven work: a classic Lambda job.', 'Low, spiky traffic with no idle cost suits Lambda well.', 'Queue-triggered, short work per message: a good fit.'],
      explain: 'A single invocation cannot run beyond 15 minutes. A two-hour job needs splitting into steps or a container (for example ECS on Fargate).' },

    { type: 'scenario', title: 'The reminders Lambda goes live', intro: 'You built `reminders-dev` from NOTIF-203. It is time to make it production-ready. Watch the meters.',
      meters: { reliability: 50, latency: 60, cost: 70 },
      steps: [
        { text: 'First test run in dev. The logs end with `Task timed out after 3.00 seconds`. The run normally needs about 20 seconds. What do you change?',
          choices: [
            { label: 'Set the timeout to 60 seconds as the ticket says, and pass ctx to every call', score: 2, effects: { reliability: 25 }, feedback: 'The default 3 s was never going to fit. A sensible ceiling plus a context deadline means slow calls fail with a clear error before Lambda kills the function.' },
            { label: 'Set the timeout to the 15-minute maximum to be safe', score: 1, effects: { reliability: 10, cost: -10 }, feedback: 'It runs, but a stuck call now burns 15 minutes of billed time before anyone hears about it. Choose a ceiling a bit above normal, not the maximum.' },
            { label: 'Raise memory to the maximum instead', score: 0, effects: { cost: -20 }, feedback: 'More CPU might shave some time, but the timeout is still 3 seconds. Read the error: it is a time limit, not a memory problem.' }
          ] },
        { text: 'The partner team’s `notifications` consumer Lambda sometimes sends the **same email twice**. Its logs show whole batches being retried after one bad message.',
          choices: [
            { label: 'Suggest partial batch responses plus a dead-letter queue, and idempotent sends', score: 2, effects: { reliability: 25 }, feedback: 'Only failed messages are retried, poison messages are parked in the DLQ, and a repeated message does no harm. All three layers matter because retries never fully go away.' },
            { label: 'Suggest catching all errors and returning nil so nothing is retried', score: 0, effects: { reliability: -25 }, feedback: 'No duplicates, because failed emails are now silently dropped. Patients miss appointments instead.' },
            { label: 'Suggest a batch size of 1', score: 1, effects: { reliability: 10, cost: -10 }, feedback: 'It stops good messages being retried with bad ones, at the cost of many more invocations. Partial batch responses get the same effect more cheaply.' }
          ] },
        { text: 'An `orders-api` route on Lambda is slow for the first request after a quiet night. Product asks you to "fix cold starts".',
          choices: [
            { label: 'Measure cold starts first, then move client setup into init and trim the binary', score: 2, effects: { latency: 20 }, feedback: 'Cheap, often enough on its own. If the numbers still matter after that, provisioned concurrency is the paid option.' },
            { label: 'Turn on provisioned concurrency for every function in the account', score: 1, effects: { latency: 20, cost: -30 }, feedback: 'It works, and you are now paying to keep queue consumers warm that nobody waits on. Use it where users actually feel the delay.' },
            { label: 'Rewrite the service in another language', score: 0, effects: { latency: -5, cost: -20 }, feedback: 'Go already starts quickly. Look at what your init does before blaming the runtime.' }
          ] }
      ],
      outro: 'Lambda in practice: **set the dials deliberately, pass ctx everywhere, expect retries, and measure before optimising.**' }
  ],

  flashcards: [
    { q: 'What does `lambda.Start(h.handle)` do?', a: 'Hands your handler to the Lambda Go runtime, which calls it for each event (or batch) and never returns.' },
    { q: 'What is a cold start?', a: 'The extra delay when Lambda must create a new execution environment and run your init code before the first event.' },
    { q: 'Lambda timeout: default and maximum?', a: 'Default 3 seconds; maximum 15 minutes.' },
    { q: 'What does raising a Lambda’s memory also increase?', a: 'Its CPU power, which scales with the memory setting.' },
    { q: 'What happens if an SQS-triggered handler returns an error?', a: 'The whole batch returns to the queue and is retried, unless you report only the failed messages with a partial batch response.' },
    { q: 'When is a container a better fit than Lambda?', a: 'For work longer than 15 minutes, steady high traffic, long-lived connections or heavy startup.' }
  ],

  glossary: [
    { term: 'AWS Lambda', def: 'AWS’s service that runs your function in response to events, scaling automatically and billing per request and duration.', like: 'An on-call chef who arrives only when an order comes in.', aka: ['Lambda function', 'Lambda'] },
    { term: 'Lambda handler', def: 'The function Lambda calls for each event. In Go, it is passed to lambda.Start and takes a context and an event.', like: 'The chef’s recipe for one order.', aka: ['lambda.Start', 'aws-lambda-go'] },
    { term: 'Execution environment', def: 'The isolated, temporary runtime Lambda creates to run your function. It handles one event at a time and may be reused while warm.', like: 'A chef’s station, set up for the shift.', aka: ['warm start', 'Lambda instance'] },
    { term: 'Init phase', def: 'The part of a Lambda cold start where your code’s setup (in Go, main before lambda.Start) runs once per environment.', like: 'The chef lighting the stove before the first order.', aka: ['init code', 'INIT'] },
    { term: 'Event source mapping', def: 'A Lambda resource that polls a queue or stream, such as SQS, and invokes your function with batches of records.', like: 'A runner who collects order slips from the box and hands them over in bundles.', aka: ['ESM', 'SQS trigger'] },
    { term: 'Provisioned concurrency', def: 'A paid Lambda setting that keeps a chosen number of environments initialised and ready, removing cold starts for them.', like: 'Paying chefs to wait in the kitchen during the lunch rush.' },
    { term: 'Partial batch response', def: 'A Lambda response listing only the failed message IDs in a batch, so only those are retried. Enabled with ReportBatchItemFailures.', like: 'Sending back only the burnt dishes, not the whole order.', aka: ['ReportBatchItemFailures', 'BatchItemFailures'] },
    { term: 'EventBridge Scheduler', def: 'An AWS service that invokes targets such as Lambda on a schedule, using rate or cron expressions.', like: 'An alarm clock that starts a job.', aka: ['EventBridge schedule', 'rate expression', 'scheduled Lambda'] }
  ],

  takeaways: [
    'A Go Lambda is `main` plus `lambda.Start(handler)`; set up clients in init, not in the handler.',
    'Cold starts happen on new environments; keep init small, measure before paying for provisioned concurrency.',
    'Set timeout and memory deliberately (default 3 s, max 15 min) and pass `ctx` to every call.',
    'Triggers differ: sync, async with retries, or polled batches. Design for retries; prefer containers for long or steady work.'
  ],

  links: [
    { label: 'AWS Documentation (Lambda Developer Guide)', url: 'https://docs.aws.amazon.com/' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('aws-apigw', {
  eli5: 'API Gateway is the front door for your web API on AWS: it receives every HTTP request, checks who is calling, turns away crowds, and passes each request to the right piece of code.',

  cards: [
    { kind: 'concept', title: 'Who answers the HTTP request?',
      body: 'A Lambda function cannot receive a web request by itself: something has to listen on a URL, check the caller, and hand the request over. On AWS, that is usually **Amazon API Gateway**, a managed **[[API gateway]]**. Tap the ticket lines.',
      code: { lang: 'text', src: `
        ORD-430  Expose order details to the patient app
        Add route GET /v1/orders/{id} on the orders HTTP API.
        Integration: orders-api-{env} Lambda (proxy).
        Protect with the existing Cognito JWT authoriser.
        Throttle: keep stage defaults; partner has a usage plan.
        Must be live on api.juniper-health.example in prod.`,
        notes: {
          2: 'A **route** is a method plus a path. `{id}` is a path parameter. "HTTP API" is one of two API Gateway flavours.',
          3: 'The **integration** is what handles the request: here a Lambda, receiving the whole request (a *proxy* integration).',
          4: 'An **authoriser** checks the caller’s token before your code runs. Cognito is AWS’s user sign-in service.',
          5: '**Throttling** limits how many requests get through. A **usage plan** gives one client its own quota.',
          6: 'A **custom domain**: the friendly address, instead of the long AWS-generated one.'
        } } },

    { kind: 'metaphor', title: 'The hospital front desk',
      body: `Think of the reception desk at a big hospital.

        - Visitors say where they want to go ("cardiology, room 12"): that is the **route**.
        - Reception points them to the right department: the **integration**.
        - Before letting them through, reception **checks their ID badge**: the **authoriser**. No badge, no entry, and the doctors are never disturbed.
        - When the waiting room is full, reception asks people to come back later: **throttling** (HTTP 429).
        - The same building can have a training wing and the real wards: **stages** like dev and prod.
        - The sign over the entrance says "Juniper Health", not a building code: the **custom domain**.

        Where it breaks: reception does not care what you do inside the room. Whether *this* patient may see *this* record is still your code’s job.` },

    { kind: 'diagram', title: 'The orders API on API Gateway',
      body: 'One API, several routes, each sent to an integration. The authoriser sits in front of all of them.',
      nodes: [
        { id: 'app', label: 'Patient app', icon: '📱', x: 1, y: 0 },
        { id: 'dom', label: 'api.juniper-health.example', icon: '🌐', x: 1, y: 1, tone: 'muted' },
        { id: 'gw', label: 'API Gateway (prod stage)', icon: '🚪', x: 1, y: 2, tone: 'accent' },
        { id: 'auth', label: 'JWT authoriser', icon: '🛂', x: 0, y: 2, tone: 'warn' },
        { id: 'cog', label: 'Cognito user pool', icon: '👤', x: 0, y: 3, tone: 'muted' },
        { id: 'ord', label: 'orders-api-prod', icon: '⚡', x: 1, y: 4, tone: 'good' },
        { id: 'addr', label: 'address-lookup-prod', icon: '⚡', x: 2, y: 4, tone: 'good' }
      ],
      edges: [
        { from: 'app', to: 'dom', label: 'HTTPS' },
        { from: 'dom', to: 'gw', label: 'mapped to' },
        { from: 'gw', to: 'auth', label: 'check token' },
        { from: 'auth', to: 'cog', label: 'trusts', dashed: true },
        { from: 'gw', to: 'ord', label: '/v1/orders/*' },
        { from: 'gw', to: 'addr', label: '/v1/addresses' }
      ],
      caption: 'Each route chooses its integration. Some teams send every route to one Lambda that routes internally (`ANY /{proxy+}`, often called a "thin proxy" or "Lambda-lith"); others use a Lambda per route. Both are common.' },

    { kind: 'concept', title: 'Routes and integrations',
      body: `A **route** is an HTTP method plus a path: \`GET /v1/orders/{id}\`. Curly braces capture **path parameters**. Two special forms:

        - \`{proxy+}\` is a *greedy* parameter matching the rest of the path, so \`ANY /{proxy+}\` catches everything.
        - \`$default\` (HTTP APIs) catches any request no other route matched.

        An **integration** is where a matched request goes:

        - **Lambda proxy integration**: the whole request (method, path, headers, query, body) becomes the event, and your function returns the status, headers and body. By far the most common.
        - **HTTP integration**: forward to another URL, such as a service running in a container.
        - **AWS service integration**: call a service such as SQS directly, with no code in between.

        So when a ticket says "integration: orders-api Lambda (proxy)", it means "this route calls that function with the raw request".` },

    { kind: 'code', title: 'A route handler in Go',
      body: 'With an HTTP API and a Lambda proxy integration, your handler receives `events.APIGatewayV2HTTPRequest` and returns a response struct. Tap the lines.',
      code: { lang: 'go', src: `
        func (h *handler) getOrder(ctx context.Context,
            req events.APIGatewayV2HTTPRequest,
        ) (events.APIGatewayV2HTTPResponse, error) {
            id := req.PathParameters["id"]
            patientID := req.RequestContext.Authorizer.JWT.Claims["sub"]

            order, err := h.store.Get(ctx, id)
            if errors.Is(err, ErrNotFound) || order.PatientID != patientID {
                return jsonResponse(http.StatusNotFound, apiError{"order not found"}), nil
            }
            if err != nil {
                return events.APIGatewayV2HTTPResponse{}, err
            }
            return jsonResponse(http.StatusOK, order), nil
        }`,
        notes: {
          4: 'The `{id}` from the route arrives in `PathParameters`.',
          5: 'The authoriser already verified the token. Its claims (facts inside the [[JWT]]) are passed to you; `sub` is the user’s unique ID.',
          8: 'Authorisation **inside** your code: the token proves *who* they are, not that order 42 is *theirs*. Returning 404 avoids revealing that the order exists.',
          9: 'A "not found" is a normal answer: return a 404 response with a **nil** error.',
          12: 'Returning an **error** makes API Gateway answer a generic 500. Keep that for real failures, and log the detail.'
        } },
      note: 'The REST API flavour uses `events.APIGatewayProxyRequest` instead. The "V2" in the type name is the event *payload format*, not your API’s version.' },

    { kind: 'compare', title: 'REST APIs vs HTTP APIs',
      body: 'API Gateway has two flavours for request/response APIs. Confusingly, both serve REST-style APIs; "REST API" is just the name of the older, richer product. (A third flavour, WebSocket APIs, is for real-time connections.)',
      cols: ['HTTP API', 'REST API'],
      rows: [
        ['In short', 'Newer, simpler, cheaper, lower latency', 'Older, more features, more to configure'],
        ['Auth', 'JWT authorisers built in; Lambda authorisers; IAM', 'Cognito user pool authorisers; Lambda authorisers; IAM'],
        ['Request validation', 'No: validate in your code', 'Yes: JSON schema models reject bad requests'],
        ['API keys and usage plans', 'No', 'Yes: per-client quotas and throttling'],
        ['Other extras', 'Few', 'Response caching, request/response mapping, private APIs'],
        ['Go event type', '`APIGatewayV2HTTPRequest`', '`APIGatewayProxyRequest`']
      ] },

    { kind: 'sequence', title: 'A Cognito JWT authoriser at work',
      body: 'The authoriser checks the token **before** your Lambda is ever called. Step through it.',
      actors: ['Patient app', 'Cognito', 'API Gateway', 'orders-api Lambda'],
      steps: [
        { from: 0, to: 1, label: 'sign in', note: 'The user signs in through Cognito, AWS’s user directory service.' },
        { from: 1, to: 0, label: 'tokens (JWTs)', dashed: true, note: 'Cognito returns signed tokens. The app keeps them.' },
        { from: 0, to: 2, label: 'GET /v1/orders/42 + Bearer token', note: 'The app sends the token in the `Authorization` header.' },
        { at: 2, label: 'verify signature, issuer, audience, expiry', note: 'API Gateway checks the signature against Cognito’s published public keys (the **JWKS**), that the issuer is your user pool, that the audience is your app client, and that it has not expired.' },
        { from: 2, to: 0, label: '401 Unauthorized', dashed: true, note: 'If any check fails, the request stops here. Your Lambda is never invoked and you pay nothing for it.' },
        { from: 2, to: 3, label: 'invoke with claims', note: 'If valid, the request goes through with the token’s claims attached.' },
        { at: 3, label: 'is order 42 this patient’s?', note: 'Still your job. A **Lambda authoriser** is the alternative when you need custom checks: your own function returns allow or deny, and its answer can be cached.' }
      ] },

    { kind: 'concept', title: 'Throttling: rate, burst and 429',
      body: `API Gateway limits how many requests reach your code, using a **[[token bucket]]**: a steady **rate** (requests per second) plus a **burst** allowance for short spikes. Over the limit, callers get **429 Too Many Requests** and your Lambda never runs.

        Limits exist at several levels: an account-wide limit per region (an AWS quota; check yours in Service Quotas), limits you set per stage or per route, and, on REST APIs, **usage plans** giving each client (identified by an **API key**) its own rate and quota.

        Two things juniors get wrong:

        - **An API key is not authentication.** It identifies a client for quotas; it is easily shared and leaked. Use an authoriser to prove identity.
        - **A 429 is a polite "slow down".** Clients should retry with [[exponential backoff]], not immediately.` },

    { kind: 'realworld', title: 'Stages, custom domains and validation at the door',
      body: `**Stages** are named deployments of an API, such as \`dev\` and \`prod\`, each with its own settings and its own URL: \`https://{api-id}.execute-api.eu-west-2.amazonaws.com/prod\`. HTTP APIs often use a single \`$default\` stage; many teams have a separate API per environment instead.

        **Custom domains** replace that ugly URL with \`api.juniper-health.example\`, using a TLS certificate from AWS Certificate Manager. **API mappings** connect paths to APIs: \`/v1\` to one API, \`/v2\` to another later, without clients changing hostnames.

        **Request validation** (REST APIs) rejects requests that do not match a JSON schema with a 400, before your code runs. Useful as a first filter, but still validate in Go: HTTP APIs do not validate at all, and schemas cannot express every business rule.` },

    { kind: 'tip', title: 'What to search for',
      body: `When an API Gateway ticket lands:

        - \`api gateway http api vs rest api\`
        - \`api gateway http api jwt authorizer cognito\`
        - \`aws-lambda-go APIGatewayV2HTTPRequest\`
        - \`api gateway lambda proxy integration payload format 2.0\`
        - \`api gateway throttling 429 usage plan\`
        - \`api gateway custom domain api mapping\`

        Read the **Amazon API Gateway Developer Guide**: it has separate sections for HTTP APIs and REST APIs, so check you are in the right one. The \`net/http\` package docs on pkg.go.dev list the status-code constants you return.` }
  ],

  activities: [
    { type: 'match', after: 3, prompt: 'Match each API Gateway term to its job.',
      pairs: [['Route', 'A method plus a path, like GET /v1/orders/{id}'], ['Integration', 'The backend a matched request is sent to'], ['Authoriser', 'Checks the caller before the backend runs'], ['Stage', 'A named deployment such as dev or prod'], ['Custom domain', 'The friendly hostname clients call']] },

    { type: 'bucket', after: 5, prompt: 'Which API Gateway flavour offers it?', buckets: ['REST API only', 'Both REST and HTTP APIs'],
      items: [['Request validation with JSON schema models', 0], ['Usage plans with API keys', 0], ['Response caching', 0], ['Lambda proxy integrations', 1], ['Lambda authorisers', 1], ['Throttling with rate and burst', 1], ['Custom domain names', 1]],
      explain: 'HTTP APIs cover the everyday needs more cheaply. Reach for a REST API when you need its extras: validation, usage plans, caching or mapping templates.' },

    { type: 'tf', after: 6, statement: 'If the JWT authoriser rejects a token, your Lambda still runs and must return the 401 itself.', answer: false,
      explain: 'The authoriser answers 401 on its own and the Lambda is **never invoked**. That is the point: bad requests are stopped at the door, before your code or your bill is involved.' },

    { type: 'short', q: 'Which HTTP status code does API Gateway return when a caller is throttled?', accept: ['429'], hint: 'Too Many Requests.',
      explain: '429 Too Many Requests. Well-behaved clients wait and retry with exponential backoff.' },

    { type: 'spot', prompt: 'A patient could read another patient’s orders with this handler. Tap the line that causes it.',
      code: { lang: 'go', src: `
        func (h *handler) listOrders(ctx context.Context,
            req events.APIGatewayV2HTTPRequest,
        ) (events.APIGatewayV2HTTPResponse, error) {
            patientID := req.QueryStringParameters["patientId"]
            orders, err := h.store.ListByPatient(ctx, patientID)
            if err != nil {
                return events.APIGatewayV2HTTPResponse{}, err
            }
            return jsonResponse(http.StatusOK, orders), nil
        }` },
      lines: [4],
      explain: 'Line 4 trusts a patient ID from the query string, which the caller controls. The verified identity is in the authoriser’s claims: `req.RequestContext.Authorizer.JWT.Claims["sub"]`. The authoriser proves who they are; your code must use that identity.' },

    { type: 'ab', q: 'The order does not exist. Which handler code is better?',
      a: { lang: 'go', label: 'Return the error', src: `
        order, err := h.store.Get(ctx, id)
        if err != nil {
            return events.APIGatewayV2HTTPResponse{}, err
        }` },
      b: { lang: 'go', label: 'Return a 404', src: `
        order, err := h.store.Get(ctx, id)
        if errors.Is(err, ErrNotFound) {
            return jsonResponse(http.StatusNotFound, apiError{"order not found"}), nil
        }
        if err != nil {
            return events.APIGatewayV2HTTPResponse{}, err
        }` },
      answer: 'b',
      explain: 'Returning an error from a proxy handler makes API Gateway send a generic **500**, and the function counts as failed in your metrics. "Not found" is a normal outcome: return a 404 response and reserve errors for real failures.' },

    { type: 'mcq', q: 'A partner clinic system will call your API, and the contract gives each partner its own monthly request quota. Which setup fits best?',
      options: ['A REST API with a usage plan and an API key per partner', 'An HTTP API with one shared API key for all partners', 'An HTTP API with no limits, counting calls in the Lambda', 'A public S3 bucket the partners write request files into'],
      answer: 0,
      why: [null, 'HTTP APIs do not have usage plans, and a shared key cannot give per-partner quotas.', 'Possible, but you would rebuild what usage plans already do, and pay for every rejected call.', 'Public buckets are blocked for good reason, and this is not an API at all.'],
      explain: 'Usage plans with API keys are a REST API feature built for per-client quotas and throttling. You still need proper authentication too; the key only identifies the client.' },

    { type: 'order', prompt: 'Put the work for ORD-430 in a sensible order.',
      items: ['Add the route and its Lambda integration in the IaC', 'Attach the existing JWT authoriser to the route', 'Write the handler, including the ownership check, with tests', 'Deploy to dev and call it with curl and a dev token', 'Promote through the pipeline to prod on the custom domain'],
      explain: 'Infrastructure and code change together, are tested in dev with a real token, and reach prod only through the pipeline.' },

    { type: 'scenario', title: 'Opening the orders API to the world', intro: 'The patient app is launching next month and will call `GET /v1/orders/{id}` directly. You own the API Gateway setup.',
      meters: { security: 50, availability: 70 },
      steps: [
        { text: 'How should the route check who is calling?',
          choices: [
            { label: 'The Cognito JWT authoriser on the route, plus an ownership check in the handler', score: 2, effects: { security: 35 }, feedback: 'Identity is checked at the door; the handler checks that this order belongs to this patient. Both layers are needed.' },
            { label: 'An API key baked into the app', score: 0, effects: { security: -25 }, feedback: 'Anyone can extract a key from an app. It identifies the app, not the patient, and proves nothing about who is asking.' },
            { label: 'Parse and verify the token yourself in every handler', score: 1, effects: { security: 10, availability: -5 }, feedback: 'It can work, but it is easy to get subtly wrong and every bad request still invokes (and bills) your Lambda. The built-in authoriser does it for you.' }
          ] },
        { text: 'In load testing, one buggy client retrying in a tight loop causes floods of 429s for everybody.',
          choices: [
            { label: 'Set sensible route throttling, and make clients back off exponentially on 429', score: 2, effects: { availability: 25 }, feedback: 'The limit protects the backend and other users; backoff stops a misbehaving client from making it worse.' },
            { label: 'Remove throttling so nobody gets 429s', score: 0, effects: { availability: -30 }, feedback: 'Now the retry storm hits your Lambda and DynamoDB directly. Throttling was the thing protecting them.' },
            { label: 'Request a higher account-level limit from AWS', score: 1, effects: { availability: 5 }, feedback: 'Sometimes needed for genuine growth, but it does not fix a client hammering in a loop. Fix the behaviour first.' }
          ] },
        { text: 'The mobile team plans to hard-code `https://a1b2c3d4e5.execute-api.eu-west-2.amazonaws.com/prod` into the app.',
          choices: [
            { label: 'Ask them to use `api.juniper-health.example/v1` via a custom domain and API mapping', score: 2, effects: { availability: 15 }, feedback: 'If the API is ever rebuilt or a v2 is added, the app keeps working. Generated URLs are an implementation detail.' },
            { label: 'Let them; the URL works', score: 0, effects: { availability: -20 }, feedback: 'It works until the API is recreated in another stack or account. Then every installed app breaks until users update.' }
          ] }
      ],
      outro: 'The front door checklist: **authoriser on every route, ownership checks in code, throttling with backoff, and a custom domain.**' }
  ],

  flashcards: [
    { q: 'Route vs integration?', a: 'A route is a method plus path (GET /v1/orders/{id}). The integration is the backend it is sent to, such as a Lambda.' },
    { q: 'What is a Lambda proxy integration?', a: 'API Gateway passes the whole HTTP request to the Lambda as an event and returns whatever status, headers and body the function returns.' },
    { q: 'HTTP API vs REST API in API Gateway?', a: 'HTTP API: newer, simpler, cheaper, built-in JWT authorisers. REST API: more features such as request validation, usage plans and caching.' },
    { q: 'What does a JWT authoriser check?', a: 'The token’s signature (via the issuer’s JWKS), issuer, audience and expiry, before invoking your backend.' },
    { q: 'Is an API key authentication?', a: 'No. It identifies a client for usage plans and throttling; use an authoriser to prove identity.' },
    { q: 'What happens if a proxy-integration Lambda returns an error?', a: 'API Gateway returns a generic 500. Return a proper response (like 404) with a nil error for normal outcomes.' }
  ],

  glossary: [
    { term: 'Route (API Gateway)', def: 'An HTTP method and path, such as GET /v1/orders/{id}, that API Gateway matches incoming requests against.', like: 'A department name at the reception desk.', aka: ['{proxy+}', '$default route'] },
    { term: 'Integration (API Gateway)', def: 'The backend that handles a matched route: a Lambda function, an HTTP endpoint or another AWS service.', like: 'The department reception sends you to.' },
    { term: 'Lambda proxy integration', def: 'An integration that passes the whole HTTP request to a Lambda as an event and returns the function’s response as is.', like: 'Reception passing your whole letter on unopened.', aka: ['proxy integration', 'Lambda-lith'] },
    { term: 'HTTP API (API Gateway)', def: 'The newer, simpler and cheaper API Gateway flavour, with built-in JWT authorisers and payload format 2.0 events.', like: 'The express entrance.', aka: ['API Gateway v2', 'APIGatewayV2HTTPRequest'] },
    { term: 'REST API (API Gateway)', def: 'The older, more featureful API Gateway flavour, with request validation, usage plans, API keys and caching.', like: 'The full-service entrance with a concierge.', aka: ['APIGatewayProxyRequest'] },
    { term: 'Authoriser (API Gateway)', def: 'A check API Gateway runs before the integration: a JWT authoriser (e.g. Cognito), a Cognito user pool authoriser, a Lambda authoriser or IAM.', like: 'The ID check at the front desk.', aka: ['authorizer', 'JWT authorizer', 'Lambda authorizer', 'Cognito authorizer'] },
    { term: 'Stage (API Gateway)', def: 'A named deployment of an API, such as dev or prod, with its own settings and invoke URL.', like: 'The training wing and the real wards of one hospital.', aka: ['$default stage', 'invoke URL'] },
    { term: 'Usage plan', def: 'A REST API feature that gives clients, identified by API keys, their own throttling limits and request quotas.', like: 'A gym membership tier with a set number of visits.', aka: ['API key (API Gateway)'] }
  ],

  takeaways: [
    'Routes match requests; integrations handle them; Lambda proxy is the usual pairing.',
    'Authorisers (e.g. Cognito JWT) stop bad tokens at the door; your code still checks ownership.',
    'HTTP APIs are simpler and cheaper; REST APIs add validation, usage plans and caching.',
    'Throttling returns 429 (back off and retry); use stages and a custom domain, never the raw URL.'
  ],

  links: [
    { label: 'Go package docs: net/http', url: 'https://pkg.go.dev/net/http' },
    { label: 'AWS Documentation (API Gateway Developer Guide)', url: 'https://docs.aws.amazon.com/' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('aws-s3', {
  eli5: 'S3 is a gigantic, very reliable file store: you put files in named buckets, find them again by a label called a key, and can hand out short-lived links that let someone upload or download just one file.',

  cards: [
    { kind: 'concept', title: 'Where do the uploaded photos go?',
      body: 'Files do not belong in your database or on a Lambda’s disk (which vanishes). They go to **Amazon S3**, the Simple Storage Service: AWS’s **[[object storage]]**. A typical S3 ticket, decoded. Tap the lines.',
      code: { lang: 'text', src: `
        ONB-77  Patients upload a photo of their ID
        Bucket: juniper-onboarding-docs-{env} (private).
        App uploads directly via a presigned PUT URL (10 min).
        Key: patients/{patientId}/id/{uploadId}.jpg
        Lifecycle: delete ID photos after 30 days.
        S3 ObjectCreated event -> id-checker-{env} Lambda.`,
        notes: {
          2: 'A **bucket** is a named container for files. Private, like almost every bucket should be.',
          3: 'A **presigned URL** lets the app upload one file straight to S3 for a short time, without AWS credentials and without the file passing through your API.',
          4: 'The **key** is the file’s full name in the bucket. The slashes look like folders but are just part of the name.',
          5: 'A **lifecycle rule** deletes (or moves) objects automatically after a time. Good for privacy and cost.',
          6: 'An **S3 event** triggers a Lambda when a file arrives. The upload kicks off the processing.'
        } } },

    { kind: 'metaphor', title: 'The left-luggage warehouse',
      body: `Picture a vast **left-luggage warehouse**.

        - Each company rents a **named hall** (bucket). The name is painted on the outside and must be unique in the whole world.
        - Every item is a sealed **box** (object) with a **label** (key) like \`patients/42/id/7f3a.jpg\`. Find the label, get the box.
        - There are no real rooms or shelves. Labels that start the same just *look* grouped, like boxes with labels beginning "patients/42/".
        - You never open a box to change one page. You **replace the whole box**.
        - Need a courier to drop off one box? You give them a **signed slip** valid for ten minutes, for one label only (presigned URL).

        Where it breaks: a real warehouse fills up. S3 effectively does not; you pay for what you store and how often you fetch it.` },

    { kind: 'concept', title: 'Buckets, keys and objects',
      body: `- A **bucket** lives in one region and its name is **globally unique** across all AWS accounts. Hence names like \`juniper-onboarding-docs-prod\`, not \`uploads\`.
        - An **object** is the file’s bytes plus **metadata**, such as its \`Content-Type\`.
        - A **key** is the object’s full name. \`patients/42/id/7f3a.jpg\` is one key; the "folders" are just **prefixes**, which you can list by.

        Objects are written whole: no appending, no editing in place. Uploading to an existing key replaces it. Reads after a successful write see the new data.

        From Go, the S3 client’s \`PutObject\` and \`GetObject\` do what they say, with an \`io.Reader\` body for uploads. There is a maximum object size and a recommended method (**multipart upload**) for large files; check the S3 User Guide for current figures.`,
      note: 'New objects are encrypted at rest by default. You may still be asked to use a specific KMS key for sensitive data like health records.' },

    { kind: 'sequence', title: 'A presigned upload, step by step',
      body: 'The file never touches your API. Step through it.',
      actors: ['Patient app', 'onboarding-api', 'S3'],
      steps: [
        { from: 0, to: 1, label: 'POST /v1/uploads (I have a photo)', note: 'The app asks your API for permission to upload. It is signed in, so the API knows which patient this is.' },
        { at: 1, label: 'choose key, presign PUT', note: 'The API picks the key itself and **signs** a URL with its own credentials. Signing is a calculation; it does not call S3.' },
        { from: 1, to: 0, label: '{ url, key }', dashed: true, note: 'It returns the URL, valid for a few minutes, for that one key.' },
        { from: 0, to: 2, label: 'PUT the file to the URL', note: 'The app uploads straight to S3. No AWS keys on the phone, no large body through API Gateway or Lambda.' },
        { at: 2, label: 'check signature + expiry', note: 'S3 checks the signature, that the URL has not expired, and that the signer’s role is allowed to `s3:PutObject` there.' },
        { from: 2, to: 0, label: '200 OK', dashed: true, note: 'Done. A presigned **GET** URL works the same way for letting someone download one private file.' }
      ] },

    { kind: 'code', title: 'Presigning in Go',
      body: 'The SDK has a separate **presign client** built from the normal S3 client. Tap the lines.',
      code: { lang: 'go', src: `
        // at startup: presigner := s3.NewPresignClient(s3.NewFromConfig(cfg))

        func (u *Uploads) NewIDUpload(ctx context.Context, patientID string) (string, string, error) {
            key := fmt.Sprintf("patients/%s/id/%s.jpg", patientID, newUploadID())
            req, err := u.presigner.PresignPutObject(ctx, &s3.PutObjectInput{
                Bucket:      aws.String(u.bucket),
                Key:         aws.String(key),
                ContentType: aws.String("image/jpeg"),
            }, s3.WithPresignExpires(10*time.Minute))
            if err != nil {
                return "", "", fmt.Errorf("presign %s: %w", key, err)
            }
            return req.URL, key, nil
        }`,
        notes: {
          1: '`NewPresignClient` wraps a normal client. Build both once at startup.',
          4: 'The **server** chooses the key, using the verified patient ID and a random upload ID. Never let the client pick a key, or they could overwrite someone else’s file.',
          8: 'The upload must then send this same `Content-Type`, or the signature will not match.',
          9: 'Keep it short. Anyone holding the URL can use it until it expires. It also cannot outlive the credentials that signed it, which for a Lambda role are temporary.',
          13: 'Return the URL to the app, and keep the key so you can find the file later.'
        } },
      note: 'A presigned PUT cannot cap the file size. If that matters, look up **presigned POST** with a policy, or check the size when processing.' },

    { kind: 'compare', title: 'Storage classes: pay for how you use it',
      body: 'Every object has a **storage class**. Cheaper storage generally means slower or pricier retrieval, minimum storage durations, or both. Check the pricing page for the real figures.',
      cols: ['Use it for', 'Trade-off'],
      rows: [
        ['S3 Standard', 'Files read often: app images, current documents', 'Highest storage price, no retrieval fee'],
        ['S3 Standard-IA', 'Infrequent Access: kept handy, read rarely', 'Cheaper to store, fee per retrieval, minimum duration'],
        ['S3 Intelligent-Tiering', 'Access patterns you cannot predict', 'Moves objects between tiers for you, small monitoring fee'],
        ['Glacier Instant Retrieval', 'Archives you rarely need, but fast when you do', 'Cheap storage, higher retrieval cost'],
        ['Glacier Flexible / Deep Archive', 'Records kept for years "just in case"', 'Cheapest storage; retrieval takes minutes to hours']
      ] },

    { kind: 'code', title: 'Versioning and lifecycle rules',
      body: `**Versioning** keeps every version of every object. Overwrites keep the old one; a delete just adds a **delete marker** on top, so you can recover from mistakes. Once enabled on a bucket it can be *suspended*, but never fully switched off, and old versions cost storage.

        **Lifecycle rules** tidy up automatically. This configuration deletes ID photos after 30 days. Tap the lines.`,
      code: { lang: 'json', src: `
        {
          "Rules": [
            {
              "ID": "expire-id-photos",
              "Status": "Enabled",
              "Filter": { "Prefix": "patients/" },
              "Expiration": { "Days": 30 },
              "NoncurrentVersionExpiration": { "NoncurrentDays": 7 },
              "AbortIncompleteMultipartUpload": { "DaysAfterInitiation": 1 }
            }
          ]
        }`,
        notes: {
          6: 'Rules apply to a **prefix** (or tags), so different "folders" can have different lifetimes.',
          7: 'Current objects expire 30 days after creation. On a versioned bucket, this adds a delete marker rather than destroying data immediately…',
          8: '…so this line is what actually removes old versions, 7 days after they stop being current. Forget it and "deleted" data lingers and costs money.',
          9: 'Cleans up half-finished large uploads, which otherwise sit around invisibly, billed.'
        } },
      note: 'Rules can also **transition** objects to cheaper storage classes after a number of days. In real projects this lives in your IaC, not the console.' },

    { kind: 'pitfall', title: 'Public buckets: just don’t',
      body: `Some of the best-known data leaks of the last decade were simply S3 buckets left readable by anyone on the internet. Usually nobody hacked anything: someone made a bucket public "to test something" and forgot.

        That is why S3 has **Block Public Access**: account- and bucket-level settings that override any policy trying to make data public. New buckets have it switched on by default. Leave it on.

        Red flags in a review:

        - a bucket policy with \`"Principal": "*"\`
        - a ticket that says "make the bucket public so the app can load images"
        - turning Block Public Access off for "just one bucket"

        Need to share a private file? Use a short-lived **presigned GET URL**. Need to serve public assets like images for a website? Put a CDN (on AWS, CloudFront) in front of a still-private bucket.` },

    { kind: 'code', title: 'Reacting to uploads: S3 events',
      body: 'S3 can notify **Lambda, SQS, SNS or EventBridge** when objects are created or deleted. Notifications are delivered **at least once**, so make processing safe to repeat. Tap the lines.',
      code: { lang: 'go', src: `
        func (h *checker) handle(ctx context.Context, e events.S3Event) error {
            for _, rec := range e.Records {
                bucket := rec.S3.Bucket.Name
                key, err := url.QueryUnescape(rec.S3.Object.Key)
                if err != nil {
                    return fmt.Errorf("bad key %q: %w", rec.S3.Object.Key, err)
                }
                if err := h.checkIDPhoto(ctx, bucket, key); err != nil {
                    return fmt.Errorf("check %s: %w", key, err)
                }
            }
            return nil
        }`,
        notes: {
          1: 'The `events.S3Event` type from `aws-lambda-go`. One event can carry several records.',
          4: 'Gotcha: keys in S3 events are **URL-encoded**. A key with a space arrives with a `+`. Decode it, or `GetObject` says `NoSuchKey`.',
          8: 'If this writes results back to S3, use a **different bucket or prefix** than the trigger watches. Otherwise each write triggers the function again: an infinite, expensive loop.'
        } } },

    { kind: 'tip', title: 'What to search for',
      body: `When a ticket mentions S3:

        - \`aws-sdk-go-v2 s3 PresignPutObject\`
        - \`s3 presigned url expiration temporary credentials\`
        - \`s3 lifecycle NoncurrentVersionExpiration\`
        - \`s3 storage classes comparison\`
        - \`s3 block public access\`
        - \`s3 event notification lambda url encoded key\`

        Read the **Amazon S3 User Guide** (sections on presigned URLs, versioning, lifecycle and event notifications) and the \`aws-sdk-go-v2/service/s3\` package docs on pkg.go.dev. The \`net/url\` package docs cover \`QueryUnescape\`.` }
  ],

  activities: [
    { type: 'tf', after: 2, statement: 'Two different AWS accounts cannot both have a bucket called `juniper-exports`, even in different regions.', answer: true,
      explain: 'Bucket names are **globally unique** across all of AWS. That is why real names carry a company prefix and an environment suffix.' },

    { type: 'cloze', after: 4, code: true, text: `presigner := s3.{{NewPresignClient}}(client)
      req, err := presigner.PresignGetObject(ctx, &s3.GetObjectInput{
          Bucket: aws.String(bucket),
          Key:    aws.String(key),
      }, s3.{{WithPresignExpires}}(5*time.Minute))
      link := req.{{URL}}`,
      distractors: ['NewSigner', 'WithExpiry', 'Link', 'Presign'],
      explain: 'Build a presign client from the S3 client, call the `Presign…` method with the same input you would give a normal call, set a short expiry, and hand out `req.URL`.' },

    { type: 'bucket', after: 5, prompt: 'Pick a storage class for each kind of data.', buckets: ['S3 Standard', 'Standard-IA', 'Glacier Deep Archive'],
      items: [['Profile photos shown every time the app opens', 0], ['Thumbnails served constantly', 0], ['Monthly statements patients open now and then', 1], ['Last quarter’s exports, checked a few times', 1], ['Records kept for years by law, almost never read', 2], ['A compliance archive restored once a decade, if ever', 2]],
      explain: 'Frequent reads: Standard. Kept handy but rarely read: Infrequent Access. Kept for years and almost never read, where hours of retrieval time is fine: Deep Archive.' },

    { type: 'short', q: 'On a versioned bucket, deleting an object does not remove the data. It adds a delete ______. (One word.)', accept: ['marker'], hint: 'Like a bookmark saying "gone".',
      explain: 'A **delete marker** becomes the current version, so the object looks deleted, but earlier versions remain until removed, for example by a noncurrent-version lifecycle rule.' },

    { type: 'spot', prompt: 'This bucket policy was proposed for `juniper-onboarding-docs-prod`. Tap the line that should stop the review.',
      code: { lang: 'json', src: `
        {
          "Version": "2012-10-17",
          "Statement": [
            {
              "Effect": "Allow",
              "Principal": "*",
              "Action": "s3:GetObject",
              "Resource": "arn:aws:s3:::juniper-onboarding-docs-prod/*"
            }
          ]
        }` },
      lines: [6],
      explain: '`"Principal": "*"` means **anyone on the internet** may read every object: patients’ ID photos. Keep the bucket private with Block Public Access on, and share individual files with short-lived presigned URLs.' },

    { type: 'ab', q: 'Which way of building the upload key is safer?',
      a: { lang: 'go', label: 'Client’s file name', src: `
        key := "patients/" + req.PatientID + "/id/" + req.FileName` },
      b: { lang: 'go', label: 'Server-chosen key', src: `
        patientID := claims["sub"]
        key := fmt.Sprintf("patients/%s/id/%s.jpg", patientID, newUploadID())` },
      answer: 'b',
      explain: 'Taking the patient ID and file name from the request lets a caller write under someone else’s prefix or overwrite an existing file. The server-chosen key uses the verified identity and a fresh random ID.' },

    { type: 'mcq', q: 'An S3-triggered Lambda gets the key `patients/42/id/my+photo.jpg`, then `GetObject` fails with `NoSuchKey`. The file is definitely there. Why?',
      options: ['The key in the event is URL-encoded and was not decoded', 'S3 events arrive before the object is stored', 'The Lambda’s role lacks s3:ListBucket permission', 'Keys containing slashes cannot be read with GetObject'],
      answer: 0,
      why: [null, 'Events are sent after the object is written.', 'A missing permission would give AccessDenied, not NoSuchKey.', 'Slashes are ordinary characters in keys.'],
      explain: 'Object keys in S3 event records are URL-encoded: the real key is `my photo.jpg`. Decode with `url.QueryUnescape` before using it.' },

    { type: 'order', prompt: 'Put the presigned upload flow in order.',
      items: ['The app asks the API for an upload URL', 'The API picks the key and presigns a PUT', 'The app PUTs the file straight to S3', 'S3 checks the signature and expiry', 'S3 emits an ObjectCreated event', 'The checker Lambda processes the photo'],
      explain: 'Your API only signs; the bytes go directly from the phone to S3; the event then starts the processing.' },

    { type: 'scenario', title: 'Building the ID upload', intro: 'You own ONB-77: patients upload a photo of their ID during onboarding. Watch the meters.',
      meters: { security: 50, cost: 70 },
      steps: [
        { text: 'How should the app get the photo into S3?',
          choices: [
            { label: 'Your API returns a presigned PUT URL; the app uploads directly to S3', score: 2, effects: { security: 20, cost: 10 }, feedback: 'No AWS credentials on the phone, no large bodies through API Gateway and Lambda (which have request size limits and bill by duration).' },
            { label: 'Send the photo as base64 in a JSON body to your Lambda, which calls PutObject', score: 1, effects: { cost: -15 }, feedback: 'It works for small files, but you pay for Lambda time spent shuffling bytes and can hit request size limits. Presigned uploads exist for exactly this.' },
            { label: 'Make the bucket writable by anyone and upload from the app', score: 0, effects: { security: -40 }, feedback: 'Anyone could now fill your bucket with anything. Block Public Access exists to stop this.' }
          ] },
        { text: 'How long should the upload URL be valid?',
          choices: [
            { label: 'About 10 minutes: enough for a slow connection', score: 2, effects: { security: 10 }, feedback: 'Short enough that a leaked URL is soon useless, long enough for a phone on a train.' },
            { label: 'Seven days, so the app can retry later', score: 0, effects: { security: -20 }, feedback: 'A week-long URL in logs or screenshots can be reused. If the upload fails, the app can just ask for a new URL.' },
            { label: '15 seconds', score: 1, effects: { security: 5 }, feedback: 'Very safe and very frustrating: uploads on slow mobile connections will fail with expired signatures.' }
          ] },
        { text: 'The id-checker Lambda writes a cropped image back to `patients/{id}/id/…` in the same bucket. The bill spikes overnight.',
          choices: [
            { label: 'Write results to a different prefix, and filter the trigger to the upload prefix only', score: 2, effects: { cost: 30 }, feedback: 'Each write was triggering the function again: an infinite loop. Separate input and output locations break it.' },
            { label: 'Add a check at the top of the handler to skip cropped files', score: 1, effects: { cost: 15 }, feedback: 'Stops the loop, but every write still invokes the function just to exit. Fixing the trigger prefix is cleaner.' },
            { label: 'Raise the Lambda’s memory so it keeps up', score: 0, effects: { cost: -30 }, feedback: 'It now loops faster. Read what is triggering it before tuning it.' }
          ] }
      ],
      outro: 'S3 rules of thumb: **private buckets, server-chosen keys, short presigned URLs, lifecycle rules for cleanup, and never trigger on your own output.**' }
  ],

  flashcards: [
    { q: 'Bucket, key and object?', a: 'A bucket is a globally named container in one region; an object is a file plus metadata; the key is its full name, slashes and all.' },
    { q: 'What is a presigned URL?', a: 'A URL signed with your credentials that lets anyone holding it do one action (e.g. PUT or GET) on one object until it expires.' },
    { q: 'Why keep Block Public Access on?', a: 'It overrides policies that would expose data publicly. Share private files with presigned URLs or a CDN instead.' },
    { q: 'What does a lifecycle rule do?', a: 'Automatically moves objects to cheaper storage classes or deletes them (including old versions) after a set time.' },
    { q: 'Gotcha with keys in S3 event notifications?', a: 'They are URL-encoded; decode them (url.QueryUnescape) before calling GetObject.' },
    { q: 'How do you avoid an S3-trigger infinite loop?', a: 'Never write a triggered function’s output to the same bucket and prefix that triggers it.' }
  ],

  glossary: [
    { term: 'S3 bucket', def: 'A named container for objects in Amazon S3. It lives in one region, and its name is unique across all of AWS.', like: 'A rented, named hall in a luggage warehouse.', aka: ['Amazon S3', 'S3', 'bucket'] },
    { term: 'Object key (S3)', def: 'The full name of an object in a bucket, such as patients/42/id/7f3a.jpg. Slashes form prefixes, not real folders.', like: 'The label on a box.', aka: ['S3 key', 'prefix (S3)'] },
    { term: 'Storage class (S3)', def: 'The tier an object is stored in, trading storage price against retrieval speed and cost, such as Standard, Standard-IA or Glacier.', like: 'Choosing the front shelf or the deep basement.', aka: ['Standard-IA', 'Glacier', 'Intelligent-Tiering'] },
    { term: 'Presigned URL', def: 'A time-limited URL, signed with AWS credentials, allowing one specific operation such as uploading or downloading one object.', like: 'A signed collection slip valid for ten minutes.', aka: ['pre-signed URL', 'PresignPutObject', 'PresignGetObject'] },
    { term: 'S3 Versioning', def: 'A bucket setting that keeps every version of every object; deletes add a delete marker instead of destroying data.', like: 'A document history you can roll back.', aka: ['delete marker', 'noncurrent version'] },
    { term: 'Lifecycle rule (S3)', def: 'A bucket rule that automatically transitions objects to other storage classes or expires them after a number of days.', like: 'A clear-out schedule for the storeroom.', aka: ['lifecycle policy', 'expiration rule'] },
    { term: 'Block Public Access', def: 'S3 account- and bucket-level settings that prevent any policy from making data publicly readable or writable. On by default for new buckets.', like: 'A master lock that overrides every door setting.' },
    { term: 'S3 event notification', def: 'A message S3 sends to Lambda, SQS, SNS or EventBridge when objects are created or deleted, delivered at least once.', like: 'A bell that rings when a parcel arrives.', aka: ['ObjectCreated', 'S3Event', 'S3 trigger'] }
  ],

  takeaways: [
    'Buckets hold objects named by keys; "folders" are just prefixes; bucket names are global.',
    'Upload and download through short-lived **presigned URLs**; the server picks the key.',
    'Choose storage classes by access pattern; lifecycle rules expire and tidy for you.',
    'Keep Block Public Access on. S3 events trigger processing; decode keys and avoid self-triggering loops.'
  ],

  links: [
    { label: 'Go package docs: net/url', url: 'https://pkg.go.dev/net/url' },
    { label: 'AWS Documentation (Amazon S3 User Guide)', url: 'https://docs.aws.amazon.com/' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('aws-cloudwatch', {
  eli5: 'CloudWatch is where AWS collects what your services say (logs), how they are doing in numbers (metrics), and the alarms that wake someone up when those numbers look wrong.',

  cards: [
    { kind: 'concept', title: '"Can you take a look?"',
      body: 'This message arrives on your second week. There is no server to log in to, so where do you even start? Almost always: **Amazon CloudWatch**, AWS’s monitoring service. Tap the lines.',
      code: { lang: 'text', src: `
        #orders-alerts  14:22
        [ALARM] orders-api-prod-p99-latency
          Duration p99 > 2000 ms for 3 of 3 datapoints
        Priya (tech lead): latency doubled since about 14:00.
          Errors look normal. Can you take a look?
          Dashboard: orders-api-prod. Traces are on.`,
        notes: {
          2: 'A **CloudWatch alarm** changed state to ALARM and posted here automatically.',
          3: 'The rule behind it: a **metric** (Duration), a **statistic** (p99, the [[percentile]] that the slowest 1% exceed), a threshold, and how many data points in a row.',
          5: 'Two **metrics** compared: latency up, errors flat. Already a clue: something is slow, not broken.',
          6: 'A **dashboard** groups the graphs. **Traces** (X-Ray) show where time goes inside one request. All covered in this lesson.'
        } } },

    { kind: 'metaphor', title: 'The hospital ward monitor',
      body: `Think of a hospital ward.

        - The **nurses’ notes** record what happened, in words, with times: that is **logs**.
        - The **bedside monitor** shows heart rate and blood pressure as numbers over time: **metrics**.
        - The monitor **beeps** when a number crosses a line for long enough: an **alarm**.
        - The **screen at the nurses’ station** shows every bed at a glance: a **dashboard**.
        - A patient’s **journey card**, stamped at each department with times, shows where the hours went: a **trace**.

        You use them together. The beep tells you *something* is wrong, the monitor tells you *what and since when*, the journey card tells you *where*, and the notes tell you *why*.` },

    { kind: 'concept', title: 'Log groups and log streams',
      body: `Everything your Lambda writes to standard output or standard error is captured into **CloudWatch Logs**:

        - A **log group** collects the logs of one thing. For Lambda it is named \`/aws/lambda/<function-name>\`, e.g. \`/aws/lambda/orders-api-prod\`.
        - Inside it, each execution environment writes its own **log stream**. That is why one request’s lines are in one stream and the next request’s may be in another: never scroll streams one by one, **query** the group.

        Lambda adds its own lines: \`START\`, \`END\` and a \`REPORT\` line with duration, billed duration, memory used and, on cold starts, init duration.

        Log groups keep logs **forever by default**. Set a **retention period** in your IaC; it is a cost and a privacy decision.

        Watching logs live in a terminal: \`aws logs tail /aws/lambda/orders-api-dev --follow\`.` },

    { kind: 'code', title: 'Structured logs from Go',
      body: 'Write logs as **[[JSON with named fields|structured logging]]** and CloudWatch can filter and count by them. Go’s standard `log/slog` package does it. Tap the lines.',
      code: { lang: 'go', src: `
        logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
        slog.SetDefault(logger)

        slog.ErrorContext(ctx, "save order failed",
            "orderId", o.ID,
            "table", h.table,
            "durationMs", time.Since(start).Milliseconds(),
            "error", err,
        )

        // writes one line, like:
        // {"time":"…","level":"ERROR","msg":"save order failed",
        //  "orderId":"ord_8812","table":"juniper-orders-prod",
        //  "durationMs":2140,"error":"…ThrottlingException…"}`,
        notes: {
          1: 'A JSON handler writing to stdout, which Lambda sends to the log group.',
          4: 'A fixed, searchable **message**. Put variable details in fields, not in the message text.',
          5: 'IDs let you follow one order across services. **Never** log patient names, contact details, tokens or secrets: logs are read by many people and kept a long time.',
          12: 'Every field becomes queryable: `filter level = "ERROR" and table = "juniper-orders-prod"`.'
        } } },

    { kind: 'code', title: 'Logs Insights: query, don’t scroll',
      body: '**CloudWatch Logs Insights** runs queries across log groups: pipe-separated commands, a bit like a shell pipeline. Two queries you will reuse constantly. Tap the lines.',
      code: { lang: 'text', src: `
        fields @timestamp, msg, orderId, error
        | filter level = "ERROR"
        | sort @timestamp desc
        | limit 50

        filter @type = "REPORT"
        | stats count(*) as invocations,
                count(@initDuration) as coldStarts,
                pct(@duration, 99) as p99ms
          by bin(15m)`,
        notes: {
          1: '`fields` picks columns. Names with `@` are added by CloudWatch; the others come from your JSON logs.',
          2: '`filter` keeps matching lines. Use your structured fields directly.',
          6: 'Query 2 uses Lambda’s own `REPORT` lines, one per invocation.',
          8: '`@initDuration` only appears on cold starts, so counting it counts cold starts.',
          9: '`pct(…, 99)` is the 99th percentile.',
          10: '`bin(15m)` groups results into 15-minute buckets, ready to chart.'
        } } },

    { kind: 'concept', title: 'Metrics, built-in and custom',
      body: `A **metric** is a number over time, identified by a **namespace** (\`AWS/Lambda\`), a **name** (\`Duration\`) and **dimensions** (\`FunctionName=orders-api-prod\`). You view it through a **statistic** (Sum, Average, p99) over a **period** (1 minute, 5 minutes).

        AWS publishes many for free. For Lambda: \`Invocations\`, \`Errors\`, \`Duration\`, \`Throttles\`, \`ConcurrentExecutions\`. API Gateway, SQS and DynamoDB publish their own.

        **Custom metrics** are your business numbers: orders placed, reminders sent. Either call \`PutMetricData\` with the SDK, or print a log line in the **Embedded Metric Format** (EMF), a JSON shape CloudWatch turns into a metric:

        \`\`\`json
        {"_aws": {"Timestamp": 1765700000000, "CloudWatchMetrics": [{
           "Namespace": "Juniper/Orders", "Dimensions": [ ["Env"] ],
           "Metrics": [{"Name": "OrdersPlaced", "Unit": "Count"}]}]},
         "Env": "prod", "OrdersPlaced": 1}
        \`\`\``,
      note: '**Cost trap:** each unique combination of dimension values is a separate, billed metric. `Env` has three values; `PatientId` has thousands. IDs go in logs, not dimensions.' },

    { kind: 'steps', title: 'Anatomy of an alarm',
      body: 'An alarm watches one metric (or a calculation on several) and changes state between **OK**, **ALARM** and **INSUFFICIENT_DATA**.',
      steps: [
        { title: 'Pick a metric that users feel', body: 'Error rate, p99 latency, messages waiting in a dead-letter queue. Alarm on **symptoms**, not on every possible cause.' },
        { title: 'Choose statistic and period', body: 'e.g. p99 of `Duration` over 5 minutes, or `Errors` divided by `Invocations` (metric math) for a rate.' },
        { title: 'Set the threshold', body: 'Based on normal behaviour and your targets, not a guess. Look at a few weeks of the graph first.' },
        { title: 'Require several datapoints', body: '"3 out of 3" or "3 out of 5" periods before firing, so one blip does not page anyone. Decide how missing data is treated.' },
        { title: 'Send it somewhere', body: 'An action, usually an **SNS** topic (AWS’s notification service) that reaches email, chat or the on-call pager. An alarm no one sees does not exist.' }
      ] },

    { kind: 'diagram', title: 'X-Ray: where did the time go?',
      body: 'With **AWS X-Ray** enabled (Lambda calls it *active tracing*) and your SDK clients instrumented, each request becomes a [[trace|distributed tracing]]: a timeline of segments, one per hop. The **service map** draws them like this.',
      nodes: [
        { id: 'c', label: 'Client', icon: '📱', x: 1, y: 0 },
        { id: 'gw', label: 'API Gateway · 1,950 ms', icon: '🚪', x: 1, y: 1, tone: 'muted' },
        { id: 'fn', label: 'orders-api-prod · 1,930 ms', icon: '⚡', x: 1, y: 2, tone: 'accent' },
        { id: 'db', label: 'DynamoDB · 12 ms', icon: '🗄️', x: 0, y: 3, tone: 'good' },
        { id: 'addr', label: 'address-lookup · 1,880 ms', icon: '🐢', x: 2, y: 3, tone: 'bad' },
        { id: 'sup', label: 'Postcode supplier API', icon: '🌐', x: 2, y: 4, tone: 'warn' }
      ],
      edges: [
        { from: 'c', to: 'gw' }, { from: 'gw', to: 'fn' },
        { from: 'fn', to: 'db', label: 'GetItem' },
        { from: 'fn', to: 'addr', label: 'GET /v1/addresses' },
        { from: 'addr', to: 'sup', label: 'slow since 14:00', dashed: true }
      ],
      caption: 'The answer to Priya’s question in one picture: DynamoDB is fine; the postcode supplier behind address-lookup got slow. Many teams now instrument with OpenTelemetry and send traces to X-Ray or another tool; the idea is the same.' },

    { kind: 'realworld', title: 'Dashboards, and where to look first',
      body: `A **CloudWatch dashboard** is a page of graphs and query results. A good per-service dashboard (defined in IaC, so every environment gets one) shows, top to bottom:

        | Row | Graphs |
        |---|---|
        | Traffic | requests per minute |
        | Errors | 4xx and 5xx counts, Lambda errors |
        | Latency | p50 and p99 duration |
        | Saturation | throttles, concurrency, queue depth, DLQ size |

        When asked to "take a look", a reliable order: **dashboard** (what changed, and when?) → **Logs Insights** (what errors or slow operations, around that time?) → **traces** (which hop is slow?) → **recent deploys** (did we change something?).` },

    { kind: 'tip', title: 'What to search for',
      body: `Searches for observability on AWS:

        - \`cloudwatch logs insights query syntax\`
        - \`logs insights lambda REPORT initDuration\`
        - \`cloudwatch embedded metric format\`
        - \`cloudwatch alarm datapoints to alarm missing data\`
        - \`lambda metrics Invocations Errors Duration Throttles\`
        - \`aws x-ray lambda active tracing go\`

        Read the **Amazon CloudWatch User Guide**, the **Amazon CloudWatch Logs User Guide** (Logs Insights query syntax) and the **AWS X-Ray Developer Guide**. The \`log/slog\` package docs on pkg.go.dev cover handlers and attributes.` }
  ],

  activities: [
    { type: 'tf', after: 2, statement: 'A new CloudWatch log group keeps its logs forever unless someone sets a retention period.', answer: true,
      explain: 'The default retention is "never expire". Logs pile up, cost money and keep personal data longer than needed, so set retention deliberately in your IaC.' },

    { type: 'short', after: 2, q: 'Type the log group name for the Lambda function `orders-api-prod`.', accept: ['/aws/lambda/orders-api-prod', 'aws/lambda/orders-api-prod'], hint: 'It starts with /aws/',
      explain: 'Lambda log groups are named `/aws/lambda/<function-name>`. Knowing the pattern saves you hunting through the console.' },

    { type: 'cloze', after: 4, code: true, text: `fields @timestamp, msg, error
      | {{filter}} level = "ERROR"
      | {{stats}} count(*) as errors by bin(5m)`,
      distractors: ['where', 'select', 'group', 'having'],
      explain: '`filter` keeps matching log events; `stats … by bin(5m)` aggregates them into time buckets. Logs Insights is pipe-based, not SQL, so `WHERE` and `SELECT` do not exist.' },

    { type: 'bucket', prompt: 'Logs, metrics or traces: which answers each question fastest?', buckets: ['Logs', 'Metrics', 'Traces'],
      items: [['Why exactly did order ord_8812 fail?', 0], ['The full error message and its fields', 0], ['Has the error rate gone up since the deploy?', 1], ['How many orders per minute right now?', 1], ['Which downstream call makes this request slow?', 2], ['Time spent in DynamoDB vs the supplier API for one request', 2]],
      explain: 'Metrics show *that* and *when*; traces show *where* in the chain; logs show *why*, in detail, for individual events.' },

    { type: 'spot', prompt: 'This line is from the notifications service at a health company. Tap the line that must not ship.',
      code: { lang: 'go', src: `
        slog.InfoContext(ctx, "reminder sent",
            "reminderId", r.ID,
            "channel", "sms",
            "patientPhone", r.Phone,
            "durationMs", elapsed.Milliseconds(),
        )` },
      lines: [4],
      explain: 'A phone number is personal data, and in health it is sensitive. Logs are widely readable and long-lived. Log the reminder ID and look the patient up in the system of record if needed.' },

    { type: 'mcq', q: 'A teammate adds a custom metric `ReminderSent` with dimensions `Env` and `PatientId`. Why might the platform team object?',
      options: ['Each patient creates a separate billed metric, so the count and cost explode', 'Custom metrics cannot have more than one dimension at all', 'PatientId would make the metric show up in the wrong region', 'Dimensions are only allowed on AWS’s built-in metrics'],
      answer: 0,
      why: [null, 'Multiple dimensions are allowed; the problem is how many distinct values they take.', 'Dimensions do not affect which region a metric lives in.', 'Custom metrics can have dimensions; that is how you split them.'],
      explain: 'Every unique combination of dimension values is its own metric. A high-cardinality value like a patient ID creates thousands. Use low-variety dimensions (Env, Service) and keep IDs in logs.' },

    { type: 'ab', q: 'Which alarm is better for paging the orders team?',
      a: { lang: 'text', label: 'Any error', src: `
        Metric:     AWS/Lambda Errors (orders-api-prod)
        Statistic:  Sum, period 1 minute
        Threshold:  >= 1
        Datapoints: 1 out of 1
        Action:     page on-call` },
      b: { lang: 'text', label: 'Error rate', src: `
        Metric:     Errors / Invocations (metric math)
        Statistic:  over 5-minute periods
        Threshold:  > 2%
        Datapoints: 3 out of 3
        Action:     page on-call` },
      answer: 'b',
      explain: 'Paging on a single error wakes people for blips and trains them to ignore alarms. A sustained error **rate** over several periods catches real incidents and stays quiet otherwise.' },

    { type: 'order', prompt: 'Set up an alarm for p99 latency. Put the steps in order.',
      items: ['Pick the metric: Duration for orders-api-prod', 'Choose the statistic and period: p99 over 5 minutes', 'Set a threshold from a few weeks of normal data', 'Require 3 of 3 datapoints before firing', 'Send it to the team’s SNS topic', 'Trigger it in dev to check someone actually gets it'],
      explain: 'Metric, statistic, threshold, datapoints, action, then **test the alarm**. An alarm that has never fired in testing may not reach anyone when it matters.' },

    { type: 'scenario', title: 'Priya’s question', intro: 'The `orders-api-prod-p99-latency` alarm has fired, and your tech lead asked you to take a look. Watch the meters.',
      meters: { 'time to answer': 70, 'team trust': 60 },
      steps: [
        { text: 'Where do you look first?',
          choices: [
            { label: 'The orders-api-prod dashboard: when did latency change, and what else moved?', score: 2, effects: { 'time to answer': 10, 'team trust': 10 }, feedback: 'Latency jumped at 14:02; errors, traffic and throttles are flat. No deploy since yesterday. Something got slow, not broken.' },
            { label: 'Open the log group and scroll the newest log stream', score: 1, effects: { 'time to answer': -20 }, feedback: 'Each stream is one execution environment, so you see a sliver. Twenty minutes later you still do not know when it started.' },
            { label: 'Redeploy the function to "reset" it', score: 0, effects: { 'team trust': -20, 'time to answer': -10 }, feedback: 'Nothing changes, and now there is a deploy in the timeline to confuse everyone. Look before you touch.' }
          ] },
        { text: 'You know *when*. Now *where*?',
          choices: [
            { label: 'Open traces for slow requests since 14:00 and compare the segments', score: 2, effects: { 'time to answer': 15 }, feedback: 'DynamoDB takes 12 ms; the call to address-lookup takes nearly 1.9 s, and inside it the postcode supplier is slow. Found it.' },
            { label: 'Run a Logs Insights query for cold starts by 15-minute bin', score: 1, effects: { 'time to answer': -5 }, feedback: 'A good check: cold starts are flat, so they are not the cause. Useful to rule out, but traces point at the slow hop directly.' },
            { label: 'Raise the Lambda’s memory to speed it up', score: 0, effects: { 'team trust': -10 }, feedback: 'More CPU does not make a slow external supplier answer faster. Diagnose before tuning.' }
          ] },
        { text: 'You report: "Supplier slow since 14:00, we are fine otherwise." Priya asks what should change so next time is quicker.',
          choices: [
            { label: 'Add a latency alarm on the supplier call, plus a timeout and fallback in address-lookup', score: 2, effects: { 'team trust': 20 }, feedback: 'The alarm now names the real culprit, and a sensible timeout stops one slow supplier dragging every order request with it.' },
            { label: 'Alarm on every single error in all services', score: 0, effects: { 'team trust': -15 }, feedback: 'The channel fills with noise, people mute it, and the next real alarm is missed.' },
            { label: 'Write a wiki page describing today’s investigation', score: 1, effects: { 'team trust': 5 }, feedback: 'Worth doing, but a page does not detect anything. Pair it with an alarm and a timeout.' }
          ] }
      ],
      outro: 'The loop: **dashboard for when, traces for where, logs for why, then an alarm so you hear about it first next time.**' }
  ],

  flashcards: [
    { q: 'Log group vs log stream?', a: 'A log group collects one thing’s logs (e.g. /aws/lambda/orders-api-prod). Each execution environment writes its own stream inside it.' },
    { q: 'Why log JSON with slog?', a: 'Named fields can be filtered and aggregated in Logs Insights, e.g. filter level = "ERROR" and orderId = "…".' },
    { q: 'A Logs Insights query to count Lambda cold starts?', a: 'filter @type = "REPORT" | stats count(@initDuration) by bin(15m) — @initDuration only appears on cold starts.' },
    { q: 'What identifies a CloudWatch metric?', a: 'Namespace, metric name and dimensions. You view it via a statistic (Sum, p99…) over a period.' },
    { q: 'Why avoid IDs as metric dimensions?', a: 'Every unique dimension combination is a separate billed metric; high-cardinality IDs create thousands.' },
    { q: 'What does X-Ray show that logs and metrics do not?', a: 'Where time goes within one request across services: a trace of timed segments and a service map.' }
  ],

  glossary: [
    { term: 'Amazon CloudWatch', def: 'AWS’s monitoring service for logs, metrics, alarms and dashboards across your resources.', like: 'The ward’s monitoring station.', aka: ['CloudWatch'] },
    { term: 'Log group', def: 'A CloudWatch Logs container for the logs of one application or function, with its own retention setting.', like: 'One patient’s folder of nurses’ notes.', aka: ['/aws/lambda/', 'log retention'] },
    { term: 'Log stream', def: 'A sequence of log events from one source inside a log group; for Lambda, one per execution environment.', like: 'One nurse’s page within the folder.' },
    { term: 'CloudWatch Logs Insights', def: 'A query tool for CloudWatch Logs using pipe-separated commands such as fields, filter, stats and sort.', like: 'Searching all the notes at once instead of flicking through pages.', aka: ['Logs Insights'] },
    { term: 'Metric dimension', def: 'A name/value pair, such as FunctionName=orders-api-prod, that identifies one variant of a CloudWatch metric.', like: 'Which bed a heart-rate reading belongs to.', aka: ['dimension (CloudWatch)'] },
    { term: 'Embedded Metric Format', def: 'A JSON log structure that CloudWatch automatically extracts into custom metrics.', like: 'A note written on a form the monitor can read.', aka: ['EMF'] },
    { term: 'CloudWatch alarm', def: 'A rule that watches a metric against a threshold over several periods and changes state between OK, ALARM and INSUFFICIENT_DATA, triggering actions.', like: 'The monitor’s beep.', aka: ['alarm state', 'datapoints to alarm'] },
    { term: 'AWS X-Ray', def: 'AWS’s distributed tracing service: records timed segments of each request across services and draws a service map.', like: 'A patient’s journey card stamped at each department.', aka: ['X-Ray', 'active tracing', 'service map'] }
  ],

  takeaways: [
    'Lambda logs go to `/aws/lambda/<name>`; query the group with Logs Insights, never scroll streams.',
    'Log JSON with `slog`, with IDs but no personal data or secrets; set log retention.',
    'Metrics + alarms tell you *that* and *when*; alarm on user-facing symptoms over several datapoints.',
    'Traces (X-Ray) show *where* the time went; dashboards put it all on one page.'
  ],

  links: [
    { label: 'Go package docs: log/slog', url: 'https://pkg.go.dev/log/slog' },
    { label: 'AWS Documentation (CloudWatch User Guide)', url: 'https://docs.aws.amazon.com/' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.boss('aws-compute-storage', {
  title: 'The Serverless Hydra',
  intro: 'Cut off one head and two more invoke in parallel. The Hydra tests Lambda handlers, API Gateway front doors, S3 buckets and CloudWatch detective work, all in one fight.',
  questions: [
    { type: 'spot', prompt: 'This Lambda is slow on every request, not just cold starts. Tap the line that causes it.',
      code: { lang: 'go', src: `
        func (h *handler) handle(ctx context.Context,
            req events.APIGatewayV2HTTPRequest,
        ) (events.APIGatewayV2HTTPResponse, error) {
            cfg, err := config.LoadDefaultConfig(ctx)
            if err != nil {
                return events.APIGatewayV2HTTPResponse{}, err
            }
            db := dynamodb.NewFromConfig(cfg)
            return h.getOrder(ctx, db, req.PathParameters["id"])
        }` },
      lines: [4],
      explain: 'Loading config and building a client inside the handler repeats setup work on every invocation. Do it once in `main`, during init, and reuse the client.' },

    { type: 'tf', statement: 'Raising a Lambda function’s memory setting also gives it more CPU power.', answer: true,
      explain: 'CPU scales with the memory setting, so a CPU-bound function can get faster, and sometimes cheaper overall, with more memory.' },

    { type: 'bucket', prompt: 'Which service would you reach for?', buckets: ['Lambda', 'API Gateway', 'S3', 'CloudWatch'],
      items: [['Run code when a message lands on a queue', 0], ['Run a job every night at 2am', 0], ['Check a JWT before any code runs', 1], ['Throttle a partner to a quota', 1], ['Let a patient upload a 5 MB photo', 2], ['Delete files automatically after 30 days', 2], ['Page on-call when the error rate rises', 3], ['Find every ERROR line from the last hour', 3]],
      explain: 'Compute on events: Lambda. The HTTP front door: API Gateway. Files: S3. Seeing and alerting: CloudWatch.' },

    { type: 'mcq', q: 'An SQS-triggered Lambda returns an error when 1 message in a batch of 10 fails. What happens by default?',
      options: ['All 10 messages become visible again and are retried', 'Only the failed message is retried automatically', 'The failed message is deleted and the rest succeed', 'Lambda stops reading the queue until someone redeploys'],
      answer: 0,
      why: [null, 'That needs a partial batch response with ReportBatchItemFailures turned on.', 'Nothing is deleted when the handler fails.', 'The event source mapping keeps polling and retrying.'],
      explain: 'Without a partial batch response, a returned error fails the whole batch. Successful messages get processed again, which is why handlers must be idempotent.' },

    { type: 'match', prompt: 'Match each status or message to its likely cause.',
      pairs: [['429 from API Gateway', 'The caller exceeded a throttling limit'], ['401 from API Gateway', 'The authoriser rejected the token'], ['500 from a proxy route', 'The Lambda handler returned an error'], ['Task timed out after 3.00 seconds', 'The default Lambda timeout was never raised'], ['NoSuchKey after an S3 event', 'The URL-encoded key was not decoded']] },

    { type: 'cloze', code: true, text: `filter @type = "REPORT"
      | stats count(*) as invocations,
              count({{@initDuration}}) as coldStarts,
              {{pct}}(@duration, 99) as p99ms
        by {{bin}}(1h)`,
      distractors: ['@coldStart', 'avg', 'percentile', 'group'],
      explain: '`@initDuration` only appears on cold-start REPORT lines; `pct` computes a percentile; `bin` groups results into time buckets.' },

    { type: 'ab', q: 'Which response should a proxy handler give for a missing order?',
      a: { lang: 'go', label: '404 response', src: `
        if errors.Is(err, ErrNotFound) {
            return jsonResponse(http.StatusNotFound, apiError{"order not found"}), nil
        }` },
      b: { lang: 'go', label: 'Error value', src: `
        if errors.Is(err, ErrNotFound) {
            return events.APIGatewayV2HTTPResponse{}, err
        }` },
      answer: 'a',
      explain: 'A returned error becomes a generic 500 and counts as a function error in your metrics. "Not found" is a normal answer: send a 404 with a nil error.' },

    { type: 'multi', q: 'Which are good S3 practices for patient documents?',
      options: ['Keep Block Public Access switched on', 'Hand out short-lived presigned URLs for one object', 'Let the client choose the object key', 'Use a lifecycle rule to expire documents when no longer needed', 'Use a bucket policy with "Principal": "*" for the app'],
      answers: [0, 1, 3],
      explain: 'Private buckets, narrow and short-lived access, and automatic expiry. Client-chosen keys allow overwrites; `Principal: "*"` makes data public.' },

    { type: 'short', q: 'Which HTTP API authoriser type validates Cognito tokens without any code of yours? (One word, the token type.)', accept: ['JWT'], hint: 'Three letters.',
      explain: 'A **JWT authoriser** checks the token’s signature, issuer, audience and expiry, and passes the claims to your integration.' },

    { type: 'estimate', q: 'What is the default timeout of a new Lambda function?', answer: 3, unit: 'seconds', min: 0.3, max: 300, tolerance: 2,
      explain: 'Three seconds, which is why "Task timed out after 3.00 seconds" is such a common first error. The maximum is 15 minutes.' },

    { type: 'order', prompt: 'A latency alarm fires. Put the investigation in a sensible order.',
      items: ['Check the dashboard: when did it change, and what else moved?', 'Query Logs Insights around that time', 'Open traces to find the slow hop', 'Check recent deploys and changes', 'Fix, then add an alarm or timeout to catch it sooner'],
      explain: 'Broad to narrow: when (metrics), what (logs), where (traces), why (changes), then improve detection.' },

    { type: 'tf', statement: 'Putting a patient ID in a custom metric dimension is a cheap way to get per-patient graphs.', answer: false,
      explain: 'Each unique dimension value combination is a separate billed metric. Per-patient detail belongs in logs, queried when needed.' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.sheet('aws-compute-storage', {
  title: 'Lambda, API Gateway, S3 & CloudWatch cheat sheet',
  sections: [
    { title: 'Lambda in Go', md: `\`\`\`go
      func main() {           // init: once per cold start
          cfg, _ := config.LoadDefaultConfig(ctx)
          h := &handler{db: dynamodb.NewFromConfig(cfg)}
          lambda.Start(h.handle)
      }
      func (h *handler) handle(ctx context.Context, e events.SQSEvent) error
      \`\`\`
      - Binary \`bootstrap\` on \`provided.al2023\`. Settings via env vars.
      - Timeout: default **3 s**, max **15 min**. Memory also scales CPU.
      - Pass \`ctx\` to every call. One event per environment at a time.` },

    { title: 'Triggers and retries', md: `| Trigger | Style | On error |
      |---|---|---|
      | API Gateway | Sync | Caller gets 5xx |
      | S3, EventBridge schedule | Async | Lambda retries, then destination/DLQ |
      | SQS | Polled batches | Whole batch retried unless partial batch response |

      Handlers must be **idempotent**. Container (ECS/Fargate) instead for >15 min, steady heavy traffic, long-lived connections.` },

    { title: 'API Gateway', md: `- **Route** = method + path (\`GET /v1/orders/{id}\`, \`ANY /{proxy+}\`). **Integration** = Lambda proxy, HTTP, AWS service.
      - **HTTP API**: simple, cheap, JWT authoriser, \`APIGatewayV2HTTPRequest\`. **REST API**: validation, usage plans, API keys, caching, \`APIGatewayProxyRequest\`.
      - Authoriser rejects → **401**, Lambda never runs. Claims in \`req.RequestContext.Authorizer.JWT.Claims\`. Still check ownership.
      - Throttled → **429**: back off. API keys are **not** auth.
      - Stages (dev/prod), custom domain + API mapping (\`/v1\`). Proxy handler error → generic 500.` },

    { title: 'S3', md: `- Bucket names global; key \`patients/42/id/x.jpg\`; prefixes, not folders.
      - Presign: \`s3.NewPresignClient(c).PresignPutObject(ctx, in, s3.WithPresignExpires(10*time.Minute))\`. Server picks key; short expiry.
      - Classes: Standard → Standard-IA → Intelligent-Tiering → Glacier tiers (cheaper storage, slower/pricier retrieval).
      - Versioning (delete markers) + lifecycle rules (transition, expire, noncurrent versions, abort multipart).
      - **Block Public Access on.** Events: decode keys (\`url.QueryUnescape\`); never trigger on your own output.` },

    { title: 'CloudWatch logs', md: `- Log group \`/aws/lambda/<name>\`; one stream per environment; set **retention**.
      - \`aws logs tail /aws/lambda/orders-api-dev --follow\`
      - JSON logs via \`slog.NewJSONHandler(os.Stdout, nil)\`. IDs yes; PII and secrets never.

      \`\`\`text
      fields @timestamp, msg, error
      | filter level = "ERROR"
      | stats count(*) by bin(5m)
      \`\`\`
      Cold starts: \`filter @type = "REPORT" | stats count(@initDuration)\`` },

    { title: 'Metrics, alarms, traces', md: `| Tool | Answers |
      |---|---|
      | Metrics (namespace, name, dimensions) | that and when |
      | Logs Insights | why, per event |
      | X-Ray traces | where in the chain |

      Lambda metrics: Invocations, Errors, Duration, Throttles, ConcurrentExecutions. Custom: \`PutMetricData\` or EMF; low-cardinality dimensions only. Alarms: symptom metric, statistic + period, threshold, N of M datapoints, SNS action, test it.` }
  ]
});
