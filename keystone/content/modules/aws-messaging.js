/* Module: aws-messaging — SQS, SNS, SES & EventBridge.  Schema: docs/CONTENT_GUIDE.md.  Check with: node tools/validate.mjs aws-messaging */

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('aws-sqs', {
  eli5: 'SQS is a to-do pile run by AWS: one part of your system drops jobs on it, another picks them up when it can, and nothing is lost if a worker crashes halfway.',

  cards: [
    { kind: 'concept', title: 'The ticket full of queue words',
      body: `> **NOTIF-88** Move OTP email/SMS sending off the request path. accounts-auth sends a message to the \`notifications-send\` SQS queue; the notifications Lambda consumes it. Visibility timeout ≥ 6× function timeout. DLQ after 5 receives. Consumer must be idempotent.

        Today, sign-in waits while the email provider answers. If the provider is slow, sign-in is slow; if it is down, sign-in fails.

        **SQS** (Amazon Simple Queue Service) is AWS’s managed [[message queue]]. You met queues in Messaging & Event Streaming; this lesson is the AWS version and its vocabulary: *visibility timeout*, *DLQ*, *FIFO*, *long polling*, *batch item failures*. By the end, every line of NOTIF-88 will make sense.` },

    { kind: 'metaphor', title: 'The ticket rail in a restaurant kitchen',
      body: `Waiters clip order tickets on a rail. A chef **takes** a ticket, and while they cook it nobody else can see it. When the dish goes out, the chef **spikes** the ticket: done, gone.

        If the chef faints mid-omelette, the ticket is not lost. After a while it goes back on the rail and another chef picks it up. Occasionally that means a dish is started twice.

        A ticket that has come back five times (the recipe is impossible) goes to the manager’s tray instead of looping for ever.

        Rail = **queue**. "Nobody else can see it while I cook" = **visibility timeout**. Spike = **delete**. Manager’s tray = **dead-letter queue**.` },

    { kind: 'sequence', title: 'Receive, process, delete',
      body: 'SQS never pushes to you and never deletes on its own: the consumer asks, works, then confirms.',
      actors: ['accounts-auth', 'SQS', 'Consumer'],
      steps: [
        { from: 0, to: 1, label: 'SendMessage {challengeId, channel}', note: 'The producer drops a message and returns to the user immediately.' },
        { from: 2, to: 1, label: 'ReceiveMessage (wait up to 20 s)', note: 'The consumer asks for work. **Long polling** waits for a message instead of returning empty.' },
        { from: 1, to: 2, label: 'message + receipt handle', dashed: true, note: 'The message becomes **invisible** for the visibility timeout. It is not deleted yet.' },
        { at: 2, label: 'send the email', note: 'The consumer does the actual work.' },
        { from: 2, to: 1, label: 'DeleteMessage(receipt handle)', note: 'Only now is the message gone. The **receipt handle** proves you are the one who received it.' },
        { note: 'If the consumer crashes before deleting, the timeout runs out and the message becomes visible again for another try.' }
      ] },

    { kind: 'compare', title: 'Standard vs FIFO queues',
      body: 'You choose the type when you create the queue, and cannot switch later.',
      cols: ['Standard', 'FIFO'],
      rows: [
        ['Order', 'Best effort: usually in order, not guaranteed', 'Strict order within a **message group**'],
        ['Duplicates', '**At least once**: occasional duplicates', 'Deduplicates repeats sent within a short window'],
        ['Throughput', 'Very high', 'Lower limits (check current docs)'],
        ['Name', 'Anything', 'Must end in `.fifo`'],
        ['Use for', 'Emails, thumbnails, most background jobs', 'Steps that must apply in order, per account or order']
      ],
      note: 'FIFO stands for "first in, first out". A message group ID (say, the order id) keeps one order’s messages in sequence while other groups run in parallel.' },

    { kind: 'concept', title: 'At least once means: make it idempotent',
      body: `A standard queue promises [[at-least-once delivery]]: never lost, sometimes delivered twice. A visibility timeout that runs out, a delete that fails, a retry by the producer: all produce repeats.

        So the consumer must be an [[idempotent consumer]]: handling the same message twice must do no extra harm. For NOTIF-88, that means **not sending the same OTP email twice**:

        1. The producer puts an idempotency key in the body, e.g. the challenge id.
        2. The consumer does a DynamoDB \`PutItem\` of \`SENT#<challengeId>\` with \`attribute_not_exists(pk)\` (from the DynamoDB module).
        3. ConditionalCheckFailed? Already sent: delete the message and move on.

        Even FIFO queues cannot protect you from your own code crashing after the email but before the delete.` },

    { kind: 'concept', title: 'Dead-letter queues and redrive',
      body: `Some messages fail every time: a malformed body, a deleted user, a bug. Without a limit, such a [[poison message]] is retried for as long as the queue keeps it.

        A **redrive policy** on the source queue says: after \`maxReceiveCount\` receives (NOTIF-88 says 5), move the message to a **[[dead-letter queue]]** (DLQ), an ordinary queue set aside for failures.

        Then:

        - put a **CloudWatch alarm** on the DLQ’s message count, because a DLQ nobody watches is a bin
        - inspect the messages, fix the bug
        - **redrive** them back to the source queue (the console has a button for this)

        Give the DLQ a long retention period so failures are still there when you get to them.` },

    { kind: 'code', title: 'A long-polling consumer in Go',
      body: 'For a service running in a container. Tap the lines.',
      code: { lang: 'go', src: `
        for ctx.Err() == nil {
            out, err := q.ReceiveMessage(ctx, &sqs.ReceiveMessageInput{
                QueueUrl:            aws.String(queueURL),
                MaxNumberOfMessages: 10,
                WaitTimeSeconds:     20,
            })
            if err != nil {
                slog.Error("receive failed", "err", err)
                time.Sleep(time.Second)
                continue
            }
            for _, m := range out.Messages {
                if err := handle(ctx, aws.ToString(m.Body)); err != nil {
                    slog.Warn("handle failed", "id", aws.ToString(m.MessageId))
                    continue
                }
                if _, err := q.DeleteMessage(ctx, &sqs.DeleteMessageInput{
                    QueueUrl:      aws.String(queueURL),
                    ReceiptHandle: m.ReceiptHandle,
                }); err != nil {
                    slog.Warn("delete failed", "err", err)
                }
            }
        }`,
        notes: {
          1: 'Stops cleanly when the context is cancelled, for graceful shutdown.',
          4: '**Batching**: up to 10 messages per call means fewer requests and a lower bill. `SendMessageBatch` and `DeleteMessageBatch` exist too.',
          5: '**Long polling**: wait up to 20 seconds for messages rather than returning empty at once. Fewer empty responses, less cost.',
          15: 'No delete: the message reappears after the visibility timeout and is retried, up to the redrive limit.',
          17: 'Delete only **after** the work succeeded.'
        } } },

    { kind: 'code', title: 'Lambda consuming SQS, with partial failures',
      body: 'With a Lambda trigger, AWS polls the queue and calls your function with a batch. Your job: report which messages failed.',
      code: { lang: 'go', src: `
        func handler(ctx context.Context, ev events.SQSEvent) (events.SQSEventResponse, error) {
            var resp events.SQSEventResponse
            for _, m := range ev.Records {
                if err := process(ctx, m.Body); err != nil {
                    slog.Warn("message failed", "id", m.MessageId, "err", err)
                    resp.BatchItemFailures = append(resp.BatchItemFailures,
                        events.SQSBatchItemFailure{ItemIdentifier: m.MessageId})
                }
            }
            return resp, nil
        }`,
        notes: {
          1: 'Types from the `aws-lambda-go/events` package. On success, Lambda deletes the messages for you.',
          6: 'A **partial batch response**: only these messages return to the queue. It works only if *ReportBatchItemFailures* is switched on for the trigger.',
          10: 'Returning an error instead would send the **whole batch** back, re-processing the messages that had succeeded.'
        } } },

    { kind: 'pitfall', title: 'A visibility timeout shorter than the work',
      body: `The visibility timeout (default 30 seconds) is how long a received message stays hidden. If processing takes longer, the message **reappears while you are still working on it**, and a second consumer starts the same job. Duplicates, and then more duplicates as the retries pile up.

        Rules of thumb:

        - set it comfortably longer than your slowest normal processing time
        - for a Lambda trigger, AWS recommends at least **six times the function timeout**, which is where NOTIF-88’s "6×" comes from
        - for unusually long jobs, a consumer can extend it for one message with \`ChangeMessageVisibility\`

        Even with all this right, duplicates can happen. Idempotency is not optional.` },

    { kind: 'tip', title: 'What to search for',
      body: `When an SQS ticket lands:

        - \`sqs visibility timeout lambda six times function timeout\`
        - \`sqs standard vs fifo queue message group id\`
        - \`sqs dead letter queue redrive maxReceiveCount\`
        - \`lambda sqs ReportBatchItemFailures go\`
        - \`aws sdk go v2 sqs ReceiveMessage long polling\`

        Read the **Amazon SQS Developer Guide** (visibility timeout, dead-letter queues, long polling) and the **AWS Lambda Developer Guide** page on using Lambda with Amazon SQS. The \`service/sqs\` package docs on pkg.go.dev list every field.` }
  ],

  activities: [
    { type: 'order', after: 2, prompt: 'Put one message’s happy path through SQS in order.',
      items: ['Producer calls SendMessage', 'Consumer calls ReceiveMessage and gets it', 'The message is hidden for the visibility timeout', 'Consumer does the work', 'Consumer calls DeleteMessage with the receipt handle'],
      explain: 'Receiving only hides a message. It is removed when the consumer deletes it, which should happen only after the work succeeded.' },

    { type: 'bucket', after: 3, prompt: 'Standard or FIFO queue?', buckets: ['Standard', 'FIFO'],
      items: [['Send OTP emails (idempotent consumer)', 0], ['Generate thumbnails for uploaded photos', 0], ['Apply balance changes for an account in order', 1], ['Order status steps: created → paid → shipped', 1], ['Fan out analytics events at very high volume', 0], ['Process a patient’s prescription updates strictly in sequence', 1]],
      explain: 'Use FIFO when order within a group truly matters. Otherwise a standard queue with an idempotent consumer is simpler and scales further.' },

    { type: 'tf', after: 4, statement: 'With a standard SQS queue, the same message can occasionally be delivered to your consumer twice.', answer: true,
      explain: 'Standard queues are at-least-once. Expired visibility timeouts and failed deletes also cause repeats, which is why consumers must be idempotent.' },

    { type: 'spot', prompt: 'Emails are sometimes never sent, with no errors in the DLQ. Tap the line that loses messages.',
      code: { lang: 'go', src: `
        for _, m := range out.Messages {
            q.DeleteMessage(ctx, &sqs.DeleteMessageInput{
                QueueUrl:      aws.String(queueURL),
                ReceiptHandle: m.ReceiptHandle,
            })
            if err := sendEmail(ctx, aws.ToString(m.Body)); err != nil {
                slog.Warn("send failed", "err", err)
            }
        }` },
      lines: [2],
      explain: 'It deletes the message **before** doing the work. If sending fails, the message is already gone, so SQS can neither retry it nor move it to the DLQ. Delete after success.' },

    { type: 'estimate', q: 'The notifications Lambda has a 30-second timeout. Following AWS’s advice, what is the minimum visibility timeout for its queue (in seconds)?', answer: 180, unit: 'seconds', min: 5, max: 5000, tolerance: 1.5,
      explain: 'Six times the function timeout: 6 × 30 = 180 seconds. That leaves room for retries and batching before a message reappears.' },

    { type: 'cloze', code: true, text: `out, err := q.ReceiveMessage(ctx, &sqs.ReceiveMessageInput{
    QueueUrl:            aws.String(queueURL),
    MaxNumberOfMessages: {{10}},
    WaitTimeSeconds:     {{20}},
})`,
      distractors: ['0', '1000', '300'],
      explain: 'Up to 10 messages per receive (batching), and up to 20 seconds of long polling. Both cut the number of requests you pay for.' },

    { type: 'mcq', q: 'Your Lambda trigger processes a batch of 10 messages. Message 7 fails; the others succeed. The handler returns an error. What happens?',
      options: ['All 10 messages return to the queue to be processed again', 'Only message 7 returns to the queue for another try', 'Message 7 is moved straight to the dead-letter queue', 'All 10 are deleted, so message 7 is lost for good'],
      answer: 0,
      why: [null, 'That needs ReportBatchItemFailures and a partial batch response, not an error.', 'The DLQ is only used after maxReceiveCount receives.', 'A failed batch is never deleted.'],
      explain: 'Returning an error fails the whole batch, so nine successful messages get processed twice. Return `batchItemFailures` listing only message 7 instead.' },

    { type: 'scenario', title: 'The double OTP emails', intro: 'NOTIF-88 shipped last week. Now support says: *"Some users get the same sign-in code email three times."* Your tech lead asks you to investigate.',
      meters: { 'user trust': 60, 'email reputation': 70 },
      steps: [
        { text: 'You check CloudWatch. The consumer often takes 40 seconds when the email provider is slow. The queue’s visibility timeout is 30 seconds. What is going on?',
          choices: [
            { label: 'Messages reappear before the first attempt finishes, so another consumer sends again', score: 2, effects: { 'user trust': 5 }, feedback: 'Exactly. At 30 seconds the message became visible again while the first attempt was still waiting on the provider.' },
            { label: 'SQS has a bug that duplicates messages', score: 0, effects: { 'user trust': -10 }, feedback: 'Occasional duplicates are documented behaviour, but this pattern is our own timeout.' },
            { label: 'Users are clicking "resend" three times', score: 1, effects: {}, feedback: 'Possible for some, but the logs show one SendMessage and three sends. Look at the consumer.' }
          ] },
        { text: 'What do you change first?',
          choices: [
            { label: 'Raise the visibility timeout to 6× the function timeout, and make the consumer idempotent', score: 2, effects: { 'user trust': 25, 'email reputation': 15 }, feedback: 'Both halves matter: the timeout fixes this cause; idempotency covers every other cause of duplicates.' },
            { label: 'Switch to a FIFO queue', score: 1, effects: { 'user trust': 5 }, feedback: 'FIFO deduplicates repeated **sends**, but not a message that reappears because you were too slow. Same problem.' },
            { label: 'Set maxReceiveCount to 1', score: 0, effects: { 'user trust': -20 }, feedback: 'Now any transient failure goes straight to the DLQ and the user never gets a code.' }
          ] },
        { text: 'For idempotency, what key should the consumer record before sending?',
          choices: [
            { label: '`SENT#<challengeId>` with `attribute_not_exists(pk)`', score: 2, effects: { 'email reputation': 10 }, feedback: 'A business key: the same challenge never gets two emails, even if the producer itself sent the message twice.' },
            { label: 'The SQS message ID', score: 1, effects: { 'email reputation': 5 }, feedback: 'Catches redeliveries of one message, but if the producer retries SendMessage, the copy has a new message ID.' },
            { label: 'The user’s email address', score: 0, effects: { 'user trust': -15 }, feedback: 'Then a user could never receive a second, legitimate code.' }
          ] }
      ],
      outro: 'Visibility timeout longer than the work, a DLQ with an alarm, and an idempotent consumer: **the SQS trio**.' }
  ],

  flashcards: [
    { q: 'What is the SQS visibility timeout?', a: 'How long a received message stays hidden from other consumers. If it is not deleted in that time, it reappears for another try.' },
    { q: 'Standard vs FIFO in one line?', a: 'Standard: very high throughput, at-least-once, best-effort order. FIFO: strict order per message group, deduplication, lower throughput, name ends in .fifo.' },
    { q: 'Why must SQS consumers be idempotent?', a: 'Delivery is at least once, and timeouts or failed deletes cause repeats, so processing the same message twice must do no extra harm.' },
    { q: 'What does a redrive policy do?', a: 'After maxReceiveCount receives, it moves a message from the source queue to a dead-letter queue.' },
    { q: 'What is long polling in SQS?', a: 'ReceiveMessage with WaitTimeSeconds (up to 20) waits for messages instead of returning empty at once, reducing empty responses and cost.' },
    { q: 'How should a Lambda SQS handler report one failed message in a batch?', a: 'Return a partial batch response listing its message ID in batchItemFailures (with ReportBatchItemFailures enabled), not an error.' }
  ],

  glossary: [
    { term: 'Amazon SQS', def: 'Amazon Simple Queue Service: a fully managed message queue. Producers send messages; consumers receive, process and delete them.', like: 'The ticket rail in a restaurant kitchen.', aka: ['SQS', 'Simple Queue Service'] },
    { term: 'Standard queue (SQS)', def: 'The default SQS queue type: very high throughput, at-least-once delivery and best-effort ordering.' },
    { term: 'FIFO queue (SQS)', def: 'An SQS queue type that keeps strict order within each message group and deduplicates repeated sends. Its name must end in `.fifo`.', aka: ['FIFO queue', '.fifo'] },
    { term: 'Message group ID', def: 'A value on FIFO messages; messages with the same group ID are delivered in order, one at a time, while different groups run in parallel.', like: 'Separate queues at the post office for each customer’s parcels.' },
    { term: 'Visibility timeout (SQS)', def: 'The period after a message is received during which SQS hides it from other consumers. If it is not deleted in time, it becomes visible again.', like: 'A chef holding a ticket: nobody else can take it while they cook.', aka: ['visibility timeout'] },
    { term: 'Receipt handle', def: 'A token returned with each received SQS message that you must pass to DeleteMessage (or ChangeMessageVisibility) for that delivery.', like: 'The cloakroom ticket that proves which coat is yours.' },
    { term: 'Redrive policy', def: 'The SQS setting that moves a message to a dead-letter queue after `maxReceiveCount` failed receives.', aka: ['maxReceiveCount', 'DLQ redrive'] },
    { term: 'Partial batch response', def: 'A Lambda SQS handler’s way of reporting only the messages that failed, so the rest are deleted. Requires ReportBatchItemFailures on the trigger.', aka: ['batchItemFailures', 'ReportBatchItemFailures'] }
  ],

  takeaways: [
    'Receive **hides** a message; only **delete** removes it. Delete after the work succeeds.',
    'Visibility timeout longer than the work (6× the Lambda timeout).',
    'At-least-once delivery → **idempotent consumers**, keyed on a business id.',
    'Every queue gets a **DLQ** with an alarm. FIFO only when order really matters.'
  ],

  links: [
    { label: 'AWS documentation (Amazon SQS Developer Guide)', url: 'https://docs.aws.amazon.com/' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('aws-sns-ses', {
  eli5: 'SNS shouts one message to every service that signed up to hear it, and SES sends real emails to real people, as long as you prove you own the address you send from and keep your bounce rate low.',

  cards: [
    { kind: 'concept', title: 'One event, four interested parties',
      body: `> **NOTIF-102** When an order ships: email the customer (SES template \`order-shipped\`), send an SMS if they opted in, and tell analytics. orders-api publishes \`OrderShipped\` to the SNS topic \`order-events\`. Handle bounces and complaints.

        orders-api could call the email service, the SMS service and analytics one by one. Then every new listener means changing orders-api, and one slow listener slows shipping.

        Instead, orders-api **announces** "order 812 shipped" once, to a topic, and does not care who is listening. That is **SNS** (Amazon Simple Notification Service), AWS’s [[publish/subscribe]] service. The actual emails go out through **SES** (Amazon Simple Email Service). This lesson covers both.` },

    { kind: 'metaphor', title: 'A newsletter list and a post office counter',
      body: `**SNS is a mailing list.** The publisher writes one newsletter; the list copies it to every subscriber. The publisher never sees the list of names, and new subscribers can join without the publisher changing anything.

        **SES is the post office counter** for email. It will send your letters, but first you must prove the return address is yours. New customers can only post to addresses they have checked (the sandbox). And if lots of your letters come back "no such address" or recipients complain, the post office starts asking questions about your account.

        The two often work together: SNS fans out the event; one subscriber turns it into an SES email.` },

    { kind: 'concept', title: 'Topics and subscriptions',
      body: `An SNS **topic** is a named channel, like \`order-events\`. A **subscription** attaches an endpoint to it. Supported endpoints include:

        - an **SQS queue** (the most common for services)
        - a **Lambda function**
        - an **HTTP/S** endpoint
        - **email** (handy for alerts to humans, not for customers)
        - **SMS** to a phone number, and mobile push

        Publishing is fire-and-forget: SNS **pushes** a copy to each subscriber and retries failed deliveries for a while. Unlike SQS, a topic does not hold messages waiting for someone to collect them. A subscriber that stays down too long misses messages, unless that subscription has its own DLQ.

        A subscription can have a **filter policy** so it only receives matching messages, for example only \`eventType = OrderShipped\`.` },

    { kind: 'diagram', title: 'Fan-out: SNS in front, SQS behind',
      body: 'The classic [[fan-out]] pattern: one topic, one queue per consumer. Each consumer gets its own copy, its own pace, its own retries and its own DLQ.',
      nodes: [
        { id: 'api', label: 'orders-api', icon: '🖥️', x: 1, y: 0 },
        { id: 'topic', label: 'SNS: order-events', icon: '📣', x: 1, y: 1, tone: 'accent' },
        { id: 'q1', label: 'SQS: email-sender', icon: '📥', x: 0, y: 2 },
        { id: 'q2', label: 'SQS: sms-sender', icon: '📥', x: 1, y: 2 },
        { id: 'q3', label: 'SQS: analytics', icon: '📥', x: 2, y: 2 },
        { id: 'f1', label: 'Lambda → SES', icon: '✉️', x: 0, y: 3, tone: 'info' },
        { id: 'f2', label: 'Lambda → SMS', icon: '📱', x: 1, y: 3, tone: 'info' },
        { id: 'f3', label: 'analytics loader', icon: '📊', x: 2, y: 3, tone: 'muted' }
      ],
      edges: [
        { from: 'api', to: 'topic', label: 'Publish once' },
        { from: 'topic', to: 'q1' }, { from: 'topic', to: 'q2', label: 'filter: smsOptIn' }, { from: 'topic', to: 'q3' },
        { from: 'q1', to: 'f1' }, { from: 'q2', to: 'f2' }, { from: 'q3', to: 'f3' }
      ],
      caption: 'If analytics is down for an hour, its queue fills up and drains later. Email and SMS are unaffected.' },

    { kind: 'code', title: 'Publishing from Go',
      body: 'orders-api publishes one event. Tap the lines.',
      code: { lang: 'go', src: `
        body, err := json.Marshal(OrderShipped{
            OrderID: order.ID, CustomerID: order.CustomerID, ShippedAt: now,
        })
        if err != nil {
            return fmt.Errorf("marshal event: %w", err)
        }
        _, err = snsClient.Publish(ctx, &sns.PublishInput{
            TopicArn: aws.String(cfg.OrderEventsTopicARN),
            Message:  aws.String(string(body)),
            MessageAttributes: map[string]types.MessageAttributeValue{
                "eventType": {
                    DataType:    aws.String("String"),
                    StringValue: aws.String("OrderShipped"),
                },
            },
        })`,
        notes: {
          2: 'IDs, not the customer’s name, address or email. Subscribers look up what they need. Less personal data travelling around.',
          8: 'Topics are identified by their [[ARN]], read from config, never hard-coded.',
          11: '**Message attributes** sit outside the body. Subscription filter policies match on them by default, e.g. `{"eventType": ["OrderShipped"]}`.'
        } },
      note: 'SQS subscribers receive the message wrapped in an SNS JSON envelope unless **raw message delivery** is enabled on the subscription. Check which one your consumer expects.' },

    { kind: 'concept', title: 'SMS: simple to send, fiddly to run',
      body: `SNS can publish an SMS straight to a phone number, which is how many OTP and "your order shipped" texts are sent. In code it is one \`Publish\` call with \`PhoneNumber\` instead of \`TopicArn\`.

        Running it in production is where the work is:

        - new accounts start in an **SMS sandbox**: you can only text verified numbers until you request production access
        - every message **costs money**, and prices vary a lot by country, so set **spending limits** and alarms
        - recipients can **opt out**; you must respect it
        - many countries require a registered sender ID or phone number before messages are delivered

        These rules vary by country and change over time. Read the current AWS docs for each country you send to.` },

    { kind: 'concept', title: 'SES: verified identities and the sandbox',
      body: `To send email with SES you need a **verified identity**: either one email address, or (better) a whole **domain** such as \`mail.juniper-health.example\`. Verifying a domain means adding DNS records, including **DKIM** keys (DomainKeys Identified Mail: a signature that proves the email really came from your domain). Mailbox providers trust signed mail more, so it lands in inboxes, not spam.

        New SES accounts are in the **sandbox**:

        - you can only send **to** verified addresses
        - sending quotas are low

        To email real customers you **request production access**, per AWS Region, describing your use and how you handle bounces. Do this early: it is a classic launch-day surprise.` },

    { kind: 'code', title: 'Sending a templated email from Go',
      body: 'SES v2 with a stored template. The template holds the subject and body with `{{placeholders}}`; you send the data.',
      code: { lang: 'go', src: `
        data, err := json.Marshal(map[string]string{
            "firstName": customer.FirstName,
            "orderId":   order.ID,
        })
        if err != nil {
            return fmt.Errorf("marshal template data: %w", err)
        }
        _, err = sesClient.SendEmail(ctx, &sesv2.SendEmailInput{
            FromEmailAddress: aws.String("orders@mail.juniper-health.example"),
            Destination:      &types.Destination{ToAddresses: []string{to}},
            Content: &types.EmailContent{
                Template: &types.Template{
                    TemplateName: aws.String("order-shipped"),
                    TemplateData: aws.String(string(data)),
                },
            },
            ConfigurationSetName: aws.String("transactional"),
        })`,
        notes: {
          9: 'The sender must be a **verified identity** (here, the domain).',
          13: 'A **template** stored in SES. Copy changes do not need a deploy, and every email looks consistent.',
          17: 'A **configuration set** routes sending events (deliveries, bounces, complaints) to destinations such as SNS or EventBridge.'
        } } },

    { kind: 'concept', title: 'Bounces and complaints',
      body: `**Transactional email** (codes, receipts, shipping notices) is triggered by something the user did. Its deliverability depends on your reputation.

        - A **hard bounce**: the address does not exist. Never send to it again.
        - A **soft bounce**: a temporary problem (mailbox full). May succeed later.
        - A **complaint**: the recipient clicked "report spam".

        SES watches your bounce and complaint rates. If they climb too high, your account can be put under review or have sending paused, which means **no sign-in codes for anyone**.

        So: route bounce and complaint events (configuration set → SNS → SQS → Lambda), record \`SUPPRESS#<emailHash>\` in DynamoDB, and check it before sending. SES also keeps an account-level **suppression list** that can do much of this for you.` },

    { kind: 'pitfall', title: 'Never put secrets in logs',
      body: `The quickest way to leak a sign-in code is a helpful debug line:

        \`slog.Info("sending email", "input", input)\`

        That logs the template data, which contains the **OTP**. Anyone with log access, or any tool the logs are shipped to, can now sign in as that user. The same goes for SMS bodies, reset links, tokens and full email addresses.

        Log what helps debugging without granting access:

        - the SES **message ID** returned by SendEmail
        - the template name and the **hashed** recipient
        - the challenge id (not the code)

        Reviewers look for this. A log line is a copy of the data that lives far longer than the code did.` },

    { kind: 'tip', title: 'What to search for',
      body: `For SNS and SES tickets:

        - \`sns fan out to sqs subscription filter policy\`
        - \`sns raw message delivery sqs\`
        - \`ses sandbox request production access\`
        - \`ses bounce complaint handling configuration set sns\`
        - \`aws sdk go v2 sesv2 SendEmail template\`

        Read the **Amazon SNS Developer Guide** (fan-out, message filtering, SMS) and the **Amazon SES Developer Guide** (verified identities, sandbox, monitoring bounces and complaints). For SMS, read the current AWS documentation for the countries you will send to.` }
  ],

  activities: [
    { type: 'tf', after: 2, statement: 'If an SNS subscriber is down for a long time, the topic keeps its messages until the subscriber comes back to collect them.', answer: false,
      explain: 'SNS pushes and retries for a limited time; it is not a store. Put an SQS queue behind the topic (or a DLQ on the subscription) if messages must survive a long outage.' },

    { type: 'match', after: 3, prompt: 'Match each subscription endpoint to a good use for it.',
      pairs: [['SQS queue', 'A service that processes at its own pace with retries'], ['Lambda function', 'A small, quick reaction with no queue to manage'], ['Email', 'Alerting the on-call team about an alarm'], ['SMS', 'A short text to a customer’s phone'], ['HTTPS endpoint', 'Notifying a partner system you do not run']] },

    { type: 'spot', after: 9, prompt: 'This passes review for everything but one line. Tap the line a security reviewer will flag.',
      code: { lang: 'go', src: `
        func (s *Sender) SendCode(ctx context.Context, to, code string) error {
            data, _ := json.Marshal(map[string]string{"code": code})
            input := signInEmail(to, string(data)) // template "sign-in-code"
            slog.Info("sending sign-in email", "to", to, "data", string(data))
            out, err := s.ses.SendEmail(ctx, input)
            if err != nil {
                return fmt.Errorf("send sign-in email: %w", err)
            }
            slog.Info("sent", "messageId", aws.ToString(out.MessageId))
            return nil
        }` },
      lines: [4],
      explain: 'It logs the template data, which **contains the code**, plus the raw email address. Anyone with log access could sign in as the user. Log the message ID and a hashed recipient instead.' },

    { type: 'bucket', prompt: 'Sort each SES event: what should your system do?', buckets: ['Suppress the address', 'Retry later is fine', 'Nothing to fix'],
      items: [['Hard bounce: mailbox does not exist', 0], ['Complaint: user marked it as spam', 0], ['Soft bounce: mailbox full', 1], ['Temporary failure at the receiving server', 1], ['Delivery: accepted by the recipient’s server', 2], ['Open event on a receipt email', 2]],
      explain: 'Hard bounces and complaints harm your reputation if repeated, so stop sending to those addresses. Temporary problems can resolve. Deliveries are the goal.' },

    { type: 'order', prompt: 'Put the steps for sending real customer email from a new AWS account in order.',
      items: ['Verify the sending domain in SES (DNS records, DKIM)', 'Create the email template and a configuration set', 'Wire bounce and complaint events to a handler', 'Request production access for the Region', 'Send to customers and watch the bounce and complaint metrics'],
      explain: 'Identity first, then the sending setup and bounce handling (AWS asks about it when you request production access), then go live and keep watching your reputation.' },

    { type: 'cloze', text: 'orders-api publishes once to an SNS {{topic}}. Each consuming service has its own SQS queue {{subscribed}} to it, and a {{filter policy}} lets the SMS queue receive only orders where the customer opted in.',
      distractors: ['queue', 'polling', 'visibility timeout', 'template'],
      explain: 'Topic, subscriptions, filter policies: the three words of SNS fan-out.' },

    { type: 'mcq', q: 'Sign-in codes worked perfectly in staging. On launch day, real customers receive nothing, and SES returns errors saying the recipient address is not verified. What is the most likely cause?',
      options: ['The production account’s SES is still in the sandbox', 'The template has a typo in a placeholder', 'SNS filter policies are dropping the messages', 'DKIM records slow delivery by a day'],
      answer: 0,
      why: [null, 'A template error would fail for staging addresses too.', 'This path sends directly with SES; no topic is involved.', 'DKIM affects trust and spam placement, not "address not verified" errors.'],
      explain: 'In the sandbox you can only send to verified addresses. Staging used verified team addresses, so it looked fine. Request production access early, for each Region.' },

    { type: 'scenario', title: 'The bounce-rate warning', intro: 'An email from AWS lands in the team inbox: Juniper Health’s SES bounce rate is high and the account is **under review**. If sending is paused, nobody can sign in with an email code.',
      meters: { 'sending health': 40, 'sign-ins working': 90 },
      steps: [
        { text: 'You investigate. A marketing import last week sent "welcome back" emails to an old list through the same SES account. Thousands bounced. What first?',
          choices: [
            { label: 'Stop that campaign and suppress every address that hard-bounced', score: 2, effects: { 'sending health': 25 }, feedback: 'Stop the bleeding first. Every further send to a dead address makes the rate worse.' },
            { label: 'Ask AWS to raise the allowed bounce rate', score: 0, effects: { 'sending health': -15 }, feedback: 'The thresholds protect everyone’s deliverability. Fix the cause instead.' },
            { label: 'Move sign-in emails to a new SES identity in the same account', score: 0, effects: { 'sending health': -10 }, feedback: 'Reputation is tracked for the account, so a new sender address does not escape it.' }
          ] },
        { text: 'Now the lasting fix. Bounce notifications go to an SNS topic nobody subscribed to. What do you build?',
          choices: [
            { label: 'Subscribe an SQS queue + Lambda that records `SUPPRESS#<emailHash>`, checked before every send', score: 2, effects: { 'sending health': 25, 'sign-ins working': 5 }, feedback: 'Bounces and complaints now stop future sends automatically. Turning on the SES account-level suppression list adds a second safety net.' },
            { label: 'Subscribe the team’s email address to the topic and handle bounces by hand', score: 1, effects: { 'sending health': 5 }, feedback: 'Better than nothing for a week, but humans will not keep up with thousands of bounces.' }
          ] },
        { text: 'Your tech lead suggests separating transactional and marketing email. How?',
          choices: [
            { label: 'Separate configuration sets and sending identities, ideally separate accounts for marketing', score: 2, effects: { 'sign-ins working': 5, 'sending health': 10 }, feedback: 'A marketing mistake should never be able to stop sign-in codes. Isolation is the real fix.' },
            { label: 'Send marketing at night so it does not clash', score: 0, effects: { 'sending health': -10 }, feedback: 'Bounces count whatever the time of day.' }
          ] }
      ],
      outro: 'Email reputation is shared infrastructure: **handle bounces automatically** and keep marketing away from sign-in codes.' }
  ],

  flashcards: [
    { q: 'What is SNS fan-out to SQS?', a: 'Publishing once to an SNS topic that has several SQS queues subscribed, so each consumer gets its own copy and processes it at its own pace.' },
    { q: 'What is an SNS filter policy?', a: 'A JSON rule on a subscription that delivers only matching messages, by default matched against message attributes.' },
    { q: 'What are SES verified identities?', a: 'Email addresses or domains you have proved you own. SES only sends from verified identities.' },
    { q: 'What does the SES sandbox restrict?', a: 'You can only send to verified addresses, with low quotas, until you request production access for that Region.' },
    { q: 'Hard bounce vs complaint?', a: 'A hard bounce means the address does not exist; a complaint means the recipient marked it as spam. Stop sending to both.' },
    { q: 'What should you log when sending an OTP email?', a: 'The SES message ID, template name and a hashed recipient. Never the code, template data or raw address.' }
  ],

  glossary: [
    { term: 'Amazon SNS', def: 'Amazon Simple Notification Service: a managed publish/subscribe service that pushes each message published to a topic to every subscription.', like: 'A mailing list that copies one newsletter to every subscriber.', aka: ['SNS', 'Simple Notification Service'] },
    { term: 'SNS topic', def: 'A named SNS channel that publishers send messages to and endpoints subscribe to, identified by an ARN.', like: 'The name of a mailing list.' },
    { term: 'Filter policy (SNS)', def: 'A JSON rule attached to an SNS subscription so it only receives messages whose attributes (or body) match.', aka: ['subscription filter policy'] },
    { term: 'Raw message delivery', def: 'An SNS subscription setting that delivers just the original message body to SQS or HTTP endpoints, without the SNS JSON envelope.' },
    { term: 'Amazon SES', def: 'Amazon Simple Email Service: AWS’s service for sending (and receiving) email, used for transactional messages such as sign-in codes and receipts.', like: 'A post office counter for email.', aka: ['SES', 'Simple Email Service'] },
    { term: 'SES sandbox', def: 'The starting state of SES in a Region: you can only send to verified addresses, with low quotas, until AWS grants production access.' },
    { term: 'Verified identity (SES)', def: 'An email address or domain you have proved you own, which SES lets you send from. Domains are verified with DNS records, including DKIM.', aka: ['DKIM', 'verified domain'] },
    { term: 'Email bounce', def: 'An email that could not be delivered. Hard bounces (address does not exist) should be suppressed; soft bounces are temporary.', like: 'A letter returned “no such address” versus “letterbox full”.', aka: ['hard bounce', 'soft bounce', 'complaint'] }
  ],

  takeaways: [
    'SNS **pushes** one message to many subscribers; put SQS behind it for durability.',
    'Filter policies let each subscriber see only what it needs.',
    'SES: verify your domain, leave the **sandbox** early, use templates.',
    'Handle **bounces and complaints** automatically, and never log codes or template data.'
  ],

  links: [
    { label: 'AWS documentation (SNS and SES Developer Guides)', url: 'https://docs.aws.amazon.com/' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('aws-eventbridge', {
  eli5: 'EventBridge is a sorting office for events: services post "this happened" notes to it, and rules decide which other services get a copy, based on what the note says.',

  cards: [
    { kind: 'concept', title: 'Who wants to know a user signed up?',
      body: `> **PLAT-77** Emit \`UserSignedUp\` to the \`juniper-events\` event bus from accounts-auth. The CRM sync and fraud-check services will subscribe with rules. Payload schema in the design doc. Also: replace the cron box that runs the nightly reconciliation with an EventBridge schedule.

        accounts-auth should not know that a CRM or a fraud service exists. It should say "a user signed up" and move on. Next quarter, a loyalty service will want the same event, and nobody should have to touch accounts-auth for that.

        **Amazon EventBridge** is AWS’s event router: an **event bus** that receives events, and **rules** that pick out the ones each consumer cares about. It also runs **schedules**, which is the second half of PLAT-77.` },

    { kind: 'metaphor', title: 'The sorting office',
      body: `Picture a sorting office. Anyone can drop a letter in the slot. Sorters do not care who sent it; they read the **envelope** and follow posted **rules**: "anything from accounts-auth marked *UserSignedUp* goes to pigeonholes 3 and 7", "anything marked *OrderFailed* over £500 goes to the fraud desk".

        New department? Post a new rule. The senders never change.

        SNS is more like a mailing list: you subscribe to a whole topic and can filter on labels. EventBridge reads the **contents** of every envelope and routes by rules, across many sources, including AWS itself and outside SaaS companies. Where the metaphor stops: EventBridge does not keep the letters unless you ask it to archive them.` },

    { kind: 'diagram', title: 'Buses, rules and targets',
      body: 'Producers put events on a **bus**. Each **rule** on that bus has an **event pattern**; every matching event goes to the rule’s **targets**.',
      nodes: [
        { id: 'auth', label: 'accounts-auth', icon: '🖥️', x: 0, y: 0 },
        { id: 'orders', label: 'orders-api', icon: '🖥️', x: 2, y: 0 },
        { id: 'bus', label: 'Bus: juniper-events', icon: '🚌', x: 1, y: 1, tone: 'accent' },
        { id: 'r1', label: 'Rule: UserSignedUp', x: 0, y: 2, tone: 'info' },
        { id: 'r2', label: 'Rule: OrderFailed > £500', x: 2, y: 2, tone: 'info' },
        { id: 'crm', label: 'SQS: crm-sync', icon: '📥', x: 0, y: 3 },
        { id: 'fraud', label: 'Lambda: fraud-check', icon: 'λ', x: 1, y: 3 },
        { id: 'ops', label: 'SNS: ops-alerts', icon: '📣', x: 2, y: 3 }
      ],
      edges: [
        { from: 'auth', to: 'bus', label: 'PutEvents' }, { from: 'orders', to: 'bus', label: 'PutEvents' },
        { from: 'bus', to: 'r1' }, { from: 'bus', to: 'r2' },
        { from: 'r1', to: 'crm' }, { from: 'r1', to: 'fraud' }, { from: 'r2', to: 'ops' }
      ],
      caption: 'Every account has a default bus, which receives events from AWS services. You create custom buses for your own events.' },

    { kind: 'code', title: 'What an event looks like',
      body: 'Every EventBridge event shares the same envelope. Your data goes in `detail`. Tap the lines.',
      code: { lang: 'json', src: `
        {
          "version": "0",
          "id": "6a7e8feb-b491-4cf7-a9f1-bf3703467718",
          "detail-type": "UserSignedUp",
          "source": "juniper.accounts-auth",
          "account": "111122223333",
          "time": "2025-12-14T09:30:00Z",
          "region": "eu-west-2",
          "resources": [],
          "detail": {
            "eventVersion": 1,
            "userId": "u_7f3c9a",
            "signupChannel": "email-otp",
            "country": "GB"
          }
        }`,
        notes: {
          3: 'A unique id set by EventBridge. Consumers can use it to deduplicate.',
          4: '**detail-type**: what happened, in the past tense. Rules usually match on it.',
          5: '**source**: who sent it. Prefixes starting with `aws.` are reserved for AWS services.',
          10: '**detail**: your payload, as JSON. Rules can match fields inside it too.',
          11: 'A version for **your** schema, so consumers can cope when it changes.',
          12: 'An id, not the user’s email or name. Consumers that need more can look it up.'
        } } },

    { kind: 'code', title: 'Event patterns: rules that read the envelope',
      body: 'A rule’s pattern is JSON shaped like the event. Every field listed must match; a list means "any of these".',
      code: { lang: 'json', src: `
        {
          "source": ["juniper.orders-api"],
          "detail-type": ["OrderFailed"],
          "detail": {
            "amountPence": [{ "numeric": [">", 50000] }],
            "country": [{ "anything-but": ["GB"] }],
            "reason": [{ "prefix": "card_" }]
          }
        }`,
        notes: {
          2: 'Values are always in a **list**, even when there is only one.',
          5: '**Content filtering**: numeric comparisons, here "more than £500".',
          6: '`anything-but` matches every value except these.',
          7: '`prefix` matches the start of a string. There are also `exists` and others; check the docs for the full list.'
        } } },

    { kind: 'code', title: 'Putting an event from Go',
      body: 'The SDK call is simple. The trap is in how failures are reported.',
      code: { lang: 'go', src: `
        detail, err := json.Marshal(UserSignedUp{EventVersion: 1, UserID: u.ID})
        if err != nil {
            return fmt.Errorf("marshal event: %w", err)
        }
        out, err := eb.PutEvents(ctx, &eventbridge.PutEventsInput{
            Entries: []types.PutEventsRequestEntry{{
                EventBusName: aws.String("juniper-events"),
                Source:       aws.String("juniper.accounts-auth"),
                DetailType:   aws.String("UserSignedUp"),
                Detail:       aws.String(string(detail)),
            }},
        })
        if err != nil {
            return fmt.Errorf("put events: %w", err)
        }
        if out.FailedEntryCount > 0 {
            return fmt.Errorf("put events: %d entries failed", out.FailedEntryCount)
        }`,
        notes: {
          6: 'You can send several entries in one call: batching again.',
          13: 'An error here means the **whole call** failed (network, permissions…).',
          16: 'The call can succeed while individual entries **fail**. Each failed entry has an error code in `out.Entries`. Forget this check and events silently vanish.'
        } } },

    { kind: 'concept', title: 'Schedules and SaaS: events from outside your code',
      body: `**Schedules.** EventBridge Scheduler invokes a target on a timetable: a \`rate(5 minutes)\` expression, a \`cron(…)\` expression in a time zone you choose, or a **one-time** schedule at a specific moment ("send the reminder 24 hours before the appointment"). That replaces the lonely server running \`crontab\` from PLAT-77: no box to patch, and failures can retry and land in a DLQ. AWS cron expressions have six fields (including year), not the five you may know from Linux, so read the docs before copying one.

        **SaaS.** Some software-as-a-service providers can send events straight into your account through a **partner event source**, so a support-desk ticket or a payment update arrives as an EventBridge event. Going the other way, **API destinations** let a rule call an external HTTP API as a target.` },

    { kind: 'compare', title: 'SQS, SNS or EventBridge?',
      body: 'They overlap, and real systems combine them. Ask what shape of communication you need.',
      cols: ['SQS', 'SNS', 'EventBridge'],
      rows: [
        ['Shape', 'Work queue: one consumer handles each message', 'Pub/sub: copy to every subscriber', 'Event router: rules pick consumers'],
        ['Routing', 'None', 'Filter policies per subscription', 'Rich patterns on any field'],
        ['Holds messages?', 'Yes, until processed or expired', 'No (retries, then DLQ)', 'No (retries, then DLQ; optional archive)'],
        ['Sources', 'Your producers', 'Your producers, some AWS services', 'Your services, AWS services, SaaS partners, schedules'],
        ['Reach for it when', 'Buffering work and retrying', 'Simple fan-out, SMS, mobile push', 'Many producers and consumers, routed by content']
      ],
      note: 'A common combination: EventBridge or SNS routes the event; an SQS queue in front of each consumer buffers it.' },

    { kind: 'concept', title: 'Designing event payloads',
      body: `Events become a contract the moment a second team consumes them. A good event:

        - is named in the **past tense** for a fact that happened: \`UserSignedUp\`, not \`CreateUser\`
        - carries **ids** and a timestamp, plus an \`eventVersion\` for its schema
        - includes the fields most consumers need, so they do not all call you back. Too much, and you leak data and lock in your internals ([[Event-carried state transfer]] is the "include the data" end of that trade-off)
        - **never** contains secrets, tokens, OTPs or more personal data than consumers truly need
        - changes **additively**: add optional fields; never rename or remove one without a new version

        Write the schema in the design doc, and give consumers an example event to test with.` },

    { kind: 'pitfall', title: 'The rule that triggers itself',
      body: `A Lambda target receives \`OrderUpdated\`, adds a fraud score, and puts a new \`OrderUpdated\` event on the same bus. The rule matches it again. And again. An infinite loop, at full speed, with a bill to match.

        Avoid it by making patterns specific enough to exclude your own output (a different \`detail-type\` such as \`OrderScored\`, or a different \`source\`), and alarm on unexpected spikes in invocations.

        Also remember that EventBridge delivers to targets **at least once** and retries on failure. Like every consumer in this module, targets must be **idempotent**: the event \`id\` or your own business key is the dedupe key.` },

    { kind: 'tip', title: 'What to search for',
      body: `For EventBridge tickets:

        - \`eventbridge event pattern content filtering prefix anything-but numeric\`
        - \`eventbridge PutEvents FailedEntryCount\`
        - \`eventbridge scheduler cron expression time zone\`
        - \`eventbridge vs sns vs sqs\`
        - \`eventbridge custom event bus cross account\`

        Read the **Amazon EventBridge User Guide** (event buses, event patterns, targets) and the **EventBridge Scheduler User Guide** (schedule types and cron syntax). The \`service/eventbridge\` package docs on pkg.go.dev show \`PutEventsRequestEntry\`.` }
  ],

  activities: [
    { type: 'match', after: 2, prompt: 'Match each EventBridge word to its meaning.',
      pairs: [['Event bus', 'Where producers send events'], ['Rule', 'A pattern plus a list of targets'], ['Event pattern', 'JSON describing which events match'], ['Target', 'What receives a matching event'], ['detail-type', 'The name of what happened']] },

    { type: 'spot', after: 4, prompt: 'This rule never matches the `UserSignedUp` events from accounts-auth. Tap the line with the mistake.',
      code: { lang: 'json', src: `
        {
          "source": ["juniper.accounts-auth"],
          "detail-type": "UserSignedUp",
          "detail": {
            "country": ["GB", "IE"]
          }
        }` },
      lines: [3],
      explain: 'Pattern values must be **lists**: `["UserSignedUp"]`. As a bare string the pattern is invalid, so it cannot match anything.' },

    { type: 'tf', after: 5, statement: 'If `PutEvents` returns no error, every event in the request was accepted.', answer: false,
      explain: 'Individual entries can fail inside a successful call. Check `FailedEntryCount` and the per-entry error codes, and retry or report the failed ones.' },

    { type: 'bucket', prompt: 'Which service fits each need best?', buckets: ['SQS', 'SNS', 'EventBridge'],
      items: [['Buffer image-resize jobs for a pool of workers', 0], ['Smooth out a burst of 10,000 sign-up emails', 0], ['Text a customer that their order shipped', 1], ['Copy every order event to three internal queues', 1], ['Route events by country and amount to different teams', 2], ['React to events from a SaaS support desk', 2], ['Run a reconciliation job at 02:00 every night', 2]],
      explain: 'SQS buffers work. SNS fans out simply and handles SMS. EventBridge routes by content, accepts AWS and SaaS events, and runs schedules.' },

    { type: 'cloze', text: 'A good event name is in the {{past tense}}, like `UserSignedUp`. It carries {{ids}} rather than lots of personal data, an {{eventVersion}} for its schema, and it only ever changes {{additively}}.',
      distractors: ['imperative', 'passwords', 'destructively', 'future tense'],
      explain: 'Events are facts and contracts. Past-tense names, ids, versions and additive changes keep consumers working as you evolve.' },

    { type: 'ab', q: 'Which event payload is better for `UserSignedUp`?',
      a: { lang: 'json', label: 'Everything', src: `
        { "userId": "u_7f3c9a",
          "email": "sam@example.com",
          "otpCode": "481902",
          "passwordHash": "$2a$12$…",
          "dbRow": { "...": "..." } }` },
      b: { lang: 'json', label: 'Just enough', src: `
        { "eventVersion": 1,
          "userId": "u_7f3c9a",
          "signupChannel": "email-otp",
          "country": "GB",
          "occurredAt": "2025-12-14T09:30:00Z" }` },
      answer: 'b',
      explain: 'The "just enough" payload is versioned and carries ids and the fields consumers route on. Dumping the database row leaks secrets (an OTP and a password hash) and ties every consumer to your internal schema.' },

    { type: 'order', prompt: 'Put the steps of delivering PLAT-77’s event in order.',
      items: ['Agree the event schema in the design doc', 'accounts-auth calls PutEvents on `juniper-events`', 'Check FailedEntryCount', 'The CRM rule’s pattern matches the event', 'EventBridge delivers it to the `crm-sync` queue', 'The CRM consumer processes it idempotently'],
      explain: 'Contract first, then publish and check for partial failure. Routing and delivery happen in EventBridge; the consumer still has to cope with duplicates.' },

    { type: 'scenario', title: 'Choosing the plumbing', intro: 'Design review for **PLAT-77**. Your tech lead wants you to defend each choice. The room includes the CRM team and the fraud team.',
      meters: { 'design quality': 50, 'team buy-in': 60 },
      steps: [
        { text: 'First question: "Why not just have accounts-auth call the CRM and fraud APIs directly?"',
          choices: [
            { label: 'Each new consumer would mean changing and redeploying accounts-auth, and a slow consumer would slow sign-up', score: 2, effects: { 'design quality': 15, 'team buy-in': 15 }, feedback: 'Decoupling in one sentence. Producers announce; consumers subscribe with their own rules.' },
            { label: 'Because events are more modern', score: 0, effects: { 'team buy-in': -20 }, feedback: 'Fashion is not a reason. The room wants trade-offs.' }
          ] },
        { text: 'The fraud team asks: "Should we put a queue in front of our Lambda, or let the rule invoke it directly?"',
          choices: [
            { label: 'A queue: it buffers bursts, gives retries and a DLQ, and lets you control concurrency', score: 2, effects: { 'design quality': 15 }, feedback: 'EventBridge → SQS → consumer is a very common, robust shape. Direct invocation is fine for small, fast handlers.' },
            { label: 'Direct is always better because it has fewer parts', score: 1, effects: { 'design quality': 5 }, feedback: 'Fewer parts, but if the fraud service struggles during a sign-up spike, you have no buffer.' }
          ] },
        { text: 'The CRM team asks for the user’s email, phone number and OTP method in the event "to save a lookup".',
          choices: [
            { label: 'Include the userId and channel; CRM fetches contact details through its authorised API', score: 2, effects: { 'design quality': 15, 'team buy-in': 5 }, feedback: 'Personal data stays where access is controlled and audited, and the event stays small and stable.' },
            { label: 'Add everything they ask for', score: 0, effects: { 'design quality': -20 }, feedback: 'Now every current and future rule target receives personal data, and it ends up in DLQs and logs.' },
            { label: 'Refuse to send any user data at all', score: 1, effects: { 'team buy-in': -10 }, feedback: 'Too strict: without an id they cannot do their job. Ids are the right middle ground.' }
          ] },
        { text: 'Last: the nightly reconciliation cron box. What replaces it?',
          choices: [
            { label: 'An EventBridge Scheduler cron schedule in the right time zone, targeting a Lambda, with a DLQ', score: 2, effects: { 'design quality': 10 }, feedback: 'No server to patch, explicit time zone (so clock changes behave), and failures are visible.' },
            { label: 'Keep the box, it has worked for years', score: 0, effects: { 'design quality': -10 }, feedback: 'Until the day it is rebooted and nobody notices the job stopped.' }
          ] }
      ],
      outro: 'Announce facts on a bus, let rules route them, buffer with queues, keep payloads lean, and schedule with Scheduler.' },

    { type: 'explain', prompt: 'A new teammate asks: "SQS, SNS, EventBridge: aren’t they all just ways to send messages?" Explain how you would choose between them.',
      model: 'They are all messaging, but in different shapes. SQS is a queue: messages wait until one consumer processes and deletes them, which is good for buffering work and retrying. SNS is publish/subscribe: one message is pushed to every subscriber, good for simple fan-out and SMS. EventBridge is a router: rules match on the content of events from your services, AWS and SaaS, and send them to targets; it also runs schedules. Often you combine them, with an SQS queue in front of each consumer.',
      keywords: ['queue', 'one consumer', 'fan-out', 'subscribers', 'rules', 'content', 'schedules', 'combine'] }
  ],

  flashcards: [
    { q: 'What are the three parts of EventBridge routing?', a: 'An event bus receives events; rules with event patterns match them; targets receive the matches.' },
    { q: 'Which envelope fields do rules usually match on?', a: '`source` (who sent it), `detail-type` (what happened) and fields inside `detail` (the payload).' },
    { q: 'What must you check after PutEvents?', a: 'FailedEntryCount: entries can fail even when the call succeeds.' },
    { q: 'What replaces a cron server in AWS?', a: 'EventBridge Scheduler: rate, cron (with time zone) or one-time schedules that invoke a target, with retries and a DLQ.' },
    { q: 'SQS vs SNS vs EventBridge in a phrase each?', a: 'SQS buffers work for one consumer; SNS copies to all subscribers; EventBridge routes by content from many sources.' },
    { q: 'Name four rules for event payloads.', a: 'Past-tense name, ids plus a version, no secrets or unnecessary personal data, and only additive changes.' }
  ],

  glossary: [
    { term: 'Amazon EventBridge', def: 'A serverless AWS event router: producers put events on a bus, and rules match them by content and send them to targets. It also offers schedules.', like: 'A sorting office that reads every envelope and follows posted rules.', aka: ['EventBridge', 'CloudWatch Events'] },
    { term: 'Event bus', def: 'An EventBridge channel that receives events. Every account has a default bus for AWS service events; you create custom buses for your own.', aka: ['custom event bus', 'default event bus'] },
    { term: 'Rule (EventBridge)', def: 'An EventBridge object that pairs an event pattern with targets, so matching events are delivered to them.', aka: ['EventBridge rule'] },
    { term: 'Event pattern', def: 'JSON shaped like an event that says which events a rule matches, with options such as prefix, numeric ranges and anything-but.', like: 'The sorter’s instruction card: “red envelopes from Leeds go to box 3”.' },
    { term: 'Target (EventBridge)', def: 'A destination for events matched by a rule, such as an SQS queue, a Lambda function, an SNS topic or an API destination.' },
    { term: 'detail-type', def: 'The EventBridge envelope field naming what happened, such as `UserSignedUp`. Rules commonly match on it together with `source`.', aka: ['DetailType'] },
    { term: 'EventBridge Scheduler', def: 'An AWS service that invokes targets on rate, cron or one-time schedules, with time zones, retries and dead-letter queues.', like: 'An alarm clock that can phone any service you name.' },
    { term: 'Partner event source', def: 'A connection through which a SaaS provider sends its events into your AWS account’s EventBridge, where rules can route them.', aka: ['SaaS integration', 'partner event bus'] }
  ],

  takeaways: [
    'EventBridge = **bus + rules + targets**; producers never know who is listening.',
    'Patterns match on `source`, `detail-type` and fields in `detail`; values are lists.',
    'Check **FailedEntryCount**; make targets idempotent; avoid rules that trigger themselves.',
    'Events are contracts: past tense, ids, versioned, no secrets, additive changes.'
  ],

  links: [
    { label: 'AWS documentation (EventBridge User Guide)', url: 'https://docs.aws.amazon.com/' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.boss('aws-messaging', {
  title: 'The Postmaster Hydra',
  intro: 'Three heads: one hoards messages, one shouts them at everyone, one sorts them by rules, and all three love a duplicate. Beat it by choosing the right service, deleting at the right moment and never leaking a code.',
  questions: [
    { type: 'bucket', prompt: 'Pick the service for each job.', buckets: ['SQS', 'SNS', 'SES', 'EventBridge'],
      items: [['Buffer PDF-generation jobs for workers', 0], ['Copy OrderShipped to three queues', 1], ['Send a receipt email from a template', 2], ['Route events by amount and country', 3], ['Nightly job at 02:00 Europe/London', 3], ['Text a delivery update', 1]],
      explain: 'Queue work in SQS, fan out and SMS with SNS, email with SES, route and schedule with EventBridge.' },

    { type: 'spot', prompt: 'Tap the line that makes this consumer lose messages.',
      code: { lang: 'go', src: `
        for _, m := range out.Messages {
            deleteMessage(ctx, m.ReceiptHandle)
            if err := handle(ctx, aws.ToString(m.Body)); err != nil {
                slog.Warn("handle failed", "id", aws.ToString(m.MessageId))
            }
        }` },
      lines: [2],
      explain: 'Deleting before handling means a failure can never be retried or reach the DLQ. Delete only after success.' },

    { type: 'estimate', q: 'A Lambda consumer has a 60-second timeout. Following AWS’s guidance, what is the minimum visibility timeout (in seconds)?', answer: 360, unit: 'seconds', min: 10, max: 10000, tolerance: 1.5,
      explain: 'At least six times the function timeout: 6 × 60 = 360 seconds.' },

    { type: 'tf', statement: 'A FIFO queue removes the need for idempotent consumers, because each message is delivered exactly once.', answer: false,
      explain: 'FIFO deduplicates repeated sends, but your consumer can still crash after doing the work and before deleting. Idempotency is still needed.' },

    { type: 'mcq', q: 'A Lambda SQS handler fails one message in a batch of ten. What should it do so the other nine are not reprocessed?',
      options: ['Return a partial batch response listing only that message ID', 'Return an error so Lambda can retry the batch', 'Delete the failed message so it cannot block the batch', 'Sleep until the visibility timeout expires, then return'],
      answer: 0,
      why: [null, 'An error sends all ten back to the queue.', 'Deleting it loses it: no retry, no DLQ.', 'That just wastes the function’s time.'],
      explain: 'With ReportBatchItemFailures enabled, listing failed message IDs in batchItemFailures returns only those to the queue.' },

    { type: 'short', q: 'What is the maximum number of seconds an SQS ReceiveMessage call can long-poll for?', accept: ['20', '20 seconds', 'twenty'],
      explain: 'WaitTimeSeconds can be up to 20. Long polling cuts empty responses and cost.' },

    { type: 'multi', q: 'Which are true of Amazon SES?',
      options: ['New accounts start in a sandbox that only sends to verified addresses', 'You can only send from verified identities', 'High bounce and complaint rates can lead to sending being paused', 'Templates must be compiled into your Go binary', 'SES keeps undelivered emails in a queue for you to read'],
      answers: [0, 1, 2],
      explain: 'Sandbox, verified identities and reputation are the three SES facts that bite. Templates are stored in SES, and SES is not a message queue.' },

    { type: 'cloze', code: true, text: `{
  "source": ["juniper.orders-api"],
  "{{detail-type}}": ["OrderFailed"],
  "detail": { "amountPence": [{ "{{numeric}}": [">", 50000] }] }
}`,
      distractors: ['eventType', 'prefix', 'topic', 'filter'],
      explain: 'Rules match on `source`, `detail-type` and fields inside `detail`, with content filters such as `numeric`.' },

    { type: 'ab', q: 'Which log line is safe when sending a sign-in code email?',
      a: { lang: 'go', label: 'IDs only', src: `
        slog.Info("sign-in email sent",
            "messageId", aws.ToString(out.MessageId),
            "recipient", hashEmail(to),
            "challengeId", challengeID)` },
      b: { lang: 'go', label: 'Full input', src: `
        slog.Info("sign-in email sent",
            "input", input,
            "to", to)` },
      answer: 'a',
      explain: 'Logging the full input includes the template data, which contains the code, plus the raw address. The message ID, hashed recipient and challenge id are enough to trace a delivery.' },

    { type: 'match', prompt: 'Match the term to its meaning.',
      pairs: [['Visibility timeout', 'How long a received message stays hidden'], ['Redrive policy', 'Moves a message to the DLQ after N receives'], ['Filter policy', 'Lets an SNS subscription receive only matching messages'], ['Hard bounce', 'The email address does not exist'], ['FailedEntryCount', 'How many events in a PutEvents call failed']] },

    { type: 'order', prompt: 'Order the SNS → SQS fan-out flow.',
      items: ['orders-api publishes OrderShipped to the topic', 'SNS applies each subscription’s filter policy', 'Each matching queue receives a copy', 'Each consumer receives, processes and deletes its copy', 'Failures after maxReceiveCount go to that queue’s DLQ'],
      explain: 'Publish once; SNS filters and copies; each queue’s consumer works independently, with its own DLQ.' },

    { type: 'spot', prompt: 'This event payload will cause a security incident. Tap the line.',
      code: { lang: 'json', src: `
        {
          "eventVersion": 1,
          "userId": "u_7f3c9a",
          "otpCode": "481902",
          "signupChannel": "email-otp"
        }` },
      lines: [4],
      explain: 'An OTP in an event is copied to every target, DLQ and archive. Events carry ids and facts, never secrets.' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.sheet('aws-messaging', {
  title: 'SQS, SNS, SES & EventBridge cheat sheet',
  sections: [
    { title: 'Which one?',
      md: `| Need | Use |
        |---|---|
        | Buffer work, retry, one consumer per message | **SQS** |
        | Copy one message to many subscribers, SMS | **SNS** (+ SQS per consumer) |
        | Send email to people | **SES** |
        | Route by content, AWS/SaaS events, schedules | **EventBridge** |

        Combine them: EventBridge or SNS routes, SQS buffers each consumer. Every consumer is **idempotent**.` },
    { title: 'SQS essentials',
      md: `- Receive **hides** (visibility timeout, default 30 s); **delete** after success with the receipt handle.
        - Visibility timeout > processing time; Lambda trigger: **≥ 6× function timeout**.
        - Standard: at-least-once, best-effort order. FIFO: order per message group, dedupe, \`.fifo\` name.
        - Long polling: \`WaitTimeSeconds: 20\`. Batch: up to 10 per call.
        - Redrive policy → DLQ after \`maxReceiveCount\`; alarm on DLQ depth; redrive after fixing.
        - Lambda: partial batch response (\`batchItemFailures\`) instead of failing the whole batch.` },
    { title: 'SNS',
      md: `- Topic (ARN) → subscriptions: SQS, Lambda, HTTP/S, email, SMS, push.
        - Push with retries; **does not store**. Put SQS behind it for durability.
        - **Filter policies** on message attributes (or body).
        - SQS subscribers get an SNS envelope unless **raw message delivery** is on.
        - SMS: sandbox, per-country rules and registration, costs, opt-outs, spending limits.` },
    { title: 'SES',
      md: `- Send only from **verified identities**; verify the domain with DNS + **DKIM**.
        - **Sandbox**: verified recipients only, low quotas → request production access per Region, early.
        - **Templates** in SES; \`sesv2.SendEmail\` with \`TemplateName\` + JSON \`TemplateData\`.
        - Configuration set → bounce/complaint events → SNS/EventBridge → suppress \`SUPPRESS#<emailHash>\`.
        - Hard bounce / complaint: never send again. High rates → account review or pause.
        - Keep marketing and transactional email apart.` },
    { title: 'EventBridge',
      md: `- **Bus** (default for AWS events, custom for yours) → **rules** (event pattern) → **targets**.
        - Envelope: \`source\`, \`detail-type\`, \`time\`, \`id\`, \`detail\` (your JSON).
        - Patterns: values in **lists**; \`prefix\`, \`numeric\`, \`anything-but\`, \`exists\`.
        - \`PutEvents\`: check **\`FailedEntryCount\`**.
        - **Scheduler**: \`rate(…)\`, \`cron(…)\` (6 fields) with time zone, one-time; retries + DLQ.
        - Partner event sources (SaaS in), API destinations (HTTP out). Beware rules that trigger themselves.` },
    { title: 'Events, logs and mistakes',
      md: `- Events: past tense, ids, \`eventVersion\`, timestamp, additive changes only.
        - **Never** in events or logs: OTPs, tokens, reset links, template data, raw emails.
        - Log: message IDs, hashed recipients, challenge/order ids.
        - Classic mistakes: delete before work, visibility timeout too short, no DLQ alarm, returning an error for one bad message, SES still in sandbox at launch, ignoring \`FailedEntryCount\`.` }
  ]
});

