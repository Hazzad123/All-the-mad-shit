/* Module: pb-landscape — The Domain & the Platform (Project Bootcamp).  Schema: docs/CONTENT_GUIDE.md.  Check with: node tools/validate.mjs pb-landscape */

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('pb-pharmacy-lingo', {
  eli5: 'Pharmacy tickets mix tech words with health words. Learn the twelve or so health words — prescription, nomination, VMP, NMS — and half the ticket suddenly makes sense.',

  cards: [
    { kind: 'concept', title: 'Why the domain words matter',
      body: `A ticket says: *"Exclude prospects. Dedupe medicines by VMP. Only patients who nominated us via EPS."*

        Every word there is doing work. If you don't know what a **prospect** or a **VMP** is, you can't tell whether the code is right, you can't write the test, and you can't ask a sensible question in refinement.

        Backend developers on health products don't need to be pharmacists. But the ones who learn the **domain language** early get trusted faster, because they stop asking "what does this mean?" and start asking "what happens when…?".

        This lesson is the short dictionary for a pharmacy platform. The examples use **Juniper Health**, a made-up online pharmacy.` },

    { kind: 'metaphor', title: 'A prescription is a parcel with a paper trail',
      body: `Think of a prescription as an **order form** that travels.

        The **GP** (the doctor) fills in the form. In England it travels electronically to the pharmacy the patient chose, a bit like a parcel routed to a delivery address you set up once. The **pharmacist** checks the form is safe for this patient, then **dispenses**: picks, labels and packs the medicine. It is then posted to the patient or collected from a branch.

        Every step leaves a record, because medicines are regulated and mistakes can hurt people.

        Where the metaphor stops: a parcel can be delivered by anyone, but a prescription must be clinically checked by a pharmacist. Software supports that check; it never replaces it.` },

    { kind: 'steps', title: 'The life of a prescription',
      body: 'Tap through the journey. Each step is something your services might store, react to or report on.',
      steps: [
        { title: '1. Prescribed', body: 'A GP prescribes a medicine. Many prescriptions are **repeat prescriptions**, reissued regularly for long-term conditions.' },
        { title: '2. Sent electronically', body: 'The **Electronic Prescription Service (EPS)** sends it to the patient’s **nominated pharmacy**, the pharmacy they chose to receive their prescriptions.' },
        { title: '3. Checked and dispensed', body: 'A pharmacist clinically checks it, then the medicine is picked, labelled and packed. The pharmacy records it in the **patient medication record (PMR)**.' },
        { title: '4. Delivered or collected', body: 'An online pharmacy posts it (**direct-to-patient**, often shortened to D2P) and tracks the delivery. A branch hands it over at the counter.' },
        { title: '5. Followed up', body: 'If the medicine is new for a long-term condition, the patient may be offered a follow-up service such as the **New Medicine Service**.' }
      ] },

    { kind: 'compare', title: 'Patient, customer, prospect',
      body: 'These words sound alike in meetings, but your systems treat them very differently.',
      cols: ['Who they are', 'What exists in your systems'],
      rows: [
        ['Patient', 'A person receiving care or medicine', 'Prescriptions, deliveries, medicine history'],
        ['Customer', 'A person with an account in your app', 'A user record, profile, sign-in identity'],
        ['Prospect', 'Started signing up; proved they own an email', 'A short-lived record or token, no account yet'],
        ['Representative', 'A carer or relative acting for a patient', 'Contact details linked to someone else’s care']
      ] },

    { kind: 'code', title: 'Medicine identifiers: dm+d, VMP and AMP',
      body: `The NHS keeps a shared catalogue called the **Dictionary of Medicines and Devices (dm+d)**. Systems pass its codes around instead of medicine names, because names are ambiguous. Two levels matter most: the **VMP** (the generic product, such as "Amlodipine 5mg tablets") and the **AMP** (one supplier’s actual product). Tap the lines.`,
      code: { lang: 'json', src: `
        {
          "eventType": "order.delivered",
          "orderId": "ord_81f2",
          "patientId": "pat_4410",
          "items": [
            { "vmpId": "319283006", "quantity": 28 },
            { "vmpId": "321208007", "quantity": 56 }
          ],
          "deliveredAt": "2027-01-06T10:42:00Z"
        }` },
      notes: {
        2: 'An **event type** in past tense: something that already happened. Other services react to it.',
        4: 'An internal ID, not a name. This event deliberately carries **no contact details**: whoever needs them can ask the service that owns them.',
        6: 'A **VMP** code from dm+d. Comparing VMPs means two brands of the same generic medicine count as the same medicine. (The codes here are illustrative.)',
        9: 'A timestamp in **UTC** with a `Z` on the end. Always store and compare times in UTC.'
      } },

    { kind: 'concept', title: 'The New Medicine Service, for developers',
      body: `The **New Medicine Service (NMS)** is an NHS service in England. When a patient starts certain medicines for a long-term condition, a pharmacist offers a few short conversations over the first weeks to help them take it properly. Pharmacies are paid for completed services.

        What it means for a backend:
        - an **eligibility list**: which medicines qualify
        - a rule for **"new"**: for example, not supplied to this patient in the last six months (your team defines the exact rule)
        - **one invitation per patient**, even if two eligible medicines arrive in one delivery
        - **opt-in to be contacted** is not the same as **clinical consent**, which the pharmacist takes in the first call

        Product proposals will use exactly these words. Now you know them.` },

    { kind: 'pitfall', title: 'Health data is special category data',
      body: `Under UK data protection law, **health data is "special category data"**: it needs stronger protection than an email address does. A list of someone’s medicines, or even the fact that they were invited to a medicine follow-up, can reveal a health condition.

        Practical rules that follow:
        - put **IDs, not personal details**, in events and logs
        - fetch contact details from their owner when needed, rather than copying them everywhere
        - prefer **controlled storage** (such as a locked-down S3 bucket with expiring links) over emailing spreadsheets
        - a wrong medicine name in a patient email is a **clinical risk**, not just a typo

        The lesson "Health Data, Secrets & Safe Defaults" goes deeper.` },

    { kind: 'tip', title: 'What to search for',
      body: `When a pharmacy word stops you, search like this:

        - \`EPS electronic prescription service how it works\`
        - \`dm+d VMP AMP VTM explained\`
        - \`New Medicine Service pharmacy service specification\`
        - \`UK GDPR special category data health\`
        - \`NHS number format\`

        Read: the NHS England pages on the Electronic Prescription Service and the New Medicine Service, and the NHS Business Services Authority’s dm+d pages. For your own company’s words, check the team wiki first, then ask: product people love explaining their domain.` }
  ],

  activities: [
    { type: 'order', after: 2, prompt: 'Put the life of a prescription in order.',
      items: ['A GP prescribes the medicine', 'EPS sends it to the nominated pharmacy', 'A pharmacist checks and dispenses it', 'It is delivered to the patient', 'The patient is offered a follow-up service'],
      explain: 'Prescribe, send, check and dispense, deliver, follow up. Each step is a place where your services might store data or react to an event.' },

    { type: 'match', after: 3, prompt: 'Match each word to what it means.',
      pairs: [['EPS', 'Sends prescriptions electronically to a pharmacy'], ['Nominated pharmacy', 'The pharmacy a patient chose for their prescriptions'], ['VMP', 'A generic medicine product in the NHS dictionary'], ['PMR', 'The pharmacy’s record of what a patient was supplied'], ['Prospect', 'Proved they own an email, but has no account yet']] },

    { type: 'mcq', after: 4, q: 'Why do systems compare medicines by VMP code rather than by product name?',
      options: ['Codes are unambiguous; names vary between brands', 'Names are personal data and cannot be stored', 'VMP codes are shorter, so they save storage', 'Pharmacists are not allowed to read medicine names'],
      answer: 0,
      why: [null, 'Medicine names are not personal data on their own. The problem is that one medicine has many names.', 'Size has nothing to do with it. Codes are used because they are precise.', 'Pharmacists read medicine names all day. Codes exist for machines to compare reliably.'],
      explain: 'One generic medicine can appear under several brand and supplier names. Comparing VMP codes means "the same medicine" really is the same medicine.' },

    { type: 'tf', statement: 'Two different brands of the same generic medicine share the same VMP.', answer: true,
      explain: 'True. Each brand or supplier’s product is a separate AMP, but they all sit under the same VMP. That is why "is this medicine new for the patient?" checks usually compare VMPs.' },

    { type: 'tf', statement: 'A patient opting in to be contacted about the New Medicine Service counts as their clinical consent for the consultation.', answer: false,
      explain: 'False. The opt-in only says "you may contact me about this service". The pharmacist takes clinical consent at the start of the first consultation. Mixing the two up in code or copy is a real risk.' },

    { type: 'bucket', prompt: 'Sort each piece of data by how carefully it must be handled.', buckets: ['Health data (special category)', 'Personal data', 'Not personal data'],
      items: [['A patient’s list of medicines', 0], ['Whether a patient opted in to a medicine follow-up', 0], ['A patient’s email address', 1], ['A delivery postcode linked to a customer', 1], ['A dm+d VMP code on its own', 2], ['The number of deliveries made yesterday', 2]],
      explain: 'Anything that reveals health is special category data, including an opt-in to a medicine service. Contact details are personal data. A medicine code or a daily total with no person attached is not personal.' },

    { type: 'short', q: 'How many digits does an NHS number have?', accept: ['10', 'ten'],
      explain: 'An NHS number is a 10-digit identifier for a patient in England, Wales and the Isle of Man. If a ticket mentions validating one, there is also a check digit rule to look up.' },

    { type: 'scenario', title: 'A ticket full of pharmacy words', intro: 'Your first ticket at Juniper Health reads: *"Follow-up invites: exclude prospects, dedupe by VMP, max one invite per patient per delivery."* Your tech lead asks what you think it means.',
      meters: { Understanding: 40, 'Team confidence': 50 },
      steps: [
        { text: 'What does "exclude prospects" most likely mean here?',
          choices: [
            { label: 'Do not invite people who have only verified an email', feedback: 'Right. Prospects have no account and no prescriptions, so they can never be eligible.', score: 2, effects: { Understanding: 20, 'Team confidence': 10 } },
            { label: 'Do not invite patients who have never ordered before', feedback: 'Close, but "prospect" usually means signed up partway, not "first order". Worth confirming in the ticket.', score: 1, effects: { Understanding: 5 } },
            { label: 'Skip anyone whose email looks fake', feedback: 'That is validation, not what "prospect" means.', score: 0, effects: { Understanding: -10 } }
          ] },
        { text: 'A delivery contains two brands of the same generic medicine. How many invitations?',
          choices: [
            { label: 'One: same VMP, and one invite per patient anyway', feedback: 'Exactly. Both rules point the same way.', score: 2, effects: { Understanding: 15, 'Team confidence': 10 } },
            { label: 'Two: they are different products', feedback: 'Different AMPs, but the same VMP, and the ticket says one invite per patient.', score: 0, effects: { 'Team confidence': -10 } }
          ] },
        { text: 'You are unsure whether a carer’s email should receive the invite. What do you do?',
          choices: [
            { label: 'Ask in the ticket, with the specific case written out', feedback: 'Good. A written question with an example gets a fast, clear answer and helps the next person.', score: 2, effects: { 'Team confidence': 15 } },
            { label: 'Send it to the carer: they look after the patient', feedback: 'A guess about health data recipients is risky. Ask first.', score: 0, effects: { 'Team confidence': -15 } },
            { label: 'Leave carers out without mentioning it', feedback: 'Safer than guessing, but silent decisions surprise people later.', score: 1 }
          ] }
      ],
      outro: 'Domain words are only scary until you know them. Asking about the edge cases is what makes you useful.' }
  ],

  flashcards: [
    { q: 'What does EPS do?', a: 'Sends prescriptions electronically from the GP to the patient’s nominated pharmacy.' },
    { q: 'VMP vs AMP?', a: 'VMP is the generic product (e.g. "Amlodipine 5mg tablets"); AMP is one supplier’s actual product.' },
    { q: 'What is a prospect?', a: 'Someone who has started signing up and proved they own an email, but has no account yet.' },
    { q: 'Is an opt-in to be contacted the same as clinical consent?', a: 'No. Clinical consent is taken by the pharmacist in the consultation.' },
    { q: 'Why is health data treated specially?', a: 'It is special category data under UK data protection law, so it needs stronger protection.' }
  ],

  glossary: [
    { term: 'Electronic Prescription Service', aka: ['EPS'], def: 'The NHS service in England that sends prescriptions electronically from a prescriber to a pharmacy.' },
    { term: 'Nominated pharmacy', aka: ['nomination'], def: 'The pharmacy a patient has chosen to receive their electronic prescriptions automatically.' },
    { term: 'Dictionary of Medicines and Devices', aka: ['dm+d'], def: 'The NHS catalogue of medicines and devices, with a code for each, used so systems agree on exactly which medicine is meant.' },
    { term: 'Virtual Medicinal Product', aka: ['VMP'], def: 'A generic medicine in dm+d, such as "Amlodipine 5mg tablets", independent of brand or supplier.' },
    { term: 'Actual Medicinal Product', aka: ['AMP'], def: 'One supplier’s specific product in dm+d. Several AMPs can belong to one VMP.' },
    { term: 'New Medicine Service', aka: ['NMS'], def: 'An NHS service in England where a pharmacist supports a patient through the first weeks of a new medicine for a long-term condition.' },
    { term: 'Patient medication record', aka: ['PMR'], def: 'The pharmacy system’s record of what medicines a patient has been supplied.' },
    { term: 'Special category data', def: 'Personal data that needs extra protection under UK data protection law, including health data.' }
  ],

  takeaways: [
    'Learn the domain words early: they turn ticket text into requirements you can test.',
    'Prescriptions flow: prescribed, sent by EPS, checked and dispensed, delivered, sometimes followed up.',
    'Compare medicines by dm+d code (usually VMP), never by name.',
    'Health data is special category data: IDs in events, details fetched from their owner, nothing personal in logs.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('pb-read-architecture', {
  eli5: 'An architecture diagram is a map: boxes are services, arrows are calls or messages. Learn the icons and three questions, and you can read any diagram your team shows you.',

  cards: [
    { kind: 'concept', title: 'You will be shown a diagram on day one',
      body: `Almost every team has one: a board full of orange, pink and purple boxes with arrows between them. Someone will walk you through it quickly, and it is easy to nod along and understand nothing.

        You don't need to memorise it. You need to be able to answer three questions about any feature on it:

        1. **What triggers it?** A user request, an event, a schedule?
        2. **Where does the data live?** Which table, bucket or service is the source of truth?
        3. **What happens when something fails?** Retries, a dead-letter queue, an alert, nothing at all?

        Ask those three out loud and you will look like you have done this before.` },

    { kind: 'metaphor', title: 'A railway map',
      body: `Read the diagram like a railway map.

        **Stations** are the services and stores: functions, tables, buckets. **Tracks** are the arrows: calls and messages. Some trains are **timetabled**: a schedule fires every morning at seven. Some wait at a **platform** until a train has room: that is a queue. A **siding** is where broken-down trains go so they don't block the line: that is a dead-letter queue.

        Where the metaphor stops: trains carry the same people end to end, but data often changes shape at every station. Always ask what the message looks like on each arrow.` },

    { kind: 'compare', title: 'The AWS boxes you will see most',
      body: 'Colours follow AWS’s own icon set: orange for compute, pink for messaging, purple for networking and APIs, green for storage, blue for databases.',
      cols: ['What it is', 'You will hear'],
      rows: [
        ['API Gateway', 'The front door for HTTP requests', '"the gateway", "the API"'],
        ['Lambda', 'A function that runs per event', '"the lambda", "the handler"'],
        ['SQS + DLQ', 'A queue, and where failed messages go', '"the queue", "the DLQ"'],
        ['DynamoDB', 'A key-value table', '"the Dynamo table", "the store"'],
        ['EventBridge', 'An event bus and schedules', '"the bus", "the cron"'],
        ['S3', 'File storage in buckets', '"the bucket"'],
        ['SES / SendGrid', 'Sending email', '"the mailer"'],
        ['Kinesis', 'A stream of events, often for analytics', '"the stream"'],
        ['Cognito', 'User accounts and sign-in', '"the user pool"']
      ] },

    { kind: 'diagram', title: 'A follow-up feature at Juniper Health',
      body: 'This is a simplified version of the kind of diagram you will be shown. Follow the arrows from the delivery event to the pharmacist’s report.',
      nodes: [
        { id: 'deliv', label: 'Deliveries service', x: 0, y: 0 },
        { id: 'bus', label: 'pharmacy-events bus', x: 1, y: 0, tone: 'accent' },
        { id: 'intake', label: 'Intake queue + DLQ', x: 2, y: 0, tone: 'warn' },
        { id: 'proc', label: 'Processor Lambda', x: 2, y: 1 },
        { id: 'store', label: 'Follow-up table', x: 3, y: 1, tone: 'info' },
        { id: 'sched', label: 'Daily schedule', x: 1, y: 2, tone: 'accent' },
        { id: 'sender', label: 'Sender Lambda', x: 2, y: 2 },
        { id: 'profile', label: 'Customer profile API', x: 3, y: 2 },
        { id: 'mail', label: 'Email provider', x: 2, y: 3 },
        { id: 'report', label: 'Reports bucket (S3)', x: 3, y: 3, tone: 'good' }
      ],
      edges: [
        { from: 'deliv', to: 'bus', label: 'order.delivered' },
        { from: 'bus', to: 'intake', label: 'rule match' },
        { from: 'intake', to: 'proc', label: 'batches' },
        { from: 'proc', to: 'store', label: 'eligible?' },
        { from: 'sched', to: 'sender', label: '07:00' },
        { from: 'sender', to: 'store', label: 'who to invite' },
        { from: 'sender', to: 'profile', label: 'contact details' },
        { from: 'sender', to: 'mail', label: 'invite + link' },
        { from: 'store', to: 'report', label: 'daily CSV' }
      ] },

    { kind: 'concept', title: 'Two kinds of arrow: synchronous and asynchronous',
      body: `Arrows are not all the same.

        A **synchronous** arrow is a call that **waits for an answer**: the sender Lambda calls the customer profile API and cannot carry on until it replies. If the API is slow, the Lambda is slow; if it fails, the Lambda sees the error straight away.

        An **asynchronous** arrow is **fire and forget**: the deliveries service puts an event on the bus and moves on. Someone else processes it later. Failures happen out of sight, so they need retries, a dead-letter queue and an alarm, or they will be silently lost.

        When you trace a feature, label each arrow "waits" or "doesn't wait". It tells you where latency and failures will show up.` },

    { kind: 'steps', title: 'Tracing one feature through the diagram',
      body: 'Do this out loud the first time someone shows you a diagram.',
      steps: [
        { title: '1. Find the trigger', body: 'A user request (API Gateway), an event (a bus or queue) or a schedule (a clock icon).' },
        { title: '2. Follow the data', body: 'At each arrow ask: what is in this message, and does the sender wait?' },
        { title: '3. Find where it is stored', body: 'Which table or bucket is the **system of record** for this feature?' },
        { title: '4. Find the outputs', body: 'Emails, reports, events for other teams, analytics.' },
        { title: '5. Ask about failure', body: 'For every asynchronous arrow: what retries it, where do failures go, who gets alerted?' }
      ] },

    { kind: 'pitfall', title: 'Diagrams lie by omission',
      body: `A diagram is a sketch made at one point in time. It usually leaves out:

        - **permissions** (IAM roles): the reason a Lambda gets "AccessDenied"
        - **retries and dead-letter queues** that were added later
        - **environments**: dev, UAT and prod each have their own copies of everything
        - **things that changed** after the diagram was drawn

        Use the diagram to get oriented, then confirm the details in the **infrastructure-as-code** folder (Terraform, CDK or Serverless config) and the code itself. If you find a difference, mention it: updating the diagram is a great first contribution.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`AWS architecture icons\` (to recognise boxes)
        - \`SQS dead-letter queue redrive\`
        - \`EventBridge rule vs EventBridge Scheduler\`
        - \`synchronous vs asynchronous communication microservices\`
        - \`DynamoDB single table design access patterns\`

        Read: the AWS Architecture Center’s icon pages, and the SQS and EventBridge developer guides. In your codebase, search the infrastructure folder for the resource names you see on the diagram.` }
  ],

  activities: [
    { type: 'match', after: 2, prompt: 'Match each AWS service to its job on the diagram.',
      pairs: [['API Gateway', 'Receives HTTP requests from the app'], ['SQS', 'Holds messages until a worker is ready'], ['DynamoDB', 'Stores records by key'], ['EventBridge', 'Routes events and runs schedules'], ['S3', 'Stores files such as daily reports']] },

    { type: 'bucket', after: 4, prompt: 'Does the sender wait for an answer?', buckets: ['Synchronous (waits)', 'Asynchronous (doesn’t wait)'],
      items: [['The app calls POST /v4/auth/code/start', 0], ['A Lambda fetches contact details from another service’s API', 0], ['A Lambda calls the email provider’s HTTP API', 0], ['The deliveries service puts an event on the bus', 1], ['A message is sent to an SQS queue', 1], ['A schedule fires at 07:00', 1]],
      explain: 'HTTP calls wait for a reply. Events, queue messages and schedules are fire and forget: the work happens later, so failures need retries, a DLQ and alerts.' },

    { type: 'order', after: 5, prompt: 'Put the steps for tracing a feature in order.',
      items: ['Find what triggers it', 'Follow the data along each arrow', 'Find where it is stored', 'Find the outputs', 'Ask what happens when something fails'],
      explain: 'Trigger, data, storage, outputs, failure. The last question is the one that makes people realise you have done this before.' },

    { type: 'spot', prompt: 'This is a written description of a pipeline. Tap the line that is the biggest reliability risk.',
      code: { lang: 'text', src: `
        1. Deliveries service publishes order.delivered to the bus
        2. A rule sends matching events to the intake queue
        3. The intake queue has no dead-letter queue configured
        4. The processor Lambda reads batches of 10 from the queue
        5. It writes one follow-up record per patient to the table` },
      lines: [3],
      explain: 'Without a dead-letter queue, a message that keeps failing is retried until it expires and then disappears. Nobody finds out a patient was never invited. A DLQ plus an alarm on it makes failures visible.' },

    { type: 'mcq', q: 'An EventBridge rule uses the schedule `cron(0 7 * * ? *)`. In British Summer Time, when does it run?',
      options: ['At 08:00 — rule schedules use UTC', 'At 07:00 — it follows local time', 'At 06:00 — it runs an hour early', 'It depends on the Lambda’s memory'],
      answer: 0,
      why: [null, 'EventBridge rules run on UTC. (EventBridge Scheduler can be given a time zone.)', 'BST is UTC+1, so 07:00 UTC is 08:00 BST, not 06:00.', 'Memory affects speed and cost, never the schedule.'],
      explain: 'EventBridge rule schedules are in UTC. 07:00 UTC is 08:00 in British Summer Time. If a report "arrives an hour late every summer", this is why. EventBridge Scheduler supports time zones if you need local time.' },

    { type: 'tf', statement: 'When an arrow points into a queue, the sender usually does not wait for the work to finish.', answer: true,
      explain: 'True. Sending to a queue is asynchronous: the sender carries on and a worker processes the message later. That decoupling is the point, and it is also why failures need a DLQ and an alarm.' },

    { type: 'scenario', title: 'Your first architecture walkthrough', intro: 'Your tech lead shares the follow-up feature diagram on a call and says: "Any questions?"',
      meters: { Understanding: 40, Credibility: 40 },
      steps: [
        { text: 'What do you ask first?',
          choices: [
            { label: '"What triggers this, and where is the data stored?"', feedback: 'A strong opener. It gets the two most important facts on the table.', score: 2, effects: { Understanding: 20, Credibility: 15 } },
            { label: '"Why Lambda and not containers?"', feedback: 'A fair question for later. Right now, understanding comes before debating choices.', score: 1, effects: { Credibility: 5 } },
            { label: 'Nothing: you will work it out from the code', feedback: 'You will, but slowly. A five-minute question saves hours.', score: 0, effects: { Understanding: -10 } }
          ] },
        { text: 'You notice the intake queue has no DLQ on the diagram. What do you say?',
          choices: [
            { label: '"Is there a DLQ on the intake queue? I can’t see one."', feedback: 'Perfect: a question, not an accusation. Either it exists and the diagram is stale, or you just found a real gap.', score: 2, effects: { Credibility: 20, Understanding: 10 } },
            { label: '"This design is unreliable."', feedback: 'You may be right, but you might also be looking at an old diagram. Ask first.', score: 0, effects: { Credibility: -15 } }
          ] },
        { text: 'The tech lead asks you to explain the flow back in your own words.',
          choices: [
            { label: 'Walk trigger → data → storage → outputs → failure', feedback: 'That structure makes even a nervous explanation clear.', score: 2, effects: { Understanding: 15, Credibility: 15 } },
            { label: 'List every box from left to right', feedback: 'Accurate, but it hides the story. Follow the data instead.', score: 1, effects: { Understanding: 5 } }
          ] }
      ],
      outro: 'You don’t need to know everything. Three good questions and a clear explanation back put you ahead of most new starters.' },

    { type: 'explain', prompt: 'Explain to a teammate what a dead-letter queue is for, and what you would check if one started filling up.',
      model: 'A dead-letter queue (DLQ) catches messages that failed processing too many times, so they are not lost or retried forever. If it starts filling up, I would read a few messages to see what they have in common, check the processor’s logs for the error, fix the cause, and then redrive the messages back to the main queue. There should be an alarm on the DLQ so we notice quickly.',
      keywords: ['failed', 'retries', 'messages', 'logs', 'fix', 'redrive', 'alarm'] }
  ],

  flashcards: [
    { q: 'Three questions to ask about any feature on a diagram?', a: 'What triggers it? Where is the data stored? What happens when something fails?' },
    { q: 'Synchronous vs asynchronous arrow?', a: 'Synchronous waits for an answer (an HTTP call). Asynchronous is fire and forget (an event, a queue message, a schedule).' },
    { q: 'What is a DLQ for?', a: 'It catches messages that failed too many times, so they can be inspected, fixed and redriven instead of lost.' },
    { q: 'What time zone do EventBridge rule schedules use?', a: 'UTC. 07:00 UTC is 08:00 in British Summer Time.' },
    { q: 'What do diagrams usually leave out?', a: 'Permissions, retries and DLQs, environments, and anything that changed since they were drawn.' }
  ],

  glossary: [
    { term: 'UTC', def: 'Coordinated Universal Time: the time zone servers, logs and schedules should use. The UK is on UTC in winter and UTC+1 in summer.' },
    { term: 'Architecture diagram', def: 'A drawing of a system’s services, stores and the calls or messages between them.' },
    { term: 'Synchronous call', def: 'A call where the caller waits for the answer before carrying on, such as an HTTP request.' },
    { term: 'Asynchronous message', def: 'A message sent without waiting for the work to be done, such as an event or a queue message.' },
    { term: 'EventBridge rule', def: 'A rule that matches events on an event bus and sends them to targets, or runs on a schedule in UTC.' },
    { term: 'Infrastructure folder', aka: ['infra folder'], def: 'The part of a repository with the infrastructure-as-code (Terraform, CDK or Serverless config) that creates the cloud resources.' },
    { term: 'Source of truth', def: 'The one place whose copy of some data is considered correct when copies disagree.' }
  ],

  takeaways: [
    'For any feature, ask: what triggers it, where is the data, what happens on failure?',
    'Label arrows as waiting (synchronous) or fire-and-forget (asynchronous): it shows where latency and failures appear.',
    'Every asynchronous step needs retries, a dead-letter queue and an alarm.',
    'Diagrams go stale: confirm in the infrastructure code, and fix the diagram when you find a difference.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('pb-service-map', {
  eli5: 'A real product is lots of small services, each owning its own data. Your job is to know who owns what, and whether to call them or listen for their events.',

  cards: [
    { kind: 'concept', title: 'Why there are so many services',
      body: `Juniper Health’s app looks like one product to patients. Behind it are a dozen services, each owned by a team:

        - **accounts-auth**: sign-in, codes, tokens
        - **customer-profile**: names, contact details, preferences
        - **deliveries**: orders, dispatch, tracking
        - **prescriptions**: the link to EPS and the pharmacy system
        - **notifications**: emails, push, in-app messages
        - **medicine-followup**: the new follow-up feature

        Each deploys on its own schedule, has its own repository and its own tables. That lets teams move independently. It also means that to change one feature, you often need to understand three services and how they talk.` },

    { kind: 'metaphor', title: 'Departments in a hospital',
      body: `Think of each service as a **department**.

        Reception checks who you are (auth). Medical records keeps your details (customer profile). The pharmacy prepares your medicine (deliveries). The post room sends letters (notifications).

        Each department keeps **its own files** and is the authority on them. When the pharmacy needs your address, it **asks medical records**; it doesn't keep a photocopy that goes out of date. Sometimes a department just **leaves a note** in a shared tray ("patient 4410’s order was delivered") and whoever cares picks it up: that is an event.

        Where the metaphor stops: hospital departments share one building and one director. Services share nothing but the network, so every call can fail.` },

    { kind: 'compare', title: 'Two ways services talk',
      body: 'Most features use both. Knowing which one is in play tells you how failures behave.',
      cols: ['HTTP call', 'Event'],
      rows: [
        ['Does the caller wait?', 'Yes', 'No'],
        ['Coupling', 'Caller must know the other service', 'Publisher doesn’t know who listens'],
        ['If the other side is down', 'Caller gets an error now', 'Event waits or retries later'],
        ['Good for', 'Questions: "what is this patient’s email?"', 'News: "this order was delivered"'],
        ['Example', 'GET /v1/customers/{id}/contact', 'order.delivered on the events bus']
      ] },

    { kind: 'concept', title: 'The system of record',
      body: `For each piece of data, exactly **one service is the system of record**: its copy is the correct one.

        Customer profile owns contact details. Deliveries owns delivery status. The follow-up service owns opt-in responses.

        Other services either **ask** (an HTTP call when they need it) or keep a **copy updated by events**. Asking is simpler and keeps personal data in one place, which matters a lot for health data. Copies are faster but drift out of date and spread personal data around.

        A good default for a new feature: store **IDs** in your own tables, and fetch details like email addresses from their owner at the moment you need them.` },

    { kind: 'code', title: 'A thin proxy',
      body: 'Sometimes a client can’t call a service directly, for example a signed-up-but-not-yet-registered user who has no Cognito token. A **thin proxy** in your service checks *its* token, then forwards the request with service credentials. Tap the lines.',
      code: { lang: 'go', src: `
        func (h *Onboarding) Addresses(w http.ResponseWriter, r *http.Request) {
            if _, err := h.tokens.Verify(r.Header.Get("Authorization")); err != nil {
                writeError(w, http.StatusUnauthorized, "invalid onboarding token")
                return
            }
            postcode := r.URL.Query().Get("postcode")
            ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
            defer cancel()

            addrs, err := h.addressLookup.ByPostcode(ctx, postcode)
            if err != nil {
                writeError(w, http.StatusBadGateway, "address lookup failed")
                return
            }
            writeJSON(w, http.StatusOK, addrs)
        }` },
      notes: {
        2: 'The proxy checks **its own** short-lived token first. Without this, anyone on the internet could use your service to reach an internal one.',
        6: 'Only the needed input is passed on. The proxy adds nothing else: that is what makes it *thin*.',
        7: 'Always put a **timeout** on calls to other services, so a slow dependency can’t hang your request forever.',
        10: 'The client for the other service attaches its own service credentials. The user’s token is never forwarded.',
        12: '`502 Bad Gateway` says "something behind me failed", which is honest and helps whoever debugs it.'
      } },

    { kind: 'concept', title: 'Versioned routes and one shared backend',
      body: `You will see routes like \`/v3/me\` and \`/v4/auth/code/start\`. The number is the **API version**.

        Versions exist because the **mobile app and the website share the backend**, and installed apps update slowly: some patients will run a months-old version. So when a team needs a different request or response shape, it often adds a **new version** of a route and leaves the old one working until nobody uses it.

        "All new endpoints go on the v4 prefix" in a design comment means: register your new routes under \`/v4/...\`, don’t change v3. And **web parity** — the app matching the website’s behaviour — is why both clients rely on the same rules in the backend.` },

    { kind: 'steps', title: 'Finding your way to a service you’ve never seen',
      body: 'When a ticket says "update the customer-profile client", here is where to look.',
      steps: [
        { title: 'Service catalogue or wiki', body: 'What the service does, which team owns it, and its repository.' },
        { title: 'README', body: 'How to run it, test it and deploy it. If it is missing or wrong, improving it is a welcome first PR.' },
        { title: 'API spec', body: 'An OpenAPI file (often `openapi.yaml`) describes every route and its request and response shapes.' },
        { title: 'Team channel', body: 'Ask the owning team. A short, specific question gets a quick answer.' },
        { title: 'Runbook and dashboards', body: 'How to tell if it is healthy, and what to do when it isn’t.' }
      ] },

    { kind: 'tip', title: 'What to search for',
      body: `- \`microservices system of record data ownership\`
        - \`API versioning strategies mobile apps\`
        - \`thin proxy pattern backend for frontend\`
        - \`go http client timeout context\`
        - \`OpenAPI specification example\`

        Read: the \`net/http\` and \`context\` package docs on pkg.go.dev. In your company: the service catalogue, each service’s README and its OpenAPI spec.` }
  ],

  activities: [
    { type: 'bucket', after: 2, prompt: 'Should this be an HTTP call or an event?', buckets: ['HTTP call (ask and wait)', 'Event (announce and move on)'],
      items: [['Get a patient’s email address to send an invitation', 0], ['Check an onboarding token is valid', 0], ['Look up addresses for a postcode', 0], ['Tell everyone an order was delivered', 1], ['Announce that a patient opted in', 1], ['Let analytics know a sign-up completed', 1]],
      explain: 'Questions that need an answer now are HTTP calls. News that several services might care about, later, is an event.' },

    { type: 'mcq', after: 3, q: 'The follow-up service needs a patient’s email address to send an invitation. What is the safest default design?',
      options: ['Fetch it from customer-profile when sending', 'Copy it into the delivered event payload', 'Store it in the follow-up table at intake', 'Ask the deliveries service to forward it'],
      answer: 0,
      why: [null, 'Putting personal data in events spreads it to every listener and every log.', 'A copy drifts out of date and puts health-linked personal data in another table.', 'Deliveries doesn’t own contact details. Ask the system of record.'],
      explain: 'Customer profile is the system of record for contact details. Fetching at send time keeps the data current and keeps personal data in one well-protected place.' },

    { type: 'spot', after: 4, prompt: 'This proxy handler works in testing. Tap the line that will hurt in production.',
      code: { lang: 'go', src: `
        func (p *Proxy) Practices(w http.ResponseWriter, r *http.Request) {
            q := url.QueryEscape(r.URL.Query().Get("q"))
            resp, err := http.Get(p.baseURL + "/practices?q=" + q)
            if err != nil {
                writeError(w, http.StatusBadGateway, "practice search failed")
                return
            }
            defer resp.Body.Close()
            w.WriteHeader(resp.StatusCode)
            io.Copy(w, resp.Body)
        }` },
      lines: [3],
      explain: '`http.Get` uses the default client, which has **no timeout**, ignores the request’s context and attaches no service credentials. If the practice service hangs, every request to this endpoint hangs too. Use a client with a timeout and `http.NewRequestWithContext`.' },

    { type: 'tf', statement: 'Two services both storing a copy of a patient’s email is fine as long as both copies get updated eventually.', answer: false,
      explain: 'False. Copies drift, every copy must be protected and deleted on request, and "eventually" can mean an invitation goes to an old address. Prefer one system of record.' },

    { type: 'tf', statement: 'A thin proxy can let a user without a Cognito token reach an internal service, provided the proxy checks its own token first.', answer: true,
      explain: 'True. That is exactly why thin proxies exist in onboarding flows: the proxy authenticates the caller its own way, then calls the internal service with service credentials.' },

    { type: 'order', prompt: 'You need to change a service you have never seen. Put these in a sensible order.',
      items: ['Find it in the service catalogue', 'Read its README', 'Read its API spec', 'Ask the owning team a specific question', 'Check its runbook and dashboards before deploying'],
      explain: 'Catalogue, README, spec, then ask. Check how to tell it is healthy before you change it.' },

    { type: 'match', prompt: 'Match each term to its meaning.',
      pairs: [['System of record', 'The service whose copy of the data is correct'], ['Thin proxy', 'Checks a token, then forwards a request on'], ['API version', 'Lets old and new clients use different shapes'], ['Web parity', 'The app behaves the same as the website'], ['Runbook', 'What to do when a service is unhealthy']] },

    { type: 'scenario', title: 'Where should this data live?', intro: 'Product wants patients to choose a preferred contact channel (email or push) for follow-up invitations. You are asked where it should be stored.',
      meters: { Design: 40, 'Team trust': 50 },
      steps: [
        { text: 'Which service should own "preferred contact channel"?',
          choices: [
            { label: 'Customer profile: it’s a patient preference', feedback: 'Yes. Preferences about contacting a person belong with their contact details, so every feature can use them.', score: 2, effects: { Design: 20, 'Team trust': 10 } },
            { label: 'Medicine-followup: that’s where it is used', feedback: 'It is used there first, but notifications and other features will want it too.', score: 1, effects: { Design: 5 } },
            { label: 'Both, kept in sync', feedback: 'Two owners means two answers when they disagree.', score: 0, effects: { Design: -15 } }
          ] },
        { text: 'Customer profile is another team’s service. What now?',
          choices: [
            { label: 'Raise it with that team, with the use case written down', feedback: 'Right: they own the data model. A clear use case makes it easy for them to say yes.', score: 2, effects: { 'Team trust': 20 } },
            { label: 'Open a PR on their repo without asking', feedback: 'Well meant, but changing another team’s data model without a conversation causes friction.', score: 0, effects: { 'Team trust': -20 } }
          ] }
      ],
      outro: 'Put data with its natural owner, and talk to that team. Data in the wrong place is one of the most expensive mistakes to undo.' }
  ],

  flashcards: [
    { q: 'What is a system of record?', a: 'The one service whose copy of a piece of data is correct.' },
    { q: 'HTTP call or event: "tell everyone an order was delivered"?', a: 'An event. It is news that several services may react to later.' },
    { q: 'What makes a proxy "thin"?', a: 'It only checks the caller and forwards the request; it adds no business logic.' },
    { q: 'Why do routes have versions like /v3 and /v4?', a: 'So new request and response shapes can be added without breaking older app versions still in use.' },
    { q: 'Where do you look first for an unfamiliar service?', a: 'The service catalogue or wiki, then its README and API spec.' }
  ],

  glossary: [
    { term: 'System of record', def: 'The service or store whose copy of a piece of data is the correct one.' },
    { term: 'Service catalogue', def: 'A list of a company’s services with their purpose, owning team, repository and links.' },
    { term: 'Route version', aka: ['v4 prefix', 'handler prefix'], def: 'A number in a URL path, such as /v4/, that lets a new API shape exist alongside the old one.' },
    { term: 'Web parity', def: 'The goal that a mobile app behaves the same as the existing website, with only approved differences.' },
    { term: 'Service credentials', def: 'Credentials one service uses to call another on its own behalf, rather than forwarding a user’s token.' },
    { term: 'OpenAPI spec', aka: ['OpenAPI', 'Swagger'], def: 'A file describing an HTTP API’s routes and their request and response shapes.' }
  ],

  takeaways: [
    'One product is many services; each owns its own data and deploys on its own.',
    'Ask the system of record for data at the moment you need it, especially personal data.',
    'HTTP calls are questions that wait; events are news that doesn’t.',
    'New request or response shapes go on a new route version so old app versions keep working.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('pb-design-docs', {
  eli5: 'Design docs and reviews look scary, but they follow the same shape every time. Read them in order, ask about failure, data and rollout, and you’ll always have something useful to say.',

  cards: [
    { kind: 'concept', title: 'You will be asked "what do you think?"',
      body: `Sooner or later someone shares a proposal or a design comment and asks for your thoughts. The temptation as a junior is to say "looks good" and hope nobody asks a follow-up.

        You don't need to have the answers. **Good questions are a contribution.** Senior engineers mostly add value in reviews by asking "what happens if…?" about the cases the author didn't think about.

        This lesson gives you the shape of a proposal, a way to decode a dense design comment, a list of questions that always land, and some phrases for the meeting itself.` },

    { kind: 'metaphor', title: 'Checking a recipe before you cook',
      body: `Reviewing a design is like reading a recipe before you start cooking.

        Do you have all the **ingredients** (data, and who owns it)? Do the **steps** make sense in order (the flow)? What if the **oven breaks halfway** (failure)? Does anyone at the table have an **allergy** (security and personal data)? How do you **know it’s done** (monitoring)?

        You can spot a missing step in a recipe without being a chef. The same is true of a design.

        Where the metaphor stops: a recipe is cooked once. A design will run thousands of times a day for years, so rare cases happen often.` },

    { kind: 'layers', title: 'The shape of a proposal',
      body: 'Most product and technical proposals follow this order. Read it top to bottom; the gold is often in the last three layers.',
      layers: [
        { label: 'Summary — the problem and the idea in a paragraph', tone: 'accent' },
        { label: 'Scope — what is in, and what is explicitly out', tone: 'info' },
        { label: 'Architecture — the diagram and the components', tone: 'info' },
        { label: 'End-to-end flow — numbered steps, trigger to output' },
        { label: 'Business rules — the table of rules the code must follow' },
        { label: 'Open questions — decisions nobody has made yet', tone: 'warn' },
        { label: 'Risks and blockers — what could stop or hurt this', tone: 'bad' },
        { label: 'Recommendation — what the author proposes we do', tone: 'good' }
      ] },

    { kind: 'code', title: 'A tech lead’s comment, decoded',
      body: 'Design comments are dense. Read them line by line and translate each into plain English. Tap the lines.',
      code: { lang: 'text', src: `
        Prospects get a short-lived onboarding JWT signed by accounts-auth.
        Existing customers get normal Cognito tokens via CUSTOM_AUTH.
        We need a new Cognito app client in the same user pool.
        No resend endpoint: the client just starts a new challenge.
        Legacy users exist in Cognito but have no profile record.
        All new routes go on the v4 prefix.` },
      notes: {
        1: 'People without an account get a token **we** sign, valid for a few hours, proving they own the email. Look up: JWT.',
        2: 'People with an account sign in through Cognito’s **custom challenge** flow and get the usual tokens.',
        3: 'A new **client** (an entry in Cognito’s settings for one app or flow) so the new sign-in method can’t break existing ones.',
        4: 'Fewer endpoints: "resend" is just "start again", which needs rate limiting.',
        5: 'An **edge case** in old data. These users need special handling, or later calls will fail for them. Great thing to ask about.',
        6: 'Register new routes under /v4/, leave older versions alone.'
      } },

    { kind: 'steps', title: 'Questions that always land',
      body: 'You can ask at least one of these about almost any design. Pick the ones the document doesn’t already answer.',
      steps: [
        { title: 'Failure', body: '"What happens if the email provider (or any dependency) is down?"' },
        { title: 'Duplicates', body: '"What if this event arrives twice, or the job runs twice?"' },
        { title: 'Old and odd data', body: '"What about users already in state X?" — like legacy accounts with no profile.' },
        { title: 'Limits', body: '"Is there a rate limit? What stops someone hammering this?"' },
        { title: 'Data', body: '"Who can see this data, where is it stored, and how long do we keep it?"' },
        { title: 'Rollout', body: '"How do we turn it off if it goes wrong? Do old app versions still work?"' },
        { title: 'Knowing it works', body: '"What metric or alert tells us it’s healthy?"' }
      ] },

    { kind: 'compare', title: 'Phrases for the room',
      body: 'Small changes in wording make you sound collaborative instead of lost or combative.',
      cols: ['Instead of', 'Try'],
      rows: [
        ['Not understanding', '"I don’t get it."', '"Can I check my understanding? So the sender…"'],
        ['Spotting a problem', '"That won’t work."', '"What happens if the queue fails here?"'],
        ['Suggesting', '"Why not just use X?"', '"Did we consider X? It might help with Y."'],
        ['Volunteering', 'Silence', '"I can take a spike to find out by Thursday."'],
        ['Approving', '"LGTM."', '"Approved — one non-blocking question on retries."']
      ] },

    { kind: 'example', title: 'Stand-up and refinement, in practice',
      body: `**Stand-up** is a 30-second update per person, not a report. A good one:

        > "Yesterday I got the validation for JH-412 passing. Today I’m on the rate limit. I’m blocked on access to the dev table — could someone help after this?"

        Name the **ticket**, say what is **next**, and say **blockers** out loud.

        **Refinement** is where tickets get shaped before anyone starts them. Your best contributions there: "Can we write this criterion as Given/When/Then?", "What should happen when X fails?", and "This feels like two tickets: the endpoint and the email template." Asking how something will be **tested** is never a bad question.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`how to review a technical design document\`
        - \`questions to ask in a design review\`
        - \`writing a technical proposal template\`
        - \`effective standup update example\`
        - \`backlog refinement developer tips\`

        Read: your team’s previous proposals and their comment threads. You learn the house style, and you see which questions got the best reactions.` }
  ],

  activities: [
    { type: 'order', after: 2, prompt: 'Put the sections of a typical proposal in order.',
      items: ['Summary', 'Scope', 'Architecture', 'End-to-end flow', 'Open questions', 'Recommendation'],
      explain: 'Summary, scope, architecture, flow, then the parts that need decisions: open questions, risks and the recommendation.' },

    { type: 'match', after: 3, prompt: 'Match each line from a design comment to its plain-English meaning.',
      pairs: [['Short-lived onboarding JWT', 'A token we sign, valid for a few hours'], ['New Cognito app client', 'A separate sign-in configuration for this flow'], ['No resend endpoint', 'Resending means starting a new challenge'], ['Legacy users with no profile', 'Old data that needs special handling'], ['v4 prefix', 'Where new routes are registered']] },

    { type: 'bucket', after: 5, prompt: 'Sort these review comments.', buckets: ['Question', 'Suggestion', 'Blocking concern'],
      items: [['What happens if the email provider is down?', 0], ['How long do we keep opt-in responses?', 0], ['Could the report be an S3 link instead of an attachment?', 1], ['We could reuse the existing token helper here.', 1], ['This stores the raw code in the table.', 2], ['The public endpoint has no rate limit.', 2]],
      explain: 'Questions fill gaps, suggestions offer options, and blocking concerns are real risks (security, data loss) that must be resolved before merging or building.' },

    { type: 'mcq', q: 'A proposal adds a nightly report job. Which question adds the most value?',
      options: ['What happens if the job fails or runs twice?', 'Could the report be in a nicer font?', 'Why is it called a report and not a list?', 'Can we write it in a different language?'],
      answer: 0,
      why: [null, 'Presentation can be tweaked later. Reliability can’t be bolted on easily.', 'Naming matters a little, but it’s not where the risk is.', 'Rewriting in another language ignores the actual design.'],
      explain: 'Failure and duplicates are the classic gaps in scheduled jobs: a missed run means pharmacists get no worklist; a double run means patients are called twice.' },

    { type: 'tf', statement: 'In a design review, saying "I don’t understand this part" makes you look junior, so it is better to stay quiet.', answer: false,
      explain: 'False. If you don’t understand it, others may not either, and unclear parts of designs are where bugs hide. "Can I check my understanding?" is a respected question.' },

    { type: 'short', q: 'In "MVP", what does the M stand for?', accept: ['minimum', 'minimal'],
      explain: 'Minimum viable product: the smallest version that delivers real value. Proposals use it to argue for a small first scope, with the rest marked "V2" or "out of scope".' },

    { type: 'explain', prompt: 'A proposal says: "Send the daily report of opted-in patients to the pharmacy team by email." Write one clarifying question or concern you would post as a comment.',
      model: 'The report contains patients’ names, contact details and new medicines, which is special category health data. Emailing it means it leaves our controlled systems and can’t be revoked if forwarded. Could we store it in a locked-down S3 bucket and share a time-limited presigned link instead, with access logged?',
      keywords: ['health data', 'email', 'revoke', 'S3', 'presigned', 'expire', 'access'] },

    { type: 'scenario', title: 'Your first design review', intro: 'The team is reviewing the follow-up feature proposal. The tech lead turns to you: "Fresh eyes — anything jump out?"',
      meters: { Contribution: 30, Confidence: 40 },
      steps: [
        { text: 'You haven’t understood the "new medicine" rule. What do you say?',
          choices: [
            { label: '"Can I check: new means not supplied in six months?"', feedback: 'Great. You confirm a key rule and show you read the doc closely.', score: 2, effects: { Contribution: 15, Confidence: 15 } },
            { label: '"It all looks good to me."', feedback: 'Safe, but adds nothing, and the misunderstanding stays with you.', score: 0, effects: { Confidence: -10 } }
          ] },
        { text: 'You noticed nothing in the doc about duplicate events.',
          choices: [
            { label: '"What if order.delivered arrives twice? Could a patient get two invites?"', feedback: 'Exactly the kind of question seniors ask. The answer might be "we dedupe by patient", but now it’s written down.', score: 2, effects: { Contribution: 25, Confidence: 10 } },
            { label: 'Keep it to yourself in case it’s obvious', feedback: 'Obvious questions are often the most useful ones.', score: 0, effects: { Contribution: -5 } },
            { label: 'Ask later in a private message', feedback: 'Better than nothing, but the whole team benefits from the answer.', score: 1, effects: { Contribution: 5 } }
          ] },
        { text: 'The lead says: "Good catch. Can you look into it?"',
          choices: [
            { label: '"Yes — I’ll write up options by Thursday."', feedback: 'A clear owner and a date. That’s how trust gets built.', score: 2, effects: { Contribution: 20, Confidence: 15 } },
            { label: '"Sure, at some point."', feedback: 'Vague commitments tend to get lost.', score: 1, effects: { Contribution: 5 } }
          ] }
      ],
      outro: 'Questions about understanding, duplicates and failure are contributions. Volunteering with a date turns a question into progress.' }
  ],

  flashcards: [
    { q: 'The usual order of a proposal?', a: 'Summary, scope, architecture, flow, business rules, open questions, risks, recommendation.' },
    { q: 'Seven question themes that always land in a review?', a: 'Failure, duplicates, old and odd data, limits, data handling, rollout, and knowing it works.' },
    { q: 'A good stand-up update has which three parts?', a: 'What you did (with the ticket), what is next, and any blockers.' },
    { q: 'Blocking vs non-blocking review comment?', a: 'Blocking: a real risk that must be fixed first. Non-blocking: a question or suggestion that can be done later.' },
    { q: 'What does MVP mean?', a: 'Minimum viable product: the smallest version that delivers real value.' }
  ],

  glossary: [
    { term: 'Design review', def: 'A meeting or comment thread where the team examines a proposed design before building it.' },
    { term: 'Minimum viable product', aka: ['MVP'], def: 'The smallest version of a product or feature that delivers real value, built first to learn quickly.' },
    { term: 'Out of scope', def: 'Work a proposal deliberately excludes, often marked for a later version.' },
    { term: 'Open question', def: 'A decision that hasn’t been made yet, listed so someone can answer it.' },
    { term: 'Blocking comment', def: 'A review comment raising a problem that must be resolved before the work can proceed.' },
    { term: 'Refinement', aka: ['backlog refinement', 'grooming'], def: 'A session where the team shapes tickets — clarifying, splitting and estimating — before work starts.' }
  ],

  takeaways: [
    'Proposals follow a shape; the open questions and risks are where you can add most.',
    'Translate dense comments line by line, and write down what you need to look up.',
    'Ask about failure, duplicates, old data, limits, data handling, rollout and monitoring.',
    'Say "can I check my understanding?", and volunteer with a date.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.boss('pb-landscape', {
  title: 'The Ward Round',
  intro: 'Your first week: pharmacy words, a diagram on the screen and a design review. Answer like someone who belongs in the room.',
  questions: [
    { type: 'mcq', q: 'A ticket says "dedupe by VMP". What does it mean?',
      options: ['Treat brands of one generic medicine as the same', 'Remove patients who share a delivery address', 'Delete duplicate orders from the same day', 'Keep only the most expensive product in an order'],
      answer: 0,
      explain: 'A VMP is the generic product in dm+d. Different brands are different AMPs under one VMP, so deduping by VMP treats them as one medicine.' },

    { type: 'tf', statement: 'EventBridge rule schedules run in UTC.', answer: true,
      explain: 'True. A 07:00 UTC schedule runs at 08:00 in British Summer Time. EventBridge Scheduler can take a time zone if you need local time.' },

    { type: 'tf', statement: 'Putting a patient’s email address into the order.delivered event is a good way to save a lookup later.', answer: false,
      explain: 'False. Events are copied to every listener and often logged. Keep personal data with its system of record and fetch it when needed.' },

    { type: 'tf', statement: 'A new route version such as /v4 lets old app versions keep using the old shape.', answer: true,
      explain: 'True. That is the main reason for versioned routes on a backend shared by apps that update slowly.' },

    { type: 'match', prompt: 'Match each AWS box to its job.',
      pairs: [['SQS', 'Holds messages until a worker is ready'], ['DLQ', 'Catches messages that failed too often'], ['DynamoDB', 'Stores records by key'], ['S3', 'Stores files such as reports'], ['Cognito', 'Holds user accounts and sign-in']] },

    { type: 'order', prompt: 'Trace a feature through a diagram, in order.',
      items: ['Find the trigger', 'Follow the data on each arrow', 'Find where it is stored', 'Find the outputs', 'Ask what happens on failure'],
      explain: 'Trigger, data, storage, outputs, failure.' },

    { type: 'bucket', prompt: 'HTTP call or event?', buckets: ['HTTP call', 'Event'],
      items: [['Fetch contact details to send an email', 0], ['Verify an onboarding token', 0], ['Announce an order was delivered', 1], ['Announce a patient opted in', 1], ['Search GP practices for the sign-up screen', 0]],
      explain: 'Questions that need an answer now are calls; news for whoever cares is an event.' },

    { type: 'spot', prompt: 'Tap the line in this pipeline description that would lose failures silently.',
      code: { lang: 'text', src: `
        1. The schedule triggers the sender Lambda at 07:00 UTC
        2. The sender reads today's opted-in patients from the table
        3. Failed sends are logged and then skipped with no retry or alert
        4. Successful sends are marked as sent in the table` },
      lines: [3],
      explain: 'A failure that is only logged and skipped means a patient is never contacted and nobody notices. Retry, record the failure and alert.' },

    { type: 'cloze', prompt: 'Complete the questions that always land in a design review.',
      text: 'What happens if a dependency is {{down}}? What if the event arrives {{twice}}? Who can see this data and how long do we {{keep}} it? How do we turn it {{off}} if it goes wrong?',
      distractors: ['faster', 'blue', 'once', 'rename'],
      explain: 'Failure, duplicates, data handling and rollout: four themes that improve almost any design.' },

    { type: 'short', q: 'Opting in to be contacted is not the same as clinical ______.', accept: ['consent'],
      explain: 'Clinical consent is taken by the pharmacist in the consultation. The opt-in only allows contact.' },

    { type: 'multi', q: 'Which belong in special category (health) data handling? Pick all that apply.',
      options: ['A patient’s list of medicines', 'Whether a patient opted in to a medicine follow-up', 'A dm+d code on its own', 'Yesterday’s total number of deliveries', 'A pharmacist worklist of opted-in patients'],
      answers: [0, 1, 4],
      explain: 'Anything tying a person to their health is special category data. A medicine code or an anonymous total is not personal at all.' },

    { type: 'mcq', q: 'In a review you notice nothing about duplicate events. What is the best thing to say?',
      options: ['“What if order.delivered arrives twice?”', '“This design is wrong and needs rewriting.”', 'Nothing, in case it is obvious', '“LGTM, ship it.”'],
      answer: 0,
      explain: 'A specific "what if" question surfaces the gap without accusing anyone, and the answer gets written down for everyone.' }
  ]
});

KS.sheet('pb-landscape', {
  title: 'The Domain & the Platform cheat sheet',
  sections: [
    { title: 'Pharmacy words', md: `| Word | Meaning |
|---|---|
| EPS | Sends prescriptions from GP to pharmacy |
| Nominated pharmacy | The pharmacy the patient chose |
| dm+d / VMP / AMP | NHS medicine catalogue; generic product; one supplier’s product |
| NMS | Pharmacist follow-up for new long-term medicines |
| PMR | The pharmacy’s record of supplies |
| Prospect | Verified email, no account yet |

Opt-in to contact ≠ clinical consent. Health data is **special category** data.` },
    { title: 'Reading a diagram', md: `Ask: **what triggers it? where is the data? what happens on failure?**

- Orange = compute (Lambda), pink = messaging (SQS, EventBridge), purple = APIs, green = storage (S3), blue = databases.
- Label arrows **waits** (HTTP) or **doesn’t wait** (events, queues, schedules).
- Every async step needs retries, a **DLQ** and an alarm.
- EventBridge rule schedules are **UTC**.
- Confirm details in the infrastructure code: diagrams go stale.` },
    { title: 'Services and data', md: `- One **system of record** per piece of data.
- Store **IDs**; fetch personal details from their owner when needed.
- HTTP call = a question that waits. Event = news that doesn’t.
- **Thin proxy**: check our token, forward with service credentials, add a timeout.
- New request/response shapes go on a **new route version** (e.g. /v4/).
- Unknown service? Catalogue → README → OpenAPI spec → ask the team.` },
    { title: 'Design reviews', md: `Proposal shape: summary, scope, architecture, flow, rules, **open questions, risks**, recommendation.

Questions that land:
- What if a dependency is down?
- What if it runs twice?
- What about legacy or odd data?
- Rate limits?
- Who sees the data, how long is it kept?
- How do we roll back? Do old apps still work?
- What alert tells us it’s healthy?` },
    { title: 'In the room', md: `- “Can I check my understanding? So…”
- “What happens if…?” instead of “That won’t work.”
- “Did we consider X? It might help with Y.”
- “I’ll take a spike and report back by Thursday.”
- Stand-up: ticket, done, next, **blockers**.
- Refinement: Given/When/Then, failure cases, how it’ll be tested.` }
  ]
});
