/* Module: pb-pipelines — Event-Driven Features & Production (Project Bootcamp).  Check with: node tools/validate.mjs pb-pipelines */

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('pb-feature-anatomy', {
  eli5: 'Many backend features run with nobody clicking: an event arrives, a queue holds it, a function decides, a schedule sends emails, a report lands in a bucket. Learn the parts and how each one can fail.',

  cards: [
    { kind: 'concept', title: 'Features nobody clicks',
      body: `Not every feature starts with a button. Juniper Health’s **medicine follow-up** starts when a parcel is delivered:

        1. Deliveries marks an order delivered and publishes an event.
        2. The follow-up service checks whether any medicine is eligible and new for that patient.
        3. Each morning it emails eligible patients a **one-time link**.
        4. The patient chooses *Opt in*, *Opt out* or *Opt out forever* on a web page.
        5. Each morning a report of new opt-ins goes to the pharmacy team.

        No user ever calls an endpoint to "run" this. It is an **event-driven pipeline**: events, queues, functions and schedules. You will build and debug lots of these, so it’s worth knowing every part.` },

    { kind: 'metaphor', title: 'A sorting office',
      body: `Picture a post sorting office.

        Letters arrive all day (**events**). A sorter reads each address and puts it in the right tray (**an EventBridge rule**). Trays hold letters until a worker is free (**a queue**). Workers handle each letter (**Lambda functions**). Letters that can’t be delivered after several tries go to the **dead-letter office** (a DLQ), where someone looks at them. The morning round leaves at the same time every day (**a schedule**).

        Where the metaphor stops: a sorting office rarely delivers the same letter twice. Queues sometimes do, so every worker must cope with duplicates.` },

    { kind: 'sequence', title: 'The follow-up feature, end to end',
      body: 'Follow one patient through the pipeline. Tap each step.',
      actors: ['Deliveries', 'Follow-up service', 'Patient', 'Pharmacy team'],
      steps: [
        { from: 0, to: 1, label: 'order.delivered (via bus and queue)', note: 'The event carries IDs and medicine codes, but no contact details. It waits in the intake queue until the processor is ready.' },
        { at: 1, label: 'Eligible and new? Save one record', note: 'The processor checks each medicine against the eligibility list and the patient’s recent supplies, then stores **one** follow-up record per patient.' },
        { at: 1, label: '07:00 UTC: sender runs', note: 'A schedule triggers the sender. It finds records that haven’t been invited yet.' },
        { from: 1, to: 2, label: 'Email with one-time link', note: 'Contact details are fetched from customer profile at this moment, then the email provider sends the invitation.' },
        { from: 2, to: 1, label: 'Opt in via the link', note: 'The web page calls the API with the token. The service records the response once, and the link stops working.' },
        { at: 1, label: 'Daily report to S3', note: 'Next morning, the reporter writes a CSV of new opt-ins to a locked-down bucket.' },
        { from: 1, to: 3, label: 'Presigned link to the report', note: 'The team gets a time-limited link, not an attachment, so access can expire and is logged.' }
      ] },

    { kind: 'compare', title: 'Business rules become code',
      body: 'Proposals list rules in a table. Your job is to know where each one is enforced.',
      cols: ['Rule', 'Where the code enforces it'],
      rows: [
        ['Eligible', 'Medicine is on the eligible list', 'Processor checks the VMP against a stored list'],
        ['New', 'Not supplied in the last six months', 'Processor checks recent supply history'],
        ['One invite', 'One invitation per patient', 'A conditional write keyed on the patient'],
        ['Many medicines', 'One invite can cover several', 'Processor groups items before saving'],
        ['Opt-in first', 'Pharmacists only see opted-in patients', 'Reporter filters on the response']
      ] },

    { kind: 'code', title: 'One invitation per patient, enforced by the database',
      body: 'Two delivery events for the same patient can arrive at the same moment. A **conditional write** lets DynamoDB decide which one wins. Tap the lines.',
      code: { lang: 'go', src: `
        func (r *Repo) CreateFollowUp(ctx context.Context, f FollowUp) error {
            item, err := attributevalue.MarshalMap(f)
            if err != nil {
                return fmt.Errorf("marshal follow-up: %w", err)
            }
            _, err = r.db.PutItem(ctx, &dynamodb.PutItemInput{
                TableName:           aws.String(r.table),
                Item:                item,
                ConditionExpression: aws.String("attribute_not_exists(pk)"),
            })
            var ccf *types.ConditionalCheckFailedException
            if errors.As(err, &ccf) {
                return ErrAlreadyInvited
            }
            if err != nil {
                return fmt.Errorf("put follow-up %s: %w", f.ID, err)
            }
            return nil
        }` },
      notes: {
        2: 'Turns the Go struct into a DynamoDB item using its `dynamodbav` struct tags.',
        9: 'Only write if no item with this key exists. The key includes the patient, so the second event loses.',
        11: 'The SDK’s typed error for a failed condition. `errors.As` finds it even when wrapped.',
        12: 'Not a failure: a duplicate. The handler treats it as success, so the message isn’t retried forever.',
        16: 'Real errors are wrapped with context (`%w`) so logs say what was being done.'
      } },

    { kind: 'concept', title: 'One-time links',
      body: `The invitation email contains a link like \`https://juniper.example/followup/fu_92c1?t=Qm9i…\`. The token in it is what lets a patient respond without signing in. To be safe it must be:

        - **unguessable**: at least 128 bits from \`crypto/rand\`, never a counter or a patient ID
        - **stored as a hash**: the table keeps a SHA-256 of the token, so a leaked table can’t be used to respond
        - **single use**: recording the response is a conditional update ("only if no response yet")
        - **expiring**: an \`expires_at\` checked in code
        - **specific**: it only allows *this* action for *this* follow-up

        The page shows a friendly message for used or expired links; the API returns 410 Gone.` },

    { kind: 'concept', title: 'The daily report: S3 and presigned links',
      body: `Pharmacists need a worklist of opted-in patients: names, phone numbers, medicines. That is health data, so emailing a spreadsheet is a bad idea: it leaves your systems, can be forwarded and can’t be taken back.

        Instead the reporter writes \`s3://followup-reports-prod/2027/01/07/report.csv\` to a bucket with **public access blocked**, **encryption** and **access logging**, and sends a **presigned URL**: a link that works for a short time without AWS credentials.

        One gotcha: a presigned URL signed by a Lambda’s role uses **temporary credentials**, and the link stops working when those credentials expire, often sooner than the expiry you asked for. For longer access, teams use an internal portal behind sign-in instead.` },

    { kind: 'pitfall', title: 'Where pipelines go wrong',
      body: `- **Duplicates**: queues deliver *at least once*. Every step must be safe to run twice (idempotent).
        - **Order**: events can arrive out of order. Don’t assume "delivered" always comes after "dispatched".
        - **Partial failure**: one bad message in a batch shouldn’t make the other nine retry.
        - **Send then crash**: if the sender emails and then crashes before marking "sent", a retry emails again. Record intent, or accept and limit the risk.
        - **Schedules in UTC**: a 07:00 rule is 08:00 in summer.
        - **Silent failure**: a DLQ with no alarm is a bin nobody empties.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`dynamodb attribute_not_exists conditional put go sdk v2\`
        - \`sqs at least once delivery idempotent consumer\`
        - \`s3 presigned url expiry temporary credentials\`
        - \`secure one time link token design\`
        - \`eventbridge rule to sqs target\`

        Read: the DynamoDB Developer Guide on condition expressions, the S3 user guide on presigned URLs, and the SQS guide on dead-letter queues.` }
  ],

  activities: [
    { type: 'order', after: 2, prompt: 'Put the follow-up pipeline in order.',
      items: ['Deliveries publishes order.delivered', 'The processor checks eligibility and saves a record', 'The morning schedule triggers the sender', 'The patient gets an email with a one-time link', 'The patient’s response is recorded', 'A report of opt-ins goes to the pharmacy team'],
      explain: 'Event, decide and store, schedule, notify, capture the response, report. Every stage after the first is asynchronous.' },

    { type: 'match', after: 3, prompt: 'Match each business rule to how the code enforces it.',
      pairs: [['Only eligible medicines', 'Check the VMP against a stored list'], ['One invitation per patient', 'A conditional write keyed on the patient'], ['Several medicines, one invite', 'Group items before saving the record'], ['Pharmacists see only opt-ins', 'The reporter filters on the response']] },

    { type: 'mcq', after: 4, q: 'The intake queue delivers the same order.delivered message twice. What stops the patient getting two invitations?',
      options: ['The conditional write rejects the second record', 'SQS never delivers a message twice', 'The email provider removes duplicate emails', 'The schedule only runs once a day'],
      answer: 0,
      why: [null, 'Standard SQS queues deliver at least once, so duplicates do happen.', 'Email providers send what they are asked to send.', 'Running once a day doesn’t help if two records exist.'],
      explain: 'Because only one record per patient can be created, a duplicate event becomes a harmless ConditionalCheckFailed, which the handler treats as success.' },

    { type: 'spot', prompt: 'This code generates the token for a one-time link. Tap the line that makes it unsafe.',
      code: { lang: 'go', src: `
        func newLinkToken() (string, error) {
            b := make([]byte, 32)
            for i := range b {
                b[i] = byte(mathrand.Intn(256))
            }
            return base64.RawURLEncoding.EncodeToString(b), nil
        }` },
      lines: [4],
      explain: '`math/rand` is predictable: someone who sees enough tokens can work out others. Tokens that grant access must come from `crypto/rand` (`rand.Read(b)`).' },

    { type: 'tf', statement: 'A presigned URL created with a Lambda’s temporary credentials can stop working before the expiry time you asked for.', answer: true,
      explain: 'True. The URL is only valid while the credentials that signed it are valid. Temporary role credentials expire, so the link can die early. Plan the expiry, or use a portal behind sign-in.' },

    { type: 'bucket', prompt: 'Which part of the pipeline handles each job?', buckets: ['Queue and DLQ', 'Schedule', 'S3 bucket', 'Conditional write'],
      items: [['Hold events until the processor is ready', 0], ['Keep messages that failed too often', 0], ['Start the sender at 07:00 UTC', 1], ['Start the reporter every morning', 1], ['Store the daily CSV securely', 2], ['Stop two records for one patient', 3]],
      explain: 'Queues buffer and catch failures, schedules start time-based work, S3 holds files, and conditional writes enforce "only once" rules.' },

    { type: 'explain', prompt: 'Explain why the pharmacy report goes to an S3 bucket with a presigned link instead of being attached to an email.',
      model: 'The report contains patients’ names, contact details and medicines, which is health data. An email attachment leaves our systems, can be forwarded and can’t be revoked. In a locked-down S3 bucket the file is encrypted, access is logged, and the presigned link expires, so access can be controlled and audited.',
      keywords: ['health data', 'attachment', 'forwarded', 'revoke', 'encrypted', 'logged', 'expire'] },

    { type: 'scenario', title: '"A patient got two invitations"', intro: 'A pharmacist reports that a patient received the follow-up email twice this morning.',
      meters: { 'Root cause': 20, 'Patient trust': 60 },
      steps: [
        { text: 'Where do you look first?',
          choices: [
            { label: 'The sender’s logs for that follow-up ID this morning', feedback: 'Good: start with one concrete example and follow it.', score: 2, effects: { 'Root cause': 25 } },
            { label: 'Rewrite the sender to be safe', feedback: 'You don’t know the cause yet.', score: 0, effects: { 'Root cause': -10 } }
          ] },
        { text: 'The logs show the sender timed out after sending, before marking the record "sent". It was retried.',
          choices: [
            { label: 'Mark "sending" with a conditional update before calling the email provider', feedback: 'Yes: the retry sees the record already claimed and skips it. Pair it with a check for stuck "sending" records.', score: 2, effects: { 'Root cause': 30, 'Patient trust': 15 } },
            { label: 'Increase the Lambda timeout and hope', feedback: 'It makes the window smaller but doesn’t close it.', score: 1, effects: { 'Root cause': 5 } },
            { label: 'Turn off retries completely', feedback: 'Then real failures are never retried and patients miss out.', score: 0, effects: { 'Patient trust': -15 } }
          ] }
      ],
      outro: 'Duplicates in pipelines almost always come from retries. Claim the work with a conditional update before doing anything you can’t undo.' }
  ],

  flashcards: [
    { q: 'What is an event-driven pipeline?', a: 'A feature run by events, queues, functions and schedules rather than user requests.' },
    { q: 'How do you enforce "one invitation per patient" safely?', a: 'A conditional write keyed on the patient, so a second attempt fails with ConditionalCheckFailed.' },
    { q: 'Four properties of a safe one-time link token?', a: 'Unguessable (crypto/rand), stored as a hash, single use, expiring.' },
    { q: 'Why S3 and a presigned link instead of an email attachment?', a: 'Access can expire, is logged and the file stays encrypted inside your systems.' },
    { q: 'Why must pipeline steps be idempotent?', a: 'Queues deliver at least once and retries happen, so the same work may run twice.' }
  ],

  glossary: [
    { term: 'Event-driven pipeline', def: 'A feature built from events, queues, functions and schedules that runs without a user request.' },
    { term: 'Conditional write', def: 'A database write that only happens if a condition holds, checked atomically, such as "only if this key doesn’t exist".' },
    { term: 'One-time link', def: 'A link containing a random token that allows one specific action once, then stops working.' },
    { term: 'Presigned URL', def: 'A time-limited link that grants access to one S3 object without needing AWS credentials.' },
    { term: 'At-least-once delivery', def: 'A guarantee that every message is delivered, possibly more than once, so consumers must handle duplicates.' },
    { term: 'ConditionalCheckFailedException', def: 'The DynamoDB error returned when a write’s condition is not met, often meaning a duplicate or a lost race.' }
  ],

  takeaways: [
    'Event, decide and store, schedule, notify, capture, report: most pipelines follow this shape.',
    'Every business rule needs a home in code; "only once" rules belong in conditional writes.',
    'One-time links: crypto/rand, stored hashed, single use, expiring.',
    'Duplicates and retries are normal: make every step idempotent, and claim work before irreversible actions.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('pb-lambda-go', {
  eli5: 'A Go Lambda is a small program that waits for events. Create clients once, handle each event fast, report which messages failed, and make every step safe to repeat.',

  cards: [
    { kind: 'concept', title: 'A Lambda is a main() that waits for events',
      body: `A Lambda function in Go is an ordinary Go program. Its \`main\` sets things up, then calls \`lambda.Start(handler)\`, which hands control to the Lambda runtime. From then on, AWS calls your handler once per event (or per batch of messages).

        You don’t manage servers. AWS starts **execution environments** when events arrive, reuses them for later events, and shuts them down when things go quiet. You pay for the time your code runs.

        Your codebase may have many small Lambdas (one per job: intake, sender, reporter), or one Lambda that routes many HTTP paths. Either way, the patterns in this lesson apply.` },

    { kind: 'metaphor', title: 'A taxi rank',
      body: `Think of execution environments as **taxis at a rank**.

        When a passenger (an event) arrives and a taxi is waiting, off it goes at once. If none is free, a new taxi has to be fetched and warmed up first: that delay is a **cold start**. Each taxi carries one fare at a time, and after dropping off it returns to the rank and may get the next fare, still warm.

        Whatever you load into the taxi before the first fare (clients, config) stays for the next fares too. That’s why setup goes in \`main\`, not the handler.

        Where the metaphor stops: taxis keep their passengers’ luggage separate. A Lambda environment keeps global variables between events, so never store per-request data there.` },

    { kind: 'code', title: 'main: set up once, then start',
      body: 'Everything expensive happens here, once per execution environment. Tap the lines.',
      code: { lang: 'go', src: `
        func main() {
            cfg, err := config.Load(os.Getenv)
            if err != nil {
                log.Fatalf("config: %v", err)
            }
            awsCfg, err := awsconfig.LoadDefaultConfig(context.Background())
            if err != nil {
                log.Fatalf("aws config: %v", err)
            }
            h := handler.New(dynamodb.NewFromConfig(awsCfg), cfg)
            lambda.Start(h.Handle)
        }` },
      notes: {
        2: 'Settings from environment variables, checked at start-up. A missing setting fails loudly here, not on the first event.',
        6: 'Credentials come from the Lambda’s **IAM role** automatically. No keys in code or config.',
        10: 'Clients are created **once** and reused for every event the environment handles.',
        11: 'Hands control to the Lambda runtime, which calls `h.Handle` for each event.'
      } },

    { kind: 'code', title: 'An SQS handler that reports partial failures',
      body: 'With batches of messages, report only the ones that failed so the others aren’t retried. Tap the lines.',
      code: { lang: 'go', src: `
        func (h *Handler) Handle(
            ctx context.Context, ev events.SQSEvent,
        ) (events.SQSEventResponse, error) {
            var resp events.SQSEventResponse
            for _, msg := range ev.Records {
                if err := h.process(ctx, msg); err != nil {
                    slog.ErrorContext(ctx, "process message", "messageId", msg.MessageId, "err", err)
                    resp.BatchItemFailures = append(resp.BatchItemFailures,
                        events.SQSBatchItemFailure{ItemIdentifier: msg.MessageId})
                }
            }
            return resp, nil
        }` },
      notes: {
        1: 'The handler receives a **batch** of messages and returns which ones failed.',
        6: '`process` must be idempotent: the same message may arrive again.',
        7: 'Log the message ID, not the message body, which may contain personal data.',
        9: 'Only this message goes back on the queue. This needs **ReportBatchItemFailures** turned on in the event source mapping.',
        12: 'Returning an error here instead would make the **whole batch** retry, including messages that worked.'
      } },

    { kind: 'compare', title: 'Triggers and their Go event types',
      body: 'The `aws-lambda-go/events` package has a type for each trigger. What you return, and how retries work, depends on the trigger.',
      cols: ['Go type', 'If the handler fails'],
      rows: [
        ['API Gateway (HTTP API)', 'events.APIGatewayV2HTTPRequest', 'The caller gets an error straight away'],
        ['SQS queue', 'events.SQSEvent', 'Messages return after the visibility timeout, then go to the DLQ'],
        ['EventBridge rule or schedule', 'events.CloudWatchEvent', 'Retried a couple of times, then a DLQ or destination if set'],
        ['S3 upload', 'events.S3Event', 'Asynchronous: retried, then a DLQ if configured'],
        ['Kinesis stream', 'events.KinesisEvent', 'The shard retries the batch until it succeeds or expires']
      ] },

    { kind: 'concept', title: 'Timeouts, retries and idempotency',
      body: `Every Lambda has a **timeout** (up to 15 minutes). When it is reached, the invocation is killed mid-flight, possibly halfway through your work.

        Retries then depend on the trigger. SQS makes the message visible again after the **visibility timeout**, so AWS recommends a visibility timeout of at least **six times** the function timeout. After the queue’s **maxReceiveCount**, the message moves to the DLQ.

        Put together, this means **any message can be processed more than once**. So every handler must be **idempotent**: running it twice has the same effect as running it once. The tools: conditional writes, "already done?" checks keyed by a stable ID, and claiming work before irreversible actions like sending an email.` },

    { kind: 'concept', title: 'Building and deploying a Go Lambda',
      body: `Go Lambdas run on Amazon Linux using the **provided** runtime (for example \`provided.al2023\`). The old \`go1.x\` runtime is retired. You build a Linux binary named **bootstrap**:

        \`GOOS=linux GOARCH=arm64 go build -tags lambda.norpc -o bootstrap ./cmd/sender\`

        Zip it, and the infrastructure code (Terraform, CDK or Serverless) defines everything else: the function, its **environment variables**, its **IAM role** (what it may touch), its **triggers** and alarms. In practice your Makefile or CI pipeline does all of this; you mostly need to know where each piece is defined when something is misconfigured.` },

    { kind: 'pitfall', title: 'Classic Lambda mistakes',
      body: `- **Clients created inside the handler**: slower, and can exhaust connections. Create them in \`main\`.
        - **Ignoring the context**: \`ctx\` carries the deadline. Pass it to every SDK and HTTP call.
        - **Failing the whole batch** for one bad message.
        - **Per-request data in globals**: it leaks into the next event in the same environment.
        - **Logging whole events**: they often contain personal data.
        - **A visibility timeout shorter than the function timeout**: messages get processed twice in parallel.
        - **Forgetting ReportBatchItemFailures** in the event source mapping, so partial failures are ignored.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`aws-lambda-go SQSEventResponse BatchItemFailures\`
        - \`lambda partial batch response sqs\`
        - \`go lambda provided.al2023 bootstrap build\`
        - \`sqs visibility timeout lambda function timeout\`
        - \`lambda idempotency patterns\`

        Read: the Lambda Developer Guide sections on Go and on using Lambda with SQS, and the \`aws-lambda-go\` events package on pkg.go.dev.` }
  ],

  activities: [
    { type: 'match', after: 4, prompt: 'Match each trigger to its Go event type.',
      pairs: [['SQS queue', 'events.SQSEvent'], ['HTTP API', 'events.APIGatewayV2HTTPRequest'], ['EventBridge schedule', 'events.CloudWatchEvent'], ['S3 upload', 'events.S3Event']] },

    { type: 'bucket', after: 3, prompt: 'Where should this happen?', buckets: ['Once, in main', 'Every event, in the handler'],
      items: [['Load and check configuration', 0], ['Create the DynamoDB client', 0], ['Load AWS credentials from the role', 0], ['Read the message body', 1], ['Check whether this message was already processed', 1], ['Write the follow-up record', 1]],
      explain: 'Expensive, shared setup happens once per environment in main. Work about a specific event happens in the handler.' },

    { type: 'mcq', q: 'An SQS handler returns an error because 1 message in a batch of 10 failed. What happens?',
      options: ['All 10 messages are retried', 'Only the failed message is retried', 'The failed message is deleted', 'Nothing: SQS ignores handler errors'],
      answer: 0,
      why: [null, 'That only happens if you report it with BatchItemFailures and return no error.', 'Failed messages aren’t deleted; they come back, then move to the DLQ.', 'SQS uses the result to decide what to retry.'],
      explain: 'An error from the handler fails the whole batch, so the nine successful messages are processed again. Report failures per message with BatchItemFailures instead.' },

    { type: 'spot', prompt: 'This handler works, but a reviewer flags one line. Tap it.',
      code: { lang: 'go', src: `
        func (h *Handler) Handle(
            ctx context.Context, ev events.SQSEvent,
        ) (events.SQSEventResponse, error) {
            awsCfg, _ := awsconfig.LoadDefaultConfig(ctx)
            db := dynamodb.NewFromConfig(awsCfg)
            var resp events.SQSEventResponse
            for _, msg := range ev.Records {
                if err := process(ctx, db, msg); err != nil {
                    resp.BatchItemFailures = append(resp.BatchItemFailures,
                        events.SQSBatchItemFailure{ItemIdentifier: msg.MessageId})
                }
            }
            return resp, nil
        }` },
      lines: [4],
      explain: 'Loading config and creating clients on every invocation is slow and wasteful, and the ignored error hides credential problems. Do it once in main and pass the client in.' },

    { type: 'tf', statement: 'On the provided Lambda runtimes, a Go function’s executable must be named bootstrap.', answer: true,
      explain: 'True. The provided runtimes look for an executable called `bootstrap`. That is why build commands use `-o bootstrap`.' },

    { type: 'cloze', prompt: 'Complete the partial failure report.', code: true, lang: 'go',
      text: 'resp.BatchItemFailures = append(resp.{{BatchItemFailures}},\n    events.SQSBatchItemFailure{ItemIdentifier: msg.{{MessageId}}})',
      distractors: ['Records', 'Body', 'ReceiptHandle'],
      explain: 'Each failure names the message by its MessageId, and needs ReportBatchItemFailures enabled on the event source mapping.' },

    { type: 'estimate', q: 'A sender Lambda has a 30-second timeout. Following AWS’s guidance, what visibility timeout should its SQS queue have, at least?', answer: 180, unit: 'seconds', min: 10, max: 2000, tolerance: 1.3,
      explain: 'AWS recommends at least six times the function timeout: 6 × 30 = 180 seconds. Shorter, and a slow message can be picked up again while the first attempt is still running.' },

    { type: 'scenario', title: 'The sender is slow', intro: 'The morning sender Lambda handles 2,000 invitations and has started timing out halfway through.',
      meters: { Reliability: 40, 'Patients emailed': 50 },
      steps: [
        { text: 'What is the first thing to check?',
          choices: [
            { label: 'Logs and traces: which call is slow?', feedback: 'Measure first. It might be the email provider, the profile lookup or the table.', score: 2, effects: { Reliability: 20 } },
            { label: 'Raise the timeout to 15 minutes', feedback: 'It might hide the problem today and fail worse next month.', score: 1, effects: { 'Patients emailed': 10 } }
          ] },
        { text: 'Each invitation takes about 400 ms, mostly the profile lookup. What design change helps most?',
          choices: [
            { label: 'Put each invitation on a queue and let many Lambdas send in parallel', feedback: 'Yes: the schedule only enqueues work, and a worker Lambda scales out. Each send is small, retried on its own, and idempotent.', score: 2, effects: { Reliability: 25, 'Patients emailed': 25 } },
            { label: 'Start goroutines for all 2,000 in one invocation', feedback: 'It may be faster, but one crash loses track of everything and you can overwhelm the profile service.', score: 1, effects: { 'Patients emailed': 10 } },
            { label: 'Send fewer invitations', feedback: 'Patients who are eligible would miss out.', score: 0, effects: { 'Patients emailed': -20 } }
          ] }
      ],
      outro: 'When one Lambda does too much, split it: schedule enqueues, workers process, each step small and retryable.' }
  ],

  flashcards: [
    { q: 'What goes in main and what goes in the handler?', a: 'main: config, credentials and clients, once. Handler: work for each event.' },
    { q: 'How do you retry only the failed messages in an SQS batch?', a: 'Return them in BatchItemFailures (with ReportBatchItemFailures enabled) and return no error.' },
    { q: 'What must a Go binary be called on provided runtimes?', a: 'bootstrap.' },
    { q: 'Recommended SQS visibility timeout for a Lambda consumer?', a: 'At least six times the function’s timeout.' },
    { q: 'Why must handlers be idempotent?', a: 'Timeouts and retries mean the same event can be processed more than once.' }
  ],

  glossary: [
    { term: 'Execution environment', def: 'An isolated runtime AWS starts to run a Lambda function, reused for later events until it is shut down.' },
    { term: 'Cold start', def: 'The delay when AWS has to start a new execution environment before handling an event.' },
    { term: 'Partial batch response', aka: ['BatchItemFailures'], def: 'A Lambda response listing which messages in an SQS batch failed, so only those are retried.' },
    { term: 'Event source mapping', def: 'The Lambda configuration that polls a queue or stream and passes batches of records to a function.' },
    { term: 'bootstrap binary', def: 'The executable a Go Lambda must provide on the provided runtimes.' },
    { term: 'maxReceiveCount', def: 'How many times SQS delivers a message before moving it to the dead-letter queue.' }
  ],

  takeaways: [
    'main sets up once; the handler handles one event or batch.',
    'Report failed SQS messages individually; never fail a whole batch for one message.',
    'Pass ctx everywhere, keep visibility timeouts at least six times the function timeout.',
    'Assume every event can arrive twice, and make handlers idempotent.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('pb-prod-debugging', {
  eli5: 'Debugging a pipeline in production is following one thread: pick one failing example, follow its ID through the logs, check the dead-letter queue and the table, then fix, replay and tell people.',

  cards: [
    { kind: 'concept', title: 'Follow one thread',
      body: `It’s 09:10. A pharmacist messages: *"No worklist this morning."* Five services and three Lambdas are involved. Where do you even start?

        Experienced developers don’t read every log. They **pick one concrete example**, such as one patient who should be on the list, and follow it through the system using an **ID**. Every log line, message and table item that mentions that ID is a clue.

        This works only if services log with consistent IDs: a **correlation ID** or request ID passed along with every call and message, plus business IDs like the follow-up ID. If your team’s logs lack them, adding them is a valuable change.` },

    { kind: 'metaphor', title: 'A parcel tracking number',
      body: `Tracking a lost parcel doesn’t mean searching every van in the country. You type the **tracking number** and see every depot it passed through, with times.

        A correlation ID is that tracking number for a request or event. Search the logs for it and you see each service that touched it, in order, and the last place it was seen. The fault is usually just after that.

        Where the metaphor stops: parcels don’t multiply. Retries mean one ID can appear several times, so look at *every* attempt, not just the first.` },

    { kind: 'code', title: 'CloudWatch Logs Insights queries',
      body: 'Logs Insights searches your Lambdas’ logs with a small query language. Structured JSON logs make these queries easy. Tap the lines.',
      code: { lang: 'text', src: `
        fields @timestamp, level, msg, followupId, err
        | filter followupId = "fu_92c1"
        | sort @timestamp asc
        | limit 100

        fields @timestamp, msg, err
        | filter level = "ERROR"
        | stats count(*) as n by msg
        | sort n desc` },
      notes: {
        1: 'Choose the fields to show. With JSON logs, every key becomes a field you can query.',
        2: 'Follow one thread: every line about this follow-up, across all the log groups you selected.',
        3: 'Oldest first, so you read the story in order.',
        6: 'A second query: what kinds of errors happened, and how often?',
        8: 'Group identical messages and count them. One error with 300 occurrences is your main suspect.'
      } },

    { kind: 'steps', title: 'The routine for a broken pipeline',
      body: 'Follow these in order, and write each finding in the incident channel or ticket as you go.',
      steps: [
        { title: 'What changed?', body: 'Deploys, config changes, new traffic, a provider incident. Most outages follow a change.' },
        { title: 'Pick one example', body: 'One patient, one message ID or one follow-up that should have worked.' },
        { title: 'Follow its ID', body: 'Logs Insights across the Lambdas involved. Where was it last seen?' },
        { title: 'Check the DLQ', body: 'Are messages piling up? Read a few: what do they have in common?' },
        { title: 'Inspect the data', body: 'Look at the item in DynamoDB. Is a field missing or in an unexpected state?' },
        { title: 'Reproduce safely', body: 'Run the handler with the same event in a test or in dev, not against production data.' },
        { title: 'Fix, then replay', body: 'Deploy the fix, then redrive the DLQ or replay the events. Confirm with the logs.' }
      ] },

    { kind: 'compare', title: 'Errors you will meet, and what they usually mean',
      body: 'The error text usually tells you which layer to look at.',
      cols: ['Usually means', 'Look at'],
      rows: [
        ['AccessDeniedException', 'The Lambda’s role lacks a permission', 'The IAM policy in the infrastructure code'],
        ['ResourceNotFoundException', 'Wrong table, queue or environment name', 'Environment variables and config'],
        ['Task timed out after 30.00 seconds', 'A slow dependency or too much work', 'Traces; which call is slow'],
        ['ConditionalCheckFailedException', 'A duplicate or lost race (often fine)', 'Whether the code treats it as success'],
        ['ThrottlingException', 'Too many requests too fast', 'Retries with backoff, concurrency limits'],
        ['Report arrives an hour late', 'Schedule written in UTC', 'The cron expression and the time of year']
      ] },

    { kind: 'concept', title: 'Reading and redriving a dead-letter queue',
      body: `A filling DLQ means messages failed repeatedly. The order of operations matters:

        1. **Read** a few messages (in the console, or \`aws sqs receive-message\`) and find what they have in common.
        2. **Find the cause** in the logs using their IDs.
        3. **Fix and deploy.**
        4. **Redrive**: move the messages back to the source queue (the console’s "Start DLQ redrive", or the \`StartMessageMoveTask\` API).
        5. **Watch** the logs and the DLQ count to confirm they processed.

        Redriving before fixing just refills the DLQ. Redriving is only safe because your handlers are **idempotent**: some of those messages may have partly succeeded the first time.` },

    { kind: 'pitfall', title: 'Debugging without making it worse',
      body: `Production holds real patients’ data. When debugging:

        - Use **read-only** access and the least access you need. Follow your team’s break-glass process for anything more.
        - **Never copy patient data** to your laptop, a ticket or Slack. Share IDs, not names or medicines.
        - **Don’t change data by hand** without a reviewed script and a second person.
        - **Reproduce in dev or UAT** with test data.
        - Communicate early: a short update ("investigating missing worklist, next update 09:45") beats silence.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`cloudwatch logs insights query examples json\`
        - \`sqs dlq redrive console StartMessageMoveTask\`
        - \`lambda AccessDeniedException iam role troubleshooting\`
        - \`lambda task timed out troubleshooting\`
        - \`correlation id logging microservices go\`

        Read: the CloudWatch Logs Insights query syntax page, the SQS guide on DLQ redrive, and your team’s runbooks.` }
  ],

  activities: [
    { type: 'order', after: 3, prompt: 'Put the routine for a broken pipeline in order.',
      items: ['Ask what changed', 'Pick one failing example', 'Follow its ID through the logs', 'Check the DLQ and the data', 'Reproduce safely in a test or dev', 'Fix, deploy, then replay'],
      explain: 'Start from changes and one example, follow the thread, confirm with the DLQ and data, reproduce safely, and only replay after the fix.' },

    { type: 'match', after: 4, prompt: 'Match each error to where you should look.',
      pairs: [['AccessDeniedException', 'The Lambda’s IAM policy'], ['ResourceNotFoundException', 'Table and queue names in config'], ['Task timed out', 'Traces of the slow call'], ['ConditionalCheckFailedException', 'Whether duplicates are handled as success']] },

    { type: 'mcq', after: 5, q: 'The intake DLQ has 340 messages since 02:00. What do you do first?',
      options: ['Read some messages and find the cause', 'Redrive them all to the source queue', 'Purge the DLQ to clear the alarm', 'Raise maxReceiveCount to 50'],
      answer: 0,
      why: [null, 'Without a fix, they will fail again and come straight back.', 'Purging deletes them: those patients would never be invited.', 'More retries of a failing message won’t make it succeed.'],
      explain: 'Find out why they failed, fix it, then redrive. Redriving or purging first either wastes effort or loses work.' },

    { type: 'cloze', prompt: 'Complete the Logs Insights query that counts error messages.',
      text: 'fields @timestamp, msg\n| {{filter}} level = "ERROR"\n| {{stats}} count(*) as n by msg\n| {{sort}} n desc',
      distractors: ['where', 'group', 'order'],
      explain: '`filter` narrows the lines, `stats … by` groups and counts, `sort` orders the result. (`where`, `group` and `order` are SQL words, not Logs Insights commands.)' },

    { type: 'tf', statement: 'Redriving a DLQ before fixing the cause usually just refills the DLQ.', answer: true,
      explain: 'True. The same messages hit the same bug and fail again. Fix first, then redrive.' },

    { type: 'tf', statement: 'Pasting a patient’s name and medicines into the incident channel is fine because it’s an internal tool.', answer: false,
      explain: 'False. Internal tools are still copies of health data that many people can see and that are hard to delete. Share IDs; look up details only where you are allowed to.' },

    { type: 'short', q: 'What do we call an ID passed along with every call and message so you can follow one request across services?', accept: ['correlation id', 'correlation-id', 'request id', 'trace id'],
      explain: 'A correlation ID (often called a request ID or trace ID) lets you search every service’s logs for the same thread.' },

    { type: 'scenario', title: '09:10: "No worklist this morning"', intro: 'Pharmacists say this morning’s opt-in report never arrived. Yesterday’s did.',
      meters: { Diagnosis: 20, 'Team confidence': 50 },
      steps: [
        { text: 'What is your first question?',
          choices: [
            { label: '"What changed since yesterday?"', feedback: 'The best first question. A deploy went out at 17:00 yesterday.', score: 2, effects: { Diagnosis: 20 } },
            { label: '"Is S3 down?"', feedback: 'Possible, but a change on your side is far more likely.', score: 1, effects: { Diagnosis: 5 } }
          ] },
        { text: 'The reporter’s logs show "AccessDeniedException: s3:PutObject" since that deploy.',
          choices: [
            { label: 'Check what the deploy changed in the reporter’s IAM policy', feedback: 'Yes: the new bucket path isn’t covered by the policy. A small infrastructure fix.', score: 2, effects: { Diagnosis: 30, 'Team confidence': 15 } },
            { label: 'Give the reporter s3:* on every bucket', feedback: 'It would work, and it would let a bug or attacker touch every bucket. Least privilege matters.', score: 0, effects: { 'Team confidence': -20 } }
          ] },
        { text: 'The fix is deployed. What now?',
          choices: [
            { label: 'Rerun today’s report, confirm it arrived, post an update', feedback: 'Close the loop: verify and tell people.', score: 2, effects: { 'Team confidence': 25 } },
            { label: 'Move on: tomorrow’s run will work', feedback: 'Today’s patients would wait a day for their calls.', score: 0, effects: { 'Team confidence': -15 } }
          ] }
      ],
      outro: 'What changed, follow the evidence, fix with least privilege, then verify and communicate.' }
  ],

  flashcards: [
    { q: 'First question in almost any production incident?', a: 'What changed? Deploys, config, traffic, providers.' },
    { q: 'What makes following a request across services possible?', a: 'A correlation ID logged by every service it passes through.' },
    { q: 'DLQ order of operations?', a: 'Read, find the cause, fix and deploy, redrive, watch.' },
    { q: 'AccessDeniedException in a Lambda usually means…', a: 'Its IAM role lacks a permission. Check the policy in the infrastructure code.' },
    { q: 'What do you share in an incident channel?', a: 'IDs and findings, never patient names or medicines.' }
  ],

  glossary: [
    { term: 'Correlation ID', aka: ['request ID'], def: 'An ID passed with every call and message for one request, so its logs can be found across services.' },
    { term: 'CloudWatch Logs Insights', aka: ['Logs Insights'], def: 'An AWS tool for querying log groups with a small query language.' },
    { term: 'DLQ redrive', aka: ['redrive'], def: 'Moving messages from a dead-letter queue back to their source queue to be processed again.' },
    { term: 'AccessDeniedException', def: 'An AWS error meaning the caller’s identity, such as a Lambda’s role, lacks permission for the action.' },
    { term: 'Break-glass access', def: 'An emergency process for temporary extra access to production, logged and reviewed afterwards.' },
    { term: 'Structured logging', def: 'Writing log lines as key-value data, such as JSON, so they can be searched by field.' }
  ],

  takeaways: [
    'Ask what changed, then follow one example’s ID through the logs.',
    'Logs Insights: fields, filter, stats, sort — easy with structured JSON logs.',
    'DLQs: read, find the cause, fix, then redrive. Never purge working data.',
    'Debug with least access, share IDs not patient details, and keep people updated.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('pb-data-safety', {
  eli5: 'Patient data needs more care than most app data. Send IDs, not details; never log codes, tokens or contact details; store reports somewhere access can expire; and give each function only the permissions it needs.',

  cards: [
    { kind: 'concept', title: 'Why health data changes the rules',
      body: `On a shopping app, a leaked order history is embarrassing. On a pharmacy app, it can reveal that someone has diabetes, HIV or depression. That is why UK data protection law treats health data as **special category data**, and why a health company’s security reviews are strict.

        For a backend developer, this turns into a handful of habits:

        - collect and pass around **as little as possible**
        - keep personal details in **one place** and fetch them when needed
        - keep them **out of logs, events, errors and analytics**
        - control **who can read** stored data, for how long, and log access

        None of these are hard. They just have to be automatic.` },

    { kind: 'metaphor', title: 'Postcards and sealed envelopes',
      body: `Think of events, logs and queue messages as **postcards**: anyone who handles them along the way can read them.

        You wouldn’t write someone’s diagnosis on a postcard. You would write a **reference number** on it, and keep the details in a **sealed envelope** that only the right people can open.

        So events say "patient pat_4410, follow-up fu_92c1", and the service that needs an email address asks the customer profile service for it, over an authenticated call, at the moment it needs it.

        Where the metaphor stops: a postcard is gone once delivered. Logs are kept for months and copied into other tools, so a leak there lasts.` },

    { kind: 'code', title: 'Logging: enough to debug, nothing to leak',
      body: 'Both lines help with debugging. Only one is safe. Tap the lines.',
      code: { lang: 'go', src: `
        // Bad: personal and health data in the logs
        slog.Info("sending invite", "email", c.Email, "medicines", names)

        // Good: IDs and counts are enough to debug
        slog.Info("sending invite",
            "followupId", f.ID,
            "patientId", f.PatientID,
            "medicineCount", len(names))` },
      notes: {
        2: 'An email address plus medicine names is identifiable health data, now copied into every log tool and kept for months.',
        6: 'The follow-up ID is enough to find everything else, by someone with the right access.',
        7: 'An internal patient ID isn’t a name or contact detail, and it lets you follow the thread.',
        8: 'Counts and states tell you what happened without saying what the medicines were.'
      } },

    { kind: 'code', title: 'A one-time token, done properly',
      body: 'Random bytes from a secure source, URL-safe text for the link, and only a hash in the database. Tap the lines.',
      code: { lang: 'go', src: `
        func NewLinkToken() (raw, hash string, err error) {
            b := make([]byte, 32)
            if _, err := rand.Read(b); err != nil {
                return "", "", fmt.Errorf("read random: %w", err)
            }
            raw = base64.RawURLEncoding.EncodeToString(b)
            sum := sha256.Sum256([]byte(raw))
            return raw, hex.EncodeToString(sum[:]), nil
        }` },
      notes: {
        2: '32 bytes is 256 bits: far beyond guessing.',
        3: '`rand` here is **crypto/rand**, the operating system’s secure random source. Never `math/rand` for anything that grants access.',
        6: 'URL-safe base64 with no padding, so it fits cleanly in a link.',
        7: 'Store only this hash. A plain SHA-256 is fine for long random tokens. Short codes like a 6-digit OTP need more: an HMAC with a secret key plus a strict attempt limit, because there are only a million possibilities.'
      } },

    { kind: 'steps', title: 'Data minimisation, step by step',
      body: 'Apply these whenever you design a feature that touches patient data.',
      steps: [
        { title: 'Events carry IDs', body: 'No names, emails, phone numbers or medicine names in events or queue messages.' },
        { title: 'Fetch details when needed', body: 'Ask the system of record at the moment of use, instead of copying details into your tables.' },
        { title: 'Reports carry only what’s needed', body: 'A pharmacist’s worklist needs a phone number; it doesn’t need a home address.' },
        { title: 'Delete when done', body: 'TTL on challenges and tokens; lifecycle rules on report buckets.' },
        { title: 'Least access', body: 'Each Lambda’s role can touch only its own table, bucket and secrets.' }
      ] },

    { kind: 'code', title: 'Least privilege, in an IAM policy',
      body: 'The reporter Lambda only needs to read the follow-up table and write today’s report. This policy allows exactly that. Tap the lines.',
      code: { lang: 'json', src: `
        {
          "Version": "2012-10-17",
          "Statement": [
            {
              "Effect": "Allow",
              "Action": ["dynamodb:Query"],
              "Resource": "arn:aws:dynamodb:eu-west-2:123456789012:table/followup-prod"
            },
            {
              "Effect": "Allow",
              "Action": ["s3:PutObject"],
              "Resource": "arn:aws:s3:::followup-reports-prod/*"
            }
          ]
        }` },
      notes: {
        6: 'Only `Query`: no deletes, no scans, no writes to the table.',
        7: 'One specific table in one account and region. Never `*` for resources that hold patient data.',
        11: 'It can add report files but not read or delete them. Reading happens through presigned links or a portal.',
        12: 'Only objects in this bucket. A bug in this Lambda can’t touch any other bucket.'
      } },

    { kind: 'pitfall', title: 'Places personal data leaks to',
      body: `Data rarely leaks through the database. It leaks through the edges:

        - **logs** and error messages (\`err.Error()\` including a request body)
        - **analytics events** and session replays
        - **crash reports** from the app
        - **URLs**: query strings end up in access logs, so never put emails or names in them
        - **tickets, Slack and screenshots** while debugging
        - **email attachments** that get forwarded

        A quick check before every PR: "If this log line, event or URL leaked, what would someone learn about a patient?"` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`UK GDPR special category data health\`
        - \`OWASP logging cheat sheet sensitive data\`
        - \`go crypto/rand token generation\`
        - \`IAM least privilege policy examples dynamodb s3\`
        - \`s3 block public access encryption lifecycle\`

        Read: the ICO’s guidance on special category data, the OWASP Logging Cheat Sheet, and the \`crypto/rand\` package docs on pkg.go.dev.` }
  ],

  activities: [
    { type: 'bucket', after: 2, prompt: 'Is it OK to put this in a log line?', buckets: ['OK to log', 'Never log'],
      items: [['A follow-up ID', 0], ['An internal patient ID', 0], ['The number of medicines in a delivery', 0], ['A patient’s email address', 1], ['A one-time code or link token', 1], ['A list of medicine names for a patient', 1]],
      explain: 'Internal IDs and counts let you debug without revealing anything about a person. Contact details, secrets and health details never belong in logs.' },

    { type: 'spot', after: 3, prompt: 'Tap the line that would leak data.',
      code: { lang: 'go', src: `
        func (h *Handler) process(ctx context.Context, msg events.SQSMessage) error {
            var ev DeliveredEvent
            if err := json.Unmarshal([]byte(msg.Body), &ev); err != nil {
                return fmt.Errorf("decode message %s: %w", msg.MessageId, err)
            }
            slog.InfoContext(ctx, "processing delivery", "event", msg.Body)
            return h.svc.Evaluate(ctx, ev)
        }` },
      lines: [6],
      explain: 'Logging the whole message body copies everything in it into the logs, possibly including medicine codes and any personal data added later. Log the message ID and a few chosen fields instead.' },

    { type: 'mcq', after: 3, q: 'Why does a 6-digit one-time code need an attempt limit, even when it is stored as a hash?',
      options: ['There are only a million codes, so guessing is feasible', 'Hashes of short codes take too long to compute', 'Six-digit codes can’t be stored as text', 'The email provider requires a limit'],
      answer: 0,
      why: [null, 'Hashing is fast. Speed isn’t the problem; the small number of possibilities is.', 'They can be stored fine. The issue is guessing.', 'It’s our security requirement, not the provider’s.'],
      explain: 'A million possibilities can be tried quickly. A strict attempt limit (enforced atomically), expiry and an HMAC with a secret key together make guessing impractical.' },

    { type: 'tf', statement: 'DynamoDB TTL deletes an expired item at the exact second it expires.', answer: false,
      explain: 'False. TTL deletion happens in the background and can take up to a few days. Code must still check `expires_at` itself and treat expired items as gone.' },

    { type: 'short', q: 'Which Go package should generate tokens that grant access?', accept: ['crypto/rand', 'crypto rand'],
      explain: '`crypto/rand` reads from the operating system’s secure random source. `math/rand` is predictable and must never be used for tokens, codes or keys.' },

    { type: 'order', prompt: 'You discover patient emails have been logged for a week. Put the response in order.',
      items: ['Tell your lead and follow the incident process', 'Stop the logging with a fix', 'Work out where the logs went and who can see them', 'Delete or restrict the affected logs as agreed', 'Write up what happened and how to prevent it'],
      explain: 'Raise it straight away (there may be reporting duties), stop it, understand the spread, clean up as agreed, then learn from it. Never quietly delete things on your own.' },

    { type: 'match', prompt: 'Match each safeguard to the risk it reduces.',
      pairs: [['Presigned link with short expiry', 'A report being accessed long after it’s needed'], ['IAM policy scoped to one table', 'A bug touching other data'], ['IDs instead of details in events', 'Personal data spreading to every listener'], ['Attempt limit on codes', 'Guessing a 6-digit code']] },

    { type: 'scenario', title: '"Can you just email us the CSV?"', intro: 'The pharmacy team lead finds the presigned links annoying and asks you to email the daily worklist as an attachment instead.',
      meters: { 'Data safety': 60, Relationship: 50 },
      steps: [
        { text: 'How do you respond?',
          choices: [
            { label: 'Explain the risk kindly and ask what makes the links annoying', feedback: 'Great: you protect patients and treat their frustration as a real problem to solve.', score: 2, effects: { 'Data safety': 10, Relationship: 15 } },
            { label: 'Agree: they’re the users', feedback: 'Health data in email can be forwarded and never revoked. This needs a proper decision, not a quick yes.', score: 0, effects: { 'Data safety': -30 } },
            { label: 'Refuse: security says no', feedback: 'Safe, but it leaves them stuck and annoyed.', score: 1, effects: { Relationship: -15 } }
          ] },
        { text: 'It turns out the links expire before they start work at 09:00.',
          choices: [
            { label: 'Propose a later send time or an internal portal behind sign-in', feedback: 'Solves the real problem without weakening data safety.', score: 2, effects: { Relationship: 20, 'Data safety': 10 } },
            { label: 'Make links last a month', feedback: 'Long-lived links are nearly as risky as attachments.', score: 0, effects: { 'Data safety': -20 } }
          ] }
      ],
      outro: 'Safety and usability aren’t opposites. Find the real problem behind a risky request, then solve it safely.' }
  ],

  flashcards: [
    { q: 'Why is health data treated specially?', a: 'It is special category data under UK law; leaks can reveal conditions and cause real harm.' },
    { q: 'What goes in events and logs instead of personal details?', a: 'Internal IDs and counts.' },
    { q: 'How should a one-time link token be generated and stored?', a: '32 random bytes from crypto/rand, base64url in the link, only a hash stored.' },
    { q: 'Does TTL delete items instantly?', a: 'No, it can take days. Check expires_at in code.' },
    { q: 'What is least privilege?', a: 'Giving each function only the exact actions and resources it needs.' }
  ],

  glossary: [
    { term: 'UK GDPR', aka: ['GDPR', 'data protection law'], def: 'The UK’s main data protection law, with the Data Protection Act 2018: rules on collecting, using and protecting personal data.' },
    { term: 'Personally identifiable information', aka: ['PII', 'personal data'], def: 'Information that identifies a person directly or indirectly, such as a name, email address or patient ID linked to them.' },
    { term: 'Data minimisation', def: 'Collecting, passing and keeping only the personal data a feature actually needs.' },
    { term: 'Least privilege', def: 'Giving each identity, such as a Lambda’s role, only the permissions it needs and nothing more.' },
    { term: 'crypto/rand', def: 'Go’s package for cryptographically secure random numbers, used for tokens, codes and keys.' },
    { term: 'HMAC', def: 'A hash combined with a secret key, so only someone with the key can create or check the value.' },
    { term: 'Lifecycle rule (S3)', def: 'An S3 setting that moves or deletes objects automatically after a set time.' },
    { term: 'Personal data leak', aka: ['data breach'], def: 'Personal data reaching people or systems that shouldn’t have it, which may have to be reported.' }
  ],

  takeaways: [
    'Health data is special category data: minimise it everywhere.',
    'Events and logs carry IDs and counts, never contact details, codes or medicine names.',
    'Tokens come from crypto/rand and are stored hashed; short codes also need attempt limits.',
    'Scope every IAM role tightly, expire access to reports, and raise leaks immediately.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.boss('pb-pipelines', {
  title: 'The 09:00 Pager',
  intro: 'Events, queues, Lambdas, schedules and patient data. Show you can build a pipeline, keep it safe and fix it when it breaks.',
  questions: [
    { type: 'mcq', q: 'What stops a duplicate order.delivered event creating a second invitation?',
      options: ['A conditional write keyed on the patient', 'SQS guarantees exactly-once delivery', 'The schedule runs only once a day', 'The email provider deduplicates emails'],
      answer: 0,
      explain: 'Standard queues deliver at least once. A conditional write lets the database reject the duplicate.' },

    { type: 'tf', statement: 'Returning an error from an SQS handler retries only the message that failed.', answer: false,
      explain: 'False. It fails the whole batch. Use BatchItemFailures to report individual messages.' },

    { type: 'tf', statement: 'Code must still check expires_at even when DynamoDB TTL is enabled.', answer: true,
      explain: 'True. TTL deletes in the background and can take days.' },

    { type: 'tf', statement: 'Redriving a DLQ should come after the cause has been fixed.', answer: true,
      explain: 'True. Otherwise the messages fail again and return to the DLQ.' },

    { type: 'order', prompt: 'Order the routine for a broken pipeline.',
      items: ['Ask what changed', 'Pick one failing example', 'Follow its ID through the logs', 'Fix and deploy', 'Redrive or replay'],
      explain: 'Changes first, one example, follow the thread, fix, then replay.' },

    { type: 'match', prompt: 'Match each trigger to its Go event type.',
      pairs: [['SQS', 'events.SQSEvent'], ['HTTP API', 'events.APIGatewayV2HTTPRequest'], ['EventBridge schedule', 'events.CloudWatchEvent'], ['S3 upload', 'events.S3Event']] },

    { type: 'bucket', prompt: 'Log it or never log it?', buckets: ['OK to log', 'Never log'],
      items: [['Follow-up ID', 0], ['Message ID', 0], ['Patient email', 1], ['One-time token', 1], ['Medicine names for a patient', 1]],
      explain: 'IDs help debugging; contact details, secrets and health details must never reach logs.' },

    { type: 'spot', prompt: 'Tap the line that makes these tokens unsafe.',
      code: { lang: 'go', src: `
        b := make([]byte, 32)
        for i := range b {
            b[i] = byte(mathrand.Intn(256))
        }
        token := base64.RawURLEncoding.EncodeToString(b)` },
      lines: [3],
      explain: '`math/rand` is predictable. Use `crypto/rand`.' },

    { type: 'cloze', prompt: 'Complete the Logs Insights query.',
      text: 'fields @timestamp, msg\n| {{filter}} followupId = "fu_92c1"\n| {{sort}} @timestamp asc',
      distractors: ['where', 'order', 'select'],
      explain: '`filter` narrows to one thread; `sort` orders it.' },

    { type: 'estimate', q: 'A Lambda has a 20-second timeout. What is the minimum recommended SQS visibility timeout, in seconds?', answer: 120, unit: 'seconds', min: 5, max: 2000, tolerance: 1.3,
      explain: 'Six times the function timeout: 6 × 20 = 120 seconds.' },

    { type: 'multi', q: 'Which make a one-time link token safe? Pick all that apply.',
      options: ['Generated with crypto/rand', 'Stored only as a hash', 'Single use via a conditional update', 'The patient ID used as the token', 'An expiry checked in code'],
      answers: [0, 1, 2, 4],
      explain: 'Unguessable, hashed, single use and expiring. A patient ID is guessable and never a secret.' },

    { type: 'short', q: 'Name the S3 feature that gives a time-limited link to one object without AWS credentials.', accept: ['presigned url', 'presigned urls', 'pre-signed url', 'presigned link', 'presigned'],
      explain: 'A presigned URL. Remember it stops working when the signing credentials expire.' }
  ]
});

KS.sheet('pb-pipelines', {
  title: 'Event-Driven Features & Production cheat sheet',
  sections: [
    { title: 'Pipeline shape', md: `Event → **queue (+DLQ)** → processor → **table** → **schedule** → sender → email with **one-time link** → response API → **report in S3** → presigned link.

- Queues deliver **at least once**: every step idempotent.
- "Only once" rules → **conditional writes** (\`attribute_not_exists(pk)\`).
- Claim work before irreversible actions (sending email).
- Schedules on EventBridge rules are **UTC**.` },
    { title: 'Go Lambdas', md: `- \`main\`: config, AWS config, clients **once**, then \`lambda.Start(h.Handle)\`.
- SQS: return \`events.SQSEventResponse\` with **BatchItemFailures**; don’t error the whole batch.
- Pass \`ctx\` everywhere. Log message IDs, not bodies.
- Visibility timeout ≥ **6×** function timeout.
- Build: \`GOOS=linux GOARCH=arm64 go build -tags lambda.norpc -o bootstrap\` on \`provided.al2023\`.` },
    { title: 'Debugging production', md: `1. What changed? 2. One example. 3. Follow its ID. 4. DLQ and data. 5. Reproduce safely. 6. Fix, then replay.

\`\`\`
fields @timestamp, msg, err
| filter followupId = "fu_92c1"
| sort @timestamp asc
\`\`\`
AccessDenied → IAM policy. ResourceNotFound → config. Timed out → traces. ConditionalCheckFailed → often a harmless duplicate.` },
    { title: 'DLQ handling', md: `Read a few → find the cause in logs → **fix and deploy** → redrive (console or \`StartMessageMoveTask\`) → watch.

Never purge working data. Redrive is safe only because handlers are idempotent. Every DLQ needs an **alarm**.` },
    { title: 'Health data safety', md: `- Special category data: **minimise** everywhere.
- Events/logs: **IDs and counts** only.
- Tokens: 32 bytes \`crypto/rand\`, store a hash, single use, expiring. 6-digit codes: HMAC + attempt limit.
- Reports: locked-down S3, encryption, access logs, short presigned links.
- IAM: one table, one bucket, exact actions.
- Leaks: tell your lead, follow the incident process.` }
  ]
});
