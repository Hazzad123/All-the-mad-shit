/* Keystone — hands-on practice and study paths.
   KS.practice: Go exercises and projects in the repository's go-practice/ folder. Each has tests the learner runs
   locally with `go test`; the Practice page lets them tick steps off. `lessons` are the lessons that teach it.
   KS.paths: ordered lists of modules. The Plan page and "up next" follow the chosen path. */
(function () {
  'use strict';
  const REPO = 'https://github.com/Hazzad123/All-the-mad-shit/tree/main/go-practice/';
  const ex = (num, slug, title, emoji, mins, level, summary, skills, lessons) => ({
    id: 'ex-' + num, kind: 'exercise', title, emoji, mins, level, summary, skills, lessons,
    dir: 'exercises/' + num + '-' + slug, url: REPO + 'exercises/' + num + '-' + slug,
    steps: [{ id: 'tests', title: 'Make every test pass', cmd: 'go test ./exercises/' + num + '-' + slug + '/' }]
  });
  const proj = (slug, title, emoji, mins, summary, skills, lessons, milestones) => ({
    id: 'proj-' + slug, kind: 'project', title, emoji, mins, level: 3, summary, skills, lessons,
    dir: 'projects/' + slug, url: REPO + 'projects/' + slug,
    steps: milestones.map(function (m, i) { return { id: 'm' + (i + 1), title: 'M' + (i + 1) + ' · ' + m, cmd: 'go test ./projects/' + slug + '/... -run M' + (i + 1) }; })
  });

  KS.practice = [
    ex('01', 'wordfreq', 'Word Frequency', '🔤', 30, 1, 'Count words in text and list the most common.', ['maps', 'strings', 'sorting'], ['go-slices-maps', 'go-types-structs']),
    ex('02', 'bank', 'Bank Account', '🏦', 30, 1, 'Deposits, withdrawals and transfers that never lose a penny.', ['structs', 'methods', 'sentinel errors'], ['go-pointers-methods', 'go-errors']),
    ex('03', 'validate-email', 'Validate an Email Address', '📧', 40, 1, 'Turn a table of validation rules into code and tests.', ['validation', 'table-driven tests'], ['dt-acceptance', 'go-test-basics', 'pb-add-endpoint']),
    ex('04', 'config-errors', 'Config Loader', '⚙️', 45, 2, 'Read settings from the environment with defaults and helpful errors.', ['custom errors', 'errors.As', 'errors.Join'], ['go-errors', 'go-config-shutdown', 'aws-config-secrets', 'pb-day-one']),
    ex('05', 'notifier', 'Welcome Notifier', '📣', 40, 2, 'A service with injected dependencies, tested with fakes.', ['interfaces', 'fakes', 'dependency injection'], ['go-interfaces', 'go-design', 'go-test-doubles']),
    ex('06', 'worker-pool', 'Worker Pool', '👷', 60, 2, 'Process work concurrently, in order, with a limit and cancellation.', ['goroutines', 'channels', 'WaitGroup', 'context'], ['go-goroutines', 'go-select-patterns']),
    ex('07', 'rate-limiter', 'Per-Key Rate Limiter', '🚦', 50, 2, 'Allow one request per interval per key, and say when to retry.', ['mutexes', 'time', '429 Retry-After'], ['go-sync', 'rs-throttling']),
    ex('08', 'ctx-fetch', 'Fetch with Timeouts', '⏱️', 50, 2, 'Call many URLs at once with per-request timeouts.', ['context', 'net/http client', 'httptest'], ['go-context', 'go-test-doubles']),
    ex('09', 'ttl-cache', 'Generic TTL Cache', '🧊', 40, 2, 'A type-safe cache whose entries expire.', ['generics', 'mutexes', 'injected clocks'], ['go-generics', 'ca-why']),
    ex('10', 'json-handler', 'JSON Sign-up Handler', '📮', 60, 2, 'A real HTTP handler: decode, validate, store, respond.', ['net/http', 'encoding/json', 'status codes'], ['go-http-server', 'go-json', 'http-status', 'pb-add-endpoint']),
    ex('11', 'middleware', 'Middleware Chain', '🧅', 50, 2, 'Request IDs, panic recovery and structured logging.', ['middleware', 'context values', 'log/slog'], ['go-middleware']),
    ex('12', 'otp-codes', 'One-Time Codes, Safely', '🔐', 40, 2, 'Generate codes, store only hashes, compare in constant time.', ['crypto/rand', 'HMAC', 'constant-time compare'], ['au-mfa', 'cr-hashing', 'wt-feature-endpoint', 'pb-data-safety']),
    ex('13', 'conditional-store', 'Conditional Writes', '🗃️', 60, 3, 'A DynamoDB-style store: insert-if-absent, capped counters, optimistic locking, TTL.', ['concurrency', 'conditional updates', 'TTL'], ['ddb-writes', 'ddb-ttl-streams', 'go-sync', 'pb-feature-anatomy']),

    proj('otp-signup', 'Passwordless Sign-up Service', '✉️', 420, 'Build a sign-in-by-email-code service end to end: validation, codes, resend limits, attempt limits and a signed onboarding token.', ['HTTP API', 'security', 'rate limiting', 'JWT', 'testing from acceptance criteria'], ['wt-feature-endpoint', 'dt-acceptance', 'go-http-server', 'cog-custom-auth', 'au-jwt', 'pb-add-endpoint'],
      ['Validation', 'Start a challenge', 'Resend limit (429)', 'Verify with attempt limits', 'Onboarding token']),
    proj('url-shortener', 'URL Shortener API', '🔗', 360, 'A small but complete JSON API with a store, persistence and rate limiting.', ['HTTP API', 'interfaces', 'persistence', 'middleware'], ['go-http-server', 'go-json', 'cap-url-shortener'],
      ['Base62 codes', 'Store with collisions', 'HTTP API', 'File persistence', 'Rate limiting']),
    proj('webhook-receiver', 'Webhook Receiver', '🪝', 420, 'Receive another company’s webhooks safely: signatures, duplicates, a queue, retries and dead letters.', ['security', 'idempotency', 'queues', 'retries'], ['wt-integration', 'aws-sqs', 'mq-guarantees', 'pb-feature-anatomy'],
      ['Verify signatures', 'Acknowledge fast', 'Idempotency', 'Worker with retries', 'Replay recorded payloads']),
    proj('job-queue', 'Background Job Runner', '⚙️', 420, 'A worker pool with retries, dead letters, graceful shutdown and stats.', ['concurrency', 'backoff', 'graceful shutdown'], ['go-select-patterns', 'go-context', 'rs-timeouts-retries', 'pb-lambda-go'],
      ['Worker pool', 'Retries with backoff', 'Dead letters', 'Graceful shutdown', 'Stats endpoint']),
    proj('log-analyser', 'Access-Log Analyser CLI', '📊', 360, 'A command-line tool that turns big log files into useful numbers.', ['parsing', 'percentiles', 'pipelines', 'CLI'], ['go-goroutines', 'wt-performance', 'ob-metrics'],
      ['Parse lines', 'Statistics', 'Concurrent pipeline', 'Command-line interface', 'Big input, bounded memory'])
  ];

  KS.paths = [
    { id: 'project', title: 'Current project bootcamp', emoji: '🚀',
      blurb: 'Your immediate focus: the Project Bootcamp first, then the job, Go and AWS modules your project uses most — tickets, Go services and tests, DynamoDB, Cognito, queues, debugging and worked tickets. About ten hours of lessons.',
      modules: ['pb-landscape', 'dev-tickets', 'pb-dev-loop', 'go-services', 'go-testing', 'aws-compute-storage', 'aws-dynamodb', 'aws-cognito',
        'aws-messaging', 'pb-pipelines', 'dev-debugging', 'dev-walkthrough', 'go-interfaces-errors', 'go-concurrency'] },
    { id: 'job', title: 'Job-ready backend path', emoji: '🎯',
      blurb: 'The shortest route to understanding your tickets: how to work, Go, the AWS services backend teams use, and the foundations behind them. About a third of the course, in the order that makes each step easier.',
      modules: ['dev-tickets', 'dev-research', 'http', 'api-design', 'go-core', 'go-interfaces-errors', 'go-testing', 'dev-debugging',
        'go-services', 'authn', 'crypto', 'go-concurrency', 'aws-foundations', 'aws-compute-storage', 'aws-dynamodb', 'aws-cognito', 'aws-messaging',
        'relational', 'dev-codebase', 'dev-walkthrough', 'resilience', 'observability', 'dev-teamwork', 'go-tooling'] },
    { id: 'all', title: 'Everything', emoji: '🌍', blurb: 'Every world, in curriculum order: from how the internet works to software architecture, then the job, Go and AWS.', modules: null }
  ];
})();
