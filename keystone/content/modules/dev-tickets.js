/* Keystone content — module: dev-tickets (Reading & Breaking Down Tickets)
   World 13: On the Job. Juniper Health and its services are fictional. */

KS.lesson('dt-anatomy', {
  eli5: 'A ticket is a written work order: what to build or fix, why, how everyone will know it is finished, and what has to happen first.',

  cards: [
    { kind: 'concept', title: 'You open the ticket and your stomach drops',
      body: `Monday, 9:12. Your lead drops a link in Slack: *"Can you pick up ADDR-118?"* You open it. A title, a wall of text, a table, three other ticket numbers, a field called "Story points" and a status that says **Ready**. Ready for whom?

        Here is the secret nobody tells juniors: **a ticket is not an essay, it is a form.** Every box on it has one job. Once you know what each box is for, you stop reading the ticket top to bottom in a panic and start *pulling* from it what you need.

        This lesson is the map of that form. The rest of the module is the method for using it.` },

    { kind: 'metaphor', title: 'A plumber’s job sheet',
      body: `A plumber arrives with a job sheet from the office:

        - **Job:** leaking tap, upstairs bathroom (the *title*)
        - **Customer says:** drips all night, keeps them awake (the *description*, the "why")
        - **Job done when:** no drip after 10 minutes, water pressure unchanged (the *acceptance criteria*)
        - **Office note:** old house, lead pipes, bring adaptor (the *tech notes*)
        - **Wait for:** the parts delivery on Tuesday (a *dependency*)

        The plumber does not need the company history. They need to know what, why, what "finished" means, and what could trip them up. A ticket is exactly that, for code.` },

    { kind: 'example', title: 'A real-looking story ticket, part by part',
      body: 'This is a feature ticket at Juniper Health, a (fictional) digital health company. **Tap the highlighted lines.**',
      code: { lang: 'text', src: `
        ADDR-118   Story   Priority: High   Status: Ready
        Add postcode lookup endpoint to address-lookup

        Description
        As a patient booking a home visit, I want to pick my
        address from a list after typing my postcode, so that
        the nurse is sent to the right house.

        Acceptance criteria
        1. GET /v1/addresses?postcode=AB1 2CD returns addresses
        2. Missing or invalid postcode returns 400
        3. limit is optional, 1 to 50, default 20

        Tech notes
        - Use the existing PostFinder client in internal/provider
        - Cache results for 24h (see ADR-007)

        Depends on: PLAT-90 (PostFinder API key in production)
        Relates to: WEB-311 (registration form)
        Subtasks: none yet`,
        notes: {
          1: 'The **key** (ADDR-118: project code + number), the **type**, the **priority** and the **status**. People will say "ADDR-118" in stand-up instead of the title.',
          2: 'The **title**: a short verb-first summary. `address-lookup` is the name of a service (a separate deployable program).',
          5: 'A **user story**: *As a… I want… so that…* The "so that" is the *why*. When a detail is unclear, the why usually settles it.',
          10: '**Acceptance criteria** (AC): the checkable promises. Each one will become one or more tests. That is lesson 3.',
          14: '**Tech notes**: hints from the tech lead about *how*. Not orders carved in stone, but ignore them only after asking.',
          18: 'A **dependency**: something outside your control that must happen first. "Blocked by" is the stronger version.',
          19: 'A **linked item**: related work, here the web form that will call your endpoint. Worth a look to see who your caller is.',
          20: 'Subtasks are usually added by **you**, once you have sliced the work. That is lesson 5.'
        } } },

    { kind: 'compare', title: 'The six kinds of ticket',
      body: 'Names vary by team (Jira’s built-in types are Story, Task, Bug, Epic and Sub-task; "spike" and "chore" are often labels or custom types), but the ideas are everywhere.',
      cols: ['What it is', 'Finished when…'],
      rows: [
        ['**Story**', 'Something a user can newly do, often "As a… I want… so that…"', 'the user can do it, and the AC pass'],
        ['**Task**', 'Technical work that is not user-facing on its own', 'the work is done and checked'],
        ['**Bug**', 'The software behaves differently from how it should', 'the wrong behaviour is gone, with a test proving it'],
        ['**Spike**', 'A time-boxed investigation that answers a question', 'there is a written answer or recommendation'],
        ['**Chore**', 'Upkeep: upgrades, clean-ups, config, migrations', 'the system works as before, but is better kept'],
        ['**Epic**', 'A big goal made of many smaller tickets', 'all its child tickets are done or dropped']
      ] },

    { kind: 'example', title: 'A bug report looks different',
      body: 'Bugs swap the user story for evidence. A good one lets you **see the bug happen** without asking anyone.',
      code: { lang: 'text', src: `
        NOTIF-77   Bug   Priority: P2   Severity: Major
        Appointment reminder SMS sent twice to some patients

        Reported by: Support (3 complaints this week)
        Environment: production, notifications service

        Steps to reproduce
        1. Book an appointment for tomorrow
        2. Wait for the 18:00 reminder job to run
        Expected: one SMS per appointment
        Actual: some patients get two, about a minute apart

        Evidence: logs show the same appointment_id sent twice
        Notes: started after Tuesday’s deploy? (unconfirmed)`,
        notes: {
          1: '**Priority** is how soon the team wants it fixed. **Severity** is how bad the damage is. They are related but not the same: a typo on the home page can be low severity but high priority.',
          5: 'Where it happens. "Works on my machine" bugs are often about environment.',
          7: '**Steps to reproduce**: your first job is to make these steps produce the bug yourself.',
          10: '**Expected vs actual**: the gap between these two lines *is* the bug.',
          14: 'A **hunch**, clearly marked as unconfirmed. Treat it as a clue, not a fact. The Debugging module shows what to do with it.'
        } } },

    { kind: 'compare', title: 'Who writes which part',
      body: 'A ticket is written by several people at different times. Knowing who wrote a part tells you **who to ask** about it.',
      cols: ['Usually written by', 'What it gives you'],
      rows: [
        ['Title, description', 'Product owner, or whoever found the bug', 'What and why'],
        ['Acceptance criteria', 'Product owner, refined with the team', 'Your definition of finished for this ticket'],
        ['Tech notes', 'Tech lead or a senior developer', 'Hints, constraints, decisions already made'],
        ['Dependencies, links', 'Anyone who spots them', 'What could block you, who else is affected'],
        ['Priority', 'Product owner', 'How soon it matters'],
        ['Subtasks, estimate', '**You**, with the team', 'Your plan'],
        ['Status', 'You, as you work', 'Where it is, for everyone else']
      ] },

    { kind: 'diagram', title: 'The workflow: where a ticket lives',
      body: 'The **status** moves along a **workflow** that your team configures. Column names differ, the shape rarely does. Your board is this picture, sideways.',
      nodes: [
        { id: 'b', label: 'Backlog', icon: '📥', x: 1, y: 0, tone: 'muted' },
        { id: 'r', label: 'Ready', icon: '✅', x: 1, y: 1, tone: 'info' },
        { id: 'p', label: 'In progress', icon: '👩‍💻', x: 1, y: 2, tone: 'accent' },
        { id: 'blk', label: 'Blocked', icon: '⛔', x: 2, y: 2, tone: 'bad' },
        { id: 'cr', label: 'In review', icon: '👀', x: 1, y: 3, tone: 'accent' },
        { id: 't', label: 'Testing / QA', icon: '🧪', x: 1, y: 4, tone: 'warn' },
        { id: 'd', label: 'Done', icon: '🏁', x: 1, y: 5, tone: 'good' }
      ],
      edges: [
        { from: 'b', to: 'r', label: 'refined' }, { from: 'r', to: 'p', label: 'you pick it up' },
        { from: 'p', to: 'blk', label: 'waiting on X', both: true, dashed: true },
        { from: 'p', to: 'cr', label: 'PR opened' }, { from: 'cr', to: 't', label: 'merged' }, { from: 't', to: 'd', label: 'meets DoD' }
      ],
      caption: 'Move your ticket when its state changes. The board is how the team sees your work without interrupting you.' },

    { kind: 'compare', title: 'Definition of Ready vs Definition of Done',
      body: 'Two team-wide checklists bracket every ticket: one before you start, one before you stop.',
      cols: ['Definition of Ready', '[[Definition of Done]]'],
      rows: [
        ['Checked', 'Before work starts', 'Before the ticket closes'],
        ['Question', 'Can someone start this without guessing?', 'Is this really finished?'],
        ['Typical items', 'Clear AC, dependencies known, small enough, questions answered', 'Code reviewed, tests pass, deployed, docs updated'],
        ['Applies to', 'Each ticket entering a sprint', 'Every ticket the team finishes']
      ] },

    { kind: 'pitfall', title: 'Reading only the title',
      body: `The classic junior mistake: read the title, open the code, start typing. Two days later the reviewer says *"this doesn’t handle the 400 case in AC 2"* and *"did you see PLAT-90? The API key isn’t in production yet."*

        The title is a label, not a specification. **The acceptance criteria are the job.** The tech notes and dependencies are where the traps are hidden.

        A good habit: before writing a line of code, read the AC, the tech notes and every linked ticket, and say out loud what "done" looks like. If you cannot, the ticket is not ready *for you* yet, and that is exactly when to ask.` },

    { kind: 'tip', title: 'What to search for',
      body: `You rarely need to search for tickets themselves, but these help when the words are new:

        - \`user story vs task vs bug jira\`
        - \`definition of ready vs definition of done\`
        - \`priority vs severity bug report\`
        - \`what is a spike in agile\`
        - \`how to write a good bug report steps to reproduce\`

        Then read your **own team’s** pages: most teams keep their workflow, Definition of Ready and Definition of Done on a wiki page. Ask where it lives in your first week. In the lab that follows, you can practise taking a ticket apart yourself.` }
  ],

  activities: [
    { type: 'bucket', after: 2, prompt: 'Lines from a ticket. Which part of the ticket does each belong in?', buckets: ['Requirement (what/why)', 'Acceptance criterion', 'Tech note', 'Open question'],
      items: [
        ['As a nurse, I want to see today’s visits so I can plan my route', 0],
        ['Returns 404 if the visit ID does not exist', 1],
        ['Reuse the pagination helper in internal/httpx', 2],
        ['Should cancelled visits be included?', 3],
        ['Visits are sorted by start time, earliest first', 1],
        ['Read from the visits table replica, not the primary', 2],
        ['Patients need to know their visit is confirmed', 0],
        ['Which time zone do we show for patients abroad?', 3]
      ],
      explain: 'Requirements say *what and why* from the user’s side. Acceptance criteria are checkable statements you could test. Tech notes say *how*. Anything ending in a question mark that nobody has answered is an open question, and it should be answered before you build that part.' },

    { type: 'match', after: 3, prompt: 'Match each piece of work to the kind of ticket it would usually be.',
      pairs: [
        ['Patients can reschedule a visit online', 'Story'],
        ['Reminder SMS is sent twice', 'Bug'],
        ['Can we use the provider’s bulk API? (2 days)', 'Spike'],
        ['Upgrade the logging library', 'Chore'],
        ['Home visits: booking, reminders, billing', 'Epic']
      ] },

    { type: 'tf', after: 7, statement: 'A team’s Definition of Done applies to every ticket it finishes, not just to tickets that mention it.', answer: true,
      explain: 'The Definition of Done is a team-wide checklist (reviewed, tested, deployed and so on). Acceptance criteria are specific to one ticket; the Definition of Done applies to all of them.' },

    { type: 'short', q: 'Which kind of ticket is a time-boxed investigation that ends in an answer rather than shippable code?', accept: ['spike', 'a spike', 'spike ticket'],
      explain: 'A **spike** buys knowledge, not features. It is time-boxed (say two days) and its output is a written answer: "yes, the bulk API works, here is how", or "no, and here is why".' },

    { type: 'order', prompt: 'Put a typical ticket’s journey through the workflow in order.',
      items: ['Backlog', 'Ready', 'In progress', 'In review', 'Testing / QA', 'Done'],
      explain: 'A ticket is refined until it is Ready, then picked up, coded, reviewed as a pull request, tested and closed once it meets the Definition of Done. "Blocked" is a detour from In progress, not a step in the line.' },

    { type: 'spot', prompt: 'This ticket has one line that nobody could test. Tap it.',
      code: { lang: 'text', src: `
        ORD-240   Story   Priority: Medium
        Show order status on the order detail endpoint

        Acceptance criteria
        1. GET /v2/orders/{id} includes a "status" field
        2. status is one of: placed, packed, shipped, delivered
        3. Unknown order ID returns 404
        4. Status should work like it does in the old app
        5. Response time is not worse than today` },
      lines: [8],
      explain: '"Work like the old app" is not checkable: which behaviour, which old app, which version? Line 9 is weak too (how is "today" measured?), but it could be turned into a number. Line 8 needs a question back to the product owner before anyone can test it.' },

    { type: 'mcq', q: 'AC 2 says "Missing or invalid postcode returns 400", but the tech notes say "return 422 for validation errors". Who do you ask first?',
      options: ['The tech lead, because status codes are a technical choice', 'Nobody: pick whichever code you think is better', 'The PostFinder provider’s support team', 'The tester, because they will write the test cases'],
      answer: 0,
      why: [null, 'Silently choosing means one of the two documents is now wrong and nobody knows.', 'The provider has nothing to do with your API’s responses.', 'The tester will want the answer too, but they did not make the decision.'],
      explain: 'Tech notes usually come from the tech lead, and the exact status code is a technical decision about the API contract. Ask in the ticket so the answer is written down, and get the losing line corrected.' },

    { type: 'scenario', title: 'Your first ticket at Juniper Health', intro: 'It is your second week. Your lead assigns you **ADDR-118** (the postcode lookup endpoint) and goes into meetings for the day.',
      meters: { 'confidence': 50, 'team trust': 60 },
      steps: [
        { text: 'You open the ticket. Where do you start?',
          choices: [
            { label: 'Read the AC, tech notes and every linked ticket before touching code', score: 2, effects: { 'confidence': 15, 'team trust': 5 }, feedback: 'Good. In ten minutes you know what "done" means, that caching is expected, and that PLAT-90 might block you.' },
            { label: 'Open the address-lookup repo and start writing the handler', score: 0, effects: { 'confidence': 5, 'team trust': -10 }, feedback: 'Fast, but you have not read AC 3 (limit 1–50) or the 24-hour caching note. Rework is coming.' },
            { label: 'Message your lead asking them to explain the ticket', score: 1, effects: { 'team trust': -5 }, feedback: 'Asking is fine, but they are in meetings and you have not tried yet. Read first, then ask specific questions.' }
          ] },
        { text: 'You notice PLAT-90 ("PostFinder API key in production") is still **In progress**. What now?',
          choices: [
            { label: 'Comment on ADDR-118 that it depends on PLAT-90, and build against a fake client meanwhile', score: 2, effects: { 'confidence': 10, 'team trust': 15 }, feedback: 'You surfaced the risk in writing and kept moving. Your code can be finished and tested long before the key arrives.' },
            { label: 'Move ADDR-118 to Blocked and wait', score: 1, effects: { 'team trust': -5 }, feedback: 'Honest, but most of the work does not need the production key. Only the final release does.' },
            { label: 'Ignore it, it is someone else’s ticket', score: 0, effects: { 'team trust': -15 }, feedback: 'On release day the endpoint fails in production with an auth error from the provider. The dependency was written on the ticket.' }
          ] },
        { text: 'You think you are finished. Before moving the ticket to In review, what do you check?',
          choices: [
            { label: 'Each AC against a test, plus the team’s Definition of Done', score: 2, effects: { 'confidence': 15, 'team trust': 10 }, feedback: 'Exactly. The AC say this ticket is done; the Definition of Done says it is done the way the team finishes everything.' },
            { label: 'That the code compiles and the happy path works', score: 0, effects: { 'team trust': -10 }, feedback: 'The reviewer finds that limit=0 returns 500 instead of 400. AC 2 and 3 were never checked.' }
          ] }
      ],
      outro: 'A ticket is a form. Read the boxes that define **done** and the boxes that hide **traps** before you write code.' }
  ],

  flashcards: [
    { q: 'What are acceptance criteria for?', a: 'They are the checkable conditions that say when this one ticket is finished. Each usually becomes one or more tests.' },
    { q: 'Story, task, bug, spike, chore, epic: which one produces an answer rather than code?', a: 'A spike: a time-boxed investigation that ends in a written recommendation.' },
    { q: 'Priority vs severity?', a: 'Priority is how soon the team wants it done. Severity is how much damage the problem causes.' },
    { q: 'Definition of Ready vs Definition of Done?', a: 'Ready: the ticket can be started without guessing. Done: the team’s checklist for calling any ticket finished.' },
    { q: 'Who usually writes the tech notes, and why does it matter?', a: 'The tech lead or a senior developer. It tells you who to ask when a tech note is unclear or conflicts with the AC.' }
  ],

  glossary: [
    { term: 'Ticket', def: 'One item of work in an issue tracker such as Jira, with a key (like ADDR-118), a type, a status and a description of the work.', like: 'A job sheet handed to a tradesperson.', aka: ['issue', 'work item'] },
    { term: 'User story', def: 'A ticket describing something a user can newly do, often written "As a… I want… so that…".', like: 'A customer’s wish, written so a builder can act on it.', aka: ['story'] },
    { term: 'Epic', def: 'A large piece of work, too big for one ticket, made up of many child tickets.', like: 'A house renovation made of many separate jobs.' },
    { term: 'Bug report', def: 'A ticket describing behaviour that differs from what should happen, ideally with steps to reproduce, expected and actual results.', like: 'A detailed note to the mechanic: when the noise happens and what it sounds like.', aka: ['bug', 'defect'] },
    { term: 'Chore', def: 'A ticket for upkeep that adds no new feature: upgrades, clean-ups, configuration, migrations.', like: 'Servicing the boiler: nothing new, but things keep working.' },
    { term: 'Subtask', def: 'A smaller ticket inside a parent ticket, usually created by the developer to split the work into steps.', like: 'The individual jobs on a renovation plan.', aka: ['sub-task'] },
    { term: 'Definition of Ready', def: 'A team’s checklist for when a ticket is clear enough to start: understandable acceptance criteria, known dependencies, small enough.', like: 'The ingredients being on the counter before you start cooking.', aka: ['DoR'] },
    { term: 'Tech notes', def: 'The part of a ticket where a tech lead or senior developer records how the work should be done, constraints and decisions already made.', like: 'The office note on a job sheet: "old pipes, bring the adaptor".', aka: ['technical notes'] }
  ],

  takeaways: [
    'A ticket is a **form**: each box has one job. Learn the boxes.',
    '**Acceptance criteria** define done for this ticket; the **Definition of Done** for every ticket.',
    'Tech notes and dependencies are where the traps hide. Read them before coding.',
    'Who wrote a part tells you who to ask about it.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.lesson('dt-decode', {
  eli5: 'When a ticket is full of words you do not know, read it three times: once for the gist, once to mark the unknown words, and once to look up only the ones that matter.',

  cards: [
    { kind: 'concept', title: 'Thirty words you don’t know is normal',
      body: `Tickets are written by people who have been inside a system for years, for other people who have been inside it for years. They are *meant* to be short. Short means jargon.

        So when you open a ticket and understand one word in three, it does not mean you are bad at this. It means you are new. Every senior on your team once stared at "conditional update on the challenge item" and felt sick.

        The difference is that seniors have a **method**. They do not read harder; they read in passes, write the unknowns down, sort them, and only chase the ones that change the code they will write. That method is learnable in one lesson.` },

    { kind: 'example', title: 'A ticket that sounds like another language',
      body: 'A real-looking ticket from the `accounts-auth` service. Read it once, then **tap the highlighted lines** for a one-line translation of each piece of jargon.',
      code: { lang: 'text', src: `
        AUTH-441   Story   Sprint 42   Priority: High
        Rate-limit OTP resend on the v4 handler

        Patients can tap "Resend code" over and over. Limit
        resends per challenge and tell the app when to retry.

        Tech notes
        - The v4 handler in accounts-auth is a thin proxy to
          Cognito: add the check before we call the app client
        - Store last_sent_at on the challenge item in DynamoDB;
          use a conditional update so two resends cannot race
        - The item already has a 15-minute TTL; keep it
        - Must stay idempotent for the same request_id

        Acceptance criteria
        - Resend within 60s of the last send: 429, Retry-After
          header = seconds left
        - Resend after 60s: 200, a new code is sent`,
        notes: {
          2: '**OTP** = one-time password: the six-digit code sent by SMS or email. **Rate-limit** = cap how often something can happen. **v4 handler** = the code behind the version-4 routes, such as `/v4/...`.',
          5: 'A **challenge** here is the pending sign-in attempt that is waiting for the user to type the code.',
          8: '`accounts-auth` is a **service name**. A **thin proxy** mostly forwards requests to something else and adds little logic.',
          9: '**Cognito** is the AWS service that stores users and handles sign-in. An **app client** is the entry in Cognito that represents one app allowed to call it.',
          11: 'A **conditional update** writes only if a condition is true (for example "last_sent_at is older than 60s"), so two requests at once cannot both win.',
          12: '**[[TTL]]** = time to live: the database deletes the item some time after it expires.',
          13: '**[[Idempotent]]**: the same request sent twice has the same effect as once. `request_id` is how the server recognises a repeat.',
          16: '**429 Too Many Requests** plus a **Retry-After** header telling the app how many seconds to wait.'
        } } },

    { kind: 'metaphor', title: 'A menu in a language you half speak',
      body: `You are in a restaurant abroad. The menu is half words you know and half words you do not.

        You do not translate the whole menu with a dictionary. You **skim** for the section you want (mains), **circle** the words you cannot read, and then look up only the ones that decide your order: is *that* the fish or the liver? Whether the sauce is "velouté" or "béchamel" can wait until it arrives.

        Reading a ticket works the same way. Some unknown words decide what you will build. Others are background you can pick up later, or never.` },

    { kind: 'steps', title: 'Three passes through a ticket',
      body: 'Do not read a hard ticket once, slowly. Read it three times, fast, each time with a different job.',
      steps: [
        { title: 'Pass 1: skim for the gist', body: 'Title, the "so that", the acceptance criteria. Can you say in one sentence what changes for the user? For AUTH-441: *"Stop people spamming Resend; tell the app how long to wait."*' },
        { title: 'Pass 2: mark every unknown', body: 'Copy the ticket into your notes and highlight every word or phrase you could not explain to a friend. Be honest: "idempotent" counts if you are fuzzy on it.' },
        { title: 'Pass 3: sort, then look up', body: 'Put each unknown into one of four piles (next card), decide which ones block you, and look those up first. Everything else goes on a "later" list.' }
      ] },

    { kind: 'compare', title: 'Four kinds of unknown word',
      body: 'Sorting tells you **where** to look. Searching the web for your team’s service names will not help.',
      cols: ['Examples', 'Where to look'],
      rows: [
        ['**Product terms**', 'challenge, home visit, care plan, registered patient', 'The product owner, product docs, the user story itself'],
        ['**Team or service names**', 'accounts-auth, PLAT, PostFinder, v4 handler', 'The repo README, the service catalogue, your team channel'],
        ['**Technology terms**', 'Cognito app client, conditional update, TTL', 'Official docs (AWS, Go, the library)'],
        ['**General concepts**', 'idempotent, thin proxy, rate limit, 429', 'Keystone, books, a good search']
      ] },

    { kind: 'concept', title: 'Must know now vs can wait',
      body: `You cannot learn everything before starting, and you do not need to. For each unknown, ask one question:

        > **Would not knowing this change the code I write, or how I prove it works?**

        For AUTH-441:

        | Unknown | Verdict |
        |---|---|
        | 429 and Retry-After | **Now**: it is literally the output |
        | conditional update | **Now**: it is how the limit is enforced |
        | thin proxy, v4 handler | **Now**: tells you *where* the code goes |
        | how Cognito sends the SMS | Later: you are not changing it |
        | why the TTL is 15 minutes | Later: the note says keep it |

        Blocking unknowns go to the top of your list. The rest go into your glossary when you meet them again.` },

    { kind: 'code', title: 'Keep a personal glossary',
      body: 'One plain text or markdown file, kept forever. Every word you look up goes in, in **your** words, with where you met it. After a month, tickets start to read like English.',
      code: { lang: 'text', src: `
        # My work glossary

        TTL (time to live)
          DynamoDB deletes the item some time after this.
          Met in: AUTH-441. Read: DynamoDB Developer Guide, TTL.

        Thin proxy
          Our service that mostly forwards to another one.
          Example: v4 handler -> Cognito. Asked Sam, 12 Dec.

        Challenge (our meaning)
          A pending sign-in waiting for the code. Not a test!`,
        notes: {
          3: 'Write the expansion of every acronym. You will forget it.',
          5: 'Where you met it and where you read about it: so you can find it again, and explain where your understanding came from.',
          9: 'Who explained it, and when. Useful when you need to ask a follow-up question.',
          11: 'Some words mean something special **at your company**. Note the local meaning, because a web search will give you the general one.'
        } } },

    { kind: 'realworld', title: 'Keystone’s Ticket Decoder',
      body: `Keystone has a tool for exactly this: **Library → Ticket Decoder**. Paste a ticket in and it highlights the jargon it knows (OTP, TTL, 429, idempotent and hundreds more) and links each word to the lesson that teaches it. It runs entirely in your browser: **nothing you paste leaves your device.**

        Use it for pass 2: it marks the general and technology terms for you, so you can spend your energy on the product terms and service names that only your team can explain.

        > Be careful pasting work tickets into *other* online tools or AI chats. Tickets often contain customer details or internal plans. Check your company’s policy first.` },

    { kind: 'pitfall', title: 'Two traps: the rabbit hole and the nod',
      body: `**The rabbit hole.** You look up "Cognito app client", which leads to OAuth scopes, which leads to the token endpoint, and three hours later you have read half the Cognito Developer Guide and written nothing. Timebox each lookup: fifteen minutes, then write down what you learned and move on.

        **The nod.** In refinement someone says "it’s just a conditional put on the challenge item", everyone nods, so you nod too. Now you own a ticket you do not understand and you have told everyone you do.

        The fix for both is the same: a written list of unknowns, sorted, with the blocking ones asked about *early*.` },

    { kind: 'tip', title: 'What to search for',
      body: `Search for the **technology terms and general concepts**, never your company’s service names:

        - \`cognito user pool app client what is\`
        - \`dynamodb conditional update condition expression\`
        - \`dynamodb ttl how does it work\`
        - \`http 429 retry-after header\`
        - \`what is an idempotent api\`

        Official docs to read: the **Amazon Cognito Developer Guide** and the **Amazon DynamoDB Developer Guide** (both on the AWS documentation site), and the MDN pages on HTTP status codes and headers. For team words, read the service’s README first, then ask.` }
  ],

  activities: [
    { type: 'bucket', after: 4, prompt: 'Unknown words from Juniper Health tickets. Which pile does each go in?', buckets: ['Product term', 'Team or service name', 'Technology term', 'General concept'],
      items: [
        ['care plan', 0],
        ['home visit slot', 0],
        ['accounts-auth', 1],
        ['the PLAT team', 1],
        ['Cognito app client', 2],
        ['DynamoDB TTL', 2],
        ['idempotent', 3],
        ['rate limit', 3]
      ],
      explain: 'Product terms come from the business, so ask the product owner. Service and team names are local, so look in READMEs or ask the team. Technology terms have official docs. General concepts are in any good course or book, including this one.' },

    { type: 'tf', after: 5, statement: 'Before writing any code, you should fully understand every term in the ticket.', answer: false,
      explain: 'You need the terms that change what you build or how you prove it works. Background terms (how Cognito sends an SMS, why a TTL is 15 minutes) can wait. Trying to learn everything first is how a one-day ticket takes a week.' },

    { type: 'match', after: 1, prompt: 'Match each piece of ticket jargon to its plain meaning.',
      pairs: [
        ['OTP', 'A code that works once, sent by SMS or email'],
        ['TTL', 'How long before the database deletes the item'],
        ['429 + Retry-After', 'Too many requests; wait this many seconds'],
        ['Thin proxy', 'A service that mostly forwards requests on'],
        ['Conditional update', 'A write that only happens if a check passes'],
        ['Idempotent', 'Sending it twice has the same effect as once']
      ] },

    { type: 'order', prompt: 'Put the whole ticket method in order (this module teaches it step by step).',
      items: ['Skim for the gist', 'Mark every unknown', 'Sort the unknowns', 'Look up the blocking ones', 'Write your questions', 'Slice the work', 'Estimate'],
      explain: 'You cannot sort what you have not marked, and you cannot ask good questions until you have looked up what you can yourself. Slicing and estimating come last because they depend on the answers.' },

    { type: 'multi', q: 'You are about to start AUTH-441. Which of these must you understand **before** writing code?',
      options: ['What 429 and Retry-After mean', 'Where the v4 handler lives in accounts-auth', 'What a conditional update is', 'How Cognito delivers the SMS', 'Why the TTL was set to 15 minutes'],
      answers: [0, 1, 2],
      explain: 'The status code and header are the output. The v4 handler is where the change goes. The conditional update is how the limit is enforced. SMS delivery and the TTL choice are not things this ticket changes.' },

    { type: 'short', q: 'A tech note says "the item has a 15-minute TTL". What does TTL stand for?', accept: ['time to live', 'time-to-live'],
      explain: '**Time to live**: how long something is kept before it expires. You met it with DNS and caching; in DynamoDB it marks when an item may be deleted automatically.' },

    { type: 'mcq', q: 'AUTH-441 says "the v4 handler in accounts-auth". Where should you look first to understand that phrase?',
      options: ['The accounts-auth README and router code', 'A web search for "v4 handler"', 'The Amazon Cognito Developer Guide', 'Your personal glossary from your last job'],
      answer: 0,
      why: [null, 'The web knows nothing about your company’s routes. You will get unrelated results.', 'Cognito does not know about your service’s handlers; they are your team’s code.', 'Service names are local to each company, so an old glossary will not help.'],
      explain: '"v4 handler" is a **service-specific** term: the code that handles the version-4 routes in your own service. Only your repository (and your team) can explain it.' },

    { type: 'scenario', title: 'The jargon ticket', intro: 'You have been assigned **AUTH-441**. You understand about a third of it. Your lead says "shout if you get stuck" and goes back to their own work.',
      meters: { 'understanding': 30, 'time left': 90 },
      steps: [
        { text: 'Where do you begin?',
          choices: [
            { label: 'Skim it, copy it into notes and highlight every unknown', score: 2, effects: { 'understanding': 15, 'time left': -5 }, feedback: 'Ten minutes in, you have a list of nine unknowns instead of a vague feeling of dread. A list can be worked through.' },
            { label: 'Read the Amazon Cognito Developer Guide from the start', score: 0, effects: { 'understanding': 5, 'time left': -35 }, feedback: 'By lunchtime you know a lot about Cognito and nothing about where the code goes. Most of the guide is irrelevant to this ticket.' },
            { label: 'Ask your lead to walk you through the whole ticket', score: 1, effects: { 'understanding': 15, 'time left': -10 }, feedback: 'It works, but costs your lead 30 minutes, and you have not yet found out what you could have learned alone in 10.' }
          ] },
        { text: 'Your list has nine words. Three are team names, three are AWS terms, three are general concepts. What next?',
          choices: [
            { label: 'Decide which block you; look up the AWS and general ones; ask about the team ones', score: 2, effects: { 'understanding': 25, 'time left': -15 }, feedback: 'Exactly. The docs and Keystone answer six; your team answers three in one message.' },
            { label: 'Google all nine, in order', score: 1, effects: { 'understanding': 10, 'time left': -20 }, feedback: 'The AWS and general terms come back fine. "v4 handler" returns nonsense from other companies’ blogs.' }
          ] },
        { text: 'You still do not know what "challenge item" means here. What do you write in the team channel?',
          choices: [
            { label: '"On AUTH-441: is the challenge item the record we create when a code is sent? Which table is it in?"', score: 2, effects: { 'understanding': 20, 'time left': -5 }, feedback: 'Specific, shows what you already think, and easy to answer in one line. You get a reply in five minutes and add it to your glossary.' },
            { label: '"I don’t understand AUTH-441, can someone help?"', score: 0, effects: { 'time left': -15 }, feedback: 'Nobody knows where to start, so nobody answers for an hour. Then someone asks "what part?"' },
            { label: 'Say nothing and guess from the code', score: 1, effects: { 'understanding': 5, 'time left': -15 }, feedback: 'You might get there, but a one-line question would have been faster and safer.' }
          ] }
      ],
      outro: 'Mark, sort, then look up only what blocks you. Put the answers in **your glossary** so the next ticket is easier.' }
  ],

  flashcards: [
    { q: 'What are the three passes through a hard ticket?', a: 'Skim for the gist, mark every unknown, then sort the unknowns and look up the ones that block you.' },
    { q: 'What are the four kinds of unknown word in a ticket?', a: 'Product terms, team or service names, technology terms, and general concepts.' },
    { q: 'How do you decide whether an unknown must be understood now?', a: 'Ask: would not knowing this change the code I write, or how I prove it works? If yes, now. If no, later.' },
    { q: 'Where do you look up a team or service name?', a: 'Not on the web: in the repository README, the service catalogue, or by asking the team.' },
    { q: 'What goes in a personal glossary entry?', a: 'The term (and acronym expansion), its meaning in your own words, where you met it, and where you read about it or who explained it.' }
  ],

  glossary: [
    { term: 'One-time password', def: 'A short code, usually six digits, that is valid for one use and a short time, often sent by SMS or email to prove you own a phone or inbox.', like: 'A raffle ticket that only works once, today.', aka: ['OTP', 'one-time code'] },
    { term: 'Thin proxy', def: 'A service that mostly forwards requests to another service, adding little of its own beyond things like auth checks, routing or reshaping data.', like: 'A receptionist who passes your call straight through.' },
    { term: 'Conditional update', def: 'A database write that only happens if a stated condition is true at that moment, so two competing requests cannot both succeed.', like: '"Only put my name down if the slot is still free."', aka: ['conditional write'] },
    { term: 'Personal glossary', def: 'Your own running list of terms met at work, each with a plain meaning, where you met it and where you learned it.', like: 'A phrasebook you write yourself as you travel.' },
    { term: 'Ticket Decoder', def: 'A Keystone tool (Library → Ticket Decoder) that highlights known jargon in a pasted ticket and links each word to a lesson. Nothing leaves your device.', like: 'A highlighter that also knows where the explanations are.' },
    { term: 'Blocking unknown', def: 'Something you do not yet understand that would change the code you write or how you test it, so it must be answered before you start that part.', like: 'Not knowing whether the dish is fish or liver before you order.' },
    { term: 'Product term', def: 'A word that belongs to the business or the product, such as "care plan" or "home visit", rather than to the technology.', like: 'Hospital words, as opposed to computer words.' }
  ],

  takeaways: [
    'Not understanding a new ticket is normal. Having **no method** is the problem.',
    'Three passes: **skim**, **mark** unknowns, **sort and look up** the blocking ones.',
    'Search the web for tech terms; ask your team for team and product terms.',
    'Keep a **personal glossary**. Try Keystone’s Ticket Decoder for pass 2.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.lesson('dt-acceptance', {
  eli5: 'Every acceptance criterion on a ticket is a test in disguise: turn each one into a row of inputs and expected results, add the edges, and you know exactly what to build and how to prove it.',

  cards: [
    { kind: 'concept', title: '"Where is the test for AC 3?"',
      body: `You open your first pull request for ADDR-118. Ten minutes later the reviewer comments: *"Looks good. Where’s the test for AC 3? And what happens with limit=0?"*

        You did not forget to test. You just did not realise the acceptance criteria were a **test plan** someone had already half-written for you.

        This is the most useful habit in the whole module: **before you write the code, turn the acceptance criteria into a table of test cases.** Inputs on the left, expected results on the right. The table tells you what to build, and when every row passes, you are done. No guessing.` },

    { kind: 'metaphor', title: 'The examiner’s mark scheme',
      body: `A driving examiner does not decide whether you "drive nicely". They carry a **mark scheme**: checked mirrors before pulling out, stopped fully at the junction, kept to the speed limit.

        Acceptance criteria are the ticket’s mark scheme. Your reviewer, the tester and the product owner will all mark your work against them.

        A clever candidate reads the mark scheme *before* the exam. A clever developer turns the AC into tests *before* the code. And just like a mark scheme, the AC do not list everything that could go wrong on the road. You still have to think about the cyclist nobody mentioned (more on that at the end).` },

    { kind: 'code', title: 'Given / When / Then',
      body: 'Many teams write AC (or turn them) into [[Given/When/Then]]: a starting state, an action, an expected result. It maps one-to-one onto a test: **arrange, act, assert**.',
      code: { lang: 'text', src: `
        Scenario: limit just over the maximum
          Given the postcode "AB1 2CD" has 12 addresses
          When I call GET /v1/addresses?postcode=AB1 2CD&limit=51
          Then the response status is 400
          And the error code is "invalid_limit"

        Scenario: limit missing
          Given the postcode "AB1 2CD" has 30 addresses
          When I call GET /v1/addresses?postcode=AB1 2CD
          Then the response status is 200
          And 20 addresses are returned`,
        notes: {
          1: 'A name for the case. This becomes the test’s name, so make it say what is special about it.',
          2: '**Given**: the world before. In a test this is your setup ("arrange"), often a fake provider returning 12 addresses.',
          3: '**When**: the one action being tested ("act").',
          4: '**Then**: what must be true afterwards ("assert"). Each **And** is another check.',
          11: 'The default of 20 only shows up when there are more than 20 to return. A test with 12 addresses would pass even if the default were broken.'
        } } },

    { kind: 'example', title: 'Reading a validation table',
      body: 'API tickets often link a **validation table**: one row per rule, and what the API returns when the rule is broken. **Tap the highlighted lines.**',
      code: { lang: 'text', src: `
        ADDR-118  Validation rules (from the design doc)

        Field     Rule                           On failure
        --------  -----------------------------  -----------------------
        postcode  required                       400 postcode_required
        postcode  UK format, case and spaces     400 invalid_postcode
                  ignored
        limit     optional integer, 1 to 50      400 invalid_limit
        limit     missing                        use default 20
        (any)     over 30 requests/min/client    429 rate_limited
        (any)     PostFinder down or timing out  503 provider_unavailable`,
        notes: {
          5: 'Each row is at least one test: break the rule, expect `400` and that exact error code. Callers often switch on the error code, so it is part of the [[API contract]].',
          6: '"Case and spaces ignored" means `ab12cd` and `AB1 2CD` must both work. That is two more test rows, and they are **happy** cases, not errors.',
          8: 'A **range** with two ends. Every range hides four tests: just under, at the bottom, at the top, just over.',
          9: 'Not an error at all: a **default**. Easy to forget to test.',
          10: '`429 Too Many Requests`: you are being [[Rate limit|rate limited]]. Testing it needs a way to make 31 requests quickly, or a fake limiter.',
          11: '`503 Service Unavailable`: our service is fine, but something it depends on is not. You test this with a fake provider that fails or times out.'
        } } },

    { kind: 'compare', title: 'Happy path, edge cases, error cases',
      body: 'A good test plan has all three. Most beginners write only the first.',
      cols: ['What it is', 'ADDR-118 examples'],
      rows: [
        ['**Happy path**', 'The normal, expected use', 'Valid postcode, no limit → 200 with up to 20 addresses'],
        ['**[[Edge case|Edge cases]]**', 'Valid but unusual input, at the limits', 'limit=1, limit=50, lowercase postcode, a postcode with no addresses'],
        ['**Error cases**', 'Input or conditions that must be rejected or handled', 'No postcode → 400, limit=51 → 400, provider down → 503']
      ] },

    { kind: 'concept', title: 'Boundaries: where the bugs live',
      body: `Bugs cluster at the edges of ranges, because that is where \`<\` and \`<=\` get mixed up (an **off-by-one error**). So for every range in the AC, test **both sides of both ends**:

        | limit | Why | Expect |
        |---|---|---|
        | 0 | just under the bottom | 400 |
        | 1 | the bottom | 200 |
        | 50 | the top | 200 |
        | 51 | just over the top | 400 |

        Testing 25 tells you almost nothing: nearly any implementation gets the middle right. Add one silly value too (\`limit=abc\`), because "integer" is a rule as well.` },

    { kind: 'example', title: 'The test plan, before any code',
      body: `Put it all together and ADDR-118 becomes this table. Write it in the ticket or your notes **before** you code: it is also a great thing to show the product owner ("is this what you meant?").

        | Case | Input | Expect |
        |---|---|---|
        | happy path | postcode=AB1 2CD | 200, ≤ 20 results |
        | lowercase, no space | postcode=ab12cd | 200 |
        | missing postcode | (none) | 400 postcode_required |
        | bad postcode | postcode=HELLO | 400 invalid_postcode |
        | limit 0 / 1 | limit=0, limit=1 | 400 / 200 |
        | limit 50 / 51 | limit=50, limit=51 | 200 / 400 |
        | provider down | fake fails | 503 |` },

    { kind: 'code', title: 'The same table, as a Go table-driven test',
      body: 'In Go, the plan becomes a **table-driven test** almost line for line: a slice of cases and one loop. **Tap the highlighted lines.**',
      code: { lang: 'go', src: `
        func TestListAddresses(t *testing.T) {
          tests := []struct {
            name     string
            query    string
            wantCode int
          }{
            {"happy path", "postcode=AB1+2CD", http.StatusOK},
            {"lowercase no space", "postcode=ab12cd", http.StatusOK},
            {"missing postcode", "", http.StatusBadRequest},
            {"bad postcode", "postcode=HELLO", http.StatusBadRequest},
            {"limit below min", "postcode=AB1+2CD&limit=0", http.StatusBadRequest},
            {"limit at min", "postcode=AB1+2CD&limit=1", http.StatusOK},
            {"limit at max", "postcode=AB1+2CD&limit=50", http.StatusOK},
            {"limit above max", "postcode=AB1+2CD&limit=51", http.StatusBadRequest},
          }
          for _, tc := range tests {
            t.Run(tc.name, func(t *testing.T) {
              req := httptest.NewRequest(http.MethodGet, "/v1/addresses?"+tc.query, nil)
              rec := httptest.NewRecorder()
              newTestHandler(t).ServeHTTP(rec, req)
              if rec.Code != tc.wantCode {
                t.Errorf("status = %d, want %d", rec.Code, tc.wantCode)
              }
            })
          }
        }`,
        notes: {
          2: 'An anonymous struct: one field per column of your test plan. Add `wantErr string` later to check the error code too.',
          7: 'One row of the plan, one line of Go. `+` in a query string means a space.',
          11: 'The boundary rows. If someone changes `<=` to `<`, exactly one of these fails and its name tells you which.',
          17: '`t.Run` makes each row a named **subtest**, so a failure reads `TestListAddresses/limit_above_max`. Since Go 1.22 each loop iteration has its own `tc`, so the old `tc := tc` line is no longer needed.',
          18: '`httptest` (standard library) builds a fake request and records the response, so no real server is needed.',
          20: '`newTestHandler` is your own helper: it builds the handler with a **fake** PostFinder client so the test never touches the network.'
        } } },

    { kind: 'pitfall', title: 'What the criteria do not say',
      body: `The AC are a mark scheme, not the whole road. When your table is done, ask what is **missing**:

        - **Auth:** must the caller be signed in? What if they are not: 401?
        - **Empty results:** a valid postcode with no addresses: \`200\` with \`[]\`, or \`404\`?
        - **Ordering:** in what order do addresses come back?
        - **Timeouts:** how long do we wait for PostFinder before returning 503?
        - **Caching:** the tech note says cache for 24h. Is a cached result still returned when PostFinder is down?

        Each gap is either a question for the product owner or tech lead, or an assumption you write down. That is the next lesson.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`go table driven tests\`
        - \`go httptest NewRecorder handler test\`
        - \`boundary value analysis examples\`
        - \`given when then acceptance criteria examples\`
        - \`http 400 vs 422 validation error\`

        Official docs: the \`testing\` and \`net/http/httptest\` package docs on pkg.go.dev, and the Go wiki page on table-driven tests (search "go wiki TableDrivenTests"). For status codes, the MDN reference pages.`,
      note: 'The Go in Practice world goes much deeper into testing Go code. Here the point is the translation: AC → table → test.' }
  ],

  activities: [
    { type: 'cloze', after: 2, text: '{{Given}} a patient with no saved address, {{When}} they search for postcode AB1 2CD, {{Then}} they see a list of addresses.',
      distractors: ['If', 'Because', 'Unless', 'After'],
      explain: 'Given sets up the starting state, When is the single action, Then is the expected result. In a test those become arrange, act and assert.' },

    { type: 'bucket', after: 4, prompt: 'Test cases for ADDR-118. Happy path, edge case or error case?', buckets: ['Happy path', 'Edge case', 'Error case'],
      items: [
        ['postcode=AB1 2CD, no limit', 0],
        ['limit=1', 1],
        ['limit=50', 1],
        ['A valid postcode with no addresses', 1],
        ['No postcode at all', 2],
        ['limit=51', 2],
        ['PostFinder times out', 2],
        ['postcode written in lowercase', 1]
      ],
      explain: 'Edge cases are **valid** but unusual: the ends of a range, empty results, odd formatting that the rules say to accept. Error cases must be **rejected or handled**: missing input, out-of-range values, a failing dependency.' },

    { type: 'multi', after: 5, q: 'The AC say "page must be between 1 and 100". Which values are the boundary tests?',
      options: ['0', '1', '100', '101', '50', '-7'],
      answers: [0, 1, 2, 3],
      explain: 'Both sides of both ends: 0 and 1 at the bottom, 100 and 101 at the top. 50 is the comfortable middle that almost any code gets right; -7 is a fine error test but it will not catch an off-by-one.' },

    { type: 'tf', statement: 'If every acceptance criterion has a passing test, the feature cannot have any bugs.', answer: false,
      explain: 'The AC only cover what someone thought to write down. Auth, empty results, timeouts and ordering are often missing. Passing tests prove the AC, not the absence of bugs.' },

    { type: 'cloze', code: true, text: '{"limit above max", "postcode=AB1+2CD&limit={{51}}", http.{{StatusBadRequest}}},',
      distractors: ['50', '500', 'StatusOK', 'StatusTooManyRequests'],
      explain: 'The top of the range is 50, so "above max" is 51, and the validation table says a bad limit returns 400, which is `http.StatusBadRequest` in Go’s `net/http` package.' },

    { type: 'spot', prompt: 'One row of this test table contradicts the validation table (limit: 1 to 50). Tap it.',
      code: { lang: 'go', src: `
        tests := []struct {
          name     string
          query    string
          wantCode int
        }{
          {"limit below min", "postcode=AB1+2CD&limit=0", http.StatusBadRequest},
          {"limit at min", "postcode=AB1+2CD&limit=1", http.StatusOK},
          {"limit at max", "postcode=AB1+2CD&limit=50", http.StatusBadRequest},
          {"limit above max", "postcode=AB1+2CD&limit=51", http.StatusBadRequest},
        }` },
      lines: [8],
      explain: '50 is **inside** the range "1 to 50", so it must succeed with 200. A row like this usually means someone read "1 to 50" as "under 50". If the code passes this test, the code has the same off-by-one bug.' },

    { type: 'ab', q: 'Two ways to test the limit rules. Which would you rather maintain?',
      a: { lang: 'go', label: 'One function per case', src: `
        func TestLimitZero(t *testing.T) {
          rec := call(t, "postcode=AB1+2CD&limit=0")
          if rec.Code != 400 { t.Fatal(rec.Code) }
        }
        func TestLimitOne(t *testing.T) {
          rec := call(t, "postcode=AB1+2CD&limit=1")
          if rec.Code != 200 { t.Fatal(rec.Code) }
        }
        // ...and two more copies` },
      b: { lang: 'go', label: 'Table-driven', src: `
        for _, tc := range []struct {
          name, query string
          want        int
        }{
          {"limit 0", "postcode=AB1+2CD&limit=0", 400},
          {"limit 1", "postcode=AB1+2CD&limit=1", 200},
          {"limit 50", "postcode=AB1+2CD&limit=50", 200},
          {"limit 51", "postcode=AB1+2CD&limit=51", 400},
        } {
          t.Run(tc.name, func(t *testing.T) {
            if got := call(t, tc.query).Code; got != tc.want {
              t.Errorf("got %d, want %d", got, tc.want)
            }
          })
        }` },
      answer: 'b',
      explain: 'The table-driven version reads exactly like the test plan, and a new case from the AC is one new line rather than a copied function. Both work, but copies drift apart over time and hide which cases exist.' },

    { type: 'scenario', title: 'From AC to pull request', intro: 'You are picking up **ADDR-118**. The validation table is linked from the ticket. Your lead likes tests first.',
      meters: { 'confidence': 40, 'review rounds': 80 },
      steps: [
        { text: 'Before writing the handler, what do you do?',
          choices: [
            { label: 'Turn the AC and the validation table into a test plan table', score: 2, effects: { 'confidence': 20 }, feedback: 'Twelve rows, twenty minutes. You now know exactly what to build, and you have spotted two things the AC do not cover.' },
            { label: 'Write the handler, then test what it does', score: 0, effects: { 'confidence': 5, 'review rounds': -25 }, feedback: 'Testing what the code does (rather than what it should do) bakes its bugs into the tests. The reviewer finds limit=50 rejected.' },
            { label: 'Write one test for the happy path and get going', score: 1, effects: { 'confidence': 10, 'review rounds': -10 }, feedback: 'Better than nothing, but three of the four AC and every boundary are untested.' }
          ] },
        { text: 'Your plan shows a gap: the AC never say what happens when a valid postcode has **no** addresses. What now?',
          choices: [
            { label: 'Ask in the ticket: "200 with [] or 404?", suggesting 200 with []', score: 2, effects: { 'confidence': 10, 'review rounds': 10 }, feedback: 'A clear question with a sensible default. The product owner replies "200 and empty list, the form shows a message". It goes into the AC.' },
            { label: 'Return 404, it feels right', score: 0, effects: { 'review rounds': -20 }, feedback: 'The web team’s form treats 404 as "the service is broken" and shows an error page. A guess became a bug.' }
          ] },
        { text: 'All rows pass. How do you describe the tests in the pull request?',
          choices: [
            { label: 'Paste the test plan table and say which AC each group of rows covers', score: 2, effects: { 'review rounds': 15 }, feedback: 'The reviewer can check coverage in one glance. Approved first time.' },
            { label: '"Added tests."', score: 1, effects: { 'review rounds': -5 }, feedback: 'The reviewer has to reverse-engineer which AC are covered, and asks.' }
          ] }
      ],
      outro: 'AC → test plan table → table-driven test. The table is the **contract** between you, the reviewer and the product owner.' }
  ],

  flashcards: [
    { q: 'How does Given/When/Then map onto a test?', a: 'Given = arrange (set up the state), When = act (the one action), Then = assert (check the result).' },
    { q: 'For a range "1 to 50", which values are the boundary tests?', a: '0, 1, 50 and 51: just under, at the bottom, at the top, and just over.' },
    { q: 'Happy path, edge case, error case: what is the difference?', a: 'Happy path is normal use. Edge cases are valid but unusual (limits, empty results). Error cases must be rejected or handled.' },
    { q: 'What is a table-driven test in Go?', a: 'A test that lists its cases as rows in a slice of structs, then loops over them, usually with `t.Run` for a named subtest per row.' },
    { q: 'Name three things acceptance criteria often forget.', a: 'Auth (what if not signed in), empty results, timeouts, ordering, and behaviour when a dependency is down.' }
  ],

  glossary: [
    { term: 'Happy path', def: 'The normal, expected way a feature is used, with valid input and everything working.', like: 'The route the satnav assumes: no roadworks, no wrong turns.' },
    { term: 'Error case', def: 'A situation the code must reject or handle: invalid input, a missing value or a failing dependency.', like: 'The "what if it rains" plan for a garden party.' },
    { term: 'Boundary value', def: 'An input at or just beyond the edge of an allowed range, such as 0, 1, 50 and 51 for "1 to 50". Bugs cluster there.', like: 'Checking the exact height mark on a fairground ride, not just the very tall and very small.', aka: ['boundary test'] },
    { term: 'Off-by-one error', def: 'A bug where a limit is one too high or too low, often from mixing up < and <=.', like: 'Counting fence posts and fence panels as the same number.' },
    { term: 'Validation table', def: 'A table in a ticket or design doc listing each input rule and the exact response (status and error code) when it is broken.', like: 'A bouncer’s list: rule, and what happens if you break it.' },
    { term: 'Test plan', def: 'A list of test cases, each with an input and an expected result, written before or alongside the code.', like: 'A checklist written before the inspection, not after.' },
    { term: 'Table-driven test', def: 'A test that keeps its cases as rows of data (inputs and expected results) and runs the same checking code for each row. Very common in Go.', like: 'One recipe tested with many different ovens.' }
  ],

  takeaways: [
    'Every acceptance criterion is a **test waiting to be written**.',
    'Write the **test plan table** before the code: happy, edge, error.',
    'For every range, test **both sides of both ends**.',
    'Then ask what the AC **do not** say, and turn gaps into questions.'
  ],

  links: [
    { label: 'Go: package testing', url: 'https://pkg.go.dev/testing' },
    { label: 'Go: package net/http/httptest', url: 'https://pkg.go.dev/net/http/httptest' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.lesson('dt-questions', {
  eli5: 'Before you build, find the holes and contradictions in the ticket, ask the right person in writing, and where nobody can answer quickly, make a sensible assumption and write it down.',

  cards: [
    { kind: 'concept', title: 'The question you didn’t ask on Monday',
      body: `Friday afternoon. Your feature is merged, tested, demoed. The product owner watches and says: *"Oh, new patients should get **email** by default, not SMS. It says so in the description."*

        It does. It also says SMS in the acceptance criteria. You noticed on Monday, felt silly asking, and picked one. Now it is a rework, a second review and a slipped release.

        A question asked on Monday costs one message. The same question discovered on Friday costs days. Good developers are not the ones with no questions; they are the ones who **find their questions early and ask them in writing**.` },

    { kind: 'metaphor', title: 'Ask before the plaster goes on',
      body: `An electrician rewiring a kitchen asks: *"Where do you want the sockets? How many by the worktop? Do you want one inside the cupboard for the boiler?"*

        Asking takes five minutes while the walls are open. Asking after the plasterer has been means cutting into fresh walls.

        Code is the same. Before you build, the answer to "SMS or email by default?" changes one line of your plan. After you build, it changes code, tests, docs and maybe data already stored in production. **The cheapest time to ask is before you start; the next cheapest is now.**` },

    { kind: 'example', title: 'A ticket with holes in it',
      body: 'Read this one slowly. It has a contradiction, at least three gaps and one hidden assumption. **Tap the highlighted lines.**',
      code: { lang: 'text', src: `
        NOTIF-90   Story   Priority: Medium
        Let patients choose how they get reminders

        Description
        Patients can choose SMS or email for appointment
        reminders. New patients get email by default.

        Acceptance criteria
        1. PATCH /v1/patients/{id}/preferences sets channel
        2. channel is "sms" or "email"; anything else: 400
        3. New patients default to SMS
        4. The reminder job uses the patient’s chosen channel

        Tech notes
        - Send email through the notifications service`,
        notes: {
          6: '**Contradiction** with AC 3. One of them is wrong, and only the product owner can say which.',
          9: '**Gap**: who may call this? The patient only, or clinic staff too? What does it return on success?',
          11: '**Gap**: what about the thousands of *existing* patients? Do they keep SMS?',
          12: '**Hidden assumption**: that every patient who picks email *has* an email address. What does the job do if it is missing?',
          15: '**Gap or assumption**: does the notifications service already support email, or is that another ticket?'
        } } },

    { kind: 'compare', title: 'Gaps, contradictions and assumptions',
      body: 'Three kinds of hole. Naming which kind you found makes your question sharper.',
      cols: ['What it looks like', 'In NOTIF-90'],
      rows: [
        ['**Gap**', 'A case nobody wrote down', 'Existing patients; who may change preferences'],
        ['**Contradiction**', 'Two parts of the ticket (or ticket and design doc) disagree', 'Description says email default, AC 3 says SMS'],
        ['**Assumption**', 'Something taken for granted that might be false', 'Every patient has an email address'],
        ['**Ambiguity**', 'Words that can be read two ways', '"Chosen channel": the last one set, or one per appointment type?']
      ] },

    { kind: 'concept', title: 'Open questions vs decisions already made',
      body: `Not everything that surprises you is open for debate. Some things in a ticket are **decisions**: someone weighed options and chose. Signs you are looking at one:

        - it links an architecture decision record or a design doc with a "Decision" section
        - it says "agreed in refinement" or "per the design review"
        - the tech note is phrased as an instruction: "Use the existing client"

        Ask about decisions to **understand** them ("why a queue here?"), not to reopen them in a ticket comment. If you genuinely think a decision is wrong, raise it separately with your tech lead, with evidence.

        **Open questions** are different: nobody has decided yet. Those are the ones to chase.` },

    { kind: 'diagram', title: 'Who to ask about what',
      body: 'Asking the wrong person is the most common way a good question goes unanswered for days.',
      nodes: [
        { id: 'q', label: 'Your question', icon: '❓', x: 1, y: 0, tone: 'accent' },
        { id: 'po', label: 'Product owner', icon: '🧭', x: 0, y: 2, tone: 'info' },
        { id: 'tl', label: 'Tech lead', icon: '🛠️', x: 2, y: 2, tone: 'info' },
        { id: 'au', label: 'Design doc author', icon: '📝', x: 0, y: 4, tone: 'muted' },
        { id: 'ot', label: 'Owning team', icon: '👥', x: 2, y: 4, tone: 'muted' }
      ],
      edges: [
        { from: 'q', to: 'po', label: 'what & why' },
        { from: 'q', to: 'tl', label: 'how' },
        { from: 'q', to: 'au', label: 'why this design', dashed: true },
        { from: 'q', to: 'ot', label: 'their service', dashed: true }
      ],
      caption: 'Product owner: behaviour, business rules, priority. Tech lead: approach, contracts, status codes. Design author: reasons behind a design. Owning team: how their service behaves.' },

    { kind: 'code', title: 'A question that gets answered',
      body: 'Ask **in the ticket** (or link to the ticket from the chat thread), so the answer lives where the work lives. Tap the highlighted lines.',
      code: { lang: 'text', src: `
        Question for Dana (product owner), re: AC 3

        The description says new patients default to email,
        but AC 3 says SMS. Which should it be?

        a) SMS: matches what existing patients get today
        b) Email: cheaper, but email is optional at sign-up,
           so some new patients will not have one

        I suggest (a). I’m building that today behind a
        config value, so switching is a one-line change.
        Could you confirm by Wednesday?`,
        notes: {
          1: 'Name the person and point at the exact line. They should not have to hunt.',
          3: '**Context**: what you saw, quoted, in one or two lines.',
          6: '**Options**: turn an open question into a choice. It is much faster to answer "a or b?" than "what should it do?"',
          10: '**Your recommendation**, with a reason. It shows you have thought, and often the answer is just "yes, (a)".',
          11: '**What you will do meanwhile, and a deadline.** You are not blocked, and silence has a clear meaning.'
        } } },

    { kind: 'tip', title: 'When to assume, and how to record it',
      body: `You cannot wait on every answer. Make a **sensible assumption** and keep going when all three are true:

        - it is **cheap to change** later (a config value, one function)
        - it is **low risk** (nobody is harmed or charged if it is wrong for a day)
        - the person who knows is **not reachable soon**

        Then **write it down where people will see it**: a ticket comment ("Assuming existing patients keep SMS; tell me if not"), the pull request description, and a short code comment if the code looks odd without it.

        Do *not* assume on things that are expensive or dangerous to get wrong: deleting data, money, security, medical safety, anything another team depends on.` },

    { kind: 'pitfall', title: 'Questions that vanish',
      body: `Three ways good questions get lost:

        - **Asked out loud, never written.** In the corridor the product owner said "email, I think". Two weeks later nobody remembers, and the tester reads AC 3.
        - **Asked in a DM.** The answer helps exactly one person. The tester, the reviewer and next year’s developer never see it.
        - **Asked late.** Saved up "until I have a few", then asked on the day before the demo.

        Fix: ask **early**, **in the ticket**, and once answered, **update the AC** so the ticket tells the truth again.` },

    { kind: 'tip', title: 'What to search for',
      body: `Most answers here come from people, not search engines. But these help you get better at spotting holes:

        - \`requirements gaps examples software\`
        - \`how to ask clarifying questions product owner\`
        - \`ambiguous requirements examples\`
        - \`architecture decision record example\`

        At work, search **your own tools**: the design doc linked from the epic, earlier tickets on the same endpoint (search Jira for the path, such as \`/preferences\`), and the team channel history. Often your exact question was answered six months ago.` }
  ],

  activities: [
    { type: 'bucket', after: 3, prompt: 'Problems found in tickets. Gap, contradiction or assumption?', buckets: ['Gap', 'Contradiction', 'Assumption'],
      items: [
        ['Description says email by default; AC 3 says SMS', 1],
        ['Nothing says what existing patients get', 0],
        ['It is taken for granted that every patient has an email address', 2],
        ['No AC for who is allowed to change preferences', 0],
        ['The ticket says "instantly", the design doc says "within five minutes"', 1],
        ['The plan relies on the notifications service already supporting email', 2],
        ['No mention of what PATCH returns on success', 0]
      ],
      explain: 'A gap is something missing. A contradiction is two sources that disagree. An assumption is something taken for granted that might not be true. All three deserve a question, but contradictions must be resolved before you build that part.' },

    { type: 'tf', after: 4, statement: 'A choice recorded in an architecture decision record is usually not something to reopen in a ticket comment.', answer: true,
      explain: 'Decisions have already weighed the options. Ask about them to understand the reasons. If you think one is wrong, raise it with the tech lead separately, with evidence, not as a side-thread on someone’s ticket.' },

    { type: 'match', after: 5, prompt: 'Who is the best person to ask?',
      pairs: [
        ['Should existing patients keep SMS?', 'Product owner'],
        ['Should preferences get their own table?', 'Tech lead'],
        ['Why does the design put a queue here?', 'The design doc’s author'],
        ['Can the notifications service send email yet?', 'The team that owns notifications']
      ] },

    { type: 'spot', prompt: 'Two lines of this ticket contradict each other. Tap either one.',
      code: { lang: 'text', src: `
        ORD-260   Story
        Let customers cancel an order

        Description
        Customers can cancel any order until it is shipped.

        Acceptance criteria
        1. POST /v2/orders/{id}/cancel cancels the order
        2. Cancelling a shipped order returns 409
        3. Orders can only be cancelled within 1 hour
        4. A cancelled order cannot be cancelled again` },
      lines: [5, 10],
      explain: '"Until it is shipped" and "within 1 hour" are different rules: an order placed two hours ago that has not shipped is cancellable under one and not the other. Only the product owner can say which is right.' },

    { type: 'ab', q: 'Two comments on NOTIF-90. Which is more likely to get a quick, useful answer?',
      a: { lang: 'text', label: 'Structured', src: `
        Dana, re AC 3: description says email by
        default, AC 3 says SMS. Which one?
        a) SMS (same as existing patients)
        b) Email (some have no address)
        I suggest (a) and am building it behind
        config. Confirm by Wednesday?` },
      b: { lang: 'text', label: 'Open', src: `
        Hi! I’m a bit confused by this ticket,
        there seem to be some inconsistencies
        around the defaults and channels. Could
        we maybe have a call at some point to
        go through it? Thanks!` },
      answer: 'a',
      explain: 'The structured comment quotes the conflict, offers options, recommends one and sets a deadline. It can be answered with one word. The open one needs a meeting just to find out what the question is.' },

    { type: 'order', prompt: 'Put the parts of a good written question in order.',
      items: ['Who it is for, and which line it is about', 'The context: what you saw', 'The question itself', 'The options you see', 'Your recommendation and why', 'What you will do meanwhile, and by when'],
      explain: 'Point at the problem, show it, ask it, then make it easy to answer with options and a recommendation. Ending with what you will do meanwhile keeps you unblocked and gives silence a meaning.' },

    { type: 'scenario', title: 'The product owner is on holiday', intro: 'You are on **NOTIF-90**. You have found the email-vs-SMS contradiction and two gaps. Dana, the product owner, is away until Thursday. It is Monday.',
      meters: { 'progress': 40, 'risk of rework': 60 },
      steps: [
        { text: 'How do you raise the contradiction?',
          choices: [
            { label: 'A structured comment in the ticket, tagging Dana and the tech lead', score: 2, effects: { 'risk of rework': -15 }, feedback: 'Written, findable and visible to everyone. The tech lead replies within the hour: "SMS for now; Dana can overrule on Thursday."' },
            { label: 'A direct message to Dana', score: 1, effects: { 'risk of rework': -5 }, feedback: 'She will see it on Thursday, and only she will see it. The tech lead could have unblocked you today.' },
            { label: 'Mention it at stand-up and move on', score: 0, effects: { 'risk of rework': 10 }, feedback: 'Everyone nods. Nobody writes it down. On Thursday nobody remembers what was said.' }
          ] },
        { text: 'The gap "what about existing patients?" is still open. You could stop, or assume.',
          choices: [
            { label: 'Assume they keep SMS, say so in the ticket, and make it the default value', score: 2, effects: { 'progress': 25, 'risk of rework': -10 }, feedback: 'Cheap to change, low risk, recorded. If Dana disagrees it is one line.' },
            { label: 'Stop work until Thursday', score: 0, effects: { 'progress': -20 }, feedback: 'Three days lost on a question that changes one default value.' },
            { label: 'Write a migration that moves every existing patient to email', score: 0, effects: { 'risk of rework': 30 }, feedback: 'That is an expensive, hard-to-reverse assumption about real patients’ data. Exactly the kind you must not make alone.' }
          ] },
        { text: 'On Thursday Dana answers: "Email for new patients; existing patients keep SMS." What do you do with the answer?',
          choices: [
            { label: 'Update AC 3 in the ticket and adjust the default', score: 2, effects: { 'progress': 20, 'risk of rework': -20 }, feedback: 'Now the ticket tells the truth for the tester, the reviewer and anyone who reads it next year.' },
            { label: 'Change the code; the comment thread is good enough', score: 1, effects: { 'progress': 15 }, feedback: 'Your code is right, but the tester will test AC 3 as written and raise a bug against you.' }
          ] }
      ],
      outro: 'Find holes early, ask in writing with options, assume only what is cheap to change, and **update the ticket** when you get the answer.' },

    { type: 'explain', prompt: 'Ticket ORD-260 says customers can cancel "until it is shipped" in the description, but AC 3 says "within 1 hour". Write the comment you would post on the ticket.',
      model: 'For the product owner, re AC 3: the description says an order can be cancelled until it ships, but AC 3 says only within 1 hour of placing it. An unshipped two-hour-old order is cancellable under one rule and not the other. Options: (a) until shipped, (b) within 1 hour, (c) whichever comes first. I suggest (c). I will build (c) with the time limit in config; could you confirm by Wednesday?',
      keywords: ['description', 'AC 3', 'options', 'suggest', 'by', 'product owner'] }
  ],

  flashcards: [
    { q: 'What are three kinds of hole to look for in a ticket?', a: 'Gaps (missing cases), contradictions (two sources disagree) and assumptions (taken for granted, might be false). Ambiguous wording is a fourth.' },
    { q: 'Who do you ask about behaviour and business rules? About technical approach?', a: 'Behaviour and rules: the product owner. Technical approach and contracts: the tech lead.' },
    { q: 'What makes a written question easy to answer?', a: 'It points at the exact line, gives context, offers options, recommends one, and says what you will do meanwhile and by when.' },
    { q: 'When is it fine to make an assumption instead of waiting?', a: 'When it is cheap to change, low risk, and the person who knows is not reachable soon. Then record it where people will see it.' },
    { q: 'Where should questions and answers about a ticket live?', a: 'In the ticket itself, with the acceptance criteria updated once answered, so everyone sees the same truth.' }
  ],

  glossary: [
    { term: 'Product owner', def: 'The person who decides what a product should do and in what order, owns the backlog and answers questions about behaviour and business rules.', like: 'The client who says where the sockets go.', aka: ['PO'] },
    { term: 'Clarifying question', def: 'A specific question that resolves a gap, contradiction or ambiguity in a ticket before or during the work.', like: '"Do you want the sockets above or below the worktop?"' },
    { term: 'Open question', def: 'A point nobody has decided yet, as opposed to a decision already recorded. Often listed in its own section of a ticket or design doc.', like: 'An empty box on a form that someone still has to fill in.' },
    { term: 'Requirements gap', def: 'A case or rule the ticket does not cover at all, such as what happens to existing users.', like: 'A recipe that never says what temperature to set the oven.' },
    { term: 'Recorded assumption', def: 'A guess you have chosen to proceed on, written in the ticket or pull request so others can correct it.', like: 'Pencilling in a meeting time with "tell me if this doesn’t work".' },
    { term: 'Design doc', def: 'A document describing how a feature or system will be built, the options considered and the decisions made, usually reviewed before work starts.', like: 'The architect’s drawings and notes before builders arrive.', aka: ['design document', 'technical design'] },
    { term: 'Refinement', def: 'A regular meeting or activity where the team clarifies, splits and estimates upcoming tickets so they become ready.', like: 'Prepping ingredients before the dinner rush.', aka: ['backlog refinement', 'grooming'] }
  ],

  takeaways: [
    'A question on Monday is a message. The same question on Friday is a rewrite.',
    'Look for **gaps**, **contradictions** and **assumptions**; respect decisions already made.',
    'Ask the right person **in the ticket**, with options and a recommendation.',
    'Assume only what is cheap to change, **write it down**, and update the AC when answered.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.lesson('dt-slice', {
  eli5: 'Break a ticket into small steps that each end in something you can test and merge, do the risky part first, and hide unfinished work behind a switch.',

  cards: [
    { kind: 'concept', title: 'The pull request nobody wants to review',
      body: `Week two of NOTIF-90. Your branch has 41 changed files and 2,300 new lines: the database change, the endpoint, the reminder job, the email template. Nothing has been merged because nothing works until *everything* works.

        You open the pull request. Your reviewer opens it, scrolls, closes it, and says "I’ll look tomorrow". Tomorrow, main has moved and you have merge conflicts in eleven files.

        The fix is not working faster. It is **slicing**: cutting the ticket into small pieces that each end in something testable and mergeable, so work flows in daily instead of landing as one terrifying lump.` },

    { kind: 'metaphor', title: 'Slice the cake, don’t peel the layers',
      body: `Picture a layer cake: sponge, jam, cream, icing. You could serve it **layer by layer**: everyone gets a plate of sponge today, jam tomorrow, icing on Friday. Nobody can tell whether the cake is any good until Friday.

        Or you could cut a **slice**: thin, but with every layer in it. The first guest can taste the whole thing today and tell you the jam is too sweet.

        Software works the same way. A **vertical slice** goes through every layer (endpoint, logic, storage) for one small piece of behaviour. A **horizontal** plan builds one layer at a time and only tastes the cake at the end.` },

    { kind: 'compare', title: 'Two ways to split NOTIF-90',
      body: 'Same ticket, same total work. Only one of these gives you something to test and merge on day one.',
      cols: ['Horizontal (layers)', 'Vertical (slices)'],
      rows: [
        ['Step 1', 'All database changes', 'PATCH saves "sms" or "email"; 400 otherwise'],
        ['Step 2', 'All service logic', 'Reminder job sends SMS or email from the saved choice'],
        ['Step 3', 'All endpoints', 'New patients get the default channel'],
        ['Step 4', 'All tests', 'Missing email address falls back to SMS'],
        ['First testable thing', 'After step 4', 'After step 1'],
        ['If priorities change', 'Nothing usable is finished', 'Steps 1–2 already deliver value']
      ] },

    { kind: 'diagram', title: 'Slices cut through every layer',
      body: 'Each column is one slice. Each slice touches every layer, but only a little of each.',
      nodes: [
        { id: 'h1', label: 'PATCH handler', icon: '🌐', x: 0, y: 0, tone: 'accent' },
        { id: 'l1', label: 'Validate channel', x: 0, y: 1, tone: 'accent' },
        { id: 's1', label: 'Save preference', icon: '🗄️', x: 0, y: 2, tone: 'accent' },
        { id: 'h2', label: 'Reminder job', icon: '⏰', x: 1, y: 0, tone: 'info' },
        { id: 'l2', label: 'Pick channel', x: 1, y: 1, tone: 'info' },
        { id: 's2', label: 'Read preference', icon: '🗄️', x: 1, y: 2, tone: 'info' },
        { id: 'h3', label: 'Sign-up flow', icon: '🆕', x: 2, y: 0, tone: 'muted' },
        { id: 'l3', label: 'Apply default', x: 2, y: 1, tone: 'muted' },
        { id: 's3', label: 'Store default', icon: '🗄️', x: 2, y: 2, tone: 'muted' }
      ],
      edges: [
        { from: 'h1', to: 'l1' }, { from: 'l1', to: 's1' },
        { from: 'h2', to: 'l2' }, { from: 'l2', to: 's2' },
        { from: 'h3', to: 'l3' }, { from: 'l3', to: 's3' }
      ],
      groups: [
        { label: 'Slice 1', x: 0, y: 0, w: 1, h: 3 },
        { label: 'Slice 2', x: 1, y: 0, w: 1, h: 3 },
        { label: 'Slice 3', x: 2, y: 0, w: 1, h: 3 }
      ],
      caption: 'Rows are layers (entry point, logic, storage). Each slice can be reviewed, tested and merged on its own.' },

    { kind: 'example', title: 'Slicing a migration chore',
      body: 'Not every ticket is a feature. Here is a data **chore**, sliced so that production never breaks. **Tap the highlighted lines.**',
      code: { lang: 'text', src: `
        ORD-251   Chore   Priority: Medium
        Add "channel" to orders and backfill old orders

        Tech notes
        - New attribute channel: "web", "app" or "phone"
        - Old orders have none; derive it from created_by
        - orders-api must keep working during the change

        Subtasks (each ends in a check)
        1. New orders get channel; reads ignore it
           -> test: a new order has channel set
        2. Backfill script with a --dry-run flag
           -> check: dry run in staging, counts match
        3. Run the backfill in production, in batches
           -> check: no order is missing channel
        4. Reads use channel, default "web" if missing
           -> test: old and new orders both work
        5. Remove the default once step 3 is verified`,
        notes: {
          7: 'The real constraint: no downtime. This is why it is sliced as [[Expand and contract|expand and contract]] rather than "change everything at once".',
          10: 'Expand: start writing the new field. Nothing reads it yet, so nothing can break.',
          12: 'A **dry run** does all the work except the writes, and reports what it *would* change. Cheap insurance before touching real data.',
          14: 'The [[Backfill|backfill]] itself, in batches so it does not swamp the database.',
          16: 'Only now do reads depend on the new field, with a safe default for anything the backfill missed.',
          18: 'Contract: remove the safety net once you have proof it is not needed.'
        } } },

    { kind: 'pitfall', title: 'Subtasks that end in nothing',
      body: `A subtask is finished when you can **show** it is finished. These cannot be shown:

        - "Database stuff"
        - "Write the code"
        - "Refactor"
        - "Tests" (as its own step at the end)

        These can:

        - "PATCH /preferences saves the channel; 400 for anything else, with tests"
        - "Backfill dry run in staging reports the expected count"

        A good subtask names a **behaviour** and the **check** that proves it. If you cannot write the check, the subtask is either too vague or too big. And tests are part of every slice, not a slice of their own.` },

    { kind: 'steps', title: 'What order? Risk first, then dependencies',
      body: 'Once you have slices, order them with two rules.',
      steps: [
        { title: 'Kill the scariest unknown first', body: 'If one slice depends on something nobody has tried ("can the notifications service send email at all?"), do that first, or run a [[Spike|spike]] on it. Finding a dead end on day 1 is cheap; on day 9 it is a crisis.' },
        { title: 'Respect dependencies', body: 'Saving the preference must exist before the reminder job can read it. Draw arrows between slices; work along them.' },
        { title: 'Deliver value early', body: 'Among slices that are equally safe, do the one that lets someone (a tester, the product owner) see progress soonest.' },
        { title: 'Leave polish last', body: 'Nicer error messages and extra logging can wait until the risky core works.' }
      ] },

    { kind: 'code', title: 'Merging half-finished work safely',
      body: 'Slices get merged before the whole feature is ready. A [[Feature flag|feature flag]] keeps the new path switched off in production until every slice is in. **Tap the highlighted lines.**',
      code: { lang: 'go', src: `
        func (s *Reminders) Send(ctx context.Context, p Patient) error {
          channel := ChannelSMS // today's behaviour

          if s.flags.Enabled(ctx, "reminder-channel-choice") {
            channel = p.PreferredChannel
            if channel == ChannelEmail && p.Email == "" {
              channel = ChannelSMS // no address on file
            }
          }

          return s.sender.Send(ctx, channel, p)
        }`,
        notes: {
          2: 'With the flag off, behaviour is exactly what it was before. Merging this changes nothing for patients.',
          4: 'Your team’s flag client (or a simple config value). Turn it on in staging to test, and in production only when every slice is merged.',
          6: 'The hidden assumption from the last lesson, now handled in code and covered by a test.',
          11: 'One code path to the sender either way. The flag only decides the channel.'
        } },
      note: 'Flags are not free: each one is a branch to test and, later, a clean-up chore. Remove it once the feature is fully on.' },

    { kind: 'tip', title: 'A first slice you can finish today',
      body: `On day one, aim for the thinnest thing that goes end to end and can be merged:

        > The PATCH route exists, validates \`channel\`, returns 400 for anything else and 204 for "sms" or "email", with a table-driven test. Storage is a stub. Behind the flag.

        It is small, but it proves the routing, the auth middleware, the request parsing and the test setup all work. That is often where the surprises are. Some people call this a **walking skeleton**: the bare bones of every layer, connected, before any flesh goes on.

        Finishing something on day one is also good for you. A merged pull request is a much better stand-up update than "still working on it".` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`vertical slicing user stories examples\`
        - \`walking skeleton software\`
        - \`expand and contract migration\`
        - \`feature flags trunk based development\`
        - \`backfill dynamodb items in batches\`

        Read your team’s own docs on how feature flags are created and removed, and how migrations are run, before your first data chore. For flags in Go code, look at how existing handlers in your repository check them: copy the local pattern.` }
  ],

  activities: [
    { type: 'bucket', after: 2, prompt: 'Proposed first steps for a "patients can upload a profile photo" ticket. Vertical slice or horizontal layer?', buckets: ['Vertical slice', 'Horizontal layer'],
      items: [
        ['Upload a JPEG and see it on the profile page', 0],
        ['Create every database table we will need', 1],
        ['Reject files over the size limit with a clear error', 0],
        ['Write all the service-layer functions', 1],
        ['Build every API endpoint, returning fake data', 1],
        ['Replace an existing photo with a new one', 0]
      ],
      explain: 'A vertical slice is a small behaviour someone can try, going through every layer. A horizontal step finishes one layer for the whole feature, so nothing is testable end to end until all the layers are done.' },

    { type: 'order', after: 4, prompt: 'Put the slices of a safe "add a field and backfill" chore in order.',
      items: ['Start writing the new field on new records', 'Dry-run the backfill in staging', 'Run the backfill in production, in batches', 'Switch reads to use the new field, with a default', 'Remove the default once the backfill is verified'],
      explain: 'Expand first (write the field, nothing reads it), fill in the old data safely, then switch reads, then contract. At every step production keeps working, and each step can be checked before the next.' },

    { type: 'tf', after: 7, statement: 'A feature flag lets you merge unfinished work into the main branch without patients seeing it.', answer: true,
      explain: 'With the flag off, the new code path never runs in production. You can merge slice by slice, test with the flag on in staging, and switch it on when the whole feature is in.' },

    { type: 'spot', prompt: 'One subtask in this plan cannot be checked when it is "done". Tap it.',
      code: { lang: 'text', src: `
        NOTIF-90 subtasks
        1. PATCH saves "sms" or "email"; 400 otherwise (tests)
        2. Reminder job reads the saved channel (tests)
        3. Backend stuff for email
        4. New patients get the default channel (tests)
        5. Missing email falls back to SMS (tests)` },
      lines: [4],
      explain: '"Backend stuff for email" names no behaviour and no check. Nobody can say when it is finished. Rewrite it as something like "Reminder job sends email through the notifications service, verified in staging".' },

    { type: 'short', q: 'What is the usual name for a switch that keeps a merged but unfinished feature turned off in production?', accept: ['feature flag', 'feature toggle', 'flag', 'toggle'],
      explain: 'A **feature flag** (or toggle). It separates *deploying* code from *releasing* behaviour, which is what makes small slices safe to merge.' },

    { type: 'mcq', q: 'NOTIF-90 relies on the notifications service sending email, which nobody on your team has tried. Which slice do you do first?',
      options: ['A short spike: send one test email through it in staging', 'The PATCH endpoint, because it is the easiest', 'The new-patient default, because the product owner cares most', 'The email template wording, so it is ready'],
      answer: 0,
      why: [null, 'Easy first feels good, but if email turns out to be impossible, everything built so far may be wasted.', 'It matters, but it does not remove the biggest risk.', 'Polish before you know the core works.'],
      explain: 'Order by **risk first**. If the notifications service cannot send email, the whole plan changes. Finding that out on day one costs an hour; on day nine it costs the sprint.' },

    { type: 'ab', q: 'Two subtask plans for the same ticket. Which would you rather work from?',
      a: { lang: 'text', label: 'By behaviour', src: `
        1. PATCH saves channel; 400 if invalid
        2. Job sends using saved channel
        3. New patients get default
        4. Missing email falls back to SMS
        (each with its tests, behind the flag)` },
      b: { lang: 'text', label: 'By layer', src: `
        1. Database changes
        2. Service layer
        3. Handlers
        4. Tests
        5. Turn it on` },
      answer: 'a',
      explain: 'The behaviour plan gives something testable and mergeable at every step and puts tests inside each slice. The layer plan has nothing to show until step 4, and testing last means bugs are found when they are most expensive.' },

    { type: 'scenario', title: 'Two weeks or ten pull requests?', intro: 'You are planning **ORD-251** (add a channel field to orders and backfill). Your lead asks for your plan before you start.',
      meters: { 'production safety': 70, 'progress visible': 30 },
      steps: [
        { text: 'How do you plan to deliver it?',
          choices: [
            { label: 'Expand-and-contract slices, each a small pull request with a check', score: 2, effects: { 'production safety': 15, 'progress visible': 20 }, feedback: 'Five small pull requests, each safe to deploy on its own. Your lead approves the plan in a minute.' },
            { label: 'One branch: add the field, backfill and switch reads, all together', score: 0, effects: { 'production safety': -25 }, feedback: 'If the backfill is slow or wrong, reads break for every order at once, and the change is too big to roll back cleanly.' },
            { label: 'Two pull requests: schema change, then everything else', score: 1, effects: { 'production safety': -5, 'progress visible': 5 }, feedback: 'Better than one, but the second is still a big bang where reads depend on data that may not be there yet.' }
          ] },
        { text: 'The backfill script is written. What before running it on production data?',
          choices: [
            { label: 'Dry run in staging, compare counts, then run in production in batches', score: 2, effects: { 'production safety': 15, 'progress visible': 10 }, feedback: 'The dry run shows 312 old orders with an unknown created_by. You add a rule for them before any real write happens.' },
            { label: 'Run it in production; it is only adding a field', score: 0, effects: { 'production safety': -30 }, feedback: 'It writes "web" to 312 orders that were actually phone orders. Now you need a second backfill to fix the first.' }
          ] },
        { text: 'Halfway through, the product owner asks whether reporting can start using the channel field this week.',
          choices: [
            { label: '"New orders have it now; old ones will after Thursday’s backfill. Is that enough?"', score: 2, effects: { 'progress visible': 25 }, feedback: 'Because you sliced it, part of the value is already live, and you can say exactly what is ready.' },
            { label: '"Not until the whole ticket is done."', score: 1, effects: { 'progress visible': -10 }, feedback: 'True for old orders, but you are hiding value that is already in production.' }
          ] }
      ],
      outro: 'Small slices, each ending in a check, ordered by risk and dependency. **Merge often; release with a flag.**' }
  ],

  flashcards: [
    { q: 'Vertical slice vs horizontal layer?', a: 'A vertical slice delivers one small behaviour through every layer. A horizontal step finishes one layer for the whole feature, so nothing works end to end until the end.' },
    { q: 'What makes a good subtask?', a: 'It names a behaviour and the check that proves it is done, and it can be reviewed and merged on its own.' },
    { q: 'What are the two rules for ordering slices?', a: 'Kill the riskiest unknown first, then follow dependencies. Polish goes last.' },
    { q: 'Why use a feature flag while slicing?', a: 'It lets you merge and deploy unfinished slices with the new behaviour switched off until everything is in.' },
    { q: 'What is a walking skeleton?', a: 'The thinnest end-to-end version that touches every layer and can be merged, proving the wiring works before adding real behaviour.' }
  ],

  glossary: [
    { term: 'Vertical slice', def: 'A small piece of behaviour delivered through every layer (entry point, logic, storage), so it can be tested and released on its own.', like: 'A slice of layer cake with every layer in it.' },
    { term: 'Horizontal slicing', def: 'Splitting work by technical layer (all database work, then all logic, then all endpoints), so nothing works end to end until the end.', like: 'Serving a layer cake one layer at a time.', aka: ['layer-by-layer'] },
    { term: 'Walking skeleton', def: 'The thinnest working version of a feature that connects every layer end to end, built first to prove the wiring.', like: 'The scaffolding and pipes before any walls go up.' },
    { term: 'Dry run', def: 'Running a script or command so it reports what it would change, without actually changing anything.', like: 'A rehearsal before opening night.', aka: ['dry-run'] },
    { term: 'Risk-first ordering', def: 'Doing the slice with the biggest unknown first, so a dead end is found while it is still cheap.', like: 'Checking the venue is free before printing the invitations.' },
    { term: 'Long-lived branch', def: 'A branch that stays unmerged for days or weeks, drifting from main and becoming hard to review and merge.', like: 'Milk left out of the fridge: the longer it sits, the worse it gets.' },
    { term: 'Dark launch', def: 'Deploying new code to production with its behaviour hidden (often by a flag), so it can be merged and checked before users see it.', like: 'A shop fitted out behind papered-over windows.' }
  ],

  takeaways: [
    'Slice **vertically**: small behaviours through every layer.',
    'Every subtask ends in a **check** you can show.',
    'Order by **risk**, then **dependencies**. Spike the scary unknown.',
    'Merge daily; hide unfinished work behind a **feature flag**.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.lesson('dt-estimate', {
  eli5: 'Give estimates as honest ranges, split work until you can size it, say "I will know after the spike" when you do not know, and tell people early when you are stuck.',

  cards: [
    { kind: 'concept', title: '"How long will it take?"',
      body: `Refinement. The tech lead points at NOTIF-90 and looks at you: *"How long?"* You want to look capable, so you say **"Two days."**

        It takes eight. Not because you were slow: the notifications service could not send email yet, one test setup took a day to understand, and the review waited over a weekend. But all anyone remembers is "two days".

        Estimating is not about being right. Nobody can be right about work they have not done. It is about being **honest about what you know**, making the unknowns visible, and **updating people** as you learn. That is a skill, and it is very learnable.` },

    { kind: 'metaphor', title: 'A satnav, not a promise',
      body: `Ask a friend how long the drive to Manchester takes and they say "two and a half to three and a half hours, depending on the M6". That is a **range**, and the width of the range is the honest part: it tells you how much they do not know.

        A satnav goes further: its arrival time **updates** as you drive. Hit traffic and it tells you at once, not when you arrive.

        A good estimate is the same: a range with its reasons, then updated as you learn. "Two days" said once and never revisited is a promise dressed as an estimate.` },

    { kind: 'concept', title: 'Why estimates are ranges',
      body: `Every ticket has three kinds of work in it:

        - **Known work:** "add a field, write the handler". You can size this roughly.
        - **Known unknowns:** "can the notifications service send email?" You know there is a question; you do not know the answer.
        - **Unknown unknowns:** the flaky test setup you have not met yet.

        The first gives you the low end of the range. The second and third make it wider. As you work, unknowns turn into known work and the range **narrows**. That is why an estimate at the start is wide and one halfway through can be tight.

        A single number hides all of that. A range with "depends on X" shows it.` },

    { kind: 'compare', title: 'Story points vs time',
      body: 'Teams estimate in one of two currencies. Experts genuinely disagree about which is better, and some teams skip estimating altogether and just count how many tickets they finish.',
      cols: ['Story points', 'Time (days)'],
      rows: [
        ['Measures', 'Relative size: effort, complexity, uncertainty', 'Expected working days'],
        ['Typical scale', '1, 2, 3, 5, 8, 13 (gaps grow with size)', 'Half-days, days'],
        ['Meaning', 'Only within one team: "bigger than that 3"', 'Same for everyone, so easy to misuse as a deadline'],
        ['Forecasting', 'Average points finished per sprint (**velocity**)', 'Add up the days, then add time for meetings and reviews'],
        ['Trap', 'Treating points as hours in disguise', 'Forgetting that working days are not calendar days']
      ] },

    { kind: 'example', title: 'Split until you can estimate',
      body: `"How long for NOTIF-90?" is too big to answer. "How long for slice 1?" is not. Estimate each slice from the last lesson as a range:

        | Slice | Range |
        |---|---|
        | Spike: can notifications send email? | ½ day (time-boxed) |
        | PATCH saves channel, with tests | ½–1 day |
        | Reminder job uses the channel | 1–2 days |
        | New-patient default | ½–1 day |
        | Missing email falls back to SMS | ½ day |
        | Review, fixes, deploy | 1–2 days |

        Total: about **4 to 7 days**, assuming the spike says yes. If any slice still feels unsizeable ("2 to 10 days?"), it is too big or hides an unknown: split it again, or spike it.` },

    { kind: 'tip', title: 'Pad for unknowns, out loud',
      body: `Everyone pads estimates. The question is whether you do it **secretly** (doubling the number and hoping) or **openly**.

        Open padding names the reason:

        > "4 to 7 days. The top end covers the reminder job’s test setup, which I have not used before, and review over the bank holiday."

        Also count the time that is not coding: waiting for review, stand-ups and refinement, deploys, answering questions. A "two-day" task is rarely done in two calendar days.

        Open padding is better for you too: when the top end happens, you said why in advance, so it reads as planning, not failure.` },

    { kind: 'code', title: '"I don’t know yet. I will know after the spike."',
      body: 'The most useful estimate sentence you will ever learn. It is honest, specific, and it gives a date for a better answer.',
      code: { lang: 'text', src: `
        Me, in refinement:

        "I can't size the email part yet: nobody knows if
        the notifications service supports email.

        I'd like a half-day spike tomorrow to find out.
        By Wednesday noon I'll post a range on the ticket.

        If it does support email: probably 4 to 7 days.
        If it doesn't: that's a separate ticket for the
        notifications team, and ours waits on it."`,
        notes: {
          3: 'Name the specific unknown. "It’s complicated" is not an estimate.',
          6: 'A time-boxed way to remove the unknown, and **when** you will report back.',
          9: 'Give the conditional range you *can* give. People can plan with "if X then Y".',
          10: 'Say what the bad branch means, including who else it affects.'
        } } },

    { kind: 'code', title: 'Stand-up updates that are actually useful',
      body: 'Stand-up is not a report on how busy you were. It is the team checking whether work is flowing and **who needs help**.',
      code: { lang: 'text', src: `
        Not useful:
          "Yesterday I worked on NOTIF-90. Today I'll
           carry on with NOTIF-90. No blockers."

        Useful:
          "NOTIF-90: slice 1 is merged, PATCH saves the
           channel. Today: the reminder job, PR by 4pm.
           Risk: test setup for the job is new to me.
           Blocker: still no answer on email support from
           notifications. Could someone who knows that
           client pair with me for 15 minutes?"`,
        notes: {
          2: 'Says nothing anyone can act on. After four days of this, people start to worry, and they are right to.',
          6: 'Progress in **finished, checkable** terms.',
          7: 'What today will produce, and when.',
          8: 'A **risk**: not blocking yet, but might be.',
          9: 'A **blocker**, plus a specific, small request for help. This is the most valuable sentence in the update.'
        } } },

    { kind: 'pitfall', title: '"Nearly done" for four days',
      body: `The classic slow-motion disaster: day 3 "nearly done", day 4 "nearly done, just one thing", day 5 "nearly done"… Meanwhile the release is planned around your ticket.

        Raise blockers and slips **early**:

        - If you have been stuck on one thing for **half a day**, say so, in the team channel, not just tomorrow at stand-up.
        - The moment you know your range is wrong, **update it on the ticket** ("now 6–9 days because…"). Bad news early is useful; bad news late is a crisis.
        - "Blocked" means you cannot make progress at all. Say what you are waiting on and from whom, and move the ticket.

        Nobody minds a revised estimate. Everybody minds a surprise.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`story points vs hours estimation\`
        - \`cone of uncertainty software estimation\`
        - \`how to give a good standup update\`
        - \`how to raise a blocker at work engineer\`
        - \`three point estimation\`

        Then read your team’s own way of working: whether you use points or days, what your sprint length is, and how blockers are flagged on your board. Every team does it a little differently, and the local way is the one that matters.` }
  ],

  activities: [
    { type: 'tf', after: 3, statement: 'A story point means the same amount of work in every team, so points can be compared between teams.', answer: false,
      explain: 'Points are **relative** within one team ("this is bigger than that 3"). Another team’s 5 might be your 2. Comparing velocities between teams is a well-known misuse.' },

    { type: 'estimate', after: 4, q: 'Four slices are each estimated at 1 to 2 days. What is the top of the range for all four together, in days, before review time?', answer: 8, unit: 'days', scale: 'linear', min: 1, max: 20, tolerance: 1.2,
      explain: 'Add the top ends: 4 × 2 = 8 days (and the bottom ends: 4 × 1 = 4). So the honest answer is "4 to 8 days, plus review", not "6 days".' },

    { type: 'cloze', after: 6, text: '"I {{don’t know}} yet. I’ll do a half-day {{spike}} tomorrow and post a {{range}} on the ticket by Wednesday."',
      distractors: ['promise', 'deadline', 'guarantee', 'refactor'],
      explain: 'Admit the unknown, say how you will remove it (a time-boxed spike), and commit to a time when you will give a better estimate, as a range.' },

    { type: 'ab', q: 'Your tech lead asks how long the reminder-channel feature will take. Which answer is more useful?',
      a: { lang: 'text', label: 'One number', src: `
        "Three days."` },
      b: { lang: 'text', label: 'Range with reasons', src: `
        "4 to 7 days if notifications can send
        email; I'll know after a half-day spike
        tomorrow. If not, we need their team."` },
      answer: 'b',
      explain: 'The range shows how much is unknown, names the biggest risk and says when it will be resolved. The single number sounds confident but hides all of that, and becomes a promise the moment it is said.' },

    { type: 'bucket', prompt: 'Can you estimate it now, or does it need splitting or a spike first?', buckets: ['Estimate now', 'Split it first', 'Spike it first'],
      items: [
        ['Add a "channel" field to the PATCH request validation', 0],
        ['Rebuild the whole notifications system', 1],
        ['Find out whether the SMS provider supports scheduled sends', 2],
        ['Write a unit test for the fallback to SMS', 0],
        ['Patients can manage all their settings in the app', 1],
        ['Can we read DynamoDB from the reporting tool at all?', 2]
      ],
      explain: 'Small, familiar work can be sized now. Big work must be split into slices you can see the end of. A question nobody can answer yet needs a time-boxed spike before any estimate means anything.' },

    { type: 'spot', prompt: 'Which line of this stand-up update should have been said yesterday, in the team channel?',
      code: { lang: 'text', src: `
        ORD-251: the backfill dry run passed in staging.
        Today: running it in production in batches.
        Also, I've been stuck since yesterday morning on
        getting production read access, still waiting.
        Should be done by end of day.` },
      lines: [3, 4],
      explain: 'Stuck for a whole day, waiting on access, and only mentioned now, buried in the middle. A blocker should be raised as soon as it costs you about half a day, with who you are waiting on, so someone can unblock you.' },

    { type: 'mcq', q: 'You estimated 3–5 days. On day 4 you realise it will be more like 8. What do you do?',
      options: ['Update the ticket with the new range and reason', 'Work evenings to hit 5 days so nobody notices', 'Say nothing until day 5 in case you catch up', 'Quietly drop the tests to claw back time'],
      answer: 0,
      why: [null, 'Unsustainable, and it teaches everyone your estimates are accurate when they are not.', 'The release is being planned around your old range. Silence makes the surprise bigger.', 'Then the ticket is not done, and the bugs arrive later at a higher cost.'],
      explain: 'Revised estimates are normal and expected. Updating early, with a reason, lets the team re-plan while it is still cheap. Bad news early is information; bad news late is a crisis.' },

    { type: 'scenario', title: 'Refinement, estimate, reality', intro: 'It is refinement. **NOTIF-90** is on the screen. The tech lead asks you to estimate it.',
      meters: { 'trust': 60, 'stress': 30 },
      steps: [
        { text: 'You have read the ticket but you do not know if the notifications service can send email. What do you say?',
          choices: [
            { label: '"I can’t size the email part until a half-day spike. Otherwise roughly 4 to 7 days."', score: 2, effects: { 'trust': 15 }, feedback: 'Honest, specific and useful. The tech lead adds the spike to tomorrow and the range to the ticket.' },
            { label: '"Two days."', score: 0, effects: { 'trust': -5, 'stress': 25 }, feedback: 'It sounded confident. It will not survive contact with the notifications service.' },
            { label: '"No idea, sorry."', score: 1, effects: { 'trust': -5, 'stress': 5 }, feedback: 'Honest, but not helpful. Say what you do not know and how you will find out.' }
          ] },
        { text: 'Day 3. The reminder job’s tests use a setup you do not understand and you have been stuck for four hours.',
          choices: [
            { label: 'Post in the team channel: what you tried, where you are stuck, ask for 15 minutes', score: 2, effects: { 'stress': -15, 'trust': 10 }, feedback: 'A teammate explains the fake clock in ten minutes. You are moving again before lunch.' },
            { label: 'Keep trying alone; asking looks weak', score: 0, effects: { 'stress': 20, 'trust': -10 }, feedback: 'Another day gone. When you finally ask, the answer takes ten minutes.' }
          ] },
        { text: 'Day 5. It is clear the range is now 7 to 9 days, not 4 to 7.',
          choices: [
            { label: 'Update the ticket with the new range and why, and say it at stand-up', score: 2, effects: { 'trust': 10, 'stress': -10 }, feedback: 'The product owner moves the release by two days. Nobody is upset; they had time to plan.' },
            { label: 'Keep "nearly done" going and hope', score: 0, effects: { 'trust': -25, 'stress': 20 }, feedback: 'The release is announced, then pulled. Now the conversation is about trust, not days.' }
          ] }
      ],
      outro: 'Ranges with reasons, spikes for the unknowns, blockers raised at half a day, and estimates **updated** as you learn.' }
  ],

  flashcards: [
    { q: 'Why give an estimate as a range?', a: 'Because the work contains unknowns. The width of the range shows how much is unknown, and it narrows as you learn.' },
    { q: 'Story points vs time?', a: 'Points measure relative size within one team; time is working days. Points are not comparable between teams.' },
    { q: 'What do you say when you cannot estimate yet?', a: '"I don’t know yet. I’ll know after the spike": name the unknown, time-box the spike and give a date for the range.' },
    { q: 'What makes a stand-up update useful?', a: 'Finished, checkable progress, what today will produce, risks, and blockers with a specific request for help.' },
    { q: 'When should you raise a blocker?', a: 'Early: once it has cost you about half a day, in the team channel, saying what you are waiting on and from whom.' }
  ],

  glossary: [
    { term: 'Story points', def: 'A relative unit a team uses to size tickets by effort, complexity and uncertainty compared with each other, not by hours.', like: 'T-shirt sizes: you know an L is bigger than an M, not how many grams it weighs.', aka: ['story point', 'points'] },
    { term: 'Velocity', def: 'The average number of story points a team finishes per sprint, used to forecast how much fits in the next one.', like: 'Your average pages read per week, used to guess when you will finish a book.' },
    { term: 'Known unknown', def: 'A question you know you need answered but cannot answer yet, such as whether a service supports a feature.', like: 'Knowing the road might be closed, but not yet whether it is.' },
    { term: 'Unknown unknown', def: 'A problem you have not imagined yet and will only discover while doing the work.', like: 'The pipe behind the wall nobody knew was there.' },
    { term: 'Stand-up', def: 'A short daily team meeting to share progress, plans, risks and blockers, so work keeps flowing.', aka: ['daily stand-up', 'daily scrum', 'standup'], like: 'A pit-stop check: quick, focused on what needs fixing now.' },
    { term: 'Blocker', def: 'Something that stops you making any progress on a ticket until someone else acts, such as missing access or an unanswered question.', like: 'A locked door: you can only wait or find someone with the key.' },
    { term: 'Cone of uncertainty', def: 'The idea that estimates are very uncertain at the start of work and narrow as unknowns are resolved.', like: 'A weather forecast for next month vs for tomorrow.' }
  ],

  takeaways: [
    'Estimates are **ranges with reasons**, not promises.',
    'Split until you can size it; **spike** what you cannot.',
    '"I don’t know yet, I’ll know after the spike" is a great answer.',
    'Useful stand-ups name risks and blockers. Raise blockers at **half a day**.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.boss('dev-tickets', {
  title: 'The Backlog Hydra',
  intro: 'Cut one vague ticket and two more grow back. Prove you can read a ticket, decode its jargon, turn its criteria into tests, ask the right questions, slice it and estimate it honestly.',
  questions: [
    { type: 'mcq', q: 'You have one sentence of time to check a ticket before starting. Which part tells you when **this** ticket is finished?',
      options: ['The acceptance criteria', 'The title', 'The priority field', 'The linked epic'],
      answer: 0,
      explain: 'Acceptance criteria are the checkable conditions for this ticket. The title is a label, priority says how soon, and the epic is the bigger goal it belongs to.' },

    { type: 'match', prompt: 'Who usually writes or owns each part of a ticket?',
      pairs: [
        ['Description and acceptance criteria', 'Product owner'],
        ['Tech notes', 'Tech lead'],
        ['Subtasks and the plan', 'You, the developer'],
        ['Steps to reproduce', 'Whoever found the bug']
      ] },

    { type: 'bucket', prompt: 'Unknown words from a new ticket. Which pile, and therefore where to look?', buckets: ['Product term', 'Team or service name', 'Technology term', 'General concept'],
      items: [
        ['repeat prescription', 0],
        ['clinic rota', 0],
        ['orders-api', 1],
        ['the v4 handler', 1],
        ['DynamoDB conditional update', 2],
        ['Cognito app client', 2],
        ['idempotent', 3],
        ['429 Too Many Requests', 3]
      ],
      explain: 'Product terms: ask the product owner. Team and service names: READMEs and your team. Technology terms: official docs. General concepts: any good course or search.' },

    { type: 'order', prompt: 'Put the ticket method in order.',
      items: ['Skim for the gist', 'Mark unknowns', 'Sort and look up the blocking ones', 'Write clarifying questions', 'Slice into testable steps', 'Estimate as a range'],
      explain: 'Understand first, then question, then plan. You cannot slice well until the questions that change the plan are answered, and you cannot estimate until you have slices.' },

    { type: 'multi', q: 'The AC say "age must be between 18 and 65". Which values are boundary tests?',
      options: ['17', '18', '65', '66', '40', '0'],
      answers: [0, 1, 2, 3],
      explain: 'Both sides of both ends: 17 and 18, 65 and 66. 40 is the middle that almost any code gets right; 0 is a fine error case but will not catch an off-by-one.' },

    { type: 'spot', prompt: 'The ticket says "limit: optional, 1 to 50, default 20". Which test row expects the wrong result?',
      code: { lang: 'go', src: `
        {"no limit uses default", "postcode=AB1+2CD", http.StatusOK},
        {"limit at min", "postcode=AB1+2CD&limit=1", http.StatusOK},
        {"limit just under min", "postcode=AB1+2CD&limit=0", http.StatusOK},
        {"limit at max", "postcode=AB1+2CD&limit=50", http.StatusOK},
        {"limit just over max", "postcode=AB1+2CD&limit=51", http.StatusBadRequest},` },
      lines: [3],
      explain: '0 is outside "1 to 50", so it must be rejected with 400 (`http.StatusBadRequest`). A missing limit is fine (it uses the default); a limit of 0 is not the same as a missing one.' },

    { type: 'cloze', code: true, text: 'for _, tc := range tests {\n  t.{{Run}}(tc.name, func(t *testing.{{T}}) {\n    // one subtest per row of the test plan\n  })\n}',
      distractors: ['Do', 'Test', 'B', 'Case'],
      explain: '`t.Run` starts a named subtest for each row, and the function receives its own `*testing.T`. A failure then names the exact row, such as `TestListAddresses/limit_at_max`.' },

    { type: 'tf', statement: 'A sensible assumption you proceed on should be written where others will see it, such as the ticket or the pull request description.', answer: true,
      explain: 'An unrecorded assumption is just a silent guess. Written down, it can be corrected cheaply by the person who knows.' },

    { type: 'tf', statement: 'Splitting work by layer (all database work, then all logic, then all endpoints) gets something testable end to end sooner than vertical slices.', answer: false,
      explain: 'The opposite. Layer-by-layer means nothing works end to end until the last layer is done. A vertical slice gives you a small working behaviour on day one.' },

    { type: 'short', q: 'On a ticket, what does "AC" stand for?', accept: ['acceptance criteria', 'acceptance criterion'],
      explain: '**Acceptance criteria**: the checkable conditions this ticket must meet. Each one usually becomes one or more tests.' },

    { type: 'ab', q: 'Two stand-up updates on day 3 of a ticket. Which is more useful to the team?',
      a: { lang: 'text', label: 'Busy', src: `
        "Still working on ORD-251, it's going
        fine, should be done soon. No blockers."` },
      b: { lang: 'text', label: 'Specific', src: `
        "ORD-251: dry run passed in staging.
        Today: production backfill in batches.
        Blocker: no prod read access yet; I've
        asked the platform team, can anyone chase?"` },
      answer: 'b',
      explain: 'The specific update gives checkable progress, today’s goal and a named blocker with a request the team can act on. "Going fine, done soon" gives nobody anything to do, and hides problems until they are late.' },

    { type: 'estimate', q: 'Three slices are estimated at ½–1, 1–2 and 1–3 days. What is the top end of the total range, in days?', answer: 6, unit: 'days', scale: 'linear', min: 1, max: 15, tolerance: 1.2,
      explain: 'Add the top ends: 1 + 2 + 3 = 6. The bottom is ½ + 1 + 1 = 2½. So "2½ to 6 days, plus review", and the width tells everyone how much is still unknown.' }
  ]
});

KS.sheet('dev-tickets', {
  title: 'Reading & breaking down tickets cheat sheet',
  sections: [
    { title: 'Ticket anatomy', md: `| Part | For | Ask |
|---|---|---|
| Title, description | what and why | product owner |
| Acceptance criteria | done for *this* ticket | product owner |
| Tech notes | how, constraints, decisions | tech lead |
| Dependencies, links | what blocks you, who is affected | owners |
| Subtasks, estimate | your plan | you |

**Types:** story (user value) · task · bug (expected vs actual, steps to reproduce) · spike (time-boxed answer) · chore (upkeep) · epic (many tickets).
**Ready** = can start without guessing. **Done** = team checklist for every ticket.` },

    { title: 'The method', md: `1. **Skim** for the gist: what changes for the user?
2. **Mark** every unknown word
3. **Sort**: product · team/service · technology · general
4. **Look up** only what changes the code or the tests
5. **Ask** clarifying questions, in the ticket
6. **Slice** into testable, mergeable steps
7. **Estimate** as a range, with reasons

Service names → README or team. Tech terms → official docs. Keep a **personal glossary**. Try Library → **Ticket Decoder** (nothing leaves your device).` },

    { title: 'Acceptance criteria → tests', md: `- **Given / When / Then** = arrange / act / assert
- Each validation-table row → at least one test (status + error code)
- Cover **happy**, **edge** (valid but unusual), **error** (reject or handle)
- Ranges: test **both sides of both ends** (1–50 → 0, 1, 50, 51)
- Don’t forget defaults, empty results, dependency down (503), rate limit (429)

\`\`\`go
{"limit above max", "postcode=AB1+2CD&limit=51", http.StatusBadRequest},
\`\`\`
One row per case, \`t.Run(tc.name, …)\` per row.` },

    { title: 'Questions & assumptions', md: `- Look for **gaps**, **contradictions**, **assumptions**, **ambiguity**
- Decisions (ADR, design doc) → ask *why*, don’t reopen in a comment
- Behaviour → product owner · approach → tech lead · design reasons → author · their service → owning team
- A good question: line it refers to → context → question → options → your suggestion → what you’ll do meanwhile, by when
- Assume only if **cheap to change**, **low risk**, answer not soon. **Write it down.**
- Once answered: **update the AC**` },

    { title: 'Slicing', md: `| Vertical slice | Horizontal layer |
|---|---|
| one behaviour, every layer | one layer, whole feature |
| testable on day 1 | testable at the end |

- Each subtask = **behaviour + check** ("PATCH saves channel; 400 otherwise, with tests")
- Order: **riskiest unknown first** (spike it), then dependencies, polish last
- Data changes: expand → backfill (dry run, batches) → switch reads → contract
- Merge unfinished slices behind a **feature flag**; remove the flag after` },

    { title: 'Estimating & reporting', md: `- Estimates are **ranges with reasons**; they narrow as unknowns go
- **Points** = relative size in one team; **time** = working days (not calendar days)
- Too big to size → split. Unknown → "**I’ll know after the spike**", with a date
- Pad **openly**: name the risks, count review and meetings
- Stand-up: finished progress · today’s goal · risks · blockers + a specific ask
- Stuck half a day → say so in the channel. Range wrong → update the ticket **now**` }
  ]
});

