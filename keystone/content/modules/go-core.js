/* Keystone — module: go-core ("Go Fundamentals, Properly")
 * World: Go in Practice. The parts of Go that trip people up at work. */

KS.lesson('go-types-structs', {
  eli5: 'In Go every variable starts life with a sensible empty value, and you build your own data shapes (structs) out of simple types, with capital letters deciding what other packages can see.',

  cards: [
    { kind: 'concept', title: 'The field that never showed up',
      body: `A ticket at Juniper Health says: *"Add the user’s region to the \`GET /config\` response."* You add a field to the struct, deploy to staging, call the endpoint… and \`region\` is simply **not there**. No error, no warning, no log line.

        Nothing is broken in the JSON library. The bug is a single lowercase letter, and by the end of this lesson you will spot it in two seconds.

        This lesson is the Go you think you already know: types, structs, zero values and names. Each one has a small rule that quietly causes bugs and review comments when you miss it.` },

    { kind: 'metaphor', title: 'A new flat that comes furnished',
      body: `In some languages a new variable is like an empty flat with bare floorboards: touch anything before you have moved furniture in and you fall through (\`undefined\`, \`null\`, garbage memory).

        Go hands you a **furnished flat**. Every variable starts with its type’s **zero value**: numbers are \`0\`, strings are \`""\`, booleans are \`false\`. A struct starts with every field set to *its* zero value.

        The Go proverb is **"make the zero value useful"**: design types so that a freshly declared one already works. Where the metaphor breaks: a few things (maps, pointers) come with the furniture still in boxes, and you must unpack them before use.` },

    { kind: 'code', title: 'Three ways to declare, and the basic types',
      body: 'Tap the highlighted lines. You will see all three forms in any real service.',
      code: { lang: 'go', src: `
        package config

        const defaultPort = 8080          // fixed at compile time

        var requestCount int              // package-level, starts at 0

        func load() {
            var name string               // "" until you set it
            retries := 3                  // short form: type is inferred
            timeout := 2.5                // float64
            enabled := true               // bool
            var id int64 = 42             // when you need a specific size
            _, _, _, _, _ = name, retries, timeout, enabled, id
        }`,
        notes: {
          3: '`const` values are fixed when the program is compiled. Good for defaults and limits that never change.',
          5: '`var` works anywhere. Outside a function it is the **only** way to declare a variable: `:=` is not allowed there.',
          9: '`:=` declares **and** assigns, and Go infers the type (`int` here). Only inside functions.',
          12: '`int` is 64 bits on the machines you will deploy to, but use `int64`/`int32` when a size matters, such as a database column or a wire format.',
          13: 'Go refuses to compile with unused local variables. `_` is the blank identifier: "I know, throw it away".'
        } },
      note: 'Other basic types you will meet: `byte` (one byte of raw data), `rune` (one Unicode character), `uint64`, `float32`, and `time.Duration` from the standard library.' },

    { kind: 'compare', title: 'Zero values: which are ready to use?',
      body: 'Every type has one. Most are ready to go; a few are traps.',
      cols: ['Zero value', 'Ready to use?'],
      rows: [
        ['`int`, `float64`', '`0`', 'Yes'],
        ['`string`', '`""` (empty)', 'Yes'],
        ['`bool`', '`false`', 'Yes, so name flags so false is the safe default'],
        ['`[]T` slice', '`nil`', 'Yes: `len` is 0 and `append` works'],
        ['`map[K]V`', '`nil`', 'Reads work; **writing panics**. Use `make`'],
        ['`*T` pointer', '`nil`', 'No: using it panics'],
        ['`sync.Mutex`, `bytes.Buffer`', 'unlocked / empty', 'Yes, designed for it']
      ] },

    { kind: 'code', title: 'Structs and struct literals',
      body: 'A **struct** groups named fields into one type: Go’s main way to model data. Tap the lines.',
      code: { lang: 'go', src: `
        type Order struct {
            ID        string
            Customer  string
            TotalPence int64
            Paid      bool
        }

        func example() {
            var empty Order                 // all fields zero
            o := Order{ID: "ord_1", Customer: "c_9"}
            o.TotalPence = 1999
            p := &Order{ID: "ord_2"}        // pointer to a new Order
            _, _ = empty, p
        }`,
        notes: {
          4: 'Money in the smallest unit as an integer. Floating point and money do not mix (0.1 + 0.2 is not exactly 0.3).',
          9: 'No constructor needed: `empty.Paid` is `false`, `empty.ID` is `""`.',
          10: 'A **struct literal** with field names. Fields you leave out get their zero value, so `Paid` is `false`.',
          12: '`&Order{…}` makes one and gives you its address. Pointers get their own lesson soon.'
        } },
      note: 'Always name fields in literals of structs from other packages. Positional literals (`Order{"ord_1", "c_9", 0, false}`) break the day someone adds a field.' },

    { kind: 'concept', title: 'Embedding: borrowing fields, not inheritance',
      body: `Go has no classes and no inheritance. Instead you can **embed** one struct inside another by writing its type with no field name:

        \`\`\`go
        type Audit struct { CreatedAt, UpdatedAt time.Time }

        type Customer struct {
            Audit          // embedded
            Email string
        }
        \`\`\`

        Now \`c.CreatedAt\` works directly: the fields (and methods) of \`Audit\` are **promoted**. It is still a plain field, called \`Audit\`, so \`c.Audit.CreatedAt\` works too.

        What it is **not**: a \`Customer\` is not an \`Audit\`. You cannot pass a \`Customer\` to a function that wants an \`Audit\`. It is composition with a shortcut, not "is-a".` },

    { kind: 'code', title: 'Type definitions vs type aliases',
      body: 'One character, very different meaning. Tap the lines.',
      code: { lang: 'go', src: `
        type UserID string      // definition: a NEW type
        type OrderID string     // another new type

        type Text = string      // alias: just another name

        func cancel(id OrderID) { /* … */ }

        func example(u UserID, raw string) {
            // cancel(u)          // compile error: UserID is not OrderID
            cancel(OrderID(raw))  // explicit conversion is fine
            var t Text = raw      // no conversion: Text IS string
            _ = t
        }`,
        notes: {
          1: 'A **defined type**. Same underlying data as `string`, but the compiler treats it as different. You can also add methods to it.',
          4: 'An **alias** (`=`) creates no new type at all. The standard library’s `byte` is an alias for `uint8`. Aliases mostly exist to help move types between packages during refactors.',
          9: 'This is the payoff: passing a user ID where an order ID is expected is now a **compile error**, not a production incident.',
          10: 'Converting is explicit, so you can see where raw strings become trusted IDs.'
        } } },

    { kind: 'concept', title: 'Capital letter = public',
      body: `Go has no \`public\` or \`private\` keywords. **The first letter decides**:

        - \`Order\`, \`TotalPence\`, \`Load()\` start with a capital: **exported**, visible to other packages.
        - \`order\`, \`region\`, \`load()\`: **unexported**, visible only inside the same package.

        Back to the opening mystery. The \`encoding/json\` package is *another package*, so it can only see exported fields:

        \`\`\`go
        type ConfigResponse struct {
            Env    string \`json:"env"\`
            region string \`json:"region"\` // invisible to json!
        }
        \`\`\`

        The tag \`json:"region"\` sets the JSON name, but the field itself must be \`Region\`. Unexported fields are skipped silently.` },

    { kind: 'pitfall', title: '`:=` can quietly create a second variable',
      body: `\`:=\` declares a **new** variable in the current block. Inside an \`if\` or \`for\`, that can hide (*shadow*) an outer one with the same name:

        \`\`\`go
        var cfg *Config
        if path != "" {
            cfg, err := loadFile(path) // NEW cfg, only inside the if
            if err != nil { return err }
            _ = cfg
        }
        start(cfg) // still nil!
        \`\`\`

        The fix is to declare \`err\` first and use plain \`=\`: \`cfg, err = loadFile(path)\`. Some linters can flag shadowing, but the habit that saves you is noticing every \`:=\` inside a nested block.` },

    { kind: 'tip', title: 'What to search for',
      body: `When these bite you at work, these searches find good answers fast:

        - \`go zero values\`
        - \`go json unexported field not marshalled\`
        - \`go struct embedding promoted fields\`
        - \`go type alias vs type definition\`
        - \`go variable shadowing err :=\`

        Official reading: **A Tour of Go** (the Basics section) and **Effective Go** on go.dev, and the **\`encoding/json\` package docs** on pkg.go.dev for struct tags such as \`omitempty\`.` }
  ],

  activities: [
    { type: 'mcq', after: 2, q: 'Which of these lines will **not** compile if written at package level (outside any function)?',
      options: ['`retries := 3`', '`var retries = 3`', '`const retries = 3`', '`var retries int`'],
      answer: 0,
      why: [null, '`var` with an initial value is fine at package level.', 'Constants can live at package level; that is common for defaults.', 'A `var` with only a type is fine; it starts at `0`.'],
      explain: '`:=` is a short variable declaration and only works **inside functions**. At package level you need `var` or `const`.' },

    { type: 'bucket', after: 3, prompt: 'A struct has a field of each type below, and you never initialise it. Safe to use straight away, or will it blow up?',
      buckets: ['Ready as its zero value', 'Must initialise first'],
      items: [['`count int` → `count++`', 0], ['`tags []string` → `append(tags, "x")`', 0], ['`mu sync.Mutex` → `mu.Lock()`', 0], ['`seen map[string]bool` → `seen["a"] = true`', 1], ['`db *Store` → `db.Get(id)`', 1], ['`buf bytes.Buffer` → `buf.WriteString("hi")`', 0], ['`name string` → `len(name)`', 0]],
      explain: 'Slices, numbers, strings, `sync.Mutex` and `bytes.Buffer` are all designed to work as zero values. A nil **map** panics on write, and calling a method that uses a nil **pointer** panics: both need `make` or a constructor first.' },

    { type: 'tf', after: 5, statement: 'If `Customer` embeds `Audit`, you can pass a `Customer` to a function whose parameter type is `Audit`.', answer: false,
      explain: 'Embedding promotes fields and methods, but it does not make `Customer` *be* an `Audit`. You would pass `c.Audit` explicitly. Go has composition, not inheritance.' },

    { type: 'short', q: 'A struct has a field `Archived bool` that nobody set. What is its value? (one word)', accept: ['false'],
      explain: 'The zero value of `bool` is `false`. That is why good Go names flags so that `false` is the safe default: `Archived`, not `Active`; `DisableRetries`, not `EnableRetries`, when "off" should be the default.' },

    { type: 'spot', prompt: 'This response struct is returned from a handler with `json.NewEncoder(w).Encode(resp)`. One field never appears in the JSON. Tap it.',
      code: { lang: 'go', src: `
        type ProfileResponse struct {
            ID        string    \`json:"id"\`
            Email     string    \`json:"email"\`
            createdAt time.Time \`json:"created_at"\`
            Verified  bool      \`json:"verified"\`
        }` },
      lines: [4],
      explain: '`createdAt` starts with a lowercase letter, so it is **unexported**, and `encoding/json` (a different package) cannot see it. The tag does not help. Rename it `CreatedAt` and keep the tag for the JSON name.' },

    { type: 'spot', prompt: 'This compiles, but `client` is always nil when `send` runs, even when `useSMS` is true. Tap the line that causes it.',
      code: { lang: 'go', src: `
        func notify(useSMS bool, msg string) error {
            var client Sender
            var err error
            if useSMS {
                client, err := newSMSClient()
                if err != nil {
                    return err
                }
                _ = client
            }
            return send(client, msg)
        }` },
      lines: [5],
      explain: 'Line 5 uses `:=`, which declares a **new** `client` (and `err`) that only lives inside the `if` block. The outer `client` is never assigned. Use `client, err = newSMSClient()` with plain `=`.' },

    { type: 'ab', q: 'You are building an `Order` from another package’s struct. Which literal will survive future changes to that struct?',
      a: { lang: 'go', label: 'Positional', src: `
        o := orders.Order{"ord_1", "c_9", 1999, false}` },
      b: { lang: 'go', label: 'Named fields', src: `
        o := orders.Order{
            ID:         "ord_1",
            Customer:   "c_9",
            TotalPence: 1999,
        }` },
      answer: 'b',
      explain: 'Named fields keep compiling when someone adds or reorders fields, and missing ones simply get zero values (`Paid` is `false`). Positional literals break, or worse, silently put values in the wrong field if two fields share a type. `go vet` warns about positional literals of structs from other packages.' },

    { type: 'cloze', code: true, text: 'type CustomerID {{string}}\ntype Money {{int64}}\n\nfunc charge(c CustomerID, amount Money) {}\n\nfunc example(raw string) {\n    charge({{CustomerID}}(raw), 1999)\n}',
      distractors: ['= string', 'float64', 'string(raw)'],
      explain: '`type CustomerID string` is a **defined type**, so a raw string must be converted explicitly with `CustomerID(raw)`. Money is an integer count of pence, never a float. The untyped constant `1999` converts to `Money` automatically.' },

    { type: 'scenario', title: 'The missing region',
      intro: 'You picked up the ticket: **"Add the user’s region to the `GET /config` response in `accounts-auth`."** Your change is in staging, but the QA engineer says `region` is not in the response.',
      meters: { 'confidence': 50, 'review rounds left': 70 },
      steps: [
        { text: 'You open your diff. The new field is `region string` with the tag `json:"region"`. What is the most likely cause?',
          choices: [
            { label: 'The field is lowercase, so `encoding/json` cannot see it', score: 2, effects: { confidence: 20 }, feedback: 'Spot on. Unexported fields are invisible to other packages, including `encoding/json`. No error is raised; the field is just skipped.' },
            { label: 'The JSON tag needs `omitempty` to be included', score: 0, effects: { confidence: -10, 'review rounds left': -10 }, feedback: '`omitempty` does the opposite: it *drops* a field when it holds the zero value. It cannot make an invisible field visible.' },
            { label: 'Staging must be running an old build; redeploy and hope', score: 0, effects: { confidence: -15, 'review rounds left': -15 }, feedback: 'Redeploying the same code gives the same result. Check your own diff before blaming the environment.' }
          ] },
        { text: 'You rename it to `Region`. A reviewer comments: *"Region is a plain string, and we keep passing country codes into it by mistake. Can we make that harder?"* What do you suggest?',
          choices: [
            { label: '`type Region string` and use it for the field and the functions that take regions', score: 2, effects: { confidence: 15, 'review rounds left': 10 }, feedback: 'A defined type makes "passed a country code where a region was expected" a compile error, and conversions become visible in the code.' },
            { label: '`type Region = string`', score: 0, effects: { 'review rounds left': -15 }, feedback: 'That is an **alias**: just another name for `string`. The compiler still accepts any string, so nothing is caught.' },
            { label: 'Add a comment: `// must be a region, not a country`', score: 1, effects: { 'review rounds left': -5 }, feedback: 'Better than nothing, but comments do not stop anyone. Let the compiler do the checking.' }
          ] },
        { text: 'Last comment: *"For users with no region we return `"region": ""`. The mobile app would prefer the key missing."* What do you change?',
          choices: [
            { label: 'Use the tag `json:"region,omitempty"`', score: 2, effects: { confidence: 15 }, feedback: '`omitempty` leaves the key out when the value is the zero value (`""` here). Small, standard and exactly what was asked.' },
            { label: 'Make the field unexported when the region is empty', score: 0, effects: { confidence: -20 }, feedback: 'Exported or not is fixed at compile time by the name. You cannot change it per request.' },
            { label: 'Build the JSON by hand with string concatenation', score: 0, effects: { 'review rounds left': -20 }, feedback: 'Hand-built JSON breaks on quotes and special characters. Struct tags exist for this.' }
          ] }
      ],
      outro: 'Three review comments, three tiny Go rules: **capital letters export, defined types catch mix-ups, tags shape the JSON.**' }
  ],

  flashcards: [
    { q: 'What is a zero value in Go?', a: 'The value a variable has before you assign one: 0, "", false, or nil for pointers, slices, maps, channels, functions and interfaces. Struct fields each get their own zero value.' },
    { q: 'Which zero values are traps?', a: 'A nil map (reads work, writes panic) and a nil pointer (using it panics). A nil slice is fine: append works.' },
    { q: 'How does Go decide whether a name is visible to other packages?', a: 'By its first letter: upper case is exported, lower case is unexported. encoding/json only sees exported fields.' },
    { q: '`type UserID string` vs `type UserID = string`?', a: 'The first defines a new, distinct type (needs conversion, can have methods). The second is an alias: exactly the same type as string.' },
    { q: 'Where can you use `:=`, and what is its trap?', a: 'Only inside functions. Inside a nested block it can declare a new variable that shadows an outer one with the same name.' },
    { q: 'Is embedding inheritance?', a: 'No. Embedded fields and methods are promoted for convenience, but the outer type is not the inner type and cannot be passed as it.' }
  ],

  glossary: [
    { term: 'Zero value', def: 'The value a Go variable holds before anything is assigned: 0, "", false, nil, or a struct with every field at its zero value.', like: 'A flat that comes furnished with the basics.' },
    { term: 'Struct', def: 'A Go type that groups named fields together, such as an Order with an ID, a customer and a total. Go’s main tool for modelling data.', like: 'A form with labelled boxes.' },
    { term: 'Struct literal', def: 'Code that creates a struct value in place, such as `Order{ID: "ord_1"}`. Fields left out get their zero values.' },
    { term: 'Struct embedding', def: 'Putting one struct type inside another without a field name, so its fields and methods are promoted to the outer type. Composition, not inheritance.', like: 'A guest book clipped inside a binder: you can read it through the binder, but the binder is not a guest book.', aka: ['embedded field'] },
    { term: 'Defined type', def: 'A new named type built on an existing one, such as `type UserID string`. The compiler treats it as distinct, so mixing it up with other strings is a compile error.', like: 'A coloured raffle ticket: still paper, but you cannot swap it for a bus ticket.' },
    { term: 'Type alias (Go)', def: 'A second name for an existing type, written with `=` (`type Text = string`). It creates no new type; byte is an alias for uint8.', aka: ['type alias'] },
    { term: 'Exported identifier', def: 'A Go name that starts with a capital letter and so is visible to other packages. Lower-case names are unexported (package-private).', like: 'The shop front versus the stock room.', aka: ['exported', 'unexported'] },
    { term: 'Shadowing', def: 'Declaring a new variable with the same name as one in an outer scope, so the inner one hides it. In Go this often happens by accident with `:=`.', aka: ['variable shadowing'] }
  ],

  takeaways: [
    'Every Go type has a **zero value**; design types so it is useful.',
    'Nil maps panic on write and nil pointers panic on use; nil slices are fine.',
    '**Capital letter = exported.** `encoding/json` cannot see lower-case fields.',
    '`type X string` makes a new type the compiler checks; `type X = string` is only a nickname. Watch every `:=` in a nested block.'
  ],

  links: [
    { label: 'Effective Go', url: 'https://go.dev/doc/effective_go' },
    { label: 'encoding/json package docs', url: 'https://pkg.go.dev/encoding/json' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.lesson('go-slices-maps', {
  eli5: 'A Go slice is a window onto a row of boxes that other slices may share, and a map is a lookup table that must be created before you write to it and never comes back in the same order twice.',

  cards: [
    { kind: 'concept', title: 'The permission that appeared from nowhere',
      body: `A bug lands in \`accounts-auth\`: *"Intermittently, viewer users see \`orders:write\` in their \`/me\` permissions."* Nobody granted it. No database row says so. Restarting the service makes it go away for a while.

        The cause is one line that looks completely innocent:

        \`\`\`go
        perms := append(basePerms, extra...)
        \`\`\`

        To see why, you need to know what a slice really is. Slices and maps are the two data structures you use in every Go service, and both have a few rules that the compiler will not warn you about.` },

    { kind: 'metaphor', title: 'A window onto a shelf',
      body: `Picture a long bookshelf with numbered slots. That shelf is an **array**: a fixed number of slots, all in a row.

        A **slice** is a cardboard window you hold up against the shelf. It records three things: **where** the window starts, how many books you can **see** (the *length*), and how far the shelf carries on to the right (the *capacity*).

        Two people can hold windows over **the same shelf**. If one of them puts a book in a slot, the other sees it too.

        That is the whole trick behind the permission bug. Where the metaphor stops: when a window needs more room than the shelf has, Go quietly builds a bigger shelf and moves the books, and after that the two windows no longer share anything.` },

    { kind: 'compare', title: 'Arrays vs slices',
      body: 'You will write slices almost all the time. Arrays mostly sit underneath them.',
      cols: ['Array `[4]int`', 'Slice `[]int`'],
      rows: [
        ['Size', 'Fixed; part of the type', 'Grows with `append`'],
        ['Assigning it', 'Copies every element', 'Copies the window, **shares** the data'],
        ['Zero value', 'Four zeros', '`nil`, length 0'],
        ['Typical use', 'Hashes, fixed buffers', 'Lists of anything'],
        ['Made with', '`[4]int{}`', '`[]int{}`, `make([]int, 0, 10)`']
      ] },

    { kind: 'code', title: 'Length, capacity and append',
      body: 'Tap the lines to watch the window and the shelf.',
      code: { lang: 'go', src: `
        s := make([]int, 3, 5) // len 3, cap 5: [0 0 0]
        s[0] = 7

        t := s[1:3]            // len 2, cap 4: same shelf!
        t[0] = 99              // s is now [7 99 0]

        s = append(s, 4)       // fits: len 4, cap 5
        s = append(s, 5, 6)    // too big: NEW array, cap grows

        fmt.Println(len(s), cap(s) >= 6)`,
        notes: {
          1: '`make([]T, len, cap)` builds the shelf (an array of 5) and a window over the first 3 slots.',
          4: 'Slicing (`s[low:high]`) never copies. `t` is a second window onto the **same** array, starting one slot in.',
          5: 'So writing through `t` changes what `s` sees.',
          7: 'When there is spare capacity, `append` writes **into the existing array**. Anyone sharing it can be affected.',
          8: 'When capacity runs out, `append` allocates a bigger array and copies. How much bigger is an implementation detail; never rely on it.'
        } },
      note: 'Always use the result: `s = append(s, x)`. `append` may return a different slice from the one you gave it.' },

    { kind: 'code', title: 'The shared backing array bug',
      body: 'Here is the permission bug in miniature. Tap line 7.',
      code: { lang: 'go', src: `
        base := make([]string, 0, 4)
        base = append(base, "orders:read")

        admin := append(base, "orders:write")
        viewer := append(base, "reports:read")

        fmt.Println(admin)  // [orders:read reports:read]
        fmt.Println(viewer) // [orders:read reports:read]`,
        notes: {
          1: '`base` has length 0 but room for 4. Spare capacity is the precondition for this bug.',
          4: '`append` has room, so it writes `orders:write` into slot 1 of **base’s array** and returns a window of length 2.',
          5: 'This `append` also has room, so it writes into **the same slot 1**, overwriting `orders:write`.',
          7: 'The admin lost a permission and gained another. In the real bug, the writes happened in the other order and viewers gained `orders:write`.'
        } } },

    { kind: 'diagram', title: 'Three slices, one shelf',
      body: 'Every slice header points at the same underlying array.',
      nodes: [
        { id: 'b', label: 'base (len 1, cap 4)', x: 0, y: 0 },
        { id: 'a', label: 'admin (len 2, cap 4)', x: 1, y: 0, tone: 'warn' },
        { id: 'v', label: 'viewer (len 2, cap 4)', x: 2, y: 0, tone: 'warn' },
        { id: 'arr', label: 'array: read | ??? | _ | _', icon: '📚', x: 1, y: 2, tone: 'bad' }
      ],
      edges: [
        { from: 'b', to: 'arr', label: 'slot 0' },
        { from: 'a', to: 'arr', label: 'slots 0–1' },
        { from: 'v', to: 'arr', label: 'slots 0–1' }
      ],
      caption: 'Slot 1 holds whichever append wrote last. That is why the bug looked intermittent.' },

    { kind: 'code', title: 'Copy when you hand data on',
      body: 'When a slice crosses an ownership boundary (returned from a store, kept from a request), give the other side its own copy.',
      code: { lang: 'go', src: `
        // 1. The clearest: a full copy (package slices)
        perms := slices.Clone(basePerms)
        perms = append(perms, extra...)

        // 2. The classic: make + copy
        dst := make([]string, len(src))
        n := copy(dst, src) // copies min(len(dst), len(src))

        // 3. Cap the capacity so append must reallocate
        safe := basePerms[:len(basePerms):len(basePerms)]
        perms2 := append(safe, extra...)`,
        notes: {
          3: '`slices.Clone` returns a new slice with its own array. Easy to read in review.',
          7: '`copy` returns how many elements it copied. A classic mistake is `make([]string, 0, n)` followed by `copy`: length 0 means **nothing** is copied.',
          10: 'The **full slice expression** `s[low:high:max]` sets capacity, so the next `append` has no spare room and must build a new array.'
        } } },

    { kind: 'code', title: 'Maps: create, read, check, delete',
      body: 'A map is Go’s built-in hash table. Tap the lines.',
      code: { lang: 'go', src: `
        stock := make(map[string]int)   // or map[string]int{}
        stock["sku_1"] = 5

        n := stock["sku_404"]           // missing: n is 0
        n, ok := stock["sku_404"]       // ok is false
        if !ok {
            fmt.Println("unknown SKU")
        }

        delete(stock, "sku_1")          // no-op if missing

        for sku, qty := range stock {   // order is random
            fmt.Println(sku, qty)
        }`,
        notes: {
          1: 'Create with `make` or a literal. A map declared with `var m map[string]int` is **nil**: reads work, writes panic.',
          4: 'A missing key returns the **zero value**, not an error. You cannot tell "missing" from "stocked at 0".',
          5: 'The **comma-ok** form tells you whether the key was really there. Use it whenever zero is a valid value.',
          12: 'Iteration order is unspecified, and Go deliberately varies it between runs. Need order? Collect the keys and sort them.'
        } },
      note: 'Maps are not safe for concurrent writes: two goroutines writing at once can crash the program. The concurrency module covers the fixes.' },

    { kind: 'pitfall', title: 'nil vs empty: the JSON difference',
      body: `For most code a nil slice and an empty slice behave the same: \`len\` is 0, \`range\` does nothing, \`append\` works. But \`encoding/json\` tells them apart:

        | Go value | JSON |
        |---|---|
        | \`var items []Order\` (nil) | \`null\` |
        | \`items := []Order{}\` (empty) | \`[]\` |

        Front-end code that does \`response.items.length\` crashes on \`null\`. If your API promises a list, return an empty one: start with \`items := []Order{}\` or \`make([]Order, 0)\`.

        Maps follow the same rule: a nil map encodes as \`null\`. Reading a nil map is fine; writing to one panics with *assignment to entry in nil map*.` },

    { kind: 'pitfall', title: '`range` gives you copies',
      body: `In \`for _, o := range orders\`, \`o\` is a **copy** of each element. Changing \`o.Status\` changes the copy, which is thrown away:

        \`\`\`go
        for _, o := range orders { o.Status = "shipped" } // no effect
        for i := range orders { orders[i].Status = "shipped" } // works
        \`\`\`

        **Loop variables since Go 1.22.** Each iteration now gets its own fresh \`o\`. Before 1.22, one variable was reused, so code that saved \`&o\` or captured \`o\` in a goroutine ended up with the **last** element every time. The new rule applies when the \`go\` line in \`go.mod\` says 1.22 or later. In older code you will still see the old fix, \`o := o\`, inside loops; it is now harmless and can be removed.` },

    { kind: 'tip', title: 'What to search for',
      body: `Searches that pay off for slice and map surprises:

        - \`go slice append shared backing array\`
        - \`go slices.Clone vs copy\`
        - \`go nil slice vs empty slice json null\`
        - \`go map iteration order random sort keys\`
        - \`go 1.22 loop variable semantics\`

        Official reading: the **Go Blog posts "Go Slices: usage and internals" and "Go maps in action"** (on go.dev), and the **\`slices\` and \`maps\` package docs** on pkg.go.dev. The Practice page has an exercise for this: **01-wordfreq** (maps and sorting).` }
  ],

  activities: [
    { type: 'tf', after: 3, statement: 'After `t := s[1:3]`, writing `t[0] = 99` also changes `s[1]`.', answer: true,
      explain: 'Slicing never copies. `t` is a new window onto the **same** underlying array, so `t[0] = 99` changes `s[1]` too. Use `slices.Clone` or `copy` when you need independence.' },

    { type: 'cloze', after: 7, code: true, text: 'qty, {{ok}} := stock[sku]\nif {{!ok}} {\n    return ErrUnknownSKU\n}\nif qty == 0 {\n    {{delete}}(stock, sku)\n}',
      distractors: ['err', 'ok == nil', 'remove', 'exists'],
      explain: 'The comma-ok form tells "missing" apart from "present with value 0". `delete(m, key)` is a built-in and is a no-op if the key is absent.' },

    { type: 'bucket', after: 8, prompt: 'Panic, or perfectly fine? Sort each line.',
      buckets: ['Panics at runtime', 'Fine'],
      items: [['`var m map[string]int; m["a"] = 1`', 0], ['`var m map[string]int; v := m["a"]`', 1], ['`var s []int; s = append(s, 1)`', 1], ['`s := []int{1, 2, 3}; x := s[5]`', 0], ['`var m map[string]int; delete(m, "a")`', 1], ['`var s []int; for range s {}`', 1], ['`var s []int; len(s)`', 1]],
      explain: 'Writing to a nil map and indexing past a slice’s length both panic. Reading, deleting from, ranging over or taking the length of nil maps and slices is safe and behaves like "empty".' },

    { type: 'spot', prompt: 'A handler modifies the slice it gets back, and other users’ roles start changing. Tap the line in the store that makes this possible.',
      code: { lang: 'go', src: `
        type RoleStore struct {
            roles map[string][]string
        }

        func (s *RoleStore) Roles(user string) []string {
            return s.roles[user]
        }

        // in a handler, elsewhere:
        roles := store.Roles(userID)
        roles[0] = "guest" // just for this response…` },
      lines: [6],
      explain: 'Line 6 hands out the store’s **own** slice, so callers share its backing array. The handler’s write changes the store for everyone. Return `slices.Clone(s.roles[user])` so the caller gets its own copy.' },

    { type: 'spot', prompt: 'This compiles and runs, but no order is ever marked as shipped. Tap the line where the change is lost.',
      code: { lang: 'go', src: `
        func markShipped(orders []Order, ids map[string]bool) {
            for _, o := range orders {
                if ids[o.ID] {
                    o.Status = "shipped"
                }
            }
        }` },
      lines: [4],
      explain: '`o` is a **copy** of each element, so line 4 updates a copy that is thrown away. Index into the slice instead: `for i := range orders { if ids[orders[i].ID] { orders[i].Status = "shipped" } }`.' },

    { type: 'ab', q: 'A `GET /orders` handler builds a list to encode as JSON. A customer with no orders should get `{"items": []}`. Which version does that?',
      a: { lang: 'go', label: 'var', src: `
        var items []OrderView
        for _, o := range orders {
            items = append(items, toView(o))
        }
        return Response{Items: items}` },
      b: { lang: 'go', label: 'make', src: `
        items := make([]OrderView, 0, len(orders))
        for _, o := range orders {
            items = append(items, toView(o))
        }
        return Response{Items: items}` },
      answer: 'b',
      explain: 'With no orders, `var items []OrderView` stays **nil**, which `encoding/json` writes as `null`. `make(..., 0, len(orders))` is an empty, non-nil slice, so it encodes as `[]`, and the capacity hint avoids regrowing the array as you append.' },

    { type: 'order', prompt: 'You need to print word counts in alphabetical order. Put the steps in order.',
      items: ['Count words into a `map[string]int`', 'Collect the map’s keys into a slice', 'Sort the keys with `slices.Sort`', 'Range over the sorted keys', 'Look up each count in the map and print it'],
      explain: 'Map iteration order is random by design, so ordering is always a separate step: get the keys out, sort them, then walk the sorted keys. The Practice page’s **01-wordfreq** exercise is exactly this.' },

    { type: 'mcq', q: 'A module’s `go.mod` says `go 1.22`. What does this print?',
      code: { lang: 'go', src: `
        var ptrs []*int
        for _, n := range []int{1, 2, 3} {
            ptrs = append(ptrs, &n)
        }
        for _, p := range ptrs {
            fmt.Print(*p)
        }` },
      options: ['`123`', '`333`', '`111`', 'It does not compile'],
      answer: 0,
      why: [null, 'That was the behaviour **before** Go 1.22, when one loop variable was reused for every iteration.', 'Nothing points back at the first element only.', 'Taking the address of a loop variable is legal.'],
      explain: 'Since Go 1.22 each iteration gets a **fresh** `n`, so each pointer points at a different variable. In older modules all three pointers shared one variable and printed `333`.' },

    { type: 'scenario', title: 'The phantom permission',
      intro: 'Back to the bug in `accounts-auth`: **"Intermittently, viewer users see `orders:write` in their `/me` permissions."** You find the code that builds permissions.',
      meters: { 'user trust': 60, 'time left in sprint': 70 },
      steps: [
        { text: 'The function does `perms := append(basePerms, extra...)`, where `basePerms` is a package-level slice built at start-up with spare capacity. What is going on?',
          choices: [
            { label: '`append` writes into `basePerms`’s spare capacity, so requests overwrite each other’s extra permissions', score: 2, effects: { 'time left in sprint': -5 }, feedback: 'Exactly. Every caller shares `basePerms`’s backing array, so whichever request appended last decides what sits in those slots.' },
            { label: 'Map iteration order is random, so permissions come out shuffled', score: 0, effects: { 'time left in sprint': -20 }, feedback: 'There is no map in this code path, and shuffling would not invent a permission nobody granted.' },
            { label: 'A cache is serving another user’s response', score: 1, effects: { 'time left in sprint': -15 }, feedback: 'A reasonable suspicion in general, but there is no cache here. Read the code that builds the value before blaming layers around it.' }
          ] },
        { text: 'How do you fix it?',
          choices: [
            { label: '`perms := append(slices.Clone(basePerms), extra...)`', score: 2, effects: { 'user trust': 25 }, feedback: 'Each request now appends to its own copy. Clear in review, and impossible to share by accident.' },
            { label: 'Wrap the function in a mutex', score: 1, effects: { 'user trust': 5, 'time left in sprint': -10 }, feedback: 'A lock stops two appends running at the same moment, but they still write into the same shared slots, one after the other. The aliasing remains.' },
            { label: 'Change `basePerms` to an array so it cannot grow', score: 0, effects: { 'user trust': -10 }, feedback: 'To `append` you must slice the array, and that slice shares the array, so you are back where you started.' }
          ] },
        { text: 'The reviewer asks how you will stop it coming back.',
          choices: [
            { label: 'A unit test that builds admin perms, then viewer perms, and asserts each is exactly right', score: 2, effects: { 'user trust': 10, 'time left in sprint': -5 }, feedback: 'This test fails on the old code every time, not just intermittently, and it documents the trap for the next person.' },
            { label: 'Add a comment above `basePerms`: "do not append to this"', score: 1, effects: { 'time left in sprint': -2 }, feedback: 'Helpful, but comments do not fail builds. Pair it with a test.' },
            { label: 'Ask QA to check permissions manually before each release', score: 0, effects: { 'time left in sprint': -15 }, feedback: 'An intermittent bug is exactly what manual checks miss.' }
          ] }
      ],
      outro: 'Rule of thumb: **if a slice crosses an ownership boundary, copy it.** Spare capacity plus sharing equals spooky bugs.' }
  ],

  flashcards: [
    { q: 'What three things does a slice record?', a: 'A pointer to an underlying array, a length (how many elements you can see) and a capacity (how far the array extends from the start of the slice).' },
    { q: 'When does `append` modify a shared array?', a: 'When the slice has spare capacity. It writes into the existing array, which other slices may share. Without spare capacity it allocates a new array.' },
    { q: 'How do you safely copy a slice?', a: '`slices.Clone(s)`, or `dst := make([]T, len(s)); copy(dst, s)`.' },
    { q: 'How do you tell a missing map key from a zero value?', a: 'Use the comma-ok form: `v, ok := m[k]`. `ok` is false if the key is absent.' },
    { q: 'nil slice vs empty slice in JSON?', a: 'A nil slice encodes as `null`; an empty slice (`[]T{}` or `make([]T, 0)`) encodes as `[]`.' },
    { q: 'What changed about loop variables in Go 1.22?', a: 'Each iteration gets a fresh variable, so taking its address or capturing it in a closure no longer shares one variable across iterations.' }
  ],

  glossary: [
    { term: 'Slice', def: 'Go’s growable list type: a small header pointing into an underlying array, with a length and a capacity. Several slices can share one array.', like: 'A window held up against a bookshelf.' },
    { term: 'Backing array', def: 'The array a slice points into. Slicing and appending with spare capacity reuse it, so changes can show up through other slices.', aka: ['underlying array'] },
    { term: 'Slice capacity', def: 'How many elements a slice’s backing array can hold from the slice’s start. `cap(s)` returns it; `append` reallocates when it runs out.', aka: ['cap()'], like: 'How far the shelf carries on past the edge of your window.' },
    { term: 'Go map', def: 'Go’s built-in hash table, `map[K]V`. Must be created with `make` or a literal before writing; iteration order is random.', aka: ['map[K]V'] },
    { term: 'Comma-ok idiom', def: 'The two-value form `v, ok := m[k]` (also used with type assertions and channels) that reports whether a value was really there.', aka: ['comma ok'] },
    { term: 'Nil slice', def: 'A slice with no backing array, the zero value of a slice type. It has length 0 and works with append, but encodes to JSON as null.' },
    { term: 'Full slice expression', def: 'The three-index form `s[low:high:max]`, which also limits the capacity of the result so a later append must copy.' },
    { term: 'Loop variable (Go 1.22)', def: 'The variable declared in a `for` or `range` clause. Since Go 1.22 each iteration gets a fresh one; before that, one variable was reused across iterations.', aka: ['per-iteration loop variable'] }
  ],

  takeaways: [
    'A slice is a **window onto a shared array**; slicing never copies.',
    '`append` with spare capacity writes into the shared array. **Copy when a slice crosses a boundary** (`slices.Clone`).',
    'Use `v, ok := m[k]`; create maps before writing; never rely on map order.',
    'Return `[]T{}` not nil when your API promises a list; `range` gives copies, so index to modify.'
  ],

  links: [
    { label: 'slices package docs', url: 'https://pkg.go.dev/slices' },
    { label: 'maps package docs', url: 'https://pkg.go.dev/maps' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.lesson('go-pointers-methods', {
  eli5: 'A pointer is the address of a value rather than a copy of it, and in Go you choose whether each method works on a copy of its struct or on the real thing.',

  cards: [
    { kind: 'concept', title: 'The deposit that vanished',
      body: `Your test is short and clear:

        \`\`\`go
        acc := Account{}
        acc.Deposit(500)
        // want balance 500, got 0
        \`\`\`

        \`Deposit\` runs. It adds 500. You can even print the balance *inside* \`Deposit\` and see 500. Then it returns, and the money is gone.

        Nothing is wrong with the arithmetic. The method was handed a **photocopy** of the account, updated the copy, and the copy was thrown away. One missing \`*\` in the method signature is the whole bug, and understanding it is understanding pointers.` },

    { kind: 'metaphor', title: 'A photocopy vs the shared document',
      body: `Go **always passes copies**. Call a function with a struct and it gets a photocopy. Scribble on the photocopy all you like: the original on your desk is untouched.

        A **pointer** is different: instead of copying the document, you hand over a sticky note with **where the document lives**. The sticky note is still copied (Go copies everything), but both notes lead to the *same* document, so edits are visible to everyone.

        That is the entire mental model:

        - **value** (\`Account\`) = a photocopy
        - **pointer** (\`*Account\`) = a note with the address

        Where it stops: sticky notes can be blank. A **nil** pointer leads nowhere, and following it crashes.` },

    { kind: 'code', title: 'Pointers in four lines',
      body: 'Only two symbols to learn. Tap the lines.',
      code: { lang: 'go', src: `
        n := 10
        p := &n         // p has type *int: "address of n"
        *p = 20         // follow p and write: n is now 20

        func reset(x *int) { *x = 0 }
        reset(&n)       // n is now 0

        func newCounter() *int {
            c := 0
            return &c   // safe in Go!
        }`,
        notes: {
          2: '`&` means "address of". The type `*int` reads as "pointer to an int".',
          3: '`*p` means "follow the pointer". For structs you rarely write it: `p.Name` follows the pointer automatically.',
          5: 'The function gets a copy of the **address**, so it can change the caller’s variable.',
          10: 'Unlike C, returning the address of a local variable is fine. The compiler notices and keeps `c` alive as long as anything points at it.'
        } } },

    { kind: 'code', title: 'Value receivers vs pointer receivers',
      body: 'A method is a function with a **receiver**: the bit in brackets before the name. Tap the lines.',
      code: { lang: 'go', src: `
        type Account struct {
            Balance int64
        }

        // value receiver: works on a COPY
        func (a Account) DepositBroken(n int64) {
            a.Balance += n
        }

        // pointer receiver: works on the original
        func (a *Account) Deposit(n int64) {
            a.Balance += n
        }

        // reading only: a value receiver is fine
        func (a Account) IsOverdrawn() bool {
            return a.Balance < 0
        }`,
        notes: {
          6: '`a` is a fresh copy of the account. The change on the next line dies when the method returns. This is the vanished deposit.',
          11: '`*Account` means the method gets the address. Changes stick. You still call it as `acc.Deposit(500)`: Go takes the address for you.',
          16: 'Value receivers suit small types and methods that only read. But see the next card for why teams avoid mixing them on one type.'
        } } },

    { kind: 'compare', title: 'Which receiver should I use?',
      body: 'When in doubt, use a pointer. Then be consistent across the whole type.',
      cols: ['Pointer `*T`', 'Value `T`'],
      rows: [
        ['Method changes the struct', 'Required', 'Changes are lost'],
        ['Struct holds a `sync.Mutex`', 'Required', 'Copies the lock: a bug'],
        ['Large struct', 'Cheap: copies one address', 'Copies every field each call'],
        ['Small, immutable value (`time.Time`)', 'Unneeded', 'Natural choice'],
        ['Services, stores, handlers', 'Almost always', 'Rare']
      ] },

    { kind: 'concept', title: 'Method sets and the auto-&',
      body: `When you write \`acc.Deposit(500)\` and \`acc\` is a plain \`Account\` variable, Go quietly calls \`(&acc).Deposit(500)\`. Convenient, but it only works when Go *can* take an address.

        - Map elements cannot be addressed: \`accounts["a1"].Deposit(5)\` **does not compile**, and nor does \`accounts["a1"].Balance = 5\`. Store pointers (\`map[string]*Account\`) or read, change and write back.
        - The **method set** of \`Account\` holds only value-receiver methods. The method set of \`*Account\` holds both kinds.

        Why care? An interface (next module) is satisfied by a type’s method set. If \`Deposit\` has a pointer receiver, only \`*Account\` counts as a \`Depositor\`. The compiler error says something like *"Account does not implement Depositor (method Deposit has pointer receiver)"*. Now you know what it means.` },

    { kind: 'concept', title: 'When to return a pointer',
      body: `In real services you will see this shape everywhere:

        \`\`\`go
        func NewOrderStore(db *sql.DB) *OrderStore {
            return &OrderStore{db: db}
        }
        \`\`\`

        Return a **pointer** when the thing has an *identity*: one store, one client, one server, shared by everyone who uses it, often holding a lock, a connection pool or a cache. Copies of those would be bugs waiting to happen.

        Return a **value** for small pieces of data that are fine to copy: a \`Money\`, a \`time.Time\`, a config snapshot.

        And a lookup that can miss should usually say so: \`(*User, error)\` with a "not found" error, rather than a nil user and a nil error. You will see why in a moment.` },

    { kind: 'code', title: 'The nil pointer panic',
      body: 'The most common Go crash in production. Tap the lines.',
      code: { lang: 'text', src: `
        http: panic serving 10.0.3.7:51122: runtime error:
          invalid memory address or nil pointer dereference
        goroutine 812 [running]:
        net/http.(*conn).serve.func1()
            /usr/local/go/src/net/http/server.go
        panic(...)
        orders-api/internal/httpapi.(*Handler).getOrder(...)
            /app/internal/httpapi/orders.go:57
        net/http.HandlerFunc.ServeHTTP(...)`,
        notes: {
          1: '`net/http` catches panics in handlers, logs this line and closes that connection, so the server survives. A panic in a goroutine *you* start would crash the whole process.',
          2: 'The message: some code followed a **nil** pointer. The sticky note was blank.',
          7: 'Read down the trace to the **first frame in your own code**. That is where the nil was followed.',
          8: 'File and line. Line 57 does `order.Total` and `order` came from `store.Get`, which returned `nil, nil` for a missing order.'
        } } },

    { kind: 'pitfall', title: 'Copying something that must not be copied',
      body: `A value receiver copies the **whole** struct on every call, including any \`sync.Mutex\` inside it:

        \`\`\`go
        type Cache struct {
            mu    sync.Mutex
            items map[string]string
        }
        func (c Cache) Set(k, v string) { // copy!
            c.mu.Lock()                   // locks the COPY
            defer c.mu.Unlock()
            c.items[k] = v
        }
        \`\`\`

        Every call locks its own private copy of the mutex, so nothing is protected at all. (The map write still lands, because the copied map header points at the same map, which makes the bug harder to notice.)

        \`go vet\` has a check for this (**copylocks**) and CI often runs it. The fix is \`func (c *Cache) Set\`.` },

    { kind: 'tip', title: 'What to search for',
      body: `Useful searches when pointers and methods bite:

        - \`go value receiver vs pointer receiver\`
        - \`go method set pointer receiver interface\`
        - \`go cannot assign to struct field in map\`
        - \`go invalid memory address or nil pointer dereference\`
        - \`go vet copylocks\`

        Official reading: the **Go FAQ** entries on methods and pointers, **Effective Go** (the "Pointers vs. Values" section) and the **Go Code Review Comments** wiki page on receiver types, all linked from go.dev. The Practice page has an exercise for this: **02-bank** (methods on an account).` }
  ],

  activities: [
    { type: 'spot', after: 3, prompt: 'The test calls `w.Credit(100)` and then finds `w.Points` is still 0. Tap the line responsible.',
      code: { lang: 'go', src: `
        type Wallet struct {
            Owner  string
            Points int
        }

        func (w Wallet) Credit(n int) {
            if n <= 0 {
                return
            }
            w.Points += n
        }` },
      lines: [6],
      explain: 'The receiver `(w Wallet)` is a **value** receiver, so `Credit` changes a copy. Line 10 does the arithmetic correctly, but on the copy. Change line 6 to `func (w *Wallet) Credit(n int)`.' },

    { type: 'bucket', after: 4, prompt: 'Pointer receiver or value receiver? Sort the types by what their methods should use.',
      buckets: ['Pointer receiver', 'Value receiver is fine'],
      items: [['`OrderStore` holding a `*sql.DB`', 0], ['`RateLimiter` with a `sync.Mutex`', 0], ['`Money` (an int64 of pence) with `String()`', 1], ['`Account` with `Deposit` and `Withdraw`', 0], ['`Point{X, Y}` with `Distance()`', 1], ['A `Handler` struct with a logger and a store', 0]],
      explain: 'Anything with identity, mutable state or a lock gets pointer receivers, and services almost always do. Small immutable values that are cheap to copy and only read can use value receivers.' },

    { type: 'tf', after: 6, statement: 'In Go, a function may safely return `&u` where `u` is one of its local variables.', answer: true,
      explain: 'In C that would be a bug; in Go it is fine. The compiler sees that the address escapes and keeps the value alive for as long as anything points to it. Constructors like `return &Store{…}` rely on this.' },

    { type: 'cloze', code: true, text: 'type Limiter struct {\n    mu    sync.Mutex\n    count int\n}\n\nfunc NewLimiter() {{*Limiter}} {\n    return {{&Limiter}}{}\n}\n\nfunc ({{l *Limiter}}) Allow() bool {\n    l.mu.Lock()\n    defer l.mu.Unlock()\n    l.count++\n    return l.count <= 100\n}',
      distractors: ['Limiter', '*Limiter{}', 'l Limiter', 'new Limiter'],
      explain: 'A type with a mutex and changing state has identity, so the constructor returns a pointer (`&Limiter{}`) and methods use a pointer receiver. A value receiver would lock a copy and lose the `count++`.' },

    { type: 'short', q: 'Complete the famous panic message: "invalid memory address or nil pointer ______".', accept: ['dereference'], hint: 'Following a pointer to the value it points at.',
      explain: '**Dereferencing** means following a pointer to its value. Doing it with a nil pointer is the classic Go crash; the stack trace tells you the file and line.' },

    { type: 'ab', q: 'Both handlers look up an order. Which one cannot cause a nil pointer panic?',
      a: { lang: 'go', label: 'Check first', src: `
        order, err := h.store.Get(ctx, id)
        if errors.Is(err, store.ErrNotFound) {
            http.NotFound(w, r)
            return
        }
        if err != nil {
            http.Error(w, "internal error", 500)
            return
        }
        writeJSON(w, order.Total)` },
      b: { lang: 'go', label: 'Use first', src: `
        order, err := h.store.Get(ctx, id)
        total := order.Total
        if err != nil {
            http.Error(w, "internal error", 500)
            return
        }
        writeJSON(w, total)` },
      answer: 'a',
      explain: 'When `Get` fails it returns a nil `*Order`, so reading `order.Total` before checking `err` panics. Always check the error before touching the other return values. The `errors.Is` line is covered properly in the next module.' },

    { type: 'order', prompt: 'You are handed a stack trace from a nil pointer panic. Put the investigation steps in order.',
      items: ['Read the panic message at the top', 'Scroll to the first stack frame in your own code', 'Open that file at the line number shown', 'Work out which pointer on that line could be nil', 'Trace back where that pointer came from (often an ignored error or a `nil, nil` return)'],
      explain: 'The message tells you *what*, the first frame in your code tells you *where*, and tracing the value back tells you *why*. Fixing the line that panicked without asking why the pointer was nil usually just moves the crash.' },

    { type: 'mcq', q: 'You have `accounts := map[string]Account{}` and `Deposit` has a pointer receiver. Why does `accounts["a1"].Deposit(50)` not compile?',
      options: ['Map elements are not addressable, so Go cannot take `&accounts["a1"]`', 'Methods cannot be called on values stored in maps', 'The key might be missing, so the compiler refuses', 'Pointer receivers only work on package-level variables'],
      answer: 0,
      why: [null, 'Value-receiver methods work fine on map elements.', 'A missing key just yields the zero value; that is not why.', 'Pointer receivers work on any addressable value, including locals.'],
      explain: 'Go’s auto-`&` needs an addressable value, and map elements are not addressable (the map may move them). Store `map[string]*Account`, or copy the value out, change it and write it back.' },

    { type: 'scenario', title: 'Paged at 2am: the nil pointer',
      intro: 'You are on call for `orders-api`. Alerts show a burst of 5xx errors and logs full of `http: panic serving … nil pointer dereference`, pointing at `orders.go:57`.',
      meters: { 'uptime': 70, 'sleep': 60 },
      steps: [
        { text: 'Line 57 reads `order.Total`. Just above, the handler does `order, _ := h.store.Get(ctx, id)`. What do you suspect?',
          choices: [
            { label: 'The error is ignored, and `Get` returns a nil order when something goes wrong', score: 2, effects: { sleep: 10 }, feedback: 'That `_` is the smoking gun. Whenever `Get` fails, `order` is nil and line 57 follows a blank sticky note.' },
            { label: 'The Go runtime has a memory bug; restart the pods', score: 0, effects: { uptime: -15, sleep: -20 }, feedback: 'Restarts do nothing for a logic bug: the next request for a missing order panics again.' },
            { label: 'The database is down', score: 1, effects: { sleep: -10 }, feedback: 'Possible, and it would make `Get` fail, but the panic is caused by the handler ignoring that failure. Fix the handling either way.' }
          ] },
        { text: 'You look at `Get`: for a missing order it returns `nil, nil`. Recent traffic includes lots of requests for deleted orders. What is the proper fix?',
          choices: [
            { label: 'Make `Get` return `nil, ErrNotFound`, and have the handler check `err` and answer 404', score: 2, effects: { uptime: 20 }, feedback: 'Now "missing" is an explicit error the caller must handle, and clients get a correct 404 instead of a 500. The next module covers sentinel errors like `ErrNotFound`.' },
            { label: 'Add `if order == nil { return }` before line 57 and move on', score: 1, effects: { uptime: 10 }, feedback: 'It stops the crash, but the client now gets an empty 200 response, and every other caller of `Get` has the same trap.' },
            { label: 'Wrap the handler in a recover so panics are ignored', score: 0, effects: { uptime: 5, sleep: -10 }, feedback: '`net/http` already recovers handler panics. Hiding them more thoroughly does not make the response correct.' }
          ] },
        { text: 'The fix is deployed and errors drop. What do you do before going back to bed?',
          choices: [
            { label: 'Write a short note in the incident channel and add a ticket for a test that requests a missing order', score: 2, effects: { sleep: -5, uptime: 5 }, feedback: 'Two minutes now saves the morning team an hour, and the test stops the regression.' },
            { label: 'Nothing; the graphs are green', score: 0, effects: { uptime: -10 }, feedback: 'Nobody knows what happened or why, and nothing prevents it coming back.' }
          ] }
      ],
      outro: 'Most nil pointer panics are really **ignored errors**. Check `err` first, and make "not found" an error rather than a nil.' }
  ],

  flashcards: [
    { q: 'What do `&` and `*` mean in Go?', a: '`&x` is the address of x (a pointer). `*p` follows the pointer to its value. `*T` as a type means "pointer to T".' },
    { q: 'Value receiver vs pointer receiver?', a: 'A value receiver gets a copy of the struct, so changes are lost. A pointer receiver gets the address, so changes stick and nothing large is copied.' },
    { q: 'Which method set satisfies an interface when methods have pointer receivers?', a: 'Only the pointer type (*T). The value type T’s method set contains just the value-receiver methods.' },
    { q: 'Why must a struct with a sync.Mutex use pointer receivers?', a: 'A value receiver copies the mutex, so each call locks its own copy and nothing is protected. go vet’s copylocks check catches it.' },
    { q: 'What usually causes a nil pointer dereference panic in a handler?', a: 'Ignoring an error (or returning nil, nil) and then using the nil pointer that came back with it.' }
  ],

  glossary: [
    { term: 'Pointer', def: 'A value that holds the memory address of another value. In Go, `*T` is a pointer to a T; `&x` makes one and `*p` follows it.', like: 'A sticky note with a house address, rather than a copy of the house.' },
    { term: 'Receiver', def: 'The value a Go method is called on, written before the method name: `func (a *Account) Deposit(…)`.', aka: ['method receiver'] },
    { term: 'Pointer receiver', def: 'A method receiver of type `*T`. The method can change the original value and nothing is copied.', like: 'Editing the shared document itself.' },
    { term: 'Value receiver', def: 'A method receiver of type `T`. The method gets a copy, so any changes it makes are lost when it returns.', like: 'Scribbling on a photocopy.' },
    { term: 'Method set', def: 'The methods that belong to a type for interface purposes. T has its value-receiver methods; *T has both value- and pointer-receiver methods.' },
    { term: 'Nil pointer dereference', def: 'Following a nil pointer to read or write the value it points at. Go stops with a runtime panic naming the file and line.', aka: ['nil pointer panic', 'SIGSEGV'] },
    { term: 'Addressable', def: 'A value Go can take the address of, such as a variable or a slice element. Map elements and function results are not addressable.' },
    { term: 'Escape analysis', def: 'The Go compiler’s check of whether a value outlives its function. If it does, the value is kept alive (on the heap), so returning `&local` is safe.' }
  ],

  takeaways: [
    'Go always copies. A **pointer** copies the *address*, so both sides see the same value.',
    'Methods that change state, or types with a mutex, need **pointer receivers**. Pick one kind per type.',
    'Constructors for stores, clients and services return `*T`.',
    '**Check `err` before using the other return value**, and prefer a "not found" error over `nil, nil`.'
  ],

  links: [
    { label: 'Effective Go', url: 'https://go.dev/doc/effective_go' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.lesson('go-packages-modules', {
  eli5: 'A Go module is one versioned project with a go.mod file at its root, split into packages (one per folder), and Go’s tooling enforces who may import what.',

  cards: [
    { kind: 'concept', title: 'Your first day in the repo',
      body: `You clone \`orders-api\` at Juniper Health and see this:

        \`\`\`text
        cmd/orders-api/main.go
        internal/httpapi/  internal/orders/  internal/store/
        go.mod  go.sum  Makefile
        \`\`\`

        Questions arrive straight away. Why is \`main.go\` buried two folders deep? What is \`internal\`, and why can the \`notifications\` repo not import it? What is \`go.sum\`, and why did your PR change 40 lines of it when you added one library?

        None of this is decoration. Each piece is either enforced by the Go tool or a convention so common that reviewers will ask about it. This lesson is the map.` },

    { kind: 'metaphor', title: 'An office building with departments',
      body: `A **module** is an office building with a street address: \`github.com/juniperhealth/orders-api\`. That address is the **module path**, written at the top of \`go.mod\`.

        Each folder inside is a **package**: a department with its own door sign (the package name). To send work to another department you address it in full: building, then department, as in \`…/orders-api/internal/store\`.

        Departments under **\`internal/\`** are staff only: anyone inside the building can walk in, visitors from other buildings cannot.

        \`go.mod\` is the list of suppliers you buy from (and which version), and \`go.sum\` is the record of the tamper seals on every delivery, so a swapped parcel is noticed.` },

    { kind: 'concept', title: 'Packages and imports',
      body: `The rules are few and strict:

        - **One folder = one package.** Every \`.go\` file in it starts with the same \`package store\` line and shares one scope (unexported names included).
        - You import by **path** (module path + folder), and use the **package name**:

        \`\`\`go
        import "github.com/juniperhealth/orders-api/internal/store"
        s := store.New(db)
        \`\`\`

        - Only **exported** (capitalised) names are reachable from outside.
        - A package called \`main\` with a \`func main()\` builds into a program you can run.
        - Unused imports are a compile error, and so is an **import cycle**: if \`orders\` imports \`store\`, then \`store\` may not import \`orders\`, directly or indirectly.` },

    { kind: 'code', title: 'Reading go.mod',
      body: 'Tap the lines. You will read this file far more often than you write it.',
      code: { lang: 'text', src: `
        module github.com/juniperhealth/orders-api

        go 1.22

        require (
            github.com/google/uuid v1.6.0
            github.com/jackc/pgx/v5 v5.5.5
        )

        require golang.org/x/text v0.14.0 // indirect`,
        notes: {
          1: 'The **module path**: the prefix for every import path inside this repo.',
          3: 'The Go language version the module expects. It also switches on version-dependent behaviour, such as the per-iteration loop variables of Go 1.22.',
          6: 'A direct dependency at an exact version. Versions follow **semantic versioning**: `vMAJOR.MINOR.PATCH`.',
          7: 'From major version 2 onwards, the major version is **part of the import path** (`/v5`), so v4 and v5 can coexist.',
          10: '`// indirect`: something your dependencies need that your own code does not import directly.'
        } },
      note: '**go.sum** holds cryptographic checksums for each module version used. The Go tool checks downloads against it. Commit both files; never edit go.sum by hand.' },

    { kind: 'steps', title: 'Adding (and removing) a dependency',
      body: 'The everyday routine. Run commands from the module root.',
      steps: [
        { title: 'Get it', body: '`go get github.com/google/uuid@latest` (or an exact version like `@v1.6.0`). This updates `go.mod` and `go.sum`.' },
        { title: 'Use it', body: 'Import it in your code and call it. Unused imports will not compile.' },
        { title: 'Tidy', body: '`go mod tidy` adds anything missing and removes requirements nothing imports any more. Run it before every PR that touches imports.' },
        { title: 'Build and test everything', body: '`go build ./...` and `go test ./...`. The `./...` pattern means "this folder and every package below it".' },
        { title: 'Commit both files', body: 'Commit `go.mod` **and** `go.sum` with the code change. A noisy go.sum diff is normal; reviewers mostly read go.mod.' }
      ] },

    { kind: 'code', title: 'A common service layout',
      body: 'Not enforced by Go (except `internal`), but you will see this shape in many services. Tap the lines.',
      code: { lang: 'text', src: `
        orders-api/
          go.mod
          cmd/
            orders-api/main.go     package main
            backfill/main.go       package main
          internal/
            httpapi/               handlers, routing, JSON
            orders/                business rules
            store/                 database access
            addresslookup/         client for another service
          migrations/              SQL files`,
        notes: {
          3: '`cmd/` holds one folder per **binary**. Each is a tiny `package main` that reads config, builds dependencies and starts things.',
          5: 'A second binary, such as a one-off backfill job, shares all the internal code. That is why main lives in its own folder.',
          6: '`internal/` keeps the real code private to this module. Other repos cannot import it.',
          8: 'The domain package. Ideally it knows nothing about HTTP or SQL.',
          10: 'Clients for other services get their own package, so they are easy to fake in tests.'
        } } },

    { kind: 'diagram', title: 'Imports flow one way',
      body: 'Go forbids import cycles, so a healthy service has a clear direction.',
      nodes: [
        { id: 'cmd', label: 'cmd/orders-api', icon: '🚀', x: 1, y: 0, tone: 'accent' },
        { id: 'http', label: 'internal/httpapi', x: 1, y: 1 },
        { id: 'ord', label: 'internal/orders', x: 1, y: 2, tone: 'good' },
        { id: 'st', label: 'internal/store', x: 0, y: 3 },
        { id: 'al', label: 'internal/addresslookup', x: 2, y: 3 }
      ],
      edges: [
        { from: 'cmd', to: 'http', label: 'wires up' },
        { from: 'http', to: 'ord', label: 'calls' },
        { from: 'ord', to: 'st', label: 'saves via' },
        { from: 'ord', to: 'al', label: 'validates via' }
      ],
      caption: 'If store ever imports orders, the build fails with "import cycle not allowed". The usual fix is to move the shared type down, or have orders depend on a small interface.' },

    { kind: 'concept', title: '`internal/` is enforced, not a suggestion',
      body: `Most layout is convention. \`internal\` is different: **the Go tool enforces it.**

        A package under \`a/b/internal/...\` can be imported only by code inside \`a/b/\`. So everything under \`orders-api/internal/\` is usable anywhere in \`orders-api\` and nowhere else. Try importing it from \`notifications\` and the build fails with *use of internal package … not allowed*.

        Why teams love it: you can rename, split or delete anything in \`internal/\` without worrying about breaking another team’s code. If something truly must be shared, it moves to a separate module with a stable API, on purpose.` },

    { kind: 'tip', title: 'Naming packages so call sites read well',
      body: `A package name is part of every call: people read \`store.New\`, not just \`New\`. So:

        - **Short, lower case, one word**: \`store\`, \`orders\`, \`httpapi\`. No underscores or mixedCaps.
        - **No stutter.** In package \`orders\`, call it \`Service\`, not \`OrderService\`; callers write \`orders.Service\`.
        - **Avoid \`util\`, \`common\`, \`helpers\`, \`misc\`.** They say nothing and become junk drawers. Name by what it provides: \`money\`, \`pagination\`.
        - Name by **what it does**, not what it contains: \`auth\` beats \`interfaces\` or \`models\`.

        Reviewers on Go teams comment on these constantly; getting them right early earns trust.` },

    { kind: 'realworld', title: 'Layouts, private modules and debates',
      body: `You will meet layouts with a top-level \`pkg/\` folder. It is a **convention some teams like and others dislike**; the Go team does not mandate it, and a popular community "standard layout" repository is not an official standard. Follow whatever your repo already does.

        At work your modules are usually **private**. By default the Go tool fetches modules through a public proxy and checks a public checksum database, which cannot see private repos. Setting \`GOPRIVATE\` (for example to your company’s GitHub organisation pattern) tells Go to fetch those directly. If \`go get\` on an internal module fails with a 404 or a checksum lookup error, this is the first thing to check.` },

    { kind: 'tip', title: 'What to search for',
      body: `Searches for when the build or the layout confuses you:

        - \`go mod tidy what does it do\`
        - \`go.sum should I commit\`
        - \`go internal packages import restriction\`
        - \`go import cycle not allowed fix\`
        - \`GOPRIVATE private modules\`

        Official reading: the **Go Modules Reference** and the tutorial **"Organizing a Go module"** on go.dev/doc, plus **Effective Go**’s section on package names. Run \`go help mod\` for built-in help.` }
  ],

  activities: [
    { type: 'match', after: 3, prompt: 'Match each part of a Go repository to its job.',
      pairs: [['`go.mod`', 'Module path, Go version and required dependencies'], ['`go.sum`', 'Checksums used to verify downloaded modules'], ['`cmd/<name>/`', 'One folder per runnable binary (`package main`)'], ['`internal/`', 'Packages only this module may import'], ['`// indirect`', 'Needed by a dependency, not imported by your code']] },

    { type: 'order', after: 4, prompt: 'You need a UUID library in `orders-api`. Put the steps in order.',
      items: ['`go get github.com/google/uuid@latest`', 'Import it and use it in your code', '`go mod tidy`', '`go build ./...` and `go test ./...`', 'Commit the code with `go.mod` and `go.sum`'],
      explain: 'Fetch, use, tidy, verify, commit. Tidying after the code uses the import matters: `go mod tidy` removes requirements that nothing imports, so running it too early can undo your `go get`.' },

    { type: 'tf', after: 8, statement: 'You should add `go.sum` to `.gitignore` because the Go tool regenerates it.', answer: false,
      explain: '`go.sum` must be committed. It records the expected checksums of every dependency, so a teammate or CI build that downloads a tampered or different file is stopped.' },

    { type: 'bucket', prompt: 'You are adding a "validate postcode" feature to `orders-api`. Where does each piece of code belong?',
      buckets: ['cmd/orders-api', 'internal/httpapi', 'internal/orders', 'internal/addresslookup'],
      items: [['Read the address-lookup URL from config and build the client', 0], ['Decode the request JSON and return 422 if invalid', 1], ['Rule: orders to Scottish islands need an extra shipping day', 2], ['Call `GET /postcodes/{code}` on the address-lookup service', 3], ['Start the HTTP server on the configured port', 0], ['Map a "postcode not found" error to a JSON error body', 1], ['Rule: reject orders with no valid postcode', 2]],
      explain: '`main` wires things together, `httpapi` speaks HTTP, `orders` owns business rules, and each external service gets its own client package. When rules live in handlers, every new entry point (a queue consumer, a CLI) has to copy them.' },

    { type: 'spot', prompt: 'This file is in the **notifications** repo. One import will fail to build. Tap it.',
      code: { lang: 'go', src: `
        package email

        import (
            "context"
            "fmt"
            "net/http"

            "github.com/google/uuid"
            "github.com/juniperhealth/orders-api/internal/store"
            "github.com/juniperhealth/notifications/internal/templates"
        )` },
      lines: [9],
      explain: 'Line 9 reaches into **another module’s** `internal/` folder, which the Go tool forbids. Line 10 is fine: it is notifications’ own internal package. If notifications needs order data, it should call the orders API or use a shared, deliberately published module.' },

    { type: 'short', q: 'Which command adds missing module requirements and removes unused ones?', accept: ['go mod tidy', 'mod tidy'], hint: 'Three words; the last one means "neat".',
      explain: '`go mod tidy` makes `go.mod` and `go.sum` match what your code actually imports. Many CI pipelines fail if running it would change anything.' },

    { type: 'cloze', code: true, text: '{{module}} github.com/juniperhealth/notifications\n\ngo 1.22\n\n{{require}} (\n    github.com/google/uuid v1.6.0\n)\n\n// in code:\nimport "github.com/juniperhealth/notifications/{{internal}}/templates"',
      distractors: ['package', 'import', 'vendor', 'private'],
      explain: '`go.mod` starts with the `module` path and lists dependencies under `require`. Imports inside the module begin with that same path, so a private package lives at `<module>/internal/...`.' },

    { type: 'mcq', q: 'CI fails with `import cycle not allowed`: `orders` imports `addresslookup`, and `addresslookup` imports `orders` to reuse its `Address` type. What is the usual fix?',
      options: ['Give `addresslookup` its own result types so it stops importing `orders`', 'Merge all the packages into one big package so no imports are needed', 'Rename one of the two packages so the compiler treats them as unrelated', 'Use a blank import (`_`) on one side so the cycle is not counted'],
      answer: 0,
      why: [null, 'That “works” but throws away all structure; it is the last resort, not the usual fix.', 'Cycles are about import paths, not names; renaming changes nothing.', 'A blank import is still an import, so the cycle remains.'],
      explain: 'Dependencies should point one way. A client package should not know about your domain; it can return its own `Result` type that `orders` translates. Alternatively, `orders` can depend on a small interface it defines itself (next module).' },

    { type: 'scenario', title: 'Ticket: add postcode validation',
      intro: '**ORD-412**: *"Validate postcodes on order creation by calling `address-lookup`. Reject unknown postcodes with 422."* You are in `orders-api`.',
      meters: { 'review happiness': 60, 'CI health': 80 },
      steps: [
        { text: 'Where do you put the HTTP client for `address-lookup`?',
          choices: [
            { label: 'A new package, `internal/addresslookup`, with a small `Client` type', score: 2, effects: { 'review happiness': 15 }, feedback: 'Its own package keeps HTTP details out of your business rules and makes it easy to replace with a fake in tests.' },
            { label: 'Inside the order-creation handler, inline', score: 0, effects: { 'review happiness': -20 }, feedback: 'Now the handler mixes request parsing, business rules and calls to another service, and nothing else can reuse the client.' },
            { label: 'A new `internal/utils` package', score: 1, effects: { 'review happiness': -10 }, feedback: 'Right idea to separate it, wrong name. `utils` says nothing and attracts junk. Name it after what it is.' }
          ] },
        { text: 'You need a retry library. You run `go get` and push. CI fails: *"go: updates to go.mod needed; to update it: go mod tidy"*. What happened?',
          choices: [
            { label: 'go.mod and go.sum do not match the imports; run `go mod tidy` and commit both files', score: 2, effects: { 'CI health': 15 }, feedback: 'CI checks the module files are tidy. Running tidy locally and committing the result fixes it, and is a good habit before every PR.' },
            { label: 'Delete go.sum and let CI regenerate it', score: 0, effects: { 'CI health': -20, 'review happiness': -10 }, feedback: 'Throwing away the checksums removes a security check and CI still will not regenerate it for you.' },
            { label: 'Ask someone with more access to fix CI', score: 1, effects: { 'review happiness': -5 }, feedback: 'Asking is fine, but this one is yours: the message even names the command.' }
          ] },
        { text: 'Next push: *"import cycle not allowed"*. Your `addresslookup` package imports `orders` to return an `orders.Address`. What now?',
          choices: [
            { label: 'Have `addresslookup` return its own `PostcodeResult` type; `orders` translates it', score: 2, effects: { 'CI health': 10, 'review happiness': 10 }, feedback: 'Imports now flow one way: `orders` → `addresslookup`. The client knows nothing about your domain.' },
            { label: 'Move the client code into the `orders` package', score: 1, effects: { 'review happiness': -5 }, feedback: 'The cycle disappears, but HTTP client code now lives in your domain package. It works; reviewers may push back.' },
            { label: 'Copy the whole `orders` package into `addresslookup`', score: 0, effects: { 'review happiness': -25 }, feedback: 'Two copies of business rules will drift apart. Never copy a package to dodge a cycle.' }
          ] }
      ],
      outro: 'Packages are about **direction**: main wires, handlers translate, the domain decides, clients talk to the outside. Keep the arrows pointing one way.' }
  ],

  flashcards: [
    { q: 'What is the difference between a Go module and a package?', a: 'A module is a versioned collection of packages with a go.mod at its root. A package is one folder of .go files sharing a package name.' },
    { q: 'What does go.sum do?', a: 'It records cryptographic checksums of the module versions you use, so the Go tool can detect a changed or tampered download. Commit it.' },
    { q: 'What does `go mod tidy` do?', a: 'Adds any missing requirements and removes unused ones, so go.mod and go.sum match what the code imports.' },
    { q: 'Who can import a package under `internal/`?', a: 'Only code inside the directory tree rooted at internal’s parent, which usually means only the same module. The Go tool enforces it.' },
    { q: 'What is `cmd/` for?', a: 'By convention, one subfolder per runnable binary, each containing a small package main that wires dependencies and starts the program.' },
    { q: 'What is package-name stutter?', a: 'Repeating the package name in an identifier, like orders.OrderService. Prefer orders.Service.' }
  ],

  glossary: [
    { term: 'Go module', def: 'A versioned collection of Go packages, defined by a go.mod file at its root that names the module path and its dependencies.', like: 'An office building with a street address.', aka: ['module path'] },
    { term: 'Go package', def: 'One folder of Go source files that share a package name and scope. Imported by path, used by name.', like: 'A department inside the building.', aka: ['package (Go)'] },
    { term: 'go.mod', def: 'The file at a module’s root declaring its module path, the Go version it expects, and the exact versions of the modules it requires.' },
    { term: 'go.sum', def: 'A file of cryptographic checksums for every module version a build uses, so Go can verify downloads. Committed alongside go.mod.', like: 'Tamper seals on every delivery.' },
    { term: 'Internal package', def: 'A package under a folder named internal, which the Go tool allows only code in the parent tree to import.', like: 'A staff-only door.', aka: ['internal/'] },
    { term: 'Import cycle', def: 'Two or more packages importing each other directly or indirectly. Go refuses to build it, which forces a one-way dependency direction.', aka: ['circular import'] },
    { term: 'Semantic versioning', def: 'Version numbers of the form MAJOR.MINOR.PATCH, where a new MAJOR signals breaking changes. Go modules use it, and v2+ appears in the import path.', aka: ['semver'] },
    { term: 'GOPRIVATE', def: 'A Go environment variable listing module path patterns that are private, so the Go tool fetches them directly instead of through the public proxy and checksum database.' }
  ],

  takeaways: [
    '**Module** = versioned repo with go.mod; **package** = one folder; import by path, use by name.',
    '`go get`, use it, `go mod tidy`, then commit **go.mod and go.sum** together.',
    '`cmd/` holds binaries; `internal/` is private and **enforced** by the Go tool.',
    'Imports flow one way (cycles do not compile). Short package names, no stutter, no `utils`.'
  ],

  links: [
    { label: 'Go documentation (modules reference and tutorials)', url: 'https://go.dev/doc/' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.lesson('go-generics', {
  eli5: 'Generics let you write one Go function or type with a blank for the type, such as "a list of something", and the compiler checks each use; they are great for containers and helpers, and overkill almost everywhere else.',

  cards: [
    { kind: 'concept', title: 'Three copies of the same function',
      body: `You find this in a \`util.go\` file:

        \`\`\`go
        func ContainsString(xs []string, v string) bool { … }
        func ContainsInt(xs []int, v int) bool { … }
        func ContainsOrderID(xs []OrderID, v OrderID) bool { … }
        \`\`\`

        Same loop, three times, differing only in the **type**. Before Go had generics, you either copied it or used \`interface{}\` and lost type checking.

        **Generics** (type parameters) let you write it once. But the Go community is famously cautious with them, and reviewers will push back on generic code that did not need to be. This lesson is about both halves: how, and when.` },

    { kind: 'metaphor', title: 'A form with a blank for the type',
      body: `Think of a printed storage label: **"Box of ______"**. You fill in the blank when you use it: *Box of cables*, *Box of invoices*. Once filled in, that box only accepts cables. Put an invoice in and someone (the compiler) stops you.

        A **type parameter** is that blank. \`Contains[T]\` is "Contains for ______", and each call fills it in: \`Contains[string]\`, \`Contains[OrderID]\`. Usually Go fills it in for you by looking at the arguments.

        A **constraint** is the small print: "only things that can be compared" or "only numbers". Where the metaphor stops: Go checks everything at compile time; there is no runtime label to read.` },

    { kind: 'code', title: 'A generic function',
      body: 'One function, any slice type. Tap the lines.',
      code: { lang: 'go', src: `
        func Filter[T any](xs []T, keep func(T) bool) []T {
            out := make([]T, 0, len(xs))
            for _, x := range xs {
                if keep(x) {
                    out = append(out, x)
                }
            }
            return out
        }

        paid := Filter(orders, func(o Order) bool {
            return o.Paid
        })`,
        notes: {
          1: '`[T any]` declares a **type parameter** `T` with the constraint `any` (any type at all). `T` is then used like a normal type.',
          2: 'Inside, `T` can be stored, copied and passed around. Because the constraint is `any`, you cannot do `==` or `+` on it.',
          11: '**Type inference**: Go sees `[]Order` and fills in `T = Order`. You could write `Filter[Order](…)`, but rarely need to.'
        } } },

    { kind: 'concept', title: 'Constraints: any, comparable and friends',
      body: `A constraint says which types may fill the blank, and therefore what you may do with them:

        - **\`any\`**: every type. You can only move values around. (\`any\` is simply another name for \`interface{}\`.)
        - **\`comparable\`**: types that support \`==\` and \`!=\`, so also usable as map keys. Needed for \`Contains\` or a \`Cache[K, V]\`.
        - **\`cmp.Ordered\`** (package \`cmp\`): numbers and strings, so \`<\` and \`>\` work. Needed for \`Max\` or sorting.
        - **Your own**, with a union of types:

        \`\`\`go
        type Amount interface{ ~int64 | ~float64 }
        \`\`\`

        The \`~\` means "this type **or any defined type built on it**", so your \`type Money int64\` qualifies too.` },

    { kind: 'code', title: 'A generic type: a small cache',
      body: 'Types can have type parameters too. The Practice page has an exercise for this: **09-ttl-cache**.',
      code: { lang: 'go', src: `
        type Cache[K comparable, V any] struct {
            mu    sync.Mutex
            items map[K]V
        }

        func NewCache[K comparable, V any]() *Cache[K, V] {
            return &Cache[K, V]{items: make(map[K]V)}
        }

        func (c *Cache[K, V]) Get(key K) (V, bool) {
            c.mu.Lock()
            defer c.mu.Unlock()
            v, ok := c.items[key]
            return v, ok
        }

        users := NewCache[string, *User]()`,
        notes: {
          1: 'Two parameters. `K` must be `comparable` because it is a map key; `V` can be anything.',
          6: 'Nothing to infer from (no arguments), so callers must spell out the types, as on line 17.',
          10: 'Methods repeat the type parameters in the receiver but **cannot declare new ones** of their own.',
          14: 'For a missing key, `v` is the **zero value of V**. Generic code often needs `var zero V` for "nothing" results.'
        } } },

    { kind: 'code', title: 'Use the standard library first',
      body: 'Most generic code you need already exists in the `slices`, `maps` and `cmp` packages. Tap the lines.',
      code: { lang: 'go', src: `
        if slices.Contains(user.Roles, "admin") { /* … */ }

        i := slices.Index(ids, wanted)       // -1 if absent

        slices.Sort(skus)                    // ordered types

        slices.SortFunc(orders, func(a, b Order) int {
            return cmp.Compare(a.TotalPence, b.TotalPence)
        })

        cheapest := slices.Min(prices)       // panics if empty

        copyOfLimits := maps.Clone(limits)
        keys := slices.Sorted(maps.Keys(limits))`,
        notes: {
          1: 'Replaces every hand-written `ContainsString`. Delete the util functions.',
          7: '`SortFunc` takes a comparison returning negative, zero or positive. `cmp.Compare` produces exactly that.',
          11: 'Read the docs for edge cases: `slices.Min` and `slices.Max` panic on an empty slice.',
          14: '`maps.Keys` returns an iterator (Go 1.23 and later); `slices.Sorted` collects and sorts it. Sorted keys in one line.'
        } } },

    { kind: 'compare', title: 'Generics or an interface?',
      body: 'The most useful question in this lesson. A rough rule: **same code, different data → generics; different code, same call → interface.**',
      cols: ['Generics', 'Interface'],
      rows: [
        ['What varies', 'The **type of data** handled', 'The **behaviour** behind a call'],
        ['Typical use', 'Containers, slice/map helpers', 'Stores, senders, clients'],
        ['Example', '`Cache[K, V]`, `Filter[T]`', '`Notifier` with email and SMS'],
        ['Swapping at runtime', 'No: fixed at compile time', 'Yes: pass any implementation'],
        ['Faking in tests', 'Not the point', 'The main reason to use one']
      ] },

    { kind: 'pitfall', title: 'Generic all the things (please do not)',
      body: `Signs a reviewer will ask you to simplify:

        - A type parameter used **once**, where a plain type works: \`func Save[T Order](o T)\`.
        - \`Repository[T any]\` meant to cover every table, which then needs reflection or a pile of special cases inside.
        - A generic function whose body only calls methods: \`func Send[T Sender](s T, …)\`. Just take a \`Sender\` interface.
        - Constraints so complex nobody can read the signature.

        Good rule of thumb: **write the concrete version first.** Reach for generics when you are about to write the same code for a third type, and the code does not care what the type is.` },

    { kind: 'tip', title: 'What to search for',
      body: `When you meet type parameters at work:

        - \`go generics tutorial type parameters\`
        - \`go comparable constraint\`
        - \`go slices package SortFunc example\`
        - \`go generics vs interfaces when to use\`
        - \`go generic method type parameter not allowed\`

        Official reading: the go.dev **Tutorial: Getting started with generics**, the Go Blog post **"When To Use Generics"**, and the **\`slices\`, \`maps\` and \`cmp\` package docs** on pkg.go.dev. The Practice page has an exercise for this: **09-ttl-cache**.` }
  ],

  activities: [
    { type: 'cloze', after: 2, code: true, text: 'func Map[{{T, U any}}](xs []T, f func(T) U) []U {\n    out := make([]U, 0, {{len(xs)}})\n    for _, x := range xs {\n        out = append(out, {{f(x)}})\n    }\n    return out\n}',
      distractors: ['T any, U', 'cap(out)', 'x', 'U(x)'],
      explain: 'Both type parameters share the `any` constraint, written `[T, U any]`. The output is sized from the input length, and each element is converted by calling `f`.' },

    { type: 'spot', after: 3, prompt: 'This does not compile. Tap the line the compiler complains about.',
      code: { lang: 'go', src: `
        func Contains[T any](xs []T, v T) bool {
            for _, x := range xs {
                if x == v {
                    return true
                }
            }
            return false
        }` },
      lines: [3],
      explain: 'With the constraint `any`, Go cannot promise that `T` supports `==` (slices, maps and functions do not). Change the constraint to `comparable`, or simply use `slices.Contains`.' },

    { type: 'tf', after: 4, statement: 'A method on a generic type can declare its own extra type parameters, such as `func (c *Cache[K, V]) Map[U any](…)`.', answer: false,
      explain: 'Go does not allow type parameters on methods. Methods can use the type’s own parameters (`K`, `V`). For anything else, write a plain generic function that takes the cache as an argument.' },

    { type: 'short', q: 'Which built-in constraint allows `==` and lets a type parameter be used as a map key?', accept: ['comparable'],
      explain: '`comparable` covers types that support `==` and `!=`, which is exactly what map keys need. `any` is too broad; `cmp.Ordered` also allows `<`.' },

    { type: 'ab', q: 'You need a function that sends a message through email, SMS or push. Which signature is better Go?',
      a: { lang: 'go', label: 'Generic', src: `
        func Notify[S Sender](s S, to, msg string) error {
            return s.Send(to, msg)
        }` },
      b: { lang: 'go', label: 'Interface', src: `
        func Notify(s Sender, to, msg string) error {
            return s.Send(to, msg)
        }` },
      answer: 'b',
      explain: 'The body only calls a **method**: behaviour varies, not data. A plain interface parameter does the job, reads more simply, and lets you choose the sender at runtime. The type parameter adds nothing.' },

    { type: 'bucket', prompt: 'Good fit for generics, or is an interface the better tool?',
      buckets: ['Generics', 'Interface'],
      items: [['A cache that stores any key and value type', 0], ['Removing duplicates from a slice of any comparable type', 0], ['A `PaymentProvider` with Stripe-like and fake versions', 1], ['A paginated API response: `Page[T]` with items and a cursor', 0], ['An `Emailer` you can fake in handler tests', 1], ['A store that saves orders to Postgres or to memory', 1]],
      explain: 'Containers and data helpers (cache, dedupe, page of items) do the same thing whatever the type: generics. Things with different implementations behind one call (providers, emailers, stores) are behaviour: interfaces.' },

    { type: 'order', prompt: 'You found `ContainsString`, `ContainsInt` and `ContainsOrderID` in `internal/util`. Put the clean-up in order.',
      items: ['Check whether the standard library already does it (`slices.Contains`)', 'Replace each call site with `slices.Contains`', 'Run `go build ./...` and `go test ./...`', 'Delete the three helper functions', 'Delete `internal/util` if it is now empty'],
      explain: 'The best generic code is the code you do not write. Switch the callers first, prove nothing broke, then delete. The compiler will tell you if any caller remains.' },

    { type: 'mcq', q: 'Which call sorts `orders` by `CreatedAt`, newest first?',
      options: ['`slices.SortFunc(orders, func(a, b Order) int { return b.CreatedAt.Compare(a.CreatedAt) })`', '`slices.Sort(orders)`', '`sort.Strings(orders)`', '`slices.SortFunc(orders, func(a, b Order) bool { return a.CreatedAt.After(b.CreatedAt) })`'],
      answer: 0,
      why: [null, '`slices.Sort` needs an ordered element type; a struct is not ordered, so this does not compile.', '`sort.Strings` only takes a `[]string`.', '`SortFunc` wants a function returning an `int`, not a `bool`.'],
      explain: '`slices.SortFunc` takes a comparison returning negative, zero or positive. `time.Time` has a `Compare` method; swapping `a` and `b` reverses the order, so the newest come first.' },

    { type: 'scenario', title: 'The generic repository PR',
      intro: 'A teammate opens a PR in `orders-api` titled *"Generic repository for all entities"*. It adds `Repository[T any]` with `Get`, `List`, `Save` and `Delete`, using reflection to build SQL from struct field names. You are the reviewer.',
      meters: { 'code clarity': 50, 'team mood': 70 },
      steps: [
        { text: 'What is your first comment?',
          choices: [
            { label: 'Ask what problem it solves: which queries are duplicated today, and do the entities really share behaviour?', score: 2, effects: { 'code clarity': 10 }, feedback: 'Starting from the problem keeps it a conversation. It turns out only orders and refunds are saved this way; customers need joins and soft deletes.' },
            { label: '"Generics are bad, please remove"', score: 0, effects: { 'team mood': -25 }, feedback: 'Blanket rules shut the discussion down and are not true either. Explain the trade-off instead.' },
            { label: 'Approve: less code is always better', score: 0, effects: { 'code clarity': -20 }, feedback: 'Less code is not always simpler. Reflection-built SQL hides the queries and their bugs from everyone.' }
          ] },
        { text: 'The teammate says orders and refunds have identical `List` pagination code. What do you suggest?',
          choices: [
            { label: 'Keep each store’s explicit SQL, and extract a small generic `Page[T]` type plus a helper for the shared cursor logic', score: 2, effects: { 'code clarity': 20, 'team mood': 10 }, feedback: 'Generics where the code truly does not care about the type (a page of items), plain explicit code where it does (the SQL).' },
            { label: 'Keep the generic repository but add special cases for customers', score: 1, effects: { 'code clarity': -10 }, feedback: 'Special cases inside a generic type are a sign it is the wrong abstraction.' },
            { label: 'Copy the pagination code into every store', score: 1, effects: { 'code clarity': -5 }, feedback: 'Two copies is often fine. But a tiny generic helper here is a clean, low-risk win.' }
          ] },
        { text: 'They also replaced the `Notifier` interface with `func Send[N Notifier](n N, …)`. Your comment?',
          choices: [
            { label: 'Suggest going back to a plain `Notifier` parameter: only methods are called, so an interface is simpler', score: 2, effects: { 'code clarity': 10 }, feedback: 'Behaviour varies, not data, so an interface is the right tool, and the type parameter adds noise without benefit.' },
            { label: 'Leave it: it compiles and the tests pass', score: 0, effects: { 'code clarity': -10 }, feedback: 'Review is also about what the next reader has to understand.' }
          ] }
      ],
      outro: '**Same code, different data → generics. Different code, same call → interface.** And check `slices`, `maps` and `cmp` before writing either.' }
  ],

  flashcards: [
    { q: 'What is a type parameter?', a: 'A placeholder for a type in a function or type declaration, such as T in `func Filter[T any](…)`, filled in (often inferred) at each use.' },
    { q: 'any vs comparable vs cmp.Ordered?', a: 'any allows every type but few operations; comparable allows == and map keys; cmp.Ordered allows < and > (numbers and strings).' },
    { q: 'What does `~` mean in a constraint like `~int64`?', a: 'int64 or any defined type whose underlying type is int64, such as `type Money int64`.' },
    { q: 'Can Go methods have their own type parameters?', a: 'No. Methods can use their type’s parameters, but cannot declare new ones; use a top-level generic function instead.' },
    { q: 'Generics or interface: the rule of thumb?', a: 'Same code over different data types: generics. Different behaviour behind the same method call: an interface.' }
  ],

  glossary: [
    { term: 'Generics', def: 'A language feature for writing functions and types with type parameters, so one piece of code works for many types with full compile-time checks.', like: 'A label that says "Box of ____".', aka: ['parametric polymorphism'] },
    { term: 'Type parameter', def: 'A named placeholder for a type, declared in square brackets, such as `[T any]`. Each use supplies (or infers) a real type.' },
    { term: 'Type constraint', def: 'An interface that limits which types may fill a type parameter, and so what operations are allowed on it: any, comparable, cmp.Ordered or your own.', aka: ['constraint (Go generics)'] },
    { term: 'any', def: 'Go’s alias for the empty interface `interface{}`: a constraint (or type) that every type satisfies.' },
    { term: 'comparable', def: 'A built-in Go constraint for types that support == and !=, which also makes them usable as map keys.' },
    { term: 'Type inference', def: 'The compiler working out type arguments from the function’s arguments, so you write `Filter(orders, f)` instead of `Filter[Order](orders, f)`.' },
    { term: 'Type set', def: 'The set of types a constraint permits, for example a union like `~int64 | ~float64`.' }
  ],

  takeaways: [
    '`[T constraint]` adds a type parameter; Go usually infers it.',
    '`any` moves values; `comparable` allows `==` and map keys; `cmp.Ordered` allows `<`.',
    'Check **`slices`, `maps` and `cmp`** before writing a helper.',
    '**Same code, different data → generics. Different behaviour → interface.** Write it concrete first.'
  ],

  links: [
    { label: 'slices package docs', url: 'https://pkg.go.dev/slices' },
    { label: 'cmp package docs', url: 'https://pkg.go.dev/cmp' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.boss('go-core', {
  title: 'The Gopher of Gotchas',
  intro: 'A code reviewer who has seen every slice alias, nil map and lost deposit in production. Twelve questions across types, slices, pointers, packages and generics: read the code carefully.',
  questions: [
    { type: 'spot', prompt: 'A store method returns its internal data. Tap the line that lets callers corrupt it.',
      code: { lang: 'go', src: `
        type TagStore struct {
            tags map[string][]string
        }

        func (s *TagStore) Add(id, tag string) {
            s.tags[id] = append(s.tags[id], tag)
        }

        func (s *TagStore) Tags(id string) []string {
            return s.tags[id]
        }` },
      lines: [10],
      explain: 'Returning the stored slice shares its backing array with every caller. A caller that writes `tags[0] = …` or appends into spare capacity changes the store. Return `slices.Clone(s.tags[id])`.' },

    { type: 'spot', prompt: 'This constructor compiles. Which line panics on the first call to `Count`?',
      code: { lang: 'go', src: `
        type Counter struct {
            mu   sync.Mutex
            hits map[string]int
        }

        func NewCounter() *Counter {
            return &Counter{}
        }

        func (c *Counter) Count(path string) {
            c.mu.Lock()
            defer c.mu.Unlock()
            c.hits[path]++
        }` },
      lines: [13],
      explain: 'The zero-value mutex is fine, but `hits` is a **nil map**, and writing to it panics. The constructor should do `&Counter{hits: make(map[string]int)}`.' },

    { type: 'mcq', q: 'What does this print?',
      code: { lang: 'go', src: `
        a := make([]int, 2, 4)
        b := append(a, 1)
        c := append(a, 2)
        fmt.Println(b[2], c[2])` },
      options: ['`2 2`', '`1 2`', '`1 1`', 'It panics'],
      answer: 0,
      why: [null, 'That would be true if each `append` made its own array, but there is spare capacity, so both write into the same slot.', 'The second append overwrites slot 2.', 'Index 2 is within the length of both `b` and `c`.'],
      explain: '`a` has room for 4, so both appends write into slot 2 of the **same** backing array. The second write wins, and `b` and `c` both see `2`.' },

    { type: 'bucket', prompt: 'Compile error, runtime panic, or fine?',
      buckets: ['Compile error', 'Runtime panic', 'Fine'],
      items: [['`x := 5` at package level', 0], ['Writing to a nil map', 1], ['`accounts["a1"].Balance = 5` on a `map[string]Account`', 0], ['Appending to a nil slice', 2], ['Calling a method on a nil `*Store` that reads a field', 1], ['Returning `&local` from a function', 2], ['An unused import', 0], ['Reading a missing map key', 2]],
      explain: 'Go catches a lot at compile time (`:=` outside functions, unaddressable map elements, unused imports). Nil maps and nil pointers are runtime panics. Nil slices, escaping locals and missing keys are designed to just work.' },

    { type: 'tf', statement: 'A method with a value receiver that changes a field will have its change visible to the caller.', answer: false,
      explain: 'A value receiver is a copy. The change dies when the method returns. Use a pointer receiver for anything that changes state.' },

    { type: 'tf', statement: 'Since Go 1.22, a module whose go.mod says `go 1.22` gives each loop iteration its own copy of the loop variable.', answer: true,
      explain: 'Per-iteration loop variables mean saving `&v` or capturing `v` in a closure inside a loop now does what most people expected all along. Older modules keep the old behaviour.' },

    { type: 'ab', q: 'A handler returns a list of addresses as JSON. Which version always produces a JSON array?',
      a: { lang: 'go', label: 'Empty literal', src: `
        out := []AddressView{}
        for _, a := range found {
            out = append(out, view(a))
        }
        writeJSON(w, out)` },
      b: { lang: 'go', label: 'Declared', src: `
        var out []AddressView
        for _, a := range found {
            out = append(out, view(a))
        }
        writeJSON(w, out)` },
      answer: 'a',
      explain: 'With no results, the declared slice stays nil and encodes as `null`. `[]AddressView{}` is empty but not nil, so it encodes as `[]`, which is what clients expect.' },

    { type: 'cloze', code: true, text: 'type Region {{string}}\n\ntype Settings struct {\n    {{Region}} Region `json:"region,omitempty"`\n}\n\nfunc (s {{*Settings}}) SetRegion(r Region) {\n    s.Region = r\n}',
      distractors: ['= string', 'regionName', 'Settings'],
      explain: 'A defined type (`type Region string`) catches mix-ups. The field must be exported for `encoding/json` to see it, and a setter needs a pointer receiver for the change to stick.' },

    { type: 'match', prompt: 'Match the command or file to what it does.',
      pairs: [['`go mod tidy`', 'Syncs go.mod and go.sum with the imports'], ['`go get pkg@v1.2.3`', 'Adds or changes a dependency version'], ['`go build ./...`', 'Compiles every package in the module'], ['`go vet ./...`', 'Reports suspicious code, e.g. copied locks'], ['`go.sum`', 'Checksums to verify downloaded modules']] },

    { type: 'short', q: 'What folder name makes the Go tool refuse imports from outside the parent tree?', accept: ['internal', 'internal/'],
      explain: '`internal/` is the one layout rule the Go tool enforces. Everything else (`cmd/`, `pkg/`) is convention.' },

    { type: 'order', prompt: 'Order these from most specific to least specific type constraint (fewest types allowed first).',
      items: ['`~int64`', '`cmp.Ordered`', '`comparable`', '`any`'],
      explain: '`~int64` admits int64 and types built on it. `cmp.Ordered` admits all numbers and strings. `comparable` also adds structs, pointers, arrays and more. `any` admits everything.' },

    { type: 'multi', q: 'Which of these are good reasons to use generics in Go?',
      options: ['A thread-safe cache that should work for any key and value types', 'A `Page[T]` response wrapper shared by several endpoints', 'Choosing between email and SMS senders at runtime', 'Making a single concrete function "more flexible" in case it is needed later', 'A helper that removes duplicates from slices of any comparable type'],
      answers: [0, 1, 4],
      explain: 'Containers and data helpers that do not care about the element type are the sweet spot. Picking behaviour at runtime is an interface’s job, and generalising "just in case" is the over-engineering reviewers push back on.' }
  ]
});

KS.sheet('go-core', {
  title: 'Go fundamentals cheat sheet',
  sections: [
    { title: 'Declaring and zero values', md: `| Form | Where |
|---|---|
| \`var x T\` / \`var x = v\` | anywhere |
| \`x := v\` | functions only; watch shadowing in nested blocks |
| \`const x = v\` | compile-time constants |

Zero values: \`0\`, \`""\`, \`false\`, \`nil\`. **Ready to use:** slices, \`sync.Mutex\`, \`bytes.Buffer\`, structs. **Not ready:** maps (write panics), pointers (use panics).

Capital first letter = **exported**. \`encoding/json\` ignores unexported fields. \`type ID string\` = new type; \`type ID = string\` = alias.` },

    { title: 'Slices', md: `- Slice = pointer + **len** + **cap** over a shared array. \`s[a:b]\` never copies.
- \`s = append(s, x)\`: always reassign. With spare cap it writes into the **shared** array.
- Copy at boundaries: \`slices.Clone(s)\` or \`make\` + \`copy\` (with **len**, not just cap).
- \`s[a:b:c]\` caps capacity so the next append reallocates.
- nil slice → JSON \`null\`; \`[]T{}\` → \`[]\`.
- \`for _, v := range s\` gives copies; modify with \`s[i]\`.
- Go 1.22+: fresh loop variable per iteration.` },

    { title: 'Maps', md: `| Do | Code |
|---|---|
| Create | \`make(map[K]V)\` or \`map[K]V{}\` |
| Read with check | \`v, ok := m[k]\` |
| Delete | \`delete(m, k)\` (no-op if absent) |
| Sorted keys | \`slices.Sorted(maps.Keys(m))\` (Go 1.23+) |

Missing key → zero value. Iteration order is **random**. Nil map: reads fine, writes panic. Not safe for concurrent writes. Struct values in maps cannot be modified in place: store pointers or write back.` },

    { title: 'Pointers and receivers', md: `- \`&x\` address of; \`*p\` follow; \`*T\` pointer type. Returning \`&local\` is safe.
- **Pointer receiver** (\`func (s *Store)\`): changes stick, required with a mutex or state. Default for services.
- **Value receiver**: copy; fine for small read-only values.
- Do not mix kinds on one type.
- Method set of \`T\` = value methods; \`*T\` = all. Pointer-receiver methods mean only \`*T\` satisfies an interface.
- Nil pointer panic → find first frame in your code → usually an ignored \`err\` or \`nil, nil\`.` },

    { title: 'Packages and modules', md: `| Thing | Meaning |
|---|---|
| module | versioned repo, \`go.mod\` at root |
| package | one folder, one name |
| \`cmd/<bin>/\` | one \`package main\` per binary |
| \`internal/\` | importable only inside the parent tree (enforced) |
| \`go.sum\` | checksums: commit it |

Workflow: \`go get\` → use → \`go mod tidy\` → \`go build ./...\` / \`go test ./...\` → commit go.mod + go.sum. No import cycles. Names: short, lower case, no \`util\`, no stutter (\`orders.Service\`). Private repos: \`GOPRIVATE\`.` },

    { title: 'Generics', md: `\`func F[T any](xs []T)\` · \`type Cache[K comparable, V any] struct{…}\`

| Constraint | Allows |
|---|---|
| \`any\` | moving values only |
| \`comparable\` | \`==\`, map keys |
| \`cmp.Ordered\` | \`<\` \`>\` |
| \`~int64 \\| ~float64\` | your own unions |

Methods cannot add type parameters. Use \`slices\` (\`Contains\`, \`Index\`, \`Sort\`, \`SortFunc\`, \`Clone\`) and \`maps\` first. **Same code, different data → generics; different behaviour → interface.**` }
  ]
});

