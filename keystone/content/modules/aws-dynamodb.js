/* Module: aws-dynamodb — DynamoDB.  Schema: docs/CONTENT_GUIDE.md.  Check with: node tools/validate.mjs aws-dynamodb */

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('ddb-basics', {
  eli5: 'DynamoDB is an AWS database where every record is found by its key, very fast, as long as you ask for things by key instead of searching through everything.',

  cards: [
    { kind: 'concept', title: 'The ticket that assumes you know DynamoDB',
      body: `Your first week at Juniper Health, this lands on your board:

        > **AUTH-412** Store sign-in challenges in the \`auth-challenges\` DynamoDB table. PK = \`CHALLENGE#<id>\`. Look up by id on verify. No scans.

        Three bits of jargon in two lines. **DynamoDB** is a database run entirely by AWS (Amazon Web Services): no servers to patch, no disks to grow. You do not send it SQL; you call an API (GetItem, PutItem, Query…) over HTTPS, usually through the AWS SDK.

        You met it briefly in NoSQL & Search. This module makes it a working tool: by the end, that ticket will read like plain English.` },

    { kind: 'metaphor', title: 'A filing cabinet with labelled drawers',
      body: `Picture a huge filing cabinet. Every **drawer** has a label on the front: \`CUSTOMER#42\`. Inside the drawer, folders are kept **in sorted order** by the tab on each folder: \`ORDER#2024-01-05\`, \`ORDER#2024-02-11\`…

        - Want one folder? Name the drawer and the tab. Instant.
        - Want all of customer 42’s orders from February? Open one drawer and flip to that range. Fast.
        - Want "every folder with a red sticker"? You must open **every drawer** in the building.

        The drawer label is the **partition key**. The folder tab is the **sort key**. DynamoDB is brilliant at the first two requests and expensive at the third.` },

    { kind: 'example', title: 'Tables, items and attributes',
      body: 'A **table** holds **items** (like rows). Each item is a bag of **attributes** (like columns), but apart from the key, no two items need the same attributes. Tap the lines.',
      code: { lang: 'json', src: `
        {
          "pk": "CHALLENGE#7f3c9a",
          "email": "sam@example.com",
          "codeHash": "9b74c9897bac770f…",
          "attempts": 0,
          "expiresAt": 1765712400,
          "channels": ["email"]
        }`,
        notes: {
          2: 'The **key**. Every item in this table must have a `pk`, and no two items may share one.',
          3: 'Ordinary attributes. Strings, numbers, booleans, lists and maps are all allowed.',
          4: 'A hash of the code, never the code itself: the hashing ideas from Cryptography Basics still apply.',
          5: 'Numbers are real numbers, so you can do `attempts + 1` safely on the server (lesson 3).',
          6: 'A Unix timestamp in seconds. Lesson 4 turns this into automatic expiry.'
        } } },

    { kind: 'concept', title: 'Partition key, sort key, primary key',
      body: `Every table has a **primary key**, chosen when you create it. It comes in two shapes:

        - **Partition key only** (a *simple* key): \`pk = CHALLENGE#7f3c9a\`. One item per key. Perfect for "look it up by id".
        - **Partition key + sort key** (a *composite* key): \`pk = CUSTOMER#42\`, \`sk = ORDER#2024-01-05\`. Many items share a partition key; the sort key keeps them in order and makes each one unique.

        DynamoDB **hashes** the partition key to decide which physical machine (partition) stores the item. That is why reads by key stay fast at any size: it never has to look anywhere else. Older docs call them the *hash key* and *range key*.`,
      note: 'You cannot change a table’s primary key later. Pick it from how you will read the data (next lesson).' },

    { kind: 'compare', title: 'The six calls you will use',
      body: 'Nearly every DynamoDB line in a Go codebase is one of these.',
      cols: ['What it does', 'You must give'],
      rows: [
        ['`GetItem`', 'Fetch exactly one item', 'The full primary key'],
        ['`PutItem`', 'Create or **fully replace** one item', 'The whole item'],
        ['`UpdateItem`', 'Change some attributes of one item', 'The full key + an update expression'],
        ['`DeleteItem`', 'Remove one item', 'The full primary key'],
        ['`Query`', 'Read items sharing one partition key, optionally a sort-key range', 'The partition key (+ a sort-key condition)'],
        ['`Scan`', 'Read **every** item in the table, page by page', 'Nothing. That is the problem']
      ] },

    { kind: 'code', title: 'A Query in Go: one drawer, one range',
      body: 'Customer 42’s orders, using the AWS SDK for Go v2. Tap the highlighted lines.',
      code: { lang: 'go', src: `
        out, err := client.Query(ctx, &dynamodb.QueryInput{
            TableName: aws.String("orders"),
            KeyConditionExpression: aws.String(
                "pk = :pk AND begins_with(sk, :prefix)"),
            ExpressionAttributeValues: map[string]types.AttributeValue{
                ":pk":     &types.AttributeValueMemberS{Value: "CUSTOMER#42"},
                ":prefix": &types.AttributeValueMemberS{Value: "ORDER#"},
            },
        })
        if err != nil {
            return nil, fmt.Errorf("query orders: %w", err)
        }
        for _, item := range out.Items {
            // item is map[string]types.AttributeValue
        }`,
        notes: {
          4: 'The **key condition**: the partition key must be an exact match; the sort key can use `=`, `<`, `>`, `BETWEEN` or `begins_with`.',
          5: 'Values travel separately as placeholders (`:pk`), a bit like SQL parameters.',
          6: '`S` means string. Numbers use `AttributeValueMemberN`. Lesson 5 shows how to skip this ceremony.',
          13: 'Results come back already sorted by the sort key. Ask for the newest first with `ScanIndexForward: aws.Bool(false)`.'
        } } },

    { kind: 'pitfall', title: 'Scan reads the whole cabinet',
      body: `\`Scan\` opens every drawer. On a table with ten items in your dev account it feels instant; on the production table with millions it is slow, burns capacity and costs real money.

        The sneaky part: a **filter expression** does not help. DynamoDB reads every item first, charges you for all of it, and only *then* throws away what does not match. Results also come back in pages (up to 1 MB each), so a Scan is a loop of many calls.

        Scans are fine for one-off admin jobs, migrations and tiny tables. On a request path, a Scan is almost always a sign the keys were designed for the wrong questions. That is why tickets say "no scans".` },

    { kind: 'compare', title: 'Capacity modes: pay per request or reserve',
      body: 'Reads and writes are measured in **capacity units** (RCU for reads, WCU for writes); bigger items use more units. You pick one of two billing modes per table.',
      cols: ['On-demand', 'Provisioned'],
      rows: [
        ['How you pay', 'Per request you make', 'Per hour for a set number of reads/writes per second'],
        ['Good for', 'Spiky or unknown traffic, new features', 'Steady, predictable traffic'],
        ['Planning', 'None up front', 'Set the numbers, usually with auto scaling'],
        ['If you exceed it', 'Scales up, though a sudden huge spike can still be throttled', 'Requests are **throttled** (rejected; the SDK retries)']
      ] },

    { kind: 'pitfall', title: 'Items have a size limit',
      body: `A single item can be at most **400 KB**, and that counts attribute **names** as well as values. Long names like \`customerShippingAddressLine1\` on millions of items quietly add up.

        So do not store PDFs, images or ever-growing lists inside an item. The usual pattern:

        - put the big thing in **S3** (previous module)
        - store its S3 key in the item: \`"letterKey": "letters/42/2024-01-05.pdf"\`

        An attribute that grows forever, like a list of every login, is the other classic trap. It will hit the limit one day, and every write before that gets slower and costlier because the whole item is rewritten.` },

    { kind: 'tip', title: 'What to search for',
      body: `When a DynamoDB ticket confuses you, these searches get you unstuck fast:

        - \`dynamodb query vs scan\`
        - \`dynamodb partition key sort key choosing\`
        - \`dynamodb on-demand vs provisioned capacity\`
        - \`dynamodb item size limit store in s3\`
        - \`aws sdk go v2 dynamodb query example\`

        Read the **Amazon DynamoDB Developer Guide**, especially "Core components" and "Working with queries". For the Go API, the \`service/dynamodb\` package docs on pkg.go.dev list every input and output field.` }
  ],

  activities: [
    { type: 'mcq', after: 3, q: 'The `auth-challenges` table has a simple primary key `pk`. Two different challenges are written with the same `pk`. What happens?',
      options: ['The second PutItem replaces the first item completely', 'DynamoDB keeps both and returns them as a list', 'DynamoDB rejects the second write with a duplicate-key error', 'The two items are merged attribute by attribute'],
      answer: 0,
      why: [null, 'Only a composite key (with a sort key) lets many items share a partition key.', 'Not by default. You have to ask for that with a condition (lesson 3).', 'PutItem replaces the whole item; nothing is merged.'],
      explain: 'The primary key is unique, and `PutItem` means "create **or fully replace**". Without a condition, a second write with the same key silently overwrites the first. Lesson 3 shows how to stop that.' },

    { type: 'bucket', after: 4, prompt: 'Which call fits each request best?', buckets: ['GetItem', 'Query', 'Scan'],
      items: [['Fetch challenge `CHALLENGE#7f3c9a`', 0], ['Load user 42’s profile by its key', 0], ['All of customer 42’s orders from March', 1], ['The ten newest messages in conversation 9', 1], ['A one-off export of the whole table for analytics', 2], ['Count every item, once, during a migration', 2]],
      explain: 'Full key known: GetItem. One partition key, maybe a range: Query. Everything, rarely and off the request path: Scan.' },

    { type: 'tf', after: 6, statement: 'Adding a filter expression to a Scan reduces the capacity it consumes, because only matching items are read.', answer: false,
      explain: 'Filters are applied **after** the items are read. You pay for everything the Scan touched; the filter only trims what is returned to you.' },

    { type: 'short', q: 'Which DynamoDB operation reads all items that share one partition key, optionally narrowed by a sort-key range?', accept: ['Query'], hint: 'Not Scan, not GetItem.',
      explain: '`Query` needs an exact partition key and can add a sort-key condition like `begins_with` or `BETWEEN`. It only touches that one partition, so it stays fast.' },

    { type: 'estimate', q: 'Roughly how large can a single DynamoDB item be (in KB)?', answer: 400, unit: 'KB', min: 1, max: 100000, tolerance: 2,
      explain: 'The limit is 400 KB per item, including attribute names. Big files belong in S3, with only their key stored in DynamoDB.' },

    { type: 'spot', prompt: 'This handler runs on every sign-in. Tap the line that will hurt in production.',
      code: { lang: 'go', src: `
        func (r *Repo) FindChallenge(ctx context.Context, id string) (*Challenge, error) {
            out, err := r.db.Scan(ctx, &dynamodb.ScanInput{
                TableName:        aws.String(r.table),
                FilterExpression: aws.String("pk = :pk"),
                ExpressionAttributeValues: map[string]types.AttributeValue{
                    ":pk": &types.AttributeValueMemberS{Value: "CHALLENGE#" + id},
                },
            })
            if err != nil {
                return nil, err
            }
            return firstChallenge(out.Items)
        }` },
      lines: [2, 4],
      explain: 'It **Scans** the whole table and filters afterwards, to find an item whose full key it already knows. It also only looks at the first page, so it can miss the item entirely. `GetItem` with the key does the same job in one cheap read.' },

    { type: 'match', prompt: 'Match the DynamoDB word to its SQL cousin (roughly).',
      pairs: [['Table', 'Table'], ['Item', 'Row'], ['Attribute', 'Column, but optional per item'], ['Primary key', 'Primary key, chosen once and forever'], ['Query', 'SELECT … WHERE on the key only']] },

    { type: 'scenario', title: 'The slow verify endpoint', intro: 'A Slack message from your tech lead: *"`POST /v4/auth/verify` p99 went from 40 ms to 3 s after the user import. Can you take a look?"*',
      meters: { 'latency': 30, 'AWS bill': 70 },
      steps: [
        { text: 'You open the handler. It calls `repo.FindChallenge`, which uses a Scan with a filter on `pk`. What do you suggest?',
          choices: [
            { label: 'Replace it with GetItem on the key it already has', score: 2, effects: { latency: 60, 'AWS bill': 20 }, feedback: 'Exactly. The id is in the request, so the full key is known. One GetItem reads one item no matter how big the table gets.' },
            { label: 'Switch the table to on-demand so it scales', score: 0, effects: { 'AWS bill': -30 }, feedback: 'Now you pay for every Scan on every sign-in, and it is still slow. Capacity mode does not fix a wrong access pattern.' },
            { label: 'Add a cache in front of the Scan', score: 1, effects: { latency: 20, 'AWS bill': -5 }, feedback: 'It hides the symptom for repeat lookups, but each new challenge is a cache miss that still Scans.' }
          ] },
        { text: 'A reviewer asks: "Why did the Scan ever *work* in tests?"',
          choices: [
            { label: 'Test tables are tiny, so one page held everything', score: 2, effects: { latency: 5 }, feedback: 'Right. With a few items, a Scan returns everything in one page. In production, results are paged, so the code also had a hidden bug: it could miss the item.' },
            { label: 'DynamoDB is faster in test accounts', score: 0, effects: {}, feedback: 'Same service, same speed per item. The difference is how many items there are to read.' }
          ] },
        { text: 'Last step. What would stop this happening again?',
          choices: [
            { label: 'A review checklist item: no Scan on a request path without a reason', score: 2, effects: { 'AWS bill': 10 }, feedback: 'Cheap and effective. Many teams also grep for `Scan(` in CI or review and ask for a justification.' },
            { label: 'Ban DynamoDB in favour of PostgreSQL', score: 0, effects: { 'AWS bill': -10 }, feedback: 'A huge migration to fix a one-line mistake. DynamoDB was fine; the call was wrong.' },
            { label: 'Raise the Lambda timeout so it never fails', score: 0, effects: { latency: -20 }, feedback: 'Slower but "working" is not fixed. Users are still waiting three seconds.' }
          ] }
      ],
      outro: 'Rule of thumb: **if you know the key, use GetItem; if you know the partition, use Query; Scan only when you truly want everything.**' },

    { type: 'cloze', text: 'A composite primary key has a {{partition key}}, which decides where the item is stored, and a {{sort key}}, which keeps items in the same partition in order. You read a range of them with {{Query}}.',
      distractors: ['Scan', 'filter key', 'index key'],
      explain: 'The partition key places the item; the sort key orders and distinguishes items that share it. Query reads one partition, optionally a slice of it.' }
  ],

  flashcards: [
    { q: 'What is the difference between a partition key and a sort key?', a: 'The partition key decides which partition stores the item (and must be matched exactly). The sort key orders items within that partition and allows range queries.' },
    { q: 'GetItem vs Query vs Scan?', a: 'GetItem: one item by its full key. Query: items sharing one partition key, optionally a sort-key range. Scan: every item in the table.' },
    { q: 'Does a filter expression make a Scan or Query cheaper?', a: 'No. Items are read (and charged) first; the filter only trims what is returned.' },
    { q: 'What is the maximum size of a DynamoDB item?', a: '400 KB, including attribute names. Store large blobs in S3 and keep the S3 key in the item.' },
    { q: 'On-demand vs provisioned capacity?', a: 'On-demand bills per request with no planning; provisioned bills for a reserved rate of reads and writes and throttles above it.' }
  ],

  glossary: [
    { term: 'Amazon DynamoDB', def: 'A fully managed AWS key-value and document database. You call it through an API (GetItem, Query…) rather than SQL, and it stays fast at any size when you read by key.', like: 'A giant filing cabinet with an instant drawer-finder.', aka: ['DynamoDB', 'DDB', 'Dynamo'] },
    { term: 'Item (DynamoDB)', def: 'One record in a DynamoDB table: a set of attributes that must include the primary key. Like a row, but each item can have different attributes.', like: 'One folder in the cabinet.' },
    { term: 'Partition key (DynamoDB)', def: 'The part of the primary key that DynamoDB hashes to choose where an item lives. Queries must match it exactly.', like: 'The label on the front of a drawer.', aka: ['PK', 'hash key'] },
    { term: 'Sort key (DynamoDB)', def: 'The optional second part of the primary key. Items sharing a partition key are stored in sort-key order, so you can read ranges.', like: 'The tabs on folders inside one drawer, kept in order.', aka: ['SK', 'range key'] },
    { term: 'Query (DynamoDB)', def: 'An operation that reads items with one partition key, optionally narrowed by a condition on the sort key. Results come back sorted.', like: 'Opening one drawer and flipping to a range of folders.' },
    { term: 'Scan (DynamoDB)', def: 'An operation that reads every item in a table or index, page by page. Expensive and slow on big tables; avoid it on request paths.', like: 'Opening every drawer in the building to find red stickers.' },
    { term: 'Capacity mode (DynamoDB)', def: 'How a table is billed and scaled: on-demand (pay per request) or provisioned (reserve a rate of reads and writes, usually with auto scaling).', aka: ['on-demand mode', 'provisioned mode'] },
    { term: 'Throttling (DynamoDB)', def: 'DynamoDB rejecting requests because a table or partition is getting more traffic than it can currently serve. The SDK retries with backoff; persistent throttling needs a design or capacity fix.', like: 'A bouncer letting people in only as fast as the room allows.', aka: ['ProvisionedThroughputExceededException'] }
  ],

  takeaways: [
    'Tables hold **items**; items hold **attributes**; only the **key** is required.',
    'Know the key → **GetItem**. Know the partition → **Query**. Want everything → **Scan** (rarely).',
    'Filters do not make reads cheaper. Design keys so you do not need them.',
    'Items max out at **400 KB**. Big things go to S3.'
  ],

  links: [
    { label: 'AWS documentation (DynamoDB Developer Guide)', url: 'https://docs.aws.amazon.com/' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('ddb-access-patterns', {
  eli5: 'Before you store anything in DynamoDB, you write down every question your app will ask, then shape the keys so each question is answered by one quick lookup.',

  cards: [
    { kind: 'concept', title: 'Questions first, tables second',
      body: `In SQL you learned to model the *things* (users, orders, devices), normalise them, and write whatever queries you need later. Joins and indexes rescue you.

        DynamoDB has no joins and only lets you read efficiently **by key**. So the order flips:

        1. Write down every question the app will ask: the **access patterns**.
        2. Design keys so each question is a GetItem or a Query.
        3. Only then create the table.

        That is why design docs at Juniper Health have a table titled *"Access patterns"* before any key appears. If you skip this step, you find out in production, usually as a Scan.` },

    { kind: 'metaphor', title: 'A supermarket laid out for shoppers',
      body: `A warehouse stores stock by supplier and pallet number: tidy, logical, normalised. A **supermarket** puts pasta next to the sauce and the parmesan, because that is how people *shop*.

        A relational schema is the warehouse: organised by what things *are*. A DynamoDB table is the supermarket: organised by how things are *fetched*. Items that are read together live together, under the same partition key.

        Where the metaphor stops: a supermarket can move the shelves overnight. Changing DynamoDB keys later means rewriting data, so it pays to think hard about the layout first.` },

    { kind: 'example', title: 'An access-pattern table for accounts-auth',
      body: `This is the real first step of a design. One row per question, and the key that answers it:

        | # | Access pattern | Answered by |
        |---|---|---|
        | 1 | Get a challenge by id | GetItem \`pk=CHALLENGE#<id>\` |
        | 2 | Sends to an email in the last 15 min | GetItem \`pk=RATELIMIT#<emailHash>\` |
        | 3 | Get a user’s profile | GetItem \`pk=USER#<id>\`, \`sk=PROFILE\` |
        | 4 | List a user’s devices | Query \`pk=USER#<id>\`, \`sk\` begins with \`DEVICE#\` |
        | 5 | Find a user by email | Query index GSI1 \`gsi1pk=EMAIL#<emailHash>\` |

        Every row is a single, cheap call. No row says "Scan".`,
      note: 'Include rough volumes ("pattern 2 runs on every OTP send") so reviewers can spot hot paths.' },

    { kind: 'concept', title: 'Composite keys: USER#123 and CHALLENGE#abc',
      body: `Those odd-looking strings are **composite keys**: an entity type, a separator (usually \`#\`), then an id.

        - \`USER#123\`: the user with id 123
        - \`CHALLENGE#abc\`: sign-in challenge abc
        - \`RATELIMIT#<emailHash>\`: the send counter for one email address

        Why bother? Several kinds of item can share one table without ids colliding. Keys explain themselves when you read them in the console. And \`begins_with(sk, "DEVICE#")\` can pick out one type of item from a partition.

        Notice \`<emailHash>\`, not the raw email. Keys appear in logs, metrics and error messages, so teams hash personal data before putting it in a key.`,
      note: 'A plain hash of an email can still be guessed by hashing common addresses. A keyed hash (HMAC, from Cryptography Basics) with a secret is stronger.' },

    { kind: 'example', title: 'An item collection: one Query, a whole page',
      body: `All items sharing a partition key form an **item collection**. Here is user 42’s:

        | pk | sk | other attributes |
        |---|---|---|
        | \`USER#42\` | \`PROFILE\` | name, emailHash, createdAt |
        | \`USER#42\` | \`DEVICE#2024-03-01#a1\` | platform, lastSeen |
        | \`USER#42\` | \`DEVICE#2024-05-19#b7\` | platform, lastSeen |

        One Query on \`pk = USER#42\` returns the profile **and** the devices: the "join" is done by where you stored things. Notice the columns are called just \`pk\` and \`sk\`. These generic names are **overloaded**: they hold a profile marker in one item and a device id in another. That is normal, and the prefixes keep it readable.` },

    { kind: 'compare', title: 'One table, or one per entity?',
      body: 'You will hear strong opinions. Experts genuinely disagree, and AWS documents both approaches.',
      cols: ['Single-table design', 'One table per entity'],
      rows: [
        ['Idea', 'Many entity types in one table, related items pre-joined', 'A `users` table, a `challenges` table, and so on'],
        ['Reads together', 'One Query fetches related items', 'Several calls, stitched in code'],
        ['Learning curve', 'Steep; keys look cryptic at first', 'Familiar to anyone from SQL'],
        ['Permissions & TTL', 'One set for everything', 'Per table, which can be simpler to reason about'],
        ['Good when', 'Hot paths need related data in one round trip', 'Entities are rarely read together']
      ] },

    { kind: 'diagram', title: 'A global secondary index: a second set of keys',
      body: 'Pattern 5 asks "find a user by email", but the table is keyed by user id. A **global secondary index** (GSI) is a copy of selected items, keyed differently, that DynamoDB maintains for you.',
      nodes: [
        { id: 'tbl', label: 'Table: pk / sk', icon: '🗄️', x: 1, y: 0, tone: 'accent' },
        { id: 'app', label: 'accounts-auth', icon: '🖥️', x: 0, y: 1 },
        { id: 'gsi', label: 'GSI1: gsi1pk / gsi1sk', icon: '📇', x: 1, y: 2, tone: 'info' },
        { id: 'q', label: 'EMAIL#<emailHash>', x: 2, y: 2, tone: 'muted' }
      ],
      edges: [
        { from: 'app', to: 'tbl', label: 'writes' },
        { from: 'tbl', to: 'gsi', label: 'copied (async)', dashed: true },
        { from: 'app', to: 'gsi', label: 'Query by email' },
        { from: 'gsi', to: 'q', dashed: true }
      ],
      caption: 'You never write to a GSI directly. Items that have a gsi1pk attribute appear in it shortly after each write.' },

    { kind: 'compare', title: 'GSI vs LSI',
      body: 'There are two kinds of secondary index. In practice you will mostly meet GSIs.',
      cols: ['Global (GSI)', 'Local (LSI)'],
      rows: [
        ['Keys', 'Any attribute as partition and sort key', 'Same partition key, different sort key'],
        ['Add later?', 'Yes, any time (it backfills)', 'No: only when the table is created'],
        ['Consistency', 'Eventually consistent reads only', 'Strongly consistent reads available'],
        ['Cost', 'Each write that touches it costs an extra write', 'Also adds write cost, and limits partition size'],
        ['Typical use', 'Look up by email, status, or another id', 'Same user’s items in a different order']
      ] },

    { kind: 'pitfall', title: 'The access pattern nobody listed',
      body: `Six weeks after launch, product asks: *"Can support see every challenge created for a user today?"* Challenges are keyed by \`CHALLENGE#<id>\`, so nothing groups them by user. The tempting fix is a Scan with a filter. Don’t.

        The real fixes:

        - add a GSI (say \`gsi1pk = USER#<id>\`, \`gsi1sk = CHALLENGE#<createdAt>\`), then write those attributes on new items and **backfill** old ones
        - or decide the old ones do not matter (they expire anyway)

        Items without a \`gsi1pk\` simply do not appear in the index. That is a **sparse index**, and it is often exactly what you want.` },

    { kind: 'tip', title: 'What to search for',
      body: `Single-table design has a lot of community writing. Good searches:

        - \`dynamodb access patterns modeling\`
        - \`dynamodb single table design vs multiple tables\`
        - \`dynamodb global secondary index vs local secondary index\`
        - \`dynamodb sparse index\`
        - \`dynamodb item collection\`

        In the **Amazon DynamoDB Developer Guide**, read the "Best practices for designing and architecting" section on partition keys, sort keys and secondary indexes. Then try your own keys in the lab that follows.` }
  ],

  activities: [
    { type: 'order', after: 2, prompt: 'Put the steps of designing a DynamoDB table in order.',
      items: ['List the entities and how they relate', 'Write down every access pattern, with rough volumes', 'Design partition and sort keys for the main patterns', 'Add a GSI for patterns the main keys cannot answer', 'Load sample items and run each pattern as a GetItem or Query'],
      explain: 'You cannot design keys without the questions, and you only reach for indexes once the main keys are doing all they can. Trying every pattern on sample data catches mistakes before production does.' },

    { type: 'cloze', after: 3, text: 'A sign-in challenge with id `abc` is stored under `pk = {{CHALLENGE#abc}}`. To find user 9’s devices, Query `pk = USER#9` where `sk` {{begins_with}} `DEVICE#`.',
      distractors: ['abc#CHALLENGE', 'contains', 'equals', 'CHALLENGE-abc'],
      explain: 'Entity type first, then `#`, then the id. A `begins_with` condition on the sort key picks one type of item out of a partition.' },

    { type: 'tf', after: 7, statement: 'A GSI can be added to a table that already exists and already holds data.', answer: true,
      explain: 'Yes: DynamoDB backfills the new index from existing items. That is how you fix an access pattern nobody listed. (Unlike GSIs, LSIs can only be defined when the table is created.)' },

    { type: 'bucket', prompt: 'How would you answer each access pattern in this design?', buckets: ['GetItem on the table', 'Query on the table', 'Query on a GSI'],
      items: [['Get challenge `CHALLENGE#abc`', 0], ['Get user 42’s profile (`sk = PROFILE`)', 0], ['All of user 42’s devices', 1], ['User 42’s orders from last week', 1], ['Find the user with this email hash', 2], ['All orders with status `FAILED`', 2]],
      explain: 'Full key: GetItem. One partition, maybe a sort-key range: Query the table. A different "lookup by" attribute: Query a GSI keyed on that attribute.' },

    { type: 'ab', q: 'Which partition key is better for the sign-up rate-limit counter?',
      a: { lang: 'text', label: 'Raw email', src: `
        pk = sam.jones@example.com
        sendCount = 2` },
      b: { lang: 'text', label: 'Prefixed hash', src: `
        pk = RATELIMIT#3f9a1c…
        sendCount = 2` },
      answer: 'b',
      explain: 'The prefixed hash says what the item is, cannot collide with other entity types sharing the table, and keeps personal data out of keys that end up in logs and metrics.' },

    { type: 'mcq', q: 'Your team is starting a small new service whose four entities are never read together. A colleague insists on single-table design "because it’s best practice". What is a fair response?',
      options: ['Separate tables are fine here; single-table pays off when related items are read together', 'Single-table is always required, or DynamoDB will throttle the service', 'Separate tables are forbidden, because DynamoDB charges per table created', 'Neither is allowed; use one GSI per entity instead'],
      answer: 0,
      why: [null, 'Throttling depends on traffic per partition, not table count.', 'There is no such rule; pricing is about reads, writes and storage.', 'GSIs sit on top of a table; they do not replace the choice.'],
      explain: 'Single-table design shines when one request needs several related items in one round trip. If nothing is read together, one table per entity is simpler and perfectly respectable.' },

    { type: 'multi', q: 'Which statements about global secondary indexes are true?',
      options: ['You can add one to an existing table', 'Items without the index key attribute are left out of it', 'You write to it directly with PutItem', 'Writes that touch it cost extra', 'It lets you read with strong consistency'],
      answers: [0, 1, 3],
      explain: 'GSIs can be added later and backfill; they are sparse; and DynamoDB pays an extra write to keep them updated. You never write to them yourself, and their reads are eventually consistent.' },

    { type: 'scenario', title: 'Designing the rate-limit table', intro: 'Ticket **AUTH-430**: *"Limit OTP sends to 3 per email per 15 minutes. Return 429 when exceeded. Store state in DynamoDB."* Your tech lead asks you to propose the keys before writing any code.',
      meters: { 'design quality': 50, 'review rounds': 80 },
      steps: [
        { text: 'Where do you start your design doc?',
          choices: [
            { label: 'A table of access patterns: "count sends for an email", "record a send"', score: 2, effects: { 'design quality': 20 }, feedback: 'Exactly the DynamoDB way. Both patterns use one key: the email. That makes the next decision easy.' },
            { label: 'An entity diagram with Email, Send and Window tables', score: 0, effects: { 'review rounds': -20 }, feedback: 'That is warehouse thinking. Three tables means three calls per send and no single key to count against.' },
            { label: 'Jump straight to Go code and see what falls out', score: 0, effects: { 'review rounds': -30 }, feedback: 'Keys are hard to change once data exists. The reviewer sends it back asking for the access patterns.' }
          ] },
        { text: 'Both patterns are "by email". What key do you propose?',
          choices: [
            { label: '`pk = RATELIMIT#<emailHash>`, one item per email', score: 2, effects: { 'design quality': 20 }, feedback: 'One GetItem to read the count, one UpdateItem to bump it. Prefixed and hashed, so it is safe in a shared table and in logs.' },
            { label: '`pk = RATELIMIT`, `sk = <email>#<timestamp>`', score: 0, effects: { 'design quality': -20 }, feedback: 'Every send in the whole company lands in **one** partition. That is a hot partition waiting to happen (lesson 4).' },
            { label: '`pk = <email>`', score: 1, effects: { 'design quality': 5 }, feedback: 'Works, but raw emails in keys leak into logs and could collide with other items in a shared table.' }
          ] },
        { text: 'In review, product adds: "Support want to see how many users hit the limit today." What do you say?',
          choices: [
            { label: 'That is a new access pattern: emit a metric or log line when we return 429', score: 2, effects: { 'design quality': 10, 'review rounds': 10 }, feedback: 'A daily count is an analytics question, not a lookup. A CloudWatch metric answers it without touching the table design.' },
            { label: 'Fine, support can Scan the table', score: 0, effects: { 'design quality': -15 }, feedback: 'A Scan over every rate-limit item, every time support looks. And items expire, so the answer would be wrong anyway.' },
            { label: 'Add a GSI on `lastSendDate`', score: 1, effects: { 'design quality': 0 }, feedback: 'Possible, but every item would land in one partition per day. For a count, a metric is far simpler.' }
          ] }
      ],
      outro: 'Write the access patterns down, and when a new one arrives, ask whether it even belongs in the table.' }
  ],

  flashcards: [
    { q: 'What is the first step in designing a DynamoDB table?', a: 'List every access pattern (each question the app will ask, with rough volumes), then design keys so each one is a GetItem or Query.' },
    { q: 'What does a key like `USER#123` mean?', a: 'A composite key: an entity-type prefix, a separator and an id. It lets many entity types share a table and supports `begins_with` queries.' },
    { q: 'What is an item collection?', a: 'All items that share the same partition key. One Query can return them together, like a pre-joined result.' },
    { q: 'GSI vs LSI in one line each?', a: 'GSI: any attributes as keys, can be added later, eventually consistent. LSI: same partition key, different sort key, only at table creation, strong reads possible.' },
    { q: 'What is a sparse index?', a: 'A secondary index that contains only the items that have its key attribute, so it naturally lists a subset (for example only failed orders).' },
    { q: 'When is one table per entity fine?', a: 'When entities are rarely read together. Single-table design pays off when one request needs several related items in one round trip.' }
  ],

  glossary: [
    { term: 'Key prefix (DynamoDB)', def: 'The entity-type label at the start of a composite key value, such as `USER#` or `CHALLENGE#`. It prevents collisions and lets queries select one type with `begins_with`.', like: 'The coloured label on a folder that says which department it belongs to.', aka: ['entity prefix', 'USER#123', 'CHALLENGE#abc'] },
    { term: 'Item collection', def: 'All items in a table (or LSI) that share one partition key value. A single Query can return the whole collection.', like: 'Everything in one drawer of the filing cabinet.' },
    { term: 'Single-table design', def: 'Storing several entity types in one DynamoDB table with generic key names, so related items can be fetched together in one Query.', like: 'A supermarket aisle that stocks pasta, sauce and cheese side by side.', aka: ['STD'] },
    { term: 'Global secondary index', def: 'A DynamoDB index with its own partition and sort key, kept up to date asynchronously from the table. Can be added at any time; reads are eventually consistent.', like: 'A second filing system that files copies of folders by a different label.', aka: ['GSI'] },
    { term: 'Local secondary index', def: 'A DynamoDB index with the same partition key as the table but a different sort key. Must be defined when the table is created.', like: 'Re-sorting the folders inside a drawer by date instead of by name.', aka: ['LSI'] },
    { term: 'Attribute overloading', def: 'Using generic attribute names such as `pk`, `sk` or `gsi1pk` to hold different kinds of values for different entity types in one table.', like: 'A pigeonhole labelled "box 1" that holds letters for whoever is renting it.', aka: ['overloaded keys', 'generic key names'] },
    { term: 'Sparse index', def: 'A secondary index that only contains items that have its key attribute. Useful for listing a small subset, such as only failed orders.', like: 'A “to do” tray: only papers that need action go in it.' },
    { term: 'Index backfill (DynamoDB)', def: 'Updating existing items so they match a new design, for example writing a new index attribute onto old items.', like: 'Relabelling every old folder after you introduce a new filing scheme.' }
  ],

  takeaways: [
    'Write the **access-pattern table** before any key. Every row should be a GetItem or Query.',
    'Composite keys like `USER#123` and `CHALLENGE#abc` let many entity types share a table.',
    'GSIs answer "look up by something else"; they are eventually consistent and cost extra writes.',
    'Single-table vs table-per-entity is a trade-off, not a commandment.'
  ],

  links: [
    { label: 'AWS documentation', url: 'https://docs.aws.amazon.com/' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('ddb-writes', {
  eli5: 'A conditional write tells DynamoDB "only make this change if the data still looks the way I expect", so two requests arriving at once cannot trample each other.',

  cards: [
    { kind: 'concept', title: 'Two requests, one counter, one bug',
      body: `> **AUTH-447** Verify endpoint: allow at most 5 attempts per challenge. Must be safe under concurrent requests.

        The obvious code reads the challenge, checks \`attempts < 5\`, adds one, and writes it back. Now picture an attacker firing 50 guesses **at the same moment**. Fifty Lambdas each read \`attempts = 4\`, each decide "fine, one more", and each write \`5\`. Fifty guesses got through a limit of five.

        That is a [[race condition]], and a read-then-write in your code cannot fix it: there is always a gap between the read and the write. The fix is to let **DynamoDB** do the check and the change as one step. That is what this lesson is about.` },

    { kind: 'metaphor', title: 'The rule is checked at the till',
      body: `A shop has one last concert ticket. Two people see "1 left" on the website and both click Buy.

        If the check happened in each customer’s browser, both would get a ticket. Instead, the **till** has a rule: *"sell only if stock > 0"*, and the till serves one customer at a time. The first sale passes and stock hits zero; the second customer’s rule fails, and they get a polite "sold out".

        A **condition expression** is that rule, handed to DynamoDB with the write. The check and the change happen together, on the server, for that one item. Nobody can sneak in between.` },

    { kind: 'concept', title: 'Condition expressions',
      body: `\`PutItem\`, \`UpdateItem\` and \`DeleteItem\` all accept a \`ConditionExpression\`. DynamoDB evaluates it against the item **as it currently is**, then:

        - **true**: the write happens
        - **false**: nothing changes, and the call fails with \`ConditionalCheckFailedException\`

        The building blocks:

        | Expression | Means |
        |---|---|
        | \`attribute_not_exists(pk)\` | no item with this key yet |
        | \`attribute_exists(pk)\` | the item must already exist |
        | \`attempts < :max\` | compare with a value you pass |
        | \`#s = :pending\` | a status check (\`#s\` stands in for a name) |

        Combine them with \`AND\`, \`OR\` and \`NOT\`.`,
      note: 'Names like `status` are reserved words in DynamoDB, so expressions use placeholders such as `#s` mapped in `ExpressionAttributeNames`.' },

    { kind: 'code', title: 'Insert if not exists',
      body: 'Create a challenge, but never overwrite one that already exists. Tap the lines.',
      code: { lang: 'go', src: `
        _, err := r.db.PutItem(ctx, &dynamodb.PutItemInput{
            TableName:           aws.String(r.table),
            Item:                item,
            ConditionExpression: aws.String("attribute_not_exists(pk)"),
        })
        var ccf *types.ConditionalCheckFailedException
        if errors.As(err, &ccf) {
            return ErrChallengeExists
        }
        if err != nil {
            return fmt.Errorf("put challenge: %w", err)
        }`,
        notes: {
          4: 'Read it as "**only if no item with this key exists yet**". DynamoDB looks up the item with the same key as `item`; if there is one, it has a `pk`, so the condition fails.',
          6: 'The SDK returns a typed error. `errors.As` (from Interfaces & Errors) checks whether `err` is, or wraps, this type.',
          8: 'Turn the AWS error into **your** domain error. The handler can map it to `409 Conflict`.',
          11: 'Anything else is a real failure: network, throttling, permissions. Wrap it and return it.'
        } } },

    { kind: 'code', title: 'Limiting attempts with one call',
      body: 'Count the attempt and enforce the limit in the same request. No read first.',
      code: { lang: 'go', src: `
        now := strconv.FormatInt(time.Now().Unix(), 10)
        _, err := r.db.UpdateItem(ctx, &dynamodb.UpdateItemInput{
            TableName: aws.String(r.table),
            Key: map[string]types.AttributeValue{
                "pk": &types.AttributeValueMemberS{Value: "CHALLENGE#" + id},
            },
            UpdateExpression: aws.String("ADD attempts :one"),
            ConditionExpression: aws.String(
                "attempts < :max AND expiresAt > :now"),
            ExpressionAttributeValues: map[string]types.AttributeValue{
                ":one": &types.AttributeValueMemberN{Value: "1"},
                ":max": &types.AttributeValueMemberN{Value: "5"},
                ":now": &types.AttributeValueMemberN{Value: now},
            },
        })`,
        notes: {
          7: '`ADD` increments a number atomically on the server. No read, no gap.',
          9: 'Only count the attempt if there are attempts left **and** the challenge has not expired. Otherwise: ConditionalCheckFailed.',
          12: 'Numbers are sent as strings in the low-level API (`N` type). Lesson 5 hides this.'
        } } },

    { kind: 'sequence', title: 'Fifty guesses, five attempts',
      body: 'Two of those fifty requests arrive together when `attempts` is 4.',
      actors: ['Request A', 'Request B', 'DynamoDB'],
      steps: [
        { from: 0, to: 2, label: 'ADD attempts 1 IF attempts < 5', note: 'Request A sends its conditional update.' },
        { from: 1, to: 2, label: 'ADD attempts 1 IF attempts < 5', note: 'Request B sends the same thing a millisecond later.' },
        { at: 2, label: '4 < 5 ✓ → attempts = 5', note: 'DynamoDB applies writes to one item one at a time. A goes first and passes.' },
        { at: 2, label: '5 < 5 ✗', note: 'Now B’s condition is checked against the **new** value, and fails.' },
        { from: 2, to: 0, label: 'OK', dashed: true, note: 'A may go on to check the code.' },
        { from: 2, to: 1, label: 'ConditionalCheckFailedException', dashed: true, note: 'B is refused. The handler returns 429 or a "too many attempts" error.' }
      ] },

    { kind: 'concept', title: 'Atomic counters: ADD and SET',
      body: `Two ways to bump a number on the server:

        - \`ADD sendCount :one\`: adds to the number, and treats a missing attribute as 0.
        - \`SET sendCount = if_not_exists(sendCount, :zero) + :one\`: the same, written with \`SET\`, which lets you mix it with other changes like \`SET lastSentAt = :now\`.

        Both are **atomic**: concurrent increments never get lost. But they are **not idempotent**. If the SDK retries a timed-out \`ADD\` that actually succeeded, you count twice. For a rate limit, one extra count is harmless. For money or stock, use a condition or an idempotency key instead (see [[Idempotency key]]).`,
      note: 'An `UpdateItem` on a key that does not exist creates the item. A condition such as `attribute_exists(pk)` stops that if you need it to.' },

    { kind: 'steps', title: 'Optimistic locking with a version number',
      body: 'For edits made by people (or slow code), use a `version` attribute. This is [[optimistic locking]], done in DynamoDB.',
      steps: [
        { title: 'Read', body: 'GetItem returns the order with `version = 7`.' },
        { title: 'Change in memory', body: 'Your code updates the address. The user takes 40 seconds to click Save.' },
        { title: 'Write with a condition', body: 'UpdateItem with `SET … , version = :8` **and** `ConditionExpression: version = :7`.' },
        { title: 'If it fails', body: 'Someone else saved first and the version is now 8. Re-read and retry (a few times at most), or return `409 Conflict` so the user can review the new data.' }
      ] },

    { kind: 'concept', title: 'Transactions: all or nothing across items',
      body: `A condition protects **one** item. Sometimes you need several to change together. Classic case: emails must be unique, but users are keyed by id.

        \`TransactWriteItems\` sends several writes that succeed or fail **as one**:

        1. Put \`USER#123\` if \`attribute_not_exists(pk)\`
        2. Put \`EMAIL#<emailHash>\` (pointing at user 123) if \`attribute_not_exists(pk)\`

        If that email is already taken, the second condition fails and **neither** item is written. The error is a \`TransactionCanceledException\`, whose cancellation reasons say which item failed.

        Transactions cost more than plain writes and have a cap on items per call (check the current docs). Use them where the invariant matters, not everywhere.` },

    { kind: 'pitfall', title: 'ConditionalCheckFailed is not a 500',
      body: `A failed condition is DynamoDB doing exactly what you asked. It means "your rule said no", not "something broke".

        Common mistakes in code review:

        - letting it bubble up as \`500 Internal Server Error\` and paging someone
        - **retrying** it, which will fail again (or worse, succeed for the wrong reason)
        - logging it at ERROR level, so dashboards fill with expected noise

        Instead, catch it with \`errors.As\` close to the DynamoDB call and translate it into a domain error (\`ErrTooManyAttempts\`, \`ErrAlreadyExists\`, \`ErrVersionConflict\`). The handler maps those to 429, 409 or 400. Practise exactly this in the go-practice exercise **13-conditional-store**.` },

    { kind: 'tip', title: 'What to search for',
      body: `Useful searches when you meet conditional writes in a ticket:

        - \`dynamodb condition expression attribute_not_exists\`
        - \`dynamodb atomic counter update expression ADD\`
        - \`dynamodb optimistic locking version attribute\`
        - \`dynamodb TransactWriteItems unique constraint\`
        - \`aws sdk go v2 ConditionalCheckFailedException errors.As\`

        In the **Amazon DynamoDB Developer Guide**, read "Condition expressions", "Update expressions" and "Managing complex workflows with DynamoDB transactions". The \`service/dynamodb/types\` package on pkg.go.dev lists every error type.` }
  ],

  activities: [
    { type: 'tf', after: 0, statement: 'Reading an item, checking a limit in Go, then writing it back is safe as long as the Go code is fast enough.', answer: false,
      explain: 'Speed only shrinks the gap; it never removes it. Two requests can both read before either writes. The check has to happen inside the write, on the server.' },

    { type: 'cloze', after: 3, code: true, text: `ConditionExpression: aws.String("{{attribute_not_exists}}(pk)"),`,
      distractors: ['attribute_exists', 'begins_with', 'size', 'contains'],
      explain: '`attribute_not_exists(pk)` means "no item with this key exists yet", which turns PutItem from "create or replace" into "create only".' },

    { type: 'mcq', after: 6, q: 'A rate-limit item has no `attempts` attribute yet. You run `UpdateItem` with `ConditionExpression: attempts < :max`. What happens?',
      options: ['The condition fails, because a missing attribute is not less than anything', 'The condition passes, because a missing number counts as zero', 'DynamoDB adds `attempts = 0` first, then checks', 'The call is rejected as invalid syntax'],
      answer: 0,
      why: [null, 'ADD treats a missing number as 0, but a comparison does not.', 'DynamoDB never invents attributes to satisfy a condition.', 'The syntax is fine; it simply evaluates to false.'],
      explain: 'A comparison against an attribute that does not exist is false. Either create the item with `attempts = 0`, or write `attribute_not_exists(attempts) OR attempts < :max`.' },

    { type: 'ab', q: 'AUTH-447 says "max 5 attempts, safe under concurrency". Which implementation meets it?',
      a: { lang: 'go', label: 'Read, check, write', src: `
        c, err := repo.Get(ctx, id)
        if err != nil {
            return err
        }
        if c.Attempts >= 5 {
            return ErrTooManyAttempts
        }
        c.Attempts++
        return repo.Put(ctx, c)` },
      b: { lang: 'go', label: 'Conditional update', src: `
        err := repo.IncrementAttempts(ctx, id, 5)
        // UpdateItem:
        //   ADD attempts :one
        //   IF attempts < :max
        if errors.Is(err, ErrConditionFailed) {
            return ErrTooManyAttempts
        }
        return err` },
      answer: 'b',
      explain: 'The conditional update does the check and the increment as one server-side step, so concurrent requests cannot all slip past. Reading, checking and writing leaves a gap that fifty parallel requests will find.' },

    { type: 'order', prompt: 'Put the optimistic-locking flow in order.',
      items: ['GetItem returns the record with version 7', 'Change the fields in memory', 'UpdateItem setting version to 8, on condition version = 7', 'Condition fails because someone else saved first', 'Re-read the record and decide: retry or return 409'],
      explain: 'The version number is the "has anyone else changed this?" check. If it moved, you lost the race, so you re-read rather than overwrite their change.' },

    { type: 'bucket', prompt: 'Your DynamoDB call failed. What should the code do with each error?', buckets: ['Map to a 4xx for the client', 'Let the SDK retry, then fail as 5xx', 'A bug: fix the code'],
      items: [['ConditionalCheckFailedException on "max attempts"', 0], ['ConditionalCheckFailedException on "email already taken"', 0], ['TransactionCanceledException because the email item exists', 0], ['ProvisionedThroughputExceededException', 1], ['A network timeout', 1], ['ValidationException: invalid UpdateExpression', 2], ['AccessDeniedException in production after a deploy', 2]],
      explain: 'Failed conditions are expected business outcomes. Throttling and timeouts are transient. Validation and permission errors are mistakes in code or config: retrying will not help.' },

    { type: 'short', q: 'Which exception type does the AWS SDK return when a DynamoDB condition expression evaluates to false? (Leave off the word "Exception".)', accept: ['ConditionalCheckFailed'], hint: 'Three words run together, starting with "Conditional".',
      explain: 'In Go it is `*types.ConditionalCheckFailedException` from `service/dynamodb/types`. Catch it with `errors.As`.' },

    { type: 'spot', prompt: 'This sign-up code must never create two accounts for one email. Tap the line that breaks that promise.',
      code: { lang: 'go', src: `
        func (s *Service) SignUp(ctx context.Context, email string) error {
            h := s.hashEmail(email)
            existing, err := s.repo.FindByEmailHash(ctx, h) // GSI query
            if err != nil {
                return err
            }
            if existing != nil {
                return ErrEmailTaken
            }
            return s.repo.CreateUser(ctx, newUser(h))
        }` },
      lines: [3],
      explain: 'Checking a GSI first is a read-then-write race, and GSIs are eventually consistent, so a just-created user may not even be visible yet. Use a transaction that also puts `EMAIL#<hash>` with `attribute_not_exists(pk)`.' },

    { type: 'scenario', title: 'The brute-force alert', intro: 'Friday, 16:40. Security pings the team channel: *"One IP made 3,000 verify attempts on a single challenge in 10 seconds. How many got checked against the code?"* You are on call.',
      meters: { 'security': 40, 'team trust': 70 },
      steps: [
        { text: 'You find the verify handler does `Get`, checks `Attempts < 5`, then `Put`. What do you tell security?',
          choices: [
            { label: 'Possibly far more than 5: the check races. I’ll fix it now and share logs', score: 2, effects: { 'team trust': 15 }, feedback: 'Honest and useful. Concurrent requests could all read a low count before any write landed.' },
            { label: 'Exactly 5. The code checks the limit', score: 0, effects: { 'team trust': -30, security: -10 }, feedback: 'The logs will say otherwise. Confidently wrong answers in an incident cost more than "I don’t know yet".' }
          ] },
        { text: 'What is the fix?',
          choices: [
            { label: 'One UpdateItem: `ADD attempts :one` with condition `attempts < :max AND expiresAt > :now`', score: 2, effects: { security: 40 }, feedback: 'The limit and the expiry are enforced by DynamoDB itself, so no number of parallel requests can exceed it.' },
            { label: 'Wrap the Go code in a `sync.Mutex`', score: 0, effects: { security: 5 }, feedback: 'A mutex only protects one process. Each Lambda instance has its own, so fifty instances still race.' },
            { label: 'Add optimistic locking with a version number', score: 1, effects: { security: 25 }, feedback: 'It would work, but each attempt needs a read first, and losers must retry. A conditional counter is simpler for this.' }
          ] },
        { text: 'The fix is in review. A colleague asks how the handler should respond when the condition fails.',
          choices: [
            { label: 'Map it to `ErrTooManyAttempts` and return 429, logged at INFO', score: 2, effects: { 'team trust': 15 }, feedback: 'An expected outcome, a clear status code, and no false alarms on the error dashboard.' },
            { label: 'Return 500 so we notice', score: 0, effects: { 'team trust': -15 }, feedback: 'Now every attacker’s sixth guess pages the on-call engineer. Monitor the rate of 429s with a metric instead.' },
            { label: 'Retry the update three times', score: 0, effects: { security: -10 }, feedback: 'The condition will fail every time, and you have tripled the load an attacker can cause.' }
          ] }
      ],
      outro: 'When correctness matters under concurrency, **push the rule into the write**, and treat a failed condition as an answer, not an error.' }
  ],

  flashcards: [
    { q: 'What does `attribute_not_exists(pk)` do on a PutItem?', a: 'Makes it create-only: the write succeeds only if no item with that key exists yet.' },
    { q: 'How do you cap attempts safely in DynamoDB?', a: 'One UpdateItem: `ADD attempts :one` with a condition like `attempts < :max`. The check and increment happen atomically on the server.' },
    { q: 'How does optimistic locking work in DynamoDB?', a: 'Keep a version number. Update with `SET version = :new` and the condition `version = :old`; if it fails, someone else changed it first.' },
    { q: 'Are atomic counters (ADD) idempotent?', a: 'No. A retried increment counts twice. Fine for rough counts; use conditions or idempotency keys for money.' },
    { q: 'What should code do with ConditionalCheckFailedException?', a: 'Catch it with errors.As near the call, map it to a domain error, and return a 4xx. Do not retry it or report it as a 500.' },
    { q: 'When do you need TransactWriteItems?', a: 'When several items must change all-or-nothing, such as a user item plus a unique-email marker item.' }
  ],

  glossary: [
    { term: 'Condition expression', def: 'A rule sent with a DynamoDB write that must be true of the current item for the write to happen, such as `attribute_not_exists(pk)` or `attempts < :max`.', like: 'The till’s rule: only sell if stock is above zero.', aka: ['ConditionExpression', 'conditional write', 'conditional update'] },
    { term: 'ConditionalCheckFailedException', def: 'The error DynamoDB returns when a condition expression is false. Nothing was written. It is an expected outcome, usually mapped to a 4xx.', aka: ['ConditionalCheckFailed', 'CCF'] },
    { term: 'Insert-if-not-exists', def: 'A create-only write: PutItem with `attribute_not_exists(pk)`, so an existing item is never overwritten.', like: 'Booking a seat that is only yours if nobody else has it.', aka: ['put-if-absent', 'create-only write'] },
    { term: 'Atomic counter', def: 'A number incremented on the server with `ADD` or `SET x = x + :n`, so concurrent increments are never lost. Not idempotent if retried.', like: 'A clicker at a club door: every click counts, even from two hands.' },
    { term: 'Update expression', def: 'The part of UpdateItem that says what to change, using clauses such as `SET`, `ADD`, `REMOVE` and `DELETE`.', aka: ['UpdateExpression'] },
    { term: 'Version attribute', def: 'A number stored on an item and checked in a condition on every update, so a stale write is rejected. The DynamoDB form of optimistic locking.', like: 'Revision numbers on a shared document.', aka: ['version number'] },
    { term: 'DynamoDB transaction', def: 'A group of reads or writes (TransactWriteItems, TransactGetItems) that succeed or fail together, each with its own conditions.', like: 'A house sale where the keys and the money swap hands at the same moment, or not at all.', aka: ['TransactWriteItems', 'TransactionCanceledException'] },
    { term: 'Read-modify-write race', def: 'A bug where code reads a value, changes it in memory and writes it back, so concurrent requests overwrite or bypass each other. Fixed by conditional writes or atomic updates.', like: 'Two people editing a printed list; the last one to hand it in wins.', aka: ['read-check-write race'] },
  ],

  takeaways: [
    'Read-check-write in code races. Put the rule in a **condition expression**.',
    '`attribute_not_exists(pk)` = create only. `attempts < :max` + `ADD` = safe attempt limits.',
    'Version numbers give you optimistic locking; transactions give you all-or-nothing.',
    'ConditionalCheckFailed is an **answer**: map it to a domain error and a 4xx.'
  ],

  links: [
    { label: 'AWS documentation', url: 'https://docs.aws.amazon.com/' },
    { label: 'Go errors package (errors.As)', url: 'https://pkg.go.dev/errors' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('ddb-ttl-streams', {
  eli5: 'DynamoDB can throw away old items for you after a time you choose, and it can tell other code every time an item changes, but the clean-up is lazy, so your code must still check the time.',

  cards: [
    { kind: 'concept', title: 'A bug report about a 25-minute-old code',
      body: `Two tickets, a month apart:

        > **AUTH-455** Challenges expire after 10 minutes. Use DynamoDB TTL so we stop storing dead challenges.

        > **AUTH-501 (bug)** A tester verified a sign-in code 25 minutes after it was sent. Expected: "code expired".

        The developer on AUTH-455 enabled TTL and deleted the expiry check from the Go code, reasoning "DynamoDB removes expired items, so if we find it, it’s valid". That sounds sensible, and it is wrong. **TTL** (time to live) is a cleaning service, not a security guard. This lesson explains why, then looks at the other "data does work for you" feature: **Streams**.` },

    { kind: 'metaphor', title: 'The office fridge clean-up',
      body: `The office fridge has a rule: write a use-by date on your food. The cleaner comes round **sometime this week** and bins anything past its date.

        That keeps the fridge from filling up forever, and nobody has to remember to throw things away. But between the use-by date and the cleaner’s visit, the out-of-date yoghurt is **still on the shelf**. If you grab it without reading the label, that is on you.

        DynamoDB TTL is the cleaner. It deletes expired items eventually, for free. Your code is the person reading the label: it must still check \`expiresAt\` before trusting an item.` },

    { kind: 'concept', title: 'How TTL works',
      body: `You switch TTL on per table and name one attribute, say \`expiresAt\`. Then:

        - The value must be a **Number** holding a Unix timestamp in **seconds** (epoch seconds).
        - A background process finds items whose time has passed and deletes them. The docs promise "within a few days", not seconds.
        - TTL deletes **do not cost** write capacity.
        - Items without the attribute, or with a string in it, never expire.
        - Until it is deleted, an expired item is still returned by GetItem, Query and Scan.

        So TTL is for **tidying up storage**. Expiry as a business rule (codes, sessions, holds) still belongs in your code.` },

    { kind: 'code', title: 'Write the expiry, and still check it',
      body: 'Set the TTL attribute on create, and treat an expired item as missing on read.',
      code: { lang: 'go', src: `
        const challengeTTL = 10 * time.Minute

        func newChallenge(id string, now time.Time) Challenge {
            return Challenge{
                PK:        "CHALLENGE#" + id,
                ExpiresAt: now.Add(challengeTTL).Unix(),
            }
        }

        func (s *Service) load(ctx context.Context, id string) (*Challenge, error) {
            c, err := s.repo.Get(ctx, id)
            if err != nil {
                return nil, err
            }
            if c == nil || s.now().Unix() >= c.ExpiresAt {
                return nil, ErrChallengeExpired
            }
            return c, nil
        }`,
        notes: {
          6: '`.Unix()` gives **seconds**. Exactly what TTL expects.',
          15: 'The line AUTH-455 deleted. An item that TTL has not got round to yet must still be rejected.',
          10: '`s.now` is an injected clock (from Testing in Go), so tests can jump past the expiry without sleeping.'
        } } },

    { kind: 'pitfall', title: 'Milliseconds: the item that never expires',
      body: `\`time.Now().UnixMilli()\` returns a number a thousand times bigger than \`Unix()\`. DynamoDB reads it as **seconds**, so it thinks your ten-minute challenge expires tens of thousands of years from now. Nothing errors. The table just grows forever, and the bill with it.

        The same trap appears when a JavaScript service (whose \`Date.now()\` is in milliseconds) writes to a table your Go code also uses.

        How to catch it: look at a real item in the console. Epoch seconds for today are a **10-digit** number; milliseconds are 13 digits. Many teams name the field \`expiresAtEpochSec\` or similar so nobody has to guess.` },

    { kind: 'concept', title: 'DynamoDB Streams: a change log you can subscribe to',
      body: `Turn on **Streams** for a table and DynamoDB records every item-level change as a **stream record**:

        - \`INSERT\`: a new item appeared
        - \`MODIFY\`: an existing item changed
        - \`REMOVE\`: an item was deleted, **including TTL deletes**

        Records for the same item arrive in the order the changes happened, and the stream keeps them for 24 hours. You choose how much each record carries (the **stream view type**): only the keys, the new item, the old item, or both old and new.

        Think of it as the table’s diary. Other code can read it and react, without the writer knowing or waiting.`,
      note: 'Failed conditional writes change nothing, so they produce no stream record.' },

    { kind: 'diagram', title: 'A Lambda trigger on a stream',
      body: 'The commonest setup: a Lambda function triggered by the stream. Here, a new user item causes a welcome email, without slowing down sign-up.',
      nodes: [
        { id: 'api', label: 'accounts-auth', icon: '🖥️', x: 1, y: 0 },
        { id: 'tbl', label: 'users table', icon: '🗄️', x: 1, y: 1, tone: 'accent' },
        { id: 'st', label: 'DynamoDB Stream', icon: '📜', x: 1, y: 2, tone: 'info' },
        { id: 'fn', label: 'welcome-email Lambda', icon: 'λ', x: 1, y: 3 },
        { id: 'ses', label: 'notifications', icon: '✉️', x: 2, y: 3, tone: 'muted' },
        { id: 'dlq', label: 'on-failure queue', icon: '📥', x: 0, y: 3, tone: 'warn' }
      ],
      edges: [
        { from: 'api', to: 'tbl', label: 'PutItem USER#…' },
        { from: 'tbl', to: 'st', label: 'INSERT record', dashed: true },
        { from: 'st', to: 'fn', label: 'batches' },
        { from: 'fn', to: 'ses', label: 'send email' },
        { from: 'fn', to: 'dlq', label: 'gave up', dashed: true }
      ],
      caption: 'Other common uses: keeping a search index in sync, writing an audit log, cleaning up after TTL deletes.' },

    { kind: 'code', title: 'The trigger in Go',
      body: 'Using the `aws-lambda-go` events package. Tap the lines.',
      code: { lang: 'go', src: `
        func handle(ctx context.Context, e events.DynamoDBEvent) error {
            for _, r := range e.Records {
                if r.EventName != "INSERT" {
                    continue
                }
                pk := r.Change.NewImage["pk"].String()
                if !strings.HasPrefix(pk, "USER#") {
                    continue
                }
                if err := sendWelcome(ctx, pk); err != nil {
                    return err
                }
            }
            return nil
        }`,
        notes: {
          3: 'You receive every change. Ignore the ones you do not care about.',
          6: '`NewImage` exists only if the stream view type includes new images.',
          7: 'In single-table design, the prefix tells you what kind of item changed.',
          11: 'Returning an error makes Lambda retry the **whole batch**. Records may be processed more than once, so `sendWelcome` must be idempotent.'
        } } },

    { kind: 'pitfall', title: 'Hot partitions',
      body: `Each partition can only serve so many reads and writes per second. A table can have plenty of capacity in total and still be **throttled**, because most traffic hits one partition key: a [[hot key]].

        Classic culprits:

        - \`pk = RATELIMIT\` with the email in the sort key: every send in the company on one key
        - a GSI keyed on \`status\`, where nearly everything is \`PENDING\`
        - a key of today’s date, so all of today’s writes pile up together

        Fixes: choose high-cardinality keys (one per user, email or challenge), or **shard** a hot key by adding a suffix (\`#0\` to \`#9\`) and reading all ten. Caching helps hot reads.` },

    { kind: 'compare', title: 'Where the DynamoDB bill comes from',
      body: 'Costs follow what you do, so design choices show up on the invoice. Exact prices vary by region and change; check the pricing page.',
      cols: ['Grows with', 'Keep it down by'],
      rows: [
        ['Reads and writes', 'Item size and request count', 'Small items; GetItem/Query, not Scan'],
        ['Strongly consistent reads', 'Cost more than eventually consistent ones', 'Use them only where you need them'],
        ['Secondary indexes', 'An extra write and storage per index', 'Project only the attributes you need'],
        ['Storage', 'Every item you keep', 'TTL for data with a shelf life'],
        ['Transactions', 'Cost more than plain writes', 'Use them only for real invariants']
      ] },

    { kind: 'tip', title: 'What to search for',
      body: `When TTL or Streams show up in a ticket:

        - \`dynamodb ttl not deleting items\`
        - \`dynamodb ttl epoch seconds milliseconds\`
        - \`dynamodb streams lambda trigger go\`
        - \`dynamodb streams stream view type NEW_AND_OLD_IMAGES\`
        - \`dynamodb hot partition throttling\`

        In the **Amazon DynamoDB Developer Guide**, read "Time to Live (TTL)" and "Change data capture for DynamoDB Streams". For triggers, the **AWS Lambda Developer Guide** page on using Lambda with DynamoDB covers batching, retries and failure destinations.` }
  ],

  activities: [
    { type: 'tf', after: 2, statement: 'Even with TTL enabled, GetItem can return an item whose `expiresAt` time has already passed.', answer: true,
      explain: 'TTL deletes expired items eventually, within days rather than seconds. Until then they are still returned, so your code must compare `expiresAt` with the current time.' },

    { type: 'spot', after: 4, prompt: 'Challenges in this table never seem to expire. Tap the cause.',
      code: { lang: 'go', src: `
        func newChallenge(id, code string, now time.Time) Challenge {
            return Challenge{
                PK:        "CHALLENGE#" + id,
                CodeHash:  hashCode(code),
                Attempts:  0,
                ExpiresAt: now.Add(10 * time.Minute).UnixMilli(),
            }
        }` },
      lines: [6],
      explain: '`UnixMilli()` gives milliseconds; TTL expects **seconds**. DynamoDB reads the value as a date tens of thousands of years away, so the item is never deleted. Use `.Unix()`.' },

    { type: 'estimate', q: 'If you store `UnixMilli()` in a TTL attribute today, roughly how many years in the future does DynamoDB think the item expires?', answer: 56000, unit: 'years', min: 1, max: 100000000, tolerance: 4,
      explain: 'Today’s epoch time in milliseconds is about 1.7 trillion. Read as seconds, that is around 55,000 years from 1970. In practice: never.' },

    { type: 'bucket', after: 6, prompt: 'Which stream record (if any) does each action produce?', buckets: ['INSERT', 'MODIFY', 'REMOVE', 'No record'],
      items: [['PutItem for a brand-new user', 0], ['UpdateItem that bumps `attempts`', 1], ['PutItem replacing an existing item', 1], ['TTL deletes an expired challenge', 2], ['DeleteItem on a device', 2], ['A conditional write that failed', 3], ['A GetItem', 3]],
      explain: 'Only successful changes are recorded. Replacing an item is a MODIFY, and TTL deletions arrive as REMOVE records, which lets you react to expiry.' },

    { type: 'cloze', text: 'To see both the before and after version of each changed item, set the stream view type to {{NEW_AND_OLD_IMAGES}}. If the trigger function returns an error, Lambda {{retries the batch}}, so the handler must be {{idempotent}}.',
      distractors: ['KEYS_ONLY', 'skips the batch', 'deletes the record', 'synchronous'],
      explain: 'Retries mean the same record can be processed twice, so a welcome email or audit write must be safe to repeat.' },

    { type: 'mcq', q: 'The `orders` table has plenty of capacity, yet writes are throttled every evening. Its GSI is keyed on `status`, and most orders are `PENDING` for a while. What is the most likely cause?',
      options: ['A hot partition on the GSI: most writes share one status value', 'The table is in on-demand mode, which cannot scale', 'TTL deletes are using up the write capacity', 'Too many attributes in each item'],
      answer: 0,
      why: [null, 'On-demand scales with traffic; the problem is concentration on one key.', 'TTL deletes are free and do not use write capacity.', 'Attribute count affects size, not where traffic lands.'],
      explain: 'Every write that touches the GSI goes to the partition for `PENDING`. One key value soaking up the traffic is a hot partition. A sparse or sharded index key fixes it.' },

    { type: 'order', prompt: 'Put the life of a challenge item in order.',
      items: ['PutItem with `expiresAt` = now + 600 seconds', 'Verify requests check `expiresAt` in code', 'The ten minutes pass; reads now reject it as expired', 'TTL deletes it sometime later, at no write cost', 'A REMOVE record appears on the stream'],
      explain: 'The code enforces the expiry at exactly ten minutes; TTL tidies up whenever it gets round to it, and the stream tells anyone who cares.' },

    { type: 'scenario', title: 'Two tickets, one table', intro: 'You pick up **AUTH-501**: a code was accepted 25 minutes after it was sent. The `auth-challenges` table has TTL enabled.',
      meters: { 'security': 50, 'AWS bill': 60 },
      steps: [
        { text: 'You find an expired challenge still in the table. What is your first explanation?',
          choices: [
            { label: 'TTL deletes lazily, and the code no longer checks `expiresAt`', score: 2, effects: { security: 10 }, feedback: 'That is it. The fridge cleaner had not been round yet, and nobody read the label.' },
            { label: 'TTL is broken; raise an AWS support case', score: 0, effects: { security: -10 }, feedback: 'TTL is behaving as documented. Support will point you at the docs while the bug stays live.' },
            { label: 'Someone set TTL too long in the console', score: 0, effects: {}, feedback: 'The console only names the attribute. The time comes from each item’s own value.' }
          ] },
        { text: 'While checking items you notice some `expiresAt` values have 13 digits. What does that tell you?',
          choices: [
            { label: 'Some writer uses milliseconds, so those items never expire', score: 2, effects: { 'AWS bill': 25 }, feedback: 'Good eye. You find a backfill script that used milliseconds. Fix it, and fix the existing items.' },
            { label: 'Nothing; DynamoDB handles both', score: 0, effects: { 'AWS bill': -20 }, feedback: 'It does not. Those items will sit there for ever, quietly costing storage.' }
          ] },
        { text: 'Product also wants a "your sign-in code expired" analytics event. Where should it come from?',
          choices: [
            { label: 'A stream-triggered Lambda reacting to REMOVE records from TTL', score: 1, effects: { 'AWS bill': -5 }, feedback: 'Possible, but TTL can be days late, so the timing would be misleading.' },
            { label: 'Emit it in the verify handler when it rejects an expired code', score: 2, effects: { security: 5 }, feedback: 'Accurate and immediate, and it measures what users actually experience.' },
            { label: 'A nightly Scan for expired items', score: 0, effects: { 'AWS bill': -20 }, feedback: 'A full Scan every night to count things that TTL may already have deleted.' }
          ] }
      ],
      outro: 'TTL saves storage. **Expiry rules live in code.** And always check whether a timestamp is seconds or milliseconds.' }
  ],

  flashcards: [
    { q: 'What format must a DynamoDB TTL attribute be in?', a: 'A Number holding a Unix timestamp in seconds (epoch seconds). Strings or milliseconds will not expire as intended.' },
    { q: 'Why must code still check expiry when TTL is enabled?', a: 'TTL deletes items eventually (within days), so expired items can still be read until then.' },
    { q: 'What is a DynamoDB Stream?', a: 'An ordered, time-limited log of item-level changes (INSERT, MODIFY, REMOVE) that other code, usually a Lambda function, can react to.' },
    { q: 'Why must a stream-triggered Lambda be idempotent?', a: 'On error the batch is retried, so records can be processed more than once.' },
    { q: 'What is a hot partition and how do you avoid it?', a: 'One partition key getting most of the traffic, causing throttling. Use high-cardinality keys or shard hot keys with a suffix.' }
  ],

  glossary: [
    { term: 'Time to Live (DynamoDB)', def: 'A table setting that names an attribute holding an expiry time in epoch seconds. DynamoDB deletes items after that time, eventually and at no write cost.', like: 'The office fridge cleaner who bins out-of-date food, some time this week.', aka: ['DynamoDB TTL', 'TTL attribute'] },
    { term: 'Epoch seconds', def: 'A point in time written as the number of seconds since 1 January 1970 UTC. Today it is a 10-digit number; milliseconds give 13 digits.', aka: ['Unix timestamp', 'Unix time', 'epoch time'] },
    { term: 'DynamoDB Streams', def: 'An optional, time-ordered log of every item change in a table, kept for 24 hours, that consumers such as Lambda functions can read.', like: 'A diary the table keeps of everything that happened to it.' },
    { term: 'Stream record', def: 'One entry on a DynamoDB Stream describing a single change: the event name (INSERT, MODIFY, REMOVE), the keys and, optionally, the old and new item.' },
    { term: 'Stream view type', def: 'The setting that decides what each stream record carries: KEYS_ONLY, NEW_IMAGE, OLD_IMAGE or NEW_AND_OLD_IMAGES.', aka: ['StreamViewType'] },
    { term: 'Lambda trigger (DynamoDB)', def: 'A Lambda function wired to a DynamoDB Stream that AWS invokes with batches of stream records. On error the batch is retried.', like: 'A doorbell wired to the diary: every new entry rings it.', aka: ['stream trigger', 'event source mapping'] },
    { term: 'Hot partition', def: 'A DynamoDB partition receiving far more traffic than others because many requests share one key value, which leads to throttling.', like: 'One checkout open in a busy supermarket.', aka: ['hot partition key'] },
    { term: 'Write sharding', def: 'Spreading a hot key across several keys by adding a suffix (such as `#0` to `#9`), then reading all the shards when you need the total.', like: 'Opening extra tills and splitting the queue.' }
  ],

  takeaways: [
    'TTL tidies storage **eventually**. Expiry rules still belong in your code.',
    'TTL values are **epoch seconds**: 10 digits, not 13.',
    'Streams record every change; Lambda triggers retry, so make handlers **idempotent**.',
    'Spread traffic across many key values, or a hot partition will throttle you.'
  ],

  links: [
    { label: 'AWS documentation', url: 'https://docs.aws.amazon.com/' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('ddb-go', {
  eli5: 'In Go you turn your structs into DynamoDB items with one function call, build expressions with helpers instead of strings, and hide it all behind an interface so tests can use a simple in-memory stand-in.',

  cards: [
    { kind: 'concept', title: 'Too much ceremony, too hard to test',
      body: `> **ORD-212** Add a \`ChallengeStore\` for accounts-auth backed by DynamoDB. Handlers must be unit-testable without AWS.

        Look back at the code in this module: \`map[string]types.AttributeValue\`, \`AttributeValueMemberN{Value: "5"}\`, numbers as strings, expression strings with \`:placeholders\` you must keep in sync by hand. It works, but it is noisy and easy to get wrong.

        Real Go codebases tidy this up in three ways:

        1. **Marshalling**: struct in, item out, with \`dynamodbav\` struct tags.
        2. The **expression builder** instead of hand-written strings.
        3. A **repository interface**, so handlers never touch the SDK and tests can swap in a fake.` },

    { kind: 'metaphor', title: 'A front desk and a rehearsal stand-in',
      body: `A hotel guest asks the **front desk** for a late checkout. They never see the booking system, the spreadsheets or the phone calls behind the scenes. If the hotel changes booking software, guests do not notice.

        A **repository** is that front desk for your data. Handlers ask \`store.Get(ctx, id)\`; only the repository knows it is DynamoDB underneath.

        And because the desk has a clear script, a **stand-in** can play the role in rehearsals. In tests, an in-memory **fake** answers the same questions from a Go map, so tests run in milliseconds with no AWS account. The catch: the stand-in must follow the same script, including saying "no" when the real one would.` },

    { kind: 'code', title: 'Struct tags and MarshalMap',
      body: 'The `attributevalue` package (in `feature/dynamodb/attributevalue`) converts between Go structs and DynamoDB items.',
      code: { lang: 'go', src: `
        type Challenge struct {
            PK        string \`dynamodbav:"pk"\`
            EmailHash string \`dynamodbav:"emailHash"\`
            CodeHash  string \`dynamodbav:"codeHash"\`
            Attempts  int    \`dynamodbav:"attempts"\`
            ExpiresAt int64  \`dynamodbav:"expiresAt"\`
            Channel   string \`dynamodbav:"channel,omitempty"\`
            RawCode   string \`dynamodbav:"-"\`
        }

        item, err := attributevalue.MarshalMap(c)
        if err != nil {
            return fmt.Errorf("marshal challenge: %w", err)
        }
        // item is map[string]types.AttributeValue, ready for PutItem`,
        notes: {
          2: 'The tag is `dynamodbav` (DynamoDB attribute value), and it names the attribute in the table. Without it, the Go field name is used.',
          5: 'Go `int` becomes a DynamoDB Number. No more `strconv`.',
          7: '`omitempty` leaves the attribute out when the field is empty. Important for **sparse indexes**: an empty string would still put the item in the index.',
          8: '`-` means **never stored**. The raw code lives in memory just long enough to send the email.',
          11: '`MarshalMap` does the whole struct. `UnmarshalMap` goes the other way; `UnmarshalListOfMaps` handles Query results.'
        } } },

    { kind: 'code', title: 'Reading an item back',
      body: 'A missing item is not an error in DynamoDB. Your repository decides what "not found" means.',
      code: { lang: 'go', src: `
        func (s *DynamoStore) Get(ctx context.Context, id string) (*Challenge, error) {
            out, err := s.db.GetItem(ctx, &dynamodb.GetItemInput{
                TableName: aws.String(s.table),
                Key: map[string]types.AttributeValue{
                    "pk": &types.AttributeValueMemberS{Value: "CHALLENGE#" + id},
                },
            })
            if err != nil {
                return nil, fmt.Errorf("get challenge: %w", err)
            }
            if out.Item == nil {
                return nil, ErrNotFound
            }
            var c Challenge
            if err := attributevalue.UnmarshalMap(out.Item, &c); err != nil {
                return nil, fmt.Errorf("unmarshal challenge: %w", err)
            }
            return &c, nil
        }`,
        notes: {
          9: 'Wrap with `%w` so callers can still use `errors.Is` / `errors.As`, and logs show where it failed.',
          11: 'GetItem succeeds with **no item** when the key does not exist. Forgetting this check gives you a zero-value `Challenge` that looks real.',
          12: 'A sentinel error the handler can map to 404, or to "code expired".'
        } } },

    { kind: 'code', title: 'The expression builder',
      body: 'The `expression` package (in `feature/dynamodb/expression`) writes the expression strings and placeholders for you.',
      code: { lang: 'go', src: `
        cond := expression.Name("attempts").LessThan(expression.Value(maxAttempts)).
            And(expression.Name("expiresAt").GreaterThan(expression.Value(now)))
        upd := expression.Add(expression.Name("attempts"), expression.Value(1))

        expr, err := expression.NewBuilder().
            WithCondition(cond).WithUpdate(upd).Build()
        if err != nil {
            return fmt.Errorf("build expression: %w", err)
        }
        _, err = s.db.UpdateItem(ctx, &dynamodb.UpdateItemInput{
            TableName:                 aws.String(s.table),
            Key:                       challengeKey(id),
            UpdateExpression:          expr.Update(),
            ConditionExpression:       expr.Condition(),
            ExpressionAttributeNames:  expr.Names(),
            ExpressionAttributeValues: expr.Values(),
        })`,
        notes: {
          1: 'The same rule as lesson 3, `attempts < :max AND expiresAt > :now`, built from typed pieces.',
          3: '`expression.Add` is the `ADD attempts :one` clause. There are also `Set`, `Remove` and `Delete`.',
          6: '`Build` generates placeholder names (`#0`, `:0`…) so reserved words like `status` never bite.',
          15: 'Pass all four: forgetting `Names()` or `Values()` gives a ValidationException at runtime.'
        } } },

    { kind: 'code', title: 'Turning ConditionalCheckFailed into a domain error',
      body: 'Catch the AWS error **inside** the repository. Callers only see your own errors.',
      code: { lang: 'go', src: `
        var ErrTooManyAttempts = errors.New("too many attempts")

        // in DynamoStore.IncrementAttempts, after UpdateItem:
        if err != nil {
            var ccf *types.ConditionalCheckFailedException
            if errors.As(err, &ccf) {
                return ErrTooManyAttempts
            }
            return fmt.Errorf("increment attempts: %w", err)
        }

        // in the HTTP handler:
        switch {
        case errors.Is(err, auth.ErrTooManyAttempts):
            writeError(w, http.StatusTooManyRequests, "too_many_attempts")
        case err != nil:
            writeError(w, http.StatusInternalServerError, "internal")
        }`,
        notes: {
          5: '`errors.As` needs a **pointer to a pointer**: the SDK returns `*types.ConditionalCheckFailedException`, so you declare that type and pass `&ccf`.',
          7: 'The repository speaks the domain’s language. The handler never imports the AWS SDK.',
          14: '`errors.Is` for your sentinel errors, `errors.As` for typed errors you need to inspect.'
        } } },

    { kind: 'diagram', title: 'One interface, two implementations',
      body: 'The service depends on an interface it owns. Production wires in DynamoDB; tests wire in a map.',
      nodes: [
        { id: 'h', label: 'verify handler', icon: '🌐', x: 1, y: 0 },
        { id: 'svc', label: 'auth.Service', icon: '⚙️', x: 1, y: 1 },
        { id: 'if', label: 'ChallengeStore (interface)', x: 1, y: 2, tone: 'accent' },
        { id: 'dyn', label: 'DynamoStore', icon: '🗄️', x: 0, y: 3, tone: 'info' },
        { id: 'mem', label: 'MemoryStore (fake)', icon: '🧪', x: 2, y: 3, tone: 'good' },
        { id: 'aws', label: 'DynamoDB', x: 0, y: 4, tone: 'muted' }
      ],
      edges: [
        { from: 'h', to: 'svc', label: 'calls' },
        { from: 'svc', to: 'if', label: 'depends on' },
        { from: 'dyn', to: 'if', label: 'implements', dashed: true },
        { from: 'mem', to: 'if', label: 'implements', dashed: true },
        { from: 'dyn', to: 'aws', label: 'AWS SDK' }
      ],
      caption: 'Dependency inversion from Design Principles, applied to a real ticket.' },

    { kind: 'code', title: 'The interface and an honest fake',
      body: 'Small interface, defined where it is used. The fake copies the **conditions**, not just the storage.',
      code: { lang: 'go', src: `
        type ChallengeStore interface {
            Create(ctx context.Context, c Challenge) error
            Get(ctx context.Context, id string) (*Challenge, error)
            IncrementAttempts(ctx context.Context, id string,
                maxAttempts int, now int64) error
        }

        type MemoryStore struct {
            mu    sync.Mutex
            items map[string]Challenge
        }

        func (m *MemoryStore) Create(_ context.Context, c Challenge) error {
            m.mu.Lock()
            defer m.mu.Unlock()
            if _, ok := m.items[c.PK]; ok {
                return ErrChallengeExists
            }
            m.items[c.PK] = c
            return nil
        }`,
        notes: {
          1: 'Three methods, named after what the **service** needs, not after DynamoDB calls.',
          9: 'A mutex, because tests (and `go test -race`) may call it from several goroutines, just like real traffic.',
          16: 'This is `attribute_not_exists(pk)` in plain Go. A fake that skipped it would let tests pass that production fails.'
        } } },

    { kind: 'steps', title: 'Testing locally, from fast to real',
      body: 'Most teams use layers of tests, each catching different mistakes.',
      steps: [
        { title: 'Unit tests with the fake', body: 'Service and handler tests use `MemoryStore`. Fast, no network, run on every save.' },
        { title: 'Run DynamoDB on your machine', body: '**DynamoDB Local** (an official downloadable version, often run with Docker) or **LocalStack** (an emulator for many AWS services) give you a real API on `localhost`.' },
        { title: 'Point the SDK at it', body: 'Create the client with an endpoint override: `dynamodb.NewFromConfig(cfg, func(o *dynamodb.Options) { o.BaseEndpoint = aws.String("http://localhost:8000") })`.' },
        { title: 'One contract test suite, two stores', body: 'Write `testChallengeStore(t, store)` once and run it against both `MemoryStore` and `DynamoStore`. If they disagree, the fake is lying. This is a [[contract test]].' },
        { title: 'Integration tests in CI', body: 'Run the DynamoDB-backed suite in CI with a container, or against a dev AWS account, behind a build tag or flag so plain `go test ./...` stays fast.' }
      ] },

    { kind: 'pitfall', title: 'Fakes that lie, and pages you forgot',
      body: `Two mistakes reviewers catch again and again:

        - **The optimistic fake.** It stores and returns items but ignores conditions, so a test of "sixth attempt is rejected" passes against the fake and production lets the attacker through. The contract test suite is your defence.
        - **Ignoring pagination.** A Query returns at most one page (up to 1 MB). If \`out.LastEvaluatedKey\` is not empty, there is more: pass it as \`ExclusiveStartKey\` on the next call, or use \`dynamodb.NewQueryPaginator\`. Fakes rarely paginate, so this bug only shows up with real data.

        Practise the first one properly in go-practice exercise **13-conditional-store**: conditional writes, attempt limits and TTL checks against an in-memory store, under \`-race\`.` },

    { kind: 'tip', title: 'What to search for',
      body: `For DynamoDB in Go:

        - \`aws sdk go v2 dynamodb attributevalue MarshalMap struct tags\`
        - \`aws sdk go v2 dynamodb expression builder condition update\`
        - \`go errors.As aws sdk v2 ConditionalCheckFailedException\`
        - \`dynamodb local docker go integration test\`
        - \`aws sdk go v2 dynamodb query paginator\`

        Read the package docs on pkg.go.dev for \`github.com/aws/aws-sdk-go-v2/feature/dynamodb/attributevalue\` and \`…/feature/dynamodb/expression\`, the **AWS SDK for Go v2 Developer Guide** (DynamoDB examples), and the standard \`errors\` package docs.` }
  ],

  activities: [
    { type: 'cloze', after: 2, code: true, text: `type Device struct {
    PK       string \`{{dynamodbav}}:"pk"\`
    Platform string \`dynamodbav:"platform,{{omitempty}}"\`
    Token    string \`dynamodbav:"{{-}}"\`
}`,
      distractors: ['json', 'dynamodb', 'required', 'ignore'],
      explain: 'The tag key is `dynamodbav`. `omitempty` leaves empty values out (useful for sparse indexes); `-` means the field is never stored.' },

    { type: 'short', after: 2, q: 'Which `attributevalue` function turns a Go struct into a `map[string]types.AttributeValue`?', accept: ['MarshalMap', 'attributevalue.MarshalMap'], hint: 'Marshal… for a map.',
      explain: '`attributevalue.MarshalMap(v)` returns an item ready for PutItem. `UnmarshalMap` reverses it.' },

    { type: 'spot', prompt: 'PutItem fails with a ValidationException saying the key `pk` is missing. Tap a line with the mistake.',
      code: { lang: 'go', src: `
        type Challenge struct {
            PK        string \`dynamodb:"pk"\`
            Attempts  int    \`dynamodbav:"attempts"\`
            ExpiresAt int64  \`dynamodbav:"expiresAt"\`
        }

        item, err := attributevalue.MarshalMap(c)` },
      lines: [2],
      explain: 'The tag key on the `PK` field is `dynamodb`, but `attributevalue` only reads `dynamodbav`. It ignores that tag and uses the Go field name, so the item has a `PK` attribute and no `pk` key. Two missing letters, one broken write.' },

    { type: 'ab', q: 'Which way of detecting a failed condition belongs in your repository?',
      a: { lang: 'go', label: 'Match the text', src: `
        if err != nil &&
            strings.Contains(err.Error(), "ConditionalCheckFailed") {
            return ErrTooManyAttempts
        }` },
      b: { lang: 'go', label: 'Match the type', src: `
        var ccf *types.ConditionalCheckFailedException
        if errors.As(err, &ccf) {
            return ErrTooManyAttempts
        }` },
      answer: 'b',
      explain: 'Matching the type with `errors.As` survives wrapping and message changes, and the compiler checks the type exists. Searching error text is fragile: wording can change, and unrelated errors could contain the phrase.' },

    { type: 'order', prompt: 'Put the steps of a conditional UpdateItem with the expression builder in order.',
      items: ['Build the condition with `expression.Name(…).LessThan(…)`', 'Build the update with `expression.Add(…)`', 'Combine them with `expression.NewBuilder()…Build()`', 'Pass `expr.Update()`, `expr.Condition()`, `expr.Names()` and `expr.Values()` to UpdateItem', 'Map a ConditionalCheckFailedException to your domain error'],
      explain: 'Build the pieces, combine them (which creates the placeholders), hand all four outputs to the SDK, then translate the outcome into your own error.' },

    { type: 'bucket', prompt: 'Which kind of test catches each problem best?', buckets: ['Unit test with the fake', 'Contract/integration test against DynamoDB Local'],
      items: [['The handler returns 500 instead of 429', 0], ['The service forgets to check expiry', 0], ['A struct tag typo means attributes are misnamed', 1], ['An expression uses a reserved word without a placeholder', 1], ['The fake allows overwrites but DynamoDB rejects them', 1], ['Validation rejects a malformed email', 0]],
      explain: 'Business logic is fastest to test with the fake. Anything about how DynamoDB really behaves (names, expressions, conditions) needs the real API, locally or in CI.' },

    { type: 'mcq', q: 'All unit tests pass using `MemoryStore`, but in staging a sixth verify attempt is accepted. What most likely went wrong?',
      options: ['The fake does not enforce the attempt limit the way the DynamoDB condition does', 'Go maps are much faster than DynamoDB, so the request timing changed', 'Unit tests are unable to exercise error-handling paths at all', 'MarshalMap silently drops integer fields unless they are tagged'],
      answer: 0,
      why: [null, 'Speed is not the issue; behaviour is.', 'They can, as long as the fake returns the errors the real store would.', 'Integers marshal to Numbers without any trouble.'],
      explain: 'A fake must reproduce the rules, not just the storage. Running one contract test suite against both stores catches the difference before staging does.' },

    { type: 'scenario', title: 'Reviewing ORD-212', intro: 'A teammate’s PR adds `ChallengeStore`. You are the reviewer, and your tech lead wants you to start leaving real review comments.',
      meters: { 'code quality': 50, 'teammate morale': 70 },
      steps: [
        { text: 'The service struct holds a `*dynamodb.Client` directly, and the tests are skipped with "needs AWS". What do you comment?',
          choices: [
            { label: '“Could the service depend on a small `ChallengeStore` interface, so tests can use an in-memory fake?”', score: 2, effects: { 'code quality': 20, 'teammate morale': 5 }, feedback: 'A concrete, kind suggestion that unblocks testing. This is exactly what the ticket asked for.' },
            { label: '“This is untestable. Please rewrite.”', score: 0, effects: { 'teammate morale': -25 }, feedback: 'True, but it gives no direction and stings. Say what you would do instead.' },
            { label: 'Approve; tests can come later', score: 0, effects: { 'code quality': -20 }, feedback: 'The ticket explicitly said "unit-testable without AWS". Later rarely comes.' }
          ] },
        { text: 'The next revision adds a fake. Its `IncrementAttempts` just does `c.Attempts++` with no limit. Now what?',
          choices: [
            { label: 'Ask for the fake to return `ErrTooManyAttempts` like the real one, plus a shared contract test', score: 2, effects: { 'code quality': 20 }, feedback: 'The fake now tells the truth, and the contract test keeps it honest as both evolve.' },
            { label: 'Fine; the real store enforces it', score: 0, effects: { 'code quality': -15 }, feedback: 'Then no test anywhere checks the limit, and nothing stops the fake and the real store drifting apart.' }
          ] },
        { text: 'Last: the DynamoDB store returns `fmt.Errorf("update failed: %v", err)` for every error. Your comment?',
          choices: [
            { label: 'Use `%w`, and map ConditionalCheckFailed to a domain error first', score: 2, effects: { 'code quality': 15, 'teammate morale': 5 }, feedback: '`%v` flattens the error to text, so callers can no longer use `errors.Is` or `errors.As`. Mapping the expected failure keeps it out of 500s.' },
            { label: 'Log the error and return nil', score: 0, effects: { 'code quality': -25 }, feedback: 'Now failed writes look like successes. Swallowing errors is the worst option.' }
          ] }
      ],
      outro: 'A good DynamoDB repository: **typed structs in, domain errors out, an honest fake beside it.**' }
  ],

  flashcards: [
    { q: 'What struct tag does `attributevalue` use?', a: '`dynamodbav`, for example `dynamodbav:"pk"`, with options like `omitempty` and `-` (never stored).' },
    { q: 'What does GetItem return when the key does not exist?', a: 'No error and an empty `Item`. The repository must check for it and return its own not-found error.' },
    { q: 'How do you detect a failed condition in Go?', a: '`var ccf *types.ConditionalCheckFailedException; if errors.As(err, &ccf) { … }`, then return a domain error.' },
    { q: 'Why define a repository interface for DynamoDB code?', a: 'Handlers and services stay free of the AWS SDK, and tests can swap in an in-memory fake.' },
    { q: 'What keeps a fake honest?', a: 'A shared contract test suite run against both the fake and the real store (for example on DynamoDB Local).' },
    { q: 'What is LastEvaluatedKey for?', a: 'It means a Query or Scan has more pages. Pass it as ExclusiveStartKey on the next call, or use a paginator.' }
  ],

  glossary: [
    { term: 'Marshalling (DynamoDB)', def: 'Converting a Go value into a DynamoDB item (`MarshalMap`) and back (`UnmarshalMap`) with the `attributevalue` package.', like: 'A plug adaptor between Go structs and DynamoDB’s socket.', aka: ['MarshalMap', 'UnmarshalMap', 'attributevalue'] },
    { term: 'dynamodbav tag', def: 'The Go struct tag that names a field’s DynamoDB attribute and sets options such as `omitempty` or `-`.', aka: ['dynamodbav'] },
    { term: 'Expression builder (DynamoDB)', def: 'The Go SDK’s `expression` package, which builds condition, update, key and filter expressions from typed pieces and generates the placeholders.', aka: ['expression package'] },
    { term: 'Domain error', def: 'An error that describes a business outcome in your own terms, such as `ErrTooManyAttempts` or `ErrChallengeExists`, instead of exposing the database or SDK error that caused it.', like: 'A receptionist saying “fully booked” rather than reading out the booking system’s error code.' },
    { term: 'DynamoDB Local', def: 'A downloadable version of DynamoDB that runs on your machine (often in Docker) for development and tests.', aka: ['dynamodb-local'] },
    { term: 'Endpoint override (AWS SDK)', def: 'Pointing an AWS SDK client at a different address, such as `http://localhost:8000` for DynamoDB Local, by setting `BaseEndpoint` in the client options.', aka: ['BaseEndpoint'] },
    { term: 'LastEvaluatedKey', def: 'A field in Query and Scan results that is set when there are more pages. Pass it back as ExclusiveStartKey to continue.', aka: ['ExclusiveStartKey'] }
  ],

  takeaways: [
    '`dynamodbav` tags + `MarshalMap` / `UnmarshalMap`: no more hand-built AttributeValues.',
    'Use the **expression builder**, and pass all four of its outputs.',
    'Catch ConditionalCheckFailed with `errors.As` in the repository; return domain errors.',
    'Interface + honest in-memory fake + contract tests on DynamoDB Local.'
  ],

  links: [
    { label: 'Go errors package', url: 'https://pkg.go.dev/errors' },
    { label: 'AWS documentation (SDK for Go v2)', url: 'https://docs.aws.amazon.com/' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.boss('aws-dynamodb', {
  title: 'The Partition Kraken',
  intro: 'The Kraken lives in a single-table design and wraps a tentacle round every hot key. Beat it with good keys, safe conditional writes, honest expiry and clean Go.',
  questions: [
    { type: 'bucket', prompt: 'Which call answers each access pattern?', buckets: ['GetItem', 'Query', 'Query a GSI', 'Scan'],
      items: [['Challenge `CHALLENGE#9f2`', 0], ['Rate-limit counter for one email hash', 0], ['User 7’s devices, newest first', 1], ['Find the user with this email hash (table keyed by user id)', 2], ['A one-off export for analytics', 3]],
      explain: 'Full key: GetItem. One partition: Query. A different lookup attribute: a GSI. Everything: Scan, rarely.' },

    { type: 'tf', statement: 'A FilterExpression on a Query lowers the read capacity it consumes.', answer: false,
      explain: 'Items are read and charged before the filter is applied. Better keys, not filters, make reads cheaper.' },

    { type: 'mcq', q: 'Which design best fits "find a user by email" when the table is keyed `pk = USER#<id>`?',
      options: ['A GSI with `gsi1pk = EMAIL#<emailHash>` written on user items', 'A Scan with a filter on `emailHash`', 'An LSI added to the existing table', 'Storing all users in one item under `pk = USERS`'],
      answer: 0,
      why: [null, 'A Scan per lookup gets slower and costlier as users grow.', 'LSIs can only be created with the table, and keep the same partition key.', 'One item has a 400 KB limit and would be a hot key.'],
      explain: 'A GSI gives a second set of keys. Hashing the email keeps personal data out of keys.' },

    { type: 'cloze', code: true, text: `ConditionExpression: aws.String("{{attempts}} < :max AND expiresAt > :now"),
UpdateExpression:    aws.String("{{ADD}} attempts :one"),`,
      distractors: ['SET', 'REMOVE', 'expiresAt', 'version'],
      explain: 'Check the attempts left and the expiry, and increment atomically, all in one server-side call.' },

    { type: 'spot', prompt: 'Tap the line that lets two concurrent requests both succeed.',
      code: { lang: 'go', src: `
        v, err := repo.Get(ctx, orderID)
        if err != nil {
            return err
        }
        v.Address = newAddress
        v.Version++
        return repo.PutUnconditional(ctx, v)` },
      lines: [7],
      explain: 'The write has no `version = :old` condition, so it overwrites whatever another request saved in between: a lost update.' },

    { type: 'short', q: 'What is the maximum size of one DynamoDB item, in KB?', accept: ['400', '400KB', '400 KB'],
      explain: '400 KB including attribute names. Large blobs go to S3 with the key stored in the item.' },

    { type: 'estimate', q: 'How many digits does an epoch-seconds timestamp for today have?', answer: 10, unit: 'digits', min: 1, max: 30, scale: 'linear', tolerance: 1.2,
      explain: 'Ten digits for seconds, thirteen for milliseconds. A 13-digit TTL value never expires.' },

    { type: 'multi', q: 'Which statements about TTL and Streams are true?',
      options: ['Expired items can still be returned until TTL deletes them', 'TTL deletes appear as REMOVE records on the stream', 'TTL deletes consume write capacity', 'A failed conditional write produces a stream record', 'Stream-triggered Lambdas should be idempotent'],
      answers: [0, 1, 4],
      explain: 'TTL is lazy and free, its deletes show up on the stream, and retries mean handlers must tolerate duplicates. Failed writes change nothing, so they are not recorded.' },

    { type: 'ab', q: 'Which TTL setup is correct?',
      a: { lang: 'go', label: 'UnixMilli', src: `
        ExpiresAt: now.Add(10 * time.Minute).UnixMilli(),` },
      b: { lang: 'go', label: 'Unix', src: `
        ExpiresAt: now.Add(10 * time.Minute).Unix(),` },
      answer: 'b',
      explain: 'TTL expects epoch **seconds**. The UnixMilli value is read as a date tens of thousands of years away.' },

    { type: 'match', prompt: 'Match each error to how the code should react.',
      pairs: [['ConditionalCheckFailed (attempts)', '429 Too Many Requests'], ['ConditionalCheckFailed (email taken)', '409 Conflict'], ['ProvisionedThroughputExceeded', 'Let the SDK back off and retry'], ['ValidationException', 'A bug: fix the expression'], ['GetItem returns no item', 'Return ErrNotFound']] },

    { type: 'order', prompt: 'Order the steps for adding a new access pattern to a live table.',
      items: ['Write the new pattern into the access-pattern table', 'Add a GSI keyed for it', 'Write the GSI attributes on new items', 'Backfill the attributes onto existing items', 'Switch the code to Query the GSI'],
      explain: 'Design first, then create the index, make new writes populate it, backfill the old ones, and only then rely on it.' },

    { type: 'spot', prompt: 'This fake makes the tests lie. Tap the line.',
      code: { lang: 'go', src: `
        func (m *MemoryStore) Create(_ context.Context, c Challenge) error {
            m.mu.Lock()
            defer m.mu.Unlock()
            m.items[c.PK] = c
            return nil
        }` },
      lines: [4],
      explain: 'The real store uses `attribute_not_exists(pk)`, so a duplicate fails. This fake silently overwrites, so tests of the duplicate path pass when they should not.' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.sheet('aws-dynamodb', {
  title: 'DynamoDB cheat sheet',
  sections: [
    { title: 'Core calls',
      md: `| Call | Use when |
        |---|---|
        | \`GetItem\` | you know the full key |
        | \`PutItem\` | create **or replace** a whole item |
        | \`UpdateItem\` | change some attributes (\`SET\`, \`ADD\`, \`REMOVE\`) |
        | \`DeleteItem\` | remove one item |
        | \`Query\` | one partition key, optional sort-key range |
        | \`Scan\` | everything; admin jobs only |

        Filters never reduce cost. Items ≤ **400 KB**. Results page at 1 MB: follow \`LastEvaluatedKey\`.` },
    { title: 'Designing keys',
      md: `1. List **access patterns** (with volumes) first.
        2. Each pattern → one GetItem or Query.
        3. Composite keys: \`USER#123\`, \`CHALLENGE#abc\`, \`RATELIMIT#<emailHash>\`.
        4. Related items share a partition key (an **item collection**).
        5. Other lookups → **GSI** (any keys, add any time, eventually consistent). LSI only at table creation.

        Hash personal data before it goes in a key. High-cardinality keys avoid **hot partitions**. Single-table vs table-per-entity: both are valid.` },
    { title: 'Conditional writes',
      md: `| Goal | Expression |
        |---|---|
        | Create only | \`attribute_not_exists(pk)\` |
        | Must exist | \`attribute_exists(pk)\` |
        | Attempt limit | \`ADD attempts :one\` IF \`attempts < :max\` |
        | Not expired | \`expiresAt > :now\` |
        | Optimistic lock | \`SET version = :new\` IF \`version = :old\` |

        Several items all-or-nothing → \`TransactWriteItems\`. Failure → \`ConditionalCheckFailedException\` (4xx, don’t retry). Counters with ADD aren’t idempotent.` },
    { title: 'TTL & Streams',
      md: `- TTL attribute = Number, **epoch seconds** (10 digits, not 13).
        - Deletes are **eventual** (days) and free. **Always check expiry in code.**
        - Streams: INSERT / MODIFY / REMOVE per item change, ordered per item, kept 24 h.
        - View types: KEYS_ONLY, NEW_IMAGE, OLD_IMAGE, NEW_AND_OLD_IMAGES.
        - Lambda triggers retry failed batches → handlers must be **idempotent**; set an on-failure destination.
        - Cost drivers: item size, Scans, GSIs, strong reads, transactions.` },
    { title: 'Go essentials',
      md: `\`\`\`go
        type Item struct {
            PK  string \`dynamodbav:"pk"\`
            Exp int64  \`dynamodbav:"expiresAt"\`
            Raw string \`dynamodbav:"-"\`
        }
        av, err := attributevalue.MarshalMap(it)
        var ccf *types.ConditionalCheckFailedException
        if errors.As(err, &ccf) { return ErrConflict }
        \`\`\`

        Expression builder: build → pass \`Update()\`, \`Condition()\`, \`Names()\`, \`Values()\`. GetItem with no match = empty \`Item\`, no error.` },
    { title: 'Testing & common mistakes',
      md: `- Repository **interface** owned by the service; DynamoDB and in-memory implementations.
        - Fakes must copy **conditions**; run one contract suite against both.
        - Integration: DynamoDB Local or LocalStack, \`o.BaseEndpoint = aws.String("http://localhost:8000")\`.
        - Mistakes: Scan on hot paths, read-check-write races, \`UnixMilli\` TTLs, \`dynamodb\` instead of \`dynamodbav\` tags, \`%v\` instead of \`%w\`, 500 on ConditionalCheckFailed, ignoring pagination.
        - Practice: go-practice exercise **13-conditional-store**.` }
  ]
});

