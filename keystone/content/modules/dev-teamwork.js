/* Module: dev-teamwork — PRs, Reviews & Growing.  Schema: docs/CONTENT_GUIDE.md.  Check with: node tools/validate.mjs dev-teamwork */

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('tw-pr', {
  eli5: 'A pull request is you asking a colleague to check your change before it goes live, so the kindest thing you can do is make it small, explain it, and show how to try it.',

  cards: [
    { kind: 'concept', title: 'The PR nobody opens',
      body: `It is Thursday. Your [[pull request|Pull request]] (PR) has been sitting there since Monday. Two reviewers are assigned. Nobody has said a word.

        You open it and see what they see: **47 files changed, +1,412 −389**, the title \`fixes\`, and a description that says *"updated some stuff, should work"*.

        Nobody is ignoring you out of spite. Reviewing that PR would take an afternoon and they don’t know where to start, so it keeps sliding to tomorrow.

        Here is the good news: **this is the most fixable problem in your whole job.** A PR people want to review is a skill, and it is mostly a checklist.` },

    { kind: 'metaphor', title: 'A meal kit, not a bag of shopping',
      body: `Imagine handing a friend a bag of shopping and saying "make dinner". They have to guess what you meant, what goes with what, and whether the chillies are for this dish or next week.

        Now hand them a **meal kit**: one dish, ingredients portioned, a recipe card on top that says what it is, why it’s good and how to check it’s cooked.

        A good PR is a meal kit. **One change**, only the code that change needs, and a description on top that tells the reviewer what they are looking at and how to check it works.

        Where the metaphor stops: your reviewer also has to *eat the consequences* if it breaks production, so they deserve the recipe card even more.` },

    { kind: 'concept', title: 'Small PRs get better reviews',
      body: `Reviewers read a 50-line change line by line. They *skim* a 1,000-line change and type "LGTM". So the big PR is not just slower; it is **reviewed worse**.

        Rules of thumb that work on most teams:

        - **One idea per PR.** "Add the status filter" is one PR. "Rename the client package" is another.
        - **Split refactoring from behaviour changes.** A pure move or rename is easy to approve on its own; mixed in with logic, it hides the logic.
        - **Land it in steps.** Model, then store, then handler, each with tests, each mergeable on its own (a [[feature flag|Feature flag]] can hide unfinished work).

        Small does not mean trivial. It means **one thing a reviewer can hold in their head at once.**` },

    { kind: 'example', title: 'A description that gets a fast yes',
      body: 'Real PR description from `orders-api` at Juniper Health. **Tap the highlighted lines.**',
      code: { lang: 'text', src: `
        Add ?status= filter to GET /v1/orders

        Ticket: ORD-318

        ## What
        GET /v1/orders accepts an optional status query param
        (pending, paid, shipped). Unknown values return 400.

        ## Why
        The support dashboard loads every order and filters in
        the browser. Big accounts time out.

        ## How to test
        go test ./internal/orders/...
        curl -i 'localhost:8080/v1/orders?status=paid'
        curl -i 'localhost:8080/v1/orders?status=banana'  # 400

        ## Notes for reviewers
        Start with handler.go. store.go only adds a WHERE clause.
        No migration: status is already indexed.`,
        notes: {
          1: 'The **title** says what the change does, in plain words. It becomes the merge commit message on many teams, so make it useful in `git log` a year from now.',
          3: '**Link the ticket.** Most tools turn the ticket key into a link, and the ticket holds the acceptance criteria the reviewer will check against.',
          5: '**What**: the behaviour change, as the user or caller sees it. Not a list of files.',
          9: '**Why**: the problem. This is the part that ages best: in a year, nobody remembers why the code is like this.',
          13: '**How to test**: exact commands a reviewer can copy. Showing the error case proves you thought about it.',
          18: '**Notes for reviewers**: where to start and what is boring. You are saving them time, and they notice.'
        } } },

    { kind: 'pitfall', title: 'The description that scares reviewers',
      body: `Compare it with this one, from the PR that sat for three days:

        > fixes
        >
        > updated some stuff, should work. also refactored the payments client while I was in there. tests are flaky so I skipped a couple. lmk

        Every sentence raises a question. *Which* stuff? Should work *how*, did you run it? Why is the **payments client** in an order-list change? **Which** tests did you skip?

        None of this means the code is bad. It means the reviewer has to do detective work before they can even start. Write the description you would want to receive at 4pm on a Friday.` },

    { kind: 'code', title: 'Commit messages: notes to your future self',
      body: 'Commits are the history `git log` and `git blame` will show for years. Tap the lines.',
      code: { lang: 'text', src: `
        $ git log --oneline
        a41c9e2 Return 400 for unknown order status values
        7be1f03 Add status filter to order store query
        19d03aa Add status to ListOrders request struct

        $ git log --oneline   # the other way
        e02b771 wip
        c9f4410 fix
        5a7d2e8 more fixes
        b11e3c0 address comments`,
        notes: {
          2: 'A **subject line** in the imperative mood ("Return", "Add") that finishes the sentence *"If applied, this commit will…"*. Keep it short, around 50 characters, so it fits in one-line views.',
          4: 'Read bottom to top: each commit is one small, sensible step. A reviewer can follow the story commit by commit.',
          7: '"wip" means "work in progress". Fine on your own machine, useless in shared history.',
          10: 'If your team **squash-merges** (all commits become one on merge), these messy ones disappear. Then the PR title and description become the history, which is one more reason to write them well.'
        } },
      note: 'Need to explain *why*? Leave a blank line after the subject and write a short body. That is where the reasoning lives.' },

    { kind: 'concept', title: 'Show it working: curl and screenshots',
      body: `A reviewer believes what they can see. So **show the change working**:

        - **API change?** Paste the \`curl\` command and the response, including the status line. Seeing \`HTTP/1.1 400 Bad Request\` and the error body tells them you tested the unhappy path.
        - **Anything visual** (an email template, an admin page)? A before and after screenshot.
        - **Performance change?** Before and after numbers, and how you measured.

        \`\`\`sh
        $ curl -i 'localhost:8080/v1/orders?status=banana'
        HTTP/1.1 400 Bad Request
        {"error":"invalid_status","allowed":["pending","paid","shipped"]}
        \`\`\`

        Strip anything sensitive first: tokens, real emails, real customer data.` },

    { kind: 'concept', title: 'Draft PRs: show it early, on purpose',
      body: `Not sure your approach is right? Don’t polish for three days and then find out. Open a **[[draft PR|Draft pull request]]**: a PR clearly marked "not ready to merge", which most tools won’t let anyone merge by accident.

        Put a question at the top: *"Before I write the tests: is a new store method the right place for this, or should it go in the query builder?"* Tag one person and ask for ten minutes.

        Early feedback on **direction** costs the reviewer little and saves you days. When it’s ready, click **Ready for review**, and the normal review starts.

        Asking early is not a sign you’re weak. It is exactly what experienced engineers do.` },

    { kind: 'steps', title: 'Self-review before you ask anyone',
      body: 'Five minutes that save a round of comments. Do these every time.',
      steps: [
        { title: 'Read your own diff in the PR page', body: 'Not in your editor. The PR view shows you what the reviewer sees, and mistakes jump out there: stray debug prints, commented-out code, a file you never meant to commit.' },
        { title: 'Run the tests and the linter', body: '`go test ./...` and whatever the CI runs. Never ask a human to review something a machine has already rejected.' },
        { title: 'Check it against the ticket', body: 'Go through the acceptance criteria one by one. Is each one done, and is each one tested?' },
        { title: 'Leave comments on your own PR', body: 'Point at the tricky line: "I chose a map here because…". It answers the question before it’s asked.' },
        { title: 'Fill in the description, then request review', body: 'What, why, how to test, ticket link, notes for reviewers. Then pick reviewers who know this area.' }
      ] },

    { kind: 'tip', title: 'What to search for',
      body: `When you want more on any of this, try:

        - \`how to write a good pull request description\`
        - \`git commit message imperative mood\`
        - \`git add -p\` (stage part of a file, so one commit holds one idea)
        - \`github draft pull request\`
        - \`stacked pull requests\`

        Read **GitHub Docs** on pull requests and code review (or your own tool’s docs if you use GitLab or Bitbucket), and the chapters on commits and branching in the free **Pro Git** book.` }
  ],

  activities: [
    { type: 'tf', after: 2, statement: 'A 1,200-line PR usually gets a more thorough review than the same work split into four 300-line PRs, because the reviewer sees the whole picture at once.', answer: false,
      explain: 'Big PRs get **skimmed**. Reviewers can hold one idea in their head at a time, so four focused PRs get four careful reviews. Put the big picture in the description or in a linked design note instead.' },

    { type: 'bucket', after: 3, prompt: 'Sort these lines from a PR description into the section they belong in.', buckets: ['What', 'Why', 'How to test'],
      items: [
        ['The order list now accepts `?status=paid`', 0],
        ['Unknown status values return 400 with the allowed list', 0],
        ['Support’s dashboard times out for large accounts', 1],
        ['Filtering in the browser downloads every order', 1],
        ['`go test ./internal/orders/...`', 2],
        ['`curl -i \'localhost:8080/v1/orders?status=banana\'` gives 400', 2],
        ['Seed data: `make seed` creates 50 orders per status', 2]
      ],
      explain: '**What** is the behaviour change, **why** is the problem it solves, and **how to test** is anything a reviewer can copy and run. Keeping them apart lets a reviewer jump to the part they need.' },

    { type: 'spot', prompt: 'You are about to review this PR. Which line should make you most nervous?',
      code: { lang: 'text', src: `
        Add retry to the address-lookup client

        Ticket: ADDR-77

        Retries timeouts up to 3 times with backoff.
        Also renamed a few things in the payments client.
        Tested with go test ./internal/addresslookup/...` },
      lines: [6],
      explain: 'A **payments** change smuggled into an address-lookup PR. It is unrelated, it touches money, and the test line does not cover it. Ask for it to be split into its own PR.' },

    { type: 'ab', q: 'Which set of commits would you rather find with `git log` a year from now?',
      a: { lang: 'text', label: 'Descriptive', src: `
        Add Retry-After header to 429 responses
        Store resend time on challenge record
        Reject a second code request within 30 seconds` },
      b: { lang: 'text', label: 'Quick', src: `
        wip
        fix tests
        address review comments` },
      answer: 'a',
      explain: 'The descriptive commits finish the sentence "If applied, this commit will…", so each one explains itself in `git log` and `git blame`. "wip" and "fix tests" tell your future self nothing.' },

    { type: 'order', prompt: 'Put the self-review routine in a sensible order, from finishing the code to asking for review.',
      items: ['Run the tests and the linter locally', 'Read your own diff in the PR page', 'Remove debug prints and stray files', 'Check each acceptance criterion is done and tested', 'Write the description: what, why, how to test, ticket link', 'Request review from people who know the area'],
      explain: 'Let the machines reject it first, then look at it the way the reviewer will, tidy it, check it against the ticket, explain it, and only then spend a colleague’s time.' },

    { type: 'cloze', text: 'Not sure your approach is right? Open a {{draft}} PR and ask one specific question. When it is finished, link the {{ticket}}, and for an API change paste a {{curl}} command with the response, so the reviewer can see it {{working}}.',
      distractors: ['merged', 'screenshot', 'private', 'branch'],
      explain: 'Draft PRs get early feedback on direction. The ticket link gives the reviewer the acceptance criteria, and a curl example with its response shows the change working, including the error cases.' },

    { type: 'mcq', q: 'You have built half of a feature and are unsure whether your new `OrderFilter` type belongs in the store or the handler. What is the best move?',
      options: ['Open a draft PR with one question about where `OrderFilter` belongs, and tag one person', 'Finish everything, polish it, then open a normal PR so nobody sees unfinished work', 'Message the whole team channel with a screenshot of your editor', 'Pick one at random; reviewers will say if it is wrong'],
      answer: 0,
      why: [null, 'If the direction is wrong you find out after days of polish, and rework costs far more than a ten-minute early look.', 'A channel of people with no diff and no context cannot answer well. A draft PR gives them the actual code.', 'Reviewers might say so, but only after you have built everything on top of the guess.'],
      explain: 'A **draft PR** with one specific question gets cheap feedback on direction while changing course is still easy. It is what experienced engineers do.' },

    { type: 'scenario', title: 'The PR that won’t move', intro: 'You are at Juniper Health. Your PR adding a `status` filter to `orders-api` has had no review for three days. It is +1,412 −389 across 47 files, because you also tidied the payments client and renamed some packages along the way.',
      meters: { 'time to merge': 40, 'team goodwill': 70 },
      steps: [
        { text: 'Your tech lead asks in stand-up how it is going. What do you say?',
          choices: [
            { label: '“It’s ready, just waiting on reviews.”', score: 0, effects: { 'time to merge': -10 }, feedback: 'True, but it puts the problem on everyone else. Nothing changes, and it sits for another two days.' },
            { label: '“I think it’s too big to review. Can I split it? Who’s best to look at the order part?”', score: 2, effects: { 'time to merge': 20, 'team goodwill': 10 }, feedback: 'Naming the problem yourself is a strong move. Your lead suggests three PRs and offers to review the first one today.' },
            { label: 'Say nothing and ping both reviewers privately every few hours', score: 0, effects: { 'team goodwill': -20 }, feedback: 'Repeated nudges on a PR that is hard to review make people avoid it more, and you.' }
          ] },
        { text: 'You agree to split it. How?',
          choices: [
            { label: 'Three PRs: the package renames alone, the payments tidy-up alone, then the status filter', score: 2, effects: { 'time to merge': 20 }, feedback: 'Each one is one idea. The rename is mechanical and gets approved in minutes; the filter is now 180 lines a reviewer can actually read.' },
            { label: 'Two PRs: all the backend files, then all the test files', score: 0, effects: { 'time to merge': -10 }, feedback: 'Splitting by file type means neither PR makes sense on its own, and the first one has no tests. Split by **idea**, not by folder.' },
            { label: 'Keep one PR but add a long description explaining all 47 files', score: 1, effects: { 'time to merge': 5 }, feedback: 'A good description helps, but it is still an afternoon of reviewing. Size is the problem.' }
          ] },
        { text: 'The filter PR is ready. What goes in its description?',
          choices: [
            { label: 'What, why, how to test with curl, the ticket link, and where to start reading', score: 2, effects: { 'time to merge': 15, 'team goodwill': 10 }, feedback: 'Approved before lunch, with one small suggestion. That is what a PR people want to review looks like.' },
            { label: '“Status filter, see ticket.”', score: 1, effects: { 'time to merge': 5 }, feedback: 'The ticket link helps, but the reviewer still has to work out how to test it and where to start.' }
          ] }
      ],
      outro: 'Most "slow review" problems are really "hard to review" problems. **Small, explained and easy to try** gets merged.' }
  ],

  flashcards: [
    { q: 'What four things belong in every PR description?', a: 'What changed, why, how to test it (commands you can copy), and a link to the ticket. Add notes for reviewers on where to start.' },
    { q: 'Why are small PRs reviewed better?', a: 'Reviewers read small changes line by line and skim big ones. One idea per PR fits in a reviewer’s head.' },
    { q: 'What is a draft PR for?', a: 'Getting early feedback on direction before the work is finished. It is clearly marked as not ready to merge.' },
    { q: 'How should a commit subject line read?', a: 'Short and imperative: it finishes "If applied, this commit will…", for example "Add status filter to order query".' },
    { q: 'What should you do before requesting review?', a: 'Self-review: run the tests, read your own diff in the PR view, remove debug code, check the acceptance criteria, write the description.' }
  ],

  glossary: [
    { term: 'Draft pull request', def: 'A pull request marked as not ready to merge, opened to get early feedback on the approach.', like: 'Showing a friend a rough sketch before painting the whole wall.', aka: ['draft PR', 'WIP PR'] },
    { term: 'PR description', def: 'The text at the top of a pull request: what changed, why, how to test it and the linked ticket.', like: 'The recipe card on top of a meal kit.' },
    { term: 'Commit message', def: 'The note saved with each commit: a short subject line, then optionally a body explaining why.', like: 'A label on a box in the loft, for whoever opens it in five years.' },
    { term: 'Squash merge', def: 'Merging a PR by combining all its commits into a single commit on the main branch.', like: 'Handing in a clean final copy instead of every draft.', aka: ['squash and merge'] },
    { term: 'Stacked pull requests', def: 'A chain of small PRs where each builds on the previous one, so a big feature lands in reviewable steps.', like: 'Building a wall one course of bricks at a time, each checked before the next.', aka: ['stacked PRs', 'stacked diffs'] },
    { term: 'Self-review', def: 'Reading and testing your own PR the way a reviewer would before asking anyone else to.', like: 'Proofreading your email before you press send.' },
    { term: 'Code owners', def: 'A file in many repositories that maps folders to the people or teams who must review changes there; the tool requests them automatically.', like: 'The name on each department’s door.', aka: ['CODEOWNERS'] }
  ],

  takeaways: [
    'One idea per PR. Split refactors from behaviour changes.',
    'Description = **what, why, how to test**, plus the ticket link.',
    'Show it working: curl output, screenshots, numbers.',
    'Self-review first; open a **draft** when you want early direction.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('tw-review', {
  eli5: 'Reviewing code means reading a colleague’s change before it goes live and helping it get better, by asking good questions rather than handing out orders.',

  cards: [
    { kind: 'concept', title: '“You’ve been requested as a reviewer”',
      body: `The notification lands: a senior engineer wants **you** to review their PR. Your first thought: *"What could I possibly catch?"*

        More than you think. Reviews are not only about finding bugs:

        - **Fresh eyes catch what the author can’t.** They know what they *meant*; you only see what they *wrote*.
        - **Your questions are useful.** If you can’t follow it, the next new joiner won’t either.
        - **It is the fastest way to learn the codebase.** Every review is a guided tour of a change, by the person who made it.

        You are allowed to say *"I don’t understand this part"*. That is a review comment, and often a good one.` },

    { kind: 'metaphor', title: 'The co-pilot’s cross-check',
      body: `Before take-off, the co-pilot reads the checklist aloud and the pilot confirms each item. The co-pilot isn’t flying the plane, and doesn’t need to be a better pilot. Their job is a **second, systematic look**, because experts miss things when they are the only ones checking.

        A code review is that cross-check. You are not rewriting the change the way *you* would have done it. You are checking that it works, is safe, is tested and can be understood, and saying so clearly.

        Where it stops: unlike a checklist, a review is a conversation. You can ask "why?" and learn something.` },

    { kind: 'layers', title: 'What to look for, most important first',
      body: 'Spend your attention from the top down. The bottom layer is a machine’s job.',
      layers: [
        { label: 'Correctness', note: 'Does it do what the ticket asks? Read the acceptance criteria, then the code.', tone: 'accent', icon: '🎯' },
        { label: 'Security and data', note: 'User input trusted? Secrets or personal data logged? Auth checked?', tone: 'bad', icon: '🔒' },
        { label: 'Edge cases and errors', note: 'Empty, missing, huge, negative, duplicate, timeout. Is every error handled?', tone: 'warn', icon: '🧨' },
        { label: 'Tests', note: 'Is each criterion tested, including the unhappy paths? Would the tests fail if the code were wrong?', tone: 'good', icon: '🧪' },
        { label: 'Naming and readability', note: 'Will someone understand this in six months without the author?', tone: 'info', icon: '📖' },
        { label: 'Formatting and style', note: 'Let `gofmt` and the linter handle it. Humans shouldn’t argue about spaces.', tone: 'muted', icon: '🧹' }
      ] },

    { kind: 'code', title: 'Reviewing a real diff',
      body: 'New code in an `orders-api` PR. Each highlighted line is a comment a good reviewer would leave. **Tap them.**',
      code: { lang: 'go', src: `
        func pageSize(r *http.Request) int {
        	n, _ := strconv.Atoi(r.URL.Query().Get("limit"))
        	if n > 100 {
        		n = 100
        	}
        	return n
        }

        func (h *Handler) List(w http.ResponseWriter, r *http.Request) {
        	data2, err := h.store.List(r.Context(), pageSize(r))
        	if err != nil {
        		log.Println(err)
        	}
        	writeJSON(w, http.StatusOK, data2)
        }`,
        notes: {
          2: '**question:** if `limit` is missing, `Atoi` fails and `n` is 0. Do we then ask the store for zero orders? What should the default be? (An **edge case**.)',
          3: '**question:** what about `limit=-5`? It passes this check. Should we clamp it to at least 1, or return 400?',
          10: '**nit:** `data2` doesn’t say what it holds. `orders` would read better. (Non-blocking.)',
          12: '**blocking:** the error is logged but the handler carries on and returns **200** with an empty body. A database failure should return 500 and stop here.',
          14: '**question:** is there a test for the error path? I can only see the happy-path test.'
        } } },

    { kind: 'compare', title: 'Commanding vs asking',
      body: 'Same concern, very different conversation. Questions invite an answer; commands invite a defence.',
      cols: ['Lands badly', 'Lands well'],
      rows: [
        ['Missing case', '“This is wrong.”', '“What happens if `limit` is missing here?”'],
        ['Style choice', '“Use a switch.”', '“nit: a switch might read more easily. Your call.”'],
        ['Real bug', '“Did you even test this?”', '“blocking: a DB error returns 200. Should we return 500 and add a test for it?”'],
        ['Unclear code', '“Confusing.”', '“I had to read this three times. Could a comment or a better name help?”'],
        ['Good work', '(silence)', '“Nice, this test table makes the rules really clear.”']
      ] },

    { kind: 'concept', title: 'Blocking or not? Say which',
      body: `The author can’t read your mind. Is your comment a **must fix before merge** or a **take it or leave it**? Label it.

        Many teams use short prefixes (one popular convention is called *Conventional Comments*):

        - **blocking:** must change before this merges. Bugs, security holes, missing tests for a criterion.
        - **question:** I don’t understand, or I suspect something. Please explain.
        - **suggestion:** an idea; the author decides.
        - **nit:** tiny and cosmetic. Never blocking.
        - **praise:** something done well. Say it; it costs nothing.

        Without labels, a nervous author treats every comment as blocking and spends a day on things you didn’t care about.` },

    { kind: 'concept', title: 'Time-box it, and review soon',
      body: `A PR waiting for review is work that’s done but not delivered, and its author is stuck or switching tasks. So:

        - **Review soon.** Many teams aim for a first look within one working day.
        - **Time-box it.** Review in focused blocks (say, up to an hour). Attention fades; after that you are skimming.
        - **Too big to review in one sitting?** Say so kindly and suggest a split. That is a fair review comment.
        - **Not the right person?** Say so quickly so they can find someone else.

        Start with the description and the tests: they tell you what the code is *supposed* to do before you read how it does it.` },

    { kind: 'concept', title: 'Approve, comment, or request changes',
      body: `Most tools give you three buttons, roughly:

        | Button | Means |
        |---|---|
        | **Approve** | Fine to merge (maybe with small suggestions) |
        | **Comment** | Thoughts, no verdict yet |
        | **Request changes** | Something must change first |

        **Approving with suggestions** keeps work moving: *"Approved. Two nits, fix them or not, no need for me to look again."* Use it when everything left is non-blocking.

        Save **request changes** for genuinely blocking problems, and say exactly what would turn it into an approval. "**LGTM**" (looks good to me) is fine, but only after you have actually looked.` },

    { kind: 'pitfall', title: 'Nitpick storms and rubber stamps',
      body: `Two opposite ways to review badly:

        - **The nitpick storm.** Thirty comments about blank lines and variable names, and the real bug on line 12 gets lost in the noise. If a tool could enforce it, let the tool do it.
        - **The rubber stamp.** "LGTM 👍" thirty seconds after a 400-line PR was opened. It feels friendly, but it means nobody actually checked, and your name is on the approval.

        Aim for the middle: a **few comments that matter**, clearly labelled, with one honest bit of praise.` },

    { kind: 'tip', title: 'What to search for',
      body: `To go further:

        - \`code review checklist\`
        - \`conventional comments code review\`
        - \`how to give code review feedback\`
        - \`go code review comments\`
        - \`github suggested changes pull request\`

        Read **Effective Go** and the **Go Code Review Comments** page on the Go wiki: they list what Go reviewers commonly point out (error handling, naming, receivers). Also see **GitHub Docs** on reviewing pull requests.` }
  ],

  activities: [
    { type: 'tf', after: 0, statement: 'A junior engineer reviewing a senior’s PR adds little value, because they are unlikely to spot anything the senior missed.', answer: false,
      explain: 'Fresh eyes catch what the author can’t, and "I couldn’t follow this part" is useful feedback in itself. Reviewing is also the fastest way for a junior to learn the codebase.' },

    { type: 'mcq', after: 3, q: 'In the diff above, the handler logs a database error and then writes 200 OK. Which comment fits best?',
      options: ['blocking: a DB error returns 200. Return 500, and add a test?', 'nit: maybe consider returning a 500 status code here?', 'This is wrong. Please handle errors properly next time.', 'praise: nice and simple error handling, easy to follow'],
      answer: 0,
      why: [null, 'A wrong status on failure is a real bug, not a cosmetic nit. Labelling it as a nit tells the author it’s optional.', 'True, but it doesn’t say what is wrong or what you want, and it invites a defensive reply.', 'Logging and carrying on is not handling the error: the client is told everything worked.'],
      explain: 'It is a correctness bug, so label it **blocking**, say what happens, suggest the fix and ask for the missing test.' },

    { type: 'match', after: 5, prompt: 'Match each comment label to what it tells the author.',
      pairs: [['blocking:', 'Must change before this merges'], ['nit:', 'Tiny and cosmetic; never blocks'], ['question:', 'Please explain; I may be missing something'], ['suggestion:', 'An idea; you decide'], ['praise:', 'This was done well']] },

    { type: 'spot', prompt: 'You are reviewing this handler. Which line is the security problem you must block on?',
      code: { lang: 'go', src: `
        func (h *Handler) Search(w http.ResponseWriter, r *http.Request) {
        	status := r.URL.Query().Get("status")
        	q := "SELECT id, total FROM orders WHERE status = '" + status + "'"
        	rows, err := h.db.QueryContext(r.Context(), q)
        	if err != nil {
        		http.Error(w, "internal error", http.StatusInternalServerError)
        		return
        	}
        	defer rows.Close()` },
      lines: [3],
      explain: 'User input is glued straight into SQL: **SQL injection**. Block it and suggest a placeholder: `QueryContext(ctx, "... WHERE status = $1", status)`, which sends the value separately from the query.' },

    { type: 'ab', q: 'Which review comment is more likely to get a quick, good fix?',
      a: { lang: 'text', label: 'Short and firm', src: `
        Don't do it like this. Use a table-driven test.` },
      b: { lang: 'text', label: 'Labelled and specific', src: `
        suggestion: these four tests differ only in the input
        and the expected status. A table-driven test would make
        it easy to add the 429 case too. Happy either way.` },
      answer: 'b',
      explain: 'The labelled comment says it is optional, explains the benefit with a concrete next case, and leaves the decision with the author. "Don’t do it like this" gives no reason and no way to know if it blocks.' },

    { type: 'bucket', prompt: 'Blocking or non-blocking? Sort these review findings.', buckets: ['Blocking', 'Non-blocking'],
      items: [
        ['The one-time code is written to the logs', 0],
        ['An acceptance criterion has no test', 0],
        ['A DB error returns 200 OK', 0],
        ['User input is concatenated into SQL', 0],
        ['`data2` could be called `orders`', 1],
        ['A comment has a typo', 1],
        ['You would have used a switch instead of if/else', 1],
        ['A helper could move to its own file later', 1]
      ],
      explain: 'Block on things that would hurt users, data or security, or leave a requirement unproven. Everything that is taste or tidiness is a suggestion or a nit.' },

    { type: 'short', q: 'What four-letter abbreviation do reviewers write to mean "looks good to me"?', accept: ['LGTM'], hint: 'Looks Good To Me.',
      explain: '**LGTM** usually comes with an approval. Write it only after you have actually checked the change, because your name goes on it.' },

    { type: 'scenario', title: 'Reviewing a senior’s PR', intro: 'A senior engineer on `notifications` has asked you to review their PR: a new handler that sends the sign-in code email. You have 45 minutes before a meeting.',
      meters: { 'code quality': 60, 'team trust': 70 },
      steps: [
        { text: 'The PR is 220 lines with a clear description. Where do you start?',
          choices: [
            { label: 'Read the description and the tests first, then the handler', score: 2, effects: { 'code quality': 10 }, feedback: 'The tests tell you what the code is *meant* to do. Now you can read the handler and check it actually does it.' },
            { label: 'Start at the first file alphabetically and read line by line', score: 1, feedback: 'Thorough, but you spend 20 minutes on a config file before you know what the change is for.' },
            { label: 'Skim it and approve; they are senior, it will be fine', score: 0, effects: { 'code quality': -20 }, feedback: 'A rubber stamp. Your name is now on whatever is in there.' }
          ] },
        { text: 'On line 48 you see: `log.Printf("sending code %s to %s", code, email)`. You are fairly sure codes should never be logged, but they are senior. What do you write?',
          choices: [
            { label: '“blocking: this logs the one-time code and the email address. Anyone with log access could sign in as the user. Could we log the challenge ID instead?”', score: 2, effects: { 'code quality': 20, 'team trust': 10 }, feedback: 'Clear, specific, with a reason and a fix. The senior replies "Great catch, leftover from debugging" and fixes it in minutes.' },
            { label: '“question: is it OK to log this?”', score: 1, effects: { 'code quality': 10 }, feedback: 'It flags it, which matters, but without saying why. They might reply "yes, it’s only in dev" and miss the point.' },
            { label: 'Say nothing; they probably know what they are doing', score: 0, effects: { 'code quality': -30, 'team trust': -10 }, feedback: 'Secrets in logs are a classic leak. Seniors make leftover-debugging mistakes too; that is what reviews are for.' }
          ] },
        { text: 'Everything else is good, apart from two naming nits. The log line still needs fixing. What do you click?',
          choices: [
            { label: 'Request changes, listing the log line as the one thing that would make it an approval', score: 2, effects: { 'team trust': 10 }, feedback: 'Exactly. Blocking for one real issue, and saying what would turn it into a yes keeps it quick.' },
            { label: 'Approve, mentioning the log line in a comment', score: 1, effects: { 'code quality': -5 }, feedback: 'Risky: an approval lets it merge, and the comment could be missed.' },
            { label: 'Request changes on the nits too', score: 0, effects: { 'team trust': -15 }, feedback: 'Nits should never block. Now the author can’t tell which comment actually matters.' }
          ] }
      ],
      outro: 'Good reviews are about **the few things that matter**, said clearly and kindly, with a label that tells the author what to do.' }
  ],

  flashcards: [
    { q: 'What should a reviewer look at, most important first?', a: 'Correctness, security and data, edge cases and errors, tests, naming and readability. Leave formatting to tools.' },
    { q: 'Why label review comments as blocking, nit, question or suggestion?', a: 'So the author knows which comments must change before merge and which are optional.' },
    { q: 'What does "approve with suggestions" mean?', a: 'Approving the PR while leaving non-blocking ideas the author may take or leave, without needing another review.' },
    { q: 'Why ask questions instead of giving commands in reviews?', a: 'Questions invite an explanation and leave room for context you lack; commands invite a defensive reply.' },
    { q: 'What do you do with a PR too big to review well?', a: 'Say so kindly and suggest how to split it. Time-box your review rather than skimming.' }
  ],

  glossary: [
    { term: 'Nit', def: 'A tiny, cosmetic review comment that should never block a merge.', like: 'Pointing out a smudge on a window you are otherwise happy with.', aka: ['nitpick'] },
    { term: 'Blocking comment', def: 'A review comment the reviewer says must be fixed before the change can merge.', like: 'A failed MOT item: the car can’t go back on the road until it’s fixed.' },
    { term: 'Non-blocking comment', def: 'A review comment that is optional: a suggestion, question or nit the author may take or leave.', like: 'A friend’s “you could try paprika next time”.' },
    { term: 'LGTM', def: 'Short for "looks good to me": a reviewer’s sign that they are happy with a change.', like: 'A thumbs-up from the co-pilot.', aka: ['looks good to me'] },
    { term: 'Request changes', def: 'A review verdict saying the PR must not merge until certain problems are fixed.', like: 'A teacher handing an essay back with "fix section 2, then resubmit".' },
    { term: 'Suggested change', def: 'A review comment containing replacement code that the author can apply with one click in tools such as GitHub.', like: 'A proofreader writing the corrected word in the margin.', aka: ['suggestion block'] },
    { term: 'Time-box', def: 'A fixed amount of time you decide to spend on a task before stopping to reassess.', like: 'Giving yourself 20 minutes to tidy one drawer, not the whole house.', aka: ['timebox', 'timeboxing'] },
    { term: 'Rubber-stamp review', def: 'Approving a change without really reading it.', like: 'Signing for a parcel without checking it is yours.', aka: ['rubber stamping'] }
  ],

  takeaways: [
    'Review for **correctness, security, edge cases and tests** first; let tools handle style.',
    'Ask questions instead of giving orders.',
    'Label every comment: **blocking**, question, suggestion, nit, praise.',
    'Review soon, in a time-box; approve with suggestions when nothing blocks.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('tw-feedback', {
  eli5: 'When colleagues comment on your code, they are improving the code, not judging you, so you can agree, ask why, or politely disagree, and learn something each time.',

  cards: [
    { kind: 'concept', title: 'Twenty-three comments overnight',
      body: `You open your laptop. Your first real PR at the new job has **23 comments**. Your stomach drops: *they think I can’t do this.*

        Take a breath, because the number tells you almost nothing about you:

        - Some reviewers leave lots of small notes on *everyone’s* PRs.
        - New joiners get more comments because they don’t know the local habits yet. Nobody does in week three.
        - Many of the 23 will be nits, questions and *"nice!"*.

        A PR with lots of comments is a PR someone took seriously. Feeling the sting is normal. What you do next is the skill.` },

    { kind: 'metaphor', title: 'The tailor’s pins',
      body: `At a suit fitting, the tailor covers the jacket in pins and chalk marks. Nobody looks at the pins and thinks *"this jacket is a failure"*. The pins are how it ends up fitting.

        Review comments are pins. They mark where the code doesn’t quite fit *yet*: this team’s conventions, an edge case, a clearer name.

        And they are on the **jacket**, not on you. *"This function is hard to follow"* is a statement about the function. It is not *"you are a bad engineer"*, even when it’s worded clumsily, and some comments will be.` },

    { kind: 'concept', title: 'You are not your code',
      body: `There is an old idea called **egoless programming**: the code belongs to the team, so criticism of it is not criticism of the person who typed it. It sounds obvious. It is hard when you are anxious about your job.

        Two habits help:

        - **Talk about "the code", not "my code".** *"The handler returns 200 on error"* rather than *"I messed up"*.
        - **Assume good intent.** Text loses tone. "Why did you do it this way?" is usually curiosity, not an accusation. Read it in the friendliest voice you can.

        If a comment really is rude, that is worth raising with your lead, calmly. Most aren’t.` },

    { kind: 'steps', title: 'Working through a pile of comments',
      body: 'A calm routine for the morning after.',
      steps: [
        { title: 'Read them all before replying to any', body: 'Some comments answer each other, and the big picture is clearer once you’ve seen everything. Don’t reply in the first five minutes if you feel defensive.' },
        { title: 'Sort them', body: 'Three piles: **agree** (just fix it), **don’t understand** (ask), **disagree** (explain your reasoning). Most will be in the first pile.' },
        { title: 'Fix the easy ones and say so', body: 'Push the fixes, then reply "Done in `3f2a91c`" with the commit. The reviewer can check quickly.' },
        { title: 'Ask and discuss the rest', body: 'One clear question or one reasoned disagreement per thread. Link to evidence where you can: a doc, a test, the ticket.' },
        { title: 'Re-request review', body: 'Once every thread has a reply, ask for another look. Don’t leave reviewers guessing whether you’ve finished.' }
      ] },

    { kind: 'compare', title: 'Three good ways to reply',
      cols: ['When', 'Sounds like'],
      rows: [
        ['Agree', 'They’re right, or it doesn’t matter enough to argue', '“Good catch, fixed in `3f2a91c`.”'],
        ['Ask why', 'You don’t see the reason yet', '“Could you say more? I want to understand the problem with the slice here.”'],
        ['Push back politely', 'You have a reason they may not know', '“I kept the slice because the list is capped at 5 and must stay sorted. Happy to switch if you think it’ll grow.”'],
        ['Take it offline', 'Two rounds of replies and still stuck', '“Quick call? Easier to talk through. I’ll write up what we decide here.”']
      ],
      body: 'Pick deliberately. All four are professional; silence and sulking are not.' },

    { kind: 'example', title: 'A disagreement done well',
      body: 'A real-looking thread on a `accounts-auth` PR. **Tap the highlighted lines.**',
      code: { lang: 'text', src: `
        Dana (reviewer), on store.go line 42:
          Why a slice? A map would give O(1) lookups by client ID.

        You:
          I went with a slice because there are at most 5 clients
          (one per app) and the response must stay sorted. With a
          map I'd need to sort on every request. Happy to switch
          if you think the list will grow?

        Dana:
          Ah, didn't know it was capped. Slice is fine. Could you
          add a comment saying why, so nobody "fixes" it later?

        You:
          Good idea. Done in 3f2a91c. Resolving.`,
        notes: {
          2: '"O(1)" means the lookup takes about the same time however big the map gets. A fair point in general.',
          5: 'You give your **reason**, with the facts the reviewer may not have.',
          8: 'And you leave the door open. Disagreeing is not the same as refusing.',
          12: 'The outcome is better than either starting position: the original code, plus a comment explaining it.',
          15: 'Link the commit, and close the loop.'
        } } },

    { kind: 'concept', title: 'Resolving threads',
      body: `Most tools let a comment thread be marked **resolved**, which collapses it. Teams differ on who clicks it:

        - some say **the author** resolves once they have fixed it,
        - others say **the reviewer** resolves, after checking the fix.

        Ask which your team prefers; neither is wrong. Two rules work everywhere:

        - **Never silently resolve a disagreement.** Reply first, so the reviewer sees your reasoning.
        - **Reply to every thread**, even if it’s just "Done" or "Leaving as is because…". An unanswered thread looks ignored.

        If a discussion moved to a call, write the outcome in the thread before resolving. Future you will search for it.` },

    { kind: 'tip', title: 'Turn repeated comments into a checklist',
      body: `Notice when you get the **same comment twice**. "Wrap this error with context." "Add a test for the error path." "Don’t log the request body."

        Each repeat is a free lesson in what this team cares about. Keep a short **review notes** list, and check your next PR against it before asking for review:

        \`\`\`text
        My PR checklist (from past reviews)
        - errors wrapped: fmt.Errorf("load user: %w", err)
        - test for every error path, not just happy path
        - no personal data or codes in logs
        - table-driven tests for validation rules
        \`\`\`

        After a few weeks the comments change from basics to design. That is progress you can see.` },

    { kind: 'pitfall', title: 'Three ways replies go wrong',
      body: `- **Defensive replies.** *"It worked on my machine"*, *"the ticket didn’t say"*. Even when true, they turn a review into a fight.
        - **Silent surrender.** Changing everything a reviewer suggests, even when you have a good reason not to. You lose the chance to teach them something, and the code may get worse.
        - **The 15-message argument.** Two people typing past each other in a thread for a day. After two rounds, **talk**: a five-minute call settles most of these, then write the decision down.

        Disagreeing politely, with reasons, is a sign of a good engineer, not a difficult one.` },

    { kind: 'tip', title: 'What to search for',
      body: `To go further:

        - \`how to respond to code review feedback\`
        - \`egoless programming\`
        - \`disagree and commit\`
        - \`go error wrapping fmt.Errorf %w\` (the comment new Go developers get most often)
        - \`github resolve conversation pull request\`

        Read **GitHub Docs** on commenting on and resolving review conversations, and the **errors** package docs on pkg.go.dev for the wrapping pattern reviewers will keep asking for.` }
  ],

  activities: [
    { type: 'tf', after: 1, statement: 'A pull request that gets many review comments is a sign that its author is struggling.', answer: false,
      explain: 'Comment count says more about the reviewer and the team’s habits than about you. Many will be nits, questions and praise, and new joiners always get more while they learn local conventions.' },

    { type: 'order', after: 3, prompt: 'Put the routine for handling a pile of review comments in order.',
      items: ['Read every comment before replying to any', 'Sort them: agree, don’t understand, disagree', 'Fix the agreed ones and reply with the commit', 'Ask questions or give reasons on the rest', 'Re-request review once every thread has a reply'],
      explain: 'Reading everything first stops knee-jerk replies. Sorting shows most comments are quick fixes. Replying to every thread and re-requesting review tells the reviewer you are done.' },

    { type: 'bucket', prompt: 'Which reply fits each review comment best?', buckets: ['Agree and fix', 'Ask why', 'Push back with reasons', 'Take it offline'],
      items: [
        ['“Typo in the error message: recieved”', 0],
        ['“Missing test for the 429 case”', 0],
        ['“We don’t usually do it like this here.” (no reason given)', 1],
        ['“Can we avoid the extra package?” (you don’t see the problem)', 1],
        ['“Use a map” when the list is capped at 5 and must stay sorted', 2],
        ['“Cache this” when the data must be fresh on every call', 2],
        ['Sixth reply in a thread about where validation should live', 3]
      ],
      explain: 'Most comments are simply right: fix them. When you don’t see the reason, ask. When you know something the reviewer doesn’t, explain it. After a couple of rounds, talk instead of typing.' },

    { type: 'ab', q: 'A reviewer writes: “Why not return the error here instead of logging it?” Which reply is better?',
      a: { lang: 'text', label: 'Defensive', src: `
        It works fine, I tested it locally. The ticket
        didn't say anything about errors.` },
      b: { lang: 'text', label: 'Curious', src: `
        Good question. I logged it because the email send
        is best-effort. But you're right that the caller
        can't tell it failed. Return it and let the handler
        decide? Updated in 8c1d0e4.` },
      answer: 'b',
      explain: 'The curious reply gives the original reasoning, accepts the better point and shows the fix. "It works locally" and "the ticket didn’t say" are true but answer a question nobody asked.' },

    { type: 'cloze', text: 'Before resolving a thread where you disagreed, {{reply}} with your reasoning. If you are still stuck after two rounds, {{talk}} it through, then write the {{decision}} in the thread. Comments you get {{twice}} go on your checklist.',
      distractors: ['ignore', 'escalate', 'delete', 'once'],
      explain: 'Replies make your reasoning visible, a quick conversation beats a long text argument, and writing the outcome down helps whoever reads the history later. Repeated comments are the team telling you what it cares about.' },

    { type: 'mcq', q: 'A reviewer has left the same comment on your last three PRs: “Wrap this error with context.” What is the most useful response?',
      options: ['Add it to your personal PR checklist and check every new PR against it', 'Ask the reviewer to stop leaving that comment', 'Fix it each time it is pointed out', 'Switch to returning plain errors.New strings so there is nothing to wrap'],
      answer: 0,
      why: [null, 'It is a team standard, not a personal quirk, and they are doing you a favour.', 'Better than ignoring it, but you will keep spending review rounds on it.', 'That loses the original error entirely, which is worse than not wrapping it.'],
      explain: 'A repeated comment is a free lesson. Put it on a checklist and it stops appearing, and your reviews move on to more interesting things.' },

    { type: 'scenario', title: '“This is wrong. Use a map.”', intro: 'It is your second month at Juniper Health. A staff engineer you have never spoken to leaves one comment on your PR in `accounts-auth`: **“This is wrong. Use a map.”** Your stomach turns.',
      meters: { 'confidence': 50, 'relationship': 60 },
      steps: [
        { text: 'It is 6pm. What do you do first?',
          choices: [
            { label: 'Close the laptop and reply in the morning with a clear head', score: 2, effects: { 'confidence': 10 }, feedback: 'Replies typed while stung are the ones people regret. In the morning, it reads as blunt rather than hostile.' },
            { label: 'Reply now: “It’s not wrong, it works and the tests pass.”', score: 0, effects: { 'relationship': -20 }, feedback: 'Defensive, and it doesn’t engage with their point. The thread gets frosty.' },
            { label: 'Rewrite it with a map tonight without replying', score: 1, effects: { 'confidence': -10 }, feedback: 'It might even be right, but you have learnt nothing, and you never got to give your reason.' }
          ] },
        { text: 'Morning. You used a slice because the list has at most 5 items and must stay sorted. How do you reply?',
          choices: [
            { label: '“Thanks for looking. I chose a slice because it’s capped at 5 and has to stay sorted. Is there a case I’m missing?”', score: 2, effects: { 'relationship': 15, 'confidence': 15 }, feedback: 'Reasons, plus a genuine question. They reply: "Ah, I missed the cap. Fine, add a comment saying why."' },
            { label: '“OK, will change.”', score: 1, effects: { 'confidence': -5 }, feedback: 'Polite, but you hid a good reason. The reviewer leaves thinking you didn’t consider it.' },
            { label: 'Ask your lead to tell the staff engineer to be nicer', score: 0, effects: { 'relationship': -15 }, feedback: 'Blunt is not the same as abusive. Try a direct, friendly reply first; escalate only if there is a real pattern of rudeness.' }
          ] },
        { text: 'They reply: “Fair, but a map is our convention for lookups. Up to you.” What now?',
          choices: [
            { label: 'Keep the slice, add a comment explaining why, note the convention in your checklist, resolve', score: 2, effects: { 'confidence': 10, 'relationship': 5 }, feedback: 'You made a reasoned call, documented it, and learnt a team habit for next time.' },
            { label: 'Switch to the map to keep the peace', score: 1, effects: { 'relationship': 5 }, feedback: 'Also reasonable: following conventions has value. Just make sure you are choosing it, not giving in out of fear.' },
            { label: 'Keep arguing that slices are better in general', score: 0, effects: { 'relationship': -15 }, feedback: 'They already said "up to you". The discussion is over; take the win.' }
          ] }
      ],
      outro: 'Blunt comments are common in text. **Wait, assume good intent, give your reasons, and close the loop.**' },

    { type: 'explain', prompt: 'Rewrite this reply so it disagrees politely and keeps the conversation going: “No, it’s fine as it is. I tested it.”',
      model: 'Thanks for the comment. I kept it this way because the list is capped at five clients and has to stay sorted for the response, so a map would mean sorting on every request. I have tests for both cases. Is there a situation I am missing? Happy to change it if so.',
      keywords: ['thanks', 'because', 'reason', 'tests', 'question', 'happy to change'] }
  ],

  flashcards: [
    { q: 'What does "egoless programming" mean?', a: 'The code belongs to the team, so criticism of the code is not criticism of the person who wrote it.' },
    { q: 'What are the four good ways to reply to a review comment?', a: 'Agree and fix; ask why; push back politely with reasons; or take it offline after a couple of rounds.' },
    { q: 'When should a review discussion move to a call?', a: 'After about two rounds of replies without agreement. Then write the decision back in the thread.' },
    { q: 'What do you do with a review comment you keep getting?', a: 'Add it to a personal PR checklist and check each new PR against it before asking for review.' },
    { q: 'What should happen before a disagreement thread is resolved?', a: 'A reply explaining the reasoning or the decision, so the reviewer and future readers can see it.' }
  ],

  glossary: [
    { term: 'Egoless programming', def: 'The idea that code belongs to the team, so feedback on code is not a judgement of its author.', like: 'A tailor’s pins are about the jacket, not the person wearing it.' },
    { term: 'Review thread', def: 'A conversation attached to one line or file in a pull request, made of a comment and its replies.', aka: ['comment thread', 'conversation'] },
    { term: 'Resolve (a review thread)', def: 'Marking a review conversation as finished, which collapses it in the pull request view.', like: 'Ticking an item off a shared to-do list.', aka: ['resolve conversation'] },
    { term: 'Pushback', def: 'Politely disagreeing with a request and explaining your reasons.', like: 'Telling the satnav "no, that road is closed".' },
    { term: 'Take it offline', def: 'Moving a discussion out of written comments into a quick call or chat, then recording the outcome.', like: 'Popping over to someone’s desk instead of emailing back and forth.' },
    { term: 'Disagree and commit', def: 'Stating your disagreement, then fully supporting the decision once it is made.', like: 'Arguing for the Italian place, then enjoying the curry anyway.' },
    { term: 'Re-request review', def: 'Asking reviewers to look again once you have answered every comment and pushed your changes.', like: 'Handing the corrected essay back in.' }
  ],

  takeaways: [
    'Comments are pins on the jacket, not a verdict on you.',
    'Read all, sort, then **agree, ask, push back, or talk**.',
    'Reply to every thread; never silently resolve a disagreement.',
    'Same comment twice? Put it on your checklist.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('tw-growth', {
  eli5: 'Getting better as an engineer is not about a sudden leap; it is a small weekly routine of noticing what you don’t know, practising it on purpose, and writing down what you’ve done.',

  cards: [
    { kind: 'concept', title: 'Feeling behind is not the same as being behind',
      body: `Maybe you are reading this because work has been hard. Tickets full of words you don’t know. Reviews that sting. A feeling that everyone else got a manual you didn’t.

        Here is what experienced engineers rarely say out loud: **they felt exactly like this too**, and many still do when they switch teams. Nobody knows a big codebase on arrival. Seniors aren’t people who know everything; they are people with good habits for **finding out**.

        Habits can be learnt. This lesson is a small, repeatable routine, about an hour a week on top of normal work, that turns "stuck" into "steadily better". You have already started it by being here.` },

    { kind: 'metaphor', title: 'Scales, not just songs',
      body: `Someone learning guitar who only ever plays the three songs they already know will sound the same in a year. The one who spends fifteen minutes a day on the **chord change they keep fumbling**, slowly, then faster, sounds different within weeks.

        That is **deliberate practice**: picking the specific thing you’re bad at, practising just that, slightly beyond comfortable, and getting feedback.

        At work, "playing songs" is doing tickets. You need that too; it’s real experience. But growth comes faster when you also practise the scales: the Go error handling you keep getting comments on, the SQL join you always look up.` },

    { kind: 'example', title: 'A learning log: three lines a day',
      body: 'A plain text file, or a notes app. Two minutes before you log off. **Tap the lines.**',
      code: { lang: 'text', src: `
        ## Tue 3 Dec
        Learned: a DynamoDB conditional write fails if the
          condition is false. That's how we stop double sends.
        Confused: what "thin proxy" means in the gateway README
        Look up: errors.As vs errors.Is

        ## Wed 4 Dec
        Learned: "thin proxy" = passes the request on, almost
          no logic of its own. Asked Dana; 2 min answer.
        Confused: why our tests use a fake clock
        Look up: go test -run with subtests`,
        notes: {
          2: '**Learned**: one thing, in your own words. Writing it is what makes it stick.',
          4: '**Confused**: the jargon or idea that tripped you up today. This is gold: it’s your personal curriculum.',
          5: '**Look up**: one concrete search for tomorrow, not a vague "learn Go better".',
          9: 'Yesterday’s confusion became today’s learning. After a month, scroll back: the progress is right there in writing.'
        } } },

    { kind: 'example', title: 'A brag document (it isn’t bragging)',
      body: 'A running list of what you did and why it mattered. **Tap the lines.**',
      code: { lang: 'text', src: `
        # Brag doc — 2026

        ## December
        - Shipped status filter on GET /v1/orders (ORD-318).
          Support dashboard no longer times out for big accounts.
        - Found the 200-on-DB-error bug in review of ORD-322.
        - Wrote the first table-driven tests in orders-api;
          two teammates copied the pattern.
        - Learned: SQL indexes, Go error wrapping, curl -i.
        - Paired with Dana on the 429 resend limit.`,
        notes: {
          4: 'What you did, linked to the ticket, so you can find it later.',
          5: '**Why it mattered**: the effect on users or the team. This is the line managers need.',
          6: 'Reviews count. Catching a bug in someone else’s PR is real work.',
          7: 'Helping others counts too, and it is one of the things seniors are judged on.',
          9: 'What you learned. In a hard month, this line proves you are moving.'
        } },
      note: 'You will forget most of this by review season. Your manager will too. The doc remembers, and it’s also a fine antidote to a bad day.' },

    { kind: 'steps', title: 'The weekly learning loop',
      body: 'About an hour a week, spread out. Small enough to keep doing.',
      steps: [
        { title: 'Monday: pick one gap', body: 'Read last week’s learning log. Pick **one** thing that confused you more than once, for example "Go error wrapping" or "what a 429 really means".' },
        { title: 'Daily: 20 minutes on purpose', body: 'Practise just that. Read the official docs, then write a tiny program or do one exercise from the Go practice folder. Practice: the `otp-signup` and `url-shortener` projects are built for this.' },
        { title: 'Mid-week: borrow a brain', body: 'Ask to pair for 30 minutes with someone who knows it, or shadow them on a real task.' },
        { title: 'Daily: three log lines', body: 'Learned, confused, look up. Two minutes.' },
        { title: 'Friday: update the brag doc', body: 'What you shipped, reviewed, helped with and learned this week. Then pick next week’s gap from the log.' }
      ] },

    { kind: 'concept', title: 'Pairing and shadowing',
      body: `**Pair programming** is two people, one task, one screen. One person types (the *driver*), the other thinks ahead and spots problems (the *navigator*), and you swap regularly.

        **Shadowing** is watching someone do real work: debugging an incident, reviewing a tricky PR, running a deploy. You see the *habits*, not just the result: what they search for, which logs they open first, what they ignore.

        How to ask, without feeling like a burden:

        > *"Could I pair with you for 30 minutes on the 429 work? I’d like to see how you’d approach it. Happy to drive."*

        Specific, short, and you offer to do the typing. Most people say yes.` },

    { kind: 'compare', title: 'What seniors actually do differently',
      body: 'It is less about knowing more, and more about habits.',
      cols: ['Earlier on', 'Senior habit'],
      rows: [
        ['When stuck', 'Struggle alone for a day', 'Time-box, then ask with what they tried'],
        ['Unclear ticket', 'Guess and start coding', 'Ask questions in the ticket first'],
        ['Big task', 'One huge PR at the end', 'Small slices, merged as they go'],
        ['Errors', 'Skim, then search the last line', 'Read the whole thing slowly'],
        ['Not knowing', 'Hide it', 'Say "I don’t know yet; I’ll find out"'],
        ['Their impact', 'Their own tickets', 'Also making others faster']
      ] },

    { kind: 'concept', title: 'Asking for stretch work',
      body: `**Stretch work** is a task a little beyond what you can do comfortably today, with support. It is where the fastest growth happens, and you usually have to ask for it.

        Ask in a one-to-one with your manager, and be specific:

        > *"I’d like to own a small feature end to end, like the resend limit on the sign-in code endpoint. Could I take it, with Dana as a go-to person for questions?"*

        That shows ambition **and** good judgement: you named a sized piece of work and a safety net. Bring your brag doc to the same meeting. It makes the case for you.

        Not ready yet? Ask what you would need to show first. That answer is your next month’s plan.` },

    { kind: 'pitfall', title: 'The hail-mary trap: burning out',
      body: `When you feel behind, it is tempting to study twelve hours a day over a holiday. Please don’t. **Burnout** (exhaustion, dread, everything feeling pointless) wipes out far more progress than it buys.

        Signs to watch: you can’t switch off; small setbacks feel huge; you’re reading the same paragraph four times.

        What works better:

        - **A sustainable pace.** An hour of focused practice beats four hours of tired scrolling.
        - **Rest days.** Sleep is when learning settles. That’s not a metaphor.
        - **Talk to someone** if work stress is affecting your health: your manager, a friend, or a professional.

        Steady and kind to yourself wins. You have more time than it feels like.` },

    { kind: 'tip', title: 'What to search for',
      body: `To go further:

        - \`brag document software engineer\`
        - \`deliberate practice programming\`
        - \`pair programming driver navigator\`
        - \`how to ask for a stretch assignment\`
        - \`signs of burnout\`

        For Go practice, the **Go Tour** and **Effective Go** (both on go.dev) are the official starting points, and the **testing** package docs on pkg.go.dev pair well with the exercises in the Go practice folder.` }
  ],

  links: [
    { label: 'Effective Go', url: 'https://go.dev/doc/effective_go' }
  ],

  activities: [
    { type: 'bucket', after: 1, prompt: 'Deliberate practice, or just doing it again? Sort these.', buckets: ['Deliberate practice', 'Just repetition'],
      items: [
        ['Writing five small programs that wrap and unwrap errors after getting that review comment twice', 0],
        ['Re-reading the Go docs on errors.As, then predicting what each example prints', 0],
        ['Asking a reviewer to look at a practice exercise and say what they would change', 0],
        ['Doing another ticket exactly like the last one', 1],
        ['Watching a two-hour Go video at double speed', 1],
        ['Copying a Stack Overflow answer that works without reading why', 1]
      ],
      explain: 'Deliberate practice targets **one weakness**, sits just beyond comfortable and gets **feedback**. Repetition and passive watching feel productive but mostly rehearse what you can already do.' },

    { type: 'tf', after: 3, statement: 'A brag document works best when you add to it as you go, rather than writing it the week before a performance review.', answer: true,
      explain: 'By review season you (and your manager) will have forgotten most of the year. Small weekly entries keep the detail and the impact. It also helps in one-to-ones, when asking for stretch work, and on a bad day.' },

    { type: 'order', after: 4, prompt: 'Put the weekly learning loop in order.',
      items: ['Read last week’s learning log and pick one gap', 'Practise that gap on purpose for about 20 minutes a day', 'Pair with or shadow someone who knows it', 'Write three log lines each day: learned, confused, look up', 'Update the brag doc on Friday and pick next week’s gap'],
      explain: 'The log tells you what to practise, practice and pairing close the gap, and the brag doc records the progress. Then the loop starts again from what confused you this week.' },

    { type: 'match', prompt: 'Match each growth habit to what it gives you.',
      pairs: [['Learning log', 'A personal curriculum built from real confusion'], ['Brag document', 'Evidence of your impact when you need it'], ['Pairing', 'Seeing how someone else thinks, live'], ['Shadowing', 'Watching real work, like an incident, up close'], ['Stretch work', 'A task just beyond your comfort, with support']] },

    { type: 'cloze', text: 'Deliberate practice means picking one {{weakness}}, practising it just beyond {{comfortable}}, and getting {{feedback}}. In pair programming, the person typing is the {{driver}}.',
      distractors: ['strength', 'navigator', 'impossible', 'applause'],
      explain: 'Targeted, a little hard and with feedback: that combination is what separates practice from repetition. The navigator is the other person in a pair, thinking ahead.' },

    { type: 'mcq', q: 'Which of these is most typical of what senior engineers do differently?',
      options: ['Say “I don’t know yet, I’ll find out” and ask questions early', 'Know every part of the codebase from memory', 'Work alone on big tasks and present the finished result', 'Never need to look anything up'],
      answer: 0,
      why: [null, 'Nobody does, in any real codebase. Seniors are good at finding things out quickly.', 'Seniors slice work small and share it early, so problems surface sooner.', 'Seniors search constantly. They just know better search terms.'],
      explain: 'Seniority is mostly **habits**: admitting what you don’t know, asking early with what you tried, slicing work small, and making others faster.' },

    { type: 'scenario', title: 'Your one-to-one', intro: 'You have a monthly one-to-one with your manager at Juniper Health tomorrow. The last two months were rough: slow PRs, lots of review comments. But this month you have been running the learning loop.',
      meters: { 'confidence': 40, 'energy': 70 },
      steps: [
        { text: 'It is the evening before. How do you prepare?',
          choices: [
            { label: 'Spend 15 minutes updating the brag doc and picking one thing to ask for', score: 2, effects: { 'confidence': 20 }, feedback: 'Seeing a month of shipped work, reviews and learning in one list changes how you walk in.' },
            { label: 'Stay up late finishing an extra ticket to have more to show', score: 0, effects: { 'energy': -25 }, feedback: 'You arrive tired, and the extra ticket isn’t reviewed yet anyway. Rest is part of the plan.' },
            { label: 'Don’t prepare; it’s just a chat', score: 1, feedback: 'Fine, but you’ll struggle to remember what you did three weeks ago when asked.' }
          ] },
        { text: 'Your manager asks: “How are things going?”',
          choices: [
            { label: '“Better. I’ve been doing a weekly learning loop. Here’s what I shipped and learnt this month.”', score: 2, effects: { 'confidence': 15 }, feedback: 'Honest and specific. Your manager can see both the effort and the result.' },
            { label: '“Fine, all good.”', score: 1, effects: { 'confidence': -5 }, feedback: 'A missed chance: your manager doesn’t know about the progress you’ve made.' },
            { label: '“Terrible. I’m not cut out for this.”', score: 0, effects: { 'confidence': -15, 'energy': -10 }, feedback: 'It’s fine to say it’s been hard, but the evidence in your brag doc says otherwise. Lead with the facts.' }
          ] },
        { text: 'They ask what you would like to work on next.',
          choices: [
            { label: '“I’d like to own the resend limit feature end to end, with Dana as my go-to for questions.”', score: 2, effects: { 'confidence': 15 }, feedback: 'Specific stretch work with a safety net. Your manager agrees and sets up a weekly check-in.' },
            { label: '“I’d like to lead the next big project.”', score: 1, effects: { 'confidence': 5 }, feedback: 'Ambitious, but too big a jump right now. Your manager suggests something smaller first.' },
            { label: '“Whatever is easiest, so I don’t mess up again.”', score: 0, effects: { 'confidence': -10 }, feedback: 'Understandable, but easy work keeps you where you are. Ask for something just beyond comfortable, with support.' }
          ] }
      ],
      outro: 'You don’t need to be brilliant overnight. **A record of steady progress and one well-chosen ask** move a career more than heroics do.' },

    { type: 'explain', prompt: 'Write the first entry for your own brag document: something you did recently, and why it mattered. (Small things count.)',
      model: 'December: finished the On the Job module in Keystone and started a learning log. Why it matters: I can now read a ticket, mark the jargon I don’t know and write clarifying questions before I start coding, which should mean fewer surprises in review.',
      keywords: ['what I did', 'why it mattered', 'impact', 'learned', 'specific'] }
  ],

  flashcards: [
    { q: 'What is deliberate practice?', a: 'Practising one specific weakness, just beyond what is comfortable, with feedback, instead of repeating what you can already do.' },
    { q: 'What goes in a brag document?', a: 'What you shipped, reviewed, helped with and learned, each with why it mattered. Update it weekly.' },
    { q: 'What are the three lines of a daily learning log?', a: 'Learned (one thing, in your words), confused (what tripped you up), look up (one concrete search for tomorrow).' },
    { q: 'How do you ask to pair with someone?', a: 'Be specific and short: name the task and a time, say what you want to learn, and offer to drive.' },
    { q: 'What do seniors do differently, mostly?', a: 'Habits: they ask early, slice work small, read errors slowly, admit what they don’t know, and make others faster.' },
    { q: 'Why is a sustainable pace better than cramming?', a: 'Burnout wipes out progress. Regular focused practice and rest, including sleep, is how learning sticks.' }
  ],

  glossary: [
    { term: 'Learning log', def: 'A short daily note of what you learned, what confused you and what to look up next.', like: 'A training diary for your brain.' },
    { term: 'Brag document', def: 'A running list of your work and its impact, kept for one-to-ones, reviews and bad days.', like: 'A scrapbook of receipts for the work you have done.', aka: ['brag doc'] },
    { term: 'Deliberate practice', def: 'Focused practice on one specific weakness, slightly beyond comfortable, with feedback.', like: 'Practising the chord change you fumble, not the song you know.' },
    { term: 'Pair programming', def: 'Two people working on one task at one screen: a driver who types and a navigator who thinks ahead, swapping regularly.', like: 'A rally driver and their co-driver.', aka: ['pairing', 'driver and navigator'] },
    { term: 'Job shadowing', aka: ['shadowing a colleague'], def: 'Watching an experienced colleague do real work to learn their habits.', like: 'An apprentice watching the master at work.' },
    { term: 'Stretch work', def: 'A task slightly beyond your current comfort, taken on with support so you grow.', like: 'A slightly heavier weight at the gym, with a spotter.', aka: ['stretch assignment'] },
    { term: 'One-to-one', def: 'A regular private meeting between you and your manager about your work, growth and wellbeing.', like: 'A check-up with your coach.', aka: ['1:1', 'one-on-one'] },
    { term: 'Burnout', def: 'Long-term exhaustion and loss of motivation caused by sustained stress, usually from work.', like: 'A phone battery that no longer holds a charge.' }
  ],

  takeaways: [
    'Growth is a **weekly loop**, not a leap: log, pick a gap, practise, record.',
    'Keep a learning log and a brag doc. Both take minutes.',
    'Pair, shadow, and ask for specific stretch work.',
    'Sustainable pace beats cramming. Rest is part of the plan.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.boss('dev-teamwork', {
  title: 'The Review Queue Hydra',
  intro: 'Every PR you leave unreviewed grows two more heads. Beat it with small PRs, sharp reviews, calm replies and a steady habit of getting better.',
  questions: [
    { type: 'multi', q: 'Which of these belong in a good PR description? Pick all that apply.',
      options: ['What changed, as a caller sees it', 'Why the change was needed', 'Commands a reviewer can copy to test it', 'A link to the ticket', 'A list of every file you touched', 'An apology for how long it took'],
      answers: [0, 1, 2, 3],
      explain: 'What, why, how to test and the ticket link. The tool already lists the files, and no apology is needed; add notes on where to start reading instead.' },

    { type: 'tf', statement: 'Putting a pure package rename in its own PR makes the behaviour change that follows easier to review.', answer: true,
      explain: 'A mechanical rename is approved in minutes on its own. Mixed into logic changes, it buries the lines that actually need careful reading.' },

    { type: 'tf', statement: 'Arguing about indentation and brace placement in review is a good use of a reviewer’s time.', answer: false,
      explain: 'Formatting belongs to tools such as `gofmt` and the linter. Human attention should go to correctness, security, edge cases and tests.' },

    { type: 'tf', statement: 'Labelling a comment as “nit:” tells the author it should not block the merge.', answer: true,
      explain: 'A nit is tiny and cosmetic. The label lets the author fix it or not without worrying that it holds up approval.' },

    { type: 'ab', q: 'You are reviewing this handler change. Which version would you approve?',
      a: { lang: 'go', label: 'Logs and carries on', src: `
        orders, err := h.store.List(ctx, limit)
        if err != nil {
        	log.Println(err)
        }
        writeJSON(w, http.StatusOK, orders)` },
      b: { lang: 'go', label: 'Stops on error', src: `
        orders, err := h.store.List(ctx, limit)
        if err != nil {
        	h.log.Error("list orders", "err", err)
        	http.Error(w, "internal error", http.StatusInternalServerError)
        	return
        }
        writeJSON(w, http.StatusOK, orders)` },
      answer: 'b',
      explain: 'Stopping on error returns a 500 and does not pretend the request worked. Logging and carrying on sends 200 OK with an empty list, so the caller is told everything is fine when the database failed.' },

    { type: 'spot', prompt: 'Which line would you mark as **blocking** in review?',
      code: { lang: 'go', src: `
        func (s *Sender) SendCode(ctx context.Context, email, code string) error {
        	msg := buildEmail(email, code)
        	s.log.Info("sending sign-in code", "email", email, "code", code)
        	if err := s.mailer.Send(ctx, msg); err != nil {
        		return fmt.Errorf("send code email: %w", err)
        	}
        	return nil
        }` },
      lines: [3],
      explain: 'It writes the one-time code (and the email address) into the logs. Anyone who can read the logs could sign in as that user. Log a challenge ID instead.' },

    { type: 'order', prompt: 'Order what a reviewer should spend attention on, most important first.',
      items: ['Correctness against the ticket', 'Security and personal data', 'Edge cases and error handling', 'Tests for each criterion', 'Naming and readability', 'Formatting (leave to tools)'],
      explain: 'A readable bug is still a bug. Start with whether it works and is safe, then whether it is proven by tests, and only then how it reads.' },

    { type: 'match', prompt: 'Match each review comment to the best reply.',
      pairs: [['“Typo: recieved”', 'Fix it and reply “Done in 3f2a91c”'], ['“We don’t do it like this here.”', 'Ask what the team convention is and why'], ['“Use a map” (list is capped at 5)', 'Explain your reason and ask if you missed a case'], ['Sixth reply about where validation lives', 'Suggest a quick call, then write the decision down']] },

    { type: 'bucket', prompt: 'Sort these review findings.', buckets: ['Blocking', 'Non-blocking'],
      items: [['A 429 response has no test', 0], ['Personal data in a log line', 0], ['User input concatenated into SQL', 0], ['An error is swallowed and 200 returned', 0], ['`tmp` could have a clearer name', 1], ['You would order the imports differently', 1], ['A comment could be shorter', 1]],
      explain: 'Block on anything that harms users, data or security, or leaves a requirement unproven. Taste and tidiness are suggestions or nits.' },

    { type: 'cloze', text: 'Unsure of your approach? Open a {{draft}} PR with one question. Write commit subjects in the {{imperative}} mood. In review, label must-fix comments as {{blocking}}, and if you only have nits, {{approve}} with suggestions.',
      distractors: ['private', 'past', 'urgent', 'reject'],
      explain: 'Drafts get early direction, imperative subjects read as "this commit will…", and labels plus approving with suggestions keep work moving.' },

    { type: 'mcq', q: 'You have been stuck on the same ticket for a whole day. What would a senior engineer most likely do?',
      options: ['Write down what they tried and ask someone with that context', 'Keep going alone so nobody thinks they are slow', 'Start a different ticket and come back next week', 'Rewrite the module from scratch to understand it'],
      answer: 0,
      why: [null, 'Struggling alone for days is the most common junior habit, and the most expensive one.', 'The ticket is still blocked, and now nobody knows.', 'A huge, risky change to avoid asking a question.'],
      explain: 'Seniors time-box being stuck, then ask a specific question with what they have tried. That is a habit, not a talent.' },

    { type: 'short', q: 'What do you call the running list of your work and its impact that you keep for one-to-ones and reviews? (two words)', accept: ['brag document', 'brag doc'], hint: 'It sounds like showing off, but it isn’t.',
      explain: 'A **brag document** records what you did and why it mattered, so you can make your case when it counts and remind yourself of progress on bad days.' }
  ]
});

KS.sheet('dev-teamwork', {
  title: 'PRs, reviews & growing cheat sheet',
  sections: [
    { title: 'Before you request review', md: `- **One idea per PR.** Renames and refactors go in their own PR.
      - Run tests and linter locally (\`go test ./...\`).
      - Read your own diff **in the PR page**; remove debug prints and stray files.
      - Tick off each acceptance criterion: done **and** tested.
      - Comment on your own tricky lines.
      - Unsure of the approach? Open a **draft PR** with one specific question.` },
    { title: 'PR description template', md: `\`\`\`text
      <Imperative title: Add status filter to GET /v1/orders>
      Ticket: ORD-318
      ## What   behaviour change, as the caller sees it
      ## Why    the problem it solves
      ## How to test   commands + curl with responses
      ## Notes for reviewers   where to start, what's boring
      \`\`\`
      Show it working: curl output with the status line, screenshots, before/after numbers. Strip tokens and personal data.` },
    { title: 'Commit messages', md: `| Do | Don’t |
      |---|---|
      | \`Return 400 for unknown status\` | \`fix\` |
      | Imperative: "this commit will…" | Past tense, "fixed stuff" |
      | Short subject (~50 chars), blank line, body says **why** | \`wip\`, \`more fixes\` |

      If your team squash-merges, the **PR title and description** become the history.` },
    { title: 'Reviewing: what to look for', md: `1. **Correctness** against the ticket
      2. **Security & data**: SQL built from input, secrets or codes in logs, missing auth
      3. **Edge cases**: empty, missing, negative, huge, duplicate, timeout; every error handled
      4. **Tests**: each criterion, including unhappy paths
      5. **Naming & readability**
      6. Formatting: leave it to \`gofmt\` and the linter

      Read the description and tests first. Review within a working day, in a time-box. Too big? Ask for a split.` },
    { title: 'Comment labels and verdicts', md: `| Label | Means |
      |---|---|
      | **blocking:** | Must change before merge |
      | **question:** | Please explain |
      | **suggestion:** | An idea; author decides |
      | **nit:** | Cosmetic; never blocks |
      | **praise:** | Done well; say it |

      **Approve** (with suggestions) when nothing blocks. **Request changes** only for real problems, and say what would make it a yes. Ask, don’t command.` },
    { title: 'Taking feedback', md: `- Comments are about the code, not you. Assume good intent.
      - Read all first → sort: **agree / don’t understand / disagree**.
      - Agree: fix, reply "Done in \`abc123\`".
      - Ask why: "Could you say more about…?"
      - Push back: give your reason, leave the door open.
      - Two rounds and stuck? **Take it offline**, then write the decision in the thread.
      - Reply to every thread; never silently resolve a disagreement.
      - Same comment twice → add it to your PR checklist.` },
    { title: 'The weekly growth loop', md: `| When | Do |
      |---|---|
      | Daily, 2 min | Learning log: learned / confused / look up |
      | Monday | Pick **one** gap from the log |
      | Daily, ~20 min | Deliberate practice on that gap (Go practice exercises) |
      | Mid-week | Pair or shadow for 30 min |
      | Friday | Update the **brag doc**: shipped, reviewed, helped, learned |

      Ask for specific stretch work in your one-to-one. Sustainable pace; rest counts.` }
  ]
});

