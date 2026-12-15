/* Keystone content — module: dev-research (Finding Answers)
   World 13: On the Job. Juniper Health and its services are fictional. */

KS.lesson('fa-search', {
  eli5: 'Good searching means copying the exact error, removing your own names and IDs, adding the language and library, and learning the proper name for what you are looking for.',

  cards: [
    { kind: 'concept', title: 'Same problem, two searches',
      body: `Your test for \`orders-api\` crashes with:

        \`panic: assignment to entry in nil map\`

        You search **go map crash**. You get a tutorial on maps, a forum thread about game crashes, and a video. Twenty minutes later you are no wiser.

        A senior on your team pastes **"assignment to entry in nil map" go** instead. The first result explains it in one paragraph: you declared a map but never created it with \`make\`. Thirty seconds.

        They are not smarter at Go. They are better at **searching**, and searching is a skill with a handful of rules you can learn this afternoon.` },

    { kind: 'metaphor', title: 'Asking the librarian',
      body: `Walk up to a librarian and say *"I want a book about, er, ships. Old ones. Cold?"* and you will be walking the shelves for an hour.

        Say *"Shackleton’s Endurance expedition"* and they walk you straight to the right shelf.

        A search engine is a librarian with no patience and a perfect memory for **exact words**. Vague descriptions in your own words get vague results. The exact words that other people with your problem also typed, such as the error message, the function name and the library name, take you straight to the shelf.` },

    { kind: 'steps', title: 'From problem to query',
      body: 'Four moves turn a confusing failure into a good search.',
      steps: [
        { title: '1. Copy the exact error', body: 'The error text is the most searchable thing you have: thousands of people saw the same words. Put it in **quotes** so the engine matches it exactly.' },
        { title: '2. Strip what is yours', body: 'Remove IDs, table names, file paths, timestamps and request IDs. Nobody else has your `jh-prod-orders` table, so including it matches nothing.' },
        { title: '3. Add the context', body: 'Language (`go`), library (`aws-sdk-go-v2`), and the call you were making (`PutItem`, `json.Unmarshal`). Add a version only when it matters (a major version of a library, or a recent Go feature).' },
        { title: '4. Read, then refine', body: 'Skim the top results. If they do not fit, change **one** thing: drop a word, add the library, or search the concept name you have just learned from a result.' }
      ] },

    { kind: 'compare', title: 'Bad queries, better queries',
      body: 'Real Go and AWS problems you will meet. Notice what the better queries have in common.',
      cols: ['Vague', 'Better'],
      rows: [
        ['Nil map panic', 'go map crash', '`"assignment to entry in nil map" go`'],
        ['Writing a header twice', 'go http error header', '`"http: superfluous response.WriteHeader call"`'],
        ['A DynamoDB condition failed', 'dynamodb error help', '`ConditionalCheckFailedException PutItem aws-sdk-go-v2`'],
        ['Call to another service times out', 'my request is slow golang', '`"context deadline exceeded" go http client timeout`'],
        ['TLS fails inside a container', 'go https not working docker', '`"x509: certificate signed by unknown authority" go docker`'],
        ['JSON fields come back empty', 'json empty go struct', '`go json.Unmarshal fields empty unexported`']
      ] },

    { kind: 'example', title: 'Stripping a real error down',
      body: 'Errors from the AWS SDK for Go v2 are long. Most of the line is **yours**; only some of it is searchable. **Tap the highlighted lines.**',
      code: { lang: 'text', src: `
        The log line:
          orders-api 2024/12/03 09:14:07 save order 81f3c2:
          operation error DynamoDB: PutItem, https response
          error StatusCode: 400, RequestID: Q8M2K...,
          ConditionalCheckFailedException: The conditional
          request failed

        The search:
          ConditionalCheckFailedException PutItem go`,
        notes: {
          2: 'Service name, timestamp, your own message and an order ID: all **yours**. Strip them.',
          3: '`PutItem` is the operation you called. Worth keeping: it narrows the results to the right API call.',
          4: 'A **request ID** is unique to this one call. Useful when talking to AWS support or searching your own logs; useless on the web.',
          5: 'The **error type name**: the single most searchable token here. One exact word that thousands of developers have typed.',
          9: 'Short and exact. The first results will explain that your **condition expression** was false, which is usually not a bug at all but the condition doing its job.'
        } } },

    { kind: 'concept', title: 'Search operators worth knowing',
      body: `Most search engines understand a few operators. Four cover nearly everything:

        | Operator | Does | Example |
        |---|---|---|
        | \`"…"\` | exact phrase | \`"context deadline exceeded"\` |
        | \`site:\` | one website only | \`site:pkg.go.dev httptest\` |
        | \`-word\` | exclude a word | \`dynamodb ttl -python\` |
        | \`OR\` | either word | \`gin OR echo middleware\` |

        \`site:github.com\` is handy for finding **issues** about a library. \`-python -java\` clears out SDKs for other languages, which is a constant problem with AWS searches.

        Also search *inside* the right tool: pkg.go.dev has its own search for packages, and GitHub can search issues in one repository.` },

    { kind: 'concept', title: 'Learn the name, then search the name',
      body: `Half of searching is not knowing what the thing is **called**. Once you know the name, results get dramatically better:

        | You type | It’s called | Search that |
        |---|---|---|
        | only save if it isn’t there yet | conditional write | \`dynamodb attribute_not_exists\` |
        | run one test with many inputs | table-driven tests | \`go table driven tests\` |
        | stop work when the caller gives up | context cancellation | \`go context cancellation http\` |
        | wait longer between each retry | exponential backoff | \`go exponential backoff jitter\` |

        So when a result uses a term you have not seen, **stop and note it**. That word is your next, much better search. It is also a perfect entry for your personal glossary.` },

    { kind: 'pitfall', title: 'Searching for the wrong thing',
      body: `Sometimes every search fails because you are searching for **your attempted fix** instead of your actual problem. This has a name: the **XY problem**. You want X, you decided Y would get you there, and now you are searching for Y.

        Example: you search *"go parse Retry-After from error string"*, writing string-splitting code on an error message. The real problem was "how do I find out it was a 429?", and the answer is to inspect the typed error with \`errors.As\`.

        Warning signs: results do not quite fit, nobody seems to do what you are doing, and you are fighting the library. Step back and search for the **goal**, not the workaround.` },

    { kind: 'tip', title: 'What to search for',
      body: `Practise on these (each is a real problem with a well-known answer):

        - \`"assignment to entry in nil map" go\`
        - \`"http: superfluous response.WriteHeader call"\`
        - \`ConditionalCheckFailedException PutItem aws-sdk-go-v2\`
        - \`site:pkg.go.dev httptest\`
        - \`go errors.As vs errors.Is\`

        Where answers usually land: the \`net/http\` and \`errors\` package docs on pkg.go.dev, the Amazon DynamoDB Developer Guide, and GitHub issues on the library you are using. The next lesson is about reading those properly.` }
  ],

  activities: [
    { type: 'ab', after: 3, q: 'Your test panics with `assignment to entry in nil map`. Which search gets you to the answer faster?',
      a: { lang: 'text', label: 'Exact error', src: `
        "assignment to entry in nil map" go` },
      b: { lang: 'text', label: 'Description', src: `
        golang map crashes when I add something` },
      answer: 'a',
      explain: 'The exact error, in quotes, plus the language, matches thousands of pages written by people who hit the same panic. A description in your own words matches whatever pages happen to use those words.' },

    { type: 'spot', after: 4, prompt: 'Four searches for the same problem. Tap the one that will find almost nothing.',
      code: { lang: 'text', src: `
        ConditionalCheckFailedException PutItem go
        dynamodb conditional check failed go sdk v2
        "save order 81f3c2" jh-prod-orders PutItem failed
        dynamodb PutItem condition expression example` },
      lines: [3],
      explain: 'That one is built from **your** text: your log message, your order ID and your table name. Nobody else on the internet has written those words. Strip what is yours and keep what everyone shares.' },

    { type: 'cloze', after: 5, text: 'To search only Go package docs, add {{site:}}pkg.go.dev. To match an error exactly, wrap it in {{quotes}}. To hide Python results, add {{-python}}.',
      distractors: ['from:', 'brackets', '+python', 'NOT:python'],
      explain: '`site:` limits results to one website, quotes force an exact phrase, and a minus sign excludes a word. These three fix most AWS searches, where other languages’ SDKs crowd out the Go results.' },

    { type: 'tf', statement: 'Adding the language and library name (for example `go aws-sdk-go-v2`) usually makes search results more relevant.', answer: true,
      explain: 'Many errors and API names exist in several languages and SDK versions. Naming yours filters out the Python, Java and older-SDK answers that would otherwise fill the first page.' },

    { type: 'bucket', prompt: 'Building a search from an error. Keep it in the query, or strip it?', buckets: ['Keep', 'Strip'],
      items: [
        ['ConditionalCheckFailedException', 0],
        ['PutItem', 0],
        ['"context deadline exceeded"', 0],
        ['go', 0],
        ['RequestID: Q8M2K...', 1],
        ['jh-prod-orders', 1],
        ['order 81f3c2', 1],
        ['/home/sam/code/orders-api/internal/store.go:88', 1]
      ],
      explain: 'Keep the words everyone shares: error types, exact error text, function names, the language. Strip what is unique to you: IDs, table names, file paths. They match nothing and hide the good results.' },

    { type: 'match', prompt: 'You can describe it but not name it. Match each description to the term to search for.',
      pairs: [
        ['Only save if it is not there yet', 'Conditional write'],
        ['Run one test with many inputs', 'Table-driven tests'],
        ['Stop work when the caller gives up', 'Context cancellation'],
        ['Wait longer between each retry', 'Exponential backoff'],
        ['Delete records automatically later', 'TTL']
      ] },

    { type: 'short', q: 'Which search operator limits results to a single website?', accept: ['site:', 'site'], hint: 'Four letters and a colon.',
      explain: '`site:` followed by a domain, such as `site:pkg.go.dev` or `site:github.com`, only returns pages from that site.' },

    { type: 'scenario', title: 'The 3pm panic', intro: 'Your change to `orders-api` passes locally but the CI pipeline fails with `fatal error: concurrent map writes`. Your stand-up update said "PR today".',
      meters: { 'time left': 70, 'understanding': 20 },
      steps: [
        { text: 'What do you search first?',
          choices: [
            { label: '`"fatal error: concurrent map writes" go`', score: 2, effects: { 'understanding': 25, 'time left': -5 }, feedback: 'The first result explains it: two goroutines wrote to the same map without a lock. Maps in Go are not safe for concurrent writes.' },
            { label: '`ci fails but works locally`', score: 0, effects: { 'time left': -20 }, feedback: 'Thousands of results about every possible CI problem except yours.' },
            { label: '`orders-api concurrent map writes PR 412`', score: 1, effects: { 'time left': -10, 'understanding': 5 }, feedback: 'Your service name and PR number match nothing. Strip them and it works.' }
          ] },
        { text: 'The results mention `sync.Mutex`, `sync.Map` and "the race detector". You have not heard of the last one.',
          choices: [
            { label: 'Note the term and search `go race detector`', score: 2, effects: { 'understanding': 25, 'time left': -10 }, feedback: 'You learn `go test -race` finds this class of bug, run it, and it points at the exact line. A new term became a better search.' },
            { label: 'Wrap every map in the codebase in a mutex, just in case', score: 0, effects: { 'time left': -25 }, feedback: 'A huge change for a one-line problem, and it may still miss the real one.' }
          ] },
        { text: 'You find a fix. One blog post shows a hand-rolled locking type with forty lines of code. What do you check before copying it?',
          choices: [
            { label: 'Whether the standard library already covers it, in the `sync` package docs', score: 2, effects: { 'understanding': 15, 'time left': -5 }, feedback: 'A plain `sync.Mutex` beside the map is three lines. Official docs first: that is the next lesson.' },
            { label: 'Nothing, it has lots of claps', score: 0, effects: { 'understanding': -10 }, feedback: 'Popular is not the same as correct, or current. Judging what you find is lesson 3.' }
          ] }
      ],
      outro: 'Exact error in quotes, strip what is yours, add the context, and turn every new term into a **better search**.' }
  ],

  flashcards: [
    { q: 'What are the four moves from problem to search query?', a: 'Copy the exact error (in quotes), strip your own IDs and names, add language and library, then read and refine one change at a time.' },
    { q: 'What should you strip from an error before searching?', a: 'Anything unique to you: IDs, request IDs, table names, file paths, timestamps, your own log message.' },
    { q: 'What do `"…"`, `site:` and `-word` do?', a: 'Exact phrase; only results from one website; exclude results containing that word.' },
    { q: 'What is the XY problem?', a: 'Asking about your attempted fix (Y) instead of your real goal (X), so every search and answer is about the wrong thing.' },
    { q: 'A result uses a term you have not seen. What do you do?', a: 'Write it down and search that term: knowing the proper name usually gives much better results.' }
  ],

  glossary: [
    { term: 'Search operator', def: 'A special word or symbol in a search query that changes how it matches, such as quotes, `site:` or a minus sign.', like: 'Telling the librarian "only this shelf" or "not that author".' },
    { term: 'Exact-phrase search', def: 'Putting words in quotation marks so the search engine only returns pages containing exactly that phrase.', like: 'Asking for a book by its exact title, not its topic.', aka: ['quoted search'] },
    { term: 'XY problem', def: 'Asking how to do your attempted solution (Y) instead of what you actually need (X), which leads to unhelpful answers.', like: 'Asking for a longer ladder when the real problem is that you locked yourself out.' },
    { term: 'Error type name', def: 'The name of a specific kind of error, such as `ConditionalCheckFailedException`, often the most searchable word in an error message.', like: 'The name of the illness, rather than "I feel rough".' },
    { term: 'Request ID (AWS)', def: 'A unique identifier AWS returns for one API call. Useful for support tickets and your own logs; useless in a web search.', like: 'A parcel’s tracking number: perfect for that parcel, meaningless for anyone else.', aka: ['RequestID'] },
    { term: 'Nil map', def: 'A Go map variable that was declared but never created with `make` or a literal. Reading it works; writing to it panics.', like: 'A filing cabinet drawn on paper: you can look in it, but you cannot file anything.' }
  ],

  takeaways: [
    'Search the **exact error**, in quotes, plus language and library.',
    '**Strip** your own IDs, names and paths: they match nothing.',
    'Learn the **name** of the thing, then search the name.',
    'If nothing fits, you may be searching your workaround, not your goal.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.lesson('fa-docs', {
  eli5: 'Before trusting a blog or a forum, read the official documentation for the language, the package and the cloud service, then the library’s own examples and tests, and if all else fails, the source code itself.',

  cards: [
    { kind: 'concept', title: 'The answer was in the docs all along',
      body: `You spend an hour on forum threads trying to work out why your HTTP client call to \`address-lookup\` hangs for ever when the provider is slow. Five threads, four opinions.

        Then a colleague opens the \`net/http\` package docs, scrolls to \`Client\`, and points at the \`Timeout\` field. Its comment says what it covers, and that zero means **no timeout**. Two minutes.

        Official documentation feels slower to read than a quick answer, but it is **correct for the version you use**, it is complete, and it is written by the people who built the thing. Seniors go there first. This lesson is how to read it without drowning.` },

    { kind: 'metaphor', title: 'The manual, the forum and the back panel',
      body: `Your washing machine shows error **E21**.

        - The **manufacturer’s manual** says exactly what E21 means for *your* model. Dry, but right.
        - A **forum** has people describing what worked for them, possibly on a different model.
        - **Unscrewing the back panel** shows you exactly how it works. Slower, a bit scary, and definitive.

        For code: the official docs are the manual. Stack Overflow and blogs are the forum. And with open-source libraries you are always allowed to take the back panel off: the **source code** is one click away.` },

    { kind: 'layers', title: 'Where to look, in order',
      body: 'Work down this stack. Most questions stop at layer two.',
      layers: [
        { label: 'Language docs', note: 'go.dev: the Tour, Effective Go, the language spec, release notes', icon: '🐹', tone: 'accent' },
        { label: 'Package docs', note: 'pkg.go.dev: every standard and third-party package, with types, functions and examples', icon: '📦', tone: 'accent' },
        { label: 'Cloud provider docs', note: 'AWS Developer Guides, API References, and the SDK’s package docs', icon: '☁️', tone: 'info' },
        { label: 'The library’s repository', note: 'Examples, tests, the README, the CHANGELOG, open and closed issues', icon: '🗂️', tone: 'info' },
        { label: 'The source code', note: 'When the docs are thin: read what the function really does', icon: '🔍', tone: 'warn' }
      ] },

    { kind: 'code', title: 'Reading a function signature',
      body: 'API references are mostly signatures and types. This one is from the AWS SDK for Go v2’s DynamoDB package. Learn to read it and you can read any Go API. **Tap the highlighted lines.**',
      code: { lang: 'go', src: `
        func (c *Client) PutItem(
          ctx context.Context,
          params *PutItemInput,
          optFns ...func(*Options),
        ) (*PutItemOutput, error)

        type PutItemInput struct {
          Item      map[string]types.AttributeValue // required
          TableName *string                         // required

          ConditionExpression       *string
          ExpressionAttributeValues map[string]types.AttributeValue
          // ...more optional fields
        }`,
        notes: {
          1: 'A **method** on `*Client`. So you first need a client, which the docs show how to create from your AWS config.',
          2: 'A `context.Context` first, as in almost all Go I/O: it carries deadlines and cancellation.',
          3: 'All the inputs travel in one struct. Click `PutItemInput` on pkg.go.dev to see every field and its comment.',
          4: '`...func(*Options)`: optional per-call settings. You can usually leave this out entirely.',
          5: 'An output struct **and** an `error`. Always check the error; the docs list which typed errors can come back.',
          8: 'The doc comments say which fields are required. Pointers like `*string` mean "optional, may be nil"; the SDK has helpers such as `aws.String` to make them.',
          11: 'This is the field behind the "conditional update" in your ticket. The AWS Developer Guide explains the expression syntax; the SDK reference only says the field exists.'
        } } },

    { kind: 'compare', title: 'Three kinds of AWS documentation',
      body: 'AWS docs are huge. Knowing which kind of page answers which kind of question saves hours.',
      cols: ['Answers', 'Example question'],
      rows: [
        ['**Developer Guide**', 'Concepts, how-tos, limits, best practice', 'How do condition expressions work?'],
        ['**API Reference**', 'Every operation, parameter and error, language-neutral', 'Which errors can PutItem return?'],
        ['**SDK package docs** (pkg.go.dev)', 'The Go types and functions for that API', 'What is the Go field name for the condition?'],
        ['**Code examples**', 'Working snippets per language', 'Show me PutItem in Go, end to end']
      ] },

    { kind: 'code', title: 'Examples and tests are documentation too',
      body: 'In Go, **example functions** live in `_test.go` files, appear on pkg.go.dev under "Examples", and are run by `go test`, so they cannot silently go stale. Tap the highlighted lines.',
      code: { lang: 'go', src: `
        // example_test.go
        package strings_test

        func ExampleCut() {
          before, after, found := strings.Cut("AB1 2CD", " ")
          fmt.Println(before, after, found)
          // Output: AB1 2CD true
        }`,
        notes: {
          4: 'Named `Example` + the function name. pkg.go.dev attaches it to the docs for `Cut`.',
          7: 'The `// Output:` comment is checked by `go test`. If the behaviour changes, the example fails, so examples stay true.'
        } },
      note: 'In any library’s repository, look for `example_test.go`, an `examples/` folder and ordinary `_test.go` files. Tests show real usage, including the edge cases the README skips.' },

    { kind: 'code', title: 'When the docs are thin, read the source',
      body: 'Go code is famously readable, the standard library included. These commands get you to the source fast. **Tap the highlighted lines.**',
      code: { lang: 'sh', src: `
        # docs in your terminal
        go doc net/http.Client
        go doc -all encoding/json

        # the source of one function
        go doc -src strings.Cut

        # where did this error message come from?
        grep -rn "superfluous response.WriteHeader" \\
          "$(go env GOROOT)/src/net/http"

        # third-party modules you depend on live here
        go env GOMODCACHE`,
        notes: {
          2: '`go doc` prints the same documentation as pkg.go.dev, for the versions you actually have installed.',
          6: '`-src` shows the code. Often a ten-line function answers a question the docs skipped.',
          9: 'Search for the **exact error text** in the source. You land on the line that produced it, with the condition that triggers it right above.',
          13: 'Your dependencies are downloaded here, at the exact versions in `go.mod`. You can grep them too. In your editor, "go to definition" does the same in one click.'
        } } },

    { kind: 'concept', title: 'Changelogs and release notes',
      body: `"It worked last week" often means **something was upgraded**. The record of what changed lives in:

        - **Go release notes**: one page per Go version on go.dev, listing language, tool and standard library changes
        - a library’s **CHANGELOG** file or **GitHub Releases** page
        - AWS SDK changelogs, per service module

        Read them when you upgrade, and when behaviour changes after an upgrade. Look for words like **breaking**, **deprecated**, **removed** and **behaviour change**.

        They also teach you new features. Go 1.22’s release notes, for example, describe the standard \`http.ServeMux\` learning method and wildcard patterns such as \`"GET /v1/orders/{id}"\`. Many older tutorials still say you need a third-party router for that.` },

    { kind: 'pitfall', title: 'Reading the docs for the wrong version',
      body: `pkg.go.dev shows the **latest** version of a package by default. If your \`go.mod\` pins an older one, you may read about a function your version does not have, or miss one it does.

        Check first:

        - your \`go.mod\` (and the \`go\` line for the language version)
        - the version picker on pkg.go.dev, set to match
        - for AWS, whether a page is for the SDK **v2** (\`github.com/aws/aws-sdk-go-v2/...\`) or the older v1 (\`github.com/aws/aws-sdk-go/...\`). The names look alike; the code does not

        \`go doc\` in your project avoids the problem: it reads the versions you actually have.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`site:pkg.go.dev aws-sdk-go-v2 dynamodb\`
        - \`go doc command examples\`
        - \`go testable examples Output comment\`
        - \`dynamodb developer guide condition expressions\`
        - \`go 1.22 release notes servemux patterns\`

        Official docs to bookmark: **go.dev/doc** (Tour, Effective Go, release notes), **pkg.go.dev** (start with the \`net/http\`, \`context\` and \`errors\` packages), and the **AWS documentation** site for the Developer Guide and API Reference of each service you use.` }
  ],

  activities: [
    { type: 'order', after: 2, prompt: 'You have a question about a library call. Put the places to look in a sensible order.',
      items: ['Language and package docs', 'The cloud provider’s guide or API reference', 'Examples and tests in the library’s repository', 'The source code itself'],
      explain: 'Official docs are correct and complete for your version, so start there. Examples and tests show real usage. The source is the final word when everything else is thin. Forums come in to fill gaps, not as the first stop.' },

    { type: 'match', after: 4, prompt: 'Which AWS documentation answers each question best?',
      pairs: [
        ['How do condition expressions work?', 'Developer Guide'],
        ['Every error PutItem can return', 'API Reference'],
        ['The Go field name for the condition', 'SDK package docs on pkg.go.dev'],
        ['A full PutItem program in Go', 'Code examples']
      ] },

    { type: 'cloze', after: 5, code: true, text: 'func {{ExampleCut}}() {\n  before, after, found := strings.Cut("a-b", "-")\n  fmt.Println(before, after, found)\n  // {{Output}}: a b true\n}',
      distractors: ['TestCut', 'BenchmarkCut', 'Result', 'Prints'],
      explain: 'Example functions are named `Example` plus the identifier they document, and the `// Output:` comment is checked by `go test`. Functions starting with `Test` and `Benchmark` are tests and benchmarks, not documentation examples.' },

    { type: 'short', q: 'Which Go command prints package documentation in your terminal (for example for `net/http.Client`)?', accept: ['go doc', 'godoc', 'go doc net/http.Client'],
      explain: '`go doc` shows the same documentation as pkg.go.dev, for the versions in your module. Add `-src` to see the source, or `-all` for the whole package.' },

    { type: 'tf', statement: 'pkg.go.dev automatically shows the documentation for the version in your project’s go.mod.', answer: false,
      explain: 'It shows the latest version by default; you pick another from its version list. `go doc`, run inside your project, uses the versions you actually depend on.' },

    { type: 'bucket', prompt: 'Where would you look first?', buckets: ['Official docs', 'Repo examples and tests', 'The source', 'Changelog'],
      items: [
        ['What does http.Client’s Timeout cover?', 0],
        ['What are DynamoDB’s condition expression functions?', 0],
        ['How do people actually call this library’s retry helper?', 1],
        ['Which edge cases does the library handle for empty input?', 1],
        ['Exactly when does this undocumented function return an error?', 2],
        ['Which line produces this strange error message?', 2],
        ['Why did behaviour change after we upgraded?', 3],
        ['Was this function deprecated in a recent version?', 3]
      ],
      explain: 'Concepts and behaviour: official docs. Real usage and edge cases: examples and tests. Precise, undocumented behaviour: the source. Anything that changed between versions: the changelog or release notes.' },

    { type: 'mcq', q: 'An AI-written snippet calls `dynamodb.New(sess)` but your project imports `github.com/aws/aws-sdk-go-v2/service/dynamodb`, which has no such function. What is the most likely explanation?',
      options: ['The snippet is written for the older v1 SDK', 'Your go.mod is corrupted', 'DynamoDB removed the function last week', 'You need to restart your editor'],
      answer: 0,
      why: [null, 'A broken go.mod gives build errors about modules, not one missing function.', 'AWS does not remove functions from a major version like that; check the changelog if you suspect it.', 'Editors do not create or hide library functions.'],
      explain: 'v1 and v2 of the AWS SDK for Go are different modules with different APIs; `New(session)` is the v1 style. In v2 you create a client with `dynamodb.NewFromConfig(cfg)`. Always check which version a snippet is for.' },

    { type: 'scenario', title: 'The router that wasn’t needed', intro: 'A teammate’s pull request registers routes like `mux.HandleFunc("GET /v1/orders/{id}", h.getOrder)` using only the standard library. A tutorial you learned from said the standard mux cannot match methods or path variables.',
      meters: { 'accuracy': 50, 'team trust': 60 },
      steps: [
        { text: 'Who is right?',
          choices: [
            { label: 'Check the `net/http` ServeMux docs and the Go release notes', score: 2, effects: { 'accuracy': 25 }, feedback: 'The docs describe method and wildcard patterns, and the Go 1.22 release notes announce them. Your tutorial was written before that.' },
            { label: 'Comment "this won’t work, use a router library"', score: 0, effects: { 'accuracy': -20, 'team trust': -15 }, feedback: 'Your teammate replies with a link to the release notes. Confidently wrong in a review is worse than asking.' },
            { label: 'Search for a blog post that agrees with your tutorial', score: 0, effects: { 'accuracy': -10 }, feedback: 'You will find one. Old posts never disappear. That is lesson 3’s problem.' }
          ] },
        { text: 'You want to know how to read `{id}` inside the handler. The docs only mention it briefly.',
          choices: [
            { label: 'Look up `Request.PathValue` on pkg.go.dev and read its example', score: 2, effects: { 'accuracy': 20 }, feedback: '`r.PathValue("id")` returns the matched segment. Short doc, clear example.' },
            { label: 'Parse `r.URL.Path` by splitting on "/"', score: 1, effects: { 'accuracy': -5 }, feedback: 'It works, but it duplicates what the router already did and breaks when the route changes.' }
          ] },
        { text: 'What do you do with what you learned?',
          choices: [
            { label: 'Approve the PR and add the pattern syntax to your personal notes', score: 2, effects: { 'team trust': 20 }, feedback: 'You learned a modern Go feature and reviewed accurately. Notes mean you will not have to look it up twice.' },
            { label: 'Approve quietly and move on', score: 1, effects: { 'team trust': 5 }, feedback: 'Fine, but next month you will look it up again.' }
          ] }
      ],
      outro: 'Official docs and release notes beat memory and old tutorials. **Check the version, then read the source of truth.**' }
  ],

  flashcards: [
    { q: 'In what order should you look for answers about a library?', a: 'Language and package docs, the cloud provider’s docs, the library’s examples and tests, then the source code.' },
    { q: 'What are Go example functions?', a: 'Functions named `ExampleXxx` in `_test.go` files. pkg.go.dev shows them as documentation, and `go test` checks their `// Output:` comment.' },
    { q: 'AWS Developer Guide vs API Reference?', a: 'The Developer Guide explains concepts and how-tos. The API Reference lists every operation, parameter and error.' },
    { q: 'How do you find the code that produced an error message?', a: 'Search the source for the exact text, for example with grep in `$(go env GOROOT)/src` or your module cache, or `go doc -src`.' },
    { q: 'When should you read changelogs and release notes?', a: 'When upgrading, and when behaviour changes after an upgrade. Look for breaking changes, deprecations and new features.' }
  ],

  glossary: [
    { term: 'pkg.go.dev', def: 'The official website for Go package documentation, covering the standard library and public third-party modules, with versions, examples and source links.', like: 'The library catalogue for every Go package.' },
    { term: 'go doc', def: 'The Go command that prints package documentation (and, with -src, source code) in the terminal for the versions your project uses.', like: 'The manual kept in the glovebox.' },
    { term: 'API reference', def: 'Documentation that lists every function, type, operation or endpoint of an API with its parameters, results and errors.', like: 'A dictionary: complete and exact, not a story.' },
    { term: 'Developer Guide (AWS)', def: 'The AWS documentation for one service that explains concepts, how-tos and best practice, as opposed to its API Reference.', like: 'The owner’s handbook rather than the parts list.' },
    { term: 'Example function (Go)', def: 'A function named ExampleXxx in a _test.go file that documents usage, shows on pkg.go.dev and is checked by go test against its Output comment.', like: 'A recipe photo that is re-cooked every night to prove it still looks like that.' },
    { term: 'Changelog', def: 'A file or page listing the changes in each release of a project, including fixes, new features, deprecations and breaking changes.', like: 'The service history book of a car.', aka: ['CHANGELOG', 'release notes'] },
    { term: 'Module cache', def: 'The folder where Go stores downloaded dependencies at the exact versions your go.mod requires. `go env GOMODCACHE` prints where it is.', like: 'The storeroom where every part you ordered is kept.' }
  ],

  takeaways: [
    '**Official docs first**: go.dev, pkg.go.dev, the AWS guides.',
    'Examples and tests in the repo show real usage and edge cases.',
    'When docs are thin, **read the source**: `go doc -src`, grep the error text.',
    'Check the **version**; read changelogs when anything was upgraded.'
  ],

  links: [
    { label: 'Go documentation', url: 'https://go.dev/doc/' },
    { label: 'Go: package net/http', url: 'https://pkg.go.dev/net/http' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.lesson('fa-judge', {
  eli5: 'Not everything you find is true for you: check how old it is and which version it is for, treat AI answers as drafts, prove claims with a tiny program, and check the licence before copying code.',

  cards: [
    { kind: 'concept', title: 'Confident, popular and wrong',
      body: `Two answers land on your screen in one afternoon.

        A Stack Overflow answer with hundreds of votes says that in table-driven tests you **must** write \`tc := tc\` inside the loop. An AI assistant says you can reverse a string with \`strings.Reverse(s)\`.

        The first was essential advice for years and is now unnecessary: since Go 1.22 every loop iteration gets its own variable. The second never existed: there is no \`strings.Reverse\` in Go’s standard library.

        Both were said with total confidence. Finding an answer is half the job. **Judging** whether it is true, for your version, in your code, is the other half.` },

    { kind: 'metaphor', title: 'Buying a second-hand car',
      body: `You do not buy a used car because the advert says "excellent condition". You check:

        - **the year and the mileage** (how old is this answer, which version?)
        - **who is selling** (official docs, a maintainer, an anonymous blog, an AI?)
        - **the service history** (comments, edits, "this no longer works")
        - and you **take it for a test drive** (run it in a tiny program)

        Most adverts are honest. Some are out of date. A few are nonsense written beautifully. The test drive is cheap, and it is the only check that cannot lie to you.` },

    { kind: 'concept', title: 'Dates and versions first',
      body: `Before reading an answer in detail, look at **when** it was written and **for what**:

        - **The date.** Go, libraries and AWS all change. An answer from many years ago may be correct for a world that no longer exists.
        - **The Go version.** Loop variables, generics, the \`ServeMux\` patterns: all arrived in specific versions.
        - **The library’s major version.** \`github.com/aws/aws-sdk-go\` (v1) and \`github.com/aws/aws-sdk-go-v2\` look alike and are completely different APIs.
        - **Deprecations.** Older answers use \`ioutil.ReadAll\`; the \`io/ioutil\` package is deprecated, and \`io.ReadAll\` is the modern equivalent.

        Then compare with your \`go.mod\`. If they do not match, the answer might still help, but you have to translate it.` },

    { kind: 'code', title: 'Advice that went out of date',
      body: 'You will see this line in countless older answers and codebases. Tap the highlighted lines.',
      code: { lang: 'go', src: `
        for _, tc := range tests {
          tc := tc // old advice: copy the loop variable
          t.Run(tc.name, func(t *testing.T) {
            t.Parallel()
            check(t, tc)
          })
        }

        body, err := ioutil.ReadAll(resp.Body) // old
        body, err := io.ReadAll(resp.Body)     // modern`,
        notes: {
          2: 'Before Go 1.22, all iterations shared **one** `tc` variable, so parallel subtests could all see the last row. This copy fixed it. From Go 1.22 (if your `go.mod` says so) each iteration has its own `tc`, and the line is harmless but unnecessary.',
          4: '`t.Parallel()` is why the old bug mattered: the subtests ran after the loop had moved on.',
          9: '`io/ioutil` still compiles, but it is deprecated. Linters will flag it. A sign the answer you copied is old.',
          10: 'Same behaviour, current package.'
        } } },

    { kind: 'compare', title: 'Where answers come from',
      body: 'Every source has a strength and a trap.',
      cols: ['Strength', 'Trap'],
      rows: [
        ['**Official docs**', 'Correct for a stated version', 'Can be terse; you may read the wrong version'],
        ['**Stack Overflow**', 'Exact error messages, votes, comments', 'Old top answers outvote newer, better ones'],
        ['**GitHub issues**', 'Known bugs, workarounds, maintainers’ own words', 'Long threads; the fix may be in a later release'],
        ['**Blog posts**', 'A walkthrough with context', 'Rarely updated; one person’s setup'],
        ['**AI assistants**', 'Explains, drafts and adapts to your code fast', 'Invents functions and mixes versions, confidently']
      ] },

    { kind: 'concept', title: 'AI assistants: great draftsman, unreliable witness',
      body: `AI assistants are genuinely useful: explaining an unfamiliar error, translating a v1 SDK snippet to v2, drafting a table of test cases, summarising a long GitHub issue. Use them.

        But they produce **plausible** text, not checked text. Typical failures:

        - a function that does not exist (\`strings.Reverse\`)
        - a real function with the wrong signature, or from a different major version
        - a confident claim about behaviour ("PutItem returns no error when the condition fails")

        This is [[Hallucination|hallucination]], and it reads exactly like a correct answer. So: AI for **explaining and drafting**, then verify every claim that matters in the docs or by running it. And never paste secrets or customer data into an AI tool your company has not approved.` },

    { kind: 'code', title: 'Prove it with a tiny program',
      body: 'Claim from a chat: *"Ranging over a Go map gives you the keys in the order you inserted them."* Do not argue: test it in two minutes.',
      code: { lang: 'go', src: `
        package main

        import "fmt"

        func main() {
          m := map[string]int{"a": 1, "b": 2, "c": 3, "d": 4}
          for i := 0; i < 3; i++ {
            for k := range m {
              fmt.Print(k, " ")
            }
            fmt.Println()
          }
        }`,
        notes: {
          1: 'A whole program in one file. Put it in a scratch folder and `go run .`, or paste it into the Go Playground on go.dev.',
          7: 'Loop a few times. A claim about ordering needs more than one look.',
          8: 'Run it: the order will usually differ between loops and runs. The Go spec says map iteration order is **not specified**, and the runtime deliberately varies it. Claim disproved. If you need order, sort the keys.'
        } },
      note: 'For AWS behaviour, the "tiny program" is a small test against a sandbox account or DynamoDB Local, never production.' },

    { kind: 'steps', title: 'Checking an answer before you use it',
      body: 'Five quick checks, cheapest first.',
      steps: [
        { title: 'Date and version', body: 'When was it written? For which Go version and which major version of the library? Does that match your go.mod?' },
        { title: 'Cross-check the docs', body: 'Does the function exist on pkg.go.dev with that signature? Does the AWS guide agree with the behaviour described?' },
        { title: 'Run it small', body: 'Reproduce the claim in a tiny program or a unit test before it goes anywhere near your service.' },
        { title: 'Read every line you paste', body: 'If you cannot explain a line, you cannot defend it in review or debug it at 3 a.m.' },
        { title: 'Keep the test', body: 'Turn the check into a test in your codebase, so the behaviour stays proven.' }
      ] },

    { kind: 'concept', title: 'Licences: can you copy it at all?',
      body: `Code you find has an owner and a **licence**, and your company cares, a lot:

        - **Permissive** licences (MIT, BSD, Apache 2.0) allow reuse, usually requiring that you keep the copyright and licence notice.
        - **Copyleft** licences (such as the GPL) can require you to release your own code under the same licence when you distribute it. Many companies restrict these.
        - **No licence** on a public repo does not mean free: by default, nobody has been granted permission to reuse it.
        - **Stack Overflow** content is published under a Creative Commons Attribution-ShareAlike licence, which asks for attribution.

        pkg.go.dev shows each module’s licence. Rules of thumb: prefer docs and examples over copying large chunks, link where an idea came from, and **follow your company’s policy**; ask if unsure. This is not legal advice, so when in doubt, your team or legal department decides.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`go 1.22 loop variable change\`
        - \`io/ioutil deprecated replacement\`
        - \`aws sdk go v1 vs v2 differences\`
        - \`go map iteration order\`
        - \`mit vs apache vs gpl license differences\`

        Sources of truth: the **Go release notes** and the **Go language specification** on go.dev, the package docs on pkg.go.dev (which also show each module’s licence), the **AWS SDK for Go v2 Developer Guide**, and your company’s open-source policy.` }
  ],

  activities: [
    { type: 'bucket', after: 2, prompt: 'Reading an answer you found. Good sign or red flag?', buckets: ['Good sign', 'Red flag'],
      items: [
        ['Links to the official docs for its claims', 0],
        ['States the Go and library versions it was tested with', 0],
        ['Imports github.com/aws/aws-sdk-go when you use v2', 1],
        ['Top comment says "this no longer works"', 1],
        ['Uses ioutil.ReadAll throughout', 1],
        ['Updated recently by the library’s maintainer', 0],
        ['Just code, no explanation, from many years ago', 1]
      ],
      explain: 'Good answers say what version they are for and point at sources you can check. Old packages, the wrong SDK major version and "doesn’t work any more" comments mean you are reading history.' },

    { type: 'ab', after: 3, q: 'Your project is on a current Go version. Which snippet would you rather keep?',
      a: { lang: 'go', label: 'Older style', src: `
        data, err := ioutil.ReadAll(resp.Body)
        if err != nil {
          return err
        }` },
      b: { lang: 'go', label: 'Current style', src: `
        data, err := io.ReadAll(resp.Body)
        if err != nil {
          return err
        }` },
      answer: 'b',
      explain: '`io.ReadAll` does the same job and is the current home of the function. `io/ioutil` is deprecated, still compiles, and is a reliable sign the code (or the answer it came from) is old.' },

    { type: 'spot', prompt: 'An AI assistant wrote this. One line will not compile. Tap it.',
      code: { lang: 'go', src: `
        // isPalindrome reports whether s reads the same
        // forwards and backwards, ignoring case.
        func isPalindrome(s string) bool {
          s = strings.ToLower(strings.TrimSpace(s))
          return s == strings.Reverse(s)
        }` },
      lines: [5],
      explain: 'There is no `strings.Reverse` in the standard library. The rest looks so normal that it is easy to trust. One look at the `strings` package index on pkg.go.dev, or one `go build`, catches it.' },

    { type: 'match', prompt: 'Match each source to what it is best for.',
      pairs: [
        ['Official docs', 'The correct behaviour for a stated version'],
        ['Stack Overflow', 'Exact error messages, with votes and comments'],
        ['GitHub issues', 'Known bugs and workarounds from maintainers'],
        ['Blog posts', 'A walkthrough of one setup, with context'],
        ['AI assistants', 'Fast explanations and first drafts to verify']
      ] },

    { type: 'tf', statement: 'Code in a public GitHub repository with no licence file is free to copy into your company’s product.', answer: false,
      explain: 'No licence means nobody has been granted permission to reuse it; copyright still applies. Prefer code with a clear licence your company allows, and follow your company’s policy.' },

    { type: 'multi', q: 'An AI says: "If a DynamoDB condition fails, PutItem returns no error." Which are good ways to check?',
      options: ['Read the PutItem page in the DynamoDB API Reference', 'Write a small test against DynamoDB Local or a sandbox table', 'Ask the same AI again, more firmly', 'Check the error types listed in the SDK’s package docs', 'Try it on the production table'],
      answers: [0, 1, 3],
      explain: 'The API Reference and SDK docs list `ConditionalCheckFailedException` as an error PutItem can return, and a tiny test proves it. Asking again gives you another confident sentence, and production is never the place to experiment.' },

    { type: 'mcq', q: 'A colleague insists Go maps keep insertion order "because it always comes out that way for me". What is the quickest convincing check?',
      options: ['A tiny program that ranges over the same map several times', 'Count the upvotes on a Stack Overflow answer about it', 'Ask an AI assistant to settle it', 'Read a blog post about Go performance'],
      answer: 0,
      why: [null, 'Votes measure popularity, not truth, and may be for an older version.', 'The AI may agree with whoever asked last.', 'Unlikely to address the exact claim.'],
      explain: 'A program you can both run settles it in two minutes: the order varies between loops and runs. The Go spec backs it up: map iteration order is not specified.' },

    { type: 'scenario', title: 'The helpful assistant', intro: 'You ask an AI assistant how to make `PutItem` only create an order if it does not already exist. It replies with tidy code and the line: *"If the item exists, PutItem simply returns nil and does nothing."*',
      meters: { 'correctness': 50, 'time': 80 },
      steps: [
        { text: 'The code uses `ConditionExpression: aws.String("attribute_not_exists(pk)")`. What now?',
          choices: [
            { label: 'Check the condition syntax and the error behaviour in the AWS docs', score: 2, effects: { 'correctness': 20, 'time': -10 }, feedback: 'The condition is right. But the docs say a failed condition returns `ConditionalCheckFailedException`, not nil. The AI’s explanation was wrong even though its code was nearly right.' },
            { label: 'Paste it in and open a PR; it looks right', score: 0, effects: { 'correctness': -25 }, feedback: 'Your code treats "already exists" as success without checking the error. Duplicate requests now surface as 500s.' }
          ] },
        { text: 'How do you prove your handling of the duplicate case?',
          choices: [
            { label: 'A test that writes the same order twice against DynamoDB Local and checks the second call’s error with errors.As', score: 2, effects: { 'correctness': 25, 'time': -15 }, feedback: 'The test fails first, then passes once you handle the typed error. The behaviour is now proven and stays proven.' },
            { label: 'Try it once by hand against the staging table', score: 1, effects: { 'correctness': 10, 'time': -10 }, feedback: 'Better than nothing, but nothing stops it breaking again later.' },
            { label: 'Try it against production with a test order', score: 0, effects: { 'correctness': -10 }, feedback: 'Real data, real customers, real risk. Never experiment in production.' }
          ] },
        { text: 'The AI’s answer included a 40-line helper copied, it says, "from a popular GitHub repo". What do you check?',
          choices: [
            { label: 'Find the original repo, check its licence and your company’s policy, or write it yourself', score: 2, effects: { 'correctness': 10 }, feedback: 'The repo turns out to be GPL, which your company does not allow in services. You write a six-line version yourself.' },
            { label: 'Nothing; if the AI produced it, it is free to use', score: 0, effects: { 'correctness': -10 }, feedback: 'Copyright and licences do not disappear because an AI repeated the code.' }
          ] }
      ],
      outro: 'Use AI to **explain and draft**. Verify every claim in the docs, prove behaviour with a **tiny program or test**, and check where copied code came from.' }
  ],

  flashcards: [
    { q: 'What do you check first on any answer you find?', a: 'Its date, the Go version, and the library’s major version, compared with your go.mod.' },
    { q: 'What are AI assistants good for, and what must you do with their output?', a: 'Explaining and drafting. Verify every important claim in the docs or by running it, because they can invent functions and behaviour.' },
    { q: 'How do you settle a claim about how code behaves?', a: 'Reproduce it in a tiny program or test (`go run`, the Go Playground, or DynamoDB Local for AWS), not by argument.' },
    { q: 'Permissive vs copyleft licence?', a: 'Permissive (MIT, BSD, Apache 2.0) allows reuse with attribution. Copyleft (GPL) can require you to release your own code under the same licence when distributed.' },
    { q: 'Why is `tc := tc` in old Go tests no longer needed?', a: 'Since Go 1.22 each loop iteration has its own variable, so closures and parallel subtests no longer share one.' }
  ],

  glossary: [
    { term: 'Software licence', def: 'The terms under which you may use, change and share someone else’s code. Without one, you generally have no permission to reuse it.', like: 'The rules printed on a rental agreement.', aka: ['license', 'open-source licence'] },
    { term: 'Permissive licence', def: 'A licence such as MIT, BSD or Apache 2.0 that allows reuse, including in closed products, usually requiring you to keep the copyright notice.', like: 'A recipe you may use anywhere, as long as you credit the chef.' },
    { term: 'Copyleft licence', def: 'A licence such as the GPL that lets you reuse code but can require you to release your own code under the same terms when you distribute it.', like: 'Borrowing a book on condition that anything you write in it is shared too.', aka: ['copyleft'] },
    { term: 'GitHub issue', def: 'A public bug report, question or feature request on a project’s GitHub repository, often with discussion from maintainers and workarounds.', like: 'The complaints and fixes book at a shop counter.' },
    { term: 'Accepted answer', def: 'The answer on Stack Overflow that the asker marked as solving their problem. Not necessarily the best or most current one.', like: 'The answer that worked for one person, once.' },
    { term: 'Tiny reproduction program', def: 'A minimal, standalone program written only to test one claim about how code behaves.', like: 'A test drive around the block before buying the car.', aka: ['scratch program', 'repro'] }
  ],

  takeaways: [
    'Check the **date and the version** before you read the details.',
    'AI is a great **draftsman**, an unreliable **witness**: verify.',
    'Settle claims with a **tiny program**, not an argument.',
    'Check the **licence** and your company’s policy before copying code.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.lesson('fa-ask', {
  eli5: 'When you are stuck, try for a set time first, then ask in a public channel with what you wanted, what you tried, what happened and a tiny example, and save the answer so you never ask twice.',

  cards: [
    { kind: 'concept', title: 'Stuck for three hours, solved in five minutes',
      body: `Tuesday. Your PATCH handler saves an empty channel and you cannot see why. You try things. You search. You try more things. Lunch passes. At 4pm you finally message the team, and a senior replies in five minutes: *"Your struct field is lowercase, so encoding/json can’t set it."*

        You were not wrong to try alone first. But somewhere around the first hour, trying alone stopped being learning and became **waiting**.

        Asking for help is a professional skill, not a weakness. Seniors ask all the time. They are just good at **when** to ask and **how** to ask so the answer comes back fast.` },

    { kind: 'metaphor', title: 'Ringing the garage',
      body: `Ring a garage and say *"My car’s making a noise"* and the mechanic can only say "bring it in".

        Say *"A high squeal from the front left wheel, only when braking under 20 mph, since I had the tyres changed on Saturday"* and they can probably tell you on the phone it is the brake pads, and what to check.

        Same car, same mechanic. The difference is **what you tried, what you expected, what happened, and when it started**. A good help request does the mechanic’s first ten minutes for them.` },

    { kind: 'concept', title: 'Timebox first, then ask',
      body: `Before asking, give yourself a **timebox**: a fixed amount of real effort. Many teams suggest somewhere between 30 minutes and an hour for a junior; your team may say otherwise, so ask what they prefer.

        In that time, do the cheap things:

        - read the error slowly, all of it
        - search the exact error text
        - check the official docs for the call you are making
        - try to reproduce it in something smaller

        When the timer goes and you are not clearly closer, **ask**. Asking too early skips learning; asking too late wastes your day and delays the team. Set an actual timer: an hour disappears quickly when you are stuck.` },

    { kind: 'code', title: 'A help request that gets answered',
      body: 'Use the same shape every time. It takes five minutes to write and often saves an hour. **Tap the highlighted lines.**',
      code: { lang: 'text', src: `
        Context:  orders-api, PATCH /v1/patients/{id}/preferences
        Goal:     save the patient's chosen channel
        Tried:    1. logged the raw body: {"channel":"email"}
                  2. searched "json.Unmarshal fields empty"
                  3. reproduced it in a 15-line program
        Expected: p.channel == "email"
        Actual:   p.channel is "" and err is nil
        Example:  (15-line main.go, pasted in the thread)
        Question: why is the field empty with no error?`,
        notes: {
          1: '**Context**: which service, which endpoint. One line.',
          2: '**Goal**: what you are trying to achieve. Protects against the XY problem: someone may know a better route.',
          3: '**What you tried**: proves you did your homework, and stops people suggesting things you already did.',
          6: '**Expected vs actual**: the gap is the bug. Exact values, not "it doesn’t work".',
          8: '**A minimal example** others can run. The single most powerful thing in a help request.',
          9: 'One clear **question** at the end, so people know what you need.'
        } } },

    { kind: 'code', title: 'A minimal reproducible example',
      body: 'Shrink the problem until only the bug is left: no database, no service, no framework. Very often the cause becomes obvious while you shrink it. **Tap the highlighted lines.**',
      code: { lang: 'go', src: `
        package main

        import (
          "encoding/json"
          "fmt"
        )

        type prefs struct {
          channel string \`json:"channel"\`
        }

        func main() {
          var p prefs
          err := json.Unmarshal([]byte(\`{"channel":"email"}\`), &p)
          fmt.Printf("%+v %v\\n", p, err) // {channel:} <nil>
        }`,
        notes: {
          1: 'A complete program. Anyone can paste it into the Go Playground and see exactly what you see.',
          9: 'The bug: `channel` starts with a lowercase letter, so it is **unexported** and `encoding/json` cannot set it. `go vet` warns about a JSON tag on an unexported field.',
          14: 'The real request body, inlined. No HTTP server needed to show the problem.',
          15: 'The surprising output in a comment: an empty field and no error.'
        } },
      note: 'From a 2,000-line service to 16 lines. If the bug disappears while shrinking, the last thing you removed is your suspect.' },

    { kind: 'concept', title: 'Explain it to the duck',
      body: `[[Rubber duck debugging]] is the old trick of explaining your code, line by line, out loud, to a rubber duck (or a patient plant). It sounds silly and it works absurdly often.

        Why? Explaining forces you to say what each line **actually** does instead of what you **assume** it does. The moment you say "and then the JSON is copied into the struct… which has a lowercase field…" you hear the problem.

        Writing a good help request is the same trick. Many developers find that a good share of their questions answer themselves while they write the "Tried / Expected / Actual" part. That is not wasted effort: it is the request working.` },

    { kind: 'compare', title: 'Public channel or direct message?',
      body: 'Default to the team channel. DMs feel safer, but they help fewer people.',
      cols: ['Team channel (or thread)', 'Direct message'],
      rows: [
        ['Who can answer', 'Whoever knows, and is free', 'One person, who may be busy'],
        ['Who learns', 'Everyone reading, now and later', 'Just you'],
        ['Searchable later', 'Yes', 'Effectively no'],
        ['Good for', 'Technical questions, "how does X work here?"', 'Personal or sensitive things; follow-ups with someone already helping'],
        ['Feels', 'Exposed, at first', 'Comfortable, but it piles work on one person']
      ] },

    { kind: 'pitfall', title: 'Questions nobody can answer',
      body: `Three openers that stall:

        - **"Hi"** … and then nothing. People wait for the question; you wait for a reply. Put the question in the first message.
        - **"Does anyone know DynamoDB?"** This is **asking to ask**. Nobody wants to say yes before knowing what they are signing up for. Just ask the actual question.
        - **"It doesn’t work."** What does it do instead? What did you expect? Paste the exact error, not a summary of it.

        And one in the other direction: do not paste a screenshot of code or an error. Paste the **text**, in a code block, so people can search and copy it.` },

    { kind: 'tip', title: 'Never ask the same question twice',
      body: `When you get an answer, spend two minutes making it **permanent**:

        - **Close the loop in the thread:** "Solved: the field was unexported. Thanks!" The next person who searches finds the answer, not just the question.
        - **Add it to your notes or personal glossary:** the problem, the cause, the fix, and the error text so you can search it later.
        - **Fix the source** if others will hit it too: a line in the README, a comment in the code, a runbook entry, or a linter rule.

        Asking a question once is normal. Asking the same question twice tells people their time was not worth saving. Your notes are what make you faster every month.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`how to ask good technical questions\`
        - \`minimal reproducible example\`
        - \`rubber duck debugging\`
        - \`xy problem\`
        - \`go playground share code\`

        Useful references: Stack Overflow’s help pages on asking a good question and on creating a minimal, reproducible example, and the Go Playground on go.dev for sharing runnable snippets (never paste company code or secrets into public tools). And ask your team where questions should go: most have a channel for exactly this.` }
  ],

  activities: [
    { type: 'order', after: 3, prompt: 'Put the parts of a help request in a sensible order.',
      items: ['Context: service and endpoint', 'Goal: what you are trying to do', 'What you tried', 'What you expected', 'What actually happened', 'A minimal example', 'Your question'],
      explain: 'Context and goal frame the problem. What you tried saves people from repeating it. Expected vs actual pins down the bug. The example lets them see it. The question tells them exactly what you need.' },

    { type: 'cloze', after: 3, text: 'A good help request says what you {{tried}}, what you {{expected}} to happen, and what actually {{happened}}, with a {{minimal}} example.',
      distractors: ['hoped', 'broke', 'complete', 'guessed'],
      explain: 'Tried, expected, happened, and a minimal example: the four things that let someone answer without a meeting.' },

    { type: 'tf', after: 5, statement: 'Explaining your code line by line out loud often reveals the bug before anyone else replies.', answer: true,
      explain: 'This is rubber-duck debugging. Explaining forces you to say what the code actually does rather than what you assume it does, and the gap between the two is often the bug.' },

    { type: 'spot', prompt: 'This help request has one line that gives the helper nothing to work with. Tap it.',
      code: { lang: 'text', src: `
        orders-api, PATCH /v1/patients/{id}/preferences
        Goal: save the patient's chosen channel
        Tried: logged the body, it has "channel":"email"
        It doesn't work.
        Example: 15-line main.go below` },
      lines: [4],
      explain: '"It doesn’t work" hides the most important information: what actually happened. An empty field? An error? A 500? Replace it with the exact actual result and the exact expected one.' },

    { type: 'ab', q: 'Two messages in the team channel. Which gets a faster, better answer?',
      a: { lang: 'text', label: 'Asking to ask', src: `
        Hi, does anyone here know
        DynamoDB well? Have a
        quick question` },
      b: { lang: 'text', label: 'The question', src: `
        PutItem with attribute_not_exists(pk)
        returns ConditionalCheckFailedException
        on the first write in my test. Expected
        success. Table is fresh from DynamoDB
        Local. Snippet in thread. What am I
        missing?` },
      answer: 'b',
      explain: 'The direct question can be answered by anyone who reads it, immediately. Asking to ask makes people volunteer before they know the question, so most just wait.' },

    { type: 'bucket', prompt: 'Team channel or direct message?', buckets: ['Team channel', 'Direct message'],
      items: [
        ['How do I run the orders-api integration tests locally?', 0],
        ['Why does PutItem fail with this error in my test?', 0],
        ['What does "v4 handler" mean in our codebase?', 0],
        ['I’m struggling and would like to talk about my workload', 1],
        ['A follow-up for the person already helping you in a call', 1],
        ['Is the staging environment down for everyone?', 0]
      ],
      explain: 'Technical questions go where everyone can answer and learn, and where the answer can be found later. Personal topics and follow-ups with someone already helping belong in a DM.' },

    { type: 'scenario', title: 'The empty field', intro: 'Your PATCH handler saves an empty channel. No error, no crash. It is 10am and you have a PR due today.',
      meters: { 'time': 80, 'learning': 30 },
      steps: [
        { text: 'How do you start?',
          choices: [
            { label: 'Set a 45-minute timer and do the cheap checks: logs, search, docs', score: 2, effects: { 'learning': 15, 'time': -10 }, feedback: 'You confirm the body arrives correctly and find posts about "json fields empty", but nothing that obviously fits. Timer goes.' },
            { label: 'Message the senior immediately', score: 1, effects: { 'time': -5 }, feedback: 'They help, but ask "what have you tried?", and you have nothing to say yet.' },
            { label: 'Keep trying alone until it works, however long', score: 0, effects: { 'time': -40 }, feedback: 'It is 3pm. You have tried twenty things and learned that you are tired.' }
          ] },
        { text: 'The timer is up. What do you do before posting?',
          choices: [
            { label: 'Shrink it to a 15-line program that shows the bug', score: 2, effects: { 'learning': 25, 'time': -10 }, feedback: 'While shrinking you stare at `channel string` and remember: lowercase means unexported. Solved before you even posted.' },
            { label: 'Paste the whole 300-line handler file into the channel', score: 0, effects: { 'time': -15 }, feedback: 'Nobody reads 300 lines. One person asks you to narrow it down.' }
          ] },
        { text: 'You solved it yourself. Now what?',
          choices: [
            { label: 'Add it to your notes with the symptom and fix, and mention it in the team channel', score: 2, effects: { 'learning': 20 }, feedback: 'Someone replies "ah, that got me last year too". Next time you, or they, search the notes and find it in seconds.' },
            { label: 'Move on; it is fixed', score: 1, effects: { 'learning': 5 }, feedback: 'Fine for today. In three months you will lose another hour to the same bug.' }
          ] }
      ],
      outro: 'Timebox, shrink, ask with **tried / expected / actual / example**, in public, and **write the answer down**.' },

    { type: 'explain', prompt: 'You have spent an hour on this: calls from `orders-api` to `address-lookup` fail in staging with `context deadline exceeded`, but work locally. Write the message you would post in the team channel.',
      model: 'orders-api → address-lookup calls fail in staging with "context deadline exceeded", but work locally. Goal: get postcode lookups working in staging. Tried: checked address-lookup is healthy in staging (it responds to curl from my laptop), searched the error, confirmed our client timeout is 2s. Expected: a 200 within 2s. Actual: every call times out after 2s. Logs and the client config are in the thread. Is there something different about networking between services in staging?',
      keywords: ['context deadline exceeded', 'staging', 'tried', 'expected', 'actual', 'timeout'] }
  ],

  flashcards: [
    { q: 'What is a timebox, and why use one before asking?', a: 'A fixed amount of effort (often 30–60 minutes) spent on cheap checks first. It balances learning alone against wasting the day.' },
    { q: 'What goes in a good help request?', a: 'Context, goal, what you tried, what you expected, what actually happened, a minimal example, and one clear question.' },
    { q: 'What is a minimal reproducible example?', a: 'The smallest complete program that still shows the problem, with nothing else in it, so anyone can run it and see what you see.' },
    { q: 'Why ask in a public channel rather than a DM?', a: 'More people can answer, everyone learns, and the answer can be found later. DMs are for personal topics or follow-ups.' },
    { q: 'What do you do after getting an answer?', a: 'Post "solved" with the cause in the thread, add it to your notes, and fix the docs or code if others will hit it too.' }
  ],

  glossary: [
    { term: 'Timebox', def: 'A fixed amount of time you agree to spend on something before stopping to reassess or ask for help.', like: 'A parking meter: when it runs out, you move.', aka: ['time-box', 'time box'] },
    { term: 'Minimal reproducible example', def: 'The smallest complete program that still shows a problem, with everything unrelated removed, so others can run it and see the same result.', like: 'Bringing the one squeaky wheel to the mechanic, not the whole car.', aka: ['MRE', 'minimal example', 'reprex'] },
    { term: 'Asking to ask', def: 'Asking whether anyone can help ("does anyone know DynamoDB?") instead of asking the actual question.', like: 'Knocking and waiting, when the door has a letterbox.' },
    { term: 'Help request', def: 'A written question for colleagues that includes context, goal, what was tried, expected and actual results, and an example.', like: 'A good call to the garage: symptom, when it started, what you checked.' },
    { term: 'Expected vs actual', def: 'Stating precisely what you thought would happen and what did happen. The gap between them describes the bug.', like: '"I ordered a latte; I got a tea."' },
    { term: 'Unexported field', def: 'A Go struct field whose name starts with a lowercase letter, so code outside its package (including encoding/json) cannot read or set it.', like: 'A drawer that only people in your own office can open.' }
  ],

  takeaways: [
    '**Timebox** your effort, then ask. Not before, not hours after.',
    'Ask with **context, goal, tried, expected, actual, example**.',
    'Shrink it to a **minimal example**: you often solve it on the way.',
    'Ask in **public**, then **write the answer down** so nobody asks twice.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════

KS.boss('dev-research', {
  title: 'The Oracle of Outdated Answers',
  intro: 'It knows everything, and half of it stopped being true years ago. Search precisely, read the real docs, test every claim and ask for help like a professional to get past it.',
  questions: [
    { type: 'ab', q: 'Calls to another service fail with `context deadline exceeded`. Which search is better?',
      a: { lang: 'text', label: 'Own words', src: `
        orders-api slow requests address-lookup
        not working staging 81f3c2` },
      b: { lang: 'text', label: 'Exact error', src: `
        "context deadline exceeded" go http client
        timeout` },
      answer: 'b',
      explain: 'The exact error in quotes, the language and the thing you were calling match what thousands of others have written. Service names and IDs are yours alone and match nothing.' },

    { type: 'bucket', prompt: 'Building a query from a log line. Keep or strip?', buckets: ['Keep', 'Strip'],
      items: [
        ['ConditionalCheckFailedException', 0],
        ['UpdateItem', 0],
        ['aws-sdk-go-v2', 0],
        ['RequestID: 4KD9...', 1],
        ['jh-staging-accounts', 1],
        ['patient 72ab10', 1]
      ],
      explain: 'Keep shared, searchable words (error types, API calls, library names). Strip what is unique to you (IDs, table names, request IDs).' },

    { type: 'cloze', text: 'Copy the exact {{error}} in quotes, strip your own {{IDs}}, and add the {{library}} name.',
      distractors: ['timestamp', 'feelings', 'company', 'ticket'],
      explain: 'Those three moves turn most failed searches into good ones. Refine one change at a time from there.' },

    { type: 'match', prompt: 'Where do you look first?',
      pairs: [
        ['What does http.Client’s Timeout cover?', 'net/http docs on pkg.go.dev'],
        ['Which errors can PutItem return?', 'DynamoDB API Reference'],
        ['How do people really call this helper?', 'The library’s examples and tests'],
        ['Why did it break after the upgrade?', 'The changelog or release notes'],
        ['What does this undocumented function do?', 'The source code']
      ] },

    { type: 'spot', prompt: 'This snippet mixes two versions of the AWS SDK for Go. Tap the line that will not compile.',
      code: { lang: 'go', src: `
        import (
          "github.com/aws/aws-sdk-go-v2/config"
          "github.com/aws/aws-sdk-go-v2/service/dynamodb"
        )

        cfg, err := config.LoadDefaultConfig(ctx)
        if err != nil { return err }
        client := dynamodb.New(sess)` },
      lines: [8],
      explain: '`dynamodb.New(sess)` is the v1 SDK style, built from a session. In v2 you write `dynamodb.NewFromConfig(cfg)`. Mixed-version snippets are common in old answers and AI output.' },

    { type: 'short', q: 'Which Go command prints a package’s documentation in your terminal, and with `-src` shows a function’s source?', accept: ['go doc'],
      explain: '`go doc` reads the documentation for the versions your project actually uses, so it avoids reading the wrong version on the website.' },

    { type: 'tf', statement: 'The highest-voted answer on Stack Overflow is always the most current one.', answer: false,
      explain: 'Old answers collect votes for years. A newer, better answer for today’s version can sit further down. Check dates, versions and comments.' },

    { type: 'tf', statement: 'The `// Output:` comment in a Go example function is checked when you run `go test`.', answer: true,
      explain: 'Example functions with an Output comment are run as tests, which is why examples on pkg.go.dev tend to stay correct.' },

    { type: 'order', prompt: 'Put these checks on a found answer in order, cheapest first.',
      items: ['Check its date and versions against go.mod', 'Cross-check the official docs', 'Reproduce it in a tiny program', 'Read every line you paste', 'Keep the check as a test'],
      explain: 'Rule out the obviously stale first, then confirm against the source of truth, then prove it by running it, and keep the proof as a test.' },

    { type: 'multi', q: 'Which belong in a good help request?',
      options: ['What you tried', 'What you expected and what actually happened', 'A minimal example others can run', 'A screenshot of your code', 'Just "hi" first, to see who is around'],
      answers: [0, 1, 2],
      explain: 'Tried, expected vs actual and a runnable minimal example let someone answer at once. Screenshots cannot be searched or copied, and a bare "hi" makes everyone wait for the real question.' },

    { type: 'mcq', q: 'You find exactly the helper you need in a public GitHub repo with no licence file. What do you do?',
      options: ['Not copy it; check your company’s policy or write your own', 'Copy it, because public code is free to use', 'Copy it and delete the author’s name', 'Copy it if the repo has many stars'],
      answer: 0,
      why: [null, 'Public is not the same as licensed. Without a licence, no reuse permission was granted.', 'That makes it worse, not better.', 'Popularity does not grant permission.'],
      explain: 'No licence means no permission to reuse. Prefer code under a licence your company allows, follow the policy, or write it yourself.' }
  ]
});

KS.sheet('dev-research', {
  title: 'Finding answers cheat sheet',
  sections: [
    { title: 'Searching', md: `1. Copy the **exact error**, in quotes
2. **Strip** IDs, table names, paths, request IDs
3. **Add** language, library (+ major version), the call
4. Read, then change **one thing**

| Operator | Does |
|---|---|
| \`"…"\` | exact phrase |
| \`site:pkg.go.dev\` | one site only |
| \`-python\` | exclude a word |
| \`a OR b\` | either |

Learn the **name** of the thing, then search the name. No good results? You may be searching your workaround (**XY problem**).` },

    { title: 'Good queries', md: `- \`"assignment to entry in nil map" go\`
- \`"http: superfluous response.WriteHeader call"\`
- \`ConditionalCheckFailedException PutItem aws-sdk-go-v2\`
- \`"context deadline exceeded" go http client timeout\`
- \`"x509: certificate signed by unknown authority" go docker\`
- \`go json.Unmarshal fields empty unexported\`
- \`"fatal error: concurrent map writes" go\`` },

    { title: 'Docs, source, examples', md: `| Question | Look in |
|---|---|
| Go language, features | go.dev/doc, release notes |
| A package’s API | pkg.go.dev (check the version!) |
| AWS concepts | service Developer Guide |
| AWS operations, errors | API Reference |
| Real usage | \`example_test.go\`, \`_test.go\`, \`examples/\` |
| Undocumented behaviour | \`go doc -src\`, grep the error text |
| "Worked last week" | CHANGELOG, release notes |

\`go doc net/http.Client\` · \`go env GOMODCACHE\`` },

    { title: 'Judging what you find', md: `- **Date + Go version + library major version** vs your \`go.mod\`
- SDK **v1** \`aws-sdk-go\` ≠ **v2** \`aws-sdk-go-v2\`
- Red flags: \`ioutil\`, \`tc := tc\` (unneeded since Go 1.22), "no longer works" comments
- **AI**: explain and draft, then verify. It invents functions (\`strings.Reverse\`)
- Prove claims with a **tiny program** (\`go run\`, Go Playground, DynamoDB Local)
- **Licences**: permissive (MIT, BSD, Apache 2.0) vs copyleft (GPL); no licence = no permission; follow company policy` },

    { title: 'Asking for help', md: `**Timebox** (often 30–60 min): read the error, search it, check the docs, shrink it. Then ask.

\`\`\`text
Context:  service, endpoint
Goal:     what I'm trying to do
Tried:    1. … 2. … 3. …
Expected: exact value
Actual:   exact value / error
Example:  minimal runnable snippet
Question: one clear question
\`\`\`
Team channel over DM. No "hi", no asking to ask, text not screenshots.` },

    { title: 'After the answer', md: `- Reply in the thread: **"Solved: cause + fix"**
- Add it to your **notes / personal glossary**, with the exact error text
- Fix the source if others will hit it: README, code comment, runbook, linter
- Explaining to a **rubber duck** often solves it before you post
- Shrinking to a **minimal example** often reveals the cause` }
  ]
});

