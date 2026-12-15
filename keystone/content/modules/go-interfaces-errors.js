/* Keystone — module: go-interfaces-errors ("Interfaces & Errors")
 * World: Go in Practice. Go’s two most important design tools. */

KS.lesson('go-interfaces', {
  eli5: 'A Go interface is a short list of methods; any type that has those methods fits automatically, which lets you swap a real email sender for a fake one without changing the code that uses it.',

  cards: [
    { kind: 'concept', title: 'The test that sent real emails',
      body: `In the \`notifications\` service, the handler for "order shipped" calls \`emailClient.Send(…)\` directly. Its tests therefore send **real emails** through a real provider. They are slow, they fail when the provider has a bad day, and once, embarrassingly, a test address turned out to be a real customer’s.

        The fix is a Go **interface**: describe *what* the handler needs ("something that can send a message") instead of *which* concrete client it uses. Production passes the real client; tests pass a fake that just records calls.

        Go interfaces are smaller and more relaxed than in Java or C#, and they are behind half the "nit:" comments you will get in Go code review.` },

    { kind: 'metaphor', title: 'A plug socket',
      body: `A wall socket does not keep a list of approved appliances. It just has a **shape**. Anything with a matching plug works: a kettle, a lamp, a phone charger made years after the socket was installed.

        A Go interface is that socket shape: a list of method signatures. Any type that happens to have those methods **fits automatically**. The type never says "I implement this"; nobody registers anything.

        That is why a library written long before your code can still accept your types, and why you can invent a fake for a test in five lines.

        Where the metaphor stops: the check happens at **compile time**. Pass something without the right methods and the build fails, not the kettle.` },

    { kind: 'code', title: 'Satisfied without saying so',
      body: 'No `implements` keyword anywhere. Tap the lines.',
      code: { lang: 'go', src: `
        type Notifier interface {
            Notify(ctx context.Context, to, msg string) error
        }

        type EmailSender struct{ apiKey string }

        func (e *EmailSender) Notify(ctx context.Context,
            to, msg string) error {
            // call the email provider…
            return nil
        }

        // compile-time check, optional but common:
        var _ Notifier = (*EmailSender)(nil)`,
        notes: {
          1: 'An interface type is just a set of method signatures. This one has a single method, which is typical in Go.',
          5: '`EmailSender` never mentions `Notifier`. It does not need to import the package that defines it.',
          7: 'Because the method has a **pointer receiver**, it is `*EmailSender` (not `EmailSender`) that satisfies `Notifier`. That is the method-set rule from the previous module.',
          14: 'This line costs nothing at runtime and makes the build fail if `*EmailSender` ever stops satisfying `Notifier`.'
        } } },

    { kind: 'concept', title: 'Small interfaces: io.Reader and io.Writer',
      body: `The two most used interfaces in Go have **one method each**:

        \`\`\`go
        type Reader interface { Read(p []byte) (n int, err error) }
        type Writer interface { Write(p []byte) (n int, err error) }
        \`\`\`

        Files, network connections, HTTP request bodies, gzip streams, \`bytes.Buffer\` and \`strings.Reader\` are all Readers. \`http.ResponseWriter\`, files and buffers are Writers. So one function that takes an \`io.Reader\` works with all of them.

        Bigger interfaces are built by combining small ones: \`io.ReadCloser\` is Reader plus \`Close()\`, which is exactly what \`r.Body\` is.

        A Go proverb sums it up: **"The bigger the interface, the weaker the abstraction."** Fewer methods means more types can satisfy it, and fakes stay tiny.` },

    { kind: 'code', title: 'One function, many sources',
      body: 'Because it accepts an `io.Reader`, this works on a file, a request body or a string in a test.',
      code: { lang: 'go', src: `
        func CountLines(r io.Reader) (int, error) {
            sc := bufio.NewScanner(r)
            n := 0
            for sc.Scan() {
                n++
            }
            return n, sc.Err()
        }

        f, _ := os.Open("orders.csv")
        CountLines(f)                        // a file
        CountLines(req.Body)                 // an HTTP body
        CountLines(strings.NewReader("a\\nb")) // a test`,
        notes: {
          1: 'Accept the **smallest** interface that does the job. This function only ever reads, so it asks for nothing more.',
          7: 'Always check the scanner’s error after the loop; `Scan` returning false can mean "finished" or "failed".',
          10: 'Ignoring the error here is only to keep the example short. Never in real code.',
          13: 'In tests you rarely need real files. `strings.NewReader` is a Reader too.'
        } } },

    { kind: 'concept', title: 'Accept interfaces, return structs',
      body: `Two Go habits that work together:

        **1. Define the interface where it is used**, in the consumer’s package, not next to the implementation. The \`orders\` package needs to check postcodes, so \`orders\` declares exactly what it needs:

        \`\`\`go
        package orders
        type PostcodeChecker interface {
            Valid(ctx context.Context, postcode string) (bool, error)
        }
        \`\`\`

        **2. Constructors return concrete types.** \`addresslookup.New(…)\` returns \`*addresslookup.Client\`, a struct with all its methods. Callers decide which slice of it they need.

        This is the opposite of Java habits (\`UserService\` interface plus \`UserServiceImpl\`). In Go, a producer-side interface with one implementation is usually a review comment waiting to happen.` },

    { kind: 'diagram', title: 'The consumer owns the interface',
      body: '`orders` defines `PostcodeChecker`. Both the real client and the test fake fit it, and neither imports `orders`.',
      nodes: [
        { id: 'svc', label: 'orders.Service', icon: '📦', x: 1, y: 0, tone: 'accent' },
        { id: 'if', label: 'orders.PostcodeChecker', icon: '🔌', x: 1, y: 1, tone: 'good' },
        { id: 'real', label: '*addresslookup.Client', icon: '🌐', x: 0, y: 2 },
        { id: 'fake', label: 'fakeChecker (in test)', icon: '🧪', x: 2, y: 2, tone: 'info' }
      ],
      edges: [
        { from: 'svc', to: 'if', label: 'depends on' },
        { from: 'real', to: 'if', label: 'satisfies', dashed: true },
        { from: 'fake', to: 'if', label: 'satisfies', dashed: true }
      ],
      caption: 'Dependencies point at the small interface. main.go passes the real client; tests pass the fake.' },

    { kind: 'code', title: 'The empty interface, assertions and switches',
      body: '`any` (the empty interface, `interface{}`) has no methods, so every value fits. To use the value you must ask what is inside. Tap the lines.',
      code: { lang: 'go', src: `
        var v any = decodeClaim(token) // could be anything

        s, ok := v.(string)            // type assertion
        if !ok {
            return errors.New("claim is not a string")
        }

        n := v.(float64)               // panics if wrong!

        switch x := v.(type) {         // type switch
        case string:
            fmt.Println("string", x)
        case float64:
            fmt.Println("number", x)
        default:
            fmt.Printf("unexpected %T\\n", x)
        }`,
        notes: {
          1: 'You meet `any` with decoded JSON (`map[string]any`), JWT claims and logging. Each use throws away type checking, so keep it at the edges.',
          3: 'The **comma-ok** assertion: `ok` is false if `v` does not hold a string. No panic.',
          8: 'The single-value form **panics** on a mismatch. Only use it when a mismatch is truly a bug.',
          10: 'A **type switch** branches on the dynamic type. Inside each case, `x` already has that type. JSON numbers decode into `any` as `float64`.'
        } } },

    { kind: 'pitfall', title: 'The nil interface trap',
      body: `An interface value holds two things: a **type** and a **value**. It is \`nil\` only when **both** are empty. This bites when you return a typed nil pointer:

        \`\`\`go
        func validate(o Order) error {
            var verr *ValidationError       // nil pointer
            if o.Qty <= 0 {
                verr = &ValidationError{Field: "qty"}
            }
            return verr // never nil as an error!
        }
        \`\`\`

        Even for a valid order, the returned \`error\` holds *(type \`*ValidationError\`, value nil)*, so \`err != nil\` is **true**, and a perfectly good order is rejected.

        The fix: return a literal \`nil\` on the success path. Never return a concrete pointer variable through an interface return type.` },

    { kind: 'tip', title: 'What to search for',
      body: `Searches that help with interface questions at work:

        - \`go accept interfaces return structs\`
        - \`go define interface at consumer\`
        - \`go io.Reader io.Writer explained\`
        - \`go type switch vs type assertion\`
        - \`go nil interface not nil typed nil pointer\`

        Official reading: **Effective Go** (the Interfaces section), the **Go FAQ** entry "Why is my nil error value not equal to nil?", and the **\`io\` package docs** on pkg.go.dev. The Practice page has an exercise for this: **05-notifier** (interfaces and fakes).` }
  ],

  activities: [
    { type: 'tf', after: 2, statement: 'For `*EmailSender` to be usable as a `Notifier`, its declaration must say that it implements `Notifier`.', answer: false,
      explain: 'Go interfaces are satisfied **implicitly**. Having the right methods is enough; there is no `implements` keyword. A `var _ Notifier = (*EmailSender)(nil)` line is an optional compile-time check, not a declaration.' },

    { type: 'short', after: 3, q: 'The `io.Writer` interface has exactly one method. What is it called?', accept: ['Write'],
      explain: '`Write(p []byte) (n int, err error)`. Files, buffers, network connections and `http.ResponseWriter` all have it, so anything that writes to an `io.Writer` can write to any of them.' },

    { type: 'bucket', after: 4, prompt: 'Can you pass it to a function that takes an `io.Reader`?',
      buckets: ['Yes, it is an io.Reader', 'No'],
      items: [['`*os.File` from `os.Open`', 0], ['`r.Body` in an HTTP handler', 0], ['`strings.NewReader("hi")`', 0], ['`*bytes.Buffer`', 0], ['A plain `string`', 1], ['A `[]byte`', 1], ['`http.ResponseWriter`', 1]],
      explain: 'Anything with a `Read([]byte) (int, error)` method qualifies. Strings and byte slices have no methods, so wrap them in `strings.NewReader` or `bytes.NewReader`. `http.ResponseWriter` has `Write`, not `Read`: it is an `io.Writer`.' },

    { type: 'spot', prompt: 'Valid orders are being rejected with "invalid order". Tap the line that causes it.',
      code: { lang: 'go', src: `
        func check(o Order) error {
            var problem *ValidationError
            if o.Qty <= 0 {
                problem = &ValidationError{Field: "qty"}
            }
            if o.Postcode == "" {
                problem = &ValidationError{Field: "postcode"}
            }
            return problem
        }

        if err := check(order); err != nil {
            return fmt.Errorf("invalid order: %w", err)
        }` },
      lines: [9],
      explain: 'Line 9 returns a typed nil pointer as an `error`. The interface then holds a type (`*ValidationError`) and is **not** nil, so line 12 always sees an error. Return `nil` explicitly when there is no problem.' },

    { type: 'ab', q: 'You are writing the `addresslookup` package. Which constructor is better Go?',
      a: { lang: 'go', label: 'Returns interface', src: `
        type Client interface {
            Valid(ctx context.Context, pc string) (bool, error)
            Lookup(ctx context.Context, pc string) (Address, error)
        }

        func New(baseURL string) Client {
            return &httpClient{baseURL: baseURL}
        }` },
      b: { lang: 'go', label: 'Returns struct', src: `
        type Client struct {
            baseURL string
            http    *http.Client
        }

        func New(baseURL string) *Client {
            return &Client{baseURL: baseURL, http: &http.Client{}}
        }` },
      answer: 'b',
      explain: '**Accept interfaces, return structs.** Returning the concrete `*Client` keeps every method visible and lets each consumer define the tiny interface it needs (for example `orders.PostcodeChecker` with only `Valid`). A producer-side interface with one implementation adds indirection and forces every fake to implement both methods.' },

    { type: 'cloze', code: true, text: 'switch v := claim.{{(type)}} {\ncase {{string}}:\n    roles = []string{v}\ncase []any:\n    roles = toStrings(v)\n{{default}}:\n    return fmt.Errorf("unexpected roles claim %T", v)\n}',
      distractors: ['(any)', 'interface{}', 'else', '.type'],
      explain: 'A type switch uses `x.(type)`, which only works inside `switch`. Each `case` names a type, and `v` has that type inside the case. `default` handles anything unexpected; `%T` prints the dynamic type, which is handy in error messages.' },

    { type: 'order', prompt: 'The `notifications` handler calls a concrete email client, so its tests send real emails. Put the refactor in order.',
      items: ['In the handler’s package, declare a small `Notifier` interface with just the method it calls', 'Change the handler struct’s field from `*email.Client` to `Notifier`', 'Make the handler’s constructor accept a `Notifier`', 'In `main.go`, pass the real `*email.Client` (it already fits)', 'In tests, pass a fake that records the messages it was asked to send'],
      explain: 'Define the need, depend on it, inject it. Notice the email client never changes: it already has the method, so it satisfies the new interface implicitly.' },

    { type: 'mcq', q: '`v` holds a `float64`. What happens when the code runs `s := v.(string)`?',
      options: ['It panics with an interface conversion error', '`s` becomes the number formatted as a string', '`s` becomes `""` and execution carries on', 'The compiler rejects the line'],
      answer: 0,
      why: [null, 'Assertions never convert values; they only check what is inside.', 'That is what the comma-ok form gives you (`s, ok := v.(string)`), with `ok` false.', 'The compiler cannot know what `v` holds at runtime, so it accepts the line.'],
      explain: 'The single-value assertion panics on a mismatch. Use `s, ok := v.(string)` or a type switch whenever the value comes from outside (JSON, tokens, config).' },

    { type: 'scenario', title: 'Review: the twelve-method interface',
      intro: 'You are reviewing a PR in `accounts-auth`. It adds `type UserService interface` with **twelve methods** next to its only implementation, `userServiceImpl`, and every handler depends on `UserService`.',
      meters: { 'code clarity': 50, 'test speed': 40 },
      steps: [
        { text: 'The author says the interface is "so we can mock it". What is the main problem with it?',
          choices: [
            { label: 'Every fake must implement all twelve methods, even for a handler that calls one', score: 2, effects: { 'code clarity': 10 }, feedback: 'Exactly. Big interfaces make fakes painful, so people reach for generated mocks, and tests become hard to read.' },
            { label: 'Interfaces are slow in Go', score: 0, effects: { 'code clarity': -10 }, feedback: 'The cost of an interface call is negligible for this kind of code. The problem is design, not speed.' },
            { label: 'The name should be `IUserService`', score: 0, effects: { 'code clarity': -5 }, feedback: 'Go does not use an `I` prefix. And the name is not the real issue.' }
          ] },
        { text: 'What do you suggest instead?',
          choices: [
            { label: 'Export the concrete `*users.Service` and let each handler package declare the one or two methods it needs', score: 2, effects: { 'code clarity': 20, 'test speed': 25 }, feedback: 'Consumer-side interfaces: the password-reset handler needs a `UserFinder` with one method, and its fake is four lines.' },
            { label: 'Split the twelve methods into three interfaces of four, all in the users package', score: 1, effects: { 'code clarity': 5, 'test speed': 10 }, feedback: 'Smaller is better, but the producer is still guessing what consumers need. Let the consumers say.' },
            { label: 'Delete all interfaces and test the handlers against a real database', score: 0, effects: { 'test speed': -25 }, feedback: 'Some integration tests are valuable, but handler unit tests should not need a database to check a 404.' }
          ] },
        { text: 'The author asks how they will know if the concrete service stops satisfying a handler’s interface.',
          choices: [
            { label: 'The build fails in `main.go`, where the concrete service is passed to the handler constructor', score: 2, effects: { 'code clarity': 10 }, feedback: 'Implicit does not mean unchecked: the compiler checks the method set wherever a value is assigned to an interface.' },
            { label: 'They will find out at runtime from a panic', score: 0, effects: { 'code clarity': -10 }, feedback: 'Interface satisfaction is checked at compile time. Only type assertions can fail at runtime.' }
          ] }
      ],
      outro: '**Small interfaces, declared by the code that uses them.** Return concrete types and let the compiler do the matching.' }
  ],

  flashcards: [
    { q: 'How does a Go type satisfy an interface?', a: 'Implicitly: by having all the interface’s methods with matching signatures. There is no implements keyword.' },
    { q: 'What does "accept interfaces, return structs" mean?', a: 'Functions take the smallest interface they need as parameters, and constructors return concrete types, leaving consumers to define their own interfaces.' },
    { q: 'Where should a Go interface usually be declared?', a: 'In the package that uses it (the consumer), listing only the methods that package calls.' },
    { q: 'Type assertion: single-value vs comma-ok?', a: '`v.(T)` panics if v does not hold a T. `t, ok := v.(T)` returns ok == false instead.' },
    { q: 'When is an interface value nil?', a: 'Only when both its dynamic type and value are nil. A nil *T stored in an error is not a nil error.' },
    { q: 'What is the empty interface?', a: '`interface{}`, also spelled `any`: an interface with no methods, so every type satisfies it.' }
  ],

  glossary: [
    { term: 'Go interface', def: 'A Go type listing method signatures. Any type with those methods satisfies it automatically, checked at compile time.', like: 'A socket shape: anything with the right plug fits.', aka: ['interface type'] },
    { term: 'Implicit satisfaction', def: 'Go’s rule that a type satisfies an interface just by having its methods, with no declaration linking the two.', aka: ['structural typing'] },
    { term: 'io.Reader', def: 'The standard one-method interface for reading bytes: `Read(p []byte) (n int, err error)`. Files, request bodies and buffers implement it.', aka: ['io.Writer', 'Reader (Go)'] },
    { term: 'Consumer-side interface', def: 'An interface declared in the package that uses it, listing only the methods that package needs.', like: 'A job advert written by the team that is hiring, not by the candidates.' },
    { term: 'Empty interface', def: 'An interface with no methods, `interface{}` or `any`, which every value satisfies. Using its contents requires a type assertion or switch.', aka: ['interface{}'] },
    { term: 'Type assertion', def: 'An expression `x.(T)` that extracts the concrete type T from an interface value. Panics on mismatch unless you use the comma-ok form.' },
    { term: 'Type switch', def: 'A `switch v := x.(type)` statement that branches on the dynamic type held in an interface value.' },
    { term: 'Typed nil', def: 'An interface holding a nil pointer of a concrete type. It is not equal to nil, a classic source of "err != nil" surprises.', aka: ['nil interface trap'] }
  ],

  takeaways: [
    'Interfaces are satisfied **implicitly**: having the methods is enough.',
    'Keep interfaces **small** and declare them **where they are used**.',
    '**Accept interfaces, return structs.**',
    'Prefer comma-ok assertions and type switches; return a literal `nil` for "no error".'
  ],

  links: [
    { label: 'io package docs', url: 'https://pkg.go.dev/io' },
    { label: 'Effective Go', url: 'https://go.dev/doc/effective_go' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.lesson('go-errors', {
  eli5: 'In Go a failure is just a value a function returns; you check it, add a note about what you were doing, pass it up, and at the top decide what the user should see.',

  cards: [
    { kind: 'concept', title: '"error: not found" at 3am',
      body: `You are on call. The only log line is:

        \`\`\`text
        level=ERROR msg="request failed" err="not found"
        \`\`\`

        Not found… what? An order? A customer? A postcode at \`address-lookup\`? A row in a table? You have nothing to search for.

        Now compare a well-handled error from the same request:

        \`\`\`text
        err="create shipment ord_9: lookup postcode \\"ZZ9 9ZZ\\": address-lookup: not found"
        \`\`\`

        Same failure, but it reads like a breadcrumb trail. Go has **no exceptions**: errors are ordinary values you return, check and add context to by hand. That is more typing, and the payoff is exactly this kind of log line.` },

    { kind: 'metaphor', title: 'A parcel with depot labels',
      body: `Think of an error as a **parcel** travelling back up your call stack. The original failure is sealed inside: \`sql: no rows in result set\`.

        At each depot (each function on the way up) a worker can **wrap** it in a new layer of paper and write what they were doing: *"query orders"*, then *"get order ord_9"*. The label on the outside grows into a full story, but **the original is still inside**.

        At the top, someone can open the layers to look for a specific thing (\`errors.Is\`: "is there a *not found* in here?") or for a kind of thing (\`errors.As\`: "is there a *validation error* in here? hand it to me").

        Where it stops: if a depot re-labels without keeping the parcel inside (\`%v\` instead of \`%w\`), the original is lost for good.` },

    { kind: 'code', title: 'Returning and checking errors',
      body: 'The shape you will write hundreds of times a week. Tap the lines.',
      code: { lang: 'go', src: `
        type error interface {
            Error() string
        }

        func LoadConfig(path string) (Config, error) {
            data, err := os.ReadFile(path)
            if err != nil {
                return Config{}, fmt.Errorf("read config: %w", err)
            }
            var c Config
            if err := json.Unmarshal(data, &c); err != nil {
                return Config{}, fmt.Errorf("parse config: %w", err)
            }
            return c, nil
        }`,
        notes: {
          1: '`error` is a built-in **interface** with one method. Anything with `Error() string` is an error.',
          5: 'By convention the error is the **last** return value.',
          7: '`if err != nil` immediately after the call, then **return early**. The happy path reads straight down the left edge.',
          8: 'On failure, return zero values for the rest. Callers must not trust them when `err` is non-nil.',
          14: '`nil` means success.'
        } } },

    { kind: 'code', title: 'Wrapping with %w',
      body: 'Add context on the way up. Tap the lines.',
      code: { lang: 'go', src: `
        func (s *Service) Ship(ctx context.Context, id string) error {
            o, err := s.store.Get(ctx, id)
            if err != nil {
                return fmt.Errorf("get order %s: %w", id, err)
            }
            if err := s.couriers.Book(ctx, o); err != nil {
                return fmt.Errorf("book courier: %v", err)
            }
            return nil
        }`,
        notes: {
          4: '`%w` **wraps**: the message includes the original, *and* the original stays reachable for `errors.Is` and `errors.As`. Say what *you* were doing, with the key ID.',
          7: '`%v` only copies the **text**. The chain is cut, so nobody above can check what kind of error this was. Use it only when you deliberately want to hide the cause.'
        } },
      note: 'Style: lower case, no full stop, no "failed to" or "error:" prefixes (the chain would read "failed to: failed to: …"). The result reads like `book courier: courier api: timeout`.' },

    { kind: 'code', title: 'Sentinel errors and errors.Is',
      body: 'A **sentinel** is a named error value that callers can check for. Tap the lines.',
      code: { lang: 'go', src: `
        package store

        var ErrNotFound = errors.New("not found")

        func (s *OrderStore) Get(ctx context.Context,
            id string) (*Order, error) {
            row := s.db.QueryRowContext(ctx, query, id)
            var o Order
            err := row.Scan(&o.ID, &o.Total)
            if errors.Is(err, sql.ErrNoRows) {
                return nil, ErrNotFound
            }
            if err != nil {
                return nil, fmt.Errorf("query order: %w", err)
            }
            return &o, nil
        }`,
        notes: {
          3: 'Exported, named `ErrSomething`, created once at package level. Callers compare against **this exact value**.',
          10: '`errors.Is` walks the whole wrapped chain looking for a match. `err == sql.ErrNoRows` would miss it if anything had wrapped it.',
          11: 'Translate the database’s error into **your** vocabulary. Callers of the store should not need to know it is SQL underneath.'
        } } },

    { kind: 'code', title: 'Custom error types and errors.As',
      body: 'When callers need **details**, not just "which error", use a type. Tap the lines.',
      code: { lang: 'go', src: `
        type ValidationError struct {
            Field  string
            Reason string
        }

        func (e *ValidationError) Error() string {
            return e.Field + ": " + e.Reason
        }

        // somewhere up the stack:
        var verr *ValidationError
        if errors.As(err, &verr) {
            log.Printf("bad field %s", verr.Field)
        }`,
        notes: {
          1: 'A struct carrying structured data about the failure. Fields beat parsing error strings.',
          6: 'A pointer receiver, so `*ValidationError` is the error type. Be consistent: you will check for `*ValidationError` with `errors.As`.',
          11: 'Declare a variable of the type you are looking for.',
          12: '`errors.As` searches the chain for an error of that type and, if found, **fills in** `verr`. Note the `&`: it needs a pointer to your variable.'
        } },
      note: 'The Practice page has an exercise for this: **04-config-errors** (custom error types and errors.As). Sentinels are practised in **02-bank**.' },

    { kind: 'compare', title: 'Which kind of error?',
      body: 'Three styles, all common. Pick by what the caller needs to do.',
      cols: ['Use when', 'Check with'],
      rows: [
        ['Sentinel `var ErrNotFound`', 'Callers only need to know *which* condition', '`errors.Is(err, ErrNotFound)`'],
        ['Custom type `*ValidationError`', 'Callers need *details* (field, limit, retry-after)', '`errors.As(err, &verr)`'],
        ['Plain wrapped error', 'Nobody will branch on it; just log it', '`err != nil`'],
        ['Comparing `err.Error()` strings', 'Never', 'Breaks when wording changes']
      ] },

    { kind: 'code', title: 'Mapping errors to HTTP status codes',
      body: 'The handler is where errors finally meet the outside world. Tap the lines.',
      code: { lang: 'go', src: `
        func (h *Handler) writeErr(w http.ResponseWriter,
            r *http.Request, err error) {
            var verr *orders.ValidationError
            switch {
            case errors.Is(err, store.ErrNotFound):
                writeJSONError(w, 404, "order not found")
            case errors.As(err, &verr):
                writeJSONError(w, 422, verr.Error())
            case errors.Is(err, context.DeadlineExceeded):
                writeJSONError(w, 504, "upstream timeout")
            default:
                h.log.Error("request failed", "err", err,
                    "path", r.URL.Path)
                writeJSONError(w, 500, "internal error")
            }
        }`,
        notes: {
          5: 'Known conditions get specific status codes, decided **in one place** rather than in every handler.',
          8: 'Validation messages are written for users, so they are safe to return.',
          11: 'Anything unexpected: log the **full** chain on the server…',
          14: '…but send the client a generic message. Never `err.Error()` for unknown errors: it can contain SQL, hostnames or IDs.'
        } } },

    { kind: 'pitfall', title: 'Context without secrets',
      body: `Wrapping adds context, and context can leak. Error strings end up in logs, log search tools, alerts and sometimes API responses. So:

        - **Include IDs** you would search for: order ID, user ID, request ID.
        - **Never include secrets**: passwords, tokens, API keys, one-time codes, full card numbers. Not even "just in staging".
        - Be careful with personal data (email addresses, addresses); many teams have rules about what may be logged.
        - **Do not return internal error text to clients.** \`pq: duplicate key value violates unique constraint "users_email_key"\` tells an attacker your table and column names.

        A good test: would you be happy reading this error out loud in a security review?` },

    { kind: 'tip', title: 'Handle each error once',
      body: `An error should be **either** handled **or** returned, not both. This is a common review comment:

        \`\`\`go
        if err != nil {
            log.Printf("get order failed: %v", err) // logged here…
            return err                              // …and again above
        }
        \`\`\`

        Each layer that logs and returns produces another log line for the same failure, and on-call engineers see five errors for one problem.

        So: lower layers **wrap and return**. The top layer (the handler, the job runner) **logs once** with the full chain and decides what to do. The exception is when you deliberately swallow an error (a best-effort cache write): then log it, because nobody else will.` },

    { kind: 'tip', title: 'What to search for',
      body: `When errors confuse you at work:

        - \`go errors.Is vs errors.As\`
        - \`go fmt.Errorf %w vs %v\`
        - \`go sentinel errors vs custom error types\`
        - \`go map errors to http status codes\`
        - \`go handle errors once log or return\`

        Official reading: the Go Blog posts **"Working with Errors in Go 1.13"** and **"Error handling and Go"**, and the **\`errors\` package docs** on pkg.go.dev.` }
  ],

  activities: [
    { type: 'cloze', after: 3, code: true, text: 'cfg, err := LoadConfig(path)\nif err {{!= nil}} {\n    return fmt.Errorf("start server: {{%w}}", err)\n}\nreturn {{nil}}',
      distractors: ['== nil', '%v', '%s', 'err'],
      explain: 'Check `err != nil` right after the call, wrap with `%w` so callers can still inspect the cause, and return `nil` for success.' },

    { type: 'tf', after: 4, statement: 'Once a sentinel error has been wrapped with `%w`, `err == store.ErrNotFound` is false, but `errors.Is(err, store.ErrNotFound)` is still true.', answer: true,
      explain: 'Wrapping makes a new error value, so `==` fails. `errors.Is` unwraps the chain layer by layer and compares each one. Always use `errors.Is` for sentinels.' },

    { type: 'spot', prompt: 'The handler checks `errors.Is(err, store.ErrNotFound)` to return 404, but missing orders now return 500. Tap the line that broke it.',
      code: { lang: 'go', src: `
        func (s *Service) Refund(ctx context.Context, id string) error {
            o, err := s.store.Get(ctx, id)
            if err != nil {
                return fmt.Errorf("get order %s: %v", id, err)
            }
            if !o.Paid {
                return ErrNotPaid
            }
            if err := s.payments.Refund(ctx, o); err != nil {
                return fmt.Errorf("refund payment: %w", err)
            }
            return nil
        }` },
      lines: [4],
      explain: 'Line 4 uses `%v`, which copies only the text and cuts the chain. `errors.Is` can no longer find `ErrNotFound` inside. Change it to `%w`.' },

    { type: 'short', q: 'Which function from the `errors` package finds an error of a particular **type** in the chain and fills in your variable?', accept: ['errors.As', 'As'],
      explain: '`errors.As(err, &target)` searches the chain for an error assignable to the target’s type and stores it there, so you can read fields such as `verr.Field`. `errors.Is` is for comparing against a specific value.' },

    { type: 'bucket', prompt: 'The handler is mapping errors to HTTP status codes. Sort each error.',
      buckets: ['404 Not Found', '409 Conflict', '422 Unprocessable', '500 Internal'],
      items: [['`store.ErrNotFound` for the order ID', 0], ['`*ValidationError{Field: "postcode"}`', 2], ['Email already registered (`ErrEmailTaken`)', 1], ['`sql: connection refused`', 3], ['Order already cancelled, cannot cancel again (`ErrAlreadyCancelled`)', 1], ['Quantity is negative', 2], ['An unexpected nil pointer recovered from', 3]],
      explain: 'Missing things are 404, input that fails validation is 422 (some teams use 400), a request that clashes with the current state is 409, and anything you did not expect is a 500 with a generic message. Some teams map these differently; what matters is doing it consistently in one place.' },

    { type: 'ab', q: 'An unexpected database error reaches the handler. Which response is right?',
      a: { lang: 'go', label: 'Generic message', src: `
        h.log.Error("create user", "err", err,
            "request_id", reqID)
        writeJSONError(w, 500, "internal error, ref "+reqID)` },
      b: { lang: 'go', label: 'Echo the error', src: `
        writeJSONError(w, 500, err.Error())` },
      answer: 'a',
      explain: 'Logging the full chain server-side and returning a generic message with a request ID gives support something to search for, without leaking SQL, table names or hostnames to whoever sent the request.' },

    { type: 'order', prompt: 'A request asks for an order that does not exist. Put the error’s journey in order, from the bottom of the stack to the response.',
      items: ['`row.Scan` returns `sql.ErrNoRows`', 'The store translates it to `store.ErrNotFound`', 'The service wraps it: `get order ord_9: %w`', 'The handler finds it with `errors.Is`', 'The client receives a 404 with a JSON error body'],
      explain: 'Each layer speaks its own language: the database driver, then your store’s sentinel, then context from the service, and only the handler knows about HTTP.' },

    { type: 'mcq', q: 'Which error message follows Go conventions best?',
      options: ['`fmt.Errorf("lookup postcode %q: %w", pc, err)`', '`fmt.Errorf("Failed to lookup postcode!: %w", err)`', '`fmt.Errorf("error: %v", err)`', '`errors.New("lookup failed: " + err.Error())`'],
      answer: 0,
      why: [null, 'Capitals, "failed to" and punctuation read badly once errors are chained, and there is no postcode to search for.', '"error:" adds nothing, and `%v` cuts the chain.', 'String concatenation loses the original error just like `%v`.'],
      explain: 'Lower case, says what this layer was doing, includes the key value (`%q` quotes it), and wraps with `%w` so the cause stays inspectable.' },

    { type: 'scenario', title: 'Ticket: "Unknown postcode returns 500"',
      intro: '**ADDR-88**: *"Calling `GET /postcodes/ZZ99ZZ` on `address-lookup` returns 500 and pages on-call. Unknown postcodes should return 404."* You open the code.',
      meters: { 'on-call happiness': 40, 'API quality': 50 },
      steps: [
        { text: 'The store does `return Address{}, fmt.Errorf("no postcode %s", pc)` when nothing matches. The handler sends 500 for any error. What do you change first?',
          choices: [
            { label: 'Add `var ErrNotFound = errors.New("postcode not found")` and return it (wrapped with `%w` if adding context)', score: 2, effects: { 'API quality': 20 }, feedback: 'Now "not found" is a checkable condition instead of a sentence. Callers can test for it with `errors.Is`.' },
            { label: 'In the handler, check `strings.Contains(err.Error(), "no postcode")`', score: 0, effects: { 'API quality': -15 }, feedback: 'It works until someone rewords the message. String matching on errors is fragile.' },
            { label: 'Return `Address{}, nil` for unknown postcodes', score: 0, effects: { 'API quality': -20 }, feedback: 'Now callers get an empty address and a 200, which is worse than a 500: it looks like success.' }
          ] },
        { text: 'In the handler, how do you map it?',
          choices: [
            { label: '`if errors.Is(err, store.ErrNotFound)` → 404 with a JSON error body; everything else → log and 500', score: 2, effects: { 'on-call happiness': 30, 'API quality': 15 }, feedback: 'Known condition, specific status; unknown condition, logged once with a generic response. On-call stops being paged for user typos.' },
            { label: '`if err == store.ErrNotFound` → 404', score: 1, effects: { 'on-call happiness': 10 }, feedback: 'It works today, but the first time someone wraps the error on the way up, it silently becomes a 500 again. Use `errors.Is`.' }
          ] },
        { text: 'While there, you notice the 500 branch returns `err.Error()` to clients, and one log line includes the caller’s API key. What do you do?',
          choices: [
            { label: 'Return a generic message with a request ID, remove the key from the log, and mention both in the PR description', score: 2, effects: { 'API quality': 15, 'on-call happiness': 5 }, feedback: 'Small, related fixes that reduce risk, called out so the reviewer can see them. If the key was logged in production, raise it with your lead too: it may need rotating.' },
            { label: 'Leave them; they are out of scope for the ticket', score: 1, effects: { 'API quality': -5 }, feedback: 'Scope discipline is good, but at least raise a follow-up ticket. Leaked keys are not a "later" problem.' },
            { label: 'Rewrite all error handling in the service in this PR', score: 0, effects: { 'on-call happiness': -10 }, feedback: 'A giant PR for a small ticket is slow to review and risky to ship. Fix what is related, ticket the rest.' }
          ] }
      ],
      outro: '**Name the conditions callers care about, check them with `errors.Is` or `errors.As`, and decide the status code in one place.**' }
  ],

  flashcards: [
    { q: 'What is Go’s `error` type?', a: 'A built-in interface with one method, `Error() string`. Functions return it as their last value; nil means success.' },
    { q: '%w vs %v in fmt.Errorf?', a: '%w wraps the original so errors.Is and errors.As can still find it. %v only copies its text and breaks the chain.' },
    { q: 'errors.Is vs errors.As?', a: 'Is checks whether a specific error value (a sentinel) is anywhere in the chain. As finds an error of a given type in the chain and assigns it to your variable.' },
    { q: 'Sentinel error vs custom error type?', a: 'A sentinel (`var ErrNotFound = errors.New(...)`) signals which condition. A custom type (a struct with an Error method) carries details such as the field name.' },
    { q: 'What should a handler return for an unexpected error?', a: 'Log the full error once server-side and return a generic 500 message, ideally with a request ID. Never echo err.Error() to the client.' },
    { q: 'What does "handle errors once" mean?', a: 'Either log (handle) an error or return it, not both, so one failure produces one log line at the top.' }
  ],

  glossary: [
    { term: 'error (Go)', def: 'Go’s built-in interface for failures, with a single `Error() string` method. Returned as the last value; nil means success.', aka: ['error interface'] },
    { term: 'Error wrapping', def: 'Adding context to an error while keeping the original inside it, in Go with `fmt.Errorf("doing x: %w", err)`.', like: 'Another layer of parcel paper with a new label, the original still inside.', aka: ['%w', 'wrapped error'] },
    { term: 'Error chain', def: 'The sequence of errors linked by wrapping, from the outermost context down to the original cause. errors.Is and errors.As walk it.' },
    { term: 'Sentinel error', def: 'A named, package-level error value such as `ErrNotFound` that callers check for with errors.Is.', like: 'A specific coloured flag that means one thing.' },
    { term: 'Custom error type', def: 'A type with an `Error() string` method, usually a struct carrying details about a failure, found in the chain with errors.As.', aka: ['error type'] },
    { term: 'errors.Is', def: 'A function that reports whether any error in a chain matches a given error value.' },
    { term: 'errors.As', def: 'A function that finds the first error in a chain of a given type and assigns it to a target variable.' },
    { term: 'Request ID', def: 'A unique ID attached to each incoming request and included in logs and error responses, so a user’s report can be matched to the server’s logs.', aka: ['correlation ID'] }
  ],

  takeaways: [
    '`if err != nil { return …, fmt.Errorf("doing x: %w", err) }`: check, add context, pass up.',
    '**`%w` keeps the chain**; `%v` cuts it. Check with `errors.Is` (values) and `errors.As` (types).',
    'Sentinels for *which* condition, custom types for *details*; never compare error strings.',
    'Map errors to status codes in one place; log once; never leak secrets or internal error text.'
  ],

  links: [
    { label: 'errors package docs', url: 'https://pkg.go.dev/errors' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.lesson('go-defer-panic', {
  eli5: '`defer` schedules a clean-up job to run when a function finishes, however it finishes; panic is Go’s emergency stop for bugs, and recover lets a server catch one so a single bad request does not take everything down.',

  cards: [
    { kind: 'concept', title: '"too many open files"',
      body: `The \`notifications\` service runs fine for two days, then every outbound call fails:

        \`\`\`text
        dial tcp 10.0.4.12:443: socket: too many open files
        \`\`\`

        Restart it and it is fine again… for two days. The cause is a function that calls the template service with \`http.Get\` and returns early on a non-200 status **without closing the response body**. Each leaked body holds a connection (and a file descriptor) open, until the process hits its limit.

        Go’s answer to "clean-up you cannot forget" is \`defer\`. This lesson covers it, plus Go’s emergency stop (\`panic\`) and the safety net (\`recover\`).` },

    { kind: 'metaphor', title: 'A stack of notes by the door',
      body: `Every time you start using something that needs putting away, you write a note and stick it **on top of a pile by the front door**: *"turn off the oven"*, then *"lock the back door"*.

        When you leave, however you leave (calmly, in a hurry, because the fire alarm went off), you work through the pile **from the top down**: the last note written is the first one done.

        That is \`defer\`: each \`defer\` adds a call to the function’s pile, and they run when the function returns, newest first, even if it is returning because of a panic.

        Where it stops: notes are written with today’s facts. Arguments to a deferred call are worked out **when you write the note**, not when you leave.` },

    { kind: 'code', title: 'defer for clean-up',
      body: 'Open, check, defer the close: always in that order. Tap the lines.',
      code: { lang: 'go', src: `
        func readManifest(path string) ([]byte, error) {
            f, err := os.Open(path)
            if err != nil {
                return nil, err
            }
            defer f.Close()

            data, err := io.ReadAll(f)
            if err != nil {
                return nil, fmt.Errorf("read %s: %w", path, err)
            }
            return data, nil
        }`,
        notes: {
          2: 'Acquire the resource.',
          3: 'Check the error **before** deferring. If `Open` failed, `f` is nil and there is nothing to close.',
          6: 'Put the clean-up right next to the acquisition, so a reviewer can see at a glance that it happens. It runs on every return path below, including the error one.',
          8: 'Reading only, so ignoring the error from `Close` is acceptable here. Writes are different (see later).'
        } } },

    { kind: 'code', title: 'Order and arguments',
      body: 'Two rules that surprise people. Tap the lines.',
      code: { lang: 'go', src: `
        func demo() {
            for i := 0; i < 3; i++ {
                defer fmt.Print(i)    // prints 210
            }
        }

        func handle(w http.ResponseWriter, r *http.Request) {
            start := time.Now()
            defer log.Println("took", time.Since(start)) // ~0s!

            defer func() {
                log.Println("took", time.Since(start)) // right
            }()
            // … real work …
        }`,
        notes: {
          3: 'Deferred calls run **last in, first out**, so the 2 prints first.',
          9: 'Arguments are evaluated **when the defer line runs**. `time.Since(start)` is computed immediately (about zero) and saved.',
          11: 'Wrap it in a function literal (a closure) and the expression is evaluated when the deferred function actually runs, at the end.'
        } } },

    { kind: 'code', title: 'Closing HTTP response bodies',
      body: 'The fix for the opening incident. Tap the lines.',
      code: { lang: 'go', src: `
        resp, err := h.client.Do(req)
        if err != nil {
            return fmt.Errorf("call templates: %w", err)
        }
        defer resp.Body.Close()

        if resp.StatusCode != http.StatusOK {
            return fmt.Errorf("templates: status %d",
                resp.StatusCode)
        }

        var t Template
        if err := json.NewDecoder(resp.Body).Decode(&t); err != nil {
            return fmt.Errorf("decode template: %w", err)
        }`,
        notes: {
          2: 'If `Do` returns an error, `resp` is nil: there is no body to close.',
          5: 'If there is no error, you **must** close the body, on every path, even if you never read it. `defer` right here guarantees that.',
          7: 'This early return is exactly where the leaking code forgot. With the defer above, it is safe.'
        } },
      note: 'For connection reuse, the body should also be read to the end before closing. Decoding usually does this; some teams add `io.Copy(io.Discard, resp.Body)` before closing.' },

    { kind: 'pitfall', title: 'defer inside a loop',
      body: `Deferred calls run when the **function** returns, not at the end of each loop iteration:

        \`\`\`go
        for _, path := range paths {        // 10,000 files
            f, err := os.Open(path)
            if err != nil { return err }
            defer f.Close()                 // none close until the end
            process(f)
        }
        \`\`\`

        All 10,000 files stay open until the whole function finishes, which is the same "too many open files" crash in a different costume.

        The fix: move the loop body into its own function (\`processFile(path) error\`) with its own \`defer\`. Each call returns, and its file is closed, before the next one starts.` },

    { kind: 'compare', title: 'panic vs error',
      body: 'Go has both. They are for very different situations.',
      cols: ['error', 'panic'],
      rows: [
        ['Meaning', 'Something expected went wrong', 'A bug, or the program cannot continue'],
        ['Examples', 'Not found, bad input, timeout', 'Nil dereference, index out of range'],
        ['Who deals with it', 'The caller, explicitly', 'Unwinds the stack running defers; crashes unless recovered'],
        ['In library and service code', 'The normal way', 'Almost never on purpose'],
        ['Acceptable on purpose', 'Always', 'At start-up: `regexp.MustCompile`, `template.Must`']
      ] },

    { kind: 'code', title: 'recover in middleware',
      body: '`recover()` stops a panic, but only inside a deferred function, in the same goroutine. Tap the lines.',
      code: { lang: 'go', src: `
        func Recover(log *slog.Logger, next http.Handler) http.Handler {
            return http.HandlerFunc(func(w http.ResponseWriter,
                r *http.Request) {
                defer func() {
                    if rec := recover(); rec != nil {
                        log.Error("panic", "err", rec,
                            "path", r.URL.Path,
                            "stack", string(debug.Stack()))
                        http.Error(w, "internal error", 500)
                    }
                }()
                next.ServeHTTP(w, r)
            })
        }`,
        notes: {
          4: 'The deferred function runs as the panic unwinds the stack.',
          5: '`recover()` returns the panic value and stops the panic. Outside a deferred function it just returns nil.',
          8: 'Log the stack trace (`runtime/debug`): the panic is still a bug and someone needs to fix it.',
          9: '`net/http` already catches handler panics, but it just drops the connection. This middleware returns a proper 500 and logs it your way.',
          12: 'It only protects code on **this goroutine**. A panic in a goroutine the handler starts will still crash the whole process.'
        } } },

    { kind: 'pitfall', title: 'Never ignore Close errors on writes',
      body: `When **writing** a file, data may sit in buffers until \`Close\`, so the disk-full error may only show up there. \`defer f.Close()\` throws that error away, and you report success for a file that is truncated.

        \`\`\`go
        func writeReport(path string, data []byte) (err error) {
            f, err := os.Create(path)
            if err != nil { return err }
            defer func() {
                if cerr := f.Close(); cerr != nil && err == nil {
                    err = cerr
                }
            }()
            _, err = f.Write(data)
            return err
        }
        \`\`\`

        The **named result** \`err\` lets the deferred function change what is returned. The same applies to anything that flushes on close: gzip writers, buffered writers and upload streams.` },

    { kind: 'tip', title: 'What to search for',
      body: `Searches for defer and panic problems:

        - \`go defer evaluation order arguments\`
        - \`go must close response body\`
        - \`go defer in loop too many open files\`
        - \`go recover middleware http\`
        - \`go check error from Close on write\`

        Official reading: the Go Blog post **"Defer, Panic, and Recover"**, **Effective Go** (the Defer and Panic sections) and the **\`net/http\` package docs** on pkg.go.dev, which state when callers must close the body.` }
  ],

  activities: [
    { type: 'short', after: 3, q: 'What does `for i := 0; i < 3; i++ { defer fmt.Print(i) }` print when the function returns?', accept: ['210', '2 1 0'],
      explain: 'Deferred calls run last in, first out, and each call’s argument (`i`) was saved when its `defer` ran. So 2, then 1, then 0.' },

    { type: 'spot', after: 4, prompt: 'When the network is down, this code panics instead of returning an error. Tap the line.',
      code: { lang: 'go', src: `
        func fetchStatus(ctx context.Context, url string) (int, error) {
            req, err := http.NewRequestWithContext(ctx, "GET", url, nil)
            if err != nil {
                return 0, err
            }
            resp, err := http.DefaultClient.Do(req)
            defer resp.Body.Close()
            if err != nil {
                return 0, err
            }
            return resp.StatusCode, nil
        }` },
      lines: [7],
      explain: 'When `Do` fails, `resp` is nil, so line 7 dereferences a nil pointer (the arguments to a deferred call are evaluated immediately). Move `defer resp.Body.Close()` below the error check.' },

    { type: 'tf', after: 7, statement: 'A `recover()` in HTTP middleware also catches panics inside goroutines that the handler starts.', answer: false,
      explain: '`recover` only works in the goroutine that panicked. A panic in a goroutine you start, with no `recover` of its own, crashes the whole process. Goroutines that might panic need their own deferred recover.' },

    { type: 'bucket', prompt: 'Return an error, or is a panic acceptable?',
      buckets: ['Return an error', 'Panic is acceptable'],
      items: [['A customer sends an invalid postcode', 0], ['The database query times out', 0], ['`regexp.MustCompile` on a constant pattern at start-up', 1], ['A downstream API returns 503', 0], ['`template.Must` parsing an embedded template at start-up', 1], ['The requested order does not exist', 0], ['An "impossible" switch case that means the code itself is wrong', 1]],
      explain: 'Anything that can happen in normal operation, caused by users, networks or data, is an error the caller can handle. Panics are for programmer mistakes and for start-up failures where the program cannot sensibly run at all.' },

    { type: 'ab', q: 'This function writes an export file that customers download. Which version is safer?',
      a: { lang: 'go', label: 'Defer only', src: `
        func save(path string, b []byte) error {
            f, err := os.Create(path)
            if err != nil {
                return err
            }
            defer f.Close()
            _, err = f.Write(b)
            return err
        }` },
      b: { lang: 'go', label: 'Checks Close', src: `
        func save(path string, b []byte) error {
            f, err := os.Create(path)
            if err != nil {
                return err
            }
            if _, err := f.Write(b); err != nil {
                f.Close()
                return err
            }
            return f.Close()
        }` },
      answer: 'b',
      explain: 'For writes, `Close` can be where a failure (such as a full disk) is finally reported. Returning `f.Close()` passes that error on, while a bare `defer f.Close()` discards it and reports success for a possibly truncated file.' },

    { type: 'cloze', code: true, text: 'func Recover(next http.Handler) http.Handler {\n    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {\n        {{defer}} func() {\n            if rec := {{recover()}}; rec != nil {\n                http.Error(w, "internal error", 500)\n            }\n        }()\n        next.{{ServeHTTP}}(w, r)\n    })\n}',
      distractors: ['go', 'panic()', 'Handle', 'catch'],
      explain: '`recover()` only works inside a **deferred** function. Calling `next.ServeHTTP` runs the real handler; if it panics, the deferred function catches it and sends a 500.' },

    { type: 'order', prompt: 'This function panics on its last line. Put the output in the order it appears.',
      code: { lang: 'go', src: `
        func run() {
            fmt.Println("start")
            defer fmt.Println("closing file")
            defer fmt.Println("closing db")
            var counts map[string]int
            counts["x"]++ // nil map: panic
        }` },
      items: ['`start`', '`closing db`', '`closing file`', 'The panic message and stack trace'],
      explain: 'Normal code runs first. When the panic starts, deferred calls run newest first, and only then does the unrecovered panic print and crash the program. Defers running during a panic is what makes `recover` (and clean-up) possible.' },

    { type: 'tf', statement: 'In `defer log.Println(time.Since(start))`, `time.Since(start)` is evaluated when the `defer` statement runs, not when the function returns.', answer: true,
      explain: 'Arguments to a deferred call are evaluated immediately. To measure the whole function, defer a function literal: `defer func() { log.Println(time.Since(start)) }()`.' },

    { type: 'scenario', title: 'The two-day crash',
      intro: '`notifications` dies every two days with `too many open files`. Restarts "fix" it. You have been asked to find the real cause.',
      meters: { 'uptime': 50, 'team confidence': 50 },
      steps: [
        { text: 'Where do you start?',
          choices: [
            { label: 'Look at a graph of open file descriptors or connections over time, and at code that opens files or makes HTTP calls', score: 2, effects: { 'team confidence': 15 }, feedback: 'A steady climb between restarts confirms a leak. Searching the code for `http.Get`, `client.Do` and `os.Open` narrows it fast.' },
            { label: 'Raise the open-files limit on the container', score: 1, effects: { uptime: 10, 'team confidence': -10 }, feedback: 'It buys time (four days instead of two), but a leak is still a leak.' },
            { label: 'Schedule a daily restart', score: 0, effects: { uptime: 5, 'team confidence': -20 }, feedback: 'Hiding the leak with a cron job means nobody fixes it, and it gets worse as traffic grows.' }
          ] },
        { text: 'You find `resp, err := http.Get(url)`, an `if err != nil` check, then `if resp.StatusCode != 200 { return err }`, and `resp.Body.Close()` only at the very end. What is the fix?',
          choices: [
            { label: 'Add `defer resp.Body.Close()` straight after the error check, and remove the one at the end', score: 2, effects: { uptime: 30, 'team confidence': 15 }, feedback: 'Every path now closes the body. Also notice `return err` on a non-200 returns **nil**, because `err` is nil there; return a real error instead.' },
            { label: 'Add `resp.Body.Close()` before the early return as well', score: 1, effects: { uptime: 20 }, feedback: 'It fixes this path, but the next early return someone adds will leak again. `defer` makes it impossible to forget.' },
            { label: 'Add `defer resp.Body.Close()` before the error check', score: 0, effects: { uptime: -15 }, feedback: 'When the request fails, `resp` is nil and the defer panics. Always check the error first.' }
          ] },
        { text: 'The reviewer asks how you will make sure this kind of leak does not return.',
          choices: [
            { label: 'Enable a linter that flags unclosed response bodies in CI, and add the open-connections graph to the service dashboard', score: 2, effects: { 'team confidence': 20 }, feedback: 'Automation catches the next one in review, and the graph catches anything the linter misses. (Linters such as bodyclose exist; check what your team already runs.)' },
            { label: 'Write a wiki page about closing bodies', score: 1, effects: { 'team confidence': 5 }, feedback: 'Useful for onboarding, but people do not re-read wiki pages before each PR.' }
          ] }
      ],
      outro: '**Acquire, check the error, defer the clean-up**: three lines, always together.' }
  ],

  flashcards: [
    { q: 'When do deferred calls run, and in what order?', a: 'When the surrounding function returns (normally or by panic), last in first out.' },
    { q: 'When are a deferred call’s arguments evaluated?', a: 'Immediately, when the defer statement executes. Use a function literal to evaluate at the end.' },
    { q: 'What must you do with an HTTP response body?', a: 'After checking err is nil, always close it (`defer resp.Body.Close()`), on every path, even if you do not read it.' },
    { q: 'Where does recover work?', a: 'Only inside a deferred function, and only for a panic in the same goroutine.' },
    { q: 'Why check the error from Close when writing a file?', a: 'Buffered data may only be flushed at Close, so write failures such as a full disk can surface there. Ignoring it reports success for a broken file.' },
    { q: 'panic or error?', a: 'Errors for anything that can happen in normal operation. Panic only for programmer bugs or start-up failures where the program cannot run.' }
  ],

  glossary: [
    { term: 'defer', def: 'A Go statement that schedules a function call to run when the surrounding function returns, even during a panic. Multiple defers run last in, first out.', like: 'A note on the pile by the door, done on the way out.', aka: ['deferred call'] },
    { term: 'panic (Go)', def: 'Go’s mechanism for unrecoverable situations, usually bugs. It unwinds the stack running deferred calls, then crashes the program unless recovered.', aka: ['panic'] },
    { term: 'recover (Go)', def: 'A built-in that, called inside a deferred function, stops a panic in the same goroutine and returns the panic value.', aka: ['recover'] },
    { term: 'Response body', def: 'The `resp.Body` of an HTTP response in Go: an io.ReadCloser that must be closed to release the underlying connection.', aka: ['resp.Body'] },
    { term: 'File descriptor', def: 'A number the operating system uses to track an open file or network connection. Each process has a limit; leaking them leads to "too many open files".', aka: ['fd'] },
    { term: 'Named result', def: 'A Go function result given a name in the signature, such as `(err error)`. A deferred function can change it before the function returns.', aka: ['named return value'] },
    { term: 'Resource leak', def: 'Acquiring something limited (connections, files, goroutines) and never releasing it, so the program slowly runs out.', like: 'Library books borrowed and never returned.' }
  ],

  takeaways: [
    '**Acquire, check `err`, `defer` the clean-up**: always in that order.',
    'Defers run LIFO at function return; their arguments are evaluated immediately.',
    'Always close response bodies; never defer inside a long loop.',
    'Errors for expected failures, panics for bugs. Recover in middleware; check `Close` errors on writes.'
  ],

  links: [
    { label: 'net/http package docs', url: 'https://pkg.go.dev/net/http' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.lesson('go-design', {
  eli5: 'Good Go code builds big things out of small parts, hands each part what it needs through its constructor, and wires everything together in main, so any part can be swapped for a fake in a test.',

  cards: [
    { kind: 'concept', title: 'The tests that need everything',
      body: `In an older Juniper Health service, a package \`db\` has \`var Conn *sql.DB\`, set in an \`init()\` function that connects to Postgres. Handlers call \`db.Conn.Query(…)\` directly, and \`time.Now()\` and \`http.DefaultClient\` wherever they like.

        The consequences show up in testing. To test one handler, you need a running database. Tests that change \`config.Current\` break other tests running at the same time. A test of "codes expire after 10 minutes" has to actually wait, or is skipped.

        None of this is about Go syntax. It is about **design**: where dependencies come from. Go’s answer is refreshingly plain: no framework, just constructors and \`main\`.` },

    { kind: 'metaphor', title: 'The stage manager hands out the props',
      body: `In a well-run theatre, actors do not rummage through a shared cupboard mid-scene looking for a sword. Before the curtain goes up, the **stage manager** hands each actor exactly the props they need.

        Want to rehearse a sword fight safely? Hand the actor a foam sword. The actor does not change at all; only what they were handed does.

        In Go, your types are the actors, **constructors** are where they receive their props, and **\`main\`** is the stage manager. A test is a rehearsal with foam swords: a fake store, a fake notifier, a fixed clock.

        Package-level globals are the shared cupboard: anyone can grab, swap or break anything, at any time, and nobody can tell who did.` },

    { kind: 'code', title: 'Composition over inheritance',
      body: 'Go has no inheritance. You build types out of other types, as fields. Tap the lines.',
      code: { lang: 'go', src: `
        type Service struct {
            store    OrderStore       // has-a store
            postcode PostcodeChecker  // has-a checker
            now      func() time.Time // has-a clock
        }

        // wrap a store to add logging to one method:
        type loggingStore struct {
            OrderStore                // embedded interface
            log *slog.Logger
        }

        func (s loggingStore) Save(ctx context.Context,
            o Order) error {
            s.log.Info("saving order", "id", o.ID)
            return s.OrderStore.Save(ctx, o)
        }`,
        notes: {
          1: 'A service is just a struct of the things it uses. Each field is an interface or a function, so each can be swapped.',
          4: 'A function value is the smallest possible "interface". Production passes `time.Now`; tests pass a fixed time.',
          9: '**Embedding an interface**: every method of the wrapped store is promoted, so `loggingStore` satisfies `OrderStore` automatically.',
          13: 'Then override just the method you care about. This is the Decorator pattern, done with composition.'
        } } },

    { kind: 'code', title: 'Constructors that take their dependencies',
      body: 'The heart of dependency injection in Go. Tap the lines.',
      code: { lang: 'go', src: `
        func NewService(store OrderStore, pc PostcodeChecker,
            now func() time.Time) *Service {
            return &Service{store: store, postcode: pc, now: now}
        }

        func (s *Service) Create(ctx context.Context,
            o Order) error {
            ok, err := s.postcode.Valid(ctx, o.Postcode)
            if err != nil {
                return fmt.Errorf("check postcode: %w", err)
            }
            if !ok {
                return &ValidationError{Field: "postcode"}
            }
            o.CreatedAt = s.now()
            return s.store.Save(ctx, o)
        }`,
        notes: {
          1: 'Everything the service needs is in the signature. Reading it tells you exactly what this code talks to.',
          3: 'The constructor does **no work**: no connecting, no reading env vars. It just stores what it is given.',
          15: 'No global `time.Now()`, so a test can pin the time and check `CreatedAt` exactly.'
        } } },

    { kind: 'code', title: 'main is the stage manager',
      body: 'All the wiring in one place, checked by the compiler. Tap the lines.',
      code: { lang: 'go', src: `
        func main() {
            cfg, err := config.Load()
            if err != nil {
                log.Fatal(err)
            }
            db, err := sql.Open("pgx", cfg.DatabaseURL)
            if err != nil {
                log.Fatal(err)
            }
            orderStore := store.NewOrderStore(db)
            lookup := addresslookup.New(cfg.AddressLookupURL,
                addresslookup.WithTimeout(2*time.Second))
            svc := orders.NewService(orderStore, lookup, time.Now)
            h := httpapi.NewHandler(svc)
            srv := &http.Server{Addr: cfg.Addr, Handler: h}
            log.Fatal(srv.ListenAndServe())
        }`,
        notes: {
          2: 'Config is read **once**, here, and passed down as plain values.',
          10: 'Named `orderStore`, not `store`, so it does not shadow the `store` package.',
          13: 'The real implementations are plugged in. `*addresslookup.Client` satisfies `orders.PostcodeChecker` without knowing it exists.',
          16: 'If anything is missing or the wrong type, **this file fails to compile**. That is the safety a DI framework would otherwise give you.'
        } } },

    { kind: 'concept', title: 'Dependency injection without a framework',
      body: `**Dependency injection** sounds grand; in Go it just means "pass things in rather than reaching out for them". No container, no annotations, no magic.

        Most Go teams wire by hand in \`main\` because it is:

        - **explicit**: you can read the whole object graph top to bottom
        - **compile-checked**: a missing dependency is a build error, not a startup crash
        - **easy to debug**: there is no hidden lifecycle

        When \`main\` grows to hundreds of lines, some teams split it into a \`wire.go\` or \`app.go\`, and a few use code-generation tools such as Google’s Wire. Experienced Go developers genuinely disagree on whether that is worth it; follow your codebase.` },

    { kind: 'code', title: 'Functional options',
      body: 'For constructors with sensible defaults and a few optional settings. Tap the lines.',
      code: { lang: 'go', src: `
        type Option func(*Client)

        func WithTimeout(d time.Duration) Option {
            return func(c *Client) { c.http.Timeout = d }
        }

        func WithRetries(n int) Option {
            return func(c *Client) { c.retries = n }
        }

        func New(baseURL string, opts ...Option) *Client {
            c := &Client{
                baseURL: baseURL,
                http:    &http.Client{Timeout: 5 * time.Second},
                retries: 2,
            }
            for _, opt := range opts {
                opt(c)
            }
            return c
        }`,
        notes: {
          1: 'An **option** is just a function that tweaks the thing being built.',
          3: 'Each `WithX` returns a closure that sets one field. Names read well at the call site: `New(url, WithTimeout(2*time.Second))`.',
          11: 'Required things are normal parameters; optional things go in the variadic `opts ...Option`.',
          12: 'Defaults first. Note the client has a **timeout**; `http.DefaultClient` has none.',
          17: 'Then apply each option in order. New options can be added later without breaking any caller.'
        } } },

    { kind: 'compare', title: 'Options struct or functional options?',
      body: 'Both are idiomatic and both appear in the standard library and popular packages. Teams have preferences.',
      cols: ['Config struct', 'Functional options'],
      rows: [
        ['Looks like', '`New(Config{Timeout: 2 * time.Second})`', '`New(url, WithTimeout(2 * time.Second))`'],
        ['Defaults', 'Zero values, or "if 0 use default"', 'Set in the constructor, then overridden'],
        ['Discoverable', 'All fields in one place', 'Scan the package for `With…`'],
        ['Validation and extra logic', 'In the constructor', 'Per option, or in the constructor'],
        ['Good when', 'Many settings, loaded from config', 'A few optional tweaks to a library type']
      ] },

    { kind: 'pitfall', title: 'Package-level state',
      body: `Package-level **constants** and **immutable values** are fine: \`const maxRetries = 3\`, \`var ErrNotFound = errors.New(…)\`, a regular expression compiled once.

        Package-level **mutable state** is the shared prop cupboard:

        - \`var DB *sql.DB\` set in \`init()\`: every importer secretly needs a database, and tests cannot swap it.
        - \`var cache = map[string]User{}\` written by handlers: hidden coupling, and a data race waiting to happen.
        - \`http.DefaultClient\` for calls to other services: it is shared by everything and has **no timeout**.
        - \`init()\` functions that connect, read files or call the network: they run on import, before \`main\`, even in tests.

        Move them into a struct, create them in \`main\`, pass them in.` },

    { kind: 'concept', title: 'Designing for tests',
      body: `If something is hard to test, that is usually a design message, not a testing problem. Code designed for tests tends to have:

        - **Dependencies passed in**, as small consumer-side interfaces or functions.
        - **The clock as a dependency** (\`now func() time.Time\`), so "expires after 10 minutes" is a one-line test.
        - **No hidden globals**, so tests can run in parallel.
        - **Pure logic separated from I/O**: \`calculateRefund(order, policy)\` needs no fakes at all.

        A fake for a one-method interface is tiny:

        \`\`\`go
        type fakeChecker struct{ valid bool }
        func (f fakeChecker) Valid(context.Context, string) (bool, error) {
            return f.valid, nil
        }
        \`\`\`

        Testing in depth gets its own module later in this world.` },

    { kind: 'tip', title: 'What to search for',
      body: `Searches for Go design questions:

        - \`go dependency injection without framework\`
        - \`go functional options pattern\`
        - \`go avoid global state package level variables\`
        - \`go embedding interface in struct decorator\`
        - \`go inject clock time.Now testing\`

        Official reading: **Effective Go** (Embedding), the **Go Code Review Comments** wiki page, and the **\`net/http\` package docs** for why \`http.Client\` needs a \`Timeout\`. The Practice page has an exercise for this: **05-notifier** (interfaces and fakes).` }
  ],

  activities: [
    { type: 'tf', after: 2, statement: 'If a struct embeds an interface type, it satisfies that interface automatically, and you can override just one of its methods.', answer: true,
      explain: 'The embedded interface’s methods are promoted to the outer struct. Defining a method with the same name on the outer type takes precedence, so you can decorate one method and delegate the rest.' },

    { type: 'spot', after: 4, prompt: 'This service is hard to test and secretly depends on global state. Tap the line with the hidden dependency.',
      code: { lang: 'go', src: `
        type CodeService struct {
            store CodeStore
            sms   SMSSender
        }

        func (s *CodeService) Send(ctx context.Context,
            phone string) error {
            code := newCode()
            expires := time.Now().Add(10 * time.Minute)
            if err := s.store.Put(ctx, phone, code, expires); err != nil {
                return fmt.Errorf("store code: %w", err)
            }
            return s.sms.Send(ctx, phone, "Your code: "+code)
        }` },
      lines: [9],
      explain: 'Line 9 calls `time.Now()` directly, so tests cannot control the clock, and "codes expire after 10 minutes" cannot be tested without waiting. Add a `now func() time.Time` field, set it via the constructor, and use `s.now()`.' },

    { type: 'cloze', after: 6, code: true, text: 'type Option {{func(*Server)}}\n\nfunc WithPort(p int) Option {\n    return func(s *Server) { s.port = p }\n}\n\nfunc NewServer(h http.Handler, opts {{...Option}}) *Server {\n    s := &Server{handler: h, port: 8080}\n    for _, opt := range opts {\n        {{opt(s)}}\n    }\n    return s\n}',
      distractors: ['struct{}', '[]Option{}', 's.opt()', 'interface{}'],
      explain: 'An option is a `func(*Server)`. The constructor takes a variadic `...Option`, sets defaults, then calls each option on the half-built server.' },

    { type: 'ab', q: 'Which constructor makes `Service` easier to test and reason about?',
      a: { lang: 'go', label: 'Builds its own', src: `
        func NewService() *Service {
            db, _ := sql.Open("pgx", os.Getenv("DB_URL"))
            return &Service{
                store: store.NewOrderStore(db),
                lookup: addresslookup.New(
                    os.Getenv("LOOKUP_URL")),
            }
        }` },
      b: { lang: 'go', label: 'Takes its deps', src: `
        func NewService(st OrderStore,
            pc PostcodeChecker) *Service {
            return &Service{store: st, lookup: pc}
        }` },
      answer: 'b',
      explain: 'Taking dependencies means tests can pass fakes, nothing connects to a database just because you built a service, and the signature documents what it uses. The self-building version also hides config reading and ignores an error.' },

    { type: 'order', prompt: 'Put the wiring in `main.go` in a sensible order.',
      items: ['Load and validate config', 'Open the database connection pool', 'Build the store and the address-lookup client', 'Build the orders service from them', 'Build the HTTP handler from the service', 'Start the HTTP server'],
      explain: 'Each step needs what the previous one built: dependencies are constructed from the bottom (config, connections) up to the top (handlers, server). If you get it wrong, the compiler tells you.' },

    { type: 'bucket', prompt: 'Package-level variable: fine, or a smell?',
      buckets: ['Fine at package level', 'Move into a struct'],
      items: [['`var ErrNotFound = errors.New("not found")`', 0], ['`const defaultTimeout = 5 * time.Second`', 0], ['`var postcodeRe = regexp.MustCompile(…)`', 0], ['`var DB *sql.DB` set in `init()`', 1], ['`var sessions = map[string]Session{}` written by handlers', 1], ['Using `http.DefaultClient` to call `address-lookup`', 1], ['`var currentConfig Config` reassigned by an admin endpoint', 1]],
      explain: 'Things that never change after start-up (sentinels, constants, compiled patterns) are safe to share. Anything mutable, anything that does I/O, and anything a test would want to replace belongs in a struct built in `main`.' },

    { type: 'tf', statement: 'Idiomatic Go services need a dependency injection framework to wire their components together.', answer: false,
      explain: 'Most Go services wire dependencies by hand in `main` with plain constructors, which is explicit and compile-checked. Some teams use code-generation tools such as Wire for very large graphs; it is a choice, not a requirement.' },

    { type: 'scenario', title: 'Ticket: SMS fallback for notifications',
      intro: '**NOTIF-231**: *"If sending the email for a delivery update fails, fall back to SMS. Must be covered by tests."* The handler currently holds an `*email.Client`.',
      meters: { 'design quality': 50, 'test coverage': 30 },
      steps: [
        { text: 'How do you shape the code?',
          choices: [
            { label: 'Declare a small `Notifier` interface in the consumer’s package, and write a `fallbackNotifier` that holds a primary and a secondary `Notifier`', score: 2, effects: { 'design quality': 25 }, feedback: 'Composition: the fallback is itself a `Notifier`, so the handler does not change at all. Email and SMS clients fit implicitly.' },
            { label: 'Add an `if err != nil { smsClient.Send(…) }` inside the handler', score: 1, effects: { 'design quality': -5 }, feedback: 'It works, but the handler now knows about two providers and their fallback rules, and the next channel (push) makes it worse.' },
            { label: 'Make `SMSClient` embed `EmailClient` so it inherits the email methods', score: 0, effects: { 'design quality': -20 }, feedback: 'Embedding is not inheritance, and an SMS client is not an email client. This creates confusing promoted methods and no fallback logic.' }
          ] },
        { text: 'The SMS provider’s client needs an API key, a timeout and an optional sender name. How should its constructor look?',
          choices: [
            { label: '`sms.New(apiKey, sms.WithTimeout(3*time.Second), sms.WithSender("Juniper"))` with sensible defaults', score: 2, effects: { 'design quality': 15 }, feedback: 'Required things as parameters, optional things as options with defaults. A config struct would also be fine here.' },
            { label: '`sms.New()` that reads `SMS_API_KEY` from the environment itself', score: 0, effects: { 'design quality': -15, 'test coverage': -10 }, feedback: 'Hidden configuration: tests must set environment variables, and nobody can see from `main` what the client needs.' },
            { label: 'A package-level `sms.APIKey` variable set in `main`', score: 0, effects: { 'design quality': -20 }, feedback: 'Global mutable state: two clients with different keys become impossible, and tests interfere with each other.' }
          ] },
        { text: 'How do you test the fallback?',
          choices: [
            { label: 'Unit-test `fallbackNotifier` with two tiny fakes: one that fails, one that records calls', score: 2, effects: { 'test coverage': 40 }, feedback: 'Fast, deterministic and readable. Each fake is a few lines because the interface has one method.' },
            { label: 'Send real emails and SMS to a team phone in CI', score: 0, effects: { 'test coverage': 5, 'design quality': -10 }, feedback: 'Slow, flaky, costs money, and it cannot force the email provider to fail on demand.' },
            { label: 'Test manually in staging once', score: 1, effects: { 'test coverage': 5 }, feedback: 'Worth a smoke test, but the ticket asked for tests, and nothing stops a regression next month.' }
          ] }
      ],
      outro: '**Small interfaces, composed types, dependencies passed in, wiring in `main`.** The tests almost write themselves.' },

    { type: 'explain', prompt: 'A new teammate asks why the team passes the store, clients and clock into constructors instead of just using package-level variables. Explain it in your own words.',
      model: 'Passing dependencies in makes them visible in the constructor signature, so you can see what each part talks to. It lets tests hand in fakes (a fake store, a fixed clock) so they are fast and do not need real databases or waiting. It avoids hidden shared state, so tests can run in parallel and one part cannot accidentally change another. And all the real wiring lives in main, where the compiler checks it.',
      keywords: ['constructor', 'fake', 'tests', 'global', 'hidden', 'main', 'clock'] }
  ],

  flashcards: [
    { q: 'What does dependency injection mean in Go?', a: 'Passing a component the things it needs (stores, clients, clocks) through its constructor, rather than it creating or fetching them itself. Usually wired by hand in main.' },
    { q: 'What is the functional options pattern?', a: 'A constructor that takes a variadic list of `Option` functions (`WithTimeout(…)`), each of which tweaks the value after defaults are set.' },
    { q: 'Which package-level variables are fine?', a: 'Constants and values that never change after start-up: sentinel errors, compiled regexps. Mutable state, connections and clients should live in structs built in main.' },
    { q: 'Why not use http.DefaultClient for calls to other services?', a: 'It is shared by everything in the process and has no timeout, so a slow service can hang your requests indefinitely.' },
    { q: 'How do you make time testable?', a: 'Inject the clock, e.g. a `now func() time.Time` field: production passes time.Now, tests pass a fixed time.' }
  ],

  glossary: [
    { term: 'Constructor function (Go)', def: 'A plain function, conventionally named NewX, that builds and returns a ready-to-use value, usually taking its dependencies as parameters.', aka: ['NewX function'] },
    { term: 'Wiring', def: 'Building all the components of a program and connecting them to each other, in Go usually done by hand in main.', like: 'The stage manager handing out props before the curtain rises.', aka: ['composition root'] },
    { term: 'Functional options', def: 'A Go pattern where a constructor takes a variadic list of option functions, such as `WithTimeout(2*time.Second)`, applied after defaults.', aka: ['functional options pattern', 'option func'] },
    { term: 'Package-level state', def: 'Variables declared outside any function that code changes at runtime. Hidden, shared and hard to replace in tests.', like: 'A shared prop cupboard anyone can rummage in.', aka: ['global variable'] },
    { term: 'Embedded interface', def: 'An interface type embedded in a struct, so the struct satisfies it by delegating, and can override individual methods.' },
    { term: 'Fake (test double)', def: 'A simple working implementation used in tests in place of a real dependency, such as an in-memory store or a notifier that records calls.', like: 'A foam sword for rehearsals.', aka: ['fake'] },
    { term: 'Injected clock', def: 'Passing the current-time source into code as a dependency, so tests can control time instead of waiting.', aka: ['fake clock'] },
    { term: 'init function (Go)', def: 'A special `func init()` that runs automatically when a package is imported, before main. Best kept free of I/O.', aka: ['init()'] }
  ],

  takeaways: [
    'Build types from smaller parts (**composition**); embed an interface to decorate one method.',
    'Constructors **take** dependencies and do no work; `main` wires everything.',
    'Use **functional options** or a config struct for optional settings; give HTTP clients timeouts.',
    'Avoid mutable package-level state; inject the clock; hard-to-test code is a design smell.'
  ],

  links: [
    { label: 'Effective Go', url: 'https://go.dev/doc/effective_go' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.boss('go-interfaces-errors', {
  title: 'The Nil That Wasn’t',
  intro: 'A reviewer who has chased typed nils, lost error chains and leaked response bodies through a dozen services. Twelve questions on interfaces, errors, defer and design: read every line.',
  questions: [
    { type: 'spot', prompt: 'Every request to this endpoint now returns 500, even successful ones. Tap the culprit.',
      code: { lang: 'go', src: `
        func (s *Service) check(o Order) error {
            var err *ValidationError
            if o.Qty <= 0 {
                err = &ValidationError{Field: "qty"}
            }
            return err
        }

        func (h *Handler) create(w http.ResponseWriter, r *http.Request) {
            if err := h.svc.check(order); err != nil {
                h.writeErr(w, r, err)
                return
            }
            // …
        }` },
      lines: [6],
      explain: 'Returning a nil `*ValidationError` through the `error` interface produces a non-nil interface (it has a type). Return a literal `nil` on success.' },

    { type: 'spot', prompt: 'The handler’s `errors.Is(err, ErrNotFound)` check has stopped matching. Tap the line responsible.',
      code: { lang: 'go', src: `
        func (s *Service) Cancel(ctx context.Context, id string) error {
            o, err := s.store.Get(ctx, id)
            if err != nil {
                return errors.New("cancel " + id + ": " + err.Error())
            }
            o.Status = "cancelled"
            return s.store.Save(ctx, o)
        }` },
      lines: [4],
      explain: 'Building a new error from the text throws the original away, just like `%v`. Use `fmt.Errorf("cancel %s: %w", id, err)` so the chain survives.' },

    { type: 'mcq', q: 'Which is the idiomatic way to check for your custom `*RateLimitError` and read its `RetryAfter` field?',
      options: ['`var rl *RateLimitError; if errors.As(err, &rl) { … rl.RetryAfter … }`', '`if errors.Is(err, RateLimitError{}) { … }`', '`if rl, ok := err.(*RateLimitError); ok { … }`', '`if strings.Contains(err.Error(), "rate limit") { … }`'],
      answer: 0,
      why: [null, '`errors.Is` compares values; it cannot give you the fields of a type.', 'A direct assertion only checks the outermost error and misses a wrapped one.', 'Matching on error text breaks as soon as the message changes.'],
      explain: '`errors.As` walks the whole chain looking for a `*RateLimitError` and assigns it to `rl`, so wrapping by intermediate layers does not matter.' },

    { type: 'bucket', prompt: 'Sentinel error, custom error type, or neither?',
      buckets: ['Sentinel (`var ErrX`)', 'Custom type', 'Just wrap and return'],
      items: [['"Order not found", callers return 404', 0], ['"Field postcode invalid", callers show the field name', 1], ['"Rate limited, retry after 30s", callers need the delay', 1], ['"Email already taken", callers return 409', 0], ['A one-off file read failure nobody branches on', 2], ['A JSON decode failure inside a helper', 2]],
      explain: 'Sentinels when callers only need to know *which* condition; types when they need *details*; plain wrapping when nobody branches on it.' },

    { type: 'tf', statement: 'For `*EmailSender` to satisfy `Notifier`, the `Notifier` interface must be defined in the same package as `EmailSender`.', answer: false,
      explain: 'Interfaces are satisfied implicitly across packages. In fact Go style prefers the interface to live in the **consumer’s** package, with the implementation knowing nothing about it.' },

    { type: 'tf', statement: 'Deferred calls run in last-in, first-out order, and they also run when the function is exiting because of a panic.', answer: true,
      explain: 'That is what makes `defer` reliable for clean-up and what lets `recover` in a deferred function catch a panic.' },

    { type: 'ab', q: 'Which version closes the response body safely?',
      a: { lang: 'go', label: 'Before check', src: `
        resp, err := client.Do(req)
        defer resp.Body.Close()
        if err != nil {
            return err
        }` },
      b: { lang: 'go', label: 'After check', src: `
        resp, err := client.Do(req)
        if err != nil {
            return err
        }
        defer resp.Body.Close()` },
      answer: 'b',
      explain: 'When `Do` fails, `resp` is nil and deferring `resp.Body.Close()` panics immediately (deferred arguments are evaluated straight away). Check the error first, then defer.' },

    { type: 'cloze', code: true, text: 'var {{ErrNotFound}} = errors.New("order not found")\n\nfunc (s *Store) Get(id string) (*Order, error) {\n    o, ok := s.orders[id]\n    if !ok {\n        return nil, fmt.Errorf("get %s: {{%w}}", id, ErrNotFound)\n    }\n    return o, nil\n}\n\n// handler:\nif {{errors.Is}}(err, store.ErrNotFound) { /* 404 */ }',
      distractors: ['NotFoundErr', '%v', 'errors.As', '=='],
      explain: 'An exported sentinel, wrapped with `%w` so context can be added without losing it, and checked with `errors.Is` so the wrapping does not matter.' },

    { type: 'match', prompt: 'Match each tool to its job.',
      pairs: [['`io.Reader`', 'One-method interface for reading bytes'], ['`errors.Is`', 'Is this specific error value in the chain?'], ['`errors.As`', 'Find an error of this type and give it to me'], ['`recover()`', 'Stop a panic, inside a deferred function'], ['`x.(type)`', 'Branch on the dynamic type in a switch'], ['`WithTimeout(d)`', 'A functional option for a constructor']] },

    { type: 'order', prompt: 'Order these from closest to the database to closest to the client.',
      items: ['`sql.ErrNoRows` returned by the driver', '`store.ErrNotFound` returned by the store', '`get order ord_9: order not found` from the service', '404 JSON response written by the handler'],
      explain: 'Translate at the store boundary, add context in the service, map to HTTP only in the handler. Each layer speaks its own language.' },

    { type: 'short', q: 'In `func save() (err error)`, the deferred closure can overwrite `err` because it is a ______ result. (one word)', accept: ['named'],
      explain: 'A **named result** is a variable the deferred function can see and change, which is how you return the error from `Close` on writes.' },

    { type: 'multi', q: 'Which of these make a Go service easier to test?',
      options: ['Passing a `now func() time.Time` into the service', 'Consumer-side interfaces with one or two methods', 'A package-level `var DB *sql.DB` set in `init()`', 'Constructors that read environment variables themselves', 'Keeping pure business logic separate from I/O'],
      answers: [0, 1, 4],
      explain: 'Injected clocks, small interfaces and pure logic all let tests run fast with tiny fakes. Globals set in `init()` and constructors that read the environment hide dependencies that tests then have to fight.' }
  ]
});

KS.sheet('go-interfaces-errors', {
  title: 'Interfaces & errors cheat sheet',
  sections: [
    { title: 'Interfaces', md: `- Satisfied **implicitly**: having the methods is enough. Optional check: \`var _ I = (*T)(nil)\`.
- Keep them **small** (\`io.Reader\`, \`io.Writer\`: one method each).
- **Declare where used** (consumer package), with only the methods needed.
- **Accept interfaces, return structs.** No \`IFoo\` / \`FooImpl\` pairs.
- Pointer-receiver methods → only \`*T\` satisfies.
- \`any\` = \`interface{}\`: keep at the edges (JSON, claims).
- \`v, ok := x.(T)\` safe; \`x.(T)\` panics on mismatch; \`switch v := x.(type)\`.
- **Typed nil trap**: a nil \`*T\` in an interface is not nil. Return literal \`nil\`.` },

    { title: 'Errors', md: `\`\`\`go
if err != nil {
    return fmt.Errorf("get order %s: %w", id, err)
}
\`\`\`

| Need | Use |
|---|---|
| Which condition | sentinel \`var ErrNotFound = errors.New(…)\` + \`errors.Is\` |
| Details | custom type \`*ValidationError\` + \`errors.As(err, &v)\` |
| Keep the chain | \`%w\` (\`%v\` cuts it) |

Messages: lower case, no full stop, no "failed to", include the ID. Never compare \`err.Error()\` strings. Handle once: wrap and return, or log, not both.` },

    { title: 'Errors to HTTP', md: `| Error | Status |
|---|---|
| \`ErrNotFound\` | 404 |
| \`*ValidationError\` | 422 (or 400) |
| state clash (\`ErrAlreadyCancelled\`, duplicate) | 409 |
| \`context.DeadlineExceeded\` upstream | 504 |
| anything else | 500 + log full chain |

Map in **one** helper. Return generic text + request ID for 500s. Never log or return passwords, tokens, keys, one-time codes or raw SQL errors.` },

    { title: 'defer', md: `- **Acquire → check err → defer clean-up**, always together.
- Runs at function return (also during panic), **LIFO**.
- Arguments evaluated **immediately**; use \`defer func() { … }()\` to evaluate later.
- \`defer resp.Body.Close()\` **after** the err check, on every response.
- Not in long loops: extract a function per iteration.
- Writes: check \`Close\`: \`return f.Close()\` or a named \`err\` result set in a deferred closure.` },

    { title: 'panic and recover', md: `| | error | panic |
|---|---|---|
| For | expected failures | bugs, impossible states |
| OK on purpose | always | start-up only (\`regexp.MustCompile\`, \`template.Must\`) |

- \`recover()\` works only in a deferred func, same goroutine.
- Middleware: recover, log with stack (\`debug.Stack()\`), reply 500.
- \`net/http\` already recovers handler panics but just drops the connection.
- Panics in goroutines you start crash the process.` },

    { title: 'Design', md: `- **Composition**: structs of interfaces/funcs; embed an interface to decorate one method.
- **Constructors take deps**, do no I/O: \`NewService(store, checker, time.Now)\`.
- **Wire in \`main\`** by hand; compile errors catch missing deps.
- Optional settings: config struct or **functional options** (\`type Option func(*C)\`, \`New(url, WithTimeout(d))\`).
- Avoid mutable package-level state, I/O in \`init()\`, \`http.DefaultClient\` (no timeout).
- Testable: inject the clock, small interfaces, pure logic apart from I/O, tiny fakes.` }
  ]
});

