/* Module: aws-foundations — AWS Foundations.  Schema: docs/CONTENT_GUIDE.md.  Check with: node tools/validate.mjs aws-foundations */

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('aws-basics', {
  eli5: 'AWS is a huge shop of rented computing building blocks; your company keeps its things in separate locked accounts, each building block lives in one place in the world, and every one of them has a long unique name.',

  cards: [
    { kind: 'concept', title: 'The ticket that is nothing but service names',
      body: `You open your first AWS ticket and half the words are names you have never typed. **Tap the highlighted lines.**

        By the end of this world, every line here will read like plain English. This lesson gives you the map: where things live, how they are named, and how you reach them.`,
      code: { lang: 'text', src: `
        ORD-412  Store delivery notes on orders
        Add optional deliveryNotes to orders-api (Lambda, eu-west-2).
        Persist to the juniper-orders-{env} DynamoDB table.
        IAM: orders-api-{env} role needs dynamodb:UpdateItem.
        Deploy to the dev account first; prod via the pipeline.
        Check CloudWatch for errors after release.`,
        notes: {
          2: '**Lambda** runs your code on demand (next module). **eu-west-2** is a *region*: AWS’s London data centres.',
          3: '**DynamoDB** is AWS’s key-value database. `{env}` means "dev, staging or prod": the same table exists once per environment.',
          4: '**IAM** decides who may do what. Your code is not allowed to touch the table until a policy says so (next lesson).',
          5: '**Accounts** are separate, walled-off areas of AWS. Many companies keep dev and prod in different accounts.',
          6: '**CloudWatch** is where logs, graphs and alarms live (next module).'
        } } },

    { kind: 'metaphor', title: 'A giant equipment-hire company',
      body: `Think of AWS as an enormous **equipment-hire company** with depots all over the world.

        - Your company opens **accounts** with it. Each account is its own locked yard, with its own keys and its own monthly bill.
        - You choose which **city depot** (region) your kit lives in. A cement mixer hired in London is not in Dublin.
        - Each city has several **separate buildings** (availability zones), so a fire in one does not take out everything.
        - You never touch the machines directly. You fill in a **request form at the counter**: that counter is an API.

        Where the metaphor breaks: you do not wait days for delivery. A new database appears in seconds, and you pay by the minute or by the request rather than by the week.` },

    { kind: 'layers', title: 'Where any AWS thing lives',
      body: 'Every resource your team creates sits inside this nesting. When someone says "it is in prod", they usually mean a specific account and region.',
      layers: [
        { label: 'Organisation', icon: '🏢', note: 'The company’s whole AWS estate: many accounts under one roof and one bill.', tone: 'muted' },
        { label: 'Account', icon: '🔐', note: 'A walled-off container with a 12-digit ID, its own permissions and its own costs. Example: juniper-prod.', tone: 'accent' },
        { label: 'Region', icon: '🌍', note: 'A geographic area such as `eu-west-2` (London). Most resources live in exactly one.', tone: 'info' },
        { label: 'Availability Zone', icon: '🏭', note: 'Separate data centres inside a region, such as `eu-west-2a`. Managed services spread across them for you.' },
        { label: 'Resource', icon: '📦', note: 'The actual thing: a Lambda function, a DynamoDB table, an S3 bucket.', tone: 'good' }
      ] },

    { kind: 'concept', title: 'Accounts and organisations',
      body: `An **AWS account** is the basic container. Everything you create belongs to exactly one account, and the account is a **hard security boundary**: by default, nothing in one account can touch anything in another.

        Companies rarely have just one. With **AWS Organizations** they group many accounts under a **management account**, typically one per environment or team: \`juniper-dev\`, \`juniper-staging\`, \`juniper-prod\`, plus a few for logging and security.

        The organisation can apply **service control policies** (SCPs): guardrails such as "nobody in any dev account may use regions outside Europe".

        You will rarely sign in to an account directly. Most companies use **IAM Identity Center** (single sign-on): you log in once and pick which account and role to use.`,
      note: 'Every account has a **root user** with unlimited power. It is locked away with strong multi-factor sign-in and almost never used.' },

    { kind: 'concept', title: 'Regions and Availability Zones',
      body: `A **[[Region]]** is a cluster of AWS data centres in one part of the world, named with a code: \`eu-west-2\` is London, \`eu-west-1\` is Ireland, \`us-east-1\` is Northern Virginia.

        Most resources live in **one region**. A table created in \`eu-west-2\` does not exist in \`eu-west-1\`. Teams pick regions for latency (near users), for law (patient data staying in the UK, say) and for which services are available.

        Inside each region are several **[[Availability Zones|Availability zone]]** (AZs): separate data centres with their own power and networking, close enough to talk quickly. Managed services like DynamoDB, S3 and Lambda spread across AZs for you, so a single building failing does not take your service down.

        A few services are **global** rather than regional, IAM being the one you will meet first.`,
      note: '**The number-one beginner panic:** "the table has vanished!" Check the region selector in the top-right of the console. It is almost always the wrong region, or the wrong account.' },

    { kind: 'sequence', title: 'Console, CLI and SDK: three doors, one API',
      body: 'Every AWS service is really an **API**: a set of HTTPS operations such as `DescribeTable` or `PutItem`. The web console, the command line and your Go code all knock on the same door.',
      actors: ['You (console)', 'Terminal (CLI)', 'Go service (SDK)', 'AWS API'],
      steps: [
        { from: 0, to: 3, label: 'click "Tables"', note: 'The **console** is a website. When you click, it makes API calls on your behalf.' },
        { from: 1, to: 3, label: 'aws dynamodb describe-table', note: 'The **AWS CLI** turns a command into the same API call. Great for quick checks and scripts.' },
        { from: 2, to: 3, label: 'client.DescribeTable(ctx, …)', note: 'The **SDK** (software development kit) is a library that makes the same call from code. This is how your services use AWS.' },
        { at: 3, label: 'check signature + permissions', note: 'Every request is **signed** with credentials. AWS checks who you are and whether IAM allows this action. Same rules for all three doors.' },
        { from: 3, to: 2, label: 'JSON response', dashed: true, note: 'The answer comes back as data. If the console can do it, the CLI and SDK can too, because underneath it is one API.' }
      ] },

    { kind: 'code', title: 'ARNs: every resource’s full postal address',
      body: 'An **ARN** (Amazon Resource Name) uniquely names one resource anywhere in AWS. You will paste them into policies, tickets and error messages. Tap each line.',
      code: { lang: 'text', src: `
        arn:aws:dynamodb:eu-west-2:123456789012:table/juniper-onboarding-dev
        arn:aws:lambda:eu-west-2:123456789012:function:orders-api-prod
        arn:aws:iam::123456789012:role/orders-api-prod-role
        arn:aws:s3:::juniper-order-exports-prod`,
        notes: {
          1: 'Read it left to right: `arn` : `aws` (the partition) : `dynamodb` (the service) : `eu-west-2` (region) : `123456789012` (account ID) : `table/juniper-onboarding-dev` (the resource).',
          2: 'A Lambda function in the same account. The resource part is `function:` plus its name. The `-prod` suffix tells you which environment.',
          3: 'Notice the **empty region** (`::`). IAM is global, so its roles have no region.',
          4: 'S3 bucket names are unique across all of AWS, so the ARN needs **neither region nor account**. Hence the three colons.'
        } } },

    { kind: 'compare', title: 'Environments: separate accounts or separate stacks?',
      body: 'Every team needs dev and prod copies of its service. There are two common ways to keep them apart; many companies use both.',
      cols: ['Separate accounts', 'Separate stacks, one account'],
      rows: [
        ['What it means', 'juniper-dev and juniper-prod are different AWS accounts', 'orders-api-dev and orders-api-prod live side by side in one account'],
        ['Blast radius', 'A mistake in dev cannot touch prod', 'A sloppy permission can reach both'],
        ['Permissions', 'Simple: give developers wide access to dev only', 'Need careful naming rules in every policy'],
        ['Costs', 'Each account has its own bill', 'Must tag resources to split the bill'],
        ['You will see', 'Account switcher, different account IDs in ARNs', 'Names ending `-dev`, `-staging`, `-prod`']
      ] },

    { kind: 'pitfall', title: 'Cost: the meter is always running',
      body: `AWS bills by **use**: requests made, gigabytes stored, compute time, and data sent out to the internet. That is wonderful when you are small and dangerous when you forget things.

        Classic ways juniors run up a bill:

        - an experiment left running in a dev account for a month
        - logs kept forever because nobody set a retention period
        - a retry loop hammering a paid API all weekend
        - something that charges **per hour even when idle**, created "just to try it"

        Protections exist: **AWS Budgets** emails people when spending crosses a line, and **tags** (labels like \`team=orders\`) let finance see who spent what. Prices change and differ by region, so never guess: check the service’s pricing page or ask whoever owns the bill.` },

    { kind: 'tip', title: 'What to search for',
      body: `When an AWS word in a ticket means nothing to you, these searches get you unstuck:

        - \`aws regions and availability zones\`
        - \`aws arn format\` (then the service name, e.g. \`dynamodb arn\`)
        - \`aws organizations service control policy\`
        - \`aws cli sts get-caller-identity\` (the "who am I, and in which account?" command)
        - \`aws budgets alert\`

        Read the **AWS General Reference** (ARNs, regions, endpoints) and each service’s own **Developer Guide** on docs.aws.amazon.com. The AWS docs are long but accurate; prefer them to old blog posts.` }
  ],

  activities: [
    { type: 'match', after: 3, prompt: 'Match each level to what it is.',
      pairs: [['Organisation', 'All the company’s accounts under one roof'], ['Account', 'A walled-off container with its own ID and bill'], ['Region', 'A geographic group of data centres, like eu-west-2'], ['Availability Zone', 'One isolated data centre site inside a region'], ['Resource', 'A specific table, function or bucket']] },

    { type: 'tf', after: 4, statement: 'If you cannot see a DynamoDB table in the console, it has most likely been deleted.', answer: false,
      explain: 'Far more often you are looking in the **wrong region or the wrong account**. Most resources exist in exactly one region of one account, and the console only shows the one you have selected.' },

    { type: 'mcq', after: 6, q: 'An error mentions `arn:aws:lambda:eu-west-1:210987654321:function:notifications-dev`. What does that tell you?',
      options: ['A function called notifications-dev, in Ireland, in account 210987654321', 'A function called notifications-dev, in London, in the prod account', 'A Lambda layer shared across every region in the organisation', 'A role named notifications-dev that Lambda is allowed to use'],
      answer: 0,
      why: [null, '`eu-west-1` is Ireland, not London (`eu-west-2`), and the name says dev.', 'The region field is filled in, so it lives in one region.', 'The service field says `lambda` and the resource says `function:`. A role would be `iam` and `role/`.'],
      explain: 'Read the ARN field by field: service `lambda`, region `eu-west-1`, account `210987654321`, resource `function:notifications-dev`. If you were expecting London, you have just found your bug.' },

    { type: 'short', q: 'How many digits are in an AWS account ID?', accept: ['12', 'twelve'], hint: 'Look at the ARNs in the lesson.',
      explain: 'Account IDs are 12 digits, such as `123456789012`. They appear in ARNs, in error messages and in the top-right of the console, and are the fastest way to check which account you are in.' },

    { type: 'order', prompt: 'Put the parts of an ARN in the order they appear.',
      items: ['arn', 'Partition (aws)', 'Service (dynamodb)', 'Region (eu-west-2)', 'Account ID (123456789012)', 'Resource (table/juniper-onboarding-dev)'],
      explain: 'Broad to narrow, like a postal address in reverse: which AWS, which service, where, whose, and finally which thing. Global services leave the region empty; S3 buckets leave region and account empty.' },

    { type: 'bucket', prompt: 'Which door would you use? Sort each task.', buckets: ['Console', 'CLI', 'SDK in Go'],
      items: [['Having a first look at a Lambda’s settings', 0], ['Checking which account your terminal is using', 1], ['orders-api saving an order on each request', 2], ['Listing every object under a prefix, in a shell script', 1], ['Looking at a graph of errors over the last day', 0], ['A worker reading messages from a queue all day', 2], ['Tailing a function’s logs while you test', 1]],
      explain: 'Console for exploring and looking, CLI for quick checks and scripts, SDK for anything your service does as part of its job. All three call the same API with the same permission checks.' },

    { type: 'mcq', q: 'Why do many companies put production in its own AWS account rather than next to dev?',
      options: ['A mistake made in dev cannot reach prod, and access can differ', 'AWS charges less per request in a dedicated production account', 'Production resources only work in accounts created by the root user', 'Regions can only hold one environment per account at a time'],
      answer: 0,
      why: [null, 'Pricing does not depend on what you call an account.', 'Any account can run production workloads.', 'There is no such rule; stacks in one account is a common pattern too.'],
      explain: 'An account is a hard security boundary. Separate accounts shrink the **blast radius** of mistakes and let developers have broad access in dev while prod stays locked down.' },

    { type: 'scenario', title: 'The missing table', intro: 'Your first AWS ticket says: *"Add a `consentVersion` field to items in `juniper-onboarding-dev`."* You open the console to look at the table. **It is not there.**',
      meters: { confidence: 50, 'prod safety': 90 },
      steps: [
        { text: 'The DynamoDB tables list shows a few tables, none called `juniper-onboarding-dev`. What do you do first?',
          choices: [
            { label: 'Check the region selector and the account shown in the top-right', score: 2, effects: { confidence: 20 }, feedback: 'The region says `us-east-1`. The console remembered a different region from someone’s demo. You switch to `eu-west-2` and… still no table. Good habit, though: check *where* before assuming *what*.' },
            { label: 'Post in the team channel: "has someone deleted the onboarding table?!"', score: 1, effects: { confidence: -10 }, feedback: 'Someone kindly replies "wrong region?" within a minute. Asking is fine, but a 10-second check first saves you the alarm.' },
            { label: 'Create a new table called juniper-onboarding-dev', score: 0, effects: { confidence: -20, 'prod safety': -10 }, feedback: 'Now there are two, in different places, and the service still writes to the real one. Never recreate something before you know where the original is.' }
          ] },
        { text: 'You are now in `eu-west-2`. You notice the account ID in the top-right ends in `…9012`, and the account name says **juniper-prod**. You can see `juniper-onboarding-prod` in the list.',
          choices: [
            { label: 'Switch to the juniper-dev account through the sign-in portal', score: 2, effects: { confidence: 15, 'prod safety': 5 }, feedback: 'There it is: `juniper-onboarding-dev`, in the dev account, in London. Dev and prod are separate accounts here, which is why you could not see it.' },
            { label: 'Make the change on the prod table, since you are already there', score: 0, effects: { 'prod safety': -40 }, feedback: 'The ticket said dev for a reason. Changes reach prod through the pipeline, after testing, not by hand in the console.' },
            { label: 'Ask your lead for root user access so you can see every account', score: 0, effects: { 'prod safety': -20, confidence: -5 }, feedback: 'The root user is locked away for emergencies. You need the right role in the right account, not more power.' }
          ] },
        { text: 'While exploring dev you created a test table and an S3 bucket to try things out. It is Friday at 5pm.',
          choices: [
            { label: 'Delete them, or tag them with your name and a delete-by date', score: 2, effects: { confidence: 10 }, feedback: 'Exactly. Untagged leftovers are how dev accounts slowly fill with mysterious costs nobody dares delete.' },
            { label: 'Leave them; dev accounts are free', score: 0, effects: { confidence: -10 }, feedback: 'Dev accounts are billed like any other. Storage and requests cost money wherever they live.' },
            { label: 'Leave them, but mention them in standup next week', score: 1, effects: {}, feedback: 'Better than silence, but a tag or a deletion today is more reliable than your memory on Monday.' }
          ] }
      ],
      outro: 'The habit to keep: **before you change anything, confirm the account and the region.** `aws sts get-caller-identity` does it in the terminal.' },

    { type: 'explain', prompt: 'A product manager asks why the team cannot "just quickly fix it in prod" from the dev account. Explain accounts and environments in plain words.',
      model: 'Dev and prod live in separate AWS accounts, and an account is a walled-off space with its own permissions. Our dev access deliberately does not reach prod, so a mistake while experimenting cannot hurt real patients’ data. Changes go to prod through the pipeline after testing, which is slower but much safer.',
      keywords: ['account', 'separate', 'permissions', 'prod', 'mistake', 'pipeline'] }
  ],

  flashcards: [
    { q: 'What is an AWS account?', a: 'A walled-off container for resources with a 12-digit ID, its own permissions and its own bill. It is a hard security boundary.' },
    { q: 'Region vs Availability Zone?', a: 'A region is a geographic area such as eu-west-2 (London). An Availability Zone is one of several isolated data centre sites inside it.' },
    { q: 'What are the parts of an ARN?', a: 'arn : partition : service : region : account ID : resource. Global services leave region empty; S3 buckets leave region and account empty.' },
    { q: 'Console, CLI and SDK: what do they have in common?', a: 'All three call the same AWS service APIs with the same signed requests and the same permission checks.' },
    { q: 'First thing to check when a resource seems to be missing?', a: 'The region and the account you are looking in.' }
  ],

  glossary: [
    { term: 'AWS account', def: 'A container for AWS resources with a 12-digit ID, its own permissions and its own bill. Nothing crosses between accounts unless explicitly allowed.', like: 'A locked yard at an equipment-hire company, with its own keys and invoice.', aka: ['account ID'] },
    { term: 'AWS Organizations', def: 'The AWS service that groups many accounts under one management account, with shared billing and guardrail policies.', like: 'Head office overseeing all the branch yards.', aka: ['AWS organisation', 'SCP', 'service control policy'] },
    { term: 'AWS Region', def: 'A named geographic area of AWS data centres, such as eu-west-2 (London). Most resources exist in exactly one region.', like: 'Which city depot your hired kit lives in.', aka: ['region code', 'eu-west-2'] },
    { term: 'AWS Management Console', def: 'The AWS website where you click around to view and change resources. It makes API calls on your behalf.', like: 'The shop counter with a friendly assistant.', aka: ['AWS console', 'the console'] },
    { term: 'AWS CLI', def: 'The `aws` command-line tool that calls AWS APIs from a terminal, e.g. `aws s3 ls`.', like: 'Phoning the counter with an exact order number.', aka: ['aws command'] },
    { term: 'ARN', def: 'Amazon Resource Name: the unique, structured name of one AWS resource, in the form arn:partition:service:region:account:resource.', like: 'A full postal address for one specific box.', aka: ['Amazon Resource Name'] },
    { term: 'Stack (AWS)', def: 'A group of AWS resources created and updated together as one unit, usually one copy of a service in one environment, such as orders-api-dev.', like: 'One complete kit, delivered and returned together.' },
    { term: 'AWS Budgets', def: 'An AWS feature that tracks spending against a limit you set and alerts people when it is crossed.', like: 'A text from your bank when you pass your spending limit.', aka: ['billing alarm'] }
  ],

  takeaways: [
    'Organisation → account → region → AZ → resource: know which account and region you are in.',
    'Every service is an API; the console, CLI and SDK are three doors to it.',
    'ARNs read broad to narrow: service, region, account, resource.',
    'AWS bills by use. Tag things, clean up, and never guess a price.'
  ],

  links: [
    { label: 'AWS Documentation', url: 'https://docs.aws.amazon.com/' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('aws-iam', {
  eli5: 'IAM is AWS’s security desk: every request says who is asking, and a written policy must explicitly allow that exact action on that exact thing, or the answer is no.',

  cards: [
    { kind: 'concept', title: 'Your code works. AWS says no.',
      body: `You add a feature to \`orders-api\`, the tests pass, it deploys to dev… and every request fails with **AccessDeniedException**.

        Nothing is wrong with your Go. AWS refused because nobody told it your service was *allowed* to do that.

        In AWS, **everything is denied by default**. Every single API call (read an item, upload a file, send a message) is checked against written rules. The system that holds those rules is **IAM**: Identity and Access Management.

        IAM answers one question, millions of times a second: *may **this identity** perform **this action** on **this resource**, right now?* Learn to read its rules and its error messages, and a whole category of "mystery" failures becomes a five-minute fix.` },

    { kind: 'metaphor', title: 'Staff badges and visitor lanyards',
      body: `Picture a hospital with electronic door locks.

        - A **staff badge** is issued to one named person and works for years. That is an **IAM user**: a permanent identity, often with long-lived keys.
        - A **visitor lanyard** is picked up at reception, works for a few hours, then stops. Reception only hands it to people on an approved list. That is an **IAM role**: an identity you *assume* for a while.
        - Printed on the back of each badge is a list of doors it opens. That list is a **policy**.
        - A door with no rule for your badge simply stays shut. Nobody has to write "deny"; **no means no until someone writes yes.**

        Where it breaks: in AWS, the "people" holding lanyards are mostly programs, such as your Lambda function.` },

    { kind: 'compare', title: 'IAM users vs IAM roles',
      body: 'Modern AWS setups use roles for almost everything. If a ticket asks you to create an IAM user, it is worth a question.',
      cols: ['IAM user', 'IAM role'],
      rows: [
        ['Who uses it', 'One person or an old script', 'People via single sign-on, Lambda functions, containers, CI pipelines'],
        ['Credentials', 'Long-lived password and access keys', 'Temporary keys that expire on their own'],
        ['How you get in', 'Sign in or use the stored keys', 'Something trusted **assumes** the role and receives short-term keys'],
        ['Who may use it', 'Whoever holds the keys', 'Only principals named in the role’s **trust policy**'],
        ['If leaked', 'Works until someone notices and revokes it', 'Stops working when the temporary keys expire']
      ] },

    { kind: 'code', title: 'Reading a policy: action, resource, condition',
      body: 'An IAM **policy** is a JSON document of statements. This one is attached to the orders-api dev role. Tap the highlighted lines.',
      code: { lang: 'json', src: `
        {
          "Version": "2012-10-17",
          "Statement": [
            {
              "Sid": "ReadWriteOrdersTable",
              "Effect": "Allow",
              "Action": ["dynamodb:GetItem", "dynamodb:PutItem",
                         "dynamodb:UpdateItem"],
              "Resource": "arn:aws:dynamodb:eu-west-2:123456789012:table/juniper-orders-dev"
            },
            {
              "Sid": "UploadLettersOverHttpsOnly",
              "Effect": "Allow",
              "Action": "s3:PutObject",
              "Resource": "arn:aws:s3:::juniper-letters-dev/uploads/*",
              "Condition": { "Bool": { "aws:SecureTransport": "true" } }
            }
          ]
        }`,
        notes: {
          2: 'The policy **language** version. Always this fixed date; it is not when you wrote the policy.',
          6: '**Effect** is `Allow` or `Deny`.',
          7: '**Action**: `service:Operation`. These match the API calls your code makes: `PutItem` in the SDK needs `dynamodb:PutItem` here.',
          9: '**Resource**: which exact thing, by ARN. Only the dev orders table, not every table in the account.',
          15: 'A `*` at the end matches any key under `uploads/`, and only in that bucket.',
          16: '**Condition** adds "only when…". Here: only over HTTPS. Others you will meet: source IP, tags on the caller, or DynamoDB keys starting with the caller’s ID.'
        } } },

    { kind: 'steps', title: 'How AWS decides: allow or deny',
      body: 'Roughly, for every request AWS gathers every policy that applies and walks through this. (The full logic has more layers, but this is the part you need daily.)',
      steps: [
        { title: 'Start at "no"', body: 'Every request begins as an **implicit deny**. Nothing is allowed unless something says so.' },
        { title: 'Any explicit Deny?', body: 'If **any** applicable policy has a matching `"Effect": "Deny"`, the answer is no. An explicit deny beats every allow, everywhere.' },
        { title: 'Do the guardrails permit it?', body: 'Organisation guardrails (service control policies) and some other boundaries must also allow the action. They cannot grant anything on their own; they only cap what is possible.' },
        { title: 'Is there a matching Allow?', body: 'An allow in the caller’s own policies (or, for some services, in a policy on the resource itself, like an S3 bucket policy) must match the action, the resource and any conditions.' },
        { title: 'Otherwise: still no', body: 'No matching allow means the implicit deny stands. Most AccessDenied errors you see at work are exactly this: a **missing allow**.' }
      ] },

    { kind: 'diagram', title: 'A Lambda function and its execution role',
      body: 'Services get permissions the same way people do: through a role. A Lambda’s role is called its **execution role**. The SDK inside your function picks up the role’s temporary keys automatically.',
      nodes: [
        { id: 'fn', label: 'orders-api-dev (Lambda)', icon: '⚡', x: 1, y: 0, tone: 'accent' },
        { id: 'role', label: 'orders-api-dev-role', icon: '🎫', x: 1, y: 1, tone: 'info' },
        { id: 'trust', label: 'Trust policy', icon: '🤝', x: 0, y: 1, tone: 'muted' },
        { id: 'perm', label: 'Permissions policy', icon: '📜', x: 2, y: 1, tone: 'muted' },
        { id: 'tbl', label: 'juniper-orders-dev', icon: '🗄️', x: 0, y: 2, tone: 'good' },
        { id: 'logs', label: 'Its own log group', icon: '📄', x: 1, y: 2, tone: 'good' },
        { id: 'prod', label: 'juniper-orders-prod', icon: '🗄️', x: 2, y: 2, tone: 'bad' }
      ],
      edges: [
        { from: 'fn', to: 'role', label: 'assumes' },
        { from: 'trust', to: 'role', label: 'lambda may assume', dashed: true },
        { from: 'perm', to: 'role', label: 'what it may do', dashed: true },
        { from: 'role', to: 'tbl', label: 'allowed' },
        { from: 'role', to: 'logs', label: 'allowed' },
        { from: 'role', to: 'prod', label: 'denied' }
      ],
      caption: 'The trust policy says *who may wear the lanyard* (the Lambda service). The permissions policy says *which doors it opens*.' },

    { kind: 'concept', title: 'Least privilege: start from nothing',
      body: `**[[Least privilege]]** means each identity gets only the actions and resources it needs, nothing more. In AWS terms:

        - **Name the actions**: \`dynamodb:GetItem\` and \`dynamodb:PutItem\`, not \`dynamodb:*\`.
        - **Name the resources**: the one table ARN, not \`"Resource": "*"\`.
        - **One role per service per environment**: \`orders-api-dev-role\` cannot touch prod.

        Why bother, when \`*\` "just works"? Because one day there will be a bug, a leaked key or a compromised dependency, and the role’s permissions are **the blast radius**. A role that can only write one table cannot delete your patient records bucket.

        Honest caveat: a few actions do not support naming a resource, so \`"Resource": "*"\` is sometimes genuinely required. The **Service Authorization Reference** in the AWS docs lists which.` },

    { kind: 'code', title: 'Reading an AccessDenied error, piece by piece',
      body: 'This is what the Go SDK logged in the opening story. It contains the whole diagnosis. Tap each line.',
      code: { lang: 'text', src: `
        operation error DynamoDB: Query, https response error
        StatusCode: 400, api error AccessDeniedException:
        User: arn:aws:sts::123456789012:assumed-role/
          orders-api-dev-role/orders-api-dev
        is not authorized to perform: dynamodb:Query
        on resource: arn:aws:dynamodb:eu-west-2:123456789012:
          table/juniper-orders-dev/index/by-patient
        because no identity-based policy allows the
          dynamodb:Query action`,
        notes: {
          1: 'Which SDK call failed: the DynamoDB `Query` operation.',
          2: 'The error **code**. Other services spell it `AccessDenied` (S3) or `AccessDeniedException`. Same meaning.',
          3: '**Who** asked: not a user but an *assumed role*. `sts` is the Security Token Service that hands out temporary keys.',
          4: 'The role name, then the session name (for Lambda, the function name). Now you know which role’s policy to fix.',
          5: '**What** they tried: the action your policy must allow.',
          7: '**On what**: not the table, but an *index* on the table. Indexes have their own ARNs, and a policy that names only the table does not cover them. A very common miss.',
          8: '**Why**: no allow matched. If it said *"with an explicit deny"*, you would hunt for a Deny or a guardrail instead.'
        } } },

    { kind: 'pitfall', title: 'Never commit access keys',
      body: `An IAM user’s **access key** is a pair: an ID (long-term ones start \`AKIA…\`) and a secret. Together they *are* that user, from anywhere on the internet.

        The classic disaster: someone pastes keys into a config file "just for now", commits, pushes. Automated bots scan public repositories constantly, and keys found there get abused quickly, often to run expensive compute on your bill. Private repos are not safe either: they get cloned, shared and leaked.

        If it happens:

        1. **Deactivate or delete the key at once** in IAM. Deleting the commit is not enough; it lives in git history and in every clone.
        2. Tell your lead or security team. It is not a firing offence; hiding it is.
        3. Check what the key did (AWS **CloudTrail** records API calls).

        Better: no long-lived keys at all. Use SSO for yourself and roles for services.` },

    { kind: 'tip', title: 'What to search for',
      body: `When IAM blocks you, these searches go straight to the answer:

        - \`aws iam policy evaluation logic\`
        - \`dynamodb iam actions resources condition keys\` (swap in any service)
        - \`aws accessdenied "no identity-based policy allows"\`
        - \`lambda execution role permissions\`
        - \`aws sts get-caller-identity\` (which identity am I actually using?)
        - \`iam access analyzer policy generation\`

        Read the **IAM User Guide** (especially "Policy evaluation logic") and the **Service Authorization Reference**, which lists every action, resource type and condition key per service. Both are on docs.aws.amazon.com.` }
  ],

  activities: [
    { type: 'tf', after: 2, statement: 'Unlike an IAM user, an IAM role has no permanent password or access keys of its own.', answer: true,
      explain: 'A role has **no long-lived credentials**. Something trusted assumes it and receives temporary keys that expire. That is exactly why roles are preferred for services and for people signing in through SSO.' },

    { type: 'bucket', after: 3, prompt: 'Sort each fragment into the part of a policy statement it belongs to.', buckets: ['Action', 'Resource', 'Condition'],
      items: [['dynamodb:PutItem', 0], ['s3:GetObject', 0], ['sqs:SendMessage', 0], ['arn:aws:s3:::juniper-letters-dev/*', 1], ['arn:aws:dynamodb:eu-west-2:123456789012:table/juniper-orders-dev', 1], ['Only when the request uses HTTPS', 2], ['Only from the office IP range', 2]],
      explain: 'Actions are `service:Operation` verbs, resources are ARNs (nouns), and conditions are the "only when…" rules about the request.' },

    { type: 'mcq', after: 4, q: 'A role’s policy allows `s3:*` on a bucket. An organisation guardrail has an explicit `Deny` on `s3:DeleteObject`. The role calls DeleteObject. What happens?',
      options: ['Denied: an explicit deny beats any allow', 'Allowed: the role’s own policy is more specific', 'Allowed, because `s3:*` was written first', 'It depends on which policy was attached most recently'],
      answer: 0,
      why: [null, 'Specificity does not matter in IAM. Any matching explicit deny wins.', 'Order of writing has no effect on evaluation.', 'Attachment time plays no part in the decision.'],
      explain: 'AWS gathers every applicable policy. If **any** has a matching explicit Deny, the request is denied, no matter how many allows exist. That is what makes guardrails trustworthy.' },

    { type: 'short', q: 'Your policy must allow the action that matches the SDK call `client.UpdateItem`. Type the full action name.', accept: ['dynamodb:UpdateItem', 'dynamodb UpdateItem'], hint: 'service:Operation',
      explain: 'IAM actions mirror API operations: the DynamoDB `UpdateItem` call needs `dynamodb:UpdateItem`. When in doubt, the error message prints the exact action for you.' },

    { type: 'spot', prompt: 'This policy was attached to the notifications Lambda in prod. Tap the line that makes it far too powerful.',
      code: { lang: 'json', src: `
        {
          "Version": "2012-10-17",
          "Statement": [
            {
              "Effect": "Allow",
              "Action": ["sqs:ReceiveMessage", "sqs:DeleteMessage"],
              "Resource": "arn:aws:sqs:eu-west-2:123456789012:notifications-prod"
            },
            {
              "Effect": "Allow",
              "Action": "dynamodb:*",
              "Resource": "*"
            }
          ]
        }` },
      lines: [11, 12],
      explain: '`dynamodb:*` on `*` lets this function read, overwrite or **delete every table** in the account, including other teams’ and other environments’. List the few actions it needs on the one table ARN it uses.' },

    { type: 'ab', q: 'The orders-api **dev** role needs to read and write its orders table. Which statement is better?',
      a: { lang: 'json', label: 'Wildcard name', src: `
        {
          "Effect": "Allow",
          "Action": ["dynamodb:GetItem", "dynamodb:PutItem"],
          "Resource": "arn:aws:dynamodb:eu-west-2:123456789012:table/juniper-orders-*"
        }` },
      b: { lang: 'json', label: 'Exact name', src: `
        {
          "Effect": "Allow",
          "Action": ["dynamodb:GetItem", "dynamodb:PutItem"],
          "Resource": "arn:aws:dynamodb:eu-west-2:123456789012:table/juniper-orders-dev"
        }` },
      answer: 'b',
      explain: '`juniper-orders-*` also matches `juniper-orders-prod`. If dev and prod share an account, a dev bug could now write to production. Naming the exact table keeps each environment’s role inside its own environment.' },

    { type: 'mcq', q: 'Read this error. What is the smallest correct fix?',
      code: { lang: 'text', src: `
        User: arn:aws:sts::123456789012:assumed-role/
          address-lookup-prod-role/address-lookup-prod
        is not authorized to perform: ssm:GetParameter
        on resource: arn:aws:ssm:eu-west-2:123456789012:
          parameter/address-lookup/prod/api-key
        because no identity-based policy allows the
          ssm:GetParameter action` },
      options: ['Allow ssm:GetParameter on that parameter’s ARN in the role’s policy', 'Give address-lookup-prod-role the AdministratorAccess policy', 'Create an IAM user for the function and put its keys in env vars', 'Add an explicit Deny for every other SSM parameter in the account'],
      answer: 0,
      why: [null, 'It would work, and would also let a bug delete anything in the account.', 'Long-lived keys in config are the thing to avoid; the role is the right identity.', 'Denies cannot grant access. The problem is a missing allow.'],
      explain: 'The error names the **role**, the **action**, the **resource** and the **reason** (no allow). So add exactly that allow, in the infrastructure code that defines the role, and deploy.' },

    { type: 'order', prompt: 'An AccessDenied appears in the dev logs. Put your fix in a sensible order.',
      items: ['Read who made the call (the role in the ARN)', 'Read the action and the resource it was refused', 'Read the reason: missing allow or explicit deny?', 'Find that role’s policy in the infrastructure code', 'Add the narrowest allow that fixes it', 'Deploy to dev and retry the request'],
      explain: 'The error message already contains the who, what, where and why. Read it fully before changing anything, then make the smallest change in code (not by clicking in the console) so it is reviewed and repeatable.' },

    { type: 'scenario', title: 'The new search endpoint', intro: 'Your ticket: *"Add `GET /patients/{id}/orders` to orders-api, using the `by-patient` index on `juniper-orders-{env}`."* You deploy to dev, and the endpoint returns 500.',
      meters: { security: 80, velocity: 60 },
      steps: [
        { text: 'The logs say: `not authorized to perform: dynamodb:Query on resource: …table/juniper-orders-dev/index/by-patient`. What do you change?',
          choices: [
            { label: 'Allow dynamodb:Query on the table ARN and on `…/index/*`', score: 2, effects: { velocity: 20 }, feedback: 'Exactly what the error asked for. Index ARNs are separate from the table ARN, so naming both is the standard pattern.' },
            { label: 'Allow dynamodb:Query on the table ARN only', score: 1, effects: { velocity: -10 }, feedback: 'You deploy, and get the same error. The resource in the message was the *index*, which the table ARN does not cover. Read the resource line carefully.' },
            { label: 'Attach AdministratorAccess to the role for now', score: 0, effects: { security: -35, velocity: 10 }, feedback: 'It works, and "for now" has a way of lasting years. Your service can now delete anything in the account.' }
          ] },
        { text: 'In the pull request a reviewer writes: *"Why not just `dynamodb:*` on the table? Saves us coming back next time."*',
          choices: [
            { label: 'Reply that the service only reads, so Query is enough, and new needs can be added deliberately', score: 2, effects: { security: 10 }, feedback: 'Least privilege, explained politely. Adding a permission later is a one-line PR; undoing a deleted table is not.' },
            { label: 'Change it to dynamodb:* to keep the reviewer happy', score: 0, effects: { security: -20, velocity: 5 }, feedback: 'That includes `DeleteTable`. Disagreeing kindly with a reason is part of the job.' },
            { label: 'Add every read action (Get, Query, Scan, BatchGet) in case they are needed', score: 1, effects: { security: -5 }, feedback: 'Read-only is better than `*`, but permissions "in case" are still unused risk. Scan in particular can be slow and costly on a big table.' }
          ] },
        { text: 'A teammate testing locally asks in Slack: *"Can you paste your access key so I can hit the dev table?"*',
          choices: [
            { label: 'Say no, and help them sign in through SSO with their own dev role', score: 2, effects: { security: 15, velocity: -5 }, feedback: 'Keys pasted in chat end up in search, exports and screenshots. Their own short-lived SSO session is just as quick once set up, and their actions are traced to them.' },
            { label: 'Send it in a direct message instead of the channel', score: 0, effects: { security: -25 }, feedback: 'Still a long-lived secret copied into a chat tool, now acting as you. If anything goes wrong, CloudTrail says it was you.' },
            { label: 'Create a new IAM user just for them', score: 1, effects: { security: -10, velocity: -10 }, feedback: 'At least it is their own identity, but long-lived user keys are exactly what SSO and roles replaced. Ask how your company gives developers access.' }
          ] }
      ],
      outro: 'Three habits: **read the whole error**, grant the **narrowest** fix in code, and **never share or commit keys**.' }
  ],

  flashcards: [
    { q: 'IAM user vs IAM role?', a: 'A user is a permanent identity with long-lived credentials. A role is assumed by trusted principals and hands out temporary credentials that expire.' },
    { q: 'What are the main parts of an IAM policy statement?', a: 'Effect (Allow or Deny), Action (service:Operation), Resource (ARNs) and an optional Condition.' },
    { q: 'If one policy allows an action and another explicitly denies it, what happens?', a: 'Denied. An explicit deny always wins; with no allow at all, the default is an implicit deny.' },
    { q: 'What is a Lambda execution role?', a: 'The IAM role a Lambda function assumes. Its trust policy lets Lambda use it; its permissions policy says what the function’s code may do.' },
    { q: 'You committed an AWS access key. First step?', a: 'Deactivate or delete the key in IAM immediately, then tell your lead. Removing the commit is not enough.' },
    { q: 'Which four things does an AccessDenied message tell you?', a: 'Who called (the principal or role), the action, the resource ARN, and why (no allow, or an explicit deny).' }
  ],

  glossary: [
    { term: 'IAM', def: 'Identity and Access Management: the AWS service that defines identities (users and roles) and the policies saying what each may do.', like: 'A building’s security desk and its rulebook.', aka: ['Identity and Access Management', 'AWS IAM'] },
    { term: 'IAM user', def: 'A permanent AWS identity for one person or program, which can have a password and long-lived access keys.', like: 'A staff badge that works for years.' },
    { term: 'IAM role', def: 'An AWS identity with permissions but no long-lived credentials. Trusted principals assume it and get temporary keys.', like: 'A visitor lanyard handed out at reception and returned at the end of the day.', aka: ['assumed role', 'AssumeRole'] },
    { term: 'IAM policy', def: 'A JSON document of statements, each with an Effect, Actions, Resources and optional Conditions, that allows or denies AWS API calls.', like: 'The list of doors printed on the back of a badge.', aka: ['permissions policy', 'identity-based policy'] },
    { term: 'Trust policy', def: 'The policy on an IAM role that says who may assume it, such as the Lambda service or users from a particular account.', like: 'Reception’s list of who may collect a lanyard.' },
    { term: 'Execution role', def: 'The IAM role a Lambda function runs as. The AWS SDK in the function uses its temporary credentials automatically.', like: 'The lanyard a contractor wears while on site.', aka: ['Lambda execution role'] },
    { term: 'Access key (AWS)', def: 'A credential pair, an access key ID and a secret access key, used to sign API calls as an IAM user. Long-term key IDs start with AKIA.', like: 'A copy of someone’s front-door key: whoever holds it can walk in.', aka: ['AWS_ACCESS_KEY_ID', 'secret access key'] },
    { term: 'AccessDeniedException', def: 'The error AWS returns when IAM refuses a call. Its message names the caller, the action, the resource and the reason.', like: 'The door beeping red, with a printed slip saying why.', aka: ['AccessDenied', 'not authorized to perform'] }
  ],

  takeaways: [
    'Everything in AWS is denied until a policy explicitly allows it; an explicit deny always wins.',
    'Policies name **actions** (`service:Operation`), **resources** (ARNs) and optional **conditions**.',
    'Services use **roles**, not users. Give each the least privilege it needs, per environment.',
    'An AccessDenied message tells you who, what, where and why. Read all of it. Never commit keys.'
  ],

  links: [
    { label: 'AWS Documentation (IAM User Guide)', url: 'https://docs.aws.amazon.com/' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('aws-sdk-go', {
  eli5: 'The AWS SDK for Go is a library that turns ordinary Go function calls into signed requests to AWS, finding your credentials, retrying hiccups and handing back Go structs.',

  cards: [
    { kind: 'concept', title: 'From "call DynamoDB" to a working Go call',
      body: `The ticket says *"orders-api: save the delivery note to DynamoDB"*. Underneath, that means sending an HTTPS request to AWS that is **signed** with valid credentials, in the right region, in the exact format the service expects, and retried if AWS says "slow down".

        You will never write that by hand. The **AWS SDK for Go v2** does it: you call \`client.PutItem(ctx, input)\` and get a Go struct or an \`error\` back.

        It lives in modules under \`github.com/aws/aws-sdk-go-v2\`: a core \`aws\` package, a \`config\` package, and one package per service (\`service/dynamodb\`, \`service/s3\`, \`service/sqs\`…). If you see imports from \`aws-sdk-go\` **without** \`-v2\`, that is the older SDK, which AWS no longer supports: legacy code worth a ticket of its own.` },

    { kind: 'metaphor', title: 'A courier firm with a specialist per route',
      body: `Think of the SDK as a **courier firm**.

        - The **config** is the firm’s paperwork: which city depot (region) to deliver to, and the signed ID card (credentials) that proves who is sending.
        - Each **client** is a courier who knows one route by heart: one for DynamoDB, one for S3, one for SQS. They all carry the same ID card.
        - You hand a courier a filled-in form (an \`…Input\` struct). They stamp it, deliver it, **try again if the door is briefly shut**, and bring back the reply (an \`…Output\` struct).
        - The **context** is your instruction "give up if it is not done in two seconds".

        Where it breaks: real couriers get tired. Clients are cheap to keep around and safe to share between goroutines, so you create them once.` },

    { kind: 'code', title: 'Load config once, make a client per service',
      body: 'This is the start of nearly every Go service that uses AWS. Tap the highlighted lines.',
      code: { lang: 'go', src: `
        import (
            "github.com/aws/aws-sdk-go-v2/config"
            "github.com/aws/aws-sdk-go-v2/service/dynamodb"
            "github.com/aws/aws-sdk-go-v2/service/s3"
        )

        func main() {
            ctx := context.Background()
            cfg, err := config.LoadDefaultConfig(ctx,
                config.WithRegion("eu-west-2"))
            if err != nil {
                log.Fatalf("load aws config: %v", err)
            }

            db := dynamodb.NewFromConfig(cfg)
            files := s3.NewFromConfig(cfg)

            app := NewApp(db, files, os.Getenv("ORDERS_TABLE"))
            log.Fatal(app.Run(ctx))
        }`,
        notes: {
          9: '`LoadDefaultConfig` finds the region and credentials for you (next card). It does not contact AWS yet; it just gathers settings.',
          10: 'Region set in code. Often it is left out and comes from the environment instead (`AWS_REGION`), which Lambda sets automatically.',
          15: 'One **client per service**, all built from the same config. Create them **once** at startup: they are safe for concurrent use and reuse connections.',
          18: 'Pass clients into your code (dependency injection) instead of using globals. That is what makes testing easy later.'
        } } },

    { kind: 'steps', title: 'Where do the credentials come from?',
      body: 'You never pass keys to `LoadDefaultConfig`. It walks the **default credential chain** and uses the first source that works. Roughly in this order:',
      steps: [
        { title: 'Environment variables', body: '`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` and `AWS_SESSION_TOKEN`. **Lambda sets these for you** from the function’s execution role, so the same code just works there.' },
        { title: 'Shared config files', body: '`~/.aws/config` and `~/.aws/credentials`, using the profile named in `AWS_PROFILE`. This is how your laptop works, usually with an SSO profile.' },
        { title: 'Web identity token', body: 'Used by things like Kubernetes on AWS and CI pipelines that swap their own identity token for a role.' },
        { title: 'Container credentials', body: 'Containers on AWS’s container service get their task role’s keys from a local endpoint.' },
        { title: 'Instance metadata', body: 'A virtual machine (EC2 instance) gets its role’s keys from the machine’s metadata service.' }
      ] },

    { kind: 'example', title: 'Your laptop: SSO profile, then go run',
      body: 'Locally you sign in through single sign-on and pick a profile. The Go code is identical to what runs in Lambda; only the credential source differs.',
      code: { lang: 'sh', src: `
        aws configure sso                      # once: create a profile
        aws sso login --profile juniper-dev    # each morning
        export AWS_PROFILE=juniper-dev
        aws sts get-caller-identity            # which account and role?
        ORDERS_TABLE=juniper-orders-dev go run ./cmd/orders-api`,
        notes: {
          1: 'Asks for your company’s sign-in URL and lets you choose an account and role. Saved to `~/.aws/config`.',
          2: 'Opens a browser to sign in. You get **temporary** credentials, cached on disk; no keys to leak.',
          4: 'Prints the account ID and the role ARN you are using. Run it whenever you are unsure, before you touch anything.',
          5: 'Settings like the table name come from the environment, so the same binary works in dev and prod.'
        } } },

    { kind: 'code', title: 'Context, timeouts, retries and errors',
      body: `Every SDK call takes a \`context.Context\` first. The SDK already **retries** throttling, server errors and network blips a few times with [[exponential backoff]], so do not wrap calls in your own retry loop as well. Use the context to cap the total time.`,
      code: { lang: 'go', src: `
        func (s *DynamoOrderStore) Save(ctx context.Context, o Order) error {
            item, err := attributevalue.MarshalMap(o)
            if err != nil {
                return fmt.Errorf("marshal order: %w", err)
            }
            ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
            defer cancel()

            _, err = s.db.PutItem(ctx, &dynamodb.PutItemInput{
                TableName: aws.String(s.table),
                Item:      item,
            })
            var apiErr smithy.APIError
            if errors.As(err, &apiErr) {
                return fmt.Errorf("save order %s: %s: %w",
                    o.ID, apiErr.ErrorCode(), err)
            }
            return err
        }`,
        notes: {
          2: 'A helper from the SDK’s DynamoDB `attributevalue` package turns a struct into DynamoDB’s item format. More in the DynamoDB module.',
          6: 'The deadline covers the call **and its retries**. Without it, a slow AWS call holds your request open until something else times out.',
          9: 'Every operation follows the same shape: a method named after the API operation, taking an `…Input` struct, returning an `…Output`.',
          10: '`aws.String` turns a string into a `*string`. Input fields are pointers so the SDK can tell "not set" from "empty".',
          13: '`smithy.APIError` (from `github.com/aws/smithy-go`) gives you the AWS error code, such as `ThrottlingException` or `AccessDeniedException`.',
          15: 'Wrap with `%w` and add context, so the log line says *which order* failed and *why*.'
        } } },

    { kind: 'code', title: 'Pagination: AWS hands you one page at a time',
      body: 'List and query operations return results in **pages**. S3’s `ListObjectsV2`, for example, returns up to 1,000 keys per call. The SDK’s **paginators** do the page-turning for you.',
      code: { lang: 'go', src: `
        func (e *Exports) Keys(ctx context.Context, prefix string) ([]string, error) {
            p := s3.NewListObjectsV2Paginator(e.client, &s3.ListObjectsV2Input{
                Bucket: aws.String(e.bucket),
                Prefix: aws.String(prefix),
            })
            var keys []string
            for p.HasMorePages() {
                page, err := p.NextPage(ctx)
                if err != nil {
                    return nil, fmt.Errorf("list %s: %w", prefix, err)
                }
                for _, obj := range page.Contents {
                    keys = append(keys, aws.ToString(obj.Key))
                }
            }
            return keys, nil
        }`,
        notes: {
          2: 'Most list and query operations have a `New…Paginator` constructor in the service package.',
          7: '`HasMorePages` is true until AWS stops sending a "continue from here" token.',
          8: 'Each `NextPage` is one real API call. A million objects means a thousand calls, so think before listing a huge bucket.',
          13: '`aws.ToString` safely turns a `*string` back into a `string` (empty if nil).'
        } } },

    { kind: 'code', title: 'Hide AWS behind your own interface',
      body: 'Your handlers should not know DynamoDB exists. Depend on a small interface you own; the real implementation uses the SDK, and tests use a fake. This is the Go habit of "accept interfaces" applied to AWS.',
      code: { lang: 'go', src: `
        // Handlers depend on this, not on the SDK.
        type OrderStore interface {
            Save(ctx context.Context, o Order) error
            Get(ctx context.Context, id string) (Order, error)
        }

        // Real: DynamoOrderStore (previous card) wraps *dynamodb.Client.

        // Test: a map in memory, no AWS, no network.
        type fakeStore struct{ orders map[string]Order }

        func (f *fakeStore) Save(_ context.Context, o Order) error {
            f.orders[o.ID] = o
            return nil
        }

        func (f *fakeStore) Get(_ context.Context, id string) (Order, error) {
            o, ok := f.orders[id]
            if !ok {
                return Order{}, ErrNotFound
            }
            return o, nil
        }`,
        notes: {
          2: 'Named after what your service needs (storing orders), not after the AWS operation. Small interfaces are easy to fake.',
          10: 'A **[[fake]]**: a tiny working stand-in. Handler tests run in milliseconds and never fail because the Wi-Fi did.',
          20: 'Return your own sentinel error, not an AWS one, so callers can check `errors.Is(err, ErrNotFound)` without importing the SDK.'
        } },
      note: 'Some teams instead define an interface with just the SDK methods they call (`PutItem`, `GetItem`) and fake that. It works, but fakes of AWS-shaped inputs are clumsier to write. Teams differ; follow your codebase.' },

    { kind: 'realworld', title: 'Local emulators: handy, not identical',
      body: `Sometimes you want to run against something *like* AWS without an account: on a plane, in CI, or to test the real SDK calls.

        - **DynamoDB Local** is a downloadable version of DynamoDB from AWS, often run in Docker.
        - **LocalStack** is a third-party tool that emulates many AWS services on your machine.

        You point a client at them by overriding its endpoint:

        \`\`\`go
        db := dynamodb.NewFromConfig(cfg, func(o *dynamodb.Options) {
            o.BaseEndpoint = aws.String("http://localhost:8000")
        })
        \`\`\`

        Know the limits: emulators usually do **not** check IAM permissions like real AWS, and edge cases can differ. A common split: fakes for unit tests, an emulator for a few integration tests, and a real dev account to prove permissions and wiring.` },

    { kind: 'tip', title: 'What to search for',
      body: `Useful searches when wiring up AWS in Go:

        - \`aws-sdk-go-v2 LoadDefaultConfig\`
        - \`aws-sdk-go-v2 credential provider chain\`
        - \`aws-sdk-go-v2 paginator\` (plus the operation, e.g. \`ListObjectsV2\`)
        - \`aws-sdk-go-v2 retry max attempts\`
        - \`smithy-go APIError ErrorCode\`
        - \`aws-sdk-go-v2 BaseEndpoint localstack\`

        Read the **AWS SDK for Go v2 Developer Guide** on docs.aws.amazon.com, and each service package’s documentation on pkg.go.dev (search for the package path, such as \`aws-sdk-go-v2/service/s3\`). The \`context\` package docs on pkg.go.dev explain deadlines and cancellation.` }
  ],

  activities: [
    { type: 'cloze', after: 2, code: true, text: `cfg, err := config.{{LoadDefaultConfig}}(ctx)
      if err != nil {
          return err
      }
      queue := sqs.{{NewFromConfig}}(cfg)`,
      distractors: ['LoadConfig', 'NewClient', 'Connect', 'Open'],
      explain: 'Every v2 service package has a `NewFromConfig` constructor that takes the shared `aws.Config` built by `config.LoadDefaultConfig`.' },

    { type: 'tf', after: 3, statement: 'Inside Lambda you must read access keys from a secret and pass them to `config.LoadDefaultConfig` yourself.', answer: false,
      explain: 'Lambda puts the execution role’s temporary credentials into environment variables, and the default credential chain finds them. The same code that uses your SSO profile locally works unchanged in Lambda.' },

    { type: 'mcq', after: 6, q: 'A monthly export job reports "1,000 files exported", but the bucket prefix holds about 4,300 files. What is the most likely bug?',
      options: ['It called ListObjectsV2 once and never asked for the next page', 'S3 only stores 1,000 objects under any one prefix', 'The context deadline cancelled the call after 1,000 objects', 'The IAM role is only allowed to list the first 1,000 keys'],
      answer: 0,
      why: [null, 'There is no such limit on objects per prefix; the limit is per page of results.', 'A cancelled call returns an error, not a neat round number of results.', 'IAM allows or denies the action; it does not cap result counts.'],
      explain: 'A suspiciously round number is the classic sign of a missed page. Use the paginator (`HasMorePages` / `NextPage`) so every page is fetched.' },

    { type: 'short', q: 'On an SDK paginator, which method do you call inside the loop to fetch the next page of results?', accept: ['NextPage', 'p.NextPage'], hint: 'It pairs with HasMorePages.',
      explain: '`for p.HasMorePages() { page, err := p.NextPage(ctx) … }`. Each call is one real API request.' },

    { type: 'spot', prompt: 'This works on the author’s laptop. Tap the line that must never reach the repository.',
      code: { lang: 'go', src: `
        func newDynamo(ctx context.Context) (*dynamodb.Client, error) {
            creds := credentials.NewStaticCredentialsProvider(
                "AKIAEXAMPLEEXAMPLE", "wJalrEXAMPLEKEY", "")
            cfg, err := config.LoadDefaultConfig(ctx,
                config.WithRegion("eu-west-2"),
                config.WithCredentialsProvider(creds),
            )
            if err != nil {
                return nil, err
            }
            return dynamodb.NewFromConfig(cfg), nil
        }` },
      lines: [3],
      explain: 'Line 3 hard-codes an access key and secret into source code. Anyone who can read the repo can act as that user. Delete the static provider and let the default credential chain find SSO credentials locally and the execution role in Lambda.' },

    { type: 'ab', q: 'Which is the better place to create the DynamoDB client in an HTTP service?',
      a: { lang: 'go', label: 'Per request', src: `
        func (h *Handler) GetOrder(w http.ResponseWriter, r *http.Request) {
            cfg, _ := config.LoadDefaultConfig(r.Context())
            db := dynamodb.NewFromConfig(cfg)
            order, err := getOrder(r.Context(), db, r.PathValue("id"))
            // …
        }` },
      b: { lang: 'go', label: 'Once at startup', src: `
        type Handler struct{ store OrderStore }

        func (h *Handler) GetOrder(w http.ResponseWriter, r *http.Request) {
            order, err := h.store.Get(r.Context(), r.PathValue("id"))
            // …
        }` },
      answer: 'b',
      explain: 'Loading config and building a client on every request wastes time and connections, and the ignored error hides failures. Build clients once, wrap them in your own `OrderStore`, and inject it, which also lets tests use a fake instead.' },

    { type: 'bucket', prompt: 'Which kind of test fits each check best?', buckets: ['Unit test with a fake', 'Local emulator', 'Real dev account'],
      items: [['The handler returns 404 when the order does not exist', 0], ['Bad JSON in the request body gives a 400', 0], ['Our PutItem input is accepted by a DynamoDB-compatible API', 1], ['Paging through 5,000 test objects works offline in CI', 1], ['The Lambda’s execution role can really write the table', 2], ['A smoke test after deploying to dev', 2]],
      explain: 'Fakes test your logic quickly. Emulators test that real SDK calls are well-formed without an account. Only real AWS proves IAM permissions and the deployed wiring.' },

    { type: 'order', prompt: 'You are starting work on a laptop. Put the steps in order before running orders-api against dev.',
      items: ['aws sso login --profile juniper-dev', 'export AWS_PROFILE=juniper-dev', 'aws sts get-caller-identity to confirm the account', 'go run ./cmd/orders-api with ORDERS_TABLE set'],
      explain: 'Sign in, choose the profile, **check where you are**, then run. The SDK’s default chain picks up the profile from `AWS_PROFILE`.' },

    { type: 'scenario', title: 'The slow reminders endpoint', intro: 'The `notifications` service has a new endpoint that loads a patient’s reminders from DynamoDB. Under load testing in dev, some requests hang for a long time and then fail.',
      meters: { reliability: 55, 'test speed': 50 },
      steps: [
        { text: 'Logs show occasional `ThrottlingException` errors from DynamoDB. A teammate suggests wrapping every SDK call in a loop that retries five times. You…',
          choices: [
            { label: 'Rely on the SDK’s built-in retries, set a context timeout per call, and tune max attempts in config if needed', score: 2, effects: { reliability: 25 }, feedback: 'The SDK already retries throttles with backoff. Your own loop on top would multiply attempts (a retry storm) and make throttling worse. A timeout bounds how long a user waits.' },
            { label: 'Add the five-retry loop around each call', score: 0, effects: { reliability: -20 }, feedback: 'Five of yours times the SDK’s own attempts per call: under throttling you now send far more requests than before, and slow requests get slower.' },
            { label: 'Catch ThrottlingException and return 500 immediately', score: 1, effects: { reliability: -5 }, feedback: 'At least it fails fast, but the SDK had already retried. Returning a clear 503 with a retry hint is kinder to callers.' }
          ] },
        { text: 'The endpoint’s tests call the real dev table. They take minutes in CI and fail whenever the network blips. What now?',
          choices: [
            { label: 'Put DynamoDB behind a `ReminderStore` interface and test handlers with a fake', score: 2, effects: { 'test speed': 35, reliability: 5 }, feedback: 'Handler tests now run in milliseconds. Keep a small number of integration tests against an emulator or the dev account for the SDK wiring itself.' },
            { label: 'Delete the slow tests', score: 0, effects: { 'test speed': 30, reliability: -25 }, feedback: 'Fast, and now nothing checks the handler at all. Change *what* the tests depend on, not whether they exist.' },
            { label: 'Run them only on the main branch at night', score: 1, effects: { 'test speed': 15, reliability: -10 }, feedback: 'CI is faster, but breakages are found a day late by someone else. A fake gives fast feedback on every PR.' }
          ] },
        { text: 'In review you notice `config.LoadDefaultConfig` and `dynamodb.NewFromConfig` are called inside the HTTP handler. Your comment:',
          choices: [
            { label: '"Could we build the client once in main and inject it? It is safe to share and saves setup on every request."', score: 2, effects: { reliability: 10 }, feedback: 'Specific, kind and explains why. Exactly the sort of review comment people thank you for.' },
            { label: '"This is wrong."', score: 0, effects: {}, feedback: 'True-ish, but unhelpful. Say what to change and why.' },
            { label: 'Say nothing; it works', score: 1, effects: { reliability: -5 }, feedback: 'It works, slowly and wastefully. Reviews are where these habits spread, in both directions.' }
          ] }
      ],
      outro: 'The SDK pattern in one line: **config once, a client per service, context on every call, and your own interface in front.**' }
  ],

  flashcards: [
    { q: 'What does `config.LoadDefaultConfig` do?', a: 'Builds an `aws.Config` by finding the region and credentials from the default chain (env vars, profile files, roles). Clients are made from it.' },
    { q: 'How do you create a client for a service in Go SDK v2?', a: 'Call the service package’s `NewFromConfig(cfg)`, e.g. `s3.NewFromConfig(cfg)`. Do it once at startup and reuse it.' },
    { q: 'Does the Go SDK retry failed calls?', a: 'Yes. It retries throttling, server errors and network errors a few times with backoff. Cap total time with a context deadline.' },
    { q: 'Why use paginators?', a: 'List and query APIs return results a page at a time. A paginator keeps calling until there are no more pages.' },
    { q: 'How do you get the AWS error code from an SDK error?', a: 'Use `errors.As(err, &apiErr)` with a `smithy.APIError`, then `apiErr.ErrorCode()`.' },
    { q: 'Why wrap AWS calls behind your own interface?', a: 'So handlers do not depend on the SDK, and tests can use a fast in-memory fake instead of real AWS.' }
  ],

  glossary: [
    { term: 'AWS SDK for Go v2', def: 'AWS’s official Go library for calling its services, under github.com/aws/aws-sdk-go-v2, with one package per service.', like: 'A courier firm that knows every AWS address.', aka: ['aws-sdk-go-v2', 'Go SDK v2'] },
    { term: 'aws.Config', def: 'The struct holding the region, credentials and retry settings shared by every service client you create from it.', like: 'The courier firm’s paperwork and ID card.', aka: ['LoadDefaultConfig'] },
    { term: 'Default credential chain', def: 'The ordered list of places the SDK looks for credentials: environment variables, profile files, then role-based sources.', like: 'Checking your pocket, then your bag, then the drawer for your keys.', aka: ['credential provider chain'] },
    { term: 'AWS profile', def: 'A named set of settings in ~/.aws/config, often an SSO sign-in to one account and role, chosen with AWS_PROFILE.', like: 'A saved login for one particular building.', aka: ['AWS_PROFILE', 'named profile'] },
    { term: 'Service client', def: 'An object for one AWS service, such as *dynamodb.Client, whose methods match that service’s API operations.', like: 'The courier who knows one route.', aka: ['NewFromConfig'] },
    { term: 'Paginator', def: 'An SDK helper that repeatedly calls a list or query operation, following continuation tokens until every page is read.', like: 'Someone who keeps turning pages until the book ends.', aka: ['NextPage', 'HasMorePages'] },
    { term: 'smithy.APIError', def: 'The Go interface for errors returned by an AWS service, exposing the error code and message.', like: 'The reason code printed on a returned parcel.', aka: ['ErrorCode'] },
    { term: 'LocalStack', def: 'A third-party tool that emulates many AWS services on your own machine for development and tests.', like: 'A flight simulator for AWS.', aka: ['DynamoDB Local', 'local emulator'] }
  ],

  takeaways: [
    'Load `aws.Config` once; build one client per service with `NewFromConfig`; reuse them.',
    'Never put keys in code: the default chain finds SSO creds locally and the role in Lambda.',
    'Pass a context with a deadline to every call; the SDK already retries.',
    'Use paginators for lists, and hide AWS behind your own small interface so tests use fakes.'
  ],

  links: [
    { label: 'Go package docs: context', url: 'https://pkg.go.dev/context' },
    { label: 'AWS Documentation (SDK for Go v2 Developer Guide)', url: 'https://docs.aws.amazon.com/' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('aws-config-secrets', {
  eli5: 'Settings that change between dev and prod live outside the code, ordinary ones in environment variables and secret ones in AWS’s locked stores, and the whole setup is written down as code so it can be rebuilt.',

  cards: [
    { kind: 'concept', title: 'The API key that lives in the code',
      body: 'A chore ticket lands. It looks small. It touches three ideas this lesson covers: **where settings live**, **where secrets live**, and **how the infrastructure itself is defined**. Tap the lines.',
      code: { lang: 'text', src: `
        ADDR-88  Move postcode API key out of the code
        address-lookup has the supplier key as a Go constant.
        Store it in Parameter Store as a SecureString,
          one per env: /address-lookup/{env}/api-key
        Grant the address-lookup-{env} role read access (Terraform).
        Supplier will rotate keys quarterly from next year.
        AC: no secrets in the repo or in plain env vars.`,
        notes: {
          2: 'Anyone with read access to the repo, today or in any old clone, has the key. That is the problem being fixed.',
          3: '**Parameter Store** is AWS’s settings store. A **SecureString** is a parameter stored encrypted.',
          4: 'One value **per environment**, found by a predictable name. The `{env}` part becomes `dev`, `staging` or `prod`.',
          5: 'The infrastructure (the parameter and the IAM permission) is defined in **Terraform**, an infrastructure-as-code tool, not clicked in the console.',
          6: '**Rotation** means swapping the key for a new one regularly. Your code must cope with the value changing.',
          7: 'The acceptance criterion: what "done" means. "Plain env vars" are ruled out too; you will see why.'
        } } },

    { kind: 'metaphor', title: 'The noticeboard and the key safe',
      body: `Think about how a clinic runs.

        - **The noticeboard** by the door: opening hours, which room is which. Everyone can read it, and it differs per site. That is **environment variables**: plain settings handed to a program when it starts.
        - **The filing cabinet with some locked drawers**: shared reference information, a few drawers needing a key. That is **Parameter Store**.
        - **The key safe with a visitors’ book** where the locks get changed on a schedule: that is **Secrets Manager**, built for passwords that must rotate.

        Nobody tapes the drug-cupboard key to the noticeboard. Yet that is exactly what a password in an environment variable, or worse in the code, amounts to.

        Where it breaks: a real noticeboard is public. Environment variables are only visible to people with access to the function’s settings, but that is usually far more people than should see a secret.` },

    { kind: 'code', title: 'Environment variables: plain settings, read once',
      body: 'Lambda, containers and your terminal can all pass **[[environment variables|Environment variable]]** to a program. Read them once at startup into a struct, and **fail fast** if something required is missing.',
      code: { lang: 'go', src: `
        type Config struct {
            Env         string // "dev", "staging" or "prod"
            OrdersTable string
            APIKeyParam string // the parameter's NAME, not the key
            LogLevel    string
        }

        func LoadConfig() (Config, error) {
            c := Config{
                Env:         os.Getenv("ENV"),
                OrdersTable: os.Getenv("ORDERS_TABLE"),
                APIKeyParam: os.Getenv("API_KEY_PARAM"),
                LogLevel:    os.Getenv("LOG_LEVEL"),
            }
            if c.Env == "" || c.OrdersTable == "" || c.APIKeyParam == "" {
                return Config{}, errors.New("ENV, ORDERS_TABLE and API_KEY_PARAM are required")
            }
            return c, nil
        }`,
        notes: {
          3: 'Table names differ per environment, so they come from outside: `juniper-orders-dev` in dev, `juniper-orders-prod` in prod. Same binary everywhere.',
          4: 'A neat pattern: the env var holds **where to find** the secret, never the secret itself.',
          16: 'Crash at startup with a clear message, rather than failing mysteriously on the first request an hour later.'
        } },
      note: 'Plain env vars are fine for non-secret settings. They are a poor home for secrets: anyone who can view the function’s configuration can read them, and they tend to leak into templates and logs.' },

    { kind: 'compare', title: 'Three homes for configuration',
      body: 'A rough guide. Teams differ, and the line between the last two is blurry for secrets that never rotate.',
      cols: ['Env variables', 'Parameter Store', 'Secrets Manager'],
      rows: [
        ['Good for', 'Table names, log level, feature switches', 'Shared settings and simple secrets (SecureString)', 'Passwords and keys that must rotate'],
        ['Encrypted secret values', 'No (just plain settings)', 'Yes, SecureString via AWS KMS', 'Yes, always'],
        ['Rotation', 'Redeploy to change', 'Manual: write a new value', 'Built in, on a schedule'],
        ['Who can read', 'Anyone who can view the function', 'Controlled per parameter by IAM', 'Controlled per secret by IAM'],
        ['Cost', 'Free', 'Standard parameters: no extra charge', 'Charged per secret and per call'],
        ['From Go', '`os.Getenv`', '`ssm` client: `GetParameter`', '`secretsmanager` client: `GetSecretValue`']
      ] },

    { kind: 'code', title: 'Reading a SecureString at startup',
      body: 'Fetch secrets **once at startup** (or cache them with an expiry), not on every request: each read is an API call with its own latency and limits.',
      code: { lang: 'go', src: `
        func loadAPIKey(ctx context.Context, cfg aws.Config, name string) (string, error) {
            client := ssm.NewFromConfig(cfg)
            out, err := client.GetParameter(ctx, &ssm.GetParameterInput{
                Name:           aws.String(name),
                WithDecryption: aws.Bool(true),
            })
            if err != nil {
                return "", fmt.Errorf("get parameter %s: %w", name, err)
            }
            return aws.ToString(out.Parameter.Value), nil
        }

        // Secrets Manager looks almost the same:
        //   sm.GetSecretValue(ctx, &secretsmanager.GetSecretValueInput{
        //       SecretId: aws.String("orders-api/prod/db"),
        //   })  → out.SecretString (often a JSON document)`,
        notes: {
          4: 'The name comes from config: `/address-lookup/prod/api-key`. The code never contains the value.',
          5: 'Without this, a SecureString comes back still encrypted. The role also needs permission to use the **KMS** key that encrypts it (KMS is AWS’s Key Management Service).',
          8: 'Wrap the error with the parameter **name**, never the value. A typo in the name or a missing IAM allow shows up here.',
          15: 'Secrets Manager values are often JSON with several fields, e.g. `{"username": …, "password": …}`.'
        } } },

    { kind: 'example', title: 'Names that say which environment',
      body: `Consistent per-environment names make code, permissions and tickets predictable. A typical scheme:

        | Thing | dev | prod |
        |---|---|---|
        | Lambda | \`orders-api-dev\` | \`orders-api-prod\` |
        | Table | \`juniper-onboarding-dev\` | \`juniper-onboarding-prod\` |
        | Parameter | \`/orders-api/dev/api-key\` | \`/orders-api/prod/api-key\` |
        | Role | \`orders-api-dev-role\` | \`orders-api-prod-role\` |

        Parameter names are **hierarchical paths**, which pays off twice: \`GetParametersByPath\` can load everything under \`/orders-api/prod/\` in one go, and an IAM policy can allow exactly \`…:parameter/orders-api/prod/*\` so the prod role can read prod settings and nothing else.

        When a ticket says \`juniper-onboarding-{env}\`, read it as "the same thing, once per environment".` },

    { kind: 'sequence', title: 'How Secrets Manager rotates a password',
      body: 'Rotation swaps a secret for a new one without downtime. For a database password it works roughly like this; a Lambda function you (or AWS) provide does the work.',
      actors: ['Secrets Manager', 'Rotation Lambda', 'Database', 'orders-api'],
      steps: [
        { at: 0, label: 'schedule fires', note: 'Rotation runs on a schedule you set, or on demand.' },
        { from: 0, to: 1, label: 'create a new version', note: 'The rotation function generates a new password and stores it as a **pending** version (label `AWSPENDING`).' },
        { from: 1, to: 2, label: 'set the new password', note: 'It changes the password in the database itself.' },
        { from: 1, to: 2, label: 'test sign-in', note: 'It checks that the new password really works before anyone relies on it.' },
        { from: 1, to: 0, label: 'promote to AWSCURRENT', note: 'The new version becomes **current**; the old one is kept as `AWSPREVIOUS` for a while.' },
        { from: 3, to: 0, label: 'GetSecretValue (cache expired)', note: 'Your service picks up the new value the next time it refreshes. If it **never** refreshes, it breaks once the old password stops working.' }
      ] },

    { kind: 'pitfall', title: 'Secrets leak sideways',
      body: `Secrets rarely leak because someone publishes them. They leak sideways:

        - **Logged**: \`slog.Info("config", "cfg", cfg)\` prints every field, key included, into logs many people can read.
        - **In error messages**: wrapping an HTTP error that echoes the request URL with \`?api_key=…\` in it.
        - **In infrastructure code**: a password typed into a template, now in git history. Reference the secret by name instead.
        - **Cached forever**: read at startup and never refreshed, so the first rotation causes an outage. Refresh on a timer, or re-fetch once when the downstream says 401.

        If a secret does leak: rotate it first, then clean up. A leaked secret is only safe once it no longer works.` },

    { kind: 'compare', title: 'Infrastructure as code on AWS',
      body: 'Tables, roles, parameters and functions should be defined in files, reviewed in PRs and applied by a pipeline: **[[infrastructure as code]]**. You will meet one of these three. Which is best is a genuine, long-running debate; use what your team uses.',
      cols: ['CloudFormation', 'AWS CDK', 'Terraform'],
      rows: [
        ['You write', 'YAML or JSON templates', 'Real code (TypeScript, Python, Go…)', 'HCL, Terraform’s own language'],
        ['Made by', 'AWS', 'AWS; it generates CloudFormation', 'HashiCorp'],
        ['Unit of deployment', 'A stack', 'Stacks (via CloudFormation)', 'A workspace with a state file'],
        ['Preview a change', 'Change set', '`cdk diff`', '`terraform plan`'],
        ['Beyond AWS', 'AWS only', 'AWS only', 'Many providers (GitHub, other clouds…)']
      ],
      note: 'You may also see **AWS SAM** (Serverless Application Model): a CloudFormation shorthand for Lambda-heavy apps. Whatever the tool, the rule is the same: change it in code, not by clicking.' },

    { kind: 'tip', title: 'What to search for',
      body: `Searches for config and secrets work:

        - \`ssm GetParameter WithDecryption aws-sdk-go-v2\`
        - \`parameter store vs secrets manager\`
        - \`secrets manager rotation lambda\`
        - \`iam policy ssm parameter path\`
        - \`lambda environment variables\`
        - \`terraform aws_ssm_parameter\` (or \`cdk\` / \`cloudformation\` plus the resource)

        Read the **AWS Systems Manager User Guide** (the Parameter Store section), the **AWS Secrets Manager User Guide**, and your team’s IaC tool docs: the **AWS CloudFormation User Guide**, the **AWS CDK Developer Guide**, or Terraform’s AWS provider documentation. The \`os\` package docs on pkg.go.dev cover \`Getenv\` and \`LookupEnv\`.` }
  ],

  activities: [
    { type: 'tf', after: 2, statement: 'Lambda environment variables are encrypted at rest, so they are a good place for the production database password.', answer: false,
      explain: 'Encrypted at rest is not the same as hidden. Anyone who can view the function’s configuration sees the value in plain text, and it ends up in templates. Store the secret in Secrets Manager or as a SecureString and put only its **name** in the env var.' },

    { type: 'bucket', after: 3, prompt: 'Where would you keep each setting?', buckets: ['Plain environment variable', 'Parameter Store', 'Secrets Manager'],
      items: [['The DynamoDB table name for this environment', 0], ['LOG_LEVEL=info', 0], ['The address-lookup base URL shared by four services', 1], ['A feature setting several services read at startup', 1], ['Database credentials that rotate automatically every month', 2], ['A partner OAuth client secret rotated by a Lambda', 2]],
      explain: 'Non-secret, per-deployment settings: env vars. Shared settings and simple secrets: Parameter Store. Secrets that must rotate on a schedule: Secrets Manager, which has rotation built in.' },

    { type: 'cloze', after: 5, code: true, text: `out, err := client.GetParameter(ctx, &ssm.GetParameterInput{
          Name:           aws.String("/address-lookup/" + env + "/api-key"),
          {{WithDecryption}}: aws.Bool(true),
      })
      key := aws.{{ToString}}(out.Parameter.Value)`,
      distractors: ['Decrypt', 'Secure', 'String', 'Deref'],
      explain: '`WithDecryption: true` returns a SecureString decrypted (the role needs KMS permission too). `aws.ToString` turns the returned `*string` into a `string`.' },

    { type: 'spot', prompt: 'This is the prod configuration for orders-api. Tap the line that will cause trouble.',
      code: { lang: 'text', src: `
        ENV=prod
        ORDERS_TABLE=juniper-orders-prod
        API_KEY_PARAM=/orders-api/prod/api-key
        NOTIFY_QUEUE_URL=https://sqs.eu-west-2.amazonaws.com/123456789012/notifications-dev
        LOG_LEVEL=info` },
      lines: [4],
      explain: 'Prod is sending messages to the **dev** notifications queue. Real patients’ notifications would vanish into a test environment. Copy-pasted per-environment config is a classic source of bugs; generating it from one `env` value in IaC prevents it.' },

    { type: 'ab', q: 'You want a startup log line to help debugging. Which is better?',
      a: { lang: 'go', label: 'Chosen fields', src: `
        slog.Info("config loaded",
            "env", cfg.Env,
            "ordersTable", cfg.OrdersTable,
            "apiKeyParam", cfg.APIKeyParam,
        )` },
      b: { lang: 'go', label: 'Whole struct', src: `
        apiKey, _ := loadAPIKey(ctx, awsCfg, cfg.APIKeyParam)
        cfg.APIKey = apiKey
        slog.Info("config loaded", "cfg", cfg)` },
      answer: 'a',
      explain: 'Logging the whole struct prints the API key into CloudWatch, where far more people can read it than can read the secret store. It also ignores the error from loading the key. Log the non-secret fields you need, by name.' },

    { type: 'order', prompt: 'Put a Secrets Manager rotation in order.',
      items: ['The schedule triggers rotation', 'A new password is created as the pending version', 'The new password is set in the database', 'Sign-in with the new password is tested', 'The new version is promoted to current', 'Services pick it up when their cache refreshes'],
      explain: 'Create, set, test, promote: the new password is proven before anything depends on it. The last step is your code’s job, which is why secrets should be cached with an expiry rather than forever.' },

    { type: 'match', prompt: 'Match each infrastructure-as-code term to what it is.',
      pairs: [['CloudFormation', 'AWS’s YAML/JSON templates, deployed as stacks'], ['AWS CDK', 'Real code that generates CloudFormation'], ['Terraform', 'HCL files plus a state file, many providers'], ['AWS SAM', 'A CloudFormation shorthand for serverless apps'], ['terraform plan', 'Shows what would change before applying it']] },

    { type: 'mcq', q: 'A ticket says: "Add a `/notifications/prod/sender-email` parameter." Your team uses Terraform. What do you do?',
      options: ['Add it to the Terraform code in a PR and let the pipeline apply it', 'Create it in the prod console now, then add it to Terraform later', 'Hard-code the email in Go, since an email address is not a secret', 'Put it in your local ~/.aws/config so the service can find it'],
      answer: 0,
      why: [null, 'Clicked changes drift from the code, and the next apply may delete or overwrite them.', 'It changes per environment, so it belongs in config, not in the binary.', 'That file only configures your own CLI and SDK credentials on your laptop.'],
      explain: 'With infrastructure as code, the code is the source of truth: reviewed, repeatable and identical across environments. Console changes create **drift** that surprises the next person.' },

    { type: 'scenario', title: 'Getting the key out of the code', intro: 'You picked up ADDR-88: move the postcode supplier’s API key out of `address-lookup`’s Go code. Meters show how safe and how healthy prod is.',
      meters: { security: 30, uptime: 90 },
      steps: [
        { text: 'Where should the key live now?',
          choices: [
            { label: 'A SecureString at `/address-lookup/{env}/api-key`, with only its name in an env var', score: 2, effects: { security: 35 }, feedback: 'Encrypted, controlled by IAM, one per environment, and the code only knows where to look. Exactly what the ticket asked.' },
            { label: 'A Lambda environment variable called API_KEY', score: 1, effects: { security: 10 }, feedback: 'Out of the repo, which is progress, but readable by anyone who can view the function, and the AC rules it out.' },
            { label: 'A file `secrets.json` in the repo, added to the deployment bundle', score: 0, effects: { security: -20 }, feedback: 'Still in git. Moving a secret to another file in the same repo changes nothing.' }
          ] },
        { text: 'Now the role needs read access. In the Terraform PR, which resource do you allow `ssm:GetParameter` on?',
          choices: [
            { label: '`arn:aws:ssm:eu-west-2:123456789012:parameter/address-lookup/prod/*` for the prod role', score: 2, effects: { security: 15 }, feedback: 'The prod role reads prod address-lookup settings and nothing else. Hierarchical names make least privilege easy.' },
            { label: '`arn:aws:ssm:eu-west-2:123456789012:parameter/*`', score: 0, effects: { security: -20 }, feedback: 'Now address-lookup can read every team’s parameters, including other services’ secrets.' },
            { label: '`…parameter/address-lookup/*` for both dev and prod roles', score: 1, effects: { security: -5 }, feedback: 'Close, but the dev role can now read the prod key. Scope each role to its own environment.' }
          ] },
        { text: 'Months later the supplier rotates the key. The new value is in Parameter Store, but prod starts returning errors: the supplier answers **401 Unauthorized**.',
          choices: [
            { label: 'Cache the key with an expiry, and re-fetch once when the supplier returns 401', score: 2, effects: { uptime: 10, security: 5 }, feedback: 'The service heals itself within minutes of any future rotation, without a redeploy.' },
            { label: 'Redeploy prod so every instance reloads the key', score: 1, effects: { uptime: -10 }, feedback: 'It fixes today’s outage. The same thing will happen next quarter, though, unless the code learns to refresh.' },
            { label: 'Ask the supplier to switch back to the old key for good', score: 0, effects: { uptime: -20, security: -15 }, feedback: 'Rotation exists to limit the damage of a leak. Defeating it to hide a code problem moves the risk, not the bug.' }
          ] }
      ],
      outro: 'The recipe: **settings in env vars, secrets in a store by name, least-privilege access per environment, and code that survives rotation.**' }
  ],

  flashcards: [
    { q: 'What belongs in plain environment variables, and what does not?', a: 'Non-secret settings like table names and log level. Not secrets: anyone who can view the function’s configuration can read them.' },
    { q: 'Parameter Store vs Secrets Manager?', a: 'Parameter Store: cheap settings store, SecureString for simple secrets. Secrets Manager: built for secrets, with built-in scheduled rotation, charged per secret.' },
    { q: 'What does WithDecryption do in GetParameter?', a: 'Returns a SecureString parameter decrypted. The caller also needs permission to use the KMS key.' },
    { q: 'Why name parameters like /orders-api/prod/api-key?', a: 'The path shows service and environment, lets you load a whole prefix at once, and lets IAM allow just one environment’s parameters.' },
    { q: 'What must your code do to survive secret rotation?', a: 'Not cache the secret forever: refresh it on an expiry, or re-fetch when the downstream rejects the old one.' },
    { q: 'CloudFormation, CDK, Terraform in one line each?', a: 'CloudFormation: AWS YAML/JSON templates as stacks. CDK: code that generates CloudFormation. Terraform: HCL plus a state file, many providers.' }
  ],

  glossary: [
    { term: 'Parameter Store', def: 'A feature of AWS Systems Manager that stores configuration values under hierarchical names, optionally encrypted.', like: 'A filing cabinet with a few locked drawers.', aka: ['SSM Parameter Store', 'SSM', 'Systems Manager Parameter Store'] },
    { term: 'SecureString', def: 'A Parameter Store parameter whose value is stored encrypted with an AWS KMS key and decrypted on request.', like: 'A locked drawer in the filing cabinet.' },
    { term: 'AWS Secrets Manager', def: 'An AWS service for storing secrets such as passwords and API keys, with access control, audit and scheduled rotation.', like: 'A key safe whose locks are changed on a schedule.' },
    { term: 'Secret rotation', def: 'Replacing a secret with a new value on a schedule or after a leak, so an old copy stops working.', like: 'Changing the locks every so often.', aka: ['rotate a secret', 'AWSCURRENT', 'AWSPENDING'] },
    { term: 'AWS KMS', def: 'Key Management Service: AWS’s service that holds encryption keys and encrypts or decrypts data for other services.', like: 'The master-key cabinet that other locks depend on.', aka: ['KMS', 'Key Management Service'] },
    { term: 'CloudFormation', def: 'AWS’s infrastructure-as-code service: YAML or JSON templates describing resources, deployed and updated as stacks.', like: 'A blueprint AWS builds from.', aka: ['CFN', 'change set'] },
    { term: 'AWS CDK', def: 'The AWS Cloud Development Kit: define infrastructure in a programming language, which it turns into CloudFormation.', like: 'Writing a program that draws the blueprint.', aka: ['CDK', 'Cloud Development Kit'] },
    { term: 'Terraform', def: 'A widely used infrastructure-as-code tool by HashiCorp: HCL files describe resources, and a state file tracks what exists.', like: 'A building plan plus a logbook of what has been built.', aka: ['HCL', 'terraform plan'] }
  ],

  takeaways: [
    'Settings in env vars; secrets in Parameter Store or Secrets Manager, referenced by name.',
    'Name everything per environment (`-dev`, `-prod`, `/service/prod/…`) and scope IAM to match.',
    'Cache secrets with an expiry so rotation does not cause an outage. Never log them.',
    'Change infrastructure in code (CloudFormation, CDK or Terraform), not in the console.'
  ],

  links: [
    { label: 'Go package docs: os', url: 'https://pkg.go.dev/os' },
    { label: 'AWS Documentation', url: 'https://docs.aws.amazon.com/' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('aws-networking', {
  eli5: 'A VPC is your own private network inside AWS. Most "Lambda times out connecting to X" tickets are networking: the wrong subnet, a missing route or a security group that doesn’t allow the traffic.',

  cards: [
    { kind: 'concept', title: 'The timeout that isn’t a code bug',
      body: `A ticket lands: *"orders-api Lambda times out connecting to the orders database since we moved it into the VPC."* The code hasn’t changed. Nothing in the logs except \`dial tcp 10.0.12.40:5432: i/o timeout\`.

        This is one of the most common backend tickets, and it is almost never the Go code. It is **networking**: which private network a resource lives in, which way traffic is allowed to flow, and which doors are open.

        You don’t need to be a network engineer. You need five words — **VPC, subnet, route table, security group, NAT gateway** — and a routine for checking them. This lesson gives you both.` },

    { kind: 'metaphor', title: 'An office building',
      body: `Think of a **VPC** as your company’s own office building inside AWS.

        **Subnets** are floors. The **public** floor has a door to the street (an **internet gateway**). **Private** floors have no street door: the database and most Lambdas live there.

        **Security groups** are badge readers on each office door, with an allow-list: "people from the Lambda office may enter the database office on door 5432".

        A **NAT gateway** is the post room: people on private floors can send letters *out* to the world and get replies, but nobody outside can walk *in*. A **VPC endpoint** is a private corridor straight to a supplier (S3, DynamoDB) without going outside at all.

        Where the metaphor stops: buildings have one front door. A VPC can have many routes, and each subnet’s **route table** decides where its traffic goes.` },

    { kind: 'diagram', title: 'A typical backend VPC',
      body: 'The database and Lambdas live in private subnets. Outbound internet goes through a NAT gateway in a public subnet; AWS services can be reached privately through endpoints.',
      nodes: [
        { id: 'net', label: 'Internet', x: 0, y: 0 },
        { id: 'igw', label: 'Internet gateway', x: 1, y: 0, tone: 'info' },
        { id: 'nat', label: 'NAT gateway (public)', x: 1, y: 1, tone: 'warn' },
        { id: 'lambda', label: 'Lambda (private)', x: 2, y: 2 },
        { id: 'db', label: 'Database (private)', x: 3, y: 2, tone: 'accent' },
        { id: 'ep', label: 'VPC endpoint', x: 2, y: 3, tone: 'good' },
        { id: 'ddb', label: 'DynamoDB / S3', x: 3, y: 3 }
      ],
      edges: [
        { from: 'net', to: 'igw' },
        { from: 'igw', to: 'nat' },
        { from: 'lambda', to: 'nat', label: 'outbound only' },
        { from: 'lambda', to: 'db', label: 'port 5432' },
        { from: 'lambda', to: 'ep', label: 'private route' },
        { from: 'ep', to: 'ddb' }
      ] },

    { kind: 'compare', title: 'Public and private subnets',
      body: 'The difference is one line in the route table: whether there is a route to an internet gateway.',
      cols: ['Public subnet', 'Private subnet'],
      rows: [
        ['Route to the internet', 'Via an internet gateway', 'Only out, via a NAT gateway (if any)'],
        ['Reachable from the internet', 'Yes, if it has a public IP and rules allow', 'No'],
        ['Typical residents', 'Load balancers, NAT gateways', 'Databases, Lambdas, app servers'],
        ['Use for patient data stores', 'Never', 'Yes']
      ] },

    { kind: 'concept', title: 'Security groups: allow-lists on each resource',
      body: `A **security group** is a firewall attached to a resource (a database, a Lambda’s network interface, a load balancer). It lists what traffic is **allowed**; everything else is silently dropped.

        - Rules name a **port** and a **source**: an IP range in CIDR notation (\`10.0.0.0/16\`) or, better, **another security group** ("anything in the lambda-sg").
        - They are **stateful**: if a request is allowed in, its reply is allowed out automatically.
        - Traffic that isn’t allowed doesn’t get "denied" — it just never arrives, so the caller sees a **timeout**.

        The classic setup: the database’s group allows port 5432 **from the Lambda’s group**, and nothing else.` },

    { kind: 'concept', title: 'Lambda in a VPC: the trade-off',
      body: `By default a Lambda runs outside your VPC: it can reach the internet and AWS services, but not your private database.

        When you **attach a Lambda to private subnets**, it can reach the database, but it **loses direct internet access**. Now calls to the email provider, a third-party API, or even AWS services can time out, unless the subnets route through a **NAT gateway**, or you add **VPC endpoints** for the AWS services you use.

        So "we put the Lambda in the VPC to reach Postgres, and now the email step times out" is a networking ticket with a networking fix. Knowing this trade-off will save you hours.` },

    { kind: 'steps', title: 'Debugging a networking timeout',
      body: 'Work through these in order. Write down what you find at each step.',
      steps: [
        { title: 'Timeout, refused or denied?', body: '**Timeout**: traffic is being dropped (routes or security groups). **Connection refused**: it arrived but nothing is listening. **AccessDenied**: IAM, not networking.' },
        { title: 'What, where and which port?', body: 'Note the destination (host, IP), the port, and which subnets and security groups the caller is in.' },
        { title: 'Routes', body: 'Does the caller’s subnet route table have a path to the destination: local, NAT gateway, or a VPC endpoint?' },
        { title: 'Security groups, both sides', body: 'Outbound allowed from the caller? Inbound allowed on the destination’s group, from the caller’s group, on that port?' },
        { title: 'DNS and the rest', body: 'Does the name resolve to the private address? Network ACLs are rarer, but check them if all else looks right.' }
      ] },

    { kind: 'pitfall', title: '"Just open it to 0.0.0.0/0"',
      body: `When a connection times out, someone will suggest allowing **all traffic from anywhere** (\`0.0.0.0/0\`) to "see if it works". On a database holding patient data, that is how breaches happen.

        Fix the specific rule instead: the right **port**, from the right **source security group**. If you are unsure, ask the team that owns the network; many companies manage VPCs in a shared infrastructure repository with its own reviewers.

        The same goes for moving a database into a public subnet to make it reachable from your laptop. Use the team’s approved access route (a bastion, Session Manager or a VPN) instead.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`aws vpc public vs private subnet route table\`
        - \`security group reference another security group\`
        - \`lambda in vpc no internet access nat gateway\`
        - \`vpc endpoint dynamodb s3 gateway endpoint\`
        - \`dial tcp i/o timeout vs connection refused\`

        Read: the Amazon VPC User Guide, the Lambda guide on connecting functions to a VPC, and your company’s network diagrams in the infrastructure repository.` }
  ],

  activities: [
    { type: 'match', after: 1, prompt: 'Match each networking word to its meaning.',
      pairs: [['VPC', 'Your own private network inside AWS'], ['Subnet', 'A slice of the VPC’s addresses, public or private'], ['Security group', 'An allow-list of traffic for a resource'], ['NAT gateway', 'Lets private resources reach out, not be reached'], ['VPC endpoint', 'A private route to an AWS service']] },

    { type: 'bucket', after: 3, prompt: 'Public or private subnet?', buckets: ['Public subnet', 'Private subnet'],
      items: [['An internet-facing load balancer', 0], ['A NAT gateway', 0], ['A Postgres database with patient records', 1], ['A Lambda that queries that database', 1], ['An internal app server', 1]],
      explain: 'Only things that must be reached from, or route to, the internet sit in public subnets. Data and the code that touches it stay private.' },

    { type: 'tf', statement: 'Traffic blocked by a security group usually shows up as a connection timeout, not "connection refused".', answer: true,
      explain: 'True. Security groups silently drop traffic that isn’t allowed, so the caller waits until it gives up. "Refused" means the packets arrived but nothing was listening on that port.' },

    { type: 'mcq', after: 5, q: 'A Lambda was moved into private subnets to reach the database. Now its calls to the email provider’s API time out. Most likely fix?',
      options: ['Route the subnets through a NAT gateway', 'Give the Lambda more memory', 'Raise the Lambda timeout to 15 minutes', 'Open the database to 0.0.0.0/0'],
      answer: 0,
      why: [null, 'Memory doesn’t create a network path.', 'A longer timeout just waits longer for packets that never arrive.', 'That exposes patient data and doesn’t fix outbound traffic.'],
      explain: 'Private subnets have no route to the internet. A NAT gateway (or a VPC endpoint, for AWS services) gives the Lambda an outbound path again.' },

    { type: 'order', prompt: 'Put the networking debugging routine in order.',
      items: ['Is it a timeout, refused or AccessDenied?', 'Note the destination, port and the caller’s subnets', 'Check the subnet’s route table', 'Check security groups on both sides', 'Check DNS and network ACLs'],
      explain: 'Classify the error first, then follow the path: routes, then the allow-lists, then the rarer causes.' },

    { type: 'spot', prompt: 'These are the inbound rules on the database’s security group. Tap the dangerous one.',
      code: { lang: 'text', src: `
        Rule 1: TCP 5432 from sg-lambda-orders (orders Lambda)
        Rule 2: TCP 5432 from sg-migrations (migration job)
        Rule 3: TCP 5432 from 0.0.0.0/0 (added "temporarily" to debug)
        Rule 4: TCP 5432 from sg-reporting (reporting Lambda)` },
      lines: [3],
      explain: '`0.0.0.0/0` means "from anywhere". On a database with patient data that is a serious exposure, and "temporary" rules have a habit of staying. Remove it and fix the specific rule.' },

    { type: 'scenario', title: '"Times out since the VPC move"', intro: 'orders-api’s Lambda now times out on `dial tcp 10.0.12.40:5432: i/o timeout` after being attached to the VPC.',
      meters: { Diagnosis: 20, Safety: 60 },
      steps: [
        { text: 'First move?',
          choices: [
            { label: 'Check the database’s security group allows 5432 from the Lambda’s group', feedback: 'Spot on: the Lambda has a new security group since the move, and the database rule probably doesn’t mention it.', score: 2, effects: { Diagnosis: 30 } },
            { label: 'Increase the Lambda timeout', feedback: 'It will just wait longer for packets that are being dropped.', score: 0, effects: { Diagnosis: -10 } }
          ] },
        { text: 'The rule only allowed the old IP range. A teammate suggests 0.0.0.0/0 "for now".',
          choices: [
            { label: 'Add a rule allowing 5432 from the Lambda’s security group instead', feedback: 'Precise and safe: only that Lambda can connect.', score: 2, effects: { Safety: 20, Diagnosis: 20 } },
            { label: 'Do it for an hour, then remove it', feedback: 'Exposing a patient database to the internet even briefly is a real risk, and temporary rules get forgotten.', score: 0, effects: { Safety: -40 } }
          ] }
      ],
      outro: 'Timeouts after a network change are usually routes or security groups. Fix the specific rule; never open data stores to the world.' }
  ],

  flashcards: [
    { q: 'Public vs private subnet?', a: 'A public subnet routes to an internet gateway; a private one doesn’t (it can only reach out via a NAT gateway).' },
    { q: 'What does a security group do?', a: 'It allow-lists traffic to a resource by port and source; everything else is silently dropped.' },
    { q: 'Timeout vs connection refused?', a: 'Timeout: traffic dropped (routes or security groups). Refused: it arrived, nothing listening.' },
    { q: 'Why might a Lambda lose internet access?', a: 'Attaching it to private subnets with no NAT gateway or VPC endpoints.' },
    { q: 'What does 0.0.0.0/0 mean in a rule?', a: 'Any address at all. Never allow it to a data store.' }
  ],

  glossary: [
    { term: 'VPC', aka: ['Virtual Private Cloud'], def: 'Your own isolated private network inside AWS, where databases, Lambdas and servers can live.' },
    { term: 'Subnet', aka: ['public subnet', 'private subnet'], def: 'A range of addresses within a VPC. Public subnets route to the internet; private ones don’t.' },
    { term: 'Route table', def: 'Rules saying where a subnet’s traffic goes: inside the VPC, to an internet gateway, a NAT gateway or an endpoint.' },
    { term: 'Security group', aka: ['SG'], def: 'A stateful firewall on a resource that allows listed traffic by port and source and drops everything else.' },
    { term: 'NAT gateway', def: 'A managed service that lets resources in private subnets make outbound internet connections without being reachable from outside.' },
    { term: 'Internet gateway', def: 'The VPC component that connects public subnets to the internet.' },
    { term: 'VPC endpoint', def: 'A private connection from a VPC to an AWS service such as S3 or DynamoDB, without going over the internet.' },
    { term: 'CIDR block', aka: ['CIDR'], def: 'A way of writing an IP address range, such as 10.0.0.0/16; 0.0.0.0/0 means every address.' }
  ],

  takeaways: [
    'VPC, subnet, route table, security group, NAT gateway: five words behind most networking tickets.',
    'Timeouts mean dropped traffic; refused means nothing listening; AccessDenied is IAM.',
    'Lambdas in private subnets need a NAT gateway or VPC endpoints to reach the outside.',
    'Allow traffic from specific security groups on specific ports. Never 0.0.0.0/0 to a data store.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.boss('aws-foundations', {
  title: 'The Gatekeeper of Account 123456789012',
  intro: 'A stern guardian blocks the way to production. It will test your ARNs, your policies, your Go SDK habits and your secrets hygiene, and it reads AccessDenied messages for fun.',
  questions: [
    { type: 'order', prompt: 'Order these from the widest container to the narrowest.',
      items: ['Organisation', 'Account', 'Region', 'Availability Zone', 'Resource'],
      explain: 'An organisation holds accounts; resources in an account live in a region; managed services spread them across Availability Zones inside it.' },

    { type: 'mcq', q: 'Which ARN names an IAM role?',
      options: ['arn:aws:iam::123456789012:role/orders-api-prod-role', 'arn:aws:iam:eu-west-2:123456789012:role/orders-api-prod-role', 'arn:aws:lambda:eu-west-2:123456789012:role:orders-api-prod', 'arn:aws:s3:::orders-api-prod-role'],
      answer: 0,
      why: [null, 'IAM is global, so its ARNs have an empty region.', 'Roles belong to the IAM service, not Lambda.', 'That is the shape of an S3 bucket ARN.'],
      explain: 'Service `iam`, empty region (IAM is global), the account ID, then `role/` and the name.' },

    { type: 'spot', prompt: 'This error appeared after a deploy. Tap the line that tells you which policy to edit.',
      code: { lang: 'text', src: `
        operation error SQS: SendMessage, https response error
        StatusCode: 400, api error AccessDenied:
        User: arn:aws:sts::123456789012:assumed-role/
          notifications-dev-role/notifications-dev
        is not authorized to perform: sqs:SendMessage
        on resource: arn:aws:sqs:eu-west-2:123456789012:emails-dev
        because no identity-based policy allows the sqs:SendMessage action` },
      lines: [4],
      explain: 'The caller is the assumed role `notifications-dev-role`. That role’s permissions policy needs an allow for `sqs:SendMessage` on the `emails-dev` queue ARN.' },

    { type: 'tf', statement: 'If no policy mentions an action at all, AWS denies it by default.', answer: true,
      explain: 'The default is an implicit **deny**. Something must explicitly allow each action, and any explicit deny overrides every allow.' },

    { type: 'bucket', prompt: 'Good practice or bad practice?', buckets: ['Good practice', 'Bad practice'],
      items: [['One execution role per service per environment', 0], ['`"Action": "s3:*", "Resource": "*"` on a Lambda role', 1], ['Running `aws sts get-caller-identity` before changing things', 0], ['Pasting an access key into Slack for a teammate', 1], ['Creating SDK clients once at startup', 0], ['Fixing a prod setting by hand in the console', 1], ['Logging the whole config struct at startup', 1]],
      explain: 'Least privilege, checking where you are, and reusing clients are good habits. Wildcards, shared keys, console drift and logged secrets are the classic bad ones.' },

    { type: 'cloze', code: true, text: `cfg, err := config.LoadDefaultConfig(ctx)
      files := s3.NewFromConfig(cfg)
      p := s3.{{NewListObjectsV2Paginator}}(files, input)
      for p.{{HasMorePages}}() {
          page, err := p.NextPage(ctx)
          // …
      }`,
      distractors: ['ListAllObjects', 'NewIterator', 'HasNext', 'More'],
      explain: 'Each service package offers `New…Paginator` constructors; `HasMorePages` and `NextPage` drive the loop, one API call per page.' },

    { type: 'ab', q: 'Which statement should the prod address-lookup role get?',
      a: { lang: 'json', label: 'All parameters', src: `
        {
          "Effect": "Allow",
          "Action": "ssm:GetParameter",
          "Resource": "arn:aws:ssm:eu-west-2:123456789012:parameter/*"
        }` },
      b: { lang: 'json', label: 'Its own path', src: `
        {
          "Effect": "Allow",
          "Action": "ssm:GetParameter",
          "Resource": "arn:aws:ssm:eu-west-2:123456789012:parameter/address-lookup/prod/*"
        }` },
      answer: 'b',
      explain: 'Scoping the resource to `/address-lookup/prod/*` means a bug or compromise in this service cannot read other services’ or other environments’ secrets.' },

    { type: 'multi', q: 'Where can `config.LoadDefaultConfig` find credentials without you writing any keys in code?',
      options: ['Environment variables set by Lambda from the execution role', 'An SSO profile chosen with AWS_PROFILE', 'Container or instance role credentials', 'A comment at the top of main.go', 'The DynamoDB table’s item attributes'],
      answers: [0, 1, 2],
      explain: 'The default credential chain checks env vars, shared config profiles (including SSO) and role-based sources. Code and data are never credential sources.' },

    { type: 'match', prompt: 'Match each need to the right AWS tool.',
      pairs: [['Rotate a DB password monthly', 'Secrets Manager'], ['Shared non-rotating setting', 'Parameter Store'], ['Table name per deployment', 'Environment variable'], ['Alert when spend crosses a limit', 'AWS Budgets'], ['Group many accounts with guardrails', 'AWS Organizations']] },

    { type: 'short', q: 'Which IAM policy element is either "Allow" or "Deny"?', accept: ['Effect'], hint: 'It is one word, starting with E.',
      explain: '`"Effect"` decides whether a matching statement grants or blocks the action.' },

    { type: 'estimate', q: 'Roughly how many keys does one S3 ListObjectsV2 call return at most?', answer: 1000, unit: 'keys', min: 10, max: 100000,
      explain: 'Up to 1,000 keys per page. A suspiciously round 1,000 results is a classic sign that a loop forgot to fetch the next page.' },

    { type: 'mcq', q: 'After a Secrets Manager rotation, orders-api starts failing to connect to the database until someone redeploys it. What is the real fix?',
      options: ['Cache the secret with an expiry and re-fetch on auth failure', 'Turn off rotation for the database secret', 'Copy the password into an environment variable', 'Fetch the secret on every single database query'],
      answer: 0,
      why: [null, 'Rotation limits the damage of leaks; disabling it trades a bug for a risk.', 'Env vars do not refresh either, and expose the secret.', 'It works, but adds an API call and latency to every query.'],
      explain: 'The service read the password once and never again. A cache with an expiry, plus a re-fetch when sign-in fails, lets it follow rotations without redeploys.' }
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.sheet('aws-foundations', {
  title: 'AWS Foundations cheat sheet',
  sections: [
    { title: 'How AWS is organised', md: `| Level | Example | Remember |
      |---|---|---|
      | Organisation | Juniper’s whole estate | Guardrails (SCPs) for all accounts |
      | Account | juniper-prod, 12-digit ID | Hard security boundary, own bill |
      | Region | eu-west-2 (London) | Most resources live in one |
      | AZ | eu-west-2a | Separate data centres; managed services spread for you |

      **Missing resource?** Check the region and account first. \`aws sts get-caller-identity\` says who and where you are.` },

    { title: 'ARNs decoded', md: `\`arn : partition : service : region : account : resource\`

      - \`arn:aws:dynamodb:eu-west-2:123456789012:table/juniper-onboarding-dev\`
      - \`arn:aws:lambda:eu-west-2:123456789012:function:orders-api-prod\`
      - \`arn:aws:iam::123456789012:role/orders-api-prod-role\` (global: no region)
      - \`arn:aws:s3:::juniper-order-exports-prod\` (no region or account)
      - DynamoDB indexes have their own ARNs: \`…table/NAME/index/INDEX\`` },

    { title: 'IAM in one screen', md: `- **Default deny.** An explicit **Deny always wins**. Otherwise a matching **Allow** is needed.
      - Statement = \`Effect\` + \`Action\` (\`service:Operation\`) + \`Resource\` (ARNs) + optional \`Condition\`.
      - **Users**: long-lived keys (avoid). **Roles**: assumed, temporary keys (use).
      - Lambda runs as its **execution role**; trust policy = who may assume it.
      - **AccessDenied** says: who (\`assumed-role/NAME\`), action, resource, why ("no identity-based policy allows" = missing allow).
      - Least privilege: exact actions, exact ARNs, one role per service per env.
      - Leaked key: **deactivate first**, then tell someone.` },

    { title: 'Go SDK v2 patterns', md: `\`\`\`go
      cfg, err := config.LoadDefaultConfig(ctx)   // once
      db := dynamodb.NewFromConfig(cfg)           // one per service
      ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
      defer cancel()
      out, err := db.GetItem(ctx, &dynamodb.GetItemInput{…})
      var ae smithy.APIError
      if errors.As(err, &ae) { log(ae.ErrorCode()) }
      \`\`\`
      - Credentials: env vars → profile/SSO → role sources. **Never static keys.**
      - SDK retries already; do not add your own loop. Lists: \`New…Paginator\`.
      - Hide AWS behind your own interface; fakes for unit tests, emulator or dev account for wiring.` },

    { title: 'Config and secrets', md: `| Need | Use | Go |
      |---|---|---|
      | Table name, log level | Env var | \`os.Getenv\` |
      | Shared setting, simple secret | Parameter Store (SecureString) | \`ssm.GetParameter\` + \`WithDecryption\` |
      | Rotating password | Secrets Manager | \`GetSecretValue\` |

      Names per env: \`orders-api-dev\`, \`juniper-onboarding-prod\`, \`/orders-api/prod/api-key\`. Scope IAM to the path. Cache secrets with an expiry; never log them.` },

    { title: 'Infrastructure as code and cost', md: `| Tool | Write | Preview |
      |---|---|---|
      | CloudFormation | YAML/JSON → stacks | change set |
      | CDK | TS/Python/Go → CloudFormation | \`cdk diff\` |
      | Terraform | HCL + state file | \`terraform plan\` |

      Change infra in code, not the console (drift). **Cost:** billed per request, GB and compute time; tag resources, set AWS Budgets alerts, clean up experiments, never guess prices.` }
  ]
});
