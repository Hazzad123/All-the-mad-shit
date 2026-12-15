/* Keystone curriculum — part 4 (worlds 13–15): the working backend developer. See curriculum-1.js for the format.
   These worlds turn the concepts from worlds 1–12 into day-to-day skills: reading and breaking down real tickets,
   finding answers, debugging, writing Go services, and the AWS services backend teams use every day. */
(function () {
  'use strict';
  const L = (id, title, mins, summary, topics, covers, lab) => ({ id, title, mins, summary, topics, covers: covers || [], lab: lab || null });

  // ───────────────────────────── WORLD 13 ─────────────────────────────
  KS.world({
    id: 'onthejob', title: 'On the Job', emoji: '🧰', color: '#f97316',
    blurb: 'The skills nobody teaches: reading a ticket, knowing what to search for, debugging, finding your way in a big codebase, and shipping a pull request.',
    modules: [
      { id: 'dev-tickets', title: 'Reading & Breaking Down Tickets', emoji: '🎫', tagline: 'From “I don’t understand any of this” to a plan you can start on.', lessons: [
        L('dt-anatomy', 'Anatomy of a Ticket', 9, 'What every part of a Jira-style ticket is for.', 'the kinds of ticket: story, task, bug, spike, chore, epic; the parts: title, description, acceptance criteria, tech notes, dependencies, linked items, subtasks, priority, status and workflow; who writes which part; the definition of ready and the definition of done', [], 'ticket-lab'),
        L('dt-decode', 'Decoding the Jargon', 9, 'A method for tickets full of words you do not know.', 'reading a ticket three times: skim, mark unknowns, look up; sorting unknown words: product terms, team or service names, technology terms, general concepts; building a personal glossary; what can wait and what you must understand before starting; using Keystone’s Ticket Decoder'),
        L('dt-acceptance', 'Acceptance Criteria → Test Cases', 9, 'Every acceptance criterion is a test waiting to be written.', 'Given/When/Then; reading a validation table; happy path, edge cases and error cases; boundaries (just under and just over a limit); turning criteria into a table-driven test plan; what the criteria do not say'),
        L('dt-questions', 'Unknowns & Clarifying Questions', 8, 'Ask the right questions early, in writing, to the right person.', 'spotting gaps, contradictions and assumptions; open questions vs decisions already made; who to ask: product owner, tech lead, the author of the design; writing a good question in the ticket; when to make a sensible assumption and record it'),
        L('dt-slice', 'Slicing Work into Steps', 9, 'Small, testable, mergeable pieces.', 'vertical slices vs horizontal layers; subtasks that each end in something testable; spikes to remove risk; ordering by risk and dependency; feature flags for half-finished work; a first slice you can finish today'),
        L('dt-estimate', 'Estimating & Reporting Progress', 8, 'How long will it take? Say it honestly, and keep people informed.', 'why estimates are ranges; story points vs time; splitting until you can estimate; padding for unknowns; saying “I don’t know yet, I will know after the spike”; stand-up updates that are useful; raising blockers early')
      ] },
      { id: 'dev-research', title: 'Finding Answers', emoji: '🔎', tagline: 'What to search for, where to look, and when to ask.', lessons: [
        L('fa-search', 'What to Google', 9, 'Searching like a senior developer.', 'turning a problem into search terms; pasting exact error messages in quotes; adding the language, library and version; site: and other operators; searching by concept name once you know it; recognising when you are searching for the wrong thing'),
        L('fa-docs', 'Docs, Source & Examples', 9, 'Official documentation first, then the code itself.', 'official docs first: language docs, package docs, cloud provider docs; reading API references; finding examples and tests in the library’s own repository; reading the source when the docs are thin; changelogs and release notes'),
        L('fa-judge', 'Judging What You Find', 8, 'Old answers, wrong answers, and confident AI.', 'checking dates and versions; Stack Overflow, GitHub issues and blog posts: strengths and traps; AI assistants: great for explaining and drafting, always verify; reproducing a claim in a tiny program; licensing when copying code'),
        L('fa-ask', 'Asking for Help Well', 8, 'Stuck for an hour? Ask — but ask in a way that gets answers.', 'timeboxing before you ask; what you tried, what you expected, what happened; minimal reproducible examples; rubber-duck debugging; asking in public channels vs DMs; turning answers into notes so you never ask twice')
      ] },
      { id: 'dev-tools', title: 'Command Line & Git for Daily Work', emoji: '⌨️', tagline: 'The terminal and Git skills you use every single day.', lessons: [
        L('cli-essentials', 'Terminal Essentials', 10, 'Find things, filter things, follow logs.', 'navigating and finding files; pipes and redirection; grep and ripgrep; less and tail -f; exit codes; environment variables; chaining commands safely'),
        L('cli-http-json', 'curl & jq: Talking to APIs', 10, 'Call any endpoint and pull out exactly what you need.', 'curl: methods, headers, bodies, -i and -v, saving tokens in variables; reading status lines and headers; jq: selecting fields, filtering arrays, shaping output; debugging an API from the terminal'),
        L('git-team', 'Git in a Team', 11, 'Branches, rebases, conflicts and cherry-picks without fear.', 'feature branches and trunk-based development; commits that tell a story; merge vs rebase; resolving merge conflicts; cherry-pick for hotfixes; git log, diff and stash; monorepos vs many repos; undoing mistakes safely'),
        L('cli-make-ssh', 'Makefiles, Scripts & SSH', 9, 'Automate the boring parts and connect securely.', 'Makefiles as a project’s command menu; small shell scripts with set -euo pipefail; SSH keys and ~/.ssh/config; agents and passphrases; never sharing private keys')
      ] },
      { id: 'dev-debugging', title: 'Debugging', emoji: '🐞', tagline: 'A calm, repeatable way to find out why it’s broken.', lessons: [
        L('dbg-method', 'The Debugging Method', 9, 'Reproduce, hypothesise, test, repeat.', 'reproduce first; shrink the problem; one hypothesis at a time; changing one thing at a time; keeping a debugging log; knowing when to step away; the most common causes: config, data, time, concurrency, versions'),
        L('dbg-errors', 'Reading Errors, Stack Traces & Logs', 9, 'The answer is usually already on the screen.', 'reading an error message slowly; stack traces and goroutine dumps; wrapped errors and their chains; finding the first error, not the last; correlating logs by request ID; HTTP error responses and status codes as clues'),
        L('dbg-tools', 'Debugging Tools', 9, 'Print statements, debuggers and binary search.', 'targeted logging; a debugger: breakpoints, stepping, inspecting variables; git bisect to find the commit that broke it; curl and HTTP clients for APIs; inspecting a database; diffing working vs broken'),
        L('dbg-production', 'Debugging in Production', 9, 'When it only breaks for real users.', 'what changed? deploys, config, traffic, dependencies; dashboards, logs and traces; reproducing safely outside production; feature flags and rollbacks; writing up what you found')
      ] },
      { id: 'dev-codebase', title: 'Working in a Real Codebase', emoji: '🗺️', tagline: 'Finding your way around code you didn’t write.', lessons: [
        L('wc-navigate', 'Finding Your Way Around', 9, 'Where does a request actually go?', 'the shape of a service repository; entry points: main, routers, handlers; tracing one request from route to database; go-to-definition and find-references; searching with grep and ripgrep; reading tests to learn behaviour'),
        L('wc-history', 'Code Archaeology', 8, 'Why is it like this? Git knows.', 'git log and git blame; reading the pull request behind a change; architecture decision records and design docs; READMEs and runbooks; asking the author'),
        L('wc-change', 'Making a Safe Change', 9, 'Change code you don’t fully understand without breaking it.', 'read before you write; tests first, or tests alongside; small steps that each compile and pass; config and environment variables; feature flags; backwards-compatible API and database changes'),
        L('wc-services', 'Microservices in the Wild', 9, 'Your service is one of fifty. How do they talk?', 'service names, ownership and service catalogues; calling other services: clients, timeouts and auth; thin proxies and gateways; versioned endpoints such as v1/v4; shared libraries; local development with many services')
      ] },
      { id: 'dev-teamwork', title: 'PRs, Reviews & Growing', emoji: '🤝', tagline: 'Shipping code with other people, and getting better every week.', lessons: [
        L('tw-pr', 'A Pull Request People Want to Review', 9, 'Small, explained, and easy to say yes to.', 'small PRs; a description: what, why, how to test; linking the ticket; commit messages; screenshots and curl examples; draft PRs for early feedback; self-review before asking'),
        L('tw-review', 'Reviewing Code', 8, 'Helpful reviews, not nitpicks.', 'what to look for: correctness, tests, naming, edge cases, security; asking questions instead of commanding; blocking vs non-blocking comments; reviewing in a time-box; approving with suggestions'),
        L('tw-feedback', 'Taking Feedback & Disagreeing Well', 7, 'Comments are about the code, not about you.', 'separating yourself from your code; asking why; agreeing, pushing back politely, or taking it offline; resolving threads; learning patterns from repeated comments'),
        L('tw-growth', 'Growing as an Engineer', 8, 'From stuck to steadily better.', 'a learning log and a brag document; deliberate practice; pairing and shadowing; asking for stretch work; what seniors actually do differently; avoiding burnout')
      ] },
      { id: 'dev-walkthrough', title: 'Ticket to Production: Worked Examples', emoji: '🛠️', tagline: 'Five very different tickets, taken all the way from reading to merged.', lessons: [
        L('wt-feature-endpoint', 'Feature: A New API Endpoint', 12, 'A sign-in-by-email-code endpoint, from ticket to tests.', 'reading the ticket and the design comment; the request and response contract; validation rules as test tables; status codes 200, 400, 429, 500 and 503; generating, hashing and expiring one-time codes; rate limits between resends; the storage record; slicing it into subtasks and PRs', [], 'otp-flow-lab'),
        L('wt-bug', 'Bug: “Users Sometimes Get Logged Out”', 11, 'An intermittent bug, from vague report to root cause.', 'turning a vague report into a reproduction; gathering evidence: logs, timestamps, user IDs; forming hypotheses; clock skew, token expiry and caching as suspects; writing the failing test first; the fix, the PR and the follow-up'),
        L('wt-migration', 'Data: Adding a Field and Backfilling', 11, 'Changing live data without downtime.', 'expand and contract; adding a nullable column or attribute; backfilling in batches; dual writing; idempotent scripts; verifying, then switching reads; cleaning up'),
        L('wt-performance', 'Performance: “This Endpoint Is Slow”', 11, 'Measure first, then fix the biggest thing.', 'defining slow: p50, p95, p99; finding the slow part with traces and profiles; N+1 queries, missing indexes and chatty calls; caching with care; proving the fix with numbers'),
        L('wt-integration', 'Integration: Consuming a Webhook', 11, 'Another company calls your API. Make it safe and reliable.', 'reading a third party’s docs; verifying signatures; idempotency and duplicate deliveries; responding fast and processing later with a queue; retries and dead letters; testing with recorded payloads')
      ] }
    ]
  });

  // ───────────────────────────── WORLD 14 ─────────────────────────────
  KS.world({
    id: 'golang', title: 'Go in Practice', emoji: '🐹', color: '#00add8',
    blurb: 'Write Go the way experienced Go teams do: idiomatic code, errors, interfaces, concurrency, tests and real HTTP services.',
    modules: [
      { id: 'go-core', title: 'Go Fundamentals, Properly', emoji: '🧱', tagline: 'The parts of Go that trip people up at work.', lessons: [
        L('go-types-structs', 'Types, Structs & Zero Values', 9, 'Every type has a useful zero value — use it.', 'basic types; declaring with var, := and const; zero values; structs, struct literals and embedding; type definitions vs aliases; exported vs unexported names'),
        L('go-slices-maps', 'Slices & Maps Without Surprises', 10, 'A slice is a window onto an array.', 'arrays vs slices; length and capacity; append and the shared backing array bug; copying slices; maps: creating, reading the second value, deleting, iteration order; nil vs empty'),
        L('go-pointers-methods', 'Pointers & Methods', 9, 'When to use *T, and why it matters.', 'pointers in plain English; value vs pointer receivers; method sets; modifying through pointers; when to return pointers; nil pointer dereference panics'),
        L('go-packages-modules', 'Packages, Modules & Project Layout', 9, 'How a Go repository is organised.', 'packages and imports; go.mod and go.sum; adding and tidying dependencies; internal/ packages; cmd/ for binaries; common service layouts; package naming'),
        L('go-generics', 'Generics, When They Help', 8, 'Type parameters without the overkill.', 'type parameters and constraints; any and comparable; generic functions vs generic types; the slices and maps packages; when an interface is simpler')
      ] },
      { id: 'go-interfaces-errors', title: 'Interfaces & Errors', emoji: '🔌', tagline: 'Go’s two most important design tools.', lessons: [
        L('go-interfaces', 'Interfaces the Go Way', 10, 'Small interfaces, satisfied without saying so.', 'implicit satisfaction; small interfaces such as io.Reader and io.Writer; accept interfaces, return structs; defining interfaces where they are used; the empty interface; type assertions and type switches'),
        L('go-errors', 'Errors Are Values', 10, 'No exceptions: check, wrap, and decide.', 'returning error; if err != nil; wrapping with fmt.Errorf and %w; errors.Is and errors.As; sentinel errors vs custom error types; adding context without leaking secrets; mapping errors to HTTP status codes'),
        L('go-defer-panic', 'Defer, Panic & Recover', 8, 'Cleanup you cannot forget, and crashes you can contain.', 'defer for cleanup; defer order and arguments; closing files and response bodies; panic vs error; recover in middleware; never ignore errors from Close on writes'),
        L('go-design', 'Designing Go Code', 9, 'Composition, dependency injection by hand, and options.', 'composition over inheritance; constructors that take dependencies; dependency injection without frameworks; functional options; package-level state and why to avoid it; designing for tests')
      ] },
      { id: 'go-concurrency', title: 'Concurrency in Go', emoji: '🧵', tagline: 'Goroutines, channels, and not shooting yourself in the foot.', lessons: [
        L('go-goroutines', 'Goroutines & Channels', 10, 'Cheap concurrent functions and the pipes between them.', 'goroutines; unbuffered vs buffered channels; sending, receiving and closing; ranging over a channel; who closes a channel; nil channels'),
        L('go-select-patterns', 'Select & Concurrency Patterns', 10, 'Worker pools, fan-out, fan-in and timeouts.', 'select; timeouts with time.After; worker pools; fan-out and fan-in; pipelines; bounded concurrency with a semaphore channel'),
        L('go-sync', 'Sharing Memory Safely', 9, 'Mutexes, WaitGroups and atomic counters.', 'data races; sync.Mutex and RWMutex; sync.WaitGroup; sync.Once; the atomic package; errgroup for groups of tasks that can fail'),
        L('go-context', 'Context: Cancellation & Deadlines', 9, 'Stop work nobody is waiting for any more.', 'context.Context as the first parameter; cancellation and deadlines; WithTimeout and WithCancel; propagating context through calls; request-scoped values and their limits; checking ctx.Done()'),
        L('go-races-leaks', 'Races, Leaks & Deadlocks', 9, 'The three concurrency bugs you will meet.', 'the race detector (-race); goroutine leaks and how to spot them; deadlocks; testing concurrent code; when not to use concurrency at all')
      ] },
      { id: 'go-testing', title: 'Testing in Go', emoji: '🧪', tagline: 'Tests that make change safe.', lessons: [
        L('go-test-basics', 'Table-Driven Tests', 10, 'One loop, many cases.', 'the testing package; table-driven tests; t.Run subtests; t.Helper; error messages that explain; running one test; test coverage'),
        L('go-test-doubles', 'Fakes, Stubs & httptest', 10, 'Test code that talks to the outside world.', 'interfaces as seams; hand-written fakes vs mocking libraries; httptest.NewRecorder for handlers; httptest.NewServer for clients; controlling time and randomness'),
        L('go-test-integration', 'Integration Tests', 9, 'Testing with a real database and real services.', 'unit vs integration tests in Go; build tags and -short; test containers and local emulators; setup and teardown with t.Cleanup; parallel tests; flaky tests and how to fix them'),
        L('go-test-advanced', 'Benchmarks, Fuzzing & Golden Files', 8, 'The rest of the Go testing toolbox.', 'benchmarks and b.N; reading benchmark output; fuzz tests; golden files; example tests as documentation')
      ] },
      { id: 'go-services', title: 'Building Services in Go', emoji: '🌐', tagline: 'HTTP APIs with only the standard library.', lessons: [
        L('go-http-server', 'An HTTP Server with net/http', 10, 'Handlers, routing and responses.', 'http.Handler and HandlerFunc; ServeMux routing with methods and path parameters; reading requests; writing status codes and headers; handler structs with dependencies'),
        L('go-json', 'JSON In, JSON Out', 9, 'Decoding safely and validating everything.', 'encoding/json; struct tags; decoding request bodies with limits and unknown fields; validation and helpful 400 errors; consistent error responses; time and number pitfalls'),
        L('go-middleware', 'Middleware & Logging', 9, 'Wrapping every request with the same behaviour.', 'middleware as func(http.Handler) http.Handler; request IDs; structured logging with log/slog; recovering from panics; authentication middleware reading the Authorization header; CORS'),
        L('go-database', 'Talking to Databases', 10, 'database/sql, transactions and repositories.', 'database/sql and drivers; connection pools; QueryContext and scanning rows; transactions; preventing SQL injection with placeholders; the repository pattern; migrations'),
        L('go-config-shutdown', 'Config, Health Checks & Shutdown', 9, 'Running a Go service for real.', 'configuration from environment variables; settings with defaults and validation; health and readiness endpoints; graceful shutdown with signals and context; building small Docker images for Go')
      ] },
      { id: 'go-tooling', title: 'Go Tooling & Performance', emoji: '🔧', tagline: 'The tools that Go teams run every day.', lessons: [
        L('go-toolchain', 'The Everyday Toolchain', 8, 'fmt, vet, lint, tidy, and checking for vulnerabilities.', 'gofmt and goimports; go vet; golangci-lint and staticcheck; go mod tidy; govulncheck; Makefiles and CI checks'),
        L('go-debugging', 'Debugging Go', 9, 'Reading panics and using Delve.', 'reading a panic and its stack trace; common panics: nil map, nil pointer, index out of range; Delve breakpoints; logging with context; debugging tests'),
        L('go-profiling', 'Profiling & Performance', 9, 'Measure before you optimise.', 'pprof for CPU and memory; reading a flame graph; allocations and escape analysis in plain English; strings.Builder and avoiding needless copies; benchmarks before and after'),
        L('go-idioms', 'Idiomatic Go: A Checklist', 8, 'What reviewers on Go teams look for.', 'naming; short functions and early returns; errors handled, not ignored; no stuttering package names; zero-value usefulness; comments for exported names; Go proverbs in plain English')
      ] }
    ]
  });

  // ───────────────────────────── WORLD 15 ─────────────────────────────
  KS.world({
    id: 'aws', title: 'AWS for Backend Developers', emoji: '☁️', color: '#f59e0b',
    blurb: 'The Amazon Web Services you meet in backend tickets: identity and access, serverless functions, storage, queues, email, DynamoDB and Cognito — and how to use them from Go.',
    modules: [
      { id: 'aws-foundations', title: 'AWS Foundations', emoji: '🏛️', tagline: 'Accounts, IAM, regions, and the SDK.', lessons: [
        L('aws-basics', 'How AWS Is Organised', 9, 'Accounts, regions, services and the console.', 'accounts and organisations; regions and availability zones; services as APIs; the console, the CLI and the SDKs; ARNs; environments as separate accounts or stacks; cost basics'),
        L('aws-iam', 'IAM: Who May Do What', 10, 'Users, roles, policies and least privilege.', 'IAM users vs roles; policies: actions, resources and conditions; least privilege; roles for services such as Lambda; access denied errors and how to read them; never commit keys'),
        L('aws-sdk-go', 'Using AWS from Go', 9, 'The SDK, credentials and local development.', 'the AWS SDK for Go v2; loading config and credentials; clients per service; context and retries; pagination; local emulators; mocking AWS behind your own interface'),
        L('aws-config-secrets', 'Configuration & Secrets', 8, 'Settings per environment, secrets never in code.', 'environment variables; Parameter Store; Secrets Manager; per-environment names such as -dev and -prod; rotating secrets; infrastructure as code for AWS: CloudFormation, CDK and Terraform'),
        L('aws-networking', 'VPCs & Networking for Backend Developers', 10, 'Why your Lambda can’t reach the database, and how to fix it.', 'VPCs, subnets and route tables; public vs private subnets; security groups as allow-lists; NAT gateways for outbound internet; Lambda in a VPC reaching a database; VPC endpoints; timeouts as the classic networking symptom')
      ] },
      { id: 'aws-compute-storage', title: 'Lambda, API Gateway, S3 & CloudWatch', emoji: '⚡', tagline: 'Serverless functions, files and logs.', lessons: [
        L('aws-lambda', 'Lambda: Functions on Demand', 10, 'Your code runs only when an event arrives.', 'events and handlers; Lambda in Go; cold starts; timeouts and memory; environment variables; triggers: API Gateway, SQS, S3, schedules; when Lambda fits and when a container fits better'),
        L('aws-apigw', 'API Gateway', 8, 'The front door for HTTP APIs on AWS.', 'routes and integrations; REST vs HTTP APIs; authorisers, including Cognito; throttling; stages and custom domains; request validation'),
        L('aws-s3', 'S3: Object Storage', 8, 'Files in buckets, at any scale.', 'buckets, keys and objects; storage classes; presigned URLs for uploads and downloads; versioning and lifecycle rules; public access and why it is blocked; S3 events'),
        L('aws-cloudwatch', 'CloudWatch: Logs, Metrics & Alarms', 8, 'Seeing what your service is doing.', 'log groups and streams; structured logs and Logs Insights queries; metrics and custom metrics; alarms; dashboards; tracing with X-Ray')
      ] },
      { id: 'aws-dynamodb', title: 'DynamoDB', emoji: '🗃️', tagline: 'Design for your queries, not your entities.', lessons: [
        L('ddb-basics', 'Tables, Items & Keys', 10, 'A key-value and document store with rules.', 'tables, items and attributes; partition keys and sort keys; GetItem, PutItem, UpdateItem, DeleteItem and Query; Scan and why to avoid it; capacity modes; item size limits'),
        L('ddb-access-patterns', 'Access Patterns & Single-Table Design', 11, 'List the questions first, then design the keys.', 'listing access patterns first; composite keys such as USER#123 and CHALLENGE#abc; item collections; single-table vs one table per entity; global and local secondary indexes; overloading attributes', [], 'dynamo-lab'),
        L('ddb-writes', 'Conditional Writes & Atomic Counters', 10, 'Making concurrent updates safe.', 'condition expressions; insert-if-not-exists; optimistic locking with a version attribute; atomic counters with ADD; limiting attempts with a conditional update; transactions; ConditionalCheckFailed errors'),
        L('ddb-ttl-streams', 'TTL, Streams & Costs', 8, 'Data that expires itself, and changes that trigger work.', 'time to live for expiring items; TTL is eventually applied, so still check expiry in code; DynamoDB Streams and Lambda triggers; costs and hot partitions'),
        L('ddb-go', 'DynamoDB from Go', 10, 'Marshalling, expressions and a clean repository.', 'attributevalue marshalling with struct tags; the expression builder; handling ConditionalCheckFailed; a repository interface with a DynamoDB implementation and an in-memory fake; local testing')
      ] },
      { id: 'aws-cognito', title: 'Cognito: Users & Sign-In', emoji: '🪪', tagline: 'Hosted user accounts, tokens and custom sign-in flows.', lessons: [
        L('cog-pools', 'User Pools, App Clients & Tokens', 10, 'Where users live, and what they get when they sign in.', 'user pools vs identity pools; app clients and why one pool has many; ID, access and refresh tokens; groups and custom attributes; the hosted UI; verifying a Cognito JWT in your service with the JWKS'),
        L('cog-flows', 'Authentication Flows', 9, 'Passwords, SRP, refresh and admin flows.', 'InitiateAuth and RespondToAuthChallenge; USER_PASSWORD_AUTH and SRP; refresh token flow; admin APIs for back-end services; MFA challenges; sessions between challenge steps'),
        L('cog-custom-auth', 'Passwordless with Custom Auth Challenges', 11, 'Sign in with a code by email, using Lambda triggers.', 'the CUSTOM_AUTH flow; Define, Create and Verify Auth Challenge triggers; generating and sending a one-time code; private challenge parameters; limiting attempts; why a new app client avoids breaking existing flows'),
        L('cog-in-practice', 'Cognito in a Real System', 9, 'Users who exist in Cognito but nowhere else, and other edge cases.', 'Cognito as one of several user stores; keeping records in sync; prospects vs registered users; migrating users; signing your own short-lived tokens for pre-registration steps; common errors and limits')
      ] },
      { id: 'aws-messaging', title: 'SQS, SNS, SES & EventBridge', emoji: '📬', tagline: 'Queues, notifications, email and events.', lessons: [
        L('aws-sqs', 'SQS Queues', 9, 'Decouple work with a managed queue.', 'standard vs FIFO queues; visibility timeout; at-least-once delivery and idempotency; dead-letter queues; long polling; Lambda consuming SQS; batching'),
        L('aws-sns-ses', 'SNS & SES: Notifications and Email', 9, 'Fan out messages, send emails and texts.', 'SNS topics and subscriptions; fan-out to SQS; SMS; SES for transactional email: verified identities, sandbox, templates, bounces and complaints; never put secrets in logs'),
        L('aws-eventbridge', 'EventBridge & Event-Driven AWS', 8, 'Routing events between services.', 'event buses and rules; event patterns; schedules; integrating with SaaS; when to choose EventBridge, SNS or SQS; designing event payloads')
      ] }
    ]
  });
})();
