/* Keystone — Work Simulator missions. Fictional company: Juniper Health (an online pharmacy).
   Step types: brief, choice, code, review, order, type. Score dims: c correctness, s safety, m communication, d delivery.
   Engine: js/core/sims.js */
(function () {
  'use strict';
  const sim = window.KS.sim;

  sim({ id: 'first-ticket', emoji: '🎫', title: 'Your first ticket', mins: 8,
    blurb: 'Add a field to an existing endpoint without breaking the app.',
    debrief: 'Read the acceptance criteria twice, change the smallest thing, keep the API backwards compatible, and say what you tested.',
    steps: [
      { type: 'brief', from: 'JH-701', via: 'ticket', text: '**Show preferred name on the profile screen**\n\nAs a patient I want to see the name I prefer, not my legal name.\n\n**AC**\n1. `GET /v1/customers/{id}` returns `preferredName` when set.\n2. Customers without one are unaffected.\n3. No change for old app versions.' },
      { type: 'choice', q: 'Monday, 9:30. What do you do first?', opts: [
        { t: 'Find the handler for `GET /v1/customers/{id}` and read how the response is built, then check where the data lives', s: { d: 2, c: 2 }, fb: 'Good. You can’t estimate or ask sensible questions until you’ve seen the code path.' },
        { t: 'Start coding a new endpoint, `GET /v2/customers/{id}`', s: { d: 0 }, fb: 'A new version is a huge change for one optional field. Nothing in the ticket needs it.' },
        { t: 'Message the tech lead asking how to do it', s: { m: 1, d: 0 }, fb: 'Asking is fine, but you’ll get a better answer after 20 minutes of reading: “I found X, is Y the right place?”' }] },
      { type: 'code', q: 'Add the field to the response struct. Remember AC 2: customers without a preferred name should be unaffected.',
        src: 'type CustomerResponse struct {\n\tID        string `json:"id"`\n\tFirstName string `json:"firstName"`\n\tPreferredName ⟦1⟧ `json:"preferredName⟦2⟧"`\n}',
        blanks: [
          { o: ['string', '*string', 'interface{}'], a: 0, why: 'A plain string is enough: the empty string means “not set” here.' },
          { o: [',omitempty', ',required', ''], a: 0, why: '`omitempty` leaves the key out when it’s empty, so the response for everyone else is unchanged.' }] },
      { type: 'choice', q: 'The data has a `preferred_name` attribute in DynamoDB already. How do you test it?', opts: [
        { t: 'A table test on the handler: one customer with a preferred name, one without, asserting the JSON for both', s: { c: 3 }, fb: 'Exactly. Both acceptance criteria become test cases.' },
        { t: 'Run it locally once and look at the response', s: { c: 1 }, fb: 'Useful, but it proves nothing tomorrow. A test keeps proving it.' },
        { t: 'No test needed, it’s one line', s: { c: 0 }, fb: 'One-line changes break things too, especially JSON tags.' }] },
      { type: 'review', q: 'Before opening the PR you re-read your own diff. Anything you’d fix?', file: 'customer_handler.go', dim: 'c',
        lines: ['resp := CustomerResponse{', '\tID:            c.ID,', '\tFirstName:     c.FirstName,', '\tPreferredName: c.PreferredName,', '}', 'log.Printf("customer %s name=%s", c.ID, c.PreferredName)', 'writeJSON(w, http.StatusOK, resp)'],
        bugs: { 5: 'Logging the customer’s name puts personal data in the logs. Drop it, or log only the ID.' } },
      { type: 'choice', q: 'What goes in the PR description?', opts: [
        { t: '“Adds `preferredName` (omitempty) to GET /v1/customers/{id}. Tests cover set and unset. Old apps ignore unknown fields. JH-701”', s: { m: 3 }, fb: 'What, why, how it was tested, and the risk. Reviewers love this.' },
        { t: '“fix”', s: { m: 0 }, fb: 'Your reviewer now has to work out everything themselves.' },
        { t: 'A long story of everything you tried', s: { m: 1 }, fb: 'Too much. Keep it to what changed, why, and how you know it works.' }] }
    ] });

  sim({ id: 'pager-504', emoji: '📟', title: '3am: 504s on orders', mins: 10,
    blurb: 'You’re on call. Orders are timing out. Find it, stop the bleeding, talk to people.',
    debrief: 'Mitigate first (roll back, scale, disable), diagnose second, and keep a calm running update in the incident channel.',
    steps: [
      { type: 'brief', from: 'PagerDuty', via: 'page', text: '🔴 **HIGH: orders-api 5xx rate 18% (threshold 2%)**\nStarted 02:51. Dashboard: p95 latency 3.1s.' },
      { type: 'choice', q: '02:58. You’re awake. First move?', opts: [
        { t: 'Acknowledge the page, post “Investigating orders 5xx, I’m on it” in #incidents, open the dashboard', s: { m: 2, d: 2 }, fb: 'Acknowledging stops escalation, and the post means nobody else starts guessing in parallel.' },
        { t: 'Open the code and start reading the orders handler', s: { d: 0 }, fb: 'Too early. You don’t know yet whether it’s code, data, or a dependency.' },
        { t: 'Restart every service to see if it goes away', s: { d: 1, s: 0 }, fb: 'Might hide it for ten minutes and destroys the evidence.' }] },
      { type: 'brief', from: 'Dashboard', via: 'dash', text: 'Deploys: **orders-api v1.42 at 02:47**.\nLatency of calls to **customer-profile**: p95 3.0s (normally 40ms).\nError logs mention `context deadline exceeded`.' },
      { type: 'type', q: 'Search the last hour of logs for timeouts. Logs are in `orders.log`. Count matching lines.', placeholder: 'grep …', answer: 'grep -c "deadline exceeded" orders.log',
        accept: ['^grep\\s+(-\\w*c\\w*\\s+)?["\']?(context )?deadline exceeded["\']?\\s+orders\\.log', '^grep .*deadline.* orders\\.log.*\\|\\s*wc -l', '^grep -c .*(timeout|deadline).* orders\\.log'],
        why: '`grep -c` counts matches. In real life you’d do this in CloudWatch Logs Insights, but the idea is the same.' },
      { type: 'choice', q: 'The deploy at 02:47 added a call to customer-profile on every order read. What now?', opts: [
        { t: 'Roll back to v1.42’s previous version, watch the error rate, then investigate', s: { s: 3, d: 2 }, fb: 'Rollback is the fastest safe fix. Customers first, root cause after.' },
        { t: 'Write a hotfix that adds a cache, and deploy it', s: { s: 1, d: 1 }, fb: 'Untested code at 3am under pressure is how one incident becomes two.' },
        { t: 'Wait for customer-profile’s team to wake up', s: { s: 0 }, fb: 'Customers are failing now. You have a safe lever: the rollback.' }] },
      { type: 'choice', q: 'Rolled back. Errors back to 0.3%. What do you post?', opts: [
        { t: '“Mitigated 03:14 by rolling back orders-api to v1.41. Cause: new call to customer-profile on every read timed out. Error rate normal. Follow-up ticket + postmortem tomorrow.”', s: { m: 3 }, fb: 'Time, action, cause, current state, next steps. Perfect incident update.' },
        { t: '“fixed 👍”', s: { m: 0 }, fb: 'Nobody can tell what happened or whether it might come back.' },
        { t: '“Rolled back, the new code was bad, somebody should look at it”', s: { m: 1 }, fb: 'Vague and blamey. Say what happened and who owns the follow-up.' }] },
      { type: 'order', q: 'Next morning: put the follow-up in order.', dim: 'd', items: ['Write a blameless timeline in the postmortem doc', 'Find the root cause: no timeout and no cache on the new call', 'Add a test or alarm that would have caught it', 'Re-ship the feature with a timeout and fallback'],
        why: 'Record facts while they’re fresh, understand the cause, prevent repeats, then re-ship.' }
    ] });

  sim({ id: 'review-retry', emoji: '🔁', title: 'Review: a teammate’s retry logic', mins: 7,
    blurb: 'Sam wants a review on code that retries the email provider. Find the problems, be kind about it.',
    debrief: 'Retries need a limit, backoff with jitter, respect for the context, and they should only retry errors that can succeed next time.',
    steps: [
      { type: 'brief', from: 'Sam', via: 'pr', text: '**PR #318: retry email sends**\n\n“The provider is flaky so I added retries. Should be good to merge, can you approve? 🙏”' },
      { type: 'review', q: 'Tap every line you’d leave a comment on.', file: 'sender.go', dim: 'c',
        lines: ['func (s *Sender) Send(ctx context.Context, m Msg) error {', '\tfor {', '\t\terr := s.client.Send(m)', '\t\tif err == nil {', '\t\t\treturn nil', '\t\t}', '\t\tlog.Printf("send failed: %v", err)', '\t\ttime.Sleep(time.Second)', '\t}', '}'],
        bugs: { 1: 'Retries forever. Cap the attempts (say 3–5) and return the last error.', 2: 'Ignores `ctx`: the call can’t be cancelled. Pass `ctx` to the client.', 7: 'Fixed one-second sleep: use exponential backoff with jitter, and stop when `ctx` is done.' } },
      { type: 'choice', q: 'The provider returns 400 for a malformed email address. Should that be retried?', opts: [
        { t: 'No. A 400 will fail every time, so return it straight away. Retry timeouts, 429 and 5xx only', s: { c: 3 }, fb: 'Right. Retrying permanent errors just wastes time and money.' },
        { t: 'Yes, retry everything to be safe', s: { c: 0 }, fb: 'Retrying a permanent error never helps, and it hammers the provider.' },
        { t: 'Only retry it once', s: { c: 1 }, fb: 'Still pointless: the address won’t fix itself in a second.' }] },
      { type: 'code', q: 'Help Sam with the backoff loop.',
        src: 'for attempt := 0; attempt < ⟦1⟧; attempt++ {\n\terr = s.client.Send(ctx, m)\n\tif err == nil || !retryable(err) {\n\t\treturn err\n\t}\n\twait := base << attempt\n\tselect {\n\tcase <-time.After(wait):\n\tcase <-⟦2⟧:\n\t\treturn ctx.Err()\n\t}\n}\nreturn err',
        blanks: [
          { o: ['maxAttempts', 'math.MaxInt', 'len(m.To)'], a: 0, why: 'A fixed cap, from config.' },
          { o: ['ctx.Done()', 'time.Tick(wait)', 'make(chan struct{})'], a: 0, why: '`ctx.Done()` closes when the caller gives up, so you stop waiting immediately.' }] },
      { type: 'choice', q: 'How do you leave the review?', opts: [
        { t: '“Nice idea, flaky providers are a pain! Three things before merging: cap attempts, pass ctx, add backoff. Suggestion inline 👇 Happy to pair.”', s: { m: 3 }, fb: 'Kind, specific, actionable, and you offered help.' },
        { t: 'Request changes with “this is wrong”', s: { m: 0 }, fb: 'True, but it doesn’t help Sam fix it and won’t make them want your reviews.' },
        { t: 'Approve, it’s mostly fine', s: { m: 1, s: 0 }, fb: 'An infinite retry loop in production is not “mostly fine”.' }] }
    ] });

  sim({ id: 'webhook-idempotent', emoji: '🪝', title: 'The double-charged webhook', mins: 9,
    blurb: 'The payment provider sends the same webhook twice. A customer got two refunds.',
    debrief: 'Webhooks are delivered at least once. Make handlers idempotent with a unique event ID and a conditional write.',
    steps: [
      { type: 'brief', from: 'Support', via: 'slack', text: '“Hi team, customer cus_77 got refunded **twice** for one order. Provider logs show they sent us the `refund.succeeded` webhook twice, 4 seconds apart.”' },
      { type: 'choice', q: 'Why would a provider send the same webhook twice?', opts: [
        { t: 'Webhooks are “at least once”: if our 200 was slow or lost, they retry', s: { c: 3 }, fb: 'Exactly. You must expect duplicates from any webhook or queue.' },
        { t: 'The provider has a bug, we should complain', s: { c: 0 }, fb: 'Retrying is documented behaviour. Our handler has the bug.' },
        { t: 'Someone clicked refund twice', s: { c: 0 }, fb: 'The logs show one refund event delivered twice.' }] },
      { type: 'code', q: 'Record each event ID once, using a conditional write in DynamoDB.',
        src: '_, err := db.PutItem(ctx, &dynamodb.PutItemInput{\n\tTableName: aws.String("webhook_events"),\n\tItem: map[string]types.AttributeValue{\n\t\t"pk": &types.AttributeValueMemberS{Value: ⟦1⟧},\n\t},\n\tConditionExpression: aws.String("⟦2⟧"),\n})\nvar ccf *types.ConditionalCheckFailedException\nif errors.As(err, &ccf) {\n\treturn ⟦3⟧ // already processed\n}',
        blanks: [
          { o: ['ev.ID', 'time.Now().String()', 'uuid.NewString()'], a: 0, why: 'The provider’s event ID is the same on every retry, which is what makes it a dedupe key.' },
          { o: ['attribute_not_exists(pk)', 'pk = :pk', 'size(pk) > 0'], a: 0, why: 'The write only succeeds the first time the ID is seen.' },
          { o: ['nil', 'err', 'errors.New("duplicate")'], a: 0, why: 'Return success so the provider stops retrying. It’s a duplicate, not a failure.' }] },
      { type: 'choice', q: 'What should the handler respond, and when?', opts: [
        { t: 'Verify the signature, store the event, return 200 fast, and do the slow work from a queue', s: { c: 2, s: 2 }, fb: 'Fast acknowledgement means fewer retries, and the signature check stops forged webhooks.' },
        { t: 'Do all the work, then return 200 when it’s finished', s: { c: 1 }, fb: 'Slow handlers cause timeouts, which cause more retries.' },
        { t: 'Skip the signature check, the URL is secret', s: { s: 0 }, fb: 'Secret URLs leak. Always verify the signature.' }] },
      { type: 'choice', q: 'Support asks what to tell the customer.', opts: [
        { t: '“We found the cause (a duplicated notification) and fixed it. The extra refund is ours to absorb, no action needed from you.”', s: { m: 3 }, fb: 'Honest, plain-English, and decided with the business, not invented by you. Check the “absorb” part with your lead first.' },
        { t: 'Paste the technical explanation about idempotency', s: { m: 1 }, fb: 'Support needs words a customer understands.' },
        { t: '“Not a backend issue”', s: { m: 0 }, fb: 'It was exactly a backend issue.' }] }
    ] });

  sim({ id: 'leaky-logs', emoji: '🪵', title: 'Personal data in the logs', mins: 6,
    blurb: 'A security review found emails in CloudWatch. Fix the code and the mess.',
    debrief: 'Log IDs, never personal data. When data has already leaked: stop it, clean up, and tell the people whose job it is to know.',
    steps: [
      { type: 'brief', from: 'Security', via: 'email', text: 'Our quarterly log scan found **email addresses and phone numbers** in the `notifications` log group. Please fix and confirm by Friday.' },
      { type: 'review', q: 'Which lines leak personal data?', file: 'notify.go', dim: 's',
        lines: ['log.Printf("sending reminder to %s", p.Email)', 'log.Printf("reminder queued customer=%s", p.ID)', 'log.Printf("sms to %s failed: %v", p.Phone, err)', 'log.Printf("template=%s locale=%s", t.Name, p.Locale)', 'log.Printf("payload: %+v", p)'],
        bugs: { 0: 'Email address.', 2: 'Phone number.', 4: '`%+v` prints the whole struct, every personal field included.' } },
      { type: 'code', q: 'Rewrite the first line safely.',
        src: 'log.Printf("sending reminder customer=⟦1⟧ channel=%s", ⟦2⟧, "email")',
        blanks: [{ o: ['%s', '%v', '%q'], a: 0, why: 'A string verb for the ID.' }, { o: ['p.ID', 'p.Email', 'p.Name'], a: 0, why: 'The ID lets you trace it without exposing anyone.' }], dim: 's' },
      { type: 'choice', q: 'Old logs still contain emails. What do you do?', opts: [
        { t: 'Tell your lead and the data protection contact, and agree how to purge or shorten retention on that log group', s: { s: 3, m: 2 }, fb: 'It may be a reportable issue, and that decision isn’t yours alone. Fix forward and escalate.' },
        { t: 'Quietly delete the log group', s: { s: 1, m: 0 }, fb: 'Destroys evidence and skips the people who need to know.' },
        { t: 'Leave them, they’ll expire eventually', s: { s: 0 }, fb: 'Retention may be years. And someone needs to decide if this must be reported.' }] },
      { type: 'choice', q: 'How do you stop this happening again?', opts: [
        { t: 'A logging helper that only accepts IDs, plus a lint rule or test that fails on `%+v` of customer structs', s: { s: 2, c: 1 }, fb: 'Make the safe way the easy way, and let CI catch mistakes.' },
        { t: 'A Slack reminder: “don’t log PII”', s: { s: 1 }, fb: 'Reminders fade. Guardrails don’t.' }] }
    ] });

  sim({ id: 'scope-creep', emoji: '🗣️', title: 'Standup scope creep', mins: 5,
    blurb: 'The product manager wants “one tiny extra thing” on a ticket due tomorrow.',
    debrief: 'Never silently absorb scope. Make the trade-off visible: what it costs, what moves, and who decides.',
    steps: [
      { type: 'brief', from: 'Jo (Product)', via: 'meet', text: '“While you’re in there, can the reminder email also include the next three delivery dates? Should be quick, right? Would love it in tomorrow’s release.”' },
      { type: 'choice', q: 'You know the delivery dates come from another service with no endpoint for it yet. You say…', opts: [
        { t: '“Good idea. It needs a new endpoint from the deliveries team, so it’s not tomorrow. Can I ship the current ticket as planned and raise a new one for this?”', s: { m: 3, d: 2 }, fb: 'Positive, honest about the cost, and you offered a path. Jo can now decide.' },
        { t: '“Sure, no problem!” and stay up late', s: { m: 0, d: 0 }, fb: 'You’ve promised something you can’t deliver, and your original ticket is now at risk.' },
        { t: '“That’s not in the ticket.”', s: { m: 1, d: 1 }, fb: 'True but unhelpful. Explain why and offer a next step.' }] },
      { type: 'order', q: 'Jo agrees to a follow-up ticket. Order the work to make it happen.', items: ['Ask the deliveries team if an endpoint exists or is planned', 'Write the ticket with acceptance criteria and the dependency', 'Estimate it with the team', 'Schedule it in a sprint'], dim: 'd' },
      { type: 'choice', q: 'Your tech lead asks for an estimate in the meeting. You honestly don’t know the other service.', opts: [
        { t: '“I’d guess 2–4 days, mostly depending on the deliveries API. I’ll confirm by tomorrow after talking to them.”', s: { m: 3 }, fb: 'A range, the main risk, and when you’ll firm it up.' },
        { t: '“Half a day.”', s: { m: 0 }, fb: 'Optimistic single numbers become commitments.' },
        { t: '“No idea.”', s: { m: 1 }, fb: 'Give a range and say what would narrow it.' }] }
    ] });

  sim({ id: 'flaky-test', emoji: '🎲', title: 'The flaky test', mins: 7,
    blurb: 'CI fails one run in ten. Everyone just presses retry. Fix it properly.',
    debrief: 'Flaky tests usually hide time, randomness, ordering or shared state. Inject the clock instead of sleeping.',
    steps: [
      { type: 'brief', from: 'CI', via: 'log', text: '`--- FAIL: TestReminderDue (0.00s)`\n`reminder_test.go:31: expected due=true, got false`\n\nPassed on retry. This has happened 14 times this month.' },
      { type: 'review', q: 'Here’s the test and the code. Which lines cause the flakiness?', file: 'reminder.go', dim: 'c',
        lines: ['func IsDue(r Reminder) bool {', '\treturn time.Now().After(r.SendAt)', '}', '', 'func TestReminderDue(t *testing.T) {', '\tr := Reminder{SendAt: time.Now()}', '\tif !IsDue(r) {', '\t\tt.Fatal("expected due")', '\t}', '}'],
        bugs: { 1: '`time.Now()` inside the code makes it untestable: you can’t control the clock.', 5: 'Two `time.Now()` calls can return the same instant, so `After` is false: the flake.' } },
      { type: 'code', q: 'Inject the clock.',
        src: 'func IsDue(r Reminder, now ⟦1⟧) bool {\n\treturn !now.Before(r.SendAt)\n}\n\nfunc TestReminderDue(t *testing.T) {\n\tsendAt := time.Date(2026, 1, 5, 9, 0, 0, 0, time.UTC)\n\tif !IsDue(Reminder{SendAt: sendAt}, ⟦2⟧) {\n\t\tt.Fatal("expected due at exactly send time")\n\t}\n}',
        blanks: [{ o: ['time.Time', 'time.Duration', 'func()'], a: 0, why: 'Pass the current time in. Production passes `time.Now()`, tests pass a fixed time.' }, { o: ['sendAt', 'time.Now()', 'sendAt.Add(-time.Second)'], a: 0, why: 'Testing the exact boundary, with no randomness.' }] },
      { type: 'choice', q: 'A teammate suggests adding `time.Sleep(10 * time.Millisecond)` to the test instead. You reply…', opts: [
        { t: '“That’ll probably pass, but it hides the problem and slows CI. Injecting the clock makes it deterministic. PR is up.”', s: { m: 2, c: 2 }, fb: 'Explains why, and offers the fix.' },
        { t: 'Do it, it’s quicker', s: { c: 0 }, fb: 'Sleeps make tests slow and still flaky on a busy CI machine.' }] },
      { type: 'type', q: 'Prove it: run that test 200 times.', placeholder: 'go test …', answer: 'go test -run TestReminderDue -count=200 ./...',
        accept: ['^go test .*-count[= ]?\\d{2,}', '^go test .*-run.*-count'], why: '`-count=N` runs it N times and also disables the test cache.' }
    ] });

  sim({ id: 'dynamo-design', emoji: '🗄️', title: 'Design the follow-ups table', mins: 8,
    blurb: 'Design a DynamoDB table from the access patterns, not the other way round.',
    debrief: 'In DynamoDB, list every access pattern first, then choose keys so each one is a single Query.',
    steps: [
      { type: 'brief', from: 'Priya (Tech Lead)', via: 'slack', text: 'Can you sketch the table for medicine follow-ups? Access patterns:\n1. Get one follow-up by ID\n2. List a patient’s follow-ups, newest first\n3. Find all follow-ups due today (nightly job)' },
      { type: 'choice', q: 'Partition key (PK) and sort key (SK) for patterns 1 and 2?', opts: [
        { t: 'PK `PATIENT#<id>`, SK `FUP#<createdAt>#<fupId>`', s: { c: 3 }, fb: 'One Query by PK lists a patient’s follow-ups, sorted by the SK. Add `ScanIndexForward=false` for newest first.' },
        { t: 'PK `<fupId>`, no sort key', s: { c: 1 }, fb: 'Pattern 1 works, but listing a patient’s follow-ups would need a Scan.' },
        { t: 'PK `FOLLOWUPS`, SK `<fupId>`', s: { c: 0 }, fb: 'One partition for everything: a hot partition and no patient lookup.' }] },
      { type: 'choice', q: 'Pattern 3: due today. What do you add?', opts: [
        { t: 'A GSI with PK `DUE#<yyyy-mm-dd>` and SK `<fupId>`, set only on items still pending', s: { c: 3 }, fb: 'A sparse index: only pending items appear, and each day is one Query.' },
        { t: 'Scan the table every night and filter on date', s: { c: 0, d: 1 }, fb: 'Scans read (and bill) every item. Fine at 100 rows, painful at 10 million.' },
        { t: 'Store due dates in a separate Postgres table', s: { c: 1 }, fb: 'Two databases to keep in sync for one query.' }] },
      { type: 'code', q: 'Write the Query for pattern 2.',
        src: 'out, err := db.Query(ctx, &dynamodb.QueryInput{\n\tTableName:              aws.String("followups"),\n\tKeyConditionExpression: aws.String("⟦1⟧"),\n\tExpressionAttributeValues: map[string]types.AttributeValue{\n\t\t":pk": &types.AttributeValueMemberS{Value: "PATIENT#" + id},\n\t\t":p":  &types.AttributeValueMemberS{Value: "FUP#"},\n\t},\n\tScanIndexForward: aws.Bool(⟦2⟧),\n})',
        blanks: [{ o: ['pk = :pk AND begins_with(sk, :p)', 'pk = :pk OR sk = :p', 'contains(pk, :pk)'], a: 0, why: 'Equality on the partition key, `begins_with` on the sort key.' }, { o: ['false', 'true', 'nil'], a: 0, why: '`false` reverses the sort order: newest first.' }] },
      { type: 'choice', q: 'Priya asks why not just use Postgres. Your answer?', opts: [
        { t: '“Our access patterns are simple and known, and we’re already serverless, so DynamoDB is cheap and scales without ops. If reporting needs grow, we can stream to an analytics store.”', s: { m: 3 }, fb: 'Trade-offs, grounded in this system. That’s how design discussions go.' },
        { t: '“NoSQL is faster.”', s: { m: 0 }, fb: 'Not true in general, and it shows you haven’t thought about the trade-off.' }] }
    ] });

  sim({ id: 'breaking-change', emoji: '💥', title: 'Don’t break old app versions', mins: 7,
    blurb: 'You want to rename a field. Half the patients haven’t updated their app in a year.',
    debrief: 'Add, don’t rename. Deprecate with a timeline, measure who still uses the old shape, and only then remove it.',
    steps: [
      { type: 'brief', from: 'You', via: 'ticket', text: '**JH-733: Rename `qty` to `quantity` in order responses**\nThe new mobile designs use `quantity`. 38% of active patients are on app versions older than 6 months.' },
      { type: 'choice', q: 'How do you ship this?', opts: [
        { t: 'Return both `qty` and `quantity` for now, mark `qty` deprecated, remove it once old versions are gone', s: { c: 3, s: 2 }, fb: 'Expand, then contract. Nobody breaks.' },
        { t: 'Rename it; old apps will update eventually', s: { c: 0, s: 0 }, fb: '38% of patients now see broken order screens.' },
        { t: 'Create `/v2/orders` just for this', s: { c: 1 }, fb: 'Works, but a whole new version for one field is heavy.' }] },
      { type: 'code', q: 'Expand: keep the old field while adding the new one.',
        src: 'type OrderItem struct {\n\tVMPID    string `json:"vmpId"`\n\tQuantity int    `json:"quantity"`\n\t// Deprecated: remove when app < 4.2 is gone (JH-734)\n\tQty      int    `json:"⟦1⟧"`\n}\n\nfunc toItem(i Item) OrderItem {\n\treturn OrderItem{VMPID: i.VMPID, Quantity: i.Qty, Qty: ⟦2⟧}\n}',
        blanks: [{ o: ['qty', 'quantity', '-'], a: 0, why: 'Old apps still read `qty`.' }, { o: ['i.Qty', '0', 'nil'], a: 0, why: 'Both fields carry the same value.' }] },
      { type: 'order', q: 'Order the contract phase.', items: ['Log or measure which app versions still read `qty`', 'Agree a removal date with the mobile team', 'Force-upgrade or wait until usage is near zero', 'Remove `qty` and close JH-734'], dim: 'd' },
      { type: 'choice', q: 'The mobile dev asks “so can I use `quantity` today?”', opts: [
        { t: '“Yes, it’s live in staging now and prod after Thursday’s release. `qty` stays until JH-734, we’ll agree the date together.”', s: { m: 3 }, fb: 'Clear yes, when, and what happens next.' },
        { t: '“Should be fine.”', s: { m: 1 }, fb: 'Be precise: which environment, from when.' }] }
    ] });

  sim({ id: 'race-counter', emoji: '🏎️', title: 'The counter that can’t count', mins: 6,
    blurb: 'A metrics counter is always a bit low under load. Find the race.',
    debrief: 'Shared memory touched by more than one goroutine needs a mutex, an atomic, or a channel. `go test -race` finds most of these.',
    steps: [
      { type: 'brief', from: 'Dashboard', via: 'dash', text: 'Emails sent according to our counter: **9,412**. According to the provider: **10,000**. No errors logged.' },
      { type: 'review', q: 'Find the problem lines.', file: 'stats.go', dim: 'c',
        lines: ['type Stats struct{ sent int }', '', 'func (s *Stats) Inc() { s.sent++ }', '', 'for _, m := range batch {', '\tgo func(m Msg) {', '\t\tsend(m)', '\t\tstats.Inc()', '\t}(m)', '}'],
        bugs: { 2: '`s.sent++` is read-modify-write. Two goroutines can read the same value, so increments are lost.', 4: 'Nothing waits for the goroutines: the loop can finish (and the count be read) before they do.' } },
      { type: 'code', q: 'Fix it.',
        src: 'type Stats struct{ sent ⟦1⟧ }\n\nfunc (s *Stats) Inc() { s.sent.Add(1) }\n\nvar wg sync.WaitGroup\nfor _, m := range batch {\n\twg.Add(1)\n\tgo func(m Msg) {\n\t\tdefer ⟦2⟧\n\t\tsend(m)\n\t\tstats.Inc()\n\t}(m)\n}\nwg.Wait()',
        blanks: [{ o: ['atomic.Int64', 'int', 'chan int'], a: 0, why: '`atomic.Int64` makes the increment one indivisible operation.' }, { o: ['wg.Done()', 'wg.Wait()', 'wg.Add(-2)'], a: 0, why: 'Each goroutine signals when it’s finished.' }] },
      { type: 'type', q: 'Which command would have caught this in CI?', placeholder: 'go …', answer: 'go test -race ./...', accept: ['^go (test|run|build) .*-race'], why: 'The race detector watches memory accesses at runtime and reports unsynchronised ones.' },
      { type: 'choice', q: '10,000 goroutines at once to the email provider. Anything else?', opts: [
        { t: 'Limit concurrency (a worker pool or semaphore of ~10–50) so we don’t get rate-limited', s: { c: 2, s: 1 }, fb: 'Unbounded goroutines are fine for CPU, not for a third-party API with limits.' },
        { t: 'No, goroutines are cheap', s: { c: 0 }, fb: 'Goroutines are cheap. The provider’s rate limit is not.' }] }
    ] });

  sim({ id: 'leaked-secret', emoji: '🔑', title: 'A secret got pushed', mins: 6,
    blurb: 'You notice an API key committed to the repo an hour ago.',
    debrief: 'A pushed secret is compromised. Rotate it first, then clean up and add a guardrail.',
    steps: [
      { type: 'brief', from: 'You', via: 'pr', text: 'Reviewing a PR, you spot this in `config/dev.env`, merged to main an hour ago:\n\n`EMAIL_PROVIDER_KEY=live_8f2c…`' },
      { type: 'order', q: 'Put your response in order.', dim: 's', items: ['Tell your lead and security in the incident channel', 'Rotate (revoke and reissue) the key at the provider', 'Put the new key in Secrets Manager and redeploy', 'Remove the file from the repo and add a secret scanner to CI'],
        why: 'Rotation comes before cleanup: the old key is already in clones, CI caches and forks. Deleting the commit doesn’t un-leak it.' },
      { type: 'choice', q: 'A teammate says “just force-push to rewrite history, problem solved”.', opts: [
        { t: '“Rewriting history doesn’t un-leak it: it’s in everyone’s clones and CI logs. Rotating the key is what fixes it.”', s: { s: 3, m: 1 }, fb: 'Exactly. Once pushed, assume it’s known.' },
        { t: 'Force-push to main', s: { s: 0 }, fb: 'Breaks everyone’s branches, and the key still works for whoever has it.' }] },
      { type: 'code', q: 'Load the key from the environment instead.',
        src: 'key := ⟦1⟧("EMAIL_PROVIDER_KEY")\nif key == "" {\n\t⟦2⟧("EMAIL_PROVIDER_KEY is not set")\n}',
        blanks: [{ o: ['os.Getenv', 'os.Open', 'flag.String'], a: 0, why: 'Read it from the environment (populated from Secrets Manager at deploy).' }, { o: ['log.Fatal', 'fmt.Println', 'return'], a: 0, why: 'Fail fast at startup rather than failing every send later.' }], dim: 's' },
      { type: 'type', q: 'Find any other commits that touched env files. Show the history of `config/dev.env`.', placeholder: 'git …', answer: 'git log -- config/dev.env', accept: ['^git log .*config/dev\\.env'], why: '`git log -- <path>` lists every commit that touched that file.' }
    ] });

  sim({ id: 'lambda-sqs', emoji: '📬', title: 'The queue that keeps growing', mins: 8,
    blurb: 'Messages are processed two or three times and the queue never empties.',
    debrief: 'Keep the SQS visibility timeout well above the Lambda timeout, make processing idempotent, and send poison messages to a DLQ.',
    steps: [
      { type: 'brief', from: 'Dashboard', via: 'dash', text: '`followup-queue`: 48k messages, growing. Lambda duration p95: **55s**. Some patients got the same reminder **three times**.\n\nConfig: Lambda timeout 60s · queue visibility timeout **30s** · no DLQ.' },
      { type: 'choice', q: 'Why are messages processed more than once?', opts: [
        { t: 'The visibility timeout (30s) is shorter than processing time (55s), so the message reappears and another Lambda takes it', s: { c: 3 }, fb: 'Spot on. While one Lambda is still working, SQS thinks it failed.' },
        { t: 'SQS is broken', s: { c: 0 }, fb: 'SQS is doing exactly what it was told.' },
        { t: 'The Lambda has a retry loop', s: { c: 0 }, fb: 'Not here. Look at the two timeouts.' }] },
      { type: 'choice', q: 'What visibility timeout do you set?', opts: [
        { t: 'About 6× the Lambda timeout (AWS’s guidance), so 360s', s: { c: 3 }, fb: 'Leaves room for retries and batching without messages reappearing.' },
        { t: '61 seconds', s: { c: 1 }, fb: 'Barely above it. Any retry inside the batch tips it over.' },
        { t: '12 hours', s: { c: 1 }, fb: 'Failed messages would take 12 hours to be retried.' }] },
      { type: 'choice', q: 'One message always crashes the Lambda (bad data). What do you add?', opts: [
        { t: 'A dead-letter queue with maxReceiveCount 3–5, and an alarm on its depth', s: { s: 2, c: 2 }, fb: 'Poison messages get set aside instead of blocking the queue forever.' },
        { t: 'Catch every error and delete the message', s: { s: 0 }, fb: 'You’d silently lose real reminders.' }] },
      { type: 'code', q: 'Use partial batch responses so one bad message doesn’t retry the whole batch.',
        src: 'func handle(ctx context.Context, ev events.SQSEvent) (\n\tevents.SQSEventResponse, error,\n) {\n\tvar resp events.SQSEventResponse\n\tfor _, r := range ev.Records {\n\t\tif err := process(ctx, r); err != nil {\n\t\t\tresp.BatchItemFailures = append(resp.BatchItemFailures,\n\t\t\t\tevents.SQSBatchItemFailure{ItemIdentifier: ⟦1⟧})\n\t\t}\n\t}\n\treturn resp, ⟦2⟧\n}',
        blanks: [{ o: ['r.MessageId', 'r.Body', 'r.ReceiptHandle'], a: 0, why: 'SQS wants the message ID of each failure.' }, { o: ['nil', 'errors.New("batch failed")', 'ctx.Err()'], a: 0, why: 'Returning an error would retry the whole batch, successes included.' }] },
      { type: 'choice', q: 'Patients already got duplicates. Anything in the code too?', opts: [
        { t: 'Make sending idempotent: record “reminder sent for fup_X on date D” with a conditional write before sending', s: { c: 2 }, fb: 'SQS is at-least-once even when configured well. Dedupe anyway.' },
        { t: 'No, the config fix is enough', s: { c: 0 }, fb: 'Standard queues can still deliver twice.' }] }
    ] });

  sim({ id: 'n-plus-one', emoji: '🐌', title: 'The slow orders page', mins: 7,
    blurb: 'GET /v1/orders takes 4 seconds for patients with lots of orders.',
    debrief: 'One query per item in a loop is the N+1 problem. Batch the lookups, and measure before and after.',
    steps: [
      { type: 'brief', from: 'Trace', via: 'dash', text: '`GET /v1/orders` for cus_12: **4.1s**\n└ dynamodb.Query orders · 18ms\n└ dynamodb.GetItem products × **212** · 3.9s' },
      { type: 'review', q: 'Find the cause in the handler.', file: 'orders.go', dim: 'c',
        lines: ['orders, err := repo.ListOrders(ctx, customerID)', 'if err != nil {', '\treturn err', '}', 'for i, o := range orders {', '\tp, err := repo.GetProduct(ctx, o.VMPID)', '\tif err != nil {', '\t\treturn err', '\t}', '\torders[i].ProductName = p.Name', '}'],
        bugs: { 5: 'One GetItem per order: 212 round trips. Collect the IDs and fetch them in one BatchGetItem.' } },
      { type: 'code', q: 'Batch it.',
        src: 'ids := make([]string, 0, len(orders))\nseen := map[string]bool{}\nfor _, o := range orders {\n\tif !seen[o.VMPID] {\n\t\tseen[o.VMPID] = true\n\t\tids = ⟦1⟧\n\t}\n}\nproducts, err := repo.⟦2⟧(ctx, ids) // map[id]Product\nif err != nil {\n\treturn err\n}\nfor i := range orders {\n\torders[i].ProductName = products[orders[i].VMPID].Name\n}',
        blanks: [{ o: ['append(ids, o.VMPID)', 'ids + o.VMPID', 'append(o.VMPID, ids)'], a: 0, why: 'Collect unique IDs.' }, { o: ['BatchGetProducts', 'GetProduct', 'ScanProducts'], a: 0, why: 'One BatchGetItem fetches up to 100 keys per call.' }] },
      { type: 'choice', q: 'How do you show it worked?', opts: [
        { t: 'Compare traces before and after for the same customer in staging, and put both numbers in the PR', s: { c: 2, m: 2 }, fb: 'Evidence beats “feels faster”.' },
        { t: 'Say “should be faster now”', s: { m: 0 }, fb: 'Measure it.' }] },
      { type: 'choice', q: 'Product names rarely change. Worth caching?', opts: [
        { t: 'Maybe later: first ship the batch fix, then add a short cache only if traces still show product lookups dominating', s: { d: 2, c: 1 }, fb: 'Fix the obvious problem, measure, then decide. Caches bring invalidation problems.' },
        { t: 'Yes, add Redis now as well', s: { d: 0 }, fb: 'Another moving part before you know you need it.' }] }
    ] });

  sim({ id: 'break-down', emoji: '🧩', title: 'Break down a scary ticket', mins: 7,
    blurb: 'A vague ticket lands on you. Turn it into a plan you can start today.',
    debrief: 'Find the unknowns, ask specific questions, split by things that can ship on their own, and start with the riskiest part.',
    steps: [
      { type: 'brief', from: 'JH-760', via: 'ticket', text: '**Let patients pause their repeat prescriptions**\n\nPatients going on holiday want to pause repeats for up to 3 months. Paused repeats should not generate orders or reminders.' },
      { type: 'choice', q: 'Which question do you ask product first?', opts: [
        { t: '“What happens to an order already in progress when they pause? And do pharmacists need to see paused patients?”', s: { m: 3, c: 1 }, fb: 'Edge cases that change the design. Ask these early.' },
        { t: '“What colour is the pause button?”', s: { m: 0 }, fb: 'Not a backend question, and not the risky part.' },
        { t: 'No questions, start coding', s: { m: 0, d: 1 }, fb: 'You’ll find these questions mid-PR instead.' }] },
      { type: 'order', q: 'Order the sub-tasks so each can ship on its own.', items: ['Add `pausedUntil` to the repeat record (no behaviour change)', 'Skip paused repeats in the nightly order job', 'Skip paused repeats in the reminder job', 'Add `PATCH /v1/repeats/{id}` with a `pausedUntil` field and validation', 'Show paused state in the pharmacist back office'], dim: 'd',
        why: 'Data first, then the jobs that read it, then the API that writes it, then the UI. Each step is safe to deploy alone.' },
      { type: 'code', q: 'Validate the pause request.',
        src: 'max := now.AddDate(0, ⟦1⟧, 0)\nif req.PausedUntil.Before(now) || req.PausedUntil.After(max) {\n\twriteError(w, ⟦2⟧, "pausedUntil must be within 3 months")\n\treturn\n}',
        blanks: [{ o: ['3', '90', '0'], a: 0, why: '`AddDate(years, months, days)`: three months.' }, { o: ['http.StatusBadRequest', 'http.StatusInternalServerError', 'http.StatusNotFound'], a: 0, why: 'The client sent invalid input: 400.' }] },
      { type: 'choice', q: 'Estimating in refinement: the team says 3, you think 8. You…', opts: [
        { t: 'Say why: “I’m worried about the nightly job, it has no tests. Am I missing something?”', s: { m: 3 }, fb: 'Different estimates are information. Surface the risk you see.' },
        { t: 'Change your vote to 3 to fit in', s: { m: 0 }, fb: 'The team loses the one risk you spotted.' }] }
    ] });
})();
