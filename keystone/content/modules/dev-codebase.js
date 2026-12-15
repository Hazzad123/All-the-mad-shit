// Keystone — On the Job → Working in a Real Codebase
// Lessons: wc-navigate, wc-history, wc-change, wc-services

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('wc-navigate', {
  eli5: 'A big codebase is like a big building: instead of reading every room, you find the front door, read the directory board and follow one corridor to where you need to go.',

  cards: [
    { kind: 'concept', title: 'Six hundred files and one small ticket',
      body: `Your first real ticket at Juniper Health:

        \`\`\`text
        ORD-418  Show cancellation reason on order details
        Service: orders-api
        GET /v1/orders/{id} should include "cancelled_reason"
        when the order is cancelled. Column already exists.
        \`\`\`

        You clone \`orders-api\` and the file list scrolls for ages. The temptation is to start at the top and read everything. You’d still be reading on Friday.

        Nobody understands a whole codebase, not even the people who wrote it. What experienced developers have is a **way in**: find where the program starts, find where the request lands, and follow that one thread down to the database. That’s this lesson.` },

    { kind: 'metaphor', title: 'Finding a ward in a huge hospital',
      body: `You walk into a hospital you’ve never visited to see a friend on Ward 9. You don’t inspect every room. You:

        1. go in through the **main entrance** (\`main\`)
        2. read the **directory board** that maps names to floors (the **router**)
        3. follow the signs down **one corridor** to the ward (the **handler**)
        4. maybe notice where the **stores** are that supply it (the **database** layer)

        Everything else, the kitchens and the car park, can stay a mystery for now. You only need to know the route you’re walking today. Next week’s ticket will show you another corridor, and the map in your head grows one route at a time.` },

    { kind: 'code', title: 'The shape of a Go service repository',
      body: 'Most Go services at most companies look roughly like this. It’s a common convention, not an official standard, so expect variations. Tap the lines.',
      code: { lang: 'text', src: `
        orders-api/
        ├── cmd/orders-api/main.go
        ├── internal/
        │   ├── config/
        │   ├── handlers/
        │   ├── service/
        │   └── store/
        ├── migrations/
        │   └── 0007_add_cancelled_reason.sql
        ├── Makefile
        ├── docker-compose.yml
        ├── go.mod
        └── README.md`,
        notes: {
          2: '`cmd/<name>/main.go` is the **entry point**: where the program starts. A repo can hold several programs (an API, a worker), one folder each.',
          3: '`internal/`: Go itself stops other modules importing packages from here. It’s the private code of this service.',
          4: 'Reads settings (ports, database URLs, feature flags) from environment variables.',
          5: 'HTTP **handlers**: turn a request into a call to the service layer, and the result into JSON.',
          6: 'Business rules: "can this order be cancelled?" No HTTP, no SQL.',
          7: 'Database code: SQL queries or DynamoDB calls.',
          8: 'Numbered SQL files that change the database schema, applied in order.',
          10: 'Shortcuts: `make test`, `make run`, `make lint`. Read it on day one: it’s how the team actually works.',
          11: 'Starts the things the service needs locally, such as Postgres.',
          13: 'Start here. A good README says what the service does and how to run it.'
        } } },

    { kind: 'code', title: 'Entry point: main wires everything together',
      body: '`main.go` is usually short: load config, connect to things, build the layers, register routes, start the server. It’s the best map of the service you’ll find.',
      code: { lang: 'go', src: `
        func main() {
        	cfg, err := config.Load()
        	if err != nil {
        		log.Fatalf("load config: %v", err)
        	}
        	db, err := store.NewPostgres(cfg.DatabaseURL)
        	if err != nil {
        		log.Fatalf("connect db: %v", err)
        	}
        	orders := service.NewOrders(db)
        	h := handlers.NewOrders(orders)

        	mux := http.NewServeMux()
        	mux.HandleFunc("GET /v1/orders/{id}", h.Get)
        	mux.HandleFunc("POST /v1/orders/{id}/cancel", h.Cancel)

        	log.Fatal(http.ListenAndServe(cfg.Addr, mux))
        }`,
        notes: {
          2: 'Config first. If a required setting is missing, the service refuses to start, which is a good thing.',
          6: 'The store gets the database connection…',
          10: '…the service gets the store…',
          11: '…and the handlers get the service. Reading these three lines tells you the layers.',
          13: 'The **router** (Go calls it a `ServeMux`): it maps method + path to a handler function.',
          14: '**Your ticket’s route.** Since Go 1.22 the pattern can include the method and `{id}` wildcards. Jump to `h.Get` next.',
          17: 'Start listening for HTTP requests. Everything above was setup.'
        } } },

    { kind: 'sequence', title: 'Tracing GET /v1/orders/{id} down to the database',
      body: 'Following one request through the layers. Each arrow is a function call you can jump to in your editor.',
      actors: [{ name: 'Handler', icon: '🚪' }, { name: 'Service', icon: '🧠' }, { name: 'Store', icon: '📦' }, { name: 'Database', icon: '🗄️' }],
      steps: [
        { note: 'The router matched `GET /v1/orders/{id}` and called `h.Get` in `internal/handlers/orders.go`.' },
        { at: 0, label: 'read id, check caller', note: 'The handler pulls `id` out with `r.PathValue("id")` and checks the caller may see this order.' },
        { from: 0, to: 1, label: 'orders.Get(ctx, id)', note: 'It calls the service. No HTTP details go any deeper than this.' },
        { from: 1, to: 2, label: 'store.GetOrder(ctx, id)', note: 'The service asks the store. Business rules would live here.' },
        { from: 2, to: 3, label: 'SELECT … FROM orders', note: 'The store runs the SQL. **This is where `cancelled_reason` needs reading.**' },
        { from: 3, to: 2, label: 'one row', dashed: true, note: 'The row comes back and is scanned into an `Order` struct.' },
        { from: 1, to: 0, label: 'Order', dashed: true, note: 'Back up to the handler, which turns it into JSON. **And the response struct needs the new field.**' },
        { note: 'Two files to change, found in ten minutes, without reading the other 598.' }
      ] },

    { kind: 'concept', title: 'Let the editor walk the code for you',
      body: `Your editor understands Go through **gopls**, the official Go language server. VS Code and GoLand give you the same three superpowers:

        - **Go to definition** (often F12 or Cmd/Ctrl-click): jump from a call like \`h.Get\` to where it’s written.
        - **Find references** (Shift+F12 in VS Code): every place that calls this function or uses this field. Run it before changing anything.
        - **Go to implementation:** Go code often calls an **interface** (a list of methods) rather than a concrete type, so "go to definition" lands on a method with no body. This jumps to the real code behind it.

        Use the back button (Ctrl+- in VS Code) freely. You’re exploring, not reading in order.` },

    { kind: 'code', title: 'Search: ripgrep finds what the editor can’t',
      body: 'The editor follows code. Text search finds **strings**: routes, error messages, SQL, config names. **ripgrep** (`rg`) is fast and skips ignored files; `git grep` and `grep -rn` work everywhere.',
      code: { lang: 'sh', src: `
        rg "/v1/orders/\\{id\\}"           # where is the route registered?
        rg -n "cancelled_reason"           # every use of the column
        rg "order not cancellable"         # where an error message comes from
        rg -t go "func .*Cancel"           # functions with Cancel in the name
        rg -l "orders" migrations/         # files (-l) that touch orders
        git grep -n "FEATURE_"             # works in any git repo`,
        notes: {
          1: 'Paste the path from the ticket. Braces are special in search patterns, so they’re escaped.',
          2: '`-n` shows line numbers. Before adding a field, see where the column already appears.',
          3: 'The single most useful search: an error message from a log or a bug report leads straight to the code that produced it.',
          4: '`-t go` searches Go files only. Patterns are regular expressions.',
          6: 'Find every feature-flag environment variable the service reads.'
        } } },

    { kind: 'example', title: 'Tests are documentation that can’t lie',
      body: 'Comments go stale; tests fail when they’re wrong. Open `orders_test.go` next to the handler and the test names tell you the rules. This is a **table-driven test**: one row per case.',
      code: { lang: 'go', src: `
        tests := []struct {
        	name     string
        	status   string
        	isOwner  bool
        	wantCode int
        }{
        	{"owner sees open order", "open", true, 200},
        	{"owner sees cancelled order", "cancelled", true, 200},
        	{"other patient gets 404", "open", false, 404},
        }`,
        notes: {
          7: 'Behaviour you didn’t know: patients can see their own cancelled orders.',
          9: 'And a rule you’d never guess: someone else’s order is **404**, not 403, so the API doesn’t even admit it exists. Now you know not to "fix" that.'
        } },
      note: 'When you change behaviour, the matching row in this table is where your new test goes.' },

    { kind: 'pitfall', title: 'Don’t read the codebase like a novel',
      body: `Starting at file one and reading everything feels thorough. It isn’t: without a question to answer, nothing sticks, and you drown in code that has nothing to do with your ticket.

        Instead:

        - **Start from a question:** "Where does \`GET /v1/orders/{id}\` end up?"
        - **Follow one thread** from the route down, and stop when you can answer it.
        - **Take notes as you go:** file names and a two-line sketch of the path.
        - **Ignore what you don’t need yet.** Unfamiliar packages can stay unfamiliar for a while.

        After a few tickets, those threads join up into a real map.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`go project layout cmd internal\`
        - \`go 1.22 servemux method pattern wildcard\`
        - \`ripgrep cheat sheet\`
        - \`vscode go to implementation go interface\`
        - \`go table driven tests\`

        Read: the \`net/http\` package docs on pkg.go.dev (the \`ServeMux\` section explains route patterns), the "Organizing a Go module" page in the Go documentation, and the gopls documentation for your editor.` }
  ],

  activities: [
    { type: 'match', after: 2, prompt: 'Match each part of the repo to what you’ll find there.',
      pairs: [
        ['cmd/orders-api/main.go', 'Where the program starts and is wired up'],
        ['internal/handlers/', 'HTTP requests in, JSON responses out'],
        ['internal/store/', 'SQL queries and database calls'],
        ['migrations/', 'Numbered files that change the schema'],
        ['Makefile', 'Shortcuts like `make test` and `make run`'],
        ['docker-compose.yml', 'Local Postgres and other dependencies']
      ] },

    { type: 'order', after: 4, prompt: 'Put the journey of `GET /v1/orders/{id}` in order.',
      items: ['The router matches the method and path', 'The handler reads the `id` and checks the caller', 'The service applies business rules', 'The store runs the SQL query', 'The handler writes the order as JSON'],
      explain: 'Router → handler → service → store → database, then back up. The handler is both the first and last of your code to touch the request.' },

    { type: 'short', q: 'In a Go service, what is the name of the function where the program starts?', accept: ['main', 'func main', 'main()'],
      explain: 'Every Go program starts in `func main()` in package `main`, usually in `cmd/<name>/main.go`. It shows how the whole service is wired.' },

    { type: 'spot', prompt: 'You need to find what happens when an order is cancelled. Tap the line you’d jump into next.',
      code: { lang: 'go', src: `
        mux := http.NewServeMux()
        mux.HandleFunc("GET /v1/orders/{id}", h.Get)
        mux.HandleFunc("GET /v1/orders", h.List)
        mux.HandleFunc("POST /v1/orders/{id}/cancel", h.Cancel)
        mux.HandleFunc("GET /healthz", health.Check)` },
      lines: [4],
      explain: 'The router is the directory board: find the route for the behaviour you care about, then go to the definition of its handler, `h.Cancel`.' },

    { type: 'tf', statement: 'Any Go module can import the packages in another service’s `internal/` folder.', answer: false,
      explain: 'Go enforces it: packages under `internal/` can only be imported by code inside the same parent directory tree. It marks them as the service’s private code.' },

    { type: 'bucket', prompt: 'Which would you reach for?',
      buckets: ['Go to definition', 'Find references', 'Text search (rg)'],
      items: [
        ['What does `svc.Cancel` actually do?', 0],
        ['Which fields does `type Order struct` have?', 0],
        ['Who else calls `store.UpdateStatus` before I change it?', 1],
        ['Which handlers use the `requireAdmin` middleware?', 1],
        ['Where does the log message "order not cancellable" come from?', 2],
        ['Which SQL files mention `cancelled_reason`?', 2],
        ['Where is the env var `PAYMENTS_URL` read?', 2]
      ],
      explain: 'Definition answers "what is this?"; references answer "who uses this?"; text search finds strings the editor doesn’t treat as code: messages, SQL, config names.' },

    { type: 'mcq', q: 'You go to the definition of `s.store.GetOrder` and land on a line inside an `interface` with no function body. What now?',
      options: ['Use "Go to implementation" to find the concrete code', 'Conclude the function isn’t written yet', 'Search the internet for GetOrder', 'Read every file in internal/ until you find it'],
      answer: 0,
      why: [null, 'The interface only lists methods. The code compiles, so something implements it.', 'GetOrder is your team’s own code; the internet hasn’t seen it.', 'Slow, when the editor can jump straight there.'],
      explain: 'Go code often depends on interfaces so the store can be swapped for a fake in tests. "Go to implementation" (or a search for `func (.*) GetOrder`) finds the real Postgres version and any fakes.' },

    { type: 'scenario', title: 'Your first ticket: ORD-418',
      intro: 'Add `cancelled_reason` to `GET /v1/orders/{id}`. You’ve just cloned `orders-api` and it’s 10am.',
      meters: { 'map of the code': 20, 'time left': 80 },
      steps: [
        { text: 'Where do you start?',
          choices: [
            { label: 'Read the README and `make` targets, run the tests, then find the route', score: 2, effects: { 'map of the code': 20, 'time left': -10 }, feedback: 'Ten minutes well spent: you can run the service, the tests are green, and `rg "/v1/orders/\\{id\\}"` takes you to `main.go`.' },
            { label: 'Open `internal/` and read every file alphabetically', score: 0, effects: { 'time left': -35 }, feedback: 'By lunch you’ve read the audit package and the CSV exporter, and you still don’t know where your endpoint lives.' },
            { label: 'Ask in the team channel which file to change', score: 1, effects: { 'map of the code': 5, 'time left': -10 }, feedback: 'Someone kindly answers after an hour. Fine, but you could have found it yourself in five minutes, and you’d understand it better.' }
          ] },
        { text: 'You’re in `h.Get`. It calls `orders.Get`, which calls `store.GetOrder`. What do you do?',
          choices: [
            { label: 'Follow each call with go to definition down to the SQL, noting the files', score: 2, effects: { 'map of the code': 30, 'time left': -10 }, feedback: 'Handler → service → store → `SELECT`. You note the two files to change: the store’s query and the handler’s response struct.' },
            { label: 'Change the handler only and hope the field is already loaded', score: 0, effects: { 'map of the code': -5, 'time left': -15 }, feedback: 'The field is always empty: the query never selected the column. Following the thread first would have shown it.' }
          ] },
        { text: 'Before writing code, what else do you open?',
          choices: [
            { label: 'The handler’s tests, to see existing cases and where a new one goes', score: 2, effects: { 'map of the code': 25, 'time left': -5 }, feedback: 'You learn that other patients get a 404, and that there’s already a "cancelled order" row you can extend. Your change now has an obvious test.' },
            { label: 'Nothing: you know enough to start', score: 1, effects: { 'time left': 5 }, feedback: 'You might be right, but the tests would have shown you the rules and given you a ready-made place for your new case.' },
            { label: 'Every other handler in the service, for consistency', score: 0, effects: { 'time left': -25 }, feedback: 'Thorough, but way beyond what this ticket needs. Look at one neighbour if you want a style example.' }
          ] }
      ],
      outro: 'README → route → follow the calls → read the tests. You found the two places to change without reading the other 598 files.' }
  ],

  flashcards: [
    { q: 'Where does a Go service start, and why read it first?', a: 'In `func main()`, usually `cmd/<name>/main.go`. It shows config, dependencies, layers and routes in one place.' },
    { q: 'What do `handlers`, `service` and `store` usually hold?', a: 'Handlers: HTTP in and out. Service: business rules. Store: database code.' },
    { q: 'Go to definition vs find references?', a: 'Definition answers "what is this?" References answer "who uses this?", so run it before changing anything.' },
    { q: 'What’s the fastest way to find the code behind an error message?', a: 'Search for the stable part of the message with `rg "message text"`.' },
    { q: 'Why read tests when learning a codebase?', a: 'Their names and cases describe the real behaviour, and unlike comments they fail when they’re wrong.' }
  ],

  glossary: [
    { term: 'Entry point', def: 'Where a program starts running. In Go, `func main()` in package `main`, usually under `cmd/<name>/`.', like: 'The main entrance of a building.' },
    { term: 'HTTP router', def: 'The part of a web service that maps a method and path, like `GET /v1/orders/{id}`, to the handler function that deals with it. Go’s standard one is `http.ServeMux`.', like: 'The directory board in a hospital lobby.', aka: ['mux', 'ServeMux', 'request router'] },
    { term: 'HTTP handler (Go)', def: 'A function with the shape `func(w http.ResponseWriter, r *http.Request)` that handles one kind of request and writes the response.', like: 'The ward a corridor leads you to.', aka: ['handler func', 'http.HandlerFunc'] },
    { term: 'cmd directory (Go)', def: 'A common Go convention: each program in the repository gets a folder `cmd/<name>/` containing its `main.go`.', aka: ['cmd/'] },
    { term: 'Go to definition', def: 'An editor command that jumps from a use of a name (a function, type or variable) to where it’s declared.', like: 'Clicking a name in a book’s index.' },
    { term: 'Find references', def: 'An editor command that lists every place a function, type or field is used. Essential before changing it.', aka: ['find usages', 'find all references'] },
    { term: 'ripgrep', def: 'A fast command-line text search tool (`rg`) that searches a whole repository and skips ignored files by default.', like: 'Ctrl+F for an entire codebase.', aka: ['rg'] },
    { term: 'gopls', def: 'The official Go language server: the program behind your editor’s go-to-definition, find-references, rename and error highlighting for Go.', aka: ['Go language server'] }
  ],

  takeaways: [
    'Nobody reads a whole codebase. Find the entry point, the route, and follow **one** thread.',
    '`main.go` is the map: config, layers, routes.',
    'Definition = "what is this?", references = "who uses this?", `rg` = "where’s this string?".',
    'Read the tests: they’re documentation that fails when it’s wrong.'
  ],

  links: [
    { label: 'pkg.go.dev: net/http (ServeMux patterns)', url: 'https://pkg.go.dev/net/http' },
    { label: 'Go documentation', url: 'https://go.dev/doc/' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('wc-history', {
  eli5: 'When code looks strange, Git remembers who changed it, when and why, and the pull requests, decision records and docs around it usually explain the reason before you change it.',

  cards: [
    { kind: 'concept', title: 'Why on earth is this here?',
      body: `You’re making postcode lookups faster and you find this in \`internal/clients/address.go\`:

        \`\`\`go
        func (c *Client) Lookup(ctx context.Context, pc string) (*Address, error) {
        	time.Sleep(200 * time.Millisecond)
        	return c.get(ctx, pc)
        }
        \`\`\`

        A deliberate 200 ms pause before every lookup. No comment. It looks like a mistake, and deleting it would make every address search faster. Easy win?

        Maybe. Or maybe it’s the only thing stopping an outage. Code that looks silly was usually written by someone sensible dealing with a problem you can’t see yet. Before you change it, find out **why** it exists. Git can usually tell you.` },

    { kind: 'metaphor', title: 'Chesterton’s fence',
      body: `An old parable, usually credited to the writer G. K. Chesterton: you find a fence across a road that seems to serve no purpose. The hasty reformer says "tear it down". The wiser one says: **"First tell me why it was put up. Then I might let you remove it."**

        Maybe it keeps cattle off a railway line you can’t see from here. Maybe it really is pointless now. The point isn’t "never change anything"; it’s that **finding out is cheap** and guessing wrong can be expensive.

        In a codebase, the fence is the odd sleep, the strange retry, the \`if\` for one specific customer ID. Your tools for asking "why was this put up?" are \`git log\`, \`git blame\`, pull requests and the team’s docs.` },

    { kind: 'code', title: 'git log: the history of a file, a string or a line',
      body: 'You learned `git log` for your own commits. Pointed at a file, a string or a range of lines, it becomes an archaeology tool.',
      code: { lang: 'sh', src: `
        git log --oneline -- internal/clients/address.go
        git log -S "time.Sleep(200" --oneline
        git log -L 40,46:internal/clients/address.go
        git show a91f3c2e
        git log --follow -- internal/clients/address.go`,
        notes: {
          1: 'Every commit that touched this file, newest first. `--` separates options from file paths.',
          2: 'The **pickaxe**: commits that added or removed this exact text. Usually the fastest way to find when something appeared.',
          3: 'The history of just lines 40–46, following them through edits, with the diffs.',
          4: 'One commit in full: message, author, date and diff.',
          5: '`--follow` keeps going back past a rename, when the file used to be called something else.'
        } } },

    { kind: 'code', title: 'git blame: who last touched each line',
      body: '`git blame` prints each line with the commit, author and date that **last changed** it. Editors show the same as faint text beside each line. Here, trimmed to fit:',
      code: { lang: 'text', src: `
        $ git blame -L 40,44 internal/clients/address.go
        b77c01de (Lena Novak 2026-11-20 40) func (c *Client) Lookup(
        5d0e8b31 (Tom Reid   2026-11-28 41)   ctx context.Context,
        b77c01de (Lena Novak 2026-11-20 42)   pc string) (*Address, error) {
        a91f3c2e (Amara Osei 2025-03-11 43)   time.Sleep(200 * time.Millisecond)
        b77c01de (Lena Novak 2026-11-20 44)   return c.get(ctx, pc)`,
        notes: {
          1: '`-L 40,44` limits it to the lines you care about.',
          2: 'Commit hash, author, date, line number, then the code.',
          3: 'Tom only added a parameter last week. He probably doesn’t know about the sleep.',
          5: '**This one.** Added by Amara in March 2025. `git show a91f3c2e` is your next command.'
        } },
      note: 'Blame shows the **last** change. If that was a reformat or a rename, use `git log -L` or blame the commit before it to dig further back.' },

    { kind: 'example', title: 'From the commit to the pull request',
      body: `A commit message is a headline. The full story is usually in the **pull request** (PR) it came from:

        \`\`\`text
        a91f3c2e Throttle postcode lookups to stop provider 429s (#812)
        \`\`\`

        That \`(#812)\` is the PR number, added when the team merged it. On GitHub, the commit page links to its PR, and you can paste a commit hash into the pull-request search. Inside you’ll typically find:

        - the **description**: what and why, often with a ticket link (\`ADDR-77\`)
        - the **review discussion**: the alternatives people suggested and why they were rejected
        - links to the incident, Slack thread or design doc that started it

        PR #812 says: *"The postcode provider returns 429 Too Many Requests if we send more than a few calls a second. Temporary throttle until we get a proper rate limiter."*` },

    { kind: 'example', title: 'Architecture decision records',
      body: 'For bigger choices ("why DynamoDB here?", "why is this a separate service?"), many teams keep [[ADRs|ADR]] in a `docs/adr/` folder: one short file per decision, never edited afterwards, only superseded by a newer one.',
      code: { lang: 'text', src: `
        # ADR 012: Store sign-in challenges in DynamoDB
        Status: Accepted, 2025-02
        Context: Challenges live five minutes, are read by
          key only, and need to expire on their own.
        Decision: One DynamoDB table with a TTL attribute.
        Consequences: No joins or ad-hoc queries. TTL deletes
          expired items eventually, not instantly, so code
          must still check the expiry time itself.`,
        notes: {
          2: 'Accepted, Superseded or Deprecated. A superseded ADR points to the one that replaced it.',
          3: '**Context**: the situation and constraints at the time. Often the most useful part, because constraints change.',
          5: '**Decision**: what was chosen, in one or two sentences.',
          6: '**Consequences**: the trade-offs accepted. This line explains a "weird" expiry check you might otherwise delete.'
        } } },

    { kind: 'compare', title: 'Where the "why" lives',
      body: 'Different documents answer different questions. Knowing which to open saves an hour of searching.',
      cols: ['Answers', 'Look for'],
      rows: [
        ['**README**', 'What is this service, how do I run and test it?', 'The repo’s root'],
        ['**Runbook**', 'An alert fired: what do I check and do?', 'Linked from the alert, the wiki'],
        ['**ADR**', 'Why was this big choice made?', '`docs/adr/`, the wiki'],
        ['**Design doc**', 'How was this feature planned, and what options were rejected?', 'Wiki, shared drive, linked from the epic'],
        ['**PR description**', 'Why did this particular change happen?', 'Via `git blame` → commit → PR'],
        ['**Ticket**', 'What did the business ask for?', 'Linked from the PR or commit message']
      ] },

    { kind: 'tip', title: 'Then ask the author, with your homework done',
      body: `If the trail runs cold, ask the person who wrote it. People are almost always happy to explain their old code, *if* you’ve done the digging first. Show what you found and ask a specific question:

        \`\`\`text
        Hi Amara, quick question about address.go:43.
        You added a 200 ms sleep in #812 to avoid the postcode
        provider's 429s. I'm adding a proper rate limiter
        (ADDR-140). Is the sleep still needed with that, or was
        there another reason for it? Happy to pair if easier.
        \`\`\`

        If they’ve left the company, ask in the owning team’s channel instead. Someone usually remembers.` },

    { kind: 'pitfall', title: 'Blame isn’t blame, and docs go stale',
      body: `Two traps:

        - **"git blame" is a terrible name.** It tells you who *last touched* a line, not who caused a problem. That person may have only renamed a variable. Never use it to point fingers in a channel. Use it to find context.
        - **Documents rot.** A README from 2023 may describe a setup that no longer exists. Check the date, and when docs and code disagree, **the code and its tests win**. Then fix the doc: a one-line PR to correct a README is a great first contribution, and teams love it.

        Some knowledge lives only in people’s heads ("oh, everyone knows not to deploy on the last day of the month"). When you learn something like that, write it down.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`git log -S pickaxe find when string was added\`
        - \`git log -L line range history\`
        - \`git blame ignore revs formatting commit\`
        - \`architecture decision record template\`
        - \`github find pull request from commit sha\`

        Read: the \`git log\` and \`git blame\` pages in the official Git documentation, the GitHub Docs on searching issues and pull requests, and your own team’s \`docs/adr/\` folder and runbooks.` }
  ],

  activities: [
    { type: 'cloze', after: 2, text: 'To list the commits that touched one file: `git {{log}} -- path/to/file.go`. To find the commit that first added a piece of text: `git log {{-S}} "the text"`. To see which commit last changed each line: `git {{blame}} path/to/file.go`.',
      distractors: ['diff', 'status', '-p', 'show', 'stash'],
      explain: '`git log -- file` gives a file’s history; `-S` (the pickaxe) finds commits that added or removed a string; `git blame` annotates each line with its last commit.' },

    { type: 'spot', after: 3, prompt: 'You want to know why lines 42–43 retry three times. Tap the line whose commit you’d open first.',
      code: { lang: 'text', src: `
        4c1a9e02 (Tom Reid   2026-11-28 40) func (c *Client) Send(
        4c1a9e02 (Tom Reid   2026-11-28 41)   ctx context.Context, m Msg) error {
        7f20bb15 (Amara Osei 2025-06-02 42)   // see #933
        7f20bb15 (Amara Osei 2025-06-02 43)   for i := 0; i < 3; i++ {
        4c1a9e02 (Tom Reid   2026-11-28 44)     err := c.post(ctx, m)` },
      lines: [3, 4],
      explain: 'Commit `7f20bb15` added the comment and the loop together, and the comment points at PR #933. Tom’s commit only touched the surrounding lines, so it won’t explain the retries.' },

    { type: 'short', q: 'Which git command annotates every line of a file with the commit and author that last changed it?', accept: ['blame', 'git blame'],
      explain: '`git blame <file>` (or the blame view in your editor or on GitHub). Use it to find the commit, then the PR behind it.' },

    { type: 'bucket', prompt: 'Where would you look first?',
      buckets: ['README', 'Runbook', 'ADR', 'PR description'],
      items: [
        ['How do I run this service and its tests locally?', 0],
        ['Which environment variables does it need?', 0],
        ['The "queue depth high" alert just fired. What do I do?', 1],
        ['How do I safely restart the consumer during an incident?', 1],
        ['Why did we pick DynamoDB over Postgres for challenges?', 2],
        ['Why is this a separate service instead of part of orders-api?', 2],
        ['Why did someone add this retry loop last spring?', 3],
        ['What alternatives did reviewers suggest for this change?', 3]
      ],
      explain: 'README: what it is and how to run it. Runbook: what to do when something goes wrong. ADR: why a big decision was made. PR: why one specific change happened.' },

    { type: 'tf', after: 8, statement: 'If `git blame` shows a line was last changed in a commit called "run go fmt", that commit’s author probably knows why the line exists.', answer: false,
      explain: 'A formatting commit touches thousands of lines without changing their meaning. Look further back with `git log -L` or by blaming the commit before it.' },

    { type: 'ab', q: 'You want to ask the original author about a strange `if` statement. Which message is better?',
      a: { lang: 'text', label: 'Quick ping', src: `
        hey, why is there an if for customer 4417
        in billing.go? looks wrong` },
      b: { lang: 'text', label: 'Homework done', src: `
        Hi! billing.go:88 skips VAT for customer 4417.
        Blame points to your #1204 ("hospital trust contract"),
        but there's no ticket link. Is it still needed?
        I'm touching that function for BILL-310.` },
      answer: 'b',
      explain: 'The homework-done message shows exactly which line, what you’ve already found and why you’re asking, so the author can answer in one reply. "Looks wrong" puts people on the defensive and makes them redo your digging.' },

    { type: 'order', prompt: 'You find code that looks pointless. Put your investigation in order.',
      items: ['Read the code and its tests', 'Run `git blame` on the odd lines', 'Open the commit and the pull request behind it', 'Check the linked ticket, ADR or design doc', 'Ask the author or owning team, with what you found'],
      explain: 'Start with what’s in front of you, then let Git lead you to the PR and its context. Asking a person comes last, not because it’s bad, but because your question is far better after the homework.' },

    { type: 'scenario', title: 'The suspicious sleep',
      intro: 'Ticket ADDR-140: **"Postcode search feels slow."** You’ve found the `time.Sleep(200 * time.Millisecond)` in `Lookup`. Deleting it would make every search 200 ms faster.',
      meters: { 'understanding': 20, 'risk': 50 },
      steps: [
        { text: 'What do you do first?',
          choices: [
            { label: 'Run `git blame` on the line and open the commit and its PR', score: 2, effects: { 'understanding': 30, 'risk': -15 }, feedback: 'PR #812: the postcode provider returns 429s if you call it too fast. The sleep is a crude throttle, marked "temporary".' },
            { label: 'Delete it. It’s obviously a mistake', score: 0, effects: { 'risk': 40 }, feedback: 'Two days after release, busy-hour searches start failing with 429s from the provider. The fence was keeping the cattle in.' },
            { label: 'Leave it alone and close the ticket as "won’t fix"', score: 0, effects: { 'understanding': -5 }, feedback: 'Safe, but the slowness is a real problem, and you haven’t learned why it’s there.' }
          ] },
        { text: 'You know why it’s there. What next?',
          choices: [
            { label: 'Check for an ADR or newer discussion, then message Amara with what you found and your plan', score: 2, effects: { 'understanding': 25, 'risk': -10 }, feedback: 'Amara replies: the provider’s limit is per second, and a shared rate limiter was always the plan. She points you to the client library that already has one.' },
            { label: 'Post in the channel: "who wrote this sleep??"', score: 0, effects: { 'risk': 5 }, feedback: 'You get a defensive answer and no extra information. Lead with what you found, not with blame.' }
          ] },
        { text: 'How do you make the change?',
          choices: [
            { label: 'Replace the sleep with a proper rate limiter, add a test, and link #812 in your PR', score: 2, effects: { 'understanding': 15, 'risk': -20 }, feedback: 'Faster in quiet periods, still safe in busy ones, and your PR tells the next archaeologist exactly why.' },
            { label: 'Halve the sleep to 100 ms as a compromise', score: 1, effects: { 'risk': 15 }, feedback: 'A guess dressed as a fix. It might stay under the provider’s limit, or it might not.' }
          ] }
      ],
      outro: 'Chesterton’s fence in practice: the code was there for a reason, the reason was findable in minutes, and knowing it led to a better fix.' }
  ],

  flashcards: [
    { q: 'What is Chesterton’s fence, in code?', a: 'Don’t remove code that looks pointless until you’ve found out why it was added. Finding out is cheap; guessing wrong isn’t.' },
    { q: 'What does `git log -S "text"` do?', a: 'Finds commits that added or removed that exact text (the "pickaxe"). Great for "when did this appear?".' },
    { q: 'What does `git blame` really tell you?', a: 'Which commit last changed each line. That leads you to the PR and its reasoning, not necessarily to who caused a problem.' },
    { q: 'What are the parts of an ADR?', a: 'Status, context, decision and consequences. One decision per record, superseded rather than edited.' },
    { q: 'When docs and code disagree, which wins?', a: 'The code and its tests. Then fix the doc.' }
  ],

  glossary: [
    { term: 'git log', def: 'The Git command that lists commits. Given a file, `-S "text"` or `-L` line ranges, it shows the history of exactly that.', like: 'The visitor book for a file.' },
    { term: 'git blame', def: 'A Git command that shows, for each line of a file, the commit, author and date that last changed it.', like: 'A label on every brick saying when it was laid.', aka: ['blame view', 'annotate'] },
    { term: 'Pickaxe search', def: '`git log -S "text"`: finds the commits that added or removed a given string.', aka: ['git log -S', 'pickaxe'] },
    { term: 'Chesterton’s fence', def: 'The principle that you shouldn’t remove something until you know why it was put there.', like: 'Asking why the fence is there before tearing it down.' },
    { term: 'Code archaeology', def: 'Digging through history (commits, PRs, tickets, docs) to understand why code is the way it is.', like: 'Reading the layers of soil to learn what happened.' },
    { term: 'README', def: 'The front-page document of a repository: what the project is, how to set it up, run it and test it.', aka: ['README.md', 'readme'] },
    { term: 'Tribal knowledge', def: 'Important knowledge about a system that lives only in people’s heads and isn’t written down anywhere.', like: 'The family recipe nobody ever wrote down.' }
  ],

  takeaways: [
    'Odd code usually has a reason. Find it before you remove it.',
    '`git log -S`, `git log -L` and `git blame` lead you to the commit; the commit leads to the PR.',
    'README = how to run; runbook = what to do; ADR = why we chose; PR = why this change.',
    'Ask the author last, with your homework done. Write down what you learn.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('wc-change', {
  eli5: 'To change code you don’t fully understand, read it first, put tests around it, change it in small safe steps, and make sure old and new versions can live side by side while the change rolls out.',

  cards: [
    { kind: 'concept', title: 'Changing a machine while it’s running',
      body: `Next ticket:

        \`\`\`text
        ORD-455  Patients can add delivery notes to an order
        - Optional, max 200 characters
        - Mobile app v5 will send "delivery_notes"; older
          app versions won't send it at all
        - Release behind a flag; pharmacy team to test first
        \`\`\`

        You need a database column, a new request field, a new response field and a flag. In a service that real patients use every minute, written mostly by people who aren’t you.

        It’s normal to feel nervous here. The good news: there’s a well-worn recipe for this, and none of it needs genius. It needs **reading first, tests, small steps, and changes that don’t break whoever is still on the old version**.` },

    { kind: 'metaphor', title: 'Replacing planks on a bridge people are crossing',
      body: `Imagine you must replace the planks of a footbridge without closing it. You wouldn’t rip up half the deck and hope.

        You’d **inspect** the bridge first. You’d lay **one new plank beside the old one**, check it holds, and only then remove the old one. Every few minutes, the bridge is complete and walkable.

        That’s a safe change: lots of small steps, each one leaving the system working, with old and new side by side for a while. The opposite, the "big bang" rewrite merged in one huge pull request, is the bridge closed for a fortnight with a hole in the middle.` },

    { kind: 'steps', title: 'The safe-change recipe',
      body: 'Tap through. This works for almost any ticket in an unfamiliar codebase.',
      steps: [
        { title: '1. Read before you write', body: 'Trace the request path, run **find references** on anything you’ll touch, and read the tests around it. Note who else depends on it.' },
        { title: '2. Get a green baseline', body: 'Run `make test` before changing anything. If something already fails, you need to know *before* it looks like your fault.' },
        { title: '3. Pin current behaviour', body: 'If the code you’re touching has no tests, write a **characterisation test** first: one that records what it does today, odd bits included.' },
        { title: '4. Change in small steps', body: 'Each step compiles, passes the tests and could be committed on its own. Write the test for the new behaviour alongside the change.' },
        { title: '5. Keep it compatible', body: 'Old app versions, old service instances and old rows must all keep working while the change rolls out.' },
        { title: '6. Release separately from deploy', body: 'Ship it switched off behind a flag, turn it on in staging, then in production.' }
      ] },

    { kind: 'code', title: 'Write the test alongside the change',
      body: 'The new behaviour gets a test in the same change. Go’s `net/http/httptest` lets you call a handler directly, without starting a server. Tap the lines.',
      code: { lang: 'go', src: `
        func TestGetOrder_DeliveryNotes(t *testing.T) {
        	st := &fakeStore{order: store.Order{
        		ID: "o1", DeliveryNotes: "Leave with reception",
        	}}
        	h := handlers.NewOrders(service.NewOrders(st))

        	req := httptest.NewRequest("GET", "/v1/orders/o1", nil)
        	req.SetPathValue("id", "o1")
        	rec := httptest.NewRecorder()
        	h.Get(rec, req)

        	var got map[string]any
        	json.NewDecoder(rec.Body).Decode(&got)
        	if got["delivery_notes"] != "Leave with reception" {
        		t.Errorf("delivery_notes = %v", got["delivery_notes"])
        	}
        }`,
        notes: {
          2: 'A **fake** store: a tiny in-memory stand-in, so the test needs no database. The codebase probably has one already; find it with find references.',
          5: 'Build the real handler and service around the fake, exactly as `main.go` does.',
          7: 'A pretend request…',
          8: '…with the `{id}` path value set by hand, because we skip the router.',
          9: 'A recorder captures the status code, headers and body the handler writes.',
          14: 'Check the field in the JSON the client will actually see.'
        } } },

    { kind: 'example', title: 'Small steps, each one green',
      body: `Here’s ORD-455 as a series of small commits. After **each** one, \`go build ./...\` and \`go test ./...\` pass, and it could be deployed on its own without breaking anything:

        \`\`\`text
        1. migration: add nullable orders.delivery_notes column
        2. store: read and write delivery_notes (empty if NULL)
        3. handlers: accept optional delivery_notes, max 200
           chars, behind FEATURE_DELIVERY_NOTES
        4. handlers: return delivery_notes in GET responses
        5. config: document the flag in .env.example and README
        \`\`\`

        Small steps make review easy, make a bad step easy to spot and undo, and mean that if you get pulled onto an incident halfway through, nothing is half-broken. Your reviewer will thank you.` },

    { kind: 'code', title: 'Config and environment variables',
      body: 'Services read settings from **environment variables** (the [[env vars|Environment variable]] you met earlier). A new setting needs a sensible default or a clear error, plus an entry everywhere the service runs.',
      code: { lang: 'go', src: `
        type Config struct {
        	Addr          string
        	DatabaseURL   string
        	DeliveryNotes bool
        }

        func Load() (Config, error) {
        	c := Config{
        		Addr:          envOr("ADDR", ":8080"),
        		DatabaseURL:   os.Getenv("DATABASE_URL"),
        		DeliveryNotes: os.Getenv("FEATURE_DELIVERY_NOTES") == "true",
        	}
        	if c.DatabaseURL == "" {
        		return Config{}, errors.New("DATABASE_URL is required")
        	}
        	return c, nil
        }`,
        notes: {
          9: '`envOr` is a small helper in the codebase: the variable’s value, or a default if it’s unset.',
          11: 'A new flag that defaults to **off** when unset. Deploying this to an environment that doesn’t know about it changes nothing.',
          13: 'A required setting fails loudly at startup, not with a confusing nil error at 3am.'
        } },
      note: 'Checklist for a new variable: `.env.example` for local development, the README, and the deployment config for **every** environment (dev, staging, production).' },

    { kind: 'concept', title: 'Feature flags: deploy now, release later',
      body: `A **deploy** puts new code on the servers. A **release** is when users start getting the new behaviour. A [[feature flag|Feature flag]] lets those happen on different days.

        For ORD-455:

        - Merge and deploy with \`FEATURE_DELIVERY_NOTES\` off. Nothing changes for anyone.
        - Turn it on in **staging** so the pharmacy team can test.
        - Turn it on in **production** when they’re happy. If something goes wrong, turn it off: seconds, not a redeploy.

        Some teams use environment variables for flags; others use a flag service that can switch per user or percentage. Either way, a flag is temporary: once the feature is settled, **delete it**, or the code fills up with dead branches.` },

    { kind: 'compare', title: 'Backwards-compatible vs breaking changes',
      body: 'Something is always still on the old version: old mobile apps, other services, old rows. A [[breaking change|Breaking change]] breaks them. Prefer **additive** changes.',
      cols: ['Safe (additive)', 'Breaking'],
      rows: [
        ['**API response**', 'Add a new optional field', 'Remove or rename a field, change its type'],
        ['**API request**', 'Accept a new *optional* field', 'Make a new field *required*'],
        ['**Endpoints**', 'Add a new route, or a new version like `/v2/…`', 'Change what an existing route means'],
        ['**Database**', 'Add a nullable column or a new table', 'Rename or drop a column in one step'],
        ['**Config**', 'New variable with a safe default', 'New required variable with no default']
      ],
      note: 'Need a breaking change anyway? Do it in stages: add the new, move everyone over, then remove the old. That’s [[expand/contract|Expand/contract]].' },

    { kind: 'pitfall', title: 'Old and new run side by side',
      body: `During a deploy, old and new versions of your service run **at the same time**: a rolling deploy replaces instances a few at a time, and the database migration usually runs first. Mobile apps are worse: people keep old versions for months.

        So every step must work with both:

        - A new column added as \`NOT NULL\` with no default breaks the **old** code’s inserts the moment the migration runs. Add it nullable (or with a default) first.
        - A request field the new code *requires* breaks every app that doesn’t send it yet. Make it optional.
        - A renamed JSON field breaks every client reading the old name.

        Ask of every step: "What if the old code, or an old app, sees this?"` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`go httptest handler test example\`
        - \`characterization test legacy code\`
        - \`postgres add column nullable zero downtime\`
        - \`backward compatible api changes\`
        - \`go json omitempty\`
        - \`feature flag remove after release\`

        Read: the \`net/http/httptest\`, \`os\` and \`encoding/json\` package docs on pkg.go.dev, the PostgreSQL documentation for \`ALTER TABLE\`, and your team’s README section on adding config.` }
  ],

  activities: [
    { type: 'order', after: 2, prompt: 'Put ORD-455’s commits in a safe order.',
      items: ['Migration: add a nullable `delivery_notes` column', 'Store: read and write the column', 'Handler: accept the optional field behind a flag (off)', 'Handler: return the field in GET responses', 'Turn the flag on in staging, then production', 'Later: delete the flag'],
      explain: 'The database comes first so the code never asks for a column that doesn’t exist. Each later step only adds things, and the flag keeps users unaffected until the team chooses to release.' },

    { type: 'tf', after: 6, statement: 'A feature flag lets you deploy new code to production while the new behaviour stays switched off.', answer: true,
      explain: 'That’s the point: deploy and release become separate events. You can merge small steps safely and switch the feature on (or off again) without a deploy.' },

    { type: 'spot', after: 7, prompt: 'This migration will run while the old version of the service is still taking traffic. Which line breaks the old code?',
      code: { lang: 'sql', src: `
        -- 0009_delivery_notes.sql
        ALTER TABLE orders ADD COLUMN delivery_notes TEXT;
        CREATE INDEX idx_orders_patient ON orders (patient_id);
        ALTER TABLE orders RENAME COLUMN status TO state;
        ALTER TABLE orders ADD COLUMN source TEXT DEFAULT 'app';` },
      lines: [4],
      explain: 'Renaming `status` breaks every query the old code runs against it, the moment the migration finishes. The other lines only add things. To rename safely: add `state`, write both, move readers over, then drop `status` later.' },

    { type: 'bucket', prompt: 'Safe to ship while old clients are still around, or breaking?',
      buckets: ['Backwards-compatible', 'Breaking'],
      items: [
        ['Add an optional `delivery_notes` field to the response', 0],
        ['Accept a new optional request field', 0],
        ['Add a new endpoint `/v2/orders`', 0],
        ['Add a nullable column', 0],
        ['Rename `patientId` to `patient_id` in the JSON', 1],
        ['Make `delivery_notes` required in POST requests', 1],
        ['Change `total` from pence (number) to "£12.50" (string)', 1],
        ['Drop a column the old code still reads', 1]
      ],
      explain: 'Adding optional things is safe because old clients ignore what they don’t know. Removing, renaming, changing types or adding requirements breaks anyone still on the old version.' },

    { type: 'cloze', code: true, text: `
      c := Config{
      	Addr:          envOr("ADDR", ":8080"),
      	DatabaseURL:   os.{{Getenv}}("DATABASE_URL"),
      	DeliveryNotes: os.Getenv("FEATURE_DELIVERY_NOTES") == {{"true"}},
      }
      if c.DatabaseURL == {{""}} {
      	return Config{}, errors.New("DATABASE_URL is required")
      }`,
      distractors: ['Setenv', 'nil', 'true', '"false"'],
      explain: '`os.Getenv` returns the variable’s value, or an empty string if it isn’t set. Comparing to `"true"` means the flag is off unless someone deliberately turns it on. An empty required value should stop the service at startup.' },

    { type: 'mcq', q: 'Your PR added a new **required** env var, `POSTCODE_API_URL`. It worked locally and in staging. After the production deploy, every new instance crashes on startup. What was missed?',
      options: ['Setting the variable in production’s deployment config', 'A unit test for the config package', 'A database migration for the new variable', 'A longer startup timeout in production'],
      answer: 0,
      why: [null, 'A test wouldn’t know what production’s environment contains.', 'Environment variables don’t live in the database.', 'The service didn’t fail slowly; it refused to start because the setting was missing.'],
      explain: 'A new variable must be added everywhere the service runs: `.env.example`, staging **and** production. Safer still: give new settings a default, or ship the variable before the code that requires it.' },

    { type: 'scenario', title: 'ORD-455 meets code review',
      intro: 'You’re building delivery notes. A senior engineer, Lena, is reviewing as you go.',
      meters: { 'safety': 50, 'reviewer trust': 50 },
      steps: [
        { text: 'You’re about to change `store.CreateOrder`. Lena asks: "Who else calls it?" What do you do?',
          choices: [
            { label: 'Run find references: it’s called by the handler and by the nightly import job', score: 2, effects: { 'safety': 20, 'reviewer trust': 15 }, feedback: 'Good catch: the import job doesn’t know about notes. You make the new parameter optional so it keeps working unchanged.' },
            { label: '"Just the handler, I think"', score: 0, effects: { 'safety': -20, 'reviewer trust': -15 }, feedback: 'The nightly import job breaks at 2am. "I think" is what find references is for.' }
          ] },
        { text: 'How do you add the column?',
          choices: [
            { label: '`ADD COLUMN delivery_notes TEXT` (nullable), in its own migration', score: 2, effects: { 'safety': 20 }, feedback: 'Old code keeps inserting rows without the column, new code can use it. Additive and safe.' },
            { label: '`ADD COLUMN delivery_notes TEXT NOT NULL`', score: 0, effects: { 'safety': -25 }, feedback: 'The migration itself fails on existing rows with no default, and even with one, the old code’s inserts would break the moment it ran.' },
            { label: 'Store the notes inside the existing `metadata` JSON column to avoid a migration', score: 1, effects: { 'reviewer trust': -10 }, feedback: 'It works, but it hides a real field where nobody will find it. Lena asks for a proper column.' }
          ] },
        { text: 'Your branch is ready: 900 lines in one commit. Lena sighs. What now?',
          choices: [
            { label: 'Split it into small commits or PRs, each compiling and passing tests', score: 2, effects: { 'reviewer trust': 25, 'safety': 10 }, feedback: 'Migration, store, handler, response, docs. Each reviews in minutes, and a problem in one doesn’t block the rest.' },
            { label: 'Ask her to review it anyway; it’s all related', score: 0, effects: { 'reviewer trust': -15 }, feedback: 'She reviews it two days later and misses things, because nobody reviews 900 lines carefully.' }
          ] }
      ],
      outro: 'Find references, additive changes, small green steps. None of it is clever, and all of it is what makes senior engineers trust a junior’s changes.' },

    { type: 'explain', prompt: 'Explain why you’d add a new database column as nullable first, rather than `NOT NULL`, when the service is live.',
      model: 'During a deploy, the migration runs and old code is still serving traffic. Old code doesn’t know about the new column, so its inserts leave it empty; if the column is NOT NULL with no default, those inserts fail. Adding it as nullable keeps old and new code working side by side. Once all code writes the value and old rows are backfilled, you can tighten it to NOT NULL in a later step.',
      keywords: ['old code', 'migration', 'inserts', 'nullable', 'side by side', 'backfill', 'later'] }
  ],

  flashcards: [
    { q: 'What are the steps of a safe change?', a: 'Read first, green baseline, pin current behaviour, small steps with tests, keep it backwards-compatible, release behind a flag.' },
    { q: 'What is a characterisation test?', a: 'A test that records what the code does today, quirks included, so you notice if your change alters it.' },
    { q: 'Deploy vs release?', a: 'Deploy puts code on servers; release is when users get the behaviour. A feature flag separates them.' },
    { q: 'Name three backwards-compatible API changes.', a: 'Adding an optional response field, accepting a new optional request field, adding a new endpoint or version.' },
    { q: 'Why can’t you rename a column in one step on a live service?', a: 'Old code still running during the deploy queries the old name and breaks. Add, migrate, then remove.' }
  ],

  glossary: [
    { term: 'Characterisation test', def: 'A test that captures what existing code currently does (not what it should do), so you can change it without accidentally changing behaviour.', like: 'Photographing a room before you move the furniture.', aka: ['characterization test', 'golden master test'] },
    { term: 'Backwards-compatible change', def: 'A change that doesn’t break anything still using the old version: old clients, old service instances or old data.', like: 'A new plug socket that still takes the old plugs.', aka: ['backward compatible', 'non-breaking change'] },
    { term: 'Additive change', def: 'A change that only adds things (a field, a column, an endpoint) and removes or renames nothing. Usually backwards-compatible.' },
    { term: 'Nullable column', def: 'A database column allowed to be empty (`NULL`). New columns on live tables usually start nullable so old code keeps working.' },
    { term: '.env file', def: 'A local file of `NAME=value` lines that sets environment variables for development. A committed `.env.example` lists them without real secrets.', aka: ['dotenv', '.env.example'] },
    { term: 'Atomic commit', def: 'A commit that does one logical thing and leaves the code compiling with tests passing.', like: 'One plank replaced, bridge still walkable.' },
    { term: 'omitempty (Go JSON)', def: 'A struct tag option, as in `json:"delivery_notes,omitempty"`, that leaves a field out of the JSON when it has its zero value.', aka: ['omitempty'] }
  ],

  takeaways: [
    'Read first, find references, get a green baseline.',
    'Small steps: each one compiles, passes and could ship alone.',
    'Additive changes are safe; renames, removals and new requirements break someone.',
    'New config needs a default and an entry in every environment. Flags separate deploy from release.'
  ],

  links: [
    { label: 'pkg.go.dev: net/http/httptest', url: 'https://pkg.go.dev/net/http/httptest' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('wc-services', {
  eli5: 'At a company with many services, each one has an owner and an API; your service calls others through small clients with timeouts and credentials, often via gateways and proxies, and you run just enough of them locally to work.',

  cards: [
    { kind: 'concept', title: 'Your service is one of fifty',
      body: `A ticket that would have been gibberish a month ago:

        \`\`\`text
        ORD-470  Validate postcodes via address-lookup before
        saving an order. Use the v4 API (handler prefix /v4),
        NOT /v2 (deprecated). address-lookup sits behind the
        postcode-proxy thin proxy; don't call the provider
        directly. Owner: Patient Data team.
        \`\`\`

        Juniper Health runs dozens of small services: \`accounts-auth\`, \`orders-api\`, \`notifications\`, \`address-lookup\` and many more. Each has an owner, an API and its own deploys. Your code constantly calls other people’s services, and theirs call yours.

        By the end of this lesson, every phrase in that ticket will make sense: owners, versions, prefixes, proxies, and how you call another service safely.` },

    { kind: 'metaphor', title: 'Departments in a hospital',
      body: `A hospital isn’t one big room. Pharmacy, radiology, pathology: each **department** has its own staff, its own stores and its own rules.

        If a ward needs a blood test, a nurse doesn’t walk into the pathology lab and start using the equipment. They send a **request form** in the agreed format and get a result back. The ward doesn’t care how the lab is organised inside; it cares that the form is accepted and the result arrives in time.

        Services work the same way. Each one owns its own data. You talk to it only through its **API** (the form), never by reaching into its database (the lab). And there’s a **directory** on the wall telling you which department does what and who to ring when something’s wrong.` },

    { kind: 'example', title: 'Who owns this? The service catalogue',
      body: 'Most companies with many services keep a **service catalogue**: a page or tool listing every service, its owning team and its links (tools such as Backstage do this). Often each repo has a small file like this that feeds it:',
      code: { lang: 'yaml', src: `
        name: address-lookup
        description: Postcode search and address validation
        owner: team-patient-data
        slack: "#patient-data"
        on_call: patient-data-oncall
        apis:
          - /v4/postcodes     # current
          - /v2/postcodes     # deprecated, removal planned
        runbook: wiki/address-lookup/runbook
        depends_on: [postcode-proxy]`,
        notes: {
          3: 'The **owning team**. They decide how it changes, review PRs to it and get paged when it breaks.',
          4: 'Where to ask questions. Ask here, rather than messaging one engineer directly.',
          7: 'Which API versions exist. The ticket said "v4, not v2": here’s why.',
          10: 'What it calls. Useful when you’re tracing a slow request.'
        } },
      note: 'Inside a repo, a [[CODEOWNERS|Code owners]] file names which team must review changes to which folders.' },

    { kind: 'code', title: 'Calling another service: a small client',
      body: 'Calls to another service live in one small **client** type, not scattered through handlers. Three things matter on every call: a **timeout**, **auth** and passing the **request ID** along. Tap the lines.',
      code: { lang: 'go', src: `
        func NewAddressClient(base string, ts TokenSource) *AddressClient {
        	return &AddressClient{
        		base:   base,
        		tokens: ts,
        		http:   &http.Client{Timeout: 2 * time.Second},
        	}
        }

        func (c *AddressClient) Validate(ctx context.Context, pc string) error {
        	u := c.base + "/v4/postcodes/" + url.PathEscape(pc)
        	req, err := http.NewRequestWithContext(ctx, "GET", u, nil)
        	if err != nil {
        		return err
        	}
        	tok, err := c.tokens.Token(ctx)
        	if err != nil {
        		return fmt.Errorf("service token: %w", err)
        	}
        	req.Header.Set("Authorization", "Bearer "+tok)
        	req.Header.Set("X-Request-ID", requestid.From(ctx))
        	resp, err := c.http.Do(req)
        	// ...check resp.StatusCode, close the body, decode JSON`,
        notes: {
          1: 'The base URL comes from config (`ADDRESS_LOOKUP_URL`), so it can point at a fake locally and the real thing in staging.',
          5: '**Always set a timeout.** Go’s default `http.Client` has none: if the other service hangs, your request hangs with it.',
          10: 'The version prefix from the ticket, and `PathEscape` so a postcode with a space can’t break the URL.',
          11: '`WithContext`: if the caller gives up (the user closes the app), this call is cancelled too.',
          15: '**Service-to-service auth**: your service proves who *it* is, usually with a token issued to the service rather than a user.',
          20: 'Pass the request ID on, so one search finds this request’s logs in both services.'
        } } },

    { kind: 'diagram', title: 'Gateways, services and a thin proxy',
      body: 'How ORD-470’s pieces fit together.',
      nodes: [
        { id: 'app', label: 'Mobile app', icon: '📱', x: 1, y: 0 },
        { id: 'gw', label: 'API gateway', icon: '🚪', x: 1, y: 1, tone: 'info' },
        { id: 'auth', label: 'accounts-auth', icon: '🪪', x: 0, y: 2 },
        { id: 'orders', label: 'orders-api (yours)', icon: '🛒', x: 1, y: 2, tone: 'accent' },
        { id: 'db', label: 'Postgres', icon: '🗄️', x: 1, y: 3, tone: 'muted' },
        { id: 'addr', label: 'address-lookup', icon: '📮', x: 2, y: 2 },
        { id: 'proxy', label: 'postcode-proxy (thin)', icon: '🔁', x: 2, y: 3, tone: 'warn' },
        { id: 'ext', label: 'Postcode provider', icon: '🌍', x: 2, y: 4, tone: 'muted' }
      ],
      edges: [
        { from: 'app', to: 'gw', label: 'HTTPS' },
        { from: 'gw', to: 'auth', label: '/v1/auth/*' },
        { from: 'gw', to: 'orders', label: '/v1/orders/*' },
        { from: 'orders', to: 'db' },
        { from: 'orders', to: 'addr', label: 'GET /v4/postcodes' },
        { from: 'addr', to: 'proxy' },
        { from: 'proxy', to: 'ext', label: 'adds API key' }
      ],
      caption: 'The gateway is the front door for outside traffic. Services call each other directly inside. The thin proxy sits in front of one external provider.' },

    { kind: 'concept', title: 'Gateways and thin proxies',
      body: `Two kinds of "something in the middle" appear in tickets all the time:

        - An **[[API gateway]]** is the single front door for traffic from outside: it routes \`/v1/orders/*\` to \`orders-api\`, checks tokens and applies rate limits, so each service doesn’t have to.
        - A **[[thin proxy|Thin proxy]]** is a small service in front of *one* thing, usually an external provider. It forwards requests almost unchanged, adding the provider’s API key, logging and maybe some reshaping.

        Why bother with a thin proxy? The secret key lives in one place, every call is logged the same way, and swapping provider means changing one service. "Thin" is a promise: **no business rules in there**. The moment someone adds "skip validation for Scottish postcodes", it’s not thin any more, and nobody will think to look there.` },

    { kind: 'code', title: 'Versioned routes: why /v1 and /v4 live side by side',
      body: '"Handler prefix /v4" in a ticket means: register your route under the `/v4` path, usually in a `handlers/v4` package. Old versions stay while anyone still calls them, because [[API versioning]] is how breaking changes avoid breaking people.',
      code: { lang: 'go', src: `
        // internal/server/routes.go in address-lookup
        mux.HandleFunc("GET /v1/postcodes/{pc}", v1.Lookup)   // old apps
        mux.HandleFunc("GET /v2/postcodes/{pc}", v2.Lookup)   // deprecated
        mux.HandleFunc("GET /v4/postcodes/{pc}", v4.Lookup)
        mux.HandleFunc("POST /v4/addresses/validate", v4.Validate)`,
        notes: {
          2: 'Version 1 is still here because older mobile apps call it and people don’t update their phones.',
          3: '**Deprecated**: still works, but don’t build anything new on it. Some teams send a `Deprecation` or `Sunset` header to warn callers.',
          4: 'Where did v3 go? Retired once nobody called it any more. The numbers count breaking changes, not years.',
          5: 'New routes go under the current version.'
        } } },

    { kind: 'realworld', title: 'Shared libraries: helpful, with strings attached',
      body: `Fifty Go services all need logging, request IDs, auth middleware and config loading. So companies build an **internal shared library**, imported like any Go module:

        \`\`\`go
        import "juniper.example/platform-go/requestid"
        \`\`\`

        **The upside:** every service logs, traces and checks tokens the same way, and a security fix lands everywhere with a version bump in \`go.mod\`.

        **The strings attached:** every service now depends on it. A breaking change in the library means fifty upgrade PRs, and services drift onto different versions. The usual rule: shared libraries hold **plumbing** (logging, auth, clients), never business rules, which belong to the service that owns them. Experienced engineers disagree about how much to share; most agree that sharing business logic this way goes badly.` },

    { kind: 'code', title: 'Running many services on your laptop',
      body: 'You can’t run all fifty locally. Run **your** service for real, its databases in containers, and **fakes** for the services it calls. [[Docker Compose]] and a Makefile usually do the wiring.',
      code: { lang: 'yaml', src: `
        # docker-compose.yml
        services:
          postgres:
            image: postgres
            environment:
              POSTGRES_PASSWORD: localdev
            ports: ["5432:5432"]
          dynamodb:
            image: amazon/dynamodb-local
            ports: ["8000:8000"]
          address-lookup:
            build: ./dev/fake-address-lookup
            ports: ["8081:8080"]`,
        notes: {
          4: 'The real database engine, in a container. Real repos pin a specific version here.',
          6: 'A throwaway password, for your laptop only.',
          10: 'Amazon’s downloadable DynamoDB for local development.',
          12: 'A tiny **fake** of the other team’s service, returning canned answers. Your `ADDRESS_LOOKUP_URL` points at `localhost:8081`.'
        } },
      note: 'Other options: point at a shared **dev** environment for the services you don’t run, or use the other team’s published fake. Read the README to see which your team prefers. Typically `make up` then `make run`.' },

    { kind: 'tip', title: 'What to search for',
      body: `- \`go http client timeout best practice\`
        - \`go http NewRequestWithContext cancel\`
        - \`api gateway vs reverse proxy\`
        - \`api deprecation sunset header\`
        - \`docker compose dynamodb local\`
        - \`internal service catalog backstage\`

        Read: the \`net/http\` and \`context\` package docs on pkg.go.dev (look for \`Client.Timeout\`), the Docker Compose documentation, the DynamoDB Developer Guide section on DynamoDB local, and your company’s service catalogue.` }
  ],

  activities: [
    { type: 'short', after: 2, q: 'Which file in a GitHub repository names the team that must review changes to each folder?', accept: ['CODEOWNERS', 'code owners', 'codeowners file', '.github/CODEOWNERS'],
      explain: 'A `CODEOWNERS` file maps paths to people or teams, and GitHub automatically requests their review on pull requests that touch those paths.' },

    { type: 'spot', after: 3, prompt: 'If `notifications` hangs, this code could make your handler hang forever. Tap the line responsible.',
      code: { lang: 'go', src: `
        func (c *NotifyClient) Send(ctx context.Context, m Msg) error {
        	body, err := json.Marshal(m)
        	if err != nil {
        		return err
        	}
        	client := &http.Client{}
        	req, err := http.NewRequest("POST", c.url, bytes.NewReader(body))
        	if err != nil {
        		return err
        	}
        	req.Header.Set("Authorization", "Bearer "+c.token)
        	resp, err := client.Do(req)` },
      lines: [6, 7],
      explain: 'An `http.Client{}` with no `Timeout`, and a request built without the caller’s context, so nothing will ever cut the call short. Set `Timeout` on the client (once, not per call) and use `http.NewRequestWithContext(ctx, …)`.' },

    { type: 'tf', statement: 'Go’s default `http.Client` gives up after 30 seconds if the other service doesn’t answer.', answer: false,
      explain: 'The zero-value `http.Client` has **no** timeout at all. Always set `Timeout`, or a deadline on the request’s context, when calling another service.' },

    { type: 'match', prompt: 'Match each piece of microservice jargon to its meaning.',
      pairs: [
        ['API gateway', 'Front door that routes outside traffic to services'],
        ['Thin proxy', 'Forwards to one provider, adding keys and logging'],
        ['Service catalogue', 'Directory of services, owners and links'],
        ['Handler prefix /v4', 'Routes registered under the version 4 path'],
        ['Shared library', 'Plumbing code many services import'],
        ['Deprecated endpoint', 'Still works, but don’t build anything new on it']
      ] },

    { type: 'ab', q: 'address-lookup must change its response format in a way that breaks callers. Which approach is better?',
      a: { lang: 'go', label: 'Change in place', src: `
        // changed the response shape
        mux.HandleFunc("GET /v4/postcodes/{pc}", v4.Lookup)` },
      b: { lang: 'go', label: 'New version', src: `
        mux.HandleFunc("GET /v4/postcodes/{pc}", v4.Lookup)
        // new response shape
        mux.HandleFunc("GET /v5/postcodes/{pc}", v5.Lookup)` },
      answer: 'b',
      explain: 'Publishing the new shape as `/v5` lets every existing caller keep working while teams move over at their own pace. Changing `/v4` in place breaks every caller the moment it deploys, including mobile apps you can’t update.' },

    { type: 'bucket', prompt: 'Where does each piece of logic belong?',
      buckets: ['The owning service', 'Shared library', 'Thin proxy', 'API gateway'],
      items: [
        ['"Cancelled orders can’t be refunded twice"', 0],
        ['Deciding which discount applies', 0],
        ['Request-ID middleware every Go service uses', 1],
        ['Standard structured-logging setup', 1],
        ['Adding the SMS provider’s API key to outgoing calls', 2],
        ['Logging every call to the postcode provider', 2],
        ['Routing `/v1/orders/*` from the internet to orders-api', 3],
        ['Rate-limiting public traffic per API key', 3]
      ],
      explain: 'Business rules belong to the service that owns the data. Plumbing everyone needs goes in the shared library. Provider credentials go in the thin proxy. Front-door concerns for outside traffic go in the gateway.' },

    { type: 'mcq', q: '`orders-api` calls `address-lookup`, `payments` and `notifications`. You want to work on it locally today. What’s the usual approach?',
      options: ['Run it and its database locally, with fakes for the others', 'Clone and run all three other services and their databases by hand', 'Point your local orders-api at the production services', 'Skip running it locally and test everything in staging'],
      answer: 0,
      why: [null, 'Possible for one, painful for three, and impossible for fifty. Each brings its own dependencies.', 'You’d be sending test traffic to real patients’ data and real payments.', 'Every change would need a deploy to see it, which makes for very slow feedback.'],
      explain: 'Run what you’re changing for real; replace what you’re not with fakes (often in Docker Compose) or a shared dev environment. Your README usually says which your team prefers.' },

    { type: 'scenario', title: 'ORD-470: validate postcodes via address-lookup',
      intro: 'Back to the ticket from the start of the lesson. You’ve never touched another team’s service before.',
      meters: { 'reliability': 60, 'team goodwill': 60 },
      steps: [
        { text: 'You need to know how address-lookup’s v4 API works. Where do you go?',
          choices: [
            { label: 'Look it up in the service catalogue: owner, API docs, Slack channel', score: 2, effects: { 'team goodwill': 10 }, feedback: 'You find the v4 API spec and the #patient-data channel. Five minutes, no interruptions.' },
            { label: 'Read address-lookup’s database tables to see what’s stored', score: 0, effects: { 'team goodwill': -15, 'reliability': -10 }, feedback: 'Their database is theirs. If you depend on its tables, your code breaks the next time they change them. Use the API.' },
            { label: 'Message the last person who committed to their repo', score: 1, effects: { 'team goodwill': -5 }, feedback: 'They answer, eventually. The team channel would have reached whoever’s around, and helped the next person too.' }
          ] },
        { text: 'You’re writing the client. Which settings do you choose?',
          choices: [
            { label: 'A 2-second timeout, the service token, the request ID header and the v4 path', score: 2, effects: { 'reliability': 20 }, feedback: 'Bounded waiting, proper auth, traceable requests, the supported version. A good citizen.' },
            { label: '`http.Get` on the v2 path; it’s simpler and the docs had an example', score: 0, effects: { 'reliability': -25 }, feedback: 'No timeout, no auth, and a deprecated version scheduled for removal. Three future incidents in one line.' }
          ] },
        { text: 'In staging, address-lookup is down for an hour. Orders can’t be saved at all. What do you propose?',
          choices: [
            { label: 'Agree with product: if validation fails or times out, save the order and flag the address for a later check', score: 2, effects: { 'reliability': 20, 'team goodwill': 10 }, feedback: 'A deliberate fallback, decided with the people who own the behaviour. Your service no longer goes down with theirs.' },
            { label: 'Call the postcode provider directly when address-lookup is down', score: 0, effects: { 'reliability': -10, 'team goodwill': -20 }, feedback: 'The ticket said not to: you’d need the provider’s secret key and would bypass the proxy’s logging. The other team will not be pleased.' },
            { label: 'Retry five times in a tight loop', score: 0, effects: { 'reliability': -20 }, feedback: 'When a service is down, rapid retries just pile more load on it as it tries to recover.' }
          ] }
      ],
      outro: 'Find the owner, call through the API with a timeout, auth and the request ID, use the supported version, and decide what happens when they’re down. That’s being a good neighbour in a world of fifty services.' }
  ],

  flashcards: [
    { q: 'Three things every call to another service needs?', a: 'A timeout, auth (a service token or similar) and the request ID passed along.' },
    { q: 'What’s a thin proxy, and what must it not contain?', a: 'A small service in front of one provider that forwards requests, adding keys and logging. It must not contain business rules.' },
    { q: 'Why do /v1 and /v4 of an API exist side by side?', a: 'Each new version carries breaking changes; old versions stay until no caller (such as an old mobile app) uses them.' },
    { q: 'What belongs in an internal shared library?', a: 'Plumbing: logging, request IDs, auth middleware, clients. Not business rules.' },
    { q: 'How do you run a service locally when it calls many others?', a: 'Run it and its databases for real (often via Docker Compose); use fakes or a shared dev environment for the services it calls.' },
    { q: 'What timeout does Go’s zero-value http.Client have?', a: 'None at all: it can wait forever. Always set one.' }
  ],

  glossary: [
    { term: 'Service catalogue', def: 'A directory of a company’s services listing each one’s owner, contact channel, APIs, runbook and dependencies.', like: 'The department directory in a hospital lobby.', aka: ['service catalog', 'service registry page'] },
    { term: 'Owning team', def: 'The team responsible for a service: it decides how it changes, reviews changes to it and is on call for it.', like: 'The department that runs the lab.', aka: ['service owner', 'service ownership'] },
    { term: 'Internal API client', def: 'A small type in your code that wraps calls to another of your company’s services, with its timeout, auth and error handling in one place.', aka: ['API client', 'client package'] },
    { term: 'Service-to-service auth', def: 'How one service proves its own identity to another, usually with a token issued to the service itself rather than to a user.', aka: ['machine-to-machine auth', 'M2M auth', 'service token'] },
    { term: 'Version prefix', def: 'The version part at the start of a route, such as `/v4/`. "Handler prefix /v4" in a ticket means register your handler under that path.', aka: ['handler prefix', 'v4 prefix', 'route prefix'] },
    { term: 'Deprecated (API)', def: 'Still working, but scheduled for removal: don’t build anything new on it, and move existing callers off.', like: 'A bus route with a "closing next year" sign.', aka: ['deprecation'] },
    { term: 'Internal shared library', def: 'A code module that many of a company’s services import for common plumbing such as logging, auth and request IDs.', like: 'The standard forms every department uses.', aka: ['platform library', 'shared Go module'] },
    { term: 'Upstream and downstream (services)', def: 'Words for direction in a chain of calls. Many teams call the services *you* call "downstream", but proxies call the server they forward to "upstream". Usage varies, so check what your team means.', aka: ['upstream service', 'downstream service'] }
  ],

  takeaways: [
    'Every service has an **owner**: find them in the catalogue and use their API, never their database.',
    'Every outbound call: **timeout**, **auth**, **request ID**.',
    'Gateways are the front door; thin proxies forward to one provider and stay free of business logic.',
    '`/v1` and `/v4` coexist because old callers exist. Build on the current version, not the deprecated one.'
  ],

  links: [
    { label: 'pkg.go.dev: net/http', url: 'https://pkg.go.dev/net/http' },
    { label: 'pkg.go.dev: context', url: 'https://pkg.go.dev/context' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.boss('dev-codebase', {
  title: 'The Labyrinth of Fifty Services',
  intro: 'A sprawling estate of repos, routes and other teams’ APIs, guarded by code nobody remembers writing. Find your way in, dig up the why, change it safely and call your neighbours politely.',
  questions: [
    { type: 'order', prompt: 'You must change what `POST /v1/orders/{id}/cancel` does. Put your route into the code in order.',
      items: ['Read the README and run the tests', 'Find the route in `main.go` or the routes file', 'Go to the definition of its handler', 'Follow the calls into the service and store', 'Read the tests for that handler'],
      explain: 'Get a working baseline, then follow one thread from the router down, and finish with the tests that describe the current behaviour.' },

    { type: 'match', prompt: 'Match the question to the best tool.',
      pairs: [
        ['What does this function do?', 'Go to definition'],
        ['Who calls this before I change it?', 'Find references'],
        ['Where does this log message come from?', '`rg "message"`'],
        ['When did this line appear?', '`git log -S` or `git blame`'],
        ['Why was this big choice made?', 'The ADR']
      ] },

    { type: 'spot', prompt: 'Tap the line that tells you where the actual request handling for cancellations lives.',
      code: { lang: 'go', src: `
        cfg, err := config.Load()
        db, err := store.NewPostgres(cfg.DatabaseURL)
        h := handlers.NewOrders(service.NewOrders(db))
        mux := http.NewServeMux()
        mux.HandleFunc("POST /v1/orders/{id}/cancel", h.Cancel)
        log.Fatal(http.ListenAndServe(cfg.Addr, mux))` },
      lines: [5],
      explain: 'The route registration names the handler, `h.Cancel`. Jump to its definition from there. The other lines are setup.' },

    { type: 'tf', statement: 'Tests are often a more reliable description of current behaviour than comments, because they fail when they’re wrong.', answer: true,
      explain: 'Comments and docs can drift silently. A test that disagreed with the code would be red, so a green test suite tells you what the code really does.' },

    { type: 'cloze', text: 'To find when a string first appeared, use `git log {{-S}} "text"`. To see who last changed each line, use `git {{blame}}`. The full reasoning behind a commit is usually in its {{pull request}}.',
      distractors: ['-p', 'diff', 'status', 'README', 'runbook'],
      explain: 'The pickaxe finds the commit, blame finds the last change per line, and the PR holds the description, discussion and links.' },

    { type: 'bucket', prompt: 'Backwards-compatible or breaking?',
      buckets: ['Backwards-compatible', 'Breaking'],
      items: [
        ['New optional response field', 0],
        ['New nullable column', 0],
        ['New `/v5` route beside `/v4`', 0],
        ['New config variable that defaults to off', 0],
        ['Renamed JSON field', 1],
        ['New required request field', 1],
        ['`NOT NULL` column with no default on a live table', 1]
      ],
      explain: 'Adding optional things is safe; renaming, removing or adding requirements breaks anything still on the old version.' },

    { type: 'mcq', q: 'You find `if customerID == "4417" { skipVAT = true }` with no comment. What first?',
      options: ['`git blame` the line and read the PR behind it', 'Delete it: hard-coded IDs are always wrong', 'Leave it and never touch the function again', 'Post "who wrote this?" in the team channel'],
      answer: 0,
      why: [null, 'It might be a contractual exception. Chesterton’s fence: find out why first.', 'You may need to change that function for your ticket. Find out instead.', 'Leads with blame and without the context you could find yourself.'],
      explain: 'Archaeology first: blame → commit → PR → ticket. Then decide, and ask the author with what you found if it’s still unclear.' },

    { type: 'ab', q: 'Which client is the better neighbour to another team’s service?',
      a: { lang: 'go', label: 'Bare call', src: `
        resp, err := http.Get(base + "/v2/postcodes/" + pc)` },
      b: { lang: 'go', label: 'Careful call', src: `
        c := &http.Client{Timeout: 2 * time.Second}
        req, _ := http.NewRequestWithContext(ctx, "GET",
        	base+"/v4/postcodes/"+url.PathEscape(pc), nil)
        req.Header.Set("Authorization", "Bearer "+tok)
        req.Header.Set("X-Request-ID", requestid.From(ctx))
        resp, err := c.Do(req)` },
      answer: 'b',
      explain: 'The careful call has a timeout, respects cancellation, authenticates, passes the request ID, escapes the postcode and uses the current version. The bare call can hang forever on a deprecated endpoint with no auth.' },

    { type: 'multi', q: 'Which belong in a **thin** proxy in front of an SMS provider? Pick all that apply.',
      options: ['Adding the provider’s API key', 'Logging every outgoing call', 'Reshaping our request into the provider’s format', 'Deciding which patients get reminders', 'Choosing reminder wording per clinic'],
      answers: [0, 1, 2],
      explain: 'A thin proxy handles credentials, logging and format translation for one provider. Business decisions (who, what wording) belong in the service that owns them, or nobody will know where to find them.' },

    { type: 'short', q: 'A ticket says "use handler prefix /v4". Which version number should your new route’s path start with?', accept: ['4', 'v4', '/v4', '/v4/'],
      explain: 'Register the route under `/v4/…`, usually alongside the other v4 handlers. Older prefixes stay for existing callers.' },

    { type: 'tf', statement: 'During a rolling deploy, old and new versions of a service can be serving traffic at the same time.', answer: true,
      explain: 'Instances are replaced a few at a time, and the database migration usually runs first. That’s why each step must work with both versions.' }
  ]
});

KS.sheet('dev-codebase', {
  title: 'Working in a real codebase cheat sheet',
  sections: [
    { title: 'Finding your way in', md: `| Where | What |
      |---|---|
      | \`README.md\`, \`Makefile\` | How to run and test |
      | \`cmd/<name>/main.go\` | Entry point: config, layers, routes |
      | \`internal/handlers\` | HTTP in, JSON out |
      | \`internal/service\` | Business rules |
      | \`internal/store\` | SQL / DynamoDB |
      | \`internal/config\` | Env vars |
      | \`migrations/\` | Schema changes, in order |

      Follow **one** request: route → handler → service → store → DB. Read its tests.` },
    { title: 'Search and navigate', md: `- **Go to definition**: what is this?
      - **Find references**: who uses this? (before any change)
      - **Go to implementation**: past an interface to the real code
      - \`rg "error text"\`, \`rg -t go "func .*Cancel"\`, \`rg -l x dir/\`
      - \`git grep -n "FEATURE_"\` works in any repo` },
    { title: 'Code archaeology', md: `- \`git log --oneline -- file\` · \`git log -S "text"\` · \`git log -L 40,46:file\` · \`git show <sha>\`
      - \`git blame -L 40,44 file\` → commit → **PR** → ticket
      - README = how to run · runbook = what to do · ADR = why we chose · PR = why this change
      - Chesterton’s fence: find out why before removing
      - Ask the author **with your homework**. Docs vs code? Code and tests win; fix the doc` },
    { title: 'Making a safe change', md: `1. Read, find references, green baseline
      2. Characterisation test if untested
      3. Small commits, each builds and passes
      4. New behaviour behind a flag (default **off**)
      5. New env var: default or loud error; \`.env.example\`, README, **every** environment
      6. Deploy ≠ release. Delete the flag later` },
    { title: 'Compatible vs breaking', md: `| Safe | Breaking |
      |---|---|
      | Add optional field | Rename/remove field |
      | Accept optional input | Require new input |
      | Add route or \`/v5\` | Change meaning of \`/v4\` |
      | Add nullable column | Rename/drop column, \`NOT NULL\` without default |

      Old code, old instances and old apps run **at the same time** as new. Breaking anyway? Expand → migrate → contract.` },
    { title: 'Microservices in the wild', md: `- **Owner**: service catalogue, CODEOWNERS, team channel. Use their **API**, never their DB
      - **Every call**: \`http.Client{Timeout: …}\`, \`NewRequestWithContext\`, service token, \`X-Request-ID\`
      - **Gateway** = front door; **thin proxy** = keys and logging for one provider, no business rules
      - **/v1 … /v4** coexist; **deprecated** = don’t build on it
      - **Shared library** = plumbing, not business logic
      - **Local**: your service and DBs in Compose, fakes or shared dev for the rest` }
  ]
});
