/* Module: go-services — Building Services in Go.  Schema: docs/CONTENT_GUIDE.md.  Check with: node tools/validate.mjs go-services */

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('go-http-server', {
  eli5: 'Go’s standard library can run a real web API on its own: a router reads each incoming request and hands it to the right function, which writes back a status code and a body.',

  cards: [
    { kind: 'concept', title: 'A ticket that says “add an endpoint”',
      body: `Monday morning at Juniper Health (a fictional digital health company). This lands in your queue:

        \`\`\`text
        JH-2142  Add link lookup to short-links
        Type: Story    Service: short-links (Go)
        The admin page needs to show where a short
        link in an appointment SMS points.
        AC:
        - GET /v1/links/{code} returns 200 + JSON
        - unknown code: 404 {"message": "link not found"}
        - other methods on that path: 405
        Tech notes: reuse LinkStore. No new dependencies.
        \`\`\`

        **AC** means *acceptance criteria*: the checks that decide "done". "No new dependencies" means no third-party router. Good news: since **Go 1.22**, the standard library’s \`net/http\` can do all of this on its own. This lesson shows you how.` },

    { kind: 'metaphor', title: 'The restaurant pass',
      body: `Think of a busy restaurant kitchen.

        - The **order slip** is the \`*http.Request\`: what was asked for, by which table, with any special notes (headers).
        - The **head waiter** reading each slip and shouting it to the right station is the **\`ServeMux\`** (the router, often just called "the mux").
        - Each **station chef** who cooks one kind of dish is a **handler**.
        - The **plate on the pass** is the \`http.ResponseWriter\`: the chef puts the dish on it and it goes out.

        Where the metaphor stops: a real kitchen has a few chefs. Go happily runs thousands of "chefs" at once, because each request is served on its own goroutine.` },

    { kind: 'code', title: 'Everything is a Handler',
      body: 'This is (simplified) from the `net/http` package itself. Tap the highlighted lines.',
      code: { lang: 'go', src: `
        // In package net/http:
        type Handler interface {
            ServeHTTP(w ResponseWriter, r *Request)
        }

        // An adapter: turns a plain function into a Handler.
        type HandlerFunc func(ResponseWriter, *Request)

        func (f HandlerFunc) ServeHTTP(w ResponseWriter, r *Request) {
            f(w, r)
        }`,
        notes: {
          2: '`http.Handler` is a one-method interface. **Anything** with a `ServeHTTP` method can answer HTTP requests: a router, a handler, a whole middleware chain.',
          7: '`http.HandlerFunc` is a function *type*. Converting your function to it gives it a `ServeHTTP` method for free.',
          9: 'The method just calls the function. This small trick is why you can register a plain function with `mux.HandleFunc` instead of writing a type for every endpoint.'
        } } },

    { kind: 'code', title: 'Routing with methods and path parameters',
      body: 'Go 1.22 added methods and wildcards to `ServeMux` patterns. Tap the lines.',
      code: { lang: 'go', src: `
        mux := http.NewServeMux()

        mux.HandleFunc("POST /v1/links", h.create)
        mux.HandleFunc("GET /v1/links/{code}", h.get)
        mux.HandleFunc("DELETE /v1/links/{code}", h.delete)
        mux.HandleFunc("GET /static/{path...}", h.static)
        mux.HandleFunc("GET /{$}", h.home)

        // inside h.get:
        code := r.PathValue("code")`,
        notes: {
          3: 'A pattern is `"METHOD /path"`. A request whose path matches but whose method does not gets **405 Method Not Allowed** automatically, with an `Allow` header.',
          4: '`{code}` is a **wildcard**: it matches exactly one path segment, such as `/v1/links/abc123`. A `GET` pattern also answers `HEAD` requests.',
          6: '`{path...}` with three dots matches **the rest of the path**, slashes and all.',
          7: '`{$}` means "exactly this path and nothing after it". Plain `"/"` would match every path nobody else claimed.',
          10: '`r.PathValue("code")` reads the wildcard. It returns `""` if the pattern has no such name.'
        } },
      note: 'When two patterns both match, the more specific one wins. If neither is more specific, registration panics at start-up, so you find out immediately.' },

    { kind: 'sequence', title: 'One request, start to finish',
      body: 'Step through what happens when the admin page calls the new endpoint.',
      actors: ['Admin page', 'http.Server', 'ServeMux', 'h.get'],
      steps: [
        { from: 0, to: 1, label: 'GET /v1/links/k7Qx2', note: 'The browser sends a request. `http.Server` accepted the connection and parsed the request line and headers.' },
        { at: 1, label: 'start a goroutine', note: 'Requests are served concurrently, each on its own goroutine. Your handler must be safe to run many times at once.' },
        { from: 1, to: 2, label: 'ServeHTTP(w, r)', note: 'The server’s `Handler` is the mux. It is a Handler too.' },
        { at: 2, label: 'match "GET /v1/links/{code}"', note: 'The mux compares method and path against every pattern and picks the most specific match.' },
        { from: 2, to: 3, label: 'ServeHTTP(w, r)', note: 'It calls your handler, with `r.PathValue("code")` now returning `"k7Qx2"`.' },
        { from: 3, to: 0, label: '200 {"url": "https://…"}', dashed: true, note: 'Your handler writes headers, a status and a body to `w`. When it returns, the response is finished.' }
      ] },

    { kind: 'compare', title: 'Where the data in a request lives',
      body: 'Each piece of a request has its own accessor. Knowing which to reach for is half of reading handler code.',
      cols: ['Read it with', 'Example'],
      rows: [
        ['Path parameter', '`r.PathValue("code")`', '`/v1/links/{code}`'],
        ['Query string', '`r.URL.Query().Get("page")`', '`?page=2`'],
        ['Header', '`r.Header.Get("Authorization")`', '`Bearer eyJ…`'],
        ['Body', '`json.NewDecoder(r.Body)`', 'JSON sent with POST'],
        ['Cancellation and deadlines', '`r.Context()`', 'client hung up'],
        ['Method', '`r.Method`', '`"GET"`']
      ] },

    { kind: 'code', title: 'Writing the response: order matters',
      body: 'A response is written in three steps, and the order is fixed by HTTP itself: headers, then status line, then body.',
      code: { lang: 'go', src: `
        func (h *LinkHandler) create(w http.ResponseWriter, r *http.Request) {
            // ... decode and save the link ...
            w.Header().Set("Content-Type", "application/json")
            w.Header().Set("Location", "/v1/links/"+link.Code)
            w.WriteHeader(http.StatusCreated)
            json.NewEncoder(w).Encode(link)
        }`,
        notes: {
          3: 'Set headers **first**. Once the status has been written, changes to `w.Header()` are ignored.',
          5: '`WriteHeader` sends the status line. Use the named constants (`http.StatusCreated` is 201) so readers do not have to remember numbers.',
          6: 'Writing the body. If you call `Write` without `WriteHeader`, Go sends **200 OK** for you. Calling `WriteHeader` a second time does nothing except log "superfluous response.WriteHeader call".'
        } } },

    { kind: 'code', title: 'Handler structs: dependencies come in through the front door',
      body: 'Real handlers need a store, a logger, maybe a clock. Put them on a struct and make the handlers methods.',
      code: { lang: 'go', src: `
        type LinkHandler struct {
            store  LinkStore     // an interface
            logger *slog.Logger
        }

        func NewLinkHandler(s LinkStore, l *slog.Logger) *LinkHandler {
            return &LinkHandler{store: s, logger: l}
        }

        func (h *LinkHandler) Register(mux *http.ServeMux) {
            mux.HandleFunc("GET /v1/links/{code}", h.get)
            mux.HandleFunc("POST /v1/links", h.create)
        }

        // in main.go
        h := NewLinkHandler(pgStore, logger)
        h.Register(mux)`,
        notes: {
          2: '`LinkStore` is an interface, so a test can pass a fake in-memory store and production can pass a PostgreSQL one.',
          11: '`h.get` is a **method value**: a function already bound to this `h`. It has the right shape for `HandleFunc`.',
          16: 'All wiring happens once, in `main`. This is dependency injection without any framework: you just pass things in.'
        } } },

    { kind: 'pitfall', title: 'The missing return',
      body: `The most common bug in Go handlers is forgetting that writing an error does **not** stop the function:

        \`\`\`go
        if link == nil {
            http.Error(w, "link not found", http.StatusNotFound)
        }
        json.NewEncoder(w).Encode(link) // still runs!
        \`\`\`

        The client gets a 404 *and* a body saying \`null\`, and the logs fill with "superfluous response.WriteHeader call". Every error branch in a handler ends with \`return\`.

        The second classic: keeping the database or a map in a **global variable**. It works until a test needs a fake, or two tests run at once. Put dependencies on the handler struct instead.` },

    { kind: 'tip', title: 'What to search for',
      body: `When you are stuck on a handler at work, these searches find good answers fast:

        - \`go 1.22 servemux method path wildcard\`
        - \`go http.Request PathValue\`
        - \`go http.ResponseWriter WriteHeader superfluous\`
        - \`go http handler struct dependency injection\`
        - \`go http.Server ReadHeaderTimeout\`

        Read the **\`net/http\` package docs on pkg.go.dev**, especially the \`ServeMux\` section on patterns and precedence. Then practise: **\`exercises/10-json-handler\`** in your \`go-practice\` folder, and the **\`url-shortener\`** project, which is this very ticket.` }
  ],

  activities: [
    { type: 'mcq', after: 2, q: 'Your teammate has written `type Router struct{ … }`. What does it need so you can pass it to `http.Server` as the `Handler`?',
      options: ['A method `ServeHTTP(http.ResponseWriter, *http.Request)`', 'To embed `http.ServeMux` inside the struct', 'A method `Handle(path string)` that returns an error', 'To be registered with `http.HandlerFunc` first'],
      answer: 0,
      why: [null, 'Embedding would work by accident, but it is not required. Any type with the one method qualifies.', 'That is not the interface. `http.Handler` has exactly one method, `ServeHTTP`.', '`HandlerFunc` is for turning *functions* into handlers. A struct with the right method already is one.'],
      explain: '`http.Handler` is a one-method interface. In Go, a type satisfies an interface just by having the methods, so anything with `ServeHTTP(w, r)` is a handler.' },

    { type: 'cloze', after: 3, code: true, prompt: 'Complete the routes for the ticket: look up a link by its code.',
      text: `
        mux.HandleFunc("{{GET}} /v1/links/{code}", h.get)

        func (h *LinkHandler) get(w http.ResponseWriter, r *http.Request) {
            code := r.{{PathValue}}("code")
            // ...
        }`,
      distractors: ['FETCH', 'URL.Query', 'Param', 'Vars'],
      explain: 'Go 1.22 patterns start with the method, and `{code}` captures one path segment. `r.PathValue` reads it back. `URL.Query` reads `?key=value` pairs instead.' },

    { type: 'short', after: 3, q: 'Your mux has only `"GET /v1/links/{code}"`. Someone sends `PUT /v1/links/abc`. Which status code does `ServeMux` reply with?', accept: ['405', '405 Method Not Allowed'], hint: 'The path exists; the verb is wrong.',
      explain: 'The path matched a pattern but the method did not, so the mux sends **405 Method Not Allowed** with an `Allow: GET, HEAD` header. A path that matches nothing gets 404.' },

    { type: 'bucket', prompt: 'A request arrives at `POST /v1/links?dryRun=true` with a JSON body and a bearer token. Where would you read each piece?', buckets: ['`r.PathValue`', '`r.URL.Query()`', '`r.Header`', '`r.Body`'],
      items: [['The `{code}` in `/v1/links/{code}`', 0], ['`dryRun=true`', 1], ['`Authorization: Bearer eyJ…`', 2], ['`{"url": "https://…"}`', 3], ['`?page=3&limit=20`', 1], ['`Content-Type: application/json`', 2], ['The `{id}` in `/v1/patients/{id}`', 0]],
      explain: 'Path parameters identify *which* resource, the query string carries options, headers carry metadata such as credentials and formats, and the body carries the data itself.' },

    { type: 'order', prompt: 'Put these lines of a handler in the order they must run to send a `201 Created` with JSON.',
      items: ['`w.Header().Set("Content-Type", "application/json")`', '`w.WriteHeader(http.StatusCreated)`', '`json.NewEncoder(w).Encode(link)`', '`return`'],
      explain: 'Headers must be set before the status is written, because `WriteHeader` sends them. The body comes last. Changing headers after `WriteHeader` silently does nothing.' },

    { type: 'spot', prompt: 'QA says an unknown code returns 404 but the body is `null` and the logs complain. Tap the line that causes it.',
      code: { lang: 'go', src: `
        func (h *LinkHandler) get(w http.ResponseWriter, r *http.Request) {
            link, err := h.store.Get(r.Context(), r.PathValue("code"))
            if errors.Is(err, ErrNotFound) {
                writeError(w, http.StatusNotFound, "link not found")
            }
            if err != nil && !errors.Is(err, ErrNotFound) {
                writeError(w, http.StatusInternalServerError, "internal")
                return
            }
            writeJSON(w, http.StatusOK, link)
        }` },
      lines: [4],
      explain: 'After writing the 404 there is no `return`, so the function carries on and writes a 200 with a `nil` link. The second status is ignored ("superfluous WriteHeader") but the `null` body still goes out. Every error branch ends with `return`.' },

    { type: 'ab', q: 'Both handlers look up a patient. Which design will be easier to test and change?',
      a: { lang: 'go', label: 'Global database', src: `
        var db *sql.DB // set in main

        func getPatient(w http.ResponseWriter, r *http.Request) {
            row := db.QueryRowContext(r.Context(), q, r.PathValue("id"))
            // ...
        }` },
      b: { lang: 'go', label: 'Handler struct', src: `
        type PatientHandler struct {
            patients PatientStore
        }

        func (h *PatientHandler) get(w http.ResponseWriter, r *http.Request) {
            p, err := h.patients.Get(r.Context(), r.PathValue("id"))
            // ...
        }` },
      answer: 'b',
      explain: 'The handler struct receives its store from outside, through an interface, so a test can pass a fake and two tests can run side by side. The global needs a real database and is shared by everything in the package.' },

    { type: 'tf', statement: 'Because each request runs on its own goroutine, a `map` stored on the handler struct and written to by handlers needs a mutex (or another way to synchronise).', answer: true,
      explain: 'Handlers run concurrently. Two requests writing the same map at once is a data race, and Go can crash with "concurrent map writes". Guard it with a `sync.Mutex`, or keep state in a database.' },

    { type: 'scenario', title: 'Ticket JH-2142: the link lookup', intro: 'You have picked up **JH-2142** from the start of the lesson: add `GET /v1/links/{code}` to the `short-links` service. The tech note says *no new dependencies*.',
      meters: { 'code quality': 60, 'review speed': 60 },
      steps: [
        { text: 'The service already uses `http.NewServeMux()`. How do you add the route?',
          choices: [
            { label: '`mux.HandleFunc("GET /v1/links/{code}", h.get)` and read `r.PathValue("code")`', score: 2, effects: { 'code quality': 15, 'review speed': 10 }, feedback: 'Exactly what Go 1.22 patterns are for. The mux handles the method check (405) and extracts the code for you.' },
            { label: 'Register `"/v1/links/"` and cut the code out with `strings.TrimPrefix`', score: 1, effects: { 'code quality': -5 }, feedback: 'This is how it was done before Go 1.22, so you will see it in older code. It works, but you must check the method yourself and handle odd paths like `/v1/links/a/b`.' },
            { label: 'Add a popular third-party router, since it has nicer syntax', score: 0, effects: { 'review speed': -25 }, feedback: 'The ticket says no new dependencies, and the reviewer points that out. Reading the tech notes *before* coding saves a round trip.' }
          ] },
        { text: 'Your handler needs the existing `LinkStore`. Where should it come from?',
          choices: [
            { label: 'A field on `LinkHandler`, passed in by `NewLinkHandler` in `main`', score: 2, effects: { 'code quality': 15 }, feedback: 'Dependencies arrive from outside. Your unit test can now pass a fake store that returns "not found" on demand.' },
            { label: 'A package-level `var store LinkStore` set during start-up', score: 1, effects: { 'code quality': -10 }, feedback: 'It works, but every test in the package now shares one store, and nothing in the handler’s signature tells you it needs one.' },
            { label: 'Open a new database connection inside the handler on each request', score: 0, effects: { 'code quality': -25 }, feedback: 'Opening a connection per request is slow and can exhaust the database’s connection limit under load. Connections are shared through a pool, created once in `main` (a later lesson).' }
          ] },
        { text: 'A reviewer comments: *"What happens on line 14 when the store returns ErrNotFound?"* You look, and there is no `return` after writing the 404. What now?',
          choices: [
            { label: 'Add the `return`, and add a test case for an unknown code that checks status and body', score: 2, effects: { 'code quality': 15, 'review speed': 10 }, feedback: 'Fix it and pin it with a test, so it cannot come back. A table-driven test with `httptest.NewRecorder` makes this a three-line case.' },
            { label: 'Add the `return` and reply "good catch, fixed"', score: 1, effects: { 'review speed': 5 }, feedback: 'Fixed, but nothing stops the same bug returning in a later change. A test case is cheap.' },
            { label: 'Reply that it still returns 404 so it is fine', score: 0, effects: { 'code quality': -20, 'review speed': -15 }, feedback: 'The status is right but the body is `null` and the logs fill with warnings. The acceptance criteria say the body must be `{"message": "link not found"}`.' }
          ] }
      ],
      outro: 'Read the tech notes first, let the mux do the routing, inject dependencies through a struct, and end every error branch with `return`.' }
  ],

  flashcards: [
    { q: 'What is `http.Handler`?', a: 'A one-method interface: `ServeHTTP(http.ResponseWriter, *http.Request)`. Routers, handlers and middleware chains all implement it.' },
    { q: 'What does `http.HandlerFunc` do?', a: 'It is a function type with a `ServeHTTP` method, so an ordinary function with the right signature can be used as a Handler.' },
    { q: 'How do you register a route for `GET` requests to `/v1/links/{code}` and read the code?', a: '`mux.HandleFunc("GET /v1/links/{code}", h.get)`, then `r.PathValue("code")` inside the handler (Go 1.22+).' },
    { q: 'In what order must a handler write its response?', a: 'Headers (`w.Header().Set`), then the status (`w.WriteHeader`), then the body (`w.Write` or an encoder). Without `WriteHeader`, the first write sends 200.' },
    { q: 'Why put handlers on a struct?', a: 'Its fields hold the dependencies (stores, loggers, clocks) passed in from `main`, so tests can pass fakes and nothing relies on globals.' },
    { q: 'What does ServeMux do when the path matches but the method does not?', a: 'It replies 405 Method Not Allowed with an `Allow` header listing the methods that would work.' }
  ],

  glossary: [
    { term: 'http.Handler', def: 'Go’s interface for anything that can answer an HTTP request: one method, `ServeHTTP(w, r)`.', like: 'A station in a kitchen: give it an order slip and it plates up a dish.', aka: ['Handler interface (Go)', 'ServeHTTP'] },
    { term: 'http.HandlerFunc', def: 'A function type in `net/http` that turns an ordinary function with the right signature into an `http.Handler`.', like: 'A clip-on badge that lets a visitor through the staff door.', aka: ['HandlerFunc'] },
    { term: 'ServeMux', def: 'The request router in Go’s standard library. It matches each request’s method and path against registered patterns and calls the matching handler.', like: 'The head waiter who reads each order slip and calls it to the right station.', aka: ['mux', 'http.ServeMux', 'request multiplexer'] },
    { term: 'Route pattern (Go)', def: 'The string you register with a ServeMux, such as `"GET /v1/links/{code}"`: an optional method, then a path that may contain wildcards.', aka: ['ServeMux pattern'] },
    { term: 'Path parameter', def: 'A part of the URL path that names a specific resource, such as the `abc123` in `/v1/links/abc123`. In Go 1.22+ it is read with `r.PathValue`.', like: 'The flat number in an address.', aka: ['path wildcard', 'path variable', 'PathValue'] },
    { term: 'http.ResponseWriter', def: 'The value a handler writes its reply to: headers via `Header()`, the status via `WriteHeader`, and the body via `Write`.', like: 'The plate on the pass: whatever you put on it goes out to the table.', aka: ['ResponseWriter'] },
    { term: 'Handler struct', def: 'A Go struct whose fields hold a handler’s dependencies and whose methods are the HTTP handlers, so dependencies are injected rather than global.', like: 'A chef’s station stocked by the kitchen manager before service starts.' }
  ],

  takeaways: [
    '`http.Handler` is one method, `ServeHTTP`. Routers, handlers and middleware all speak it.',
    'Go 1.22 patterns: `"GET /v1/links/{code}"` plus `r.PathValue("code")`. Wrong method means an automatic 405.',
    'Write headers, then status, then body, and `return` after every error.',
    'Hang handlers off a struct whose fields are their dependencies. No globals.'
  ],

  links: [
    { label: 'net/http package documentation', url: 'https://pkg.go.dev/net/http' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('go-json', {
  eli5: 'An API must read the JSON people send it carefully: refuse anything too big, misspelt or malformed, check the values make sense, and always answer errors in the same predictable shape.',

  cards: [
    { kind: 'concept', title: 'The typo that booked the wrong time',
      body: `A message in the team Slack channel:

        \`\`\`text
        #appointments-api  09:12
        Support: Larkspur Pharmacy say 40 bookings
        this week came through with no reminder SMS.
        Their payload looks fine to them?
          {"patient_id": "p_81c", "startsAt": "…",
           "send_reminder": true}
        \`\`\`

        Your API expects \`starts_at\`, not \`startsAt\`. Go’s JSON decoder, by default, **silently ignores fields it does not recognise**. So the time was left at its zero value, a later check quietly skipped the reminder, and everyone got a \`201 Created\`.

        Nobody wrote a bug, exactly. The API just was not strict enough about what it accepted. This lesson is about reading JSON *safely*.` },

    { kind: 'metaphor', title: 'The customs desk',
      body: `Picture the customs desk at an airport.

        1. **Weigh the bag.** Over the limit? Refused before anyone opens it.
        2. **Check the declaration form.** Every item must be on the official list. Something undeclared? Stopped.
        3. **Inspect the contents.** The paperwork is fine, but is that really a 200-year-old violin? Values get checked against the rules.
        4. **Give a clear reason** when you refuse, using the same form every time, so travellers know what to fix.

        That is a well-built JSON endpoint: a size limit, a strict decoder, validation, and consistent error replies. Skip the first desk and someone wheels in a 2 GB "bag".` },

    { kind: 'code', title: 'Struct tags: the JSON names of your fields',
      body: 'The text in backticks after each field is a **struct tag**. `encoding/json` reads it to map JSON keys to fields.',
      code: { lang: 'go', src: `
        type Appointment struct {
            ID        string    \`json:"id"\`
            PatientID string    \`json:"patient_id"\`
            StartsAt  time.Time \`json:"starts_at"\`
            Notes     string    \`json:"notes,omitempty"\`
            Minutes   int       \`json:"minutes"\`
            internal  string    // never encoded or decoded
            AuditLog  []string  \`json:"-"\`
        }`,
        notes: {
          3: 'Go fields are \`CamelCase\`; the JSON key is whatever the tag says. Without a tag the key would be \`PatientID\`.',
          4: 'A \`time.Time\` is written and read as an **RFC 3339** string, like \`"2025-03-01T09:30:00Z"\`.',
          5: '\`omitempty\` leaves the key out of the *output* when the value is empty (\`""\`, \`0\`, \`false\`, nil).',
          7: 'Lower-case (unexported) fields are **invisible** to `encoding/json`. A tag here would be ignored. A classic "why is it always empty?" bug.',
          8: '\`json:"-"\` means "never include this field", even though it is exported.'
        } } },

    { kind: 'steps', title: 'The safe decoding pipeline',
      body: 'Every endpoint that accepts a body does the same five things, in this order.',
      steps: [
        { title: 'Limit the size', body: 'Wrap the body in `http.MaxBytesReader`, so a huge or endless upload fails instead of eating your memory.' },
        { title: 'Decode strictly', body: 'Use `json.NewDecoder` with `DisallowUnknownFields()`, so a misspelt key is an error, not a silent no-op.' },
        { title: 'Turn decode errors into a helpful 400', body: 'Bad syntax, a string where a number should be, an unknown field: say which, so the caller can fix it.' },
        { title: 'Validate the values', body: 'Required fields present? Dates in the future? Numbers in range? This is your business rules, not JSON’s.' },
        { title: 'Only then do the work', body: 'Save, call other services, reply. By now you trust the input.' }
      ] },

    { kind: 'code', title: 'A decode helper you will see in many Go services',
      body: 'Most teams write this once and call it from every handler. Tap the lines.',
      code: { lang: 'go', src: `
        func decodeJSON(w http.ResponseWriter, r *http.Request, dst any) error {
            r.Body = http.MaxBytesReader(w, r.Body, 1<<20) // 1 MiB
            dec := json.NewDecoder(r.Body)
            dec.DisallowUnknownFields()

            err := dec.Decode(dst)
            var syntaxErr *json.SyntaxError
            var typeErr *json.UnmarshalTypeError
            var maxErr *http.MaxBytesError
            switch {
            case err == nil:
                return nil
            case errors.As(err, &syntaxErr):
                return fmt.Errorf("malformed JSON at byte %d", syntaxErr.Offset)
            case errors.As(err, &typeErr):
                return fmt.Errorf("field %q has the wrong type", typeErr.Field)
            case errors.Is(err, io.EOF):
                return errors.New("request body is empty")
            case errors.As(err, &maxErr):
                return errors.New("request body is too large")
            default: // e.g. json: unknown field "startsAt"
                return err
            }
        }`,
        notes: {
          2: '`1<<20` is 1,048,576 bytes (1 MiB). Reading past it returns an `*http.MaxBytesError`. Pick a limit that fits the endpoint.',
          4: 'Now `{"startsAt": …}` fails with `json: unknown field "startsAt"` instead of being ignored.',
          13: '`errors.As` checks whether the error is (or wraps) a particular **type**, and fills in the variable so you can read its details.',
          21: 'There is no special error type for unknown fields, so the message from the decoder is passed through. It already names the field.'
        } },
      note: 'Every error this returns is the *client’s* mistake, so the handler replies `400 Bad Request` with the message.' },

    { kind: 'code', title: 'One shape for every error',
      body: 'Clients should never have to guess what an error looks like. Two tiny helpers make every response consistent.',
      code: { lang: 'go', src: `
        type errorBody struct {
            Message string            \`json:"message"\`
            Fields  map[string]string \`json:"fields,omitempty"\`
        }

        func writeJSON(w http.ResponseWriter, status int, v any) {
            w.Header().Set("Content-Type", "application/json")
            w.WriteHeader(status)
            if err := json.NewEncoder(w).Encode(v); err != nil {
                slog.Error("encode response", "err", err)
            }
        }

        func writeError(w http.ResponseWriter, status int, msg string) {
            writeJSON(w, status, errorBody{Message: msg})
        }`,
        notes: {
          2: 'Every error body has a `message`. Many teams agree on this shape in a design doc; some use a standard such as RFC 9457 "problem details". The point is: **one** shape.',
          3: 'Optional per-field problems for validation errors. `omitempty` hides it when there are none.',
          9: 'By now the status is already sent, so all we can do with an encoding error is log it.'
        } } },

    { kind: 'code', title: 'Validation: readable, but is it sensible?',
      body: 'Decoding proves the JSON has the right *shape*. Validation checks the *values* against your rules.',
      code: { lang: 'go', src: `
        func (a createAppointment) validate(now time.Time) map[string]string {
            errs := map[string]string{}
            if a.PatientID == "" {
                errs["patient_id"] = "is required"
            }
            if !a.StartsAt.After(now) {
                errs["starts_at"] = "must be in the future"
            }
            if a.Minutes < 5 || a.Minutes > 120 {
                errs["minutes"] = "must be between 5 and 120"
            }
            return errs
        }

        // in the handler:
        if errs := req.validate(h.now()); len(errs) > 0 {
            writeJSON(w, http.StatusUnprocessableEntity,
                errorBody{Message: "validation failed", Fields: errs})
            return
        }`,
        notes: {
          1: 'Passing `now` in (instead of calling `time.Now()` inside) makes the rule testable: a test can freeze time.',
          6: 'A missing `starts_at` decodes to the **zero time** (year 1), which is not after now, so this also catches "forgot the field".',
          16: 'Report **all** the problems at once, keyed by field name, so a form can highlight every bad box in one go.',
          17: '`http.StatusUnprocessableEntity` is 422. More on 400 vs 422 on the next card.'
        } } },

    { kind: 'compare', title: 'Which status code for which mistake?',
      body: 'The status code is the first thing a client, a dashboard or an alert reads. Make it honest.',
      cols: ['Code', 'When'],
      rows: [
        ['Unreadable', '`400 Bad Request`', 'Bad JSON, wrong type, unknown field, empty body'],
        ['Too big', '`413 Content Too Large`', 'Body over the limit (some teams just use 400)'],
        ['Readable but invalid', '`422 Unprocessable Content`', 'Values break the rules (some teams use 400)'],
        ['Clashes with current state', '`409 Conflict`', 'That short code is taken; that slot is booked'],
        ['Created', '`201 Created`', 'With a `Location` header and the new resource'],
        ['Our fault', '`500 Internal Server Error`', 'Generic message to the client, details in logs']
      ],
      note: 'Experts genuinely disagree about 400 vs 422 for validation. Neither is wrong. Follow your team’s convention and be consistent.' },

    { kind: 'pitfall', title: 'Time and number traps',
      body: `**Times.** \`time.Time\` only decodes RFC 3339: \`"2025-03-01T09:30:00Z"\` works, \`"2025-03-01 09:30"\` is a 400. Always send a zone (\`Z\` or \`+01:00\`); store and compare in UTC.

        **Big numbers.** Decode into \`any\` or \`map[string]any\` and every number becomes a \`float64\`, which holds integers exactly only up to 2⁵³ (about 9 × 10¹⁵). Larger IDs silently change. Decode into typed structs, or send big IDs as **strings**. JavaScript clients have the same limit.

        **Money.** Never \`float64\`. Use whole pence or cents (\`int64\`).

        **Missing vs zero.** With \`Minutes int\`, "sent 0" and "not sent" look identical. Use \`*int\` when the difference matters, for example in a PATCH.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`go json DisallowUnknownFields\`
        - \`go http.MaxBytesReader request body limit\`
        - \`go json.UnmarshalTypeError errors.As\`
        - \`go struct tag omitempty pointer zero value\`
        - \`go json time.Time RFC3339 format\`
        - \`http 400 vs 422 validation error\`

        Read the **\`encoding/json\` package docs on pkg.go.dev** (the \`Marshal\` section explains every tag option) and the \`time\` package docs for layouts. Practise in **\`exercises/10-json-handler\`**, then the create endpoint in the **\`url-shortener\`** project.` }
  ],

  activities: [
    { type: 'cloze', after: 2, code: true, prompt: 'The profile endpoint returns `{"display_name": "Sam", "nickname": "S"}`, leaves `nickname` out when it is empty, and must never send the password hash. Complete the struct.',
      text: `
        type Profile struct {
            DisplayName  string \`json:"{{display_name}}"\`
            Nickname     string \`json:"nickname{{,omitempty}}"\`
            PasswordHash string \`json:"{{-}}"\`
        }`,
      distractors: ['DisplayName', ',required', 'password_hash', ',string'],
      explain: 'The tag holds the JSON key. `omitempty` drops an empty value from the output. `json:"-"` means "never encode or decode this field", which is what you want for secrets.' },

    { type: 'tf', after: 2, statement: 'A struct field `patientID string`, tagged `json:"patient_id"`, will be filled in when you decode `{"patient_id": "p_81c"}`.', answer: false,
      explain: '`patientID` starts with a lower-case letter, so it is unexported and `encoding/json` cannot see it. The tag is ignored and the field stays empty. Rename it `PatientID`.' },

    { type: 'order', after: 3, prompt: 'Put the steps of a safe JSON endpoint in order.',
      items: ['Wrap the body in `http.MaxBytesReader`', 'Decode with `DisallowUnknownFields`', 'Reply 400 with a helpful message on a decode error', 'Validate the values against business rules', 'Save it and reply `201 Created`'],
      explain: 'Limit before reading, decode before validating (you cannot check values you have not read), and only act once the input is trusted.' },

    { type: 'bucket', prompt: 'Sort each request to `POST /v1/links` by the status code it deserves.', buckets: ['400 Bad Request', '422 Unprocessable Content', '409 Conflict', '500 Internal Server Error'],
      items: [['`{"url": "https://x.example"` (missing closing brace)', 0], ['`{"url": 42}`', 0], ['`{"url": "https://x.example", "colour": "red"}` with unknown fields disallowed', 0], ['`{"url": "not a url"}`', 1], ['`{"url": "https://x.example", "expires_in": -5}`', 1], ['Custom code `"spring"` is already taken', 2], ['The database is down', 3]],
      explain: 'Unreadable or wrongly shaped JSON is a 400. Well-formed JSON whose values break the rules is a 422 (if your team uses 422). A clash with existing data is a 409. Anything that is our fault is a 500.' },

    { type: 'mcq', q: 'Which `starts_at` value will decode into a `time.Time` field without an error?',
      options: ['`"2025-03-01T09:30:00Z"`', '`"2025-03-01 09:30"`', '`"01/03/2025 09:30"`', '`1740821400`'],
      answer: 0,
      why: [null, 'Close, but RFC 3339 needs the `T` between date and time, and a time zone.', 'Day/month order is ambiguous and is not RFC 3339.', 'A Unix timestamp is a number. `time.Time` expects a string.'],
      explain: '`time.Time` uses RFC 3339 for JSON: date, `T`, time, then a zone such as `Z` (UTC) or `+01:00`. Anything else is a decode error, which your helper turns into a 400.' },

    { type: 'estimate', q: 'Decoding into `map[string]any` turns numbers into `float64`. Roughly what is the largest whole number a `float64` can hold exactly, so every integer up to it is safe?', answer: 9007199254740992, unit: 'integers', tolerance: 10, min: 1000000, max: 1e20,
      explain: 'It is 2⁵³, about 9 × 10¹⁵. Past that, neighbouring integers collapse together, so a large numeric ID can silently change by one. Decode into typed structs or send big IDs as strings.' },

    { type: 'spot', prompt: 'A security reviewer flags one line in this handler. Which?',
      code: { lang: 'go', src: `
        func (h *LinkHandler) create(w http.ResponseWriter, r *http.Request) {
            var req createLink
            if err := decodeJSON(w, r, &req); err != nil {
                writeError(w, http.StatusBadRequest, err.Error())
                return
            }
            link, err := h.store.Create(r.Context(), req.URL)
            if err != nil {
                writeError(w, http.StatusInternalServerError, err.Error())
                return
            }
            writeJSON(w, http.StatusCreated, link)
        }` },
      lines: [9],
      explain: 'The store error might say something like `pq: duplicate key value violates unique constraint "links_code_key"`, leaking table names and internals. For a 500, log the details and send a generic message such as "internal error". Returning decode errors (line 4) is fine: they describe the client’s own input.' },

    { type: 'ab', q: 'A mobile developer has to handle errors from your API. Which approach helps them more?',
      a: { lang: 'go', label: 'Mixed', src: `
        http.Error(w, "bad request", 400)
        // elsewhere:
        w.WriteHeader(404)
        // elsewhere:
        fmt.Fprintf(w, "error: %v", err)` },
      b: { lang: 'go', label: 'One helper', src: `
        writeError(w, http.StatusBadRequest,
            "field \\"url\\" has the wrong type")
        // elsewhere:
        writeError(w, http.StatusNotFound,
            "link not found")` },
      answer: 'b',
      explain: 'With one helper, every error is JSON with a `message`, so the app can parse it the same way every time and show something useful. The mixed version returns plain text, an empty body, or a 200 with an error string, depending on which handler you hit.' },

    { type: 'scenario', title: 'Larkspur’s missing reminders', intro: 'Back to the Slack thread from the start. Larkspur Pharmacy (a partner) sends `startsAt` instead of `starts_at`, and 40 appointments were booked without a reminder.',
      meters: { 'partner trust': 55, 'data quality': 40 },
      steps: [
        { text: 'First, the immediate problem. What do you do today?',
          choices: [
            { label: 'Find the affected bookings in the logs and database, and tell support exactly which ones need a manual reminder', score: 2, effects: { 'partner trust': 15, 'data quality': 10 }, feedback: 'Patients come first. You give support a precise list, and you now understand the blast radius before changing any code.' },
            { label: 'Ask Larkspur to fix their field name and leave it there', score: 1, effects: { 'partner trust': -5 }, feedback: 'Their mistake, true, but 40 patients still have no reminder and the next partner will make the same typo.' },
            { label: 'Rename your API field to `startsAt` to match them', score: 0, effects: { 'partner trust': -10, 'data quality': -15 }, feedback: 'Now every other client that correctly sends `starts_at` breaks. Never change a public contract to fit one caller.' }
          ] },
        { text: 'You want the decoder to reject unknown fields. Your tech lead asks: "Could that break other partners who send extra fields today?"',
          choices: [
            { label: 'Log unknown fields for a week first, contact anyone affected, then switch on `DisallowUnknownFields`', score: 2, effects: { 'partner trust': 15, 'data quality': 20 }, feedback: 'A careful rollout. Turning strictness on is a behaviour change for existing callers, so measure first and give notice.' },
            { label: 'Switch it on today; strictness is always right', score: 1, effects: { 'data quality': 20, 'partner trust': -20 }, feedback: 'Strictness is right for new APIs, but flipping it on an established one can break a partner who has been sending a harmless extra field for years.' },
            { label: 'Leave the decoder alone and document the field name better', score: 0, effects: { 'data quality': -10 }, feedback: 'Documentation helps, but nothing stops the same silent failure next time.' }
          ] },
        { text: 'Last: a missing `starts_at` decoded to the zero time and nothing complained. What else do you add?',
          choices: [
            { label: 'A validation rule that `starts_at` must be in the future, returned as a field error', score: 2, effects: { 'data quality': 20 }, feedback: 'The zero time (year 1) fails that check, so "missing" and "in the past" are both caught, with a message naming the field.' },
            { label: 'Default a missing time to "now plus one day"', score: 0, effects: { 'data quality': -20 }, feedback: 'Guessing hides the error and books patients at times nobody chose. Reject and explain instead.' },
            { label: 'Change `StartsAt` to a string and parse it later', score: 1, effects: { 'data quality': -5 }, feedback: 'It moves the problem rather than solving it. You still need a rule that says the value is required and sensible.' }
          ] }
      ],
      outro: 'Strict decoding catches the shape; validation catches the meaning; and changes to what an API accepts deserve a careful rollout.' }
  ],

  flashcards: [
    { q: 'What do struct tags like `json:"starts_at,omitempty"` do?', a: 'They tell `encoding/json` the JSON key for a field (`starts_at`) and options such as `omitempty` (leave it out of output when empty).' },
    { q: 'How do you stop a huge request body using all your memory?', a: 'Wrap it: `r.Body = http.MaxBytesReader(w, r.Body, limit)`. Reading past the limit returns an error.' },
    { q: 'What does `DisallowUnknownFields` change?', a: 'The decoder returns an error for JSON keys that match no struct field, instead of silently ignoring them.' },
    { q: 'Why can large numeric IDs change when decoded into `any`?', a: 'They become `float64`, which only holds integers exactly up to 2⁵³. Use typed fields or send big IDs as strings.' },
    { q: '400 vs 422?', a: '400: the body could not be read (bad JSON, wrong types). 422: it was readable but the values break the rules. Some teams use 400 for both; be consistent.' },
    { q: 'What should a 500 response body contain?', a: 'A generic message such as "internal error". The real details go in the logs, not to the client.' }
  ],

  glossary: [
    { term: 'Struct tag', def: 'A string after a Go struct field, in backticks, that libraries read for instructions, such as `json:"patient_id"` naming the JSON key.', like: 'A luggage label telling the handlers where the bag goes.', aka: ['field tag', 'json tag'] },
    { term: 'encoding/json', def: 'Go’s standard-library package for turning Go values into JSON (`Marshal`, `Encoder`) and back (`Unmarshal`, `Decoder`).', aka: ['json.Marshal', 'json.Unmarshal', 'json.Decoder'] },
    { term: 'omitempty', def: 'A JSON struct tag option that leaves a field out of the encoded output when its value is empty: `""`, `0`, `false`, nil or an empty slice or map.' },
    { term: 'http.MaxBytesReader', def: 'A wrapper from `net/http` that caps how many bytes can be read from a request body, returning an error past the limit.', like: 'A baggage scale at check-in.', aka: ['MaxBytesReader', 'body size limit'] },
    { term: 'DisallowUnknownFields', def: 'An option on `json.Decoder` that makes decoding fail when the JSON contains a key with no matching struct field.', like: 'A customs officer who stops anything not on the declaration form.' },
    { term: '422 Unprocessable Content', def: 'An HTTP status meaning the request was readable but its values could not be accepted. Go calls it `http.StatusUnprocessableEntity`, its older name.', aka: ['422', 'Unprocessable Entity'] },
    { term: 'Error response body', def: 'The agreed JSON shape an API uses for every error, for example `{"message": "link not found"}`, so clients can handle all errors the same way.', like: 'A standard returns slip that every shop in a chain uses.', aka: ['error envelope', 'error shape'] },
    { term: 'RFC 3339', def: 'The internet standard date-time format, a strict profile of ISO 8601, such as `2025-03-01T09:30:00Z`. Go uses it for `time.Time` in JSON.', aka: ['RFC3339', 'time.RFC3339'] }
  ],

  takeaways: [
    'Limit the body, decode strictly, validate the values, then act.',
    'Tags name the JSON keys; only exported (capitalised) fields are seen.',
    'Every error is JSON with a `message`. Client mistakes get a helpful 4xx; our mistakes get a generic 500.',
    'Times are RFC 3339 with a zone; money is integer pence; big IDs travel as strings.'
  ],

  links: [
    { label: 'encoding/json package documentation', url: 'https://pkg.go.dev/encoding/json' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('go-middleware', {
  eli5: 'Middleware is code that wraps every request on its way in and out, so jobs like logging, tagging requests with an ID, catching crashes and checking who is calling are written once instead of in every handler.',

  cards: [
    { kind: 'concept', title: 'Support cannot find the request',
      body: `A ticket from the support team:

        \`\`\`text
        JH-2310  Can't trace customer errors in orders-api
        Type: Chore    Priority: High
        Customers report "Something went wrong" with a
        time. We search the logs and find hundreds of
        lines from that minute with no way to tell which
        belong to them.
        AC:
        - every response has an X-Request-ID header
        - every log line includes request_id
        - the app shows the ID on its error screen
        \`\`\`

        You could add an ID and a log line to all 40 handlers. Or you could write it **once** and wrap it around all of them. That wrapper is called **middleware**, and it is how Go services handle anything that applies to *every* request.` },

    { kind: 'metaphor', title: 'Wrapping a parcel',
      body: `Imagine a parcel that passes through several pairs of hands on its way to the recipient, and the reply comes back through the same hands in reverse.

        - The first person **stamps a tracking number** on it.
        - The second **writes it in the ledger**: what, when, and later how it went.
        - The third stands by with a **first-aid kit** in case anything inside goes bang.
        - The fourth **checks ID** before it reaches the recipient.

        Each person can act *before* passing it on, *after* the reply comes back, or *instead* (refusing it). None of them needs to know what is in the parcel. That is middleware: layers wrapped around your handler.` },

    { kind: 'code', title: 'The shape: a function that wraps a Handler',
      body: 'Go middleware is just `func(http.Handler) http.Handler`. Tap the lines.',
      code: { lang: 'go', src: `
        func Timing(next http.Handler) http.Handler {
            return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
                start := time.Now()            // before
                next.ServeHTTP(w, r)           // the rest of the chain
                elapsed := time.Since(start)   // after
                slog.Info("timing", "path", r.URL.Path, "elapsed", elapsed)
            })
        }

        // wrapping:
        handler := Timing(mux)
        srv := &http.Server{Addr: ":8080", Handler: handler}`,
        notes: {
          1: 'It takes the **next** handler and returns a new handler. Because both sides are `http.Handler`, middleware can wrap a mux, a single handler, or other middleware.',
          2: 'The returned handler is a closure: it remembers `next`.',
          4: 'Calling `next.ServeHTTP` passes the request on. **Not** calling it means the request stops here, which is how auth middleware refuses requests.',
          5: 'Code after `next` runs once the inner handlers have finished: the perfect place to log the outcome.'
        } } },

    { kind: 'layers', title: 'A typical chain, outside to inside',
      body: 'The outermost layer sees the request first and the response last. In code: `RequestID(Logging(Recover(CORS(mux))))`, with auth added per route.',
      layers: [
        { label: 'RequestID', note: 'Gives the request an ID first, so every later layer can log it.', icon: '🏷️', tone: 'info' },
        { label: 'Logging', note: 'Records method, path, status and duration for every request, even failed ones.', icon: '📒', tone: 'info' },
        { label: 'Recover', note: 'Turns a panic anywhere inside into a logged 500, not a dropped connection.', icon: '🩹', tone: 'warn' },
        { label: 'CORS', note: 'Answers browser preflight requests before the mux can reply 405.', icon: '🌐' },
        { label: 'ServeMux', note: 'Picks the route.', icon: '🔀', tone: 'muted' },
        { label: 'Auth (some routes)', note: 'Checks the bearer token on routes that need it, not on `/healthz`.', icon: '🔐', tone: 'accent' },
        { label: 'Your handler', note: 'Only business logic is left here.', icon: '👩‍🍳', tone: 'good' }
      ] },

    { kind: 'code', title: 'Request IDs: one tag that follows the request',
      body: 'Store the ID in the request’s **context**, the per-request bag Go passes down the call chain.',
      code: { lang: 'go', src: `
        type requestIDKey struct{}

        func RequestID(next http.Handler) http.Handler {
            return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
                id := r.Header.Get("X-Request-ID")
                if id == "" || len(id) > 64 {
                    id = newID() // e.g. 16 random bytes, hex-encoded
                }
                w.Header().Set("X-Request-ID", id)
                ctx := context.WithValue(r.Context(), requestIDKey{}, id)
                next.ServeHTTP(w, r.WithContext(ctx))
            })
        }

        func RequestIDFrom(ctx context.Context) string {
            id, _ := ctx.Value(requestIDKey{}).(string)
            return id
        }`,
        notes: {
          1: 'An unexported key **type** means no other package can accidentally read or overwrite this value. Never use a plain string as a context key.',
          5: 'If a caller (say, a gateway in front of you) already sent an ID, keep it, so one ID follows the request across services. Cap its length: it is user input.',
          9: 'Echo it back so the client (and the support team) can quote it.',
          11: '`r.WithContext` returns a copy of the request carrying the new context. Everything downstream can now call `RequestIDFrom(r.Context())`.'
        } } },

    { kind: 'code', title: 'Structured logging with log/slog',
      body: `Go’s standard \`log/slog\` package writes **key–value** logs, as JSON in production. One line per request looks like:

        \`{"level":"INFO","msg":"request","method":"POST","path":"/v1/orders","status":201,"duration_ms":38,"request_id":"9f2c…"}\``,
      code: { lang: 'go', src: `
        // in main: logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))

        func Logging(logger *slog.Logger) func(http.Handler) http.Handler {
            return func(next http.Handler) http.Handler {
                return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
                    start := time.Now()
                    rec := &statusRecorder{ResponseWriter: w, status: 200}
                    next.ServeHTTP(rec, r)
                    logger.Info("request",
                        "method", r.Method, "path", r.URL.Path,
                        "status", rec.status,
                        "duration_ms", time.Since(start).Milliseconds(),
                        "request_id", RequestIDFrom(r.Context()))
                })
            }
        }`,
        notes: {
          1: 'Create **one** logger in `main` and pass it in. `NewTextHandler` gives `key=value` text, nicer on your laptop.',
          3: 'Middleware that needs settings is a function that **returns** middleware. Use it as `Logging(logger)(mux)`.',
          7: '`statusRecorder` embeds the real `ResponseWriter` and overrides `WriteHeader` to remember the status, because `ResponseWriter` has no way to ask "what did you send?"',
          9: 'Keys and values alternate. Every line now has fields you can filter on: `status >= 500 AND path = "/v1/orders"`.'
        } } },

    { kind: 'code', title: 'Recover: a panic becomes a tidy 500',
      body: 'A **panic** is Go’s crash for "this should never happen": a nil pointer, an index out of range. `recover()` inside a deferred function catches it.',
      code: { lang: 'go', src: `
        func Recover(logger *slog.Logger) func(http.Handler) http.Handler {
            return func(next http.Handler) http.Handler {
                return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
                    defer func() {
                        if v := recover(); v != nil {
                            logger.Error("panic",
                                "panic", v,
                                "stack", string(debug.Stack()),
                                "request_id", RequestIDFrom(r.Context()))
                            writeError(w, http.StatusInternalServerError,
                                "internal error")
                        }
                    }()
                    next.ServeHTTP(w, r)
                })
            }
        }`,
        notes: {
          4: '`defer` runs when the function exits, **including** when it is unwinding because of a panic. That is the only place `recover` works.',
          5: '`recover()` returns the panic value, or `nil` if nothing panicked.',
          8: '`debug.Stack()` (from `runtime/debug`) captures the stack trace, so you can see which line blew up.',
          10: 'The client gets your normal JSON error instead of a dropped connection. `net/http` would also recover the panic for you, but it just logs to stderr and closes the connection.'
        } },
      note: 'It only catches panics on **this** goroutine. A panic in a goroutine your handler starts still crashes the whole process.' },

    { kind: 'code', title: 'Auth middleware: reading the bearer token',
      body: 'Clients send `Authorization: Bearer <token>`. The middleware checks it and puts who the caller is into the context.',
      code: { lang: 'go', src: `
        func (a *Auth) Require(next http.Handler) http.Handler {
            return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
                header := r.Header.Get("Authorization")
                token, ok := strings.CutPrefix(header, "Bearer ")
                if !ok || token == "" {
                    writeError(w, http.StatusUnauthorized, "missing bearer token")
                    return
                }
                claims, err := a.verifier.Verify(r.Context(), token)
                if err != nil {
                    writeError(w, http.StatusUnauthorized, "invalid token")
                    return
                }
                ctx := context.WithValue(r.Context(), userKey{}, claims.Subject)
                next.ServeHTTP(w, r.WithContext(ctx))
            })
        }

        mux.Handle("POST /v1/orders", auth.Require(http.HandlerFunc(h.create)))`,
        notes: {
          4: '`strings.CutPrefix` returns the rest of the string and whether the prefix was there. No prefix, no token.',
          6: 'No valid credentials means **401 Unauthorized** ("who are you?"). A valid user who may not do this thing gets **403** in the handler.',
          9: '`verifier` is an interface: in production it checks a JWT’s signature and expiry; in tests a fake returns whatever you like.',
          14: 'Handlers read the user with a helper like `UserFrom(r.Context())`, never by parsing the header again.',
          19: 'Wrap only the routes that need it, so `/healthz` stays open.'
        } } },

    { kind: 'concept', title: 'CORS in a Go service',
      body: `[[CORS]] only matters when a **browser** on another origin calls your API (say the web app at \`app.juniper.example\` calling \`api.juniper.example\`). Servers and mobile apps ignore it.

        Before a "non-simple" request (JSON bodies, an \`Authorization\` header) the browser sends a **preflight**: an \`OPTIONS\` request asking "may I?". Your middleware must:

        - check \`Origin\` against an **allow-list** of your own front ends;
        - set \`Access-Control-Allow-Origin\` to that origin, plus allowed methods and headers;
        - answer the \`OPTIONS\` itself with \`204 No Content\` and stop.

        It must wrap the **outside** of the mux: the mux has no \`OPTIONS\` routes, so it would reply 405 and the browser would block the real call.` },

    { kind: 'pitfall', title: 'Order and leaks: the classic mistakes',
      body: `- **Logging inside auth.** Rejected requests never reach the logger, so a flood of 401s is invisible. Log near the outside.
        - **Recover inside the thing that panics.** It must be *outside* the handlers it protects.
        - **Auth on everything.** Wrapping the whole mux puts \`/healthz\` behind a token, and the load balancer marks every instance unhealthy.
        - **Logging secrets.** Never log the \`Authorization\` header, cookies or full request bodies. Tokens in logs are tokens anyone with log access can use.
        - **String context keys.** \`context.WithValue(ctx, "user", …)\` can collide with another package. Use an unexported key type.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`go middleware func(http.Handler) http.Handler\`
        - \`go slog JSONHandler request logging middleware\`
        - \`go context.WithValue key type best practice\`
        - \`go recover middleware debug.Stack\`
        - \`go strings.CutPrefix bearer token\`
        - \`go cors preflight OPTIONS 405 servemux\`

        Read the **\`log/slog\`** and **\`context\`** package docs on pkg.go.dev. Practise in **\`exercises/11-middleware\`**, which builds request IDs and an slog logger, then add auth to the **\`url-shortener\`** project.` }
  ],

  activities: [
    { type: 'cloze', after: 2, code: true, prompt: 'Complete a middleware that adds a header to every response.',
      text: `
        func NoSniff(next {{http.Handler}}) http.Handler {
            return {{http.HandlerFunc}}(func(w http.ResponseWriter, r *http.Request) {
                w.Header().Set("X-Content-Type-Options", "nosniff")
                next.{{ServeHTTP}}(w, r)
            })
        }`,
      distractors: ['*http.Request', 'http.ServeMux', 'Handle', 'Serve'],
      explain: 'Middleware takes the next `http.Handler` and returns a new one. `http.HandlerFunc` turns the closure into a handler, and `next.ServeHTTP` passes the request along the chain.' },

    { type: 'order', after: 3, prompt: 'A request arrives. Put the layers in the order it passes through them.',
      items: ['RequestID gives it an ID', 'Logging notes the start time', 'Recover sets up its deferred safety net', 'ServeMux picks the route', 'Auth checks the bearer token', 'The handler does the work'],
      explain: 'The ID comes first so every later layer can log it; logging and recovery sit outside everything they need to observe or protect; auth wraps only the routes behind the mux that need it.' },

    { type: 'tf', after: 6, statement: 'The Recover middleware will also catch a panic inside a goroutine that the handler started with `go sendEmail(order)`.', answer: false,
      explain: '`recover` only works on the goroutine whose deferred function calls it. A panic in another goroutine is not caught, and it crashes the whole process. Goroutines you start need their own `defer`/`recover` if they might panic.' },

    { type: 'short', q: 'A request to `POST /v1/orders` arrives with no `Authorization` header at all. Which status code should the auth middleware return?', accept: ['401', '401 Unauthorized'], hint: 'Not "you may not", but "who are you?"',
      explain: '**401 Unauthorized** means the caller has not proved who they are. **403 Forbidden** is for a known caller who is not allowed to do this particular thing.' },

    { type: 'bucket', prompt: 'Middleware (applies to many requests) or handler (specific to one endpoint)?', buckets: ['Middleware', 'Handler'],
      items: [['Attach a request ID', 0], ['Log method, path, status and duration', 0], ['Turn panics into a 500', 0], ['Check the bearer token is valid', 0], ['Check this order belongs to this user', 1], ['Validate the JSON body for a new order', 1], ['Work out the delivery charge', 1], ['Set CORS headers', 0]],
      explain: 'Cross-cutting jobs, the same for every request, go in middleware. Anything that depends on what this endpoint does, including whether *this* user may touch *this* order, belongs in the handler.' },

    { type: 'spot', prompt: 'A reviewer blocks this logging middleware. Tap the line.',
      code: { lang: 'go', src: `
        rec := &statusRecorder{ResponseWriter: w, status: 200}
        next.ServeHTTP(rec, r)
        logger.Info("request",
            "method", r.Method,
            "path", r.URL.Path,
            "status", rec.status,
            "auth", r.Header.Get("Authorization"),
            "request_id", RequestIDFrom(r.Context()))` },
      lines: [7],
      explain: 'It writes every caller’s bearer token into the logs. Anyone who can read logs could copy a token and act as that user until it expires. Log *who* the caller is (a user ID from the context), never their credentials.' },

    { type: 'ab', q: 'Which log line will be more useful when you are searching for one customer’s failed request?',
      a: { lang: 'go', label: 'Printf', src: `
        log.Printf("order %s failed for user %s: %v",
            orderID, userID, err)` },
      b: { lang: 'go', label: 'slog', src: `
        logger.Error("create order failed",
            "order_id", orderID,
            "user_id", userID,
            "request_id", RequestIDFrom(ctx),
            "err", err)` },
      answer: 'b',
      explain: 'The slog version produces named fields, so a log tool can filter on `user_id` or `request_id` exactly, and it includes the request ID support needs. The Printf line is one sentence you can only search with fuzzy text matching.' },

    { type: 'mcq', q: 'The new web front end calls `POST /v1/orders` from another origin. The browser console says the preflight failed with 405. The CORS middleware is applied inside each handler. Why?',
      options: ['No `OPTIONS` route exists, so the mux replies 405 before CORS code runs', 'Browsers never allow `POST` requests to a different origin at all', 'The `Authorization` header must be removed before CORS can work', 'Go’s `ServeMux` deliberately blocks every `OPTIONS` request'],
      answer: 0,
      why: [null, 'They do, as long as the server’s CORS headers allow it.', 'Credentials headers are fine if the server lists them in `Access-Control-Allow-Headers`.', 'It only replies 405 because no pattern matches `OPTIONS` for that path.'],
      explain: 'The preflight is an `OPTIONS` request. With only `POST /v1/orders` registered, the mux replies 405 and your handler never runs. CORS middleware must wrap the mux from outside and answer preflights itself.' },

    { type: 'scenario', title: 'The 2 a.m. "Something went wrong"', intro: 'JH-2310 shipped last week. Tonight a patient reports "Something went wrong" when ordering a repeat prescription, and support passes on the ID from the error screen: `req 9f2c1e…`.',
      meters: { 'time to fix': 70, 'patient trust': 60 },
      steps: [
        { text: 'Where do you start?',
          choices: [
            { label: 'Search the logs for `request_id = 9f2c1e…`', score: 2, effects: { 'time to fix': 10 }, feedback: 'Seconds later you have every line for that request: the access log shows a 500 and the Recover middleware logged a panic with a stack trace.' },
            { label: 'Search the logs for errors around the time they gave', score: 1, effects: { 'time to fix': -15 }, feedback: 'You find 300 lines in that minute. It works eventually, but this is exactly what request IDs were added to avoid.' },
            { label: 'Try to reproduce it on your laptop with random data', score: 0, effects: { 'time to fix': -25 }, feedback: 'Guessing the input is slow. The logs already know what happened.' }
          ] },
        { text: 'The stack trace shows `panic: assignment to entry in nil map` in `applyDiscounts`, line 88. The patient got a clean JSON 500, not a dropped connection. What does that tell you?',
          choices: [
            { label: 'Recover middleware did its job; the real bug is a map that was declared but never made', score: 2, effects: { 'time to fix': 10 }, feedback: 'Right. `var m map[string]int` is nil; writing to it panics. It needs `make(map[string]int)`. The middleware kept the server up and the logs pointed straight at it.' },
            { label: 'Recover middleware should be removed so panics are louder', score: 0, effects: { 'patient trust': -15 }, feedback: 'Without it, the patient gets a dropped connection and your logs lose the request ID. The panic is already loud in the logs.' },
            { label: 'The database must have returned bad data', score: 1, effects: { 'time to fix': -10 }, feedback: 'Possible in general, but the trace names the line. Start from the evidence.' }
          ] },
        { text: 'You have a fix. What goes in the PR?',
          choices: [
            { label: 'Initialise the map, add a test that reproduces the panic, and link the request ID in the description', score: 2, effects: { 'patient trust': 15, 'time to fix': 5 }, feedback: 'The test proves the fix and stops it returning; the request ID gives reviewers the evidence.' },
            { label: 'Wrap `applyDiscounts` in its own `recover` so it can never panic', score: 0, effects: { 'patient trust': -10 }, feedback: 'That hides the bug: discounts silently do not apply. Fix the nil map instead.' },
            { label: 'Initialise the map and merge quickly; it is a one-line fix', score: 1, effects: { 'time to fix': 10 }, feedback: 'Quick, but without a test nothing stops the same mistake coming back.' }
          ] }
      ],
      outro: 'Middleware paid off three times tonight: the ID found the request, the logs had structure, and recovery turned a crash into a clean error with a stack trace.' }
  ],

  flashcards: [
    { q: 'What is the type of Go HTTP middleware?', a: '`func(http.Handler) http.Handler`: it takes the next handler and returns a new one that does something before and/or after calling it.' },
    { q: 'Where should a request ID be stored inside a Go service?', a: 'In the request’s context, under an unexported key type, and echoed back in the `X-Request-ID` response header.' },
    { q: 'How do you catch a panic in an HTTP handler?', a: 'A Recover middleware: a deferred function that calls `recover()`, logs the value and stack, and writes a 500.' },
    { q: 'What does the auth middleware read, and what does it return when it is missing?', a: 'The `Authorization: Bearer <token>` header. Missing or invalid credentials get 401 Unauthorized.' },
    { q: 'Why must CORS middleware wrap the mux from outside?', a: 'Preflight `OPTIONS` requests match no route, so the mux would answer 405 before any handler’s CORS code ran.' },
    { q: 'Name three things you must never log.', a: 'Bearer tokens (the `Authorization` header), passwords and session cookies. Log a user ID instead.' }
  ],

  glossary: [
    { term: 'Middleware (Go)', def: 'A function of type `func(http.Handler) http.Handler` that wraps a handler to add behaviour before or after it, such as logging or auth.', like: 'Pairs of hands a parcel passes through on the way in and on the way back.', aka: ['HTTP middleware', 'middleware chain'] },
    { term: 'X-Request-ID', def: 'A response and request header carrying a unique ID for one request, so its log lines can be found and support can quote it.', like: 'A tracking number stamped on a parcel.', aka: ['request ID header'] },
    { term: 'log/slog', def: 'Go’s standard structured-logging package: each log entry has a message plus key–value attributes, written as text or JSON.', aka: ['slog', 'slog.Logger'] },
    { term: 'context.Context', def: 'A value passed down Go call chains that carries cancellation, deadlines and a few request-scoped values such as a request ID or user ID.', like: 'The folder that travels with a patient between departments.', aka: ['ctx', 'request context'] },
    { term: 'Panic (Go)', def: 'Go’s way of crashing the current goroutine for an unrecoverable error, such as a nil map write or index out of range. It unwinds the stack running deferred functions.', aka: ['panic'] },
    { term: 'recover (Go)', def: 'A built-in Go function that, called inside a deferred function, stops a panic in progress and returns its value.', like: 'A safety net under a trapeze: only useful if it is set up before the fall.', aka: ['recover()'] },
    { term: 'Authorization header', def: 'The HTTP request header that carries the caller’s credentials, most often `Authorization: Bearer <token>`. Despite its name, it is used for authentication.', aka: ['Authorization: Bearer'] },
    { term: 'Status recorder', def: 'A small wrapper around `http.ResponseWriter` that remembers the status code written, so logging middleware can report it.', aka: ['response writer wrapper'] }
  ],

  takeaways: [
    'Middleware is `func(http.Handler) http.Handler`: code before `next`, after `next`, or instead of it.',
    'Order: RequestID → Logging → Recover → CORS → mux → auth on the routes that need it.',
    'Log with `slog` and named fields, always with `request_id`; never log tokens.',
    'Auth reads `Authorization: Bearer …`: 401 if missing or invalid, 403 for “known but not allowed”.'
  ],

  links: [
    { label: 'log/slog package documentation', url: 'https://pkg.go.dev/log/slog' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('go-database', {
  eli5: 'Go talks to databases through one standard package that keeps a pool of open connections, sends your SQL with the values kept safely separate, and lets you group changes so they all happen or none do.',

  cards: [
    { kind: 'concept', title: 'The links vanish on every deploy',
      body: `\`\`\`text
        JH-2388  Persist short links in PostgreSQL
        Type: Story    Service: short-links
        Links live in an in-memory map, so every deploy
        or restart loses them. Patients tap reminder
        links that now 404.
        AC:
        - links survive restarts
        - LinkStore gets a Postgres implementation;
          handlers do not change
        - schema change ships as a migration
        Tech notes: use database/sql + pgx driver.
        \`\`\`

        This is a very normal ticket. It needs four things you will use in every Go service: **\`database/sql\`**, a **driver**, a **repository** that hides the SQL from the handlers, and a **migration** for the new table.` },

    { kind: 'metaphor', title: 'The taxi rank',
      body: `Opening a database connection is slow: a network handshake, TLS, a login. So you do not open one per request. You keep a **rank of taxis** waiting.

        - A request arrives, takes a free taxi, makes its trip (runs its query) and **returns it to the rank**.
        - If all taxis are out, the next request **waits in the queue**.
        - If someone never returns their taxi, the rank slowly empties until everyone is stuck waiting.

        In Go, that rank is \`*sql.DB\`. Despite the name, it is **not one connection**: it is a pool, safe to share between all your goroutines, created once in \`main\`.` },

    { kind: 'code', title: 'Opening the pool, once',
      body: '`database/sql` is the standard interface; a **driver** package teaches it a particular database. Tap the lines.',
      code: { lang: 'go', src: `
        import (
            "database/sql"
            _ "github.com/jackc/pgx/v5/stdlib" // registers "pgx"
        )

        func openDB(ctx context.Context, dsn string) (*sql.DB, error) {
            db, err := sql.Open("pgx", dsn)
            if err != nil {
                return nil, err
            }
            db.SetMaxOpenConns(25)
            db.SetMaxIdleConns(25)
            db.SetConnMaxLifetime(30 * time.Minute)

            ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
            defer cancel()
            return db, db.PingContext(ctx)
        }`,
        notes: {
          3: 'A **blank import** (`_`) runs the driver package’s set-up code, which registers itself under a name. You never call it directly.',
          6: '`dsn` is the **data source name**: host, port, user, database, TLS mode. It comes from config, never from code.',
          7: '`sql.Open` **does not connect**. It only checks the arguments. A wrong password is not noticed here.',
          11: 'Cap the pool. Without a limit, a traffic spike can open more connections than the database allows.',
          17: '`PingContext` actually connects, so a bad DSN fails at start-up instead of on the first patient’s request.'
        } } },

    { kind: 'diagram', title: 'Where the SQL lives',
      body: 'Handlers know about HTTP. The repository knows about SQL. Neither knows the other’s details.',
      nodes: [
        { id: 'h', label: 'LinkHandler', icon: '🌐', x: 1, y: 0, tone: 'accent' },
        { id: 'i', label: 'LinkStore (interface)', icon: '🔌', x: 1, y: 1, tone: 'info' },
        { id: 'pg', label: 'PostgresLinkStore', icon: '🐘', x: 0, y: 2 },
        { id: 'mem', label: 'MemoryLinkStore (tests)', icon: '🧪', x: 2, y: 2, tone: 'muted' },
        { id: 'pool', label: '*sql.DB (pool)', icon: '🚕', x: 0, y: 3 },
        { id: 'db', label: 'PostgreSQL', icon: '🗄️', x: 0, y: 4, tone: 'good' }
      ],
      edges: [
        { from: 'h', to: 'i', label: 'calls' },
        { from: 'pg', to: 'i', label: 'implements', dashed: true },
        { from: 'mem', to: 'i', label: 'implements', dashed: true },
        { from: 'pg', to: 'pool', label: 'QueryContext' },
        { from: 'pool', to: 'db', label: 'connections', both: true }
      ],
      caption: 'Swapping the in-memory store for Postgres changes main.go and adds one file. The handlers do not change, exactly as the ticket asks.' },

    { kind: 'code', title: 'The repository: SQL in, Go values out',
      body: 'The [[repository]] translates between Go structs and rows, and between database errors and **your** errors.',
      code: { lang: 'go', src: `
        type LinkStore interface {       // in the handler's package
            Get(ctx context.Context, code string) (Link, error)
            Create(ctx context.Context, l Link) error
        }

        type PostgresLinkStore struct{ db *sql.DB }

        func (s *PostgresLinkStore) Get(ctx context.Context, code string) (Link, error) {
            var l Link
            err := s.db.QueryRowContext(ctx,
                "SELECT code, url, expires_at FROM links WHERE code = $1", code,
            ).Scan(&l.Code, &l.URL, &l.ExpiresAt)
            if errors.Is(err, sql.ErrNoRows) {
                return Link{}, ErrNotFound
            }
            if err != nil {
                return Link{}, fmt.Errorf("get link %q: %w", code, err)
            }
            return l, nil
        }`,
        notes: {
          1: 'Define the interface where it is **used**, with only the methods the handler needs. Go’s interfaces are satisfied implicitly, so the Postgres type never mentions it.',
          10: '`QueryRowContext` is for "at most one row". The `ctx` is the request’s context: if the client hangs up, the query is cancelled.',
          11: '`$1` is a **placeholder**. The value travels separately from the SQL text. PostgreSQL uses `$1, $2`; MySQL and SQLite use `?`.',
          12: '`Scan` copies columns, in order, into the pointers you give it.',
          13: '`sql.ErrNoRows` means nothing matched. Translate it to your own `ErrNotFound`, so handlers never import `database/sql` and map it to a 404.',
          17: '`%w` wraps the original error, so it is still inspectable with `errors.Is`, and adds which code failed for the logs.'
        } } },

    { kind: 'code', title: 'Many rows: QueryContext, Next, Scan, Err',
      body: 'For a list you loop over `rows`. Four lines in this loop are easy to get wrong.',
      code: { lang: 'go', src: `
        rows, err := s.db.QueryContext(ctx, \`
            SELECT code, url, created_at FROM links
            WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 50\`, owner)
        if err != nil {
            return nil, fmt.Errorf("list links: %w", err)
        }
        defer rows.Close()

        var links []Link
        for rows.Next() {
            var l Link
            if err := rows.Scan(&l.Code, &l.URL, &l.CreatedAt); err != nil {
                return nil, fmt.Errorf("scan link: %w", err)
            }
            links = append(links, l)
        }
        return links, rows.Err()`,
        notes: {
          7: '`rows` holds a connection until it is closed. **Forget this and you leak connections** until the pool is empty and every request hangs.',
          10: '`Next` moves to the next row and returns false at the end, *or on an error*.',
          12: 'Scan into fields in the same order as the `SELECT` columns. A nullable column needs a type that can hold NULL, such as `sql.NullString` or a pointer.',
          17: '`rows.Err()` tells you whether the loop stopped because it finished or because something went wrong mid-way. Always check it.'
        } } },

    { kind: 'pitfall', title: 'Never build SQL with Sprintf',
      body: `This looks harmless and is a textbook [[SQL injection]]:

        \`\`\`go
        q := fmt.Sprintf(
            "SELECT * FROM links WHERE code = '%s'", code)
        rows, err := db.QueryContext(ctx, q)
        \`\`\`

        A "code" of \`x' OR '1'='1\` turns the query into "return every link". With placeholders, the database receives the SQL and the value **separately**, so the value can never become SQL:

        \`\`\`go
        db.QueryContext(ctx,
            "SELECT * FROM links WHERE code = $1", code)
        \`\`\`

        Placeholders only work for *values*. A column or table name chosen by the user (say, a sort field) must be checked against a fixed allow-list in code.` },

    { kind: 'code', title: 'Transactions: all or nothing',
      body: 'Placing an order must insert the order **and** reserve stock. Half of that is worse than neither.',
      code: { lang: 'go', src: `
        func (s *OrderStore) Place(ctx context.Context, o Order) error {
            tx, err := s.db.BeginTx(ctx, nil)
            if err != nil {
                return err
            }
            defer tx.Rollback() // does nothing after Commit

            _, err = tx.ExecContext(ctx,
                "INSERT INTO orders (id, sku, qty) VALUES ($1, $2, $3)",
                o.ID, o.SKU, o.Qty)
            if err != nil {
                return fmt.Errorf("insert order: %w", err)
            }
            res, err := tx.ExecContext(ctx,
                "UPDATE stock SET qty = qty - $1 WHERE sku = $2 AND qty >= $1",
                o.Qty, o.SKU)
            if err != nil {
                return fmt.Errorf("reserve stock: %w", err)
            }
            if n, _ := res.RowsAffected(); n == 0 {
                return ErrOutOfStock // rolled back by the defer
            }
            return tx.Commit()
        }`,
        notes: {
          2: '`BeginTx` takes one connection from the pool and keeps it for the whole [[transaction]]. Every statement must go through `tx`, not `s.db`.',
          6: 'The safety net: any early `return` rolls everything back. After a successful `Commit`, `Rollback` just returns an error you ignore.',
          15: '`AND qty >= $1` makes the check and the change one atomic step: two simultaneous orders cannot both take the last box.',
          20: 'Zero rows changed means not enough stock. Return a domain error; the handler maps it to **409 Conflict**.'
        } } },

    { kind: 'concept', title: 'Migrations: schema changes as code',
      body: `The new \`links\` table cannot be created by hand in production. It ships as a **[[migration]]**: a numbered SQL file in the repo, run by a migration tool (golang-migrate and goose are common in Go teams).

        \`\`\`text
        migrations/
          0007_create_links.up.sql    CREATE TABLE links (...)
          0007_create_links.down.sql  DROP TABLE links
          0008_add_links_expires_at.up.sql
        \`\`\`

        The tool records which numbers have run, so every environment ends up the same. Rules teams live by:

        - Never edit a migration that has already run anywhere. Add a new one.
        - Old and new code run side by side during a deploy, so changes must suit both: add a nullable column first, backfill, tighten later. That is [[expand and contract]].` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`go database/sql QueryContext rows.Close rows.Err\`
        - \`go sql.ErrNoRows errors.Is\`
        - \`go sql.DB SetMaxOpenConns connection pool\`
        - \`go database/sql transaction BeginTx defer Rollback\`
        - \`pgx stdlib database/sql\`
        - \`postgres unique violation 23505 go\` (how to turn a duplicate key into a 409)

        Read the **\`database/sql\`** package docs on pkg.go.dev and the official Go tutorial *Accessing a relational database* in the docs at go.dev. Your **\`url-shortener\`** project has a store interface: try writing a second implementation.` }
  ],

  activities: [
    { type: 'mcq', after: 2, q: 'Your service starts fine with a wrong database password, then the first request fails. Which line was missing from start-up?',
      options: ['`db.PingContext(ctx)` after `sql.Open`', '`defer db.Close()` straight after `sql.Open`', '`db.SetMaxOpenConns(25)` before the first query', 'A second `sql.Open` call to retry the connection'],
      answer: 0,
      why: [null, 'Closing the pool at the end of main is tidy, but it does not test the connection.', 'Pool limits do not make a connection happen.', '`sql.Open` never connects, so calling it twice still proves nothing.'],
      explain: '`sql.Open` only prepares the pool; it does not connect. `PingContext` opens a real connection, so bad credentials fail loudly at start-up instead of on a patient’s request.' },

    { type: 'cloze', after: 5, code: true, prompt: 'Complete the loop that reads every matching prescription.',
      text: `
        rows, err := s.db.{{QueryContext}}(ctx, query, patientID)
        if err != nil {
            return nil, err
        }
        defer rows.{{Close}}()
        for rows.Next() {
            var p Prescription
            if err := rows.{{Scan}}(&p.ID, &p.Drug); err != nil {
                return nil, err
            }
            out = append(out, p)
        }
        return out, rows.{{Err}}()`,
      distractors: ['Exec', 'Open', 'Read', 'Commit'],
      explain: '`QueryContext` returns many rows; `defer rows.Close()` gives the connection back to the pool; `Scan` copies columns into fields; `rows.Err()` reports anything that stopped the loop early.' },

    { type: 'tf', after: 7, statement: 'With `defer tx.Rollback()` at the top, returning early after the second statement fails also undoes the first statement’s insert.', answer: true,
      explain: 'Nothing in a transaction is permanent until `Commit`. The deferred `Rollback` throws away every change made through `tx`. After a successful `Commit` it does nothing (it just returns `sql.ErrTxDone`), which is why the pattern is safe.' },

    { type: 'spot', prompt: 'A pen-tester got every patient’s appointments back from this search. Tap the line.',
      code: { lang: 'go', src: `
        func (s *ApptStore) Search(ctx context.Context, name string) ([]Appt, error) {
            q := "SELECT id, starts_at FROM appts WHERE patient_name = '" + name + "'"
            rows, err := s.db.QueryContext(ctx, q)
            if err != nil {
                return nil, fmt.Errorf("search: %w", err)
            }
            defer rows.Close()
            return scanAppts(rows)
        }` },
      lines: [2],
      explain: 'The user’s text is glued into the SQL, so `x\' OR \'1\'=\'1` changes the query’s meaning. Use a placeholder: `... WHERE patient_name = $1` and pass `name` as an argument.' },

    { type: 'bucket', prompt: 'Your repository returned this. Which status should the handler send?', buckets: ['404 Not Found', '409 Conflict', '500 Internal Server Error'],
      items: [['`sql.ErrNoRows` (as `ErrNotFound`) for `GET /v1/links/{code}`', 0], ['Unique-constraint violation on `links.code` for a custom code', 1], ['`ErrOutOfStock`: the stock UPDATE changed 0 rows', 1], ['A syntax error in your SQL', 2], ['`password authentication failed` from the driver', 2], ['`ErrNotFound` for `DELETE /v1/links/{code}`', 0]],
      explain: '"Not there" is a 404 and "clashes with current data" is a 409; both are about the request. A broken query or a broken connection is our fault: a 500 with a generic message, details in the logs.' },

    { type: 'order', prompt: 'Put the transaction steps in order.',
      items: ['`tx, err := db.BeginTx(ctx, nil)`', '`defer tx.Rollback()`', '`tx.ExecContext(...)` for the first change', '`tx.ExecContext(...)` for the second change', '`return tx.Commit()`'],
      explain: 'Begin, set up the safety net immediately, make every change through `tx`, and commit last. Any early return in between rolls back.' },

    { type: 'estimate', q: 'Your service runs 10 instances, each with `SetMaxOpenConns(25)`. At peak, how many connections could they open to PostgreSQL in total? (The database is set to accept 100.)', answer: 250, unit: 'connections', tolerance: 1.5, min: 10, max: 5000,
      explain: '10 × 25 = 250, well over the 100 the database accepts, so a busy moment ends in connection errors. Size the per-instance pool so instances × max ≤ what the database allows, with room for migrations and admin tools.' },

    { type: 'ab', q: 'Moving a patient’s appointment means freeing the old slot and booking the new one. Which is safer?',
      a: { lang: 'go', label: 'Two statements', src: `
        _, err := s.db.ExecContext(ctx, freeSlot, oldID)
        if err != nil {
            return err
        }
        _, err = s.db.ExecContext(ctx, bookSlot, newID, patientID)
        return err` },
      b: { lang: 'go', label: 'One transaction', src: `
        tx, err := s.db.BeginTx(ctx, nil)
        if err != nil {
            return err
        }
        defer tx.Rollback()
        if _, err := tx.ExecContext(ctx, freeSlot, oldID); err != nil {
            return err
        }
        if _, err := tx.ExecContext(ctx, bookSlot, newID, patientID); err != nil {
            return err
        }
        return tx.Commit()` },
      answer: 'b',
      explain: 'With two separate statements, a failure on the second leaves the patient with no appointment at all. The transaction makes both changes take effect together, or neither.' },

    { type: 'scenario', title: 'JH-2388: links in Postgres', intro: 'You are moving `short-links` from an in-memory map to PostgreSQL, as in the ticket at the start of the lesson.',
      meters: { 'uptime': 80, 'review confidence': 50 },
      steps: [
        { text: 'The links table needs an `expires_at` column, and the old code (still running during the deploy) does not know about it. What migration do you write?',
          choices: [
            { label: 'Add `expires_at` as a nullable column; the new code fills it; tighten later if needed', score: 2, effects: { 'uptime': 5, 'review confidence': 15 }, feedback: 'Old code keeps inserting rows without it and nothing breaks. This is expand and contract in action.' },
            { label: 'Add `expires_at TIMESTAMPTZ NOT NULL` with no default', score: 0, effects: { 'uptime': -30 }, feedback: 'The moment it runs, the old instances’ inserts fail because they do not supply the column. Every link creation 500s until the deploy finishes.' },
            { label: 'Ask the DBA to add it by hand in production', score: 1, effects: { 'review confidence': -15 }, feedback: 'Now staging and production drift apart, and nobody can recreate the schema from the repo. Ship it as a migration.' }
          ] },
        { text: 'A reviewer asks how the handler will tell "not found" apart from "database down".',
          choices: [
            { label: 'The store maps `sql.ErrNoRows` to `ErrNotFound`; the handler checks `errors.Is(err, ErrNotFound)` for 404, else 500', score: 2, effects: { 'review confidence': 20 }, feedback: 'The handler never sees `database/sql` types, and the in-memory store can return the same `ErrNotFound`.' },
            { label: 'The handler checks `errors.Is(err, sql.ErrNoRows)` itself', score: 1, effects: { 'review confidence': 5 }, feedback: 'It works for Postgres but leaks storage details into the HTTP layer, and the in-memory fake has to pretend to be `database/sql`.' },
            { label: 'Check whether `err.Error()` contains "no rows"', score: 0, effects: { 'review confidence': -20 }, feedback: 'String matching breaks when a message changes and can match the wrong error. Compare errors with `errors.Is`.' }
          ] },
        { text: 'A day after release, requests to the list endpoint start hanging under load, then time out. Metrics show the pool has 25 connections in use and a long wait queue. What do you check first?',
          choices: [
            { label: 'Whether every `QueryContext` has a `defer rows.Close()`', score: 2, effects: { 'uptime': 20 }, feedback: 'Found it: the list function returns early on a filter without closing `rows`. Each call leaked a connection until the pool was empty.' },
            { label: 'Raise `SetMaxOpenConns` to 500', score: 0, effects: { 'uptime': -20 }, feedback: 'A leak just drains a bigger pool more slowly, and 500 is beyond what the database will accept.' },
            { label: 'Restart the service every hour', score: 1, effects: { 'uptime': -5 }, feedback: 'It hides the symptom and makes it worse to debug later. Find the leak.' }
          ] }
      ],
      outro: 'Safe migrations, errors translated at the repository boundary, and every `rows` closed: that is most of what “talking to a database” means day to day.' }
  ],

  flashcards: [
    { q: 'Is `*sql.DB` a database connection?', a: 'No. It is a pool of connections, safe for concurrent use. Create it once in `main` and share it.' },
    { q: 'Does `sql.Open` connect to the database?', a: 'No. It only validates its arguments. Call `PingContext` to make a real connection at start-up.' },
    { q: 'Why must you `defer rows.Close()`?', a: 'Open rows hold a connection. Forgetting to close them leaks connections until the pool is empty and requests hang.' },
    { q: 'How do you prevent SQL injection in Go?', a: 'Use placeholders (`$1` for PostgreSQL, `?` for MySQL/SQLite) and pass values as arguments. Never build SQL with `+` or `Sprintf`.' },
    { q: 'What is the standard transaction pattern in Go?', a: '`tx, err := db.BeginTx(ctx, nil)`, then `defer tx.Rollback()`, run every statement through `tx`, and finish with `return tx.Commit()`.' },
    { q: 'What should a repository do with `sql.ErrNoRows`?', a: 'Translate it into the domain’s own error (such as `ErrNotFound`) so handlers never depend on `database/sql`.' }
  ],

  glossary: [
    { term: 'database/sql', def: 'Go’s standard-library package for SQL databases: one API for querying, scanning and transactions, with a driver plugged in for each database.', like: 'A universal travel adaptor: one plug shape for you, different pins for each country.' },
    { term: 'Database driver (Go)', def: 'A package that teaches `database/sql` to talk to one particular database, registered by a blank import such as `_ "github.com/jackc/pgx/v5/stdlib"`.', aka: ['SQL driver', 'pgx'] },
    { term: 'sql.DB', def: 'Go’s handle to a database: a pool of connections, safe to share across goroutines, created once and passed to repositories.', like: 'A taxi rank: take a cab, make your trip, bring it back.', aka: ['*sql.DB'] },
    { term: 'Placeholder (SQL)', def: 'A marker in a SQL statement (`$1` in PostgreSQL, `?` in MySQL) where a value is supplied separately, so it can never be read as SQL.', aka: ['bind parameter', 'query parameter (SQL)', '$1'] },
    { term: 'sql.ErrNoRows', def: 'The error `database/sql` returns from `QueryRow(...).Scan` when the query matched nothing.' },
    { term: 'sql.Tx', def: 'A database transaction in Go, started with `BeginTx`, that runs statements on one connection and ends with `Commit` or `Rollback`.', aka: ['BeginTx', 'Go transaction'] },
    { term: 'Repository interface (Go)', def: 'A small interface such as `LinkStore`, defined where it is used, that hides how data is stored so handlers can work with Postgres or a test fake.', aka: ['store interface'] },
    { term: 'Connection leak', def: 'A bug where code takes a connection from the pool and never gives it back (often a missing `rows.Close()`), until no connections are left and requests hang.', like: 'Taxis that are hired and never come back to the rank.' }
  ],

  takeaways: [
    '`*sql.DB` is a pool: open once, cap it, `PingContext` at start-up.',
    'Always use placeholders and pass `ctx`; always `defer rows.Close()` and check `rows.Err()`.',
    'Transactions: `BeginTx`, `defer Rollback`, everything through `tx`, `Commit` last.',
    'Repositories hide SQL and translate errors; schema changes ship as migrations that suit old and new code.'
  ],

  links: [
    { label: 'database/sql package documentation', url: 'https://pkg.go.dev/database/sql' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('go-config-shutdown', {
  eli5: 'A real service reads its settings from the environment and refuses to start if they are wrong, tells the platform whether it is alive and ready, and on shutdown finishes the requests it has already started before it exits.',

  cards: [
    { kind: 'concept', title: 'Two tickets about “running it for real”',
      body: `\`\`\`text
        JH-2457  Make code expiry configurable
        Service: accounts-auth
        One-time codes (OTP) expire after a hard-coded
        5 minutes. Product wants 15 in prod, 1 in staging.
        AC: CODE_EXPIRY_SECONDS env var, default 900;
            the service refuses to start if it is invalid.

        JH-2461  502s during every accounts-auth deploy
        Platform team: each rollout causes ~20s of 502s.
        \`\`\`

        **OTP** means *one-time password*: the six-digit code sent by SMS or email. Neither ticket is about business logic. Both are about how a Go service **starts, reports its health and stops**, which is what separates a program from a service.` },

    { kind: 'code', title: 'Config: read once, default, validate, fail fast',
      body: 'Load every setting into one struct at start-up. Passing `getenv` in makes it trivial to test.',
      code: { lang: 'go', src: `
        type Config struct {
            Port        int
            DatabaseURL string
            CodeExpiry  time.Duration
        }

        func Load(getenv func(string) string) (Config, error) {
            cfg := Config{Port: 8080, CodeExpiry: 900 * time.Second}
            var errs []error
            if v := getenv("CODE_EXPIRY_SECONDS"); v != "" {
                n, err := strconv.Atoi(v)
                if err != nil || n < 30 || n > 3600 {
                    errs = append(errs, fmt.Errorf(
                        "CODE_EXPIRY_SECONDS=%q: want 30-3600", v))
                }
                cfg.CodeExpiry = time.Duration(n) * time.Second
            }
            cfg.DatabaseURL = getenv("DATABASE_URL")
            if cfg.DatabaseURL == "" {
                errs = append(errs, errors.New("DATABASE_URL is required"))
            }
            return cfg, errors.Join(errs...)
        }

        // main: cfg, err := Load(os.Getenv)`,
        notes: {
          4: 'Typed fields: by the time the rest of the code sees it, `"900"` has become a real `time.Duration`. Nobody else parses strings.',
          8: '**Defaults** live in one obvious place. An unset variable means "use the default".',
          12: '**Validate**: `"15m"` or `"-1"` is a mistake. Better to refuse to start than to issue codes that expire instantly.',
          22: '`errors.Join` reports **every** problem at once, so a broken deploy shows all the bad settings, not one per attempt.',
          25: '`os.Getenv` has exactly the signature `func(string) string`. Tests pass a map lookup instead.'
        } },
      note: 'Never log the loaded config as a whole: `DATABASE_URL` usually contains a password.' },

    { kind: 'compare', title: 'Three kinds of setting',
      body: 'Ask of every setting: must it be given, can it default, and is it secret?',
      cols: ['Example', 'If missing'],
      rows: [
        ['Required', '`DATABASE_URL`, `JWKS_URL`', 'Refuse to start with a clear error'],
        ['Has a sensible default', '`PORT=8080`, `CODE_EXPIRY_SECONDS=900`', 'Use the default, maybe log it'],
        ['Secret', 'DB password, signing keys, API keys', 'Required; injected by the platform from a secrets store, never committed or logged'],
        ['Feature switch', '`SMS_PROVIDER=fake`', 'Default to the safe choice']
      ] },

    { kind: 'code', title: 'Liveness and readiness: two different questions',
      body: '`/healthz` asks “is the process alive?”. `/readyz` asks “should I be sent traffic right now?”.',
      code: { lang: 'go', src: `
        func (s *Server) healthz(w http.ResponseWriter, r *http.Request) {
            w.WriteHeader(http.StatusOK) // I am running. That's all.
        }

        func (s *Server) readyz(w http.ResponseWriter, r *http.Request) {
            if s.shuttingDown.Load() {
                writeError(w, http.StatusServiceUnavailable, "shutting down")
                return
            }
            ctx, cancel := context.WithTimeout(r.Context(), time.Second)
            defer cancel()
            if err := s.db.PingContext(ctx); err != nil {
                writeError(w, http.StatusServiceUnavailable, "database unavailable")
                return
            }
            writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
        }`,
        notes: {
          2: '**Liveness** stays cheap and checks no dependencies. If it fails, the platform *restarts* the process, and restarting will not fix a database outage.',
          6: '`shuttingDown` is an `atomic.Bool`, flipped when SIGTERM arrives, so the load balancer stops sending new requests.',
          10: 'A short timeout: a readiness check that hangs is as bad as one that fails.',
          13: '**503 Service Unavailable**: "not now, try another instance". The platform takes this instance out of rotation without killing it.'
        } },
      note: 'Check only what *this* service truly needs (its own database). Checking other teams’ services makes one outage mark everyone unready.' },

    { kind: 'metaphor', title: 'Closing the shop properly',
      body: `A shop closing for the night does not switch the lights off with customers at the till.

        1. **Turn the sign to "Closed"** so no new customers come in (readiness fails, the load balancer stops sending traffic).
        2. **Serve everyone already inside** (in-flight requests finish).
        3. **Lock the door and cash up** (close the database pool, flush logs).
        4. **Go home** (the process exits).

        If the manager says "out in two minutes, no matter what", you stop waiting at two minutes. That is the **shutdown timeout**. Skip all this and you get JH-2461: customers mid-purchase, cut off. Those are the 502s.` },

    { kind: 'sequence', title: 'A graceful shutdown during a deploy',
      body: 'Step through what happens when the platform replaces an old instance.',
      actors: ['Platform', 'Load balancer', 'Go service', 'Database'],
      steps: [
        { from: 0, to: 2, label: 'SIGTERM', note: 'The orchestrator (Kubernetes, ECS…) sends **SIGTERM**: "please stop". Kubernetes waits 30 seconds by default before forcing it.' },
        { at: 2, label: 'shuttingDown = true', note: 'The signal cancels a context. The service flips its flag, so `/readyz` now returns 503.' },
        { from: 1, to: 2, label: 'GET /readyz → 503', dashed: true, note: 'The load balancer notices and stops routing new requests here. New traffic goes to the new instances.' },
        { at: 2, label: 'srv.Shutdown(ctx)', note: 'Stops accepting connections, closes idle ones, and **waits** for in-flight requests to finish, up to the timeout.' },
        { from: 2, to: 3, label: 'db.Close()', note: 'Only after the last request is done is the pool closed.' },
        { at: 2, label: 'exit 0', note: 'A clean exit, well inside the grace period. No request was cut off, so no 502s.' }
      ] },

    { kind: 'code', title: 'signal.NotifyContext and srv.Shutdown',
      body: 'The standard shape of `main` in a Go service. Tap the lines.',
      code: { lang: 'go', src: `
        ctx, stop := signal.NotifyContext(context.Background(),
            os.Interrupt, syscall.SIGTERM)
        defer stop()

        srv := &http.Server{Addr: ":" + strconv.Itoa(cfg.Port),
            Handler: handler, ReadHeaderTimeout: 5 * time.Second}

        go func() {
            err := srv.ListenAndServe()
            if err != nil && !errors.Is(err, http.ErrServerClosed) {
                logger.Error("server failed", "err", err)
                os.Exit(1)
            }
        }()

        <-ctx.Done() // blocks until SIGTERM or Ctrl+C
        app.shuttingDown.Store(true)
        logger.Info("shutting down")

        shutCtx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
        defer cancel()
        if err := srv.Shutdown(shutCtx); err != nil {
            logger.Error("shutdown incomplete", "err", err)
        }
        db.Close()`,
        notes: {
          1: '`signal.NotifyContext` returns a context that is cancelled when one of the listed signals arrives. `os.Interrupt` is Ctrl+C on your laptop.',
          8: 'The server runs in a goroutine, so `main` is free to wait for the signal.',
          10: 'After `Shutdown`, `ListenAndServe` returns `http.ErrServerClosed` straight away. That is expected, **not** a failure.',
          16: 'Receiving from `Done()` blocks until the context is cancelled.',
          20: 'A **fresh** context for the timeout: the signal context is already cancelled. Keep it shorter than the platform’s grace period.',
          22: '`Shutdown` waits for active requests. If the timeout wins, it returns the context’s error and you exit anyway.'
        } } },

    { kind: 'code', title: 'A small Docker image for a Go service',
      body: 'Go compiles to one binary, so the final image needs little more than that file. A **multi-stage** build compiles in a big image and ships a tiny one.',
      code: { lang: 'docker', src: `
        FROM golang:1.22 AS build
        WORKDIR /src
        COPY go.mod go.sum ./
        RUN go mod download
        COPY . .
        RUN CGO_ENABLED=0 go build -trimpath -o /out/api ./cmd/api

        FROM gcr.io/distroless/static-debian12
        COPY --from=build /out/api /api
        USER nonroot:nonroot
        EXPOSE 8080
        ENTRYPOINT ["/api"]`,
        notes: {
          1: 'Stage one has the whole Go toolchain. None of it ships.',
          3: 'Copying `go.mod` and `go.sum` first means the dependency download is cached until they change, so rebuilds are fast.',
          6: '`CGO_ENABLED=0` builds a **static** binary that needs no C library at runtime, so it runs on a nearly empty base image.',
          8: 'A "distroless" base: certificates, time zone data and a non-root user, but no shell or package manager. Less to patch, less for an attacker to use.',
          10: 'Run as a non-root user.',
          12: 'The exec form (`["/api"]`) makes your binary process 1, so it receives SIGTERM directly.'
        } } },

    { kind: 'pitfall', title: 'How graceful shutdown quietly breaks',
      body: `- \`log.Fatal(srv.ListenAndServe())\` in a goroutine: after \`Shutdown\`, it gets \`ErrServerClosed\` and **exits instantly**, killing the requests you were waiting for.
        - **No timeout** on \`Shutdown\`: one stuck request holds the process until the platform force-kills it.
        - **Shell-form** \`ENTRYPOINT /api\` runs your binary under \`/bin/sh\`, which may not forward SIGTERM. (Distroless has no shell anyway.)
        - **\`os.Getenv\` scattered through the code**: settings are read late, never validated, and impossible to list. Read them all once, in \`Load\`.
        - **Background goroutines** (queue consumers, tickers) need the shutdown context too, or they are cut off mid-job.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`go signal.NotifyContext graceful shutdown http.Server\`
        - \`go http.ErrServerClosed Shutdown context timeout\`
        - \`kubernetes liveness vs readiness probe\`
        - \`go config from environment variables defaults validation\`
        - \`go multi-stage dockerfile distroless CGO_ENABLED=0\`

        Read the **\`net/http\` docs for \`Server.Shutdown\`**, the **\`os/signal\`** package docs on pkg.go.dev, and the **Kubernetes documentation on probes and pod termination**. The **\`job-queue\`** project in \`go-practice\` has a graceful-shutdown milestone, and **\`otp-signup\`** uses an expiry setting just like JH-2457.` }
  ],

  activities: [
    { type: 'cloze', after: 1, code: true, prompt: 'Complete the start-up for JH-2457: read the expiry, with a default, and stop on bad values.',
      text: `
        expiry := 900 * time.Second
        if v := os.{{Getenv}}("CODE_EXPIRY_SECONDS"); v != "" {
            n, err := strconv.{{Atoi}}(v)
            if err != nil || n < 30 {
                return Config{}, fmt.Errorf("CODE_EXPIRY_SECONDS=%q is invalid", v)
            }
            expiry = time.Duration(n) * time.{{Second}}
        }`,
      distractors: ['LookupHost', 'ParseBool', 'Minute', 'Itoa'],
      explain: '`os.Getenv` returns `""` when the variable is unset, which is when the default applies. `strconv.Atoi` turns text into an int (`Itoa` goes the other way), and multiplying by `time.Second` makes it a duration.' },

    { type: 'tf', after: 3, statement: 'A liveness check (`/healthz`) should ping the database, so the platform restarts the service when the database is down.', answer: false,
      explain: 'Restarting your service will not fix the database. It just turns one outage into a restart storm. Liveness checks only that the process responds; the database belongs in the readiness check, which takes the instance out of rotation without killing it.' },

    { type: 'order', after: 5, prompt: 'Put a graceful shutdown in order.',
      items: ['SIGTERM arrives and the signal context is cancelled', 'Readiness starts returning 503', 'The load balancer stops sending new requests', '`srv.Shutdown` waits for in-flight requests (with a timeout)', 'The database pool is closed', 'The process exits 0'],
      explain: 'Stop new work arriving, finish the work in progress, release resources, then exit. Closing the pool before requests finish would fail the very requests you are waiting for.' },

    { type: 'short', q: 'Which signal do Kubernetes, ECS and Docker send first to ask a process to stop politely?', accept: ['SIGTERM', 'TERM'], hint: 'SIG + short for “terminate”.',
      explain: '**SIGTERM** can be caught, which is what `signal.NotifyContext` does. If the process is still running when the grace period ends, it gets SIGKILL, which cannot be caught.' },

    { type: 'bucket', prompt: 'Where does each check belong?', buckets: ['Liveness (`/healthz`)', 'Readiness (`/readyz`)', 'Neither'],
      items: [['The process can answer an HTTP request', 0], ['A one-second ping of this service’s own database', 1], ['The shutting-down flag is not set', 1], ['Another team’s pricing service responds', 2], ['The third-party SMS provider is up', 2], ['Nothing at all beyond replying 200', 0]],
      explain: 'Liveness proves the process is not stuck. Readiness asks whether this instance can do its job right now. Other teams’ services and third parties are failures to handle per request (timeouts, retries, degraded responses), not reasons to pull every instance out of rotation.' },

    { type: 'spot', prompt: 'During deploys, in-flight requests are still cut off even though `Shutdown` is called. Tap the line responsible.',
      code: { lang: 'go', src: `
        go func() {
            log.Fatal(srv.ListenAndServe())
        }()

        <-ctx.Done()
        shutCtx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
        defer cancel()
        srv.Shutdown(shutCtx)` },
      lines: [2],
      explain: 'When `Shutdown` starts, `ListenAndServe` returns `http.ErrServerClosed` and `log.Fatal` exits the process immediately, before `Shutdown` has finished waiting. Treat `ErrServerClosed` as normal and only exit on other errors.' },

    { type: 'ab', q: 'Which way of reading the code expiry setting would a reviewer prefer?',
      a: { lang: 'go', label: 'Read it where it is used', src: `
        func (s *Codes) Issue(ctx context.Context, phone string) error {
            secs, _ := strconv.Atoi(os.Getenv("CODE_EXPIRY_SECONDS"))
            expires := s.now().Add(time.Duration(secs) * time.Second)
            // ...
        }` },
      b: { lang: 'go', label: 'Load once, inject', src: `
        type Codes struct {
            expiry time.Duration // from Config, validated at start-up
            now    func() time.Time
        }

        func (s *Codes) Issue(ctx context.Context, phone string) error {
            expires := s.now().Add(s.expiry)
            // ...
        }` },
      answer: 'b',
      explain: 'Loading once means a bad value stops the deploy instead of silently becoming 0 (codes that expire instantly, because the `Atoi` error was ignored). Injecting the duration also lets tests use any expiry without touching environment variables.' },

    { type: 'mcq', q: 'Why does the Dockerfile build with `CGO_ENABLED=0` before copying the binary into a distroless static image?',
      options: ['It produces a static binary that needs no C library in the final image', 'It makes the Go compiler run faster on the build machine', 'It removes debug symbols so the binary is smaller', 'It is required for the binary to receive SIGTERM'],
      answer: 0,
      why: [null, 'Build speed is not the point; the runtime dependencies are.', 'That is what linker flags like `-s -w` do, not `CGO_ENABLED`.', 'Signals reach any process 1 started with the exec form, static or not.'],
      explain: 'With cgo enabled, some packages link against the system C library, which a static base image does not have, so the binary would fail to start. `CGO_ENABLED=0` gives a self-contained binary.' },

    { type: 'scenario', title: 'JH-2461: the deploy 502s', intro: 'Every rollout of `accounts-auth` causes about 20 seconds of 502s. The platform team has handed you the ticket. Today’s `main` ends with `log.Fatal(srv.ListenAndServe())` and there is one health endpoint that pings the database.',
      meters: { 'deploy safety': 40, 'on-call sleep': 50 },
      steps: [
        { text: 'What is the most likely cause of the 502s?',
          choices: [
            { label: 'On SIGTERM the process dies at once, cutting off requests in flight and ones the load balancer still sends', score: 2, effects: { 'deploy safety': 10 }, feedback: 'Yes. With no signal handling, Go’s default on SIGTERM is to exit immediately. The load balancer only notices on its next check.' },
            { label: 'The new version is slower to answer requests', score: 1, effects: { 'deploy safety': -5 }, feedback: 'Possible, but slowness gives timeouts, not a burst of 502s that lines up exactly with the old instances stopping.' },
            { label: 'The database cannot handle deploys', score: 0, effects: { 'deploy safety': -10 }, feedback: 'Nothing points at the database. The errors are 502s from the load balancer, which means the instance behind it went away.' }
          ] },
        { text: 'You add `signal.NotifyContext` and `srv.Shutdown`. What else is needed so the load balancer stops sending traffic before the server stops accepting it?',
          choices: [
            { label: 'Split health into `/healthz` and `/readyz`, and make `/readyz` return 503 as soon as shutdown starts', score: 2, effects: { 'deploy safety': 25, 'on-call sleep': 10 }, feedback: 'The instance announces it is leaving, traffic drains away, then `Shutdown` finishes what is left.' },
            { label: 'Nothing; `Shutdown` handles it', score: 1, effects: { 'deploy safety': 5 }, feedback: '`Shutdown` finishes in-flight work, but the load balancer may still send new requests for a few seconds. Failing readiness first closes that gap.' },
            { label: 'Increase the shutdown timeout to 5 minutes', score: 0, effects: { 'on-call sleep': -10 }, feedback: 'The platform force-kills the process when its grace period ends, whatever your timeout says. Keep yours shorter.' }
          ] },
        { text: 'While you are in `main`, you notice the service starts happily when `CODE_EXPIRY_SECONDS` is set to `15m`, and codes then expire instantly. What do you do?',
          choices: [
            { label: 'Validate it in `Load` and refuse to start, listing every invalid setting', score: 2, effects: { 'on-call sleep': 20, 'deploy safety': 10 }, feedback: 'A failed deploy with a clear message beats a "successful" one that locks every patient out. That is also what JH-2457’s acceptance criteria asked for.' },
            { label: 'Fall back to the default and log a warning', score: 1, effects: { 'on-call sleep': 5 }, feedback: 'Better than instant expiry, but nobody reads warnings, and production quietly runs with a setting nobody chose.' },
            { label: 'Leave it; the value is set correctly in production', score: 0, effects: { 'on-call sleep': -20 }, feedback: 'Until someone edits it. Validation is cheap insurance.' }
          ] }
      ],
      outro: 'Running a service for real: settings validated at start-up, health and readiness kept separate, and a shutdown that finishes what it started.' }
  ],

  flashcards: [
    { q: 'How should a Go service read its configuration?', a: 'Once, at start-up, into a typed `Config` struct: defaults for optional settings, validation for all, and a refusal to start (listing every problem) if anything is wrong.' },
    { q: 'Liveness vs readiness?', a: 'Liveness: is the process alive? (failing it gets you restarted). Readiness: should this instance get traffic right now? (failing it takes you out of rotation).' },
    { q: 'What does `srv.Shutdown(ctx)` do?', a: 'Stops accepting new connections, closes idle ones and waits for in-flight requests to finish, until they are done or `ctx` expires.' },
    { q: 'What does `ListenAndServe` return after `Shutdown` is called?', a: '`http.ErrServerClosed`, immediately. It is expected, so do not treat it as a fatal error.' },
    { q: 'What does `signal.NotifyContext` give you?', a: 'A context that is cancelled when one of the listed signals (such as SIGTERM or Ctrl+C) arrives.' },
    { q: 'Why build Go images in two stages?', a: 'The first stage has the toolchain to compile; the final image holds only the static binary on a tiny base, so it is smaller and has less to attack.' }
  ],

  glossary: [
    { term: 'Config struct (Go)', def: 'A typed struct holding every setting a service needs, filled once at start-up from environment variables with defaults and validation.', like: 'A pre-flight checklist completed before take-off, not during the flight.', aka: ['config loading'] },
    { term: 'Liveness check', def: 'A cheap endpoint such as `/healthz` that says only "the process is running". If it fails, the platform restarts the instance.', aka: ['liveness probe', '/healthz'] },
    { term: 'Readiness check', def: 'An endpoint such as `/readyz` that says whether this instance should receive traffic now, for example because its database answers and it is not shutting down.', like: 'The open/closed sign on a shop door.', aka: ['readiness probe', '/readyz'] },
    { term: 'Graceful shutdown', def: 'Stopping a service by refusing new work, finishing in-flight requests within a time limit, releasing resources, then exiting.', like: 'Turning the shop sign to "Closed" and serving the customers already inside.' },
    { term: 'signal.NotifyContext', def: 'A function in Go’s `os/signal` package that returns a context cancelled when chosen OS signals (such as SIGTERM) arrive.' },
    { term: 'http.ErrServerClosed', def: 'The error `ListenAndServe` returns after `Shutdown` or `Close` is called. It means "stopped on purpose", not a failure.' },
    { term: 'Multi-stage build', def: 'A Dockerfile with several `FROM` stages, where a later, smaller stage copies only the built output from an earlier one.', like: 'Building furniture in the workshop and delivering only the finished chair.', aka: ['multi-stage Dockerfile'] },
    { term: 'Distroless image', def: 'A container base image with only what a program needs at runtime (certificates, time zones, a non-root user) and no shell or package manager.', aka: ['distroless'] }
  ],

  takeaways: [
    'Config: load once from env vars, default what can be defaulted, validate everything, refuse to start on errors.',
    '`/healthz` = alive (no dependencies). `/readyz` = send me traffic (own DB, not shutting down).',
    'Shutdown: SIGTERM → fail readiness → `srv.Shutdown` with a timeout → close the DB → exit.',
    'Ship a static binary (`CGO_ENABLED=0`) in a multi-stage, distroless image, as non-root.'
  ],

  links: [
    { label: 'os/signal package documentation', url: 'https://pkg.go.dev/os/signal' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.boss('go-services', {
  title: 'The On-Call Gopher',
  intro: 'It is your first on-call week, and a grumpy gopher is reviewing every PR you open. Route requests, decode JSON safely, wrap middleware in the right order, keep your SQL injection-proof and shut down without a single 502.',
  questions: [
    { type: 'cloze', code: true, prompt: 'Register and implement the delete endpoint.',
      text: `
        mux.HandleFunc("{{DELETE}} /v1/links/{code}", h.delete)

        func (h *LinkHandler) delete(w http.ResponseWriter, r *http.Request) {
            err := h.store.Delete(r.Context(), r.{{PathValue}}("code"))
            if errors.Is(err, ErrNotFound) {
                writeError(w, http.StatusNotFound, "link not found")
                {{return}}
            }
            // ...
            w.WriteHeader(http.{{StatusNoContent}})
        }`,
      distractors: ['REMOVE', 'URL.Query', 'continue', 'StatusOK'],
      explain: 'Go 1.22 patterns start with the method; `PathValue` reads the wildcard; every error branch ends with `return`; a successful delete with no body is `204 No Content`.' },

    { type: 'bucket', prompt: 'Which status code does each situation deserve?', buckets: ['400', '401', '409', '503'],
      items: [['Body is `{"url": 42}` (wrong type)', 0], ['Body contains an unknown field and unknown fields are disallowed', 0], ['No `Authorization` header on a protected route', 1], ['The bearer token’s signature does not verify', 1], ['Custom short code already taken', 2], ['`/readyz` while the instance is shutting down', 3], ['`/readyz` when the database ping times out', 3]],
      explain: 'Unreadable input is 400; missing or bad credentials are 401; a clash with existing data is 409; "not right now, try another instance" is 503.' },

    { type: 'spot', prompt: 'Tap the line that makes this endpoint unsafe.',
      code: { lang: 'go', src: `
        func (h *ReportHandler) list(w http.ResponseWriter, r *http.Request) {
            sort := r.URL.Query().Get("sort")
            q := "SELECT id, name FROM reports ORDER BY " + sort
            rows, err := h.db.QueryContext(r.Context(), q)
            if err != nil {
                writeError(w, http.StatusInternalServerError, "internal error")
                return
            }
            defer rows.Close()
            // ...
        }` },
      lines: [3],
      explain: 'User input is glued into SQL. Placeholders cannot stand in for column names, so check `sort` against a fixed allow-list (`"name"`, `"created_at"`) and use only those strings.' },

    { type: 'order', prompt: 'Order the middleware from outermost to innermost.',
      items: ['RequestID', 'Logging', 'Recover', 'CORS', 'ServeMux', 'Auth on protected routes'],
      explain: 'The ID must exist before anything logs; logging and recovery wrap everything they observe or protect; CORS answers preflights before the mux replies 405; auth only wraps the routes that need it.' },

    { type: 'mcq', q: 'A handler decodes into `map[string]any`, and order IDs like `9007199254740993` come out one less than sent. Best fix?',
      options: ['Decode into a typed struct, or send the ID as a JSON string', 'Call `json.Unmarshal` twice to double-check the number', 'Use `DisallowUnknownFields` on the decoder', 'Raise the `MaxBytesReader` limit for the body'],
      answer: 0,
      why: [null, 'It will produce the same rounded `float64` both times.', 'That rejects unknown keys; it does not change how numbers decode.', 'Size limits have nothing to do with number precision.'],
      explain: 'Into `any`, JSON numbers become `float64`, exact only up to 2⁵³. A typed `int64` field (or a string ID) keeps every digit.' },

    { type: 'tf', statement: '`sql.Open` can return no error even when the database password is wrong.', answer: true,
      explain: '`sql.Open` only prepares the pool. A real connection, and the password check, happens on first use. Call `PingContext` at start-up to fail fast.' },

    { type: 'ab', q: 'Which `main` shuts down gracefully?',
      a: { lang: 'go', label: 'Fatal', src: `
        go func() { log.Fatal(srv.ListenAndServe()) }()
        <-ctx.Done()
        srv.Shutdown(context.Background())` },
      b: { lang: 'go', label: 'ErrServerClosed', src: `
        go func() {
            err := srv.ListenAndServe()
            if err != nil && !errors.Is(err, http.ErrServerClosed) {
                logger.Error("serve", "err", err)
                os.Exit(1)
            }
        }()
        <-ctx.Done()
        c, cancel := context.WithTimeout(context.Background(), 20*time.Second)
        defer cancel()
        srv.Shutdown(c)` },
      answer: 'b',
      explain: 'The version that checks for `http.ErrServerClosed` lets `Shutdown` finish waiting for in-flight requests, and its timeout keeps a stuck request from blocking forever. The `log.Fatal` version exits the instant shutdown starts.' },

    { type: 'match', prompt: 'Match the Go tool to the job.',
      pairs: [['`http.MaxBytesReader`', 'Cap how much of the body can be read'], ['`errors.Join`', 'Report every bad config setting at once'], ['`debug.Stack()`', 'Capture where a panic happened'], ['`r.WithContext(ctx)`', 'Pass a request ID down the chain'], ['`tx.Commit()`', 'Make a group of changes permanent'], ['`signal.NotifyContext`', 'Turn SIGTERM into a cancelled context']] },

    { type: 'multi', q: 'A reviewer is checking your list query. Which of these are real bugs?',
      options: ['No `defer rows.Close()` after `QueryContext`', '`rows.Err()` is never checked after the loop', 'The query uses `$1` instead of `?` on PostgreSQL', 'The repository returns `ErrNotFound` instead of `sql.ErrNoRows`', 'The query is built with `fmt.Sprintf` and a user-supplied name'],
      answers: [0, 1, 4],
      explain: 'Unclosed rows leak connections, an unchecked `rows.Err()` hides mid-loop failures, and `Sprintf` invites injection. `$1` is correct for PostgreSQL, and translating to a domain error is good practice.' },

    { type: 'short', q: 'Which `context` helper do you use to attach a value such as a request ID to a context?', accept: ['WithValue', 'context.WithValue'], hint: 'context.With…',
      explain: '`context.WithValue(parent, key, value)` returns a child context carrying the value. Use an unexported key type to avoid collisions.' },

    { type: 'cloze', text: 'In a Dockerfile, build with `{{CGO_ENABLED=0}}` for a static binary, ship it in a {{distroless}} image as a non-root user, and use the {{exec}} form of `ENTRYPOINT` so the binary receives SIGTERM.',
      distractors: ['GOOS=linux', 'full Ubuntu', 'shell'],
      explain: 'A static binary runs on a nearly empty base; distroless removes the shell and package manager; the exec form makes your binary process 1, so signals reach it directly.' },

    { type: 'estimate', q: '`http.MaxBytesReader(w, r.Body, 1<<20)` allows at most how many bytes?', answer: 1048576, unit: 'bytes', tolerance: 2, min: 1000, max: 1e9,
      explain: '`1<<20` is 2²⁰ = 1,048,576 bytes, one mebibyte (MiB). It is a common default for JSON APIs; pick what suits the endpoint.' }
  ]
});

KS.sheet('go-services', {
  title: 'Building Services in Go: cheat sheet',
  sections: [
    { title: 'Routing (Go 1.22+)',
      md: `\`\`\`go
        mux := http.NewServeMux()
        mux.HandleFunc("POST /v1/links", h.create)
        mux.HandleFunc("GET /v1/links/{code}", h.get)
        mux.HandleFunc("GET /files/{path...}", h.file)
        mux.HandleFunc("GET /{$}", h.home)
        code := r.PathValue("code")
        \`\`\`
        Wrong method on a known path → **405** (with \`Allow\`). No match → **404**. GET also matches HEAD. Handlers are methods on a struct holding their dependencies.` },

    { title: 'Responses and status codes',
      md: `Order: \`w.Header().Set\` → \`w.WriteHeader\` → body. **\`return\` after every error.**

        | Code | Use |
        |---|---|
        | 200 / 201 / 204 | OK / created (+ Location) / no body |
        | 400 | Bad JSON, wrong type, unknown field |
        | 401 / 403 | No or bad token / known but not allowed |
        | 404 / 409 | Not found / clashes with current state |
        | 413 / 422 | Too big / values break rules |
        | 429 | Rate limit hit |
        | 500 / 503 | Our bug (generic message) / not ready |

        Every error: \`{"message": "…"}\`.` },

    { title: 'JSON in safely',
      md: `\`\`\`go
        r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
        dec := json.NewDecoder(r.Body)
        dec.DisallowUnknownFields()
        if err := dec.Decode(&req); err != nil { /* 400 */ }
        if errs := req.validate(now); len(errs) > 0 { /* 422 */ }
        \`\`\`
        Tags: \`json:"name,omitempty"\`, \`json:"-"\`. Only **exported** fields count. Times are RFC 3339 with a zone. Money in integer pence. Big IDs as strings. Use \`*int\` for "missing vs zero".` },

    { title: 'Middleware',
      md: `Shape: \`func(next http.Handler) http.Handler\`.

        Order: **RequestID → Logging → Recover → CORS → mux → Auth (per route)**.

        - Request ID in context (unexported key type) + \`X-Request-ID\` header
        - \`slog.New(slog.NewJSONHandler(os.Stdout, nil))\`, always log \`request_id\`
        - Recover: \`defer\` + \`recover()\` + \`debug.Stack()\` → 500. Does not cover other goroutines
        - Auth: \`strings.CutPrefix(h, "Bearer ")\` → verify → user in context
        - Never log tokens, cookies or passwords` },

    { title: 'database/sql',
      md: `- \`sql.Open\` (no connection) → pool limits → \`PingContext\`
        - Always \`...Context\` methods, always placeholders (\`$1\` Postgres, \`?\` MySQL/SQLite)
        - \`defer rows.Close()\`, loop \`rows.Next()\`, \`Scan\`, then check \`rows.Err()\`
        - \`sql.ErrNoRows\` → your \`ErrNotFound\` → 404
        - Tx: \`BeginTx\` → \`defer tx.Rollback()\` → \`tx.ExecContext\`… → \`tx.Commit()\`
        - Instances × max conns ≤ what the DB allows
        - Schema changes = numbered migrations; never edit one that has run; expand then contract` },

    { title: 'Config, health, shutdown, Docker',
      md: `- \`Load(os.Getenv)\` once → typed \`Config\`, defaults, validate, \`errors.Join\`, refuse to start
        - \`/healthz\`: alive, no dependencies. \`/readyz\`: own DB + not shutting down, else **503**
        - \`signal.NotifyContext(ctx, os.Interrupt, syscall.SIGTERM)\` → fail readiness → \`srv.Shutdown(timeoutCtx)\` → close DB
        - \`http.ErrServerClosed\` is normal
        - Dockerfile: multi-stage, \`CGO_ENABLED=0\`, distroless, \`USER nonroot\`, exec-form \`ENTRYPOINT\`` }
  ]
});

