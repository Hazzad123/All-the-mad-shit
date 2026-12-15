/* Module: pb-dev-loop — Your Dev Loop: Set Up, Build, Change, Ship (Project Bootcamp).  Check with: node tools/validate.mjs pb-dev-loop */

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('pb-day-one', {
  eli5: 'Your first day on a Go service is mostly setup: clone it, give it its settings, log in to AWS, start the local database and run the tests. Write down every step the README missed.',

  cards: [
    { kind: 'concept', title: 'Day one is mostly setup, and that’s normal',
      body: `Nobody writes a feature on their first morning. Getting a production service running locally usually takes a day, sometimes two, because it needs **access** (GitHub, AWS, secrets), the right **tools** (Go, Docker, the AWS CLI) and the right **settings**.

        Two habits make this go well:

        1. **Keep a setup log.** Every command you ran, every error, every fix. When you finish, turn the missing steps into a README pull request. Teams love this, and it is the easiest first PR you will ever make.
        2. **Timebox and ask.** Stuck for 30 minutes on access or setup? Ask. These problems are usually one setting someone else knows.` },

    { kind: 'metaphor', title: 'Moving into a new kitchen',
      body: `Setting up a service is like starting a shift in a restaurant kitchen you’ve never worked in.

        First you need the **keys** (access to the repo and AWS). Then you find where everything lives (the README and the Makefile). You check the **oven works** before you cook (run the tests). You learn which ingredients come from the **storeroom** and which are **delivered fresh** (local emulators versus the real cloud in dev).

        Where the metaphor stops: a kitchen doesn’t change overnight. Repositories do, so re-read the README when something that worked last week stops working.` },

    { kind: 'steps', title: 'The setup checklist',
      body: 'Most Go services on AWS follow this order. Tick each one off in your setup log.',
      steps: [
        { title: '1. Access', body: 'GitHub organisation, the repository, AWS (usually via single sign-on), the team’s secrets and Slack channels.' },
        { title: '2. Tools', body: 'The Go version in `go.mod`, Docker, the AWS CLI, and any tool the Makefile calls (linters, code generators).' },
        { title: '3. Private modules', body: 'Company Go libraries live in private repositories, so Go needs to be told not to look them up publicly.' },
        { title: '4. Settings', body: 'Copy `.env.example` to `.env` and fill in local values.' },
        { title: '5. Local dependencies', body: 'Start local DynamoDB and other emulators with Docker Compose.' },
        { title: '6. Tests, then run', body: '`make test` first, then `make run` or invoke the handler with a sample event.' }
      ] },

    { kind: 'code', title: 'Your first terminal session',
      body: 'A realistic first hour on a Juniper Health service. Tap the lines.',
      code: { lang: 'sh', src: `
        git clone git@github.com:juniper-health/medicine-followup.git
        cd medicine-followup
        go version
        go env -w GOPRIVATE='github.com/juniper-health/*'
        cp .env.example .env
        aws sso login --profile juniper-dev
        export AWS_PROFILE=juniper-dev
        docker compose up -d dynamodb
        make test
        make run` },
      notes: {
        1: 'Cloning over **SSH** uses your SSH key. If it fails with "permission denied", you are not in the GitHub organisation yet.',
        3: 'Compare with the `go` line in `go.mod`. An older Go may refuse to build, or download a newer toolchain automatically.',
        4: '**GOPRIVATE** tells Go these modules are private: fetch them directly with your git credentials instead of through the public proxy.',
        5: '`.env.example` lists every setting the service reads. Your `.env` is local only and must never be committed.',
        6: 'Logs you in through single sign-on. Sessions expire, often daily: "ExpiredToken" means run this again.',
        7: 'Every AWS SDK call now uses this profile. Wrong profile means wrong account, and confusing "not found" errors.',
        8: 'A local DynamoDB in Docker, so tests and local runs never touch a real table.',
        9: 'Run the tests **before** changing anything: now you know any later failure is yours.'
      } },

    { kind: 'concept', title: 'Where settings come from',
      body: `A service reads settings such as \`CODE_EXPIRY_SECONDS=900\`, \`TABLE_NAME\` or \`EMAIL_FROM\`. They come from three places:

        - **Defaults in code**: sensible values so local runs work with little setup.
        - **Your local \`.env\`**: values for your machine, copied from \`.env.example\`. Ignored by git.
        - **Deployed configuration**: in dev, UAT and prod, values come from the infrastructure code, AWS Systems Manager **Parameter Store** or **Secrets Manager** (for secrets such as API keys).

        Settings are read **once at start-up** and checked: a missing required value should stop the service with a clear message, not fail mysteriously on the first request. If a ticket names a setting ("based on a setting RESEND_LIMIT_SECONDS"), it means: add it to the config struct, the example file and the deployed config.` },

    { kind: 'code', title: 'Running a Lambda handler with a sample event',
      body: 'Most Lambda handlers can be run in a normal Go test: load a recorded event from `testdata/`, call the handler, check the result. No AWS needed. Tap the lines.',
      code: { lang: 'go', src: `
        func TestHandleDelivered(t *testing.T) {
            raw, err := os.ReadFile("testdata/sqs_delivered.json")
            if err != nil {
                t.Fatal(err)
            }
            var ev events.SQSEvent
            if err := json.Unmarshal(raw, &ev); err != nil {
                t.Fatal(err)
            }
            store := newFakeStore()
            h := NewHandler(store, fakeEligibility{eligible: true})

            resp, err := h.Handle(context.Background(), ev)
            if err != nil {
                t.Fatal(err)
            }
            if len(resp.BatchItemFailures) != 0 {
                t.Errorf("want no failed messages, got %v", resp.BatchItemFailures)
            }
            if store.count() != 1 {
                t.Errorf("want 1 follow-up record, got %d", store.count())
            }
        }` },
      notes: {
        2: 'A real event, saved once from the console or written by hand. `testdata/` is ignored by the Go build.',
        6: 'The event type from the `aws-lambda-go` library. The JSON unmarshals straight into it.',
        10: 'Fakes for the store and other dependencies, passed in through the constructor. No real DynamoDB.',
        13: 'Call the handler exactly as Lambda would: a context and the event.',
        17: 'SQS handlers can report **which** messages failed, so only those are retried.'
      } },

    { kind: 'pitfall', title: 'Things that break on day one',
      body: `| Symptom | Usual cause | Fix |
        |---|---|---|
        | \`410 Gone\` or \`404\` fetching a module | Private module going via the public proxy | Set \`GOPRIVATE\`; check git can clone it over SSH |
        | \`ExpiredToken\` / \`security token expired\` | SSO session ended | \`aws sso login --profile …\` |
        | \`ResourceNotFoundException\` | Wrong profile, region or table name | Check \`AWS_PROFILE\`, region and \`TABLE_NAME\` |
        | \`connection refused\` on port 8000 | Local DynamoDB not running | \`docker compose up -d\`; is Docker running? |
        | Go version errors | Older Go than \`go.mod\` needs | Install the version the repo asks for |

        Paste the **exact error** into your setup log. It is also the best search query.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`GOPRIVATE private go modules github ssh\`
        - \`aws sso login profile expired token\`
        - \`dynamodb local docker compose\`
        - \`aws-lambda-go test handler sample event\`
        - \`golang load config from environment variables\`

        Read: \`go help module-private\` in your terminal, the AWS CLI guide on IAM Identity Center (SSO), and the DynamoDB Local section of the DynamoDB Developer Guide.` }
  ],

  activities: [
    { type: 'order', after: 2, prompt: 'Put the day-one setup in a sensible order.',
      items: ['Get access to the repo and AWS', 'Install the Go version the repo needs', 'Tell Go which modules are private', 'Copy .env.example to .env', 'Start local dependencies with Docker', 'Run the tests'],
      explain: 'Access, tools, private modules, settings, local dependencies, then tests. Running the tests before changing anything gives you a known-good starting point.' },

    { type: 'match', after: 3, prompt: 'Match each error to its fix.',
      pairs: [['ExpiredToken from the AWS SDK', 'Run aws sso login again'], ['410 Gone fetching a company module', 'Set GOPRIVATE for the organisation'], ['connection refused on localhost:8000', 'Start local DynamoDB with Docker'], ['ResourceNotFoundException for the table', 'Check the profile, region and table name']] },

    { type: 'short', q: 'Which Go environment variable lists module paths that should be fetched directly instead of through the public proxy?', accept: ['GOPRIVATE'],
      explain: '`GOPRIVATE` (for example `github.com/your-org/*`) tells Go to fetch those modules directly with your git credentials, and to skip the public checksum database for them.' },

    { type: 'bucket', after: 4, prompt: 'Where should each setting’s value come from?', buckets: ['Your local .env', 'Secrets Manager or Parameter Store', 'A default in code'],
      items: [['The local DynamoDB endpoint for your machine', 0], ['Your own test email address for local runs', 0], ['The email provider’s API key in production', 1], ['The signing key for onboarding tokens', 1], ['Code expiry of 900 seconds unless overridden', 2], ['Resend limit of 30 seconds unless overridden', 2]],
      explain: 'Machine-specific values go in your ignored `.env`. Secrets live in a secrets store, never in code or git. Sensible non-secret defaults can live in code and be overridden per environment.' },

    { type: 'tf', statement: 'It is fine to commit your `.env` file as long as the repository is private.', answer: false,
      explain: 'False. Private repositories are still cloned to many laptops and CI systems, and history is forever. Secrets in git must be treated as leaked and rotated. Commit `.env.example` with placeholders instead.' },

    { type: 'mcq', q: '`make test` passes, but `make run` fails with "ResourceNotFoundException: table not found". What is the most likely cause?',
      options: ['The app is pointing at the wrong account or table', 'The tests are broken and need rewriting', 'Go is the wrong version for this repository', 'The table was deleted by the tests'],
      answer: 0,
      why: [null, 'The tests use fakes or local DynamoDB, so they can pass even when real AWS settings are wrong.', 'A Go version problem would fail at build time, not when reaching AWS.', 'Unit tests use fakes; they don’t delete real tables.'],
      explain: 'Tests usually use fakes or local DynamoDB. A real run reaches AWS, so the profile, region and TABLE_NAME must all point at a table that exists in that account.' },

    { type: 'scenario', title: 'Your first morning', intro: 'You’ve cloned medicine-followup and run `make test`. It fails before compiling: "reading github.com/juniper-health/go-common/go.mod: 410 Gone".',
      meters: { Progress: 20, 'Team impression': 50 },
      steps: [
        { text: 'What do you do first?',
          choices: [
            { label: 'Search the exact error, then check GOPRIVATE', feedback: 'Exactly. "410 Gone" for a private module almost always means Go is asking the public proxy for it.', score: 2, effects: { Progress: 25 } },
            { label: 'Delete go.sum and try again', feedback: 'That rarely helps and can create a messy diff.', score: 0, effects: { Progress: -5 } },
            { label: 'Ask in the team channel straight away', feedback: 'Not wrong, but a two-minute search would have solved it, and you learn more.', score: 1, effects: { Progress: 10 } }
          ] },
        { text: 'Fixed. Now `make run` says "ExpiredToken".',
          choices: [
            { label: 'Run aws sso login with the dev profile', feedback: 'Right: SSO sessions expire. You’ll do this most mornings.', score: 2, effects: { Progress: 25 } },
            { label: 'Paste long-term access keys into .env', feedback: 'Never do this. Long-lived keys on a laptop are a security risk and usually against policy.', score: 0, effects: { 'Team impression': -25 } }
          ] },
        { text: 'It runs. Two steps weren’t in the README.',
          choices: [
            { label: 'Open a small PR adding them to the README', feedback: 'The perfect first contribution: useful, low-risk and it shows you care about the next person.', score: 2, effects: { 'Team impression': 25, Progress: 10 } },
            { label: 'Keep them in your own notes', feedback: 'Fine for you, but the next new starter hits the same wall.', score: 1 }
          ] }
      ],
      outro: 'Search the exact error, log in with SSO, never use long-lived keys, and fix the README for the next person.' }
  ],

  flashcards: [
    { q: 'What does GOPRIVATE do?', a: 'Tells Go to fetch the listed modules directly with your git credentials instead of via the public proxy.' },
    { q: 'What does "ExpiredToken" from the AWS SDK usually mean locally?', a: 'Your SSO session expired: run `aws sso login --profile …` again.' },
    { q: 'Why run the tests before changing anything?', a: 'So any later failure is clearly caused by your change.' },
    { q: 'Where do production secrets live?', a: 'In a secrets store such as AWS Secrets Manager, never in code or git.' },
    { q: 'Best first PR on a new team?', a: 'Fixing the README with the setup steps you had to discover.' }
  ],

  glossary: [
    { term: 'GOPRIVATE', def: 'A Go environment variable listing module paths to fetch directly, bypassing the public module proxy and checksum database.' },
    { term: 'AWS single sign-on', aka: ['AWS SSO', 'IAM Identity Center'], def: 'Signing in to AWS accounts through your company’s identity provider, giving short-lived credentials per profile.' },
    { term: 'AWS profile', aka: ['AWS_PROFILE'], def: 'A named set of AWS settings and credentials on your machine, chosen with the AWS_PROFILE variable.' },
    { term: '.env file', aka: ['dotenv'], def: 'A local, git-ignored file of environment variables for running a service on your machine.' },
    { term: 'Parameter Store', def: 'An AWS Systems Manager feature for storing configuration values, optionally encrypted, read by services at start-up.' },
    { term: 'Sample event', aka: ['test event'], def: 'A saved example of the event a Lambda receives, used to run the handler in tests or locally.' }
  ],

  takeaways: [
    'Expect setup to take a day; keep a log and turn missing steps into a README PR.',
    'GOPRIVATE for company modules, aws sso login for credentials, Docker for local dependencies.',
    'Settings: defaults in code, local values in .env, secrets in a secrets store.',
    'Run a Lambda handler in a normal Go test with a recorded event from testdata/.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('pb-add-endpoint', {
  eli5: 'Adding an endpoint has a reliable order: agree the contract, turn the acceptance criteria into tests, then build route, handler, service and storage, and finish with a clear PR.',

  cards: [
    { kind: 'concept', title: 'The order that works',
      body: `Ticket JH-512 says: *"Patients tap a one-time link in their follow-up email and choose Opt in, Opt out or Opt out forever. Record the response."*

        Juniors often open the editor and start typing a handler. Experienced developers do it in this order:

        1. **Agree the contract**: method, path, request, response, status codes.
        2. **Write the test table** from the acceptance criteria.
        3. **Build inside the layers**: handler, service, repository.
        4. **Wire configuration** and other services.
        5. **Run it locally**, then a **small PR**, then deploy to dev and UAT.

        Each step is small and checkable, so you are never far from something that works.` },

    { kind: 'metaphor', title: 'Opening a new counter in a shop',
      body: `Adding an endpoint is like opening a new counter in a busy shop.

        You put up a **sign** so people find it (the route). You train the **person at the counter** to check what customers ask for and refuse silly requests (the handler and validation). They follow the **shop’s rules** (the service). The goods come from the **stockroom** (the repository and DynamoDB).

        The person at the counter never wanders into the stockroom to rearrange shelves, and the stockroom never talks to customers. Each part has one job.

        Where the metaphor stops: a shop counter serves one person at a time. Your handler serves many at once, so shared state must be safe.` },

    { kind: 'layers', title: 'Where each piece lives',
      body: 'Most Go services on a Juniper-style team follow this layering. Find each layer in your repo on day one.',
      layers: [
        { label: 'Route — the path and method, in the router or API Gateway config', tone: 'accent' },
        { label: 'Handler — decodes the request, validates input, writes the response', tone: 'info' },
        { label: 'Service — the business rules: single use, expiry, what counts as valid', tone: 'good' },
        { label: 'Repository — reads and writes DynamoDB, with conditions', tone: 'warn' },
        { label: 'Clients — calls to other services and providers' },
        { label: 'Config — settings read once at start-up' }
      ] },

    { kind: 'code', title: 'Route and handler',
      body: 'The handler’s only jobs: decode, validate, call the service, translate the result into HTTP. Tap the lines.',
      code: { lang: 'go', src: `
        func (s *Server) routes() {
            s.mux.HandleFunc("POST /v4/followups/{id}/response", s.followups.Respond)
        }

        type RespondRequest struct {
            Token    string \`json:"token"\`
            Response string \`json:"response"\`
        }

        func (h *Followups) Respond(w http.ResponseWriter, r *http.Request) {
            var req RespondRequest
            if err := decodeJSON(w, r, &req); err != nil {
                writeError(w, http.StatusBadRequest, "invalid JSON body")
                return
            }
            if err := req.Validate(); err != nil {
                writeError(w, http.StatusBadRequest, err.Error())
                return
            }
            err := h.svc.RecordResponse(r.Context(), r.PathValue("id"), req.Token, req.Response)
            writeServiceError(w, err, http.StatusNoContent)
        }` },
      notes: {
        2: 'Go 1.22 routing: the method and a `{id}` wildcard in the pattern. New routes go on the agreed version prefix.',
        6: 'Struct tags map JSON field names to Go fields. Match the contract in the ticket exactly.',
        12: 'A shared helper that limits body size and rejects unknown fields. Reuse the team’s helper instead of writing your own.',
        16: '`Validate` checks shape only: response is one of the three allowed values, token is present.',
        20: '`r.Context()` passes cancellation through; `r.PathValue` reads the `{id}` wildcard.',
        21: 'Turning service errors into status codes happens in one place.'
      } },

    { kind: 'code', title: 'Errors in one place',
      body: 'The service returns named errors; one function maps them to HTTP. Clients get honest status codes, and internal details stay in the logs. Tap the lines.',
      code: { lang: 'go', src: `
        var (
            ErrNotFound     = errors.New("follow-up not found")
            ErrLinkUsed     = errors.New("link already used")
            ErrLinkExpired  = errors.New("link expired")
        )

        func writeServiceError(w http.ResponseWriter, err error, okStatus int) {
            switch {
            case err == nil:
                w.WriteHeader(okStatus)
            case errors.Is(err, ErrNotFound):
                writeError(w, http.StatusNotFound, "not found")
            case errors.Is(err, ErrLinkUsed), errors.Is(err, ErrLinkExpired):
                writeError(w, http.StatusGone, "this link is no longer valid")
            default:
                slog.Error("record follow-up response", "err", err)
                writeError(w, http.StatusInternalServerError, "something went wrong")
            }
        }` },
      notes: {
        2: '**Sentinel errors**: named values the service returns and callers check with `errors.Is`.',
        11: '`errors.Is` still works when the service wrapped the error with extra context using `%w`.',
        14: '`410 Gone`: it existed, but can no longer be used. A clear signal for the web page to show "this link has expired".',
        16: 'Unknown errors are logged with detail, but the client gets a plain message. Never send internal errors to the client.'
      } },

    { kind: 'steps', title: 'From ticket to merged',
      body: 'The whole journey for JH-512. Each step is a small, reviewable piece.',
      steps: [
        { title: 'Contract', body: 'Write the method, path, body and status codes in the ticket; confirm with the web or app developer who will call it.' },
        { title: 'Test table', body: 'Turn each acceptance criterion into rows: valid response → 204, used link → 410, unknown id → 404, bad value → 400.' },
        { title: 'Handler and validation', body: 'Decode, validate, call the service. Tests with `httptest` and a fake service.' },
        { title: 'Service and repository', body: 'Business rules, then a conditional DynamoDB update so a link can only be used once.' },
        { title: 'Config', body: 'Add any new setting to the config struct, `.env.example` and the deployed config.' },
        { title: 'Run and PR', body: 'Curl it locally, then open a PR with the ticket link, what changed, and curl examples.' },
        { title: 'Deploy and verify', body: 'Merge, deploy to dev, then QA tests it in UAT against the acceptance criteria.' }
      ] },

    { kind: 'pitfall', title: 'Common review comments on new endpoints',
      body: `These come up again and again. Check your PR for them before asking for review:

        - **No body size limit**: a huge request can use all the memory. Use the team’s decode helper.
        - **Internal errors sent to the client**: \`err.Error()\` can leak table names or stack details.
        - **Missing auth**: the route was added outside the group that has the auth middleware.
        - **\`context.Background()\` in a handler**: use \`r.Context()\` so cancellation works.
        - **Hard-coded durations**: \`30 * time.Second\` buried in code instead of a setting.
        - **Personal data in logs**: emails, codes, tokens.
        - **Only happy-path tests**: every status code in the contract deserves a test row.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`go 1.22 servemux method pattern PathValue\`
        - \`go errors.Is sentinel errors wrap %w\`
        - \`http 410 gone vs 404 not found\`
        - \`httptest NewRecorder table driven test\`
        - \`dynamodb conditional update single use\`

        Read: the \`net/http\` and \`errors\` package docs on pkg.go.dev. In your repo: an existing endpoint that looks similar. Copy its structure, not just its code.` }
  ],

  activities: [
    { type: 'order', after: 0, prompt: 'Put the steps for adding an endpoint in order.',
      items: ['Agree the contract in the ticket', 'Write the test table from the acceptance criteria', 'Build the handler with validation', 'Build the service and repository', 'Run it locally and open a PR', 'Deploy to dev and verify in UAT'],
      explain: 'Contract and tests first means you always know what "done" looks like. Small layers keep each step reviewable.' },

    { type: 'bucket', after: 2, prompt: 'Which layer should own each piece of JH-512?', buckets: ['Handler', 'Service', 'Repository'],
      items: [['Reject a response value that isn’t one of the three allowed', 0], ['Turn ErrLinkUsed into 410 Gone', 0], ['A link can only be used once', 1], ['A link expires 14 days after sending', 1], ['Update the item only if response is not already set', 2], ['Read the follow-up record by its key', 2]],
      explain: 'The handler deals with HTTP and input shape, the service holds business rules, and the repository talks to DynamoDB, including the condition that enforces single use safely.' },

    { type: 'cloze', after: 3, prompt: 'Complete the Go 1.22 route registration and the path value read.',
      code: true, lang: 'go',
      text: 's.mux.HandleFunc("{{POST}} /v4/followups/{id}/response", s.followups.Respond)\n\nid := r.{{PathValue}}("id")',
      distractors: ['GET', 'Query', 'FormValue', 'PUT'],
      explain: 'Go 1.22 patterns include the method and wildcards like `{id}`, read with `r.PathValue("id")`. `Query` and `FormValue` read query strings and form fields instead.' },

    { type: 'mcq', q: 'A patient taps a follow-up link they already used last week. Which status code fits best?',
      options: ['410 Gone', '404 Not Found', '500 Internal Server Error', '200 OK with no change'],
      answer: 0,
      why: [null, '404 says it never existed, which is misleading here.', '500 says the server broke. It didn’t: the link was used.', '200 would hide the fact that nothing was recorded.'],
      explain: '410 Gone means "this existed but is no longer available". The web page can show a friendly "this link has already been used" message.' },

    { type: 'spot', prompt: 'Tap the line a reviewer would flag first.',
      code: { lang: 'go', src: `
        func (h *Followups) Respond(w http.ResponseWriter, r *http.Request) {
            var req RespondRequest
            if err := decodeJSON(w, r, &req); err != nil {
                writeError(w, http.StatusBadRequest, "invalid JSON body")
                return
            }
            err := h.svc.RecordResponse(r.Context(), r.PathValue("id"), req.Token, req.Response)
            if err != nil {
                writeError(w, http.StatusInternalServerError, err.Error())
                return
            }
            w.WriteHeader(http.StatusNoContent)
        }` },
      lines: [9],
      explain: 'Every error becomes a 500, so used and expired links look like server failures, and `err.Error()` can leak internal details such as table names. Map known errors to the right codes and log the rest.' },

    { type: 'tf', statement: 'Validation in the handler should check the shape of the input, while rules like "a link can only be used once" belong in the service.', answer: true,
      explain: 'True. Shape checks (required fields, allowed values) belong at the edge. Business rules live in the service so every caller gets them, and the repository enforces them safely with conditional writes.' },

    { type: 'short', q: 'Which method on *http.Request reads a `{id}` wildcard from a Go 1.22 route pattern?', accept: ['PathValue', 'r.PathValue', 'PathValue()'],
      explain: '`r.PathValue("id")` returns the value matched by the `{id}` wildcard in the route pattern.' },

    { type: 'scenario', title: 'Picking up JH-512', intro: 'You’ve been given JH-512: record a patient’s response from a one-time link. The acceptance criteria list responses and expected status codes.',
      meters: { Quality: 40, Speed: 50 },
      steps: [
        { text: 'Where do you start?',
          choices: [
            { label: 'Confirm the contract with the web developer, then write the test table', feedback: 'Exactly. Ten minutes agreeing the shape saves a day of rework.', score: 2, effects: { Quality: 20, Speed: 10 } },
            { label: 'Write the DynamoDB code first: it’s the hardest part', feedback: 'You might build the wrong thing if the contract changes.', score: 1, effects: { Speed: 5 } },
            { label: 'Copy a similar handler and change names until it compiles', feedback: 'Copying structure is smart; copying blindly copies its bugs too.', score: 0, effects: { Quality: -15 } }
          ] },
        { text: 'Two taps on the same link arrive at the same moment. How do you make sure only one is recorded?',
          choices: [
            { label: 'A conditional update: only if no response is set yet', feedback: 'Yes. DynamoDB checks the condition atomically, so exactly one request wins.', score: 2, effects: { Quality: 25 } },
            { label: 'Read the item, check in Go, then write', feedback: 'Both requests can read "not used" before either writes: a race.', score: 0, effects: { Quality: -20 } }
          ] },
        { text: 'Your PR is ready. What goes in the description?',
          choices: [
            { label: 'Ticket link, what changed, how to test with curl', feedback: 'That’s what makes a PR quick to review.', score: 2, effects: { Speed: 20, Quality: 10 } },
            { label: '"Adds endpoint"', feedback: 'Reviewers will have to work out everything themselves.', score: 0, effects: { Speed: -15 } }
          ] }
      ],
      outro: 'Contract first, tests from the criteria, conditional writes for races, and a PR description that does the reviewer’s homework.' }
  ],

  flashcards: [
    { q: 'The order for adding an endpoint?', a: 'Contract, test table, handler, service and repository, config, run locally, PR, deploy and verify.' },
    { q: 'What does a handler do?', a: 'Decode, validate the input’s shape, call the service, and translate the result into an HTTP response.' },
    { q: 'Status for a link that was valid but is now used or expired?', a: '410 Gone.' },
    { q: 'How do you stop two requests both using a one-time link?', a: 'A conditional write in DynamoDB: update only if no response is set yet.' },
    { q: 'Why not send err.Error() to the client?', a: 'It can leak internal details. Log the detail, send a plain message.' }
  ],

  glossary: [
    { term: 'UUID', aka: ['GUID'], def: 'A 128-bit identifier, written as 36 characters like 3f2b…-…, random enough that services can create IDs without coordinating.' },
    { term: 'API contract', def: 'The agreed method, path, request, response and status codes of an endpoint.' },
    { term: 'Handler layer', def: 'The code that turns an HTTP request into a service call and the result back into an HTTP response.' },
    { term: 'Service layer', def: 'The code holding business rules, independent of HTTP and storage.' },
    { term: 'Repository layer', def: 'The code that reads and writes the database for the service.' },
    { term: '410 Gone', def: 'An HTTP status meaning the resource existed but is no longer available, such as a used or expired link.' },
    { term: 'Error mapping', def: 'Translating named service errors into HTTP status codes and safe messages in one place.' }
  ],

  takeaways: [
    'Contract and test table first, then code.',
    'Handler for HTTP and input shape, service for rules, repository for storage.',
    'Map service errors to status codes in one place; never leak internal errors.',
    'Use conditional writes for "only once" rules, and write a PR description with curl examples.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('pb-change-api', {
  eli5: 'People don’t update their apps straight away, so old versions keep calling your API for months. Change APIs by adding, not breaking, and remove old things only when nobody uses them.',

  cards: [
    { kind: 'concept', title: 'Old app versions never quite go away',
      body: `When you change a web page, every visitor gets the new version on their next load. Mobile apps are different. A patient might not update for months, and app store reviews mean even a fix takes days to reach people.

        So at any moment, **several app versions** are calling your backend at once. If you rename a field in a response, every older app that reads the old name breaks. If you make a request field required, every older app that doesn’t send it gets errors.

        The rule teams live by: **backend changes must stay backwards compatible with every app version still in use.**` },

    { kind: 'metaphor', title: 'Changing the sockets while people still own old plugs',
      body: `Imagine replacing every plug socket in a building while people are still using their old appliances.

        If you rip out the old sockets, half the building goes dark. Instead you fit **new sockets alongside the old**, give people time to buy new plugs, check that nobody is using the old sockets any more, and only then remove them.

        That is **expand and contract** for APIs: add the new thing, migrate clients, then remove the old thing.

        Where the metaphor stops: you can see who uses a socket. With APIs, you need analytics on app versions to know when the old route is truly unused.` },

    { kind: 'compare', title: 'Safe and breaking changes',
      body: 'Most API changes fall into one of these rows. The breaking ones need a new version or expand-and-contract.',
      cols: ['Safe or breaking?', 'Why'],
      rows: [
        ['Add an optional response field', 'Safe', 'Old apps ignore fields they don’t know'],
        ['Add an optional request field', 'Safe', 'Old apps don’t send it; use a default'],
        ['Make a request field required', 'Breaking', 'Old apps don’t send it and start failing'],
        ['Rename or remove a response field', 'Breaking', 'Old apps read the old name'],
        ['Add a new value to an enum', 'Risky', 'Old apps may crash on a value they don’t expect'],
        ['Change a status code', 'Breaking', 'Clients branch on status codes'],
        ['Tighten validation', 'Breaking for some', 'Requests that used to pass now fail']
      ] },

    { kind: 'code', title: 'An additive change',
      body: 'The app wants the patient’s chosen contact channel. Adding a field is safe; renaming one is not. Tap the lines.',
      code: { lang: 'go', src: `
        type ProfileResponse struct {
            ID        string \`json:"id"\`
            Email     string \`json:"email"\`
            FirstName string \`json:"firstName"\`

            // Added in JH-530. Optional: older apps ignore it.
            ContactChannel string \`json:"contactChannel,omitempty"\`
        }

        type UpdateProfileRequest struct {
            FirstName      string  \`json:"firstName"\`
            ContactChannel *string \`json:"contactChannel"\`
        }` },
      notes: {
        3: 'Existing fields keep their exact JSON names. Renaming `email` to `emailAddress` would break every installed app.',
        7: '`omitempty` leaves the field out when empty, so the response looks the same as before for patients who never set it.',
        12: 'A **pointer** lets you tell "not sent" (nil, an old app) from "sent as empty". Old apps never send it, so the update leaves it alone.'
      } },

    { kind: 'steps', title: 'Expand and contract, for APIs',
      body: 'When you truly must change a shape, do it in stages. Each stage is safe on its own.',
      steps: [
        { title: '1. Expand', body: 'Add the new field or a new route version (for example `/v4/…`) alongside the old one.' },
        { title: '2. Ship the backend', body: 'Deploy it. Old and new apps both work.' },
        { title: '3. Ship the app', body: 'Release an app version that uses the new field or route.' },
        { title: '4. Wait and watch', body: 'Use analytics on app versions until almost nobody calls the old shape.' },
        { title: '5. Contract', body: 'Raise the minimum supported version if needed, then remove the old field or route.' }
      ] },

    { kind: 'concept', title: 'Minimum supported version and forced updates',
      body: `Sometimes an old app version must stop working: a security fix, or a backend change you can’t keep compatible forever. Teams handle this with a **minimum supported version**.

        The app checks it at start-up, often from **remote configuration** or a small backend endpoint. If the installed version is below the minimum, the app shows a "please update" screen instead of breaking in confusing ways.

        A **forced update** frustrates patients, so it is a last resort. It is also why the oldest supported app version must be part of testing: QA strategies often include "test against the oldest supported app" for any backend change that touches a shared endpoint.` },

    { kind: 'concept', title: 'Contract tests from the OpenAPI spec',
      body: `An **OpenAPI spec** describes every route, field and status code. Many teams keep one in the repo (for example \`openapi.yaml\`) and use it two ways:

        - **Documentation** for the app and web developers.
        - **Contract tests**: automated tests that call the real API and check responses still match the spec. If someone renames a field by accident, the test fails in the pull request, not in patients’ hands.

        When you change an endpoint, **update the spec in the same PR**. Reviewers can see the API change at a glance, and the contract tests keep everyone honest.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`API backward compatibility breaking changes list\`
        - \`expand and contract API migration\`
        - \`mobile app force update minimum version remote config\`
        - \`go json omitempty pointer optional field\`
        - \`OpenAPI contract testing\`

        Read: the \`encoding/json\` package docs on pkg.go.dev (struct tags and omitempty), and your repo’s OpenAPI spec.` }
  ],

  activities: [
    { type: 'bucket', after: 2, prompt: 'Is each change safe for older app versions?', buckets: ['Safe', 'Breaking'],
      items: [['Add an optional field to a response', 0], ['Add an optional request field with a default', 0], ['Add a brand-new route on /v4', 0], ['Rename firstName to givenName in a response', 1], ['Make a previously optional request field required', 1], ['Return 422 where the endpoint used to return 400', 1]],
      explain: 'Adding optional things is safe. Renaming, removing, requiring and changing status codes all break apps that were built for the old shape.' },

    { type: 'order', after: 4, prompt: 'Put expand-and-contract in order.',
      items: ['Add the new field alongside the old one', 'Deploy the backend', 'Release an app version that uses the new field', 'Watch analytics until old versions are rare', 'Remove the old field'],
      explain: 'Expand, deploy, migrate clients, wait, contract. Each step is safe on its own.' },

    { type: 'mcq', q: 'You must add a new status, "paused", to an order status field. What is the main risk?',
      options: ['Old apps may crash on a status they don’t know', 'The database cannot store a new value', 'JSON cannot represent the word paused', 'New apps will ignore the field entirely'],
      answer: 0,
      why: [null, 'Storage is easy. The risk is in clients written before the value existed.', 'JSON handles any string. The problem is client code that doesn’t expect it.', 'New apps are built to understand it. Old apps are the risk.'],
      explain: 'Apps often switch on enum values. An unknown value can crash an old version or show nothing. Check how the app handles unknown values, or only send the new value to versions that understand it.' },

    { type: 'spot', prompt: 'This change was made "to tidy up naming". Tap the line that will break installed apps.',
      code: { lang: 'go', src: `
        type OrderResponse struct {
            ID          string    \`json:"id"\`
            Status      string    \`json:"orderStatus"\`
            DeliveredAt time.Time \`json:"deliveredAt"\`
            Items       []Item    \`json:"items"\`
        }` },
      lines: [3],
      explain: 'Renaming the JSON field from `status` to `orderStatus` means every installed app reading `status` gets nothing. Keep the old name, or add the new one alongside and remove the old one later.' },

    { type: 'tf', statement: 'Using a pointer for an optional request field lets the server tell "not sent" apart from "sent as empty".', answer: true,
      explain: 'True. A nil pointer means the field was absent, so an old app’s request leaves that value unchanged. An empty string means the client deliberately cleared it.' },

    { type: 'match', prompt: 'Match each term to its meaning.',
      pairs: [['Minimum supported version', 'Below this, the app asks the user to update'], ['Contract test', 'Checks the API still matches its spec'], ['Expand and contract', 'Add new, migrate, then remove old'], ['omitempty', 'Leave a JSON field out when it is empty']] },

    { type: 'scenario', title: 'The rename request', intro: 'A product manager asks you to rename `firstName` to `givenName` in the profile response "because the new design uses that word".',
      meters: { Stability: 60, Relationship: 50 },
      steps: [
        { text: 'What do you reply?',
          choices: [
            { label: 'Explain old apps read firstName, and offer to add givenName alongside', feedback: 'Clear, helpful and safe. You solved their need without breaking anyone.', score: 2, effects: { Stability: 20, Relationship: 15 } },
            { label: 'Rename it: it’s a one-line change', feedback: 'Every installed app that reads firstName now shows a blank name.', score: 0, effects: { Stability: -40 } },
            { label: 'Refuse: renames are never allowed', feedback: 'Technically safe, but unhelpful. There is a safe way to do it.', score: 1, effects: { Relationship: -15 } }
          ] },
        { text: 'Six months later, analytics show 0.3% of sessions still use old versions. Can you remove firstName?',
          choices: [
            { label: 'Discuss raising the minimum version first, then remove it', feedback: 'Right: decide deliberately what happens to that 0.3%, then contract.', score: 2, effects: { Stability: 15, Relationship: 10 } },
            { label: 'Remove it now: 0.3% is tiny', feedback: 'That’s still real patients whose app breaks without warning.', score: 0, effects: { Stability: -20 } }
          ] }
      ],
      outro: 'Never break installed apps by surprise. Add alongside, migrate, then remove with a deliberate decision about old versions.' }
  ],

  flashcards: [
    { q: 'Why must backend changes stay backwards compatible?', a: 'Old app versions keep calling the API for months, because people update slowly.' },
    { q: 'Name three breaking API changes.', a: 'Renaming or removing a field, making a field required, changing a status code.' },
    { q: 'What is expand and contract?', a: 'Add the new shape alongside the old, migrate clients, then remove the old shape.' },
    { q: 'What does a minimum supported version do?', a: 'Makes apps below it show an update screen instead of failing in confusing ways.' },
    { q: 'What is a contract test?', a: 'An automated test that checks the API still matches its spec, catching accidental breaking changes.' }
  ],

  glossary: [
    { term: 'Backwards compatible change', def: 'A change that still works for clients built before it, such as adding an optional field.' },
    { term: 'Breaking change', def: 'A change that makes existing clients fail, such as renaming or removing a field.' },
    { term: 'Minimum supported version', def: 'The oldest app version still allowed to work; older versions are asked to update.' },
    { term: 'Forced update', def: 'Blocking an old app version until the user installs a newer one.' },
    { term: 'Contract test', def: 'An automated test that checks an API’s real behaviour against its agreed spec.' },
    { term: 'Remote configuration', aka: ['remote config'], def: 'Settings an app downloads at start-up, so behaviour can change without a new release.' }
  ],

  takeaways: [
    'Several app versions call your API at once; never break them by surprise.',
    'Adding optional things is safe; renaming, removing, requiring and changing codes are not.',
    'Use expand and contract, and a minimum supported version as a last resort.',
    'Update the OpenAPI spec in the same PR so contract tests can catch mistakes.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('pb-qa-release', {
  eli5: 'A ticket goes through shaping, building, testing and a release before patients see it. Know the stages, the checklists at each gate, and why the backend ships before the app.',

  cards: [
    { kind: 'concept', title: '"Done" is not "shipped"',
      body: `On many teams, a ticket is **Done** when it is accepted and merged to the main branch. Patients don’t have it yet. For a mobile app it still needs a **release**: a build, testing, store review and a gradual rollout.

        That is why teams track releases separately from tickets, and tag each Done ticket with the release it ships in (a **Fix Version** in Jira).

        As a backend developer you sit in the middle: your changes deploy straight to environments, but the app that uses them ships on a release schedule. Knowing the whole workflow lets you plan, test and talk about your work clearly.` },

    { kind: 'metaphor', title: 'The pass in a restaurant kitchen',
      body: `In a restaurant, cooks prepare dishes, but nothing goes to a table until it crosses **the pass**, where the head chef checks every plate.

        Tickets are dishes. **QA** is the check at the pass: does it match the order (the acceptance criteria), is it hot (does it work on real devices)? A **release** is a whole table’s order going out together. The **Go/No-Go** is the head chef’s final nod. A **staged rollout** is serving one table first to see if anyone complains.

        Where the metaphor stops: a bad dish goes back to the kitchen in minutes. A bad app release can take days to replace, so checks happen earlier.` },

    { kind: 'steps', title: 'The workflow, stage by stage',
      body: 'A typical flow, borrowed from real mobile teams. Your board may name the columns differently.',
      steps: [
        { title: 'Discovery', body: 'Ideas and epics in the backlog. Risks flagged early: payments, health data, new integrations.' },
        { title: 'Definition', body: 'Product refinement, tech refinement, design review, then **Three Amigos** (product, dev, QA) agree scenarios and estimates.' },
        { title: 'Ready for planning', body: 'The ticket meets the **Definition of Ready**: testable criteria, designs, test plan, dependencies known.' },
        { title: 'Delivery', body: 'Dev in progress → QA ready (PR approved, CI green, build linked) → QA in progress → ready to accept → Done.' },
        { title: 'Release', body: '**Release candidate** cut, regression testing, **Go/No-Go**, store submission, staged rollout.' }
      ] },

    { kind: 'compare', title: 'Definition of Ready vs Definition of Done',
      body: 'Two checklists, at two gates. QA items in both are what make tickets testable and finished properly.',
      cols: ['Definition of Ready', 'Definition of Done'],
      rows: [
        ['When', 'Before work starts', 'Before the ticket is closed'],
        ['Criteria', 'Testable, in Given/When/Then', 'All pass, on agreed devices'],
        ['Tests', 'Test scenarios agreed', 'Unit tests written, CI green'],
        ['Designs', 'Reviewed, incl. error and empty states', 'Built as designed or deviation logged'],
        ['Release', 'Dependencies known', 'Fix Version set, PO accepted']
      ] },

    { kind: 'layers', title: 'Test layers and who owns them',
      body: 'Most checks run automatically on every PR; people spend their time where automation can’t reach.',
      layers: [
        { label: 'Unit tests — developers, every PR', tone: 'good' },
        { label: 'API contract and integration tests — developers and QA, every PR', tone: 'good' },
        { label: 'End-to-end critical journeys — QA, nightly and on release candidates', tone: 'info' },
        { label: 'Exploratory testing — QA, every story', tone: 'warn' },
        { label: 'Release regression — QA, every release candidate', tone: 'accent' }
      ] },

    { kind: 'concept', title: 'Environments: dev, UAT and prod',
      body: `Most teams run at least three copies of everything:

        - **dev**: where developers deploy freely. Things break here, and that’s fine.
        - **UAT** (user acceptance testing) or **staging**: as close to production as possible. QA tests here, and product accepts features here.
        - **prod**: real patients and real data.

        Each has its own tables, queues, secrets and URLs (often a \`-dev\` or \`-prod\` suffix, or an \`{env}\` placeholder in tickets). **Test data never comes from production**: patient data stays in prod. When a bug report says "it works in UAT but not prod", the difference is usually config, data or permissions, not code.` },

    { kind: 'concept', title: 'Backend first, app second — and rolling out slowly',
      body: `Because apps ship slowly, the order is almost always: **deploy the backend change first**, keeping it backwards compatible, then release the app version that uses it.

        App releases then roll out **gradually**. Apple’s phased release spreads an update over seven days; Google Play lets you choose percentages. Teams watch the **crash-free users** rate and error dashboards, and pause the rollout if numbers drop.

        If something is badly wrong in production, a **hotfix** goes out outside the normal schedule. Backend hotfixes are fast; app hotfixes still need store review, which is why risky app behaviour is often wrapped in a **feature flag** that can be switched off remotely.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`three amigos agile testing\`
        - \`definition of ready vs definition of done\`
        - \`bug severity vs priority\`
        - \`app store phased release\` and \`google play staged rollout\`
        - \`release candidate regression testing go no-go\`

        Read: your team’s QA and release strategy page, and the release checklist. Ask to shadow one release from cut to rollout.` }
  ],

  activities: [
    { type: 'order', after: 2, prompt: 'Put a ticket’s journey in order.',
      items: ['Product refinement', 'Three Amigos agree scenarios', 'Dev in progress', 'QA in progress', 'Ready to accept and Done', 'Release candidate and Go/No-Go'],
      explain: 'Shape it, agree how it will be tested, build it, test it, accept it, then release it with the rest of the release candidate.' },

    { type: 'bucket', after: 3, prompt: 'Which checklist does each item belong to?', buckets: ['Definition of Ready', 'Definition of Done'],
      items: [['Acceptance criteria written as Given/When/Then', 0], ['Designs include error and empty states', 0], ['Dependencies identified', 0], ['Unit tests written and CI green', 1], ['Accepted by the product owner on a real device', 1], ['Fix Version set', 1]],
      explain: 'Ready is about whether work can start well; Done is about whether it truly finished.' },

    { type: 'match', after: 4, prompt: 'Match each test layer to when it usually runs.',
      pairs: [['Unit tests', 'Every pull request'], ['Contract tests', 'Every pull request, against the API spec'], ['End-to-end journeys', 'Nightly and on release candidates'], ['Release regression', 'Before each release goes out']] },

    { type: 'mcq', q: 'A bug shows the wrong medicine name to a patient, but only on one rare screen. How severe is it?',
      options: ['Blocker: wrong medicine shown is a clinical risk', 'Minor: it only affects a rare screen', 'Cosmetic: it’s just a label', 'None: patients can call the pharmacy'],
      answer: 0,
      why: [null, 'Rarity affects how many people see it, not how harmful it is.', 'A medicine name is clinical information, not decoration.', 'Relying on patients noticing is not a safety control.'],
      explain: 'Severity is about impact. Showing the wrong medicine, dose or patient can harm someone, so health teams treat it as a blocker regardless of how rare the screen is.' },

    { type: 'tf', statement: 'Severity is usually set by QA based on impact, while priority is set by the product owner based on the order of work.', answer: true,
      explain: 'True. A cosmetic bug on the home screen might be high priority but low severity; a rare crash might be high severity. Keeping the two separate makes triage clearer.' },

    { type: 'estimate', q: 'Over how many days does Apple’s phased release roll an app update out to all users?', answer: 7, unit: 'days', scale: 'linear', min: 1, max: 30, tolerance: 1,
      explain: 'Seven days, in growing steps. You can pause it if crash rates rise, or release to everyone early.' },

    { type: 'short', q: 'Complete the name of the meeting where product, development and QA agree test scenarios: "Three ______".', accept: ['amigos'],
      explain: 'Three Amigos: product owner, developer and QA look at a ticket together before it is built, so the criteria are testable and everyone agrees what done means.' },

    { type: 'scenario', title: 'Release week', intro: 'Your backend change adds `contactChannel` to the profile API. The app release that uses it is cut on Thursday.',
      meters: { 'Release safety': 50, 'Team trust': 50 },
      steps: [
        { text: 'When should the backend change go to production?',
          choices: [
            { label: 'Before the app release, kept backwards compatible', feedback: 'Right. The new app needs the field to exist, and old apps simply ignore it.', score: 2, effects: { 'Release safety': 20 } },
            { label: 'After the app is live, so they launch together', feedback: 'The new app would call a backend that doesn’t have the field yet.', score: 0, effects: { 'Release safety': -20 } }
          ] },
        { text: 'QA finds that UAT returns the field but prod doesn’t, after your deploy. First check?',
          choices: [
            { label: 'Did the prod deploy finish, and is prod config the same?', feedback: 'Yes: "works in UAT, not prod" is usually a deploy, config or permissions difference.', score: 2, effects: { 'Team trust': 15 } },
            { label: 'Rewrite the code', feedback: 'The same code works in UAT. Look at what differs first.', score: 0, effects: { 'Team trust': -10 } }
          ] },
        { text: 'The phased rollout starts and crash-free users drop sharply on the new version.',
          choices: [
            { label: 'Pause the rollout and help investigate', feedback: 'Exactly what phased releases are for: limit the damage while you find the cause.', score: 2, effects: { 'Release safety': 25, 'Team trust': 10 } },
            { label: 'Push to 100% so the stats even out', feedback: 'That spreads the crash to everyone.', score: 0, effects: { 'Release safety': -30 } }
          ] }
      ],
      outro: 'Backend first and compatible, check config differences between environments, and use staged rollouts to stop bad releases early.' }
  ],

  flashcards: [
    { q: 'What does "Done" usually mean on a ticket?', a: 'Accepted and merged to main. Shipping to users is tracked by the release.' },
    { q: 'Who joins a Three Amigos session?', a: 'The product owner, a developer and QA.' },
    { q: 'dev, UAT, prod: where does QA test?', a: 'UAT (or staging), which mirrors production as closely as possible.' },
    { q: 'Why does the backend ship before the app?', a: 'The new app needs the backend change to exist; old apps keep working if it is backwards compatible.' },
    { q: 'Severity vs priority?', a: 'Severity is impact (set by QA). Priority is the order of work (set by the PO).' }
  ],

  glossary: [
    { term: 'Three Amigos', def: 'A short session where product, development and QA agree a ticket’s scenarios and how it will be tested.' },
    { term: 'Release candidate', aka: ['RC', 'RC cut'], def: 'A build chosen as the potential release, which then goes through regression testing.' },
    { term: 'Go/No-Go', def: 'The final decision, with named people, on whether a release goes to users.' },
    { term: 'User acceptance testing', aka: ['UAT'], def: 'Testing in a production-like environment to confirm a feature meets its acceptance criteria; also the name of that environment.' },
    { term: 'Phased release', aka: ['staged rollout'], def: 'Releasing an app update to a growing share of users over days, so problems can be caught early.' },
    { term: 'Fix Version', def: 'A Jira field linking a ticket to the release that ships it.' },
    { term: 'Crash-free users', def: 'The share of users who did not experience a crash in a period; a key signal during rollouts.' }
  ],

  takeaways: [
    'Done means merged; shipped means released. Releases are tracked separately.',
    'Definition of Ready and Done are the gates; Three Amigos makes tickets testable.',
    'dev for experiments, UAT for testing, prod for patients; differences are usually config.',
    'Ship the backend first and compatible; roll the app out gradually and watch crash rates.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.boss('pb-dev-loop', {
  title: 'The Release Captain',
  intro: 'Set up, add an endpoint, change an API safely and get it through release. Every question is something you’ll do in your first month.',
  questions: [
    { type: 'mcq', q: '`go test` fails with "410 Gone" while fetching github.com/juniper-health/go-common. What is the fix?',
      options: ['Set GOPRIVATE for the organisation', 'Delete go.sum and rebuild', 'Upgrade to the newest Go', 'Rename the module in go.mod'],
      answer: 0,
      explain: 'Go is asking the public proxy for a private module. GOPRIVATE tells it to fetch directly with your git credentials.' },

    { type: 'tf', statement: 'A ticket’s "Done" status usually means patients already have the change.', answer: false,
      explain: 'False. Done usually means accepted and merged. For an app, the change still needs a release and rollout.' },

    { type: 'tf', statement: 'Adding an optional field to a response is safe for older app versions.', answer: true,
      explain: 'True. Old apps ignore fields they don’t know about.' },

    { type: 'tf', statement: 'Pasting long-lived AWS access keys into your .env is an acceptable fix for expired SSO sessions.', answer: false,
      explain: 'False. Run aws sso login again. Long-lived keys on laptops are a security risk.' },

    { type: 'order', prompt: 'Order the steps for adding an endpoint.',
      items: ['Agree the contract', 'Write the test table', 'Build handler, service and repository', 'Open a PR with curl examples', 'Deploy and verify in UAT'],
      explain: 'Agree the contract, turn the criteria into tests, build the layers, then a PR with curl examples, and finally verify in UAT.' },

    { type: 'bucket', prompt: 'Safe or breaking for installed apps?', buckets: ['Safe', 'Breaking'],
      items: [['New route on /v4', 0], ['Optional request field with a default', 0], ['Rename a response field', 1], ['Make a field required', 1], ['Change 400 to 422', 1]],
      explain: 'Adding is safe; renaming, requiring and changing status codes break existing clients.' },

    { type: 'spot', prompt: 'Tap the line that leaks internal details to clients.',
      code: { lang: 'go', src: `
        err := h.svc.RecordResponse(r.Context(), id, req.Token, req.Response)
        if err != nil {
            writeError(w, http.StatusInternalServerError, err.Error())
            return
        }
        w.WriteHeader(http.StatusNoContent)` },
      lines: [3],
      explain: 'Sending `err.Error()` can expose table names and internals, and every error becomes a 500. Map known errors, log the rest.' },

    { type: 'cloze', prompt: 'Complete the Go 1.22 route.', code: true, lang: 'go',
      text: 'mux.HandleFunc("POST /v4/followups/{{{id}}}/response", h.Respond)\n\nid := r.{{PathValue}}("id")',
      distractors: ['name', 'Query', 'Header'],
      explain: 'Wildcards are written `{id}` and read with `r.PathValue("id")`.' },

    { type: 'match', prompt: 'Match the environment to its purpose.',
      pairs: [['dev', 'Developers deploy freely; breakage is fine'], ['UAT', 'QA tests and product accepts features'], ['prod', 'Real patients and real data']] },

    { type: 'short', q: 'Which HTTP status fits a one-time link that was already used?', accept: ['410', '410 gone', 'gone'],
      explain: '410 Gone: it existed, but is no longer available.' },

    { type: 'multi', q: 'Which belong in the Definition of Done? Pick all that apply.',
      options: ['Unit tests written and CI green', 'Accepted by the PO on a real device', 'Designs reviewed for empty states', 'Fix Version set', 'Dependencies identified'],
      answers: [0, 1, 3],
      explain: 'Design review and dependencies are Definition of Ready items; tests, acceptance and the Fix Version are Done items.' },

    { type: 'mcq', q: 'Crash-free users drop sharply during a phased rollout. What do you do?',
      options: ['Pause the rollout and investigate', 'Release to everyone to average it out', 'Ignore it until the weekly review', 'Delete the previous app version'],
      answer: 0,
      explain: 'Pausing limits the damage to the small share who already have the update while the team finds the cause.' }
  ]
});

KS.sheet('pb-dev-loop', {
  title: 'Your Dev Loop cheat sheet',
  sections: [
    { title: 'Day one', md: `\`\`\`
go env -w GOPRIVATE='github.com/your-org/*'
cp .env.example .env
aws sso login --profile team-dev
export AWS_PROFILE=team-dev
docker compose up -d
make test && make run
\`\`\`
- **410 Gone** on a module → GOPRIVATE. **ExpiredToken** → sso login.
- **ResourceNotFound** → profile, region, table name.
- Keep a setup log; fix the README.` },
    { title: 'Adding an endpoint', md: `1. Contract in the ticket (method, path, body, status codes)
2. Test table from the acceptance criteria
3. Handler: decode (size limit), validate shape, call service
4. Service: rules. Repository: DynamoDB with conditions
5. Config: struct, \`.env.example\`, deployed config
6. Curl locally, PR with ticket link and curl examples
7. Deploy to dev, verify in UAT

Map errors in one place: 400, 401, 404, 409, **410**, 429, 500.` },
    { title: 'Changing APIs safely', md: `| Change | Safe? |
|---|---|
| Add optional field / route | ✅ |
| Rename or remove a field | ❌ |
| Make a field required | ❌ |
| Change a status code | ❌ |
| New enum value | ⚠️ check old apps |

Expand → deploy backend → release app → wait → contract. Use pointers for optional request fields, \`omitempty\` for optional responses. Update the OpenAPI spec in the same PR.` },
    { title: 'Workflow and quality gates', md: `Discovery → Definition (refinement, design, **Three Amigos**) → Ready → Dev → QA ready → QA → Accept → Done → **Release**.

- **DoR**: Given/When/Then, designs with error/empty states, test plan, dependencies.
- **DoD**: criteria pass on devices, unit tests, CI green, PO accepted, Fix Version.
- Severity (impact, QA) ≠ priority (order, PO).` },
    { title: 'Environments and releases', md: `- **dev** → **UAT** → **prod**. No production data outside prod.
- "Works in UAT, not prod" → deploy, config, permissions.
- **Backend first**, backwards compatible, then the app.
- RC cut → regression → **Go/No-Go** → store → phased rollout (Apple: 7 days).
- Watch **crash-free users**; pause if it drops. Feature flags for risky behaviour.` }
  ]
});
