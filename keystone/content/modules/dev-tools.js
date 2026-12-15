/* Module: dev-tools — Command Line & Git for Daily Work.  Check with: node tools/validate.mjs dev-tools */

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('cli-essentials', {
  eli5: 'The terminal is how backend developers search, filter and watch things quickly. Learn pipes, grep, less, tail and exit codes, and you can answer most "what happened?" questions in seconds.',

  cards: [
    { kind: 'concept', title: 'Why the terminal still matters',
      body: `Your IDE is great for writing code. But much of backend work is **finding things out**: which file defines this route? How many errors in this log? Did that command actually succeed?

        The terminal answers these faster than any GUI, works the same on your laptop, in a CI job and on a server, and every senior colleague uses it in front of you in pairing sessions. You don’t need to memorise hundreds of commands. About fifteen, combined well, cover most days.

        This lesson covers the core ones. The **Practice → Drills** page has a log file to try them on, with answers to check against.` },

    { kind: 'metaphor', title: 'A kitchen production line',
      body: `Think of terminal commands as **stations on a production line**. Each station does one small job: one washes, one chops, one weighs. The **pipe** \`|\` is the conveyor belt passing the output of one station to the next.

        \`cat app.log | grep ERROR | sort | uniq -c | sort -nr | head\` reads as: take the log, keep error lines, sort them, count duplicates, sort by count, show the top ten. Six small stations, one powerful answer.

        Where the metaphor stops: a kitchen line handles one dish at a time. Pipes stream: \`grep\` starts passing lines along before \`cat\` has finished reading, so they work even on huge files.` },

    { kind: 'compare', title: 'The core commands',
      body: 'These cover most daily needs. Add `--help` or `man <command>` to any of them.',
      cols: ['What it does', 'Example'],
      rows: [
        ['ls, cd, pwd', 'List, move, show where you are', 'ls -la internal/'],
        ['grep / rg', 'Find lines matching text', 'rg "POST /v4" --type go'],
        ['find', 'Find files by name or age', 'find . -name "*_test.go"'],
        ['less', 'Page through a big file; / to search', 'less app.log'],
        ['tail -f', 'Follow a file as it grows', 'tail -f app.log'],
        ['head, wc -l', 'First lines; count lines', 'wc -l app.log'],
        ['sort, uniq -c', 'Sort; count repeats', 'sort | uniq -c | sort -nr']
      ] },

    { kind: 'code', title: 'Pipes and redirection in practice',
      body: 'A few real one-liners. Tap the lines.',
      code: { lang: 'sh', src: `
        grep -c '"level":"ERROR"' app.log
        grep 'req_7f3a2c' app.log | less
        grep -o '"msg":"[^"]*"' app.log | sort | uniq -c | sort -nr | head -5
        go test ./... > test-output.txt 2>&1
        rg -n 'func .*Handler' internal/ --type go
        tail -f app.log | grep --line-buffered ERROR` },
      notes: {
        1: '`-c` counts matching lines instead of printing them.',
        2: 'Follow one request: every line with its ID, paged so you can scroll and search with `/`.',
        3: '`-o` prints only the matching part. Then sort, count repeats, sort by count, top five: the classic "what are the most common errors?" pipeline.',
        4: '`>` sends output to a file; `2>&1` sends errors to the same place, so you capture everything.',
        5: '**ripgrep** (`rg`) is a fast grep that skips ignored files. `-n` shows line numbers.',
        6: 'Watch a log live and only see errors. `--line-buffered` stops grep holding lines back.'
      } },

    { kind: 'concept', title: 'Exit codes and chaining',
      body: `Every command finishes with an **exit code**: \`0\` means success, anything else means failure. \`echo $?\` shows the last one.

        Shells use exit codes to chain commands:
        - \`make test && make deploy\` — deploy **only if** tests passed
        - \`git pull || echo "pull failed"\` — run the second **only if** the first failed
        - \`;\` runs the next command regardless (rarely what you want)

        CI pipelines work the same way: a step "fails" because a command exited non-zero. When a CI job goes red, scroll up to the **first** command that returned non-zero; everything after it is noise.` },

    { kind: 'concept', title: 'Environment variables',
      body: `Services read settings from **environment variables**, and so do you.

        - \`export AWS_PROFILE=juniper-dev\` sets one for this terminal session and every command run from it.
        - \`echo $AWS_PROFILE\` shows it; \`env | grep AWS\` lists matching ones.
        - \`TABLE_NAME=test go test ./...\` sets one **for a single command** only.
        - A new terminal tab doesn’t have variables you exported in another tab.

        A surprising number of "it works on my machine" problems are one missing or different environment variable.` },

    { kind: 'pitfall', title: 'Commands that bite',
      body: `- \`rm -rf\` with a variable that might be empty can delete far more than you meant. Double-check paths; prefer moving to a temp folder.
        - Pasting commands from the internet straight into a terminal: read them first.
        - \`grep\` on a huge production log copied to your laptop: that log may contain personal data. Search where it lives (for example CloudWatch) instead.
        - Secrets in commands end up in your shell history (\`~/.zsh_history\`). Read them from a file or a prompt instead of typing them inline.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`grep vs ripgrep examples\`
        - \`bash pipe sort uniq count occurrences\`
        - \`shell exit code && || explained\`
        - \`less command search navigation\`
        - \`export environment variable zsh\`

        Practise: **Practice → Drills → Log detective** has a realistic log file and questions with answers. Read: \`man grep\`, \`man less\`, and the ripgrep README.` }
  ],

  activities: [
    { type: 'match', after: 2, prompt: 'Match each command to its job.',
      pairs: [['grep -c', 'Count matching lines'], ['tail -f', 'Follow a file as it grows'], ['less', 'Page through and search a big file'], ['uniq -c', 'Count repeated adjacent lines'], ['find . -name', 'Find files by name']] },

    { type: 'order', after: 3, prompt: 'Build the "most common errors" pipeline in order.',
      items: ['grep -o \'"msg":"[^"]*"\' app.log', 'sort', 'uniq -c', 'sort -nr', 'head -5'],
      explain: 'Extract the messages, sort so duplicates sit together, count them, sort by count (numeric, reversed), and keep the top five.' },

    { type: 'mcq', after: 4, q: '`make test && make deploy` — what happens if the tests fail?',
      options: ['Deploy does not run', 'Deploy runs anyway', 'Both run at the same time', 'Make retries the tests'],
      answer: 0,
      why: [null, 'That would be `;`. `&&` only continues on success.', 'The commands run one after the other, never together here.', 'Make doesn’t retry by itself.'],
      explain: '`&&` runs the second command only if the first exits with 0. It is the shell’s "only if that worked".' },

    { type: 'tf', statement: 'An exit code of 0 means the command failed.', answer: false,
      explain: 'False. 0 means success; any non-zero value means failure. CI steps go red on non-zero exit codes.' },

    { type: 'short', q: 'What do you type to see the exit code of the last command?', accept: ['echo $?', '$?'],
      explain: '`echo $?` prints the last command’s exit code. Handy when a script stops and you’re not sure why.' },

    { type: 'cloze', prompt: 'Complete the commands.', code: true, lang: 'sh',
      text: '{{tail}} -f app.log | grep --line-buffered ERROR\ngo test ./... > out.txt {{2>&1}}\n{{export}} AWS_PROFILE=juniper-dev',
      distractors: ['head', '1>2', 'set'],
      explain: '`tail -f` follows a growing file, `2>&1` sends errors to the same file as normal output, and `export` makes a variable available to every command you run next.' },

    { type: 'scenario', title: 'How many errors since the deploy?', intro: 'Your lead asks in Slack: "How many 500s did the follow-up service log in the file I sent you, and what’s the top error?"',
      meters: { Speed: 40, Accuracy: 50 },
      steps: [
        { text: 'How do you count them?',
          choices: [
            { label: 'grep -c \'"status":500\' followup.log', feedback: 'One command, one number. Fast and exact.', score: 2, effects: { Speed: 25, Accuracy: 15 } },
            { label: 'Open it in a text editor and count by scrolling', feedback: 'It works for ten lines, not for ten thousand.', score: 0, effects: { Speed: -20, Accuracy: -10 } }
          ] },
        { text: 'Now the most common error message.',
          choices: [
            { label: 'grep -o the message, then sort | uniq -c | sort -nr | head', feedback: 'The classic pipeline. You answer in under a minute.', score: 2, effects: { Speed: 20, Accuracy: 20 } },
            { label: 'Read the first few errors and guess', feedback: 'The first few are often not the most common.', score: 1, effects: { Accuracy: -10 } }
          ] }
      ],
      outro: 'A handful of commands, combined with pipes, turns a slow manual task into a one-liner.' }
  ],

  flashcards: [
    { q: 'What does the pipe | do?', a: 'Passes one command’s output as the next command’s input.' },
    { q: 'Count matching lines in a file?', a: '`grep -c pattern file`' },
    { q: 'Most common lines in some output?', a: '`sort | uniq -c | sort -nr | head`' },
    { q: 'What does && do between commands?', a: 'Runs the second only if the first succeeded (exit code 0).' },
    { q: 'Set a variable for one command only?', a: 'Put it in front: `TABLE_NAME=test go test ./...`' }
  ],

  glossary: [
    { term: 'grep', aka: ['ripgrep', 'rg'], def: 'A command that prints lines matching a pattern. ripgrep (rg) is a faster modern version that skips ignored files.' },
    { term: 'Pipe', aka: ['pipeline (shell)'], def: 'The | character, which sends one command’s output into the next command.' },
    { term: 'Exit code', aka: ['exit status'], def: 'The number a command returns when it finishes: 0 for success, anything else for failure.' },
    { term: 'Standard error', aka: ['stderr'], def: 'The output stream for error messages, separate from normal output (stdout). 2>&1 merges them.' },
    { term: 'tail -f', def: 'A command that shows the end of a file and keeps printing new lines as they are added.' },
    { term: 'Shell history', def: 'The file where your terminal saves commands you typed, which is why secrets shouldn’t be typed inline.' }
  ],

  takeaways: [
    'Fifteen commands combined with pipes answer most "what happened?" questions.',
    'grep, sort, uniq -c, head: the error-counting pipeline.',
    '0 means success; && continues only on success; CI fails on non-zero codes.',
    'Environment variables explain many "works on my machine" problems.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('cli-http-json', {
  eli5: 'curl calls any API from the terminal and jq pulls out exactly the bits of JSON you need. Together they let you test, debug and explore endpoints without writing code.',

  cards: [
    { kind: 'concept', title: 'Your API in the terminal',
      body: `Postman and similar tools are useful, but **curl** is everywhere: on your laptop, in CI, in runbooks and in every PR description that says "how to test". Being fluent with it means you can:

        - check an endpoint really returns what the ticket says
        - reproduce a bug report exactly, headers and all
        - paste a command into a PR so reviewers can try it

        And **jq** turns a wall of JSON into the one field you care about.` },

    { kind: 'metaphor', title: 'Writing a letter vs filling in a form',
      body: `curl is like writing a letter by hand: you choose the **address** (URL), the **type of request** (method), what’s on the **envelope** (headers) and what’s **inside** (the body). Nothing is hidden, which is exactly why it is good for debugging.

        jq is like a highlighter for the reply: "just show me the IDs of the delivered orders".

        Where the metaphor stops: letters are slow and one-off. curl commands can be saved, shared in a PR and rerun in a second.` },

    { kind: 'code', title: 'curl you will use every week',
      body: 'Tap the lines.',
      code: { lang: 'sh', src: `
        curl -i http://localhost:8080/v1/orders
        curl -s http://localhost:8080/v1/orders/ord_1 | jq .
        export TOKEN=dev-token-123
        curl -i -X POST http://localhost:8080/v1/orders \\
          -H "Authorization: Bearer $TOKEN" \\
          -H "Content-Type: application/json" \\
          -d '{"patientId":"pat_1","items":[{"vmpId":"vmp-amlo","quantity":28}]}'
        curl -v https://api.staging.juniper.example/health` },
      notes: {
        1: '`-i` shows the **status line and headers** as well as the body. The first thing to check: is it the status code you expected?',
        2: '`-s` hides the progress meter; `| jq .` pretty-prints the JSON.',
        3: 'Keep tokens in a variable so they don’t end up repeated in every command (and be careful with shell history).',
        4: '`-X POST` sets the method. The backslash continues the command on the next line.',
        5: 'Headers with `-H`. Most auth is a bearer token in the `Authorization` header.',
        7: '`-d` sends a body. Single quotes stop the shell touching the JSON.',
        8: '`-v` (verbose) shows everything: DNS, TLS, request headers and response headers. Use it when "it doesn’t work" and you don’t know why.'
      } },

    { kind: 'code', title: 'jq: from a wall of JSON to an answer',
      body: 'Given `{"items": [{"id": "ord_1", "status": "delivered", "total": 1299}, …]}`. Tap the lines.',
      code: { lang: 'sh', src: `
        jq '.items | length' orders.json
        jq -r '.items[].id' orders.json
        jq '.items[] | select(.status == "delivered") | .id' orders.json
        jq '[.items[] | select(.total > 1000)] | length' orders.json
        jq '.items[] | {id, status}' orders.json
        jq -r '.items[] | [.id, .status] | @csv' orders.json` },
      notes: {
        1: '`.items` picks a field; `length` counts the array.',
        2: '`.items[]` loops over the array; `-r` prints raw strings without quotes, ready for other commands.',
        3: '`select(...)` keeps only matching elements. The most useful jq function.',
        4: 'Wrap in `[ ]` to collect results back into an array, then count them.',
        5: 'Build smaller objects with just the fields you want.',
        6: 'Turn JSON into CSV for a spreadsheet or a quick report.'
      } },

    { kind: 'steps', title: 'Debugging an endpoint from the terminal',
      body: 'When a ticket says "the endpoint returns the wrong thing", work through this.',
      steps: [
        { title: 'Reproduce with curl -i', body: 'Same method, URL, headers and body as the bug report. Check the status code first.' },
        { title: 'Go verbose if confused', body: '`-v` shows redirects, TLS problems and what headers were really sent.' },
        { title: 'Narrow the JSON', body: 'Use jq to look at exactly the field in question.' },
        { title: 'Change one thing at a time', body: 'Remove a header, change a field, try another environment.' },
        { title: 'Paste the command in the ticket or PR', body: 'Minus any secrets. Now anyone can reproduce it in seconds.' }
      ] },

    { kind: 'pitfall', title: 'Leaking secrets with curl',
      body: `- Tokens typed inline end up in shell history. Use a variable set from a file or a prompt, or your team’s CLI login.
        - \`-v\` output includes the \`Authorization\` header. Remove it before pasting into Slack or a ticket.
        - Never paste **production** patient data from a response into a ticket. Use IDs.
        - \`-k\` (skip TLS verification) hides real certificate problems. Fine on localhost, never against real environments.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`curl post json header example\`
        - \`curl -i vs -v\`
        - \`jq select filter array\`
        - \`jq cheat sheet\`
        - \`jq raw output -r\`

        Practise: **Practice → Drills → curl & jq** runs a small local API with tasks and answers. Read: the jq manual (it’s short) and \`man curl\`.` }
  ],

  activities: [
    { type: 'match', after: 2, prompt: 'Match each curl flag to what it does.',
      pairs: [['-i', 'Show the status line and headers'], ['-v', 'Show everything, including TLS and sent headers'], ['-X POST', 'Set the HTTP method'], ['-H', 'Add a header'], ['-d', 'Send a request body']] },

    { type: 'cloze', after: 3, prompt: 'Complete the jq filter that lists IDs of delivered orders.', code: true, lang: 'sh',
      text: "jq -r '.items[] | {{select}}(.status == \"delivered\") | {{.id}}' orders.json",
      distractors: ['where', 'filter', '.status'],
      explain: '`select(condition)` keeps matching items, then `.id` picks the field. `-r` prints them without quotes.' },

    { type: 'mcq', q: 'An endpoint "doesn’t work" and you have no idea why. Which curl option shows the most detail?',
      options: ['-v', '-s', '-o', '-r'],
      answer: 0,
      why: [null, '-s makes curl quieter, not louder.', '-o writes the body to a file.', '-r is a jq option, not curl.'],
      explain: '`-v` shows DNS, the TLS handshake, the exact request headers and the response headers.' },

    { type: 'tf', statement: 'It is safe to paste `curl -v` output into a public channel as long as the body has no personal data.', answer: false,
      explain: 'False. Verbose output includes request headers, usually including `Authorization: Bearer …`. Remove tokens before sharing anything.' },

    { type: 'order', prompt: 'Put the endpoint debugging steps in order.',
      items: ['Reproduce with curl -i', 'Switch to -v if the cause isn’t obvious', 'Narrow the JSON with jq', 'Change one thing at a time', 'Paste the (secret-free) command in the ticket'],
      explain: 'Reproduce exactly, go verbose if needed, narrow the data, vary one thing, then share so others can reproduce.' },

    { type: 'short', q: 'Which jq flag prints strings without surrounding quotes?', accept: ['-r', '--raw-output'],
      explain: '`-r` (raw output) is what you want when passing jq results to other commands.' },

    { type: 'scenario', title: '"The endpoint returns 401 for me"', intro: 'A QA tester says POST /v1/orders returns 401 in UAT, but it works for you.',
      meters: { Diagnosis: 30, Teamwork: 50 },
      steps: [
        { text: 'First step?',
          choices: [
            { label: 'Ask for their exact curl command (minus the token)', feedback: 'Now you can compare like for like.', score: 2, effects: { Diagnosis: 20, Teamwork: 15 } },
            { label: 'Tell them it works for you', feedback: 'True, but it doesn’t help them.', score: 0, effects: { Teamwork: -15 } }
          ] },
        { text: 'Their command has `-H "Authorization: $TOKEN"`.',
          choices: [
            { label: 'Spot the missing "Bearer " prefix', feedback: 'Exactly. The server expects `Bearer <token>`.', score: 2, effects: { Diagnosis: 30, Teamwork: 10 } },
            { label: 'Suggest they get a new token', feedback: 'Their token may be fine; the header format is the problem.', score: 1, effects: { Diagnosis: 5 } }
          ] }
      ],
      outro: 'Exact commands make "works for me" problems easy: compare them line by line.' }
  ],

  flashcards: [
    { q: 'curl -i vs -v?', a: '-i shows status and headers with the body; -v shows everything, including TLS and sent headers.' },
    { q: 'Send JSON with curl?', a: '`-X POST -H "Content-Type: application/json" -d \'{…}\'`' },
    { q: 'jq: keep only matching array items?', a: '`.items[] | select(.status == "delivered")`' },
    { q: 'jq: count matching items?', a: 'Wrap in brackets and use length: `[.items[] | select(…)] | length`' },
    { q: 'Why keep tokens in variables?', a: 'So they aren’t repeated in commands, history or shared snippets.' }
  ],

  glossary: [
    { term: 'curl', def: 'A command-line tool for making HTTP requests, used to test and debug APIs.' },
    { term: 'jq', def: 'A command-line tool for filtering and reshaping JSON.' },
    { term: 'Bearer token', aka: ['Authorization: Bearer'], def: 'An access token sent in the Authorization header as "Bearer <token>".' },
    { term: 'Verbose mode', aka: ['curl -v'], def: 'A curl mode that prints every detail of the request and response, for debugging.' },
    { term: 'Status line', def: 'The first line of an HTTP response, such as "HTTP/1.1 201 Created".' },
    { term: 'Pretty-print', def: 'Formatting data such as JSON with indentation so it is easy to read.' }
  ],

  takeaways: [
    'curl -i to check status and headers; -v when you don’t know what’s wrong.',
    'jq: .field, .items[], select(), length, -r.',
    'Reproduce bugs with the exact command, then paste it (without secrets) in the ticket.',
    'Tokens in variables, never in shared output.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('git-team', {
  eli5: 'In a team, Git is how everyone’s changes meet. Work on short-lived branches, keep commits tidy, rebase or merge to catch up, resolve conflicts calmly, and know how to undo things safely.',

  cards: [
    { kind: 'concept', title: 'Git on your own vs Git in a team',
      body: `On your own, Git is a save button. In a team, it is how **ten people change the same codebase** without overwriting each other.

        That brings in the words you will hear daily: **branches**, **rebasing**, **merge conflicts**, **cherry-picks**, **force-pushing**. None of them are dangerous once you know what each one does to history, and almost everything in Git can be undone.

        The **Practice → Drills → Git** drill builds a practice repository with a real conflict, a hotfix to cherry-pick and a bug to find with \`git bisect\`.` },

    { kind: 'metaphor', title: 'Parallel drafts of a shared document',
      body: `Picture a team editing one long document. Everyone takes a **copy** (a branch) to work on their section. When you’re done, your changes are **folded back** into the main copy (merged).

        If someone changed the same paragraph while you were working, the fold-in stops and asks you which version to keep: that is a **merge conflict**. **Rebasing** is like re-applying your edits on top of the latest main copy, as if you had started today.

        Where the metaphor stops: Git keeps every version forever, so nothing is truly lost, even after a mistake.` },

    { kind: 'compare', title: 'Merge vs rebase',
      body: 'Both bring your branch up to date with main. Teams usually pick one style; follow yours.',
      cols: ['Merge', 'Rebase'],
      rows: [
        ['What it does', 'Adds a merge commit joining the two histories', 'Replays your commits on top of the latest main'],
        ['History', 'Shows exactly what happened, with branches', 'Linear and tidy'],
        ['Rewrites commits?', 'No', 'Yes: new commit IDs'],
        ['After pushing', 'Push normally', 'Needs --force-with-lease'],
        ['Golden rule', 'Always safe', 'Never rebase a branch others are using']
      ] },

    { kind: 'code', title: 'A normal day with a feature branch',
      body: 'Tap the lines.',
      code: { lang: 'sh', src: `
        git switch main && git pull
        git switch -c JH-512-record-response
        git add -p
        git commit -m "Record follow-up responses (JH-512)"
        git fetch origin
        git rebase origin/main
        git push --force-with-lease
        git log --oneline --graph -10` },
      notes: {
        1: 'Start from an up-to-date main.',
        2: 'A short-lived branch named after the ticket. `switch -c` creates and moves to it.',
        3: '`-p` lets you review and stage changes piece by piece, so commits contain only what you meant.',
        4: 'A message saying **what** and **why**, with the ticket key.',
        6: 'Catch up with main by replaying your commits on top. Conflicts are resolved here, commit by commit.',
        7: 'A rebase changed your commit IDs, so a normal push is refused. `--force-with-lease` overwrites **only if** nobody else pushed in the meantime.',
        8: 'A compact picture of recent history and where branches split.'
      } },

    { kind: 'steps', title: 'Resolving a merge conflict calmly',
      body: 'Conflicts are normal. They just mean two people changed the same lines.',
      steps: [
        { title: 'Read the message', body: 'Git lists the conflicted files. `git status` shows them again any time.' },
        { title: 'Open each file', body: 'Look for `<<<<<<<`, `=======` and `>>>>>>>`. Above the line is one side, below is the other.' },
        { title: 'Decide what the code should be', body: 'Often you need **both** changes combined, not one side. Delete the markers.' },
        { title: 'Build and test', body: 'Compile and run the tests before continuing: a resolved conflict can still be wrong.' },
        { title: 'Mark and continue', body: '`git add` the file, then `git rebase --continue` (or commit, for a merge). `--abort` goes back to before it started.' }
      ] },

    { kind: 'concept', title: 'Cherry-pick, revert, stash and other rescues',
      body: `- **cherry-pick** copies one commit onto your current branch: \`git cherry-pick a1b2c3d\`. Used for **hotfixes**: take just the fix from main onto a release branch.
        - **revert** makes a new commit that undoes an old one: the safe way to undo something already pushed to a shared branch.
        - **stash** puts uncommitted changes aside: \`git stash\`, switch branch, then \`git stash pop\`.
        - **reflog** lists everywhere your branch has pointed recently, so you can recover from almost any mistake.
        - **bisect** binary-searches history for the commit that introduced a bug.

        Teams also differ in shape: a **monorepo** holds many services in one repository; others use one repository per service. Both work; the habits above are the same.` },

    { kind: 'pitfall', title: 'Git mistakes that cause real pain',
      body: `- **\`git push --force\` on a shared branch** overwrites teammates’ commits. Use \`--force-with-lease\`, and never force-push main.
        - **Rebasing a branch someone else is working on** rewrites history under their feet.
        - **Committing secrets**: even if you delete them in the next commit, they stay in history. Tell your lead; the secret must be rotated.
        - **Huge, mixed commits** ("WIP", 40 files) are hard to review and impossible to revert cleanly.
        - **Long-lived branches** drift from main and end in enormous conflicts. Merge small and often.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`git rebase vs merge when to use\`
        - \`git force-with-lease vs force\`
        - \`resolve merge conflict git rebase continue\`
        - \`git cherry-pick hotfix release branch\`
        - \`git reflog recover lost commit\`

        Practise: **Practice → Drills → Git rescue missions**. Read: the Pro Git book (free online), especially the chapters on branching and rewriting history.` }
  ],

  activities: [
    { type: 'match', after: 2, prompt: 'Match each Git command to its job.',
      pairs: [['git rebase origin/main', 'Replay your commits on the latest main'], ['git cherry-pick <sha>', 'Copy one commit onto this branch'], ['git revert <sha>', 'Undo a pushed commit with a new commit'], ['git stash', 'Put uncommitted work aside'], ['git reflog', 'Find where your branch used to point']] },

    { type: 'order', after: 4, prompt: 'Put conflict resolution in order.',
      items: ['Run git status to see conflicted files', 'Edit each file and remove the markers', 'Build and run the tests', 'git add the resolved files', 'git rebase --continue'],
      explain: 'See what conflicted, decide the right code, prove it still works, then mark it resolved and continue.' },

    { type: 'mcq', after: 3, q: 'You rebased your branch and `git push` is rejected. What is the right next step?',
      options: ['git push --force-with-lease', 'git push --force to main', 'Delete the remote branch and recreate it', 'Merge main again until it pushes'],
      answer: 0,
      why: [null, 'Never force-push main. Your branch is the one that changed.', 'Works, but loses the PR’s history and comments.', 'Merging doesn’t fix rewritten commit IDs.'],
      explain: 'Rebasing creates new commits, so the remote branch has to be overwritten. `--force-with-lease` does that only if nobody else pushed meanwhile.' },

    { type: 'tf', statement: 'git revert is the safe way to undo a commit that has already been pushed to a shared branch.', answer: true,
      explain: 'True. Revert adds a new commit that undoes the change, without rewriting history other people already have.' },

    { type: 'spot', prompt: 'This is a file mid-conflict. Tap the line that must not be committed.',
      code: { lang: 'go', src: `
        func resendLimit(cfg Config) time.Duration {
        <<<<<<< HEAD
            return cfg.ResendLimit
        =======
            return 30 * time.Second
        >>>>>>> JH-512-record-response
        }` },
      lines: [2],
      explain: 'Conflict markers (`<<<<<<<`, `=======`, `>>>>>>>`) must all be removed. Here the configured value (HEAD) is probably right; the hard-coded 30 seconds was an earlier draft. Decide, delete the markers, build and test.' },

    { type: 'short', q: 'Which Git command binary-searches history to find the commit that introduced a bug?', accept: ['git bisect', 'bisect'],
      explain: '`git bisect start`, mark a good and a bad commit, and Git checks out the midpoints until it finds the first bad one. `git bisect run <script>` automates it.' },

    { type: 'scenario', title: 'Hotfix on release day', intro: 'A bug fix (commit a1b2c3d) was merged to main this morning. The release branch was cut yesterday and needs the fix, but nothing else from main.',
      meters: { 'Release safety': 50, Speed: 50 },
      steps: [
        { text: 'How do you get just the fix onto the release branch?',
          choices: [
            { label: 'Cherry-pick a1b2c3d onto the release branch', feedback: 'Exactly what cherry-pick is for: one commit, nothing else.', score: 2, effects: { 'Release safety': 25, Speed: 20 } },
            { label: 'Merge main into the release branch', feedback: 'That brings every change from main, including unreleased work.', score: 0, effects: { 'Release safety': -30 } }
          ] },
        { text: 'The cherry-pick conflicts in one file.',
          choices: [
            { label: 'Resolve it, run the tests, then continue', feedback: 'Calm and correct. The tests prove the resolution.', score: 2, effects: { 'Release safety': 20 } },
            { label: 'git cherry-pick --abort and give up', feedback: 'Safe, but the release still lacks the fix. Ask for help instead.', score: 1, effects: { Speed: -10 } }
          ] }
      ],
      outro: 'Cherry-pick for single fixes, resolve conflicts with tests, and never merge unreleased work into a release branch.' }
  ],

  flashcards: [
    { q: 'Merge vs rebase?', a: 'Merge joins histories with a merge commit; rebase replays your commits on top, rewriting them.' },
    { q: 'Push after a rebase?', a: '`git push --force-with-lease` (never plain --force on shared branches).' },
    { q: 'Copy one commit to a release branch?', a: '`git cherry-pick <sha>`' },
    { q: 'Undo a commit that’s already pushed?', a: '`git revert <sha>`' },
    { q: 'Recover from a bad reset or rebase?', a: '`git reflog`, then reset or check out the old position.' }
  ],

  glossary: [
    { term: 'Feature branch', def: 'A short-lived branch for one change or ticket, merged back into main through a pull request.' },
    { term: 'Trunk-based development', def: 'A way of working where everyone merges small changes into main (the trunk) very often.' },
    { term: 'Git rebase', aka: ['rebase'], def: 'Replaying your commits on top of another branch, creating new commits and a linear history.' },
    { term: 'Merge conflict', def: 'When Git can’t combine two changes to the same lines automatically and asks you to decide.' },
    { term: 'Cherry-pick', def: 'Copying one specific commit onto the current branch, often for hotfixes.' },
    { term: 'Force-with-lease', aka: ['--force-with-lease'], def: 'A safer force-push that only overwrites the remote branch if nobody else has pushed to it since you last fetched.' },
    { term: 'Monorepo', def: 'A single repository containing many services or projects, rather than one repository each.' },
    { term: 'git bisect', def: 'A Git command that binary-searches history to find the commit that introduced a bug.' }
  ],

  takeaways: [
    'Short-lived feature branches, small commits, clear messages with the ticket key.',
    'Rebase to catch up, then push with --force-with-lease; never rewrite shared history.',
    'Resolve conflicts by deciding the right code, then build and test before continuing.',
    'cherry-pick for hotfixes, revert for pushed mistakes, reflog to recover anything.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.lesson('cli-make-ssh', {
  eli5: 'A Makefile is a menu of a project’s commands, small scripts automate the boring bits, and SSH keys let you connect to GitHub and servers securely. Learn to read all three.',

  cards: [
    { kind: 'concept', title: 'Every repo has a command menu',
      body: `Open almost any Go service and you will find a **Makefile**. It is the project’s menu of commands: \`make test\`, \`make lint\`, \`make run\`, \`make build\`. Instead of remembering long commands with the right flags, everyone types the same short ones, and CI runs the same targets.

        You will also meet small **shell scripts** in a \`scripts/\` folder (seeding data, generating code) and use **SSH** daily to talk to GitHub. This lesson makes all three readable, so you can use them confidently and change them safely.` },

    { kind: 'metaphor', title: 'A restaurant’s set menu',
      body: `A Makefile is a **set menu**. Instead of explaining to the kitchen exactly how to make a dish every time, you order "number 3". The recipe behind number 3 is written down once, and everyone gets the same dish.

        \`make test\` is number 3: behind it might be \`go test -race -count=1 ./...\` with environment variables set. New starters order from the menu on day one without learning every recipe.

        Where the metaphor stops: you are allowed to read, and improve, the recipes. Do it.` },

    { kind: 'code', title: 'Reading a Makefile',
      body: 'A typical Go service Makefile. Tap the lines.',
      code: { lang: 'text', src: `
        .PHONY: test lint run build

        test:
        	go test -race -count=1 ./...

        lint:
        	golangci-lint run

        run: build
        	./bin/server

        build:
        	go build -o bin/server ./cmd/server` },
      notes: {
        1: '`.PHONY` says these names are commands, not files to build.',
        3: 'A **target**. Run it with `make test`.',
        4: 'The recipe. In Makefiles these lines must be indented with a **tab**, not spaces, or you get "missing separator".',
        9: '`run: build` means "build first, then run". Targets can depend on others.',
        13: '`-o bin/server` names the output. `./cmd/server` is where `main` lives.'
      } },

    { kind: 'code', title: 'A small, safe shell script',
      body: 'Scripts in `scripts/` should fail loudly, not carry on after an error. Tap the lines.',
      code: { lang: 'sh', src: `
        #!/usr/bin/env bash
        set -euo pipefail

        TABLE="\${TABLE_NAME:?set TABLE_NAME first}"
        echo "Seeding $TABLE with test follow-ups..."

        for f in testdata/seed/*.json; do
          aws dynamodb put-item --table-name "$TABLE" --item "file://$f"
        done
        echo "Done."` },
      notes: {
        1: 'Run with bash, wherever it is installed.',
        2: '**Stop on errors** (`-e`), on unset variables (`-u`) and when any command in a pipe fails (`pipefail`). Put this in every script.',
        4: '`${VAR:?message}` stops the script with a clear message if the variable is missing.',
        8: 'Quote variables (`"$TABLE"`) so spaces or empty values can’t do surprising things.'
      } },

    { kind: 'concept', title: 'SSH keys in plain English',
      body: `**SSH** is how your machine proves who you are to GitHub (and to servers) without a password.

        - You create a **key pair**: \`ssh-keygen -t ed25519 -C "you@work"\`.
        - The **public key** (\`id_ed25519.pub\`) is shared: you paste it into GitHub.
        - The **private key** (\`id_ed25519\`) never leaves your machine. Protect it with a **passphrase**; an **SSH agent** remembers it so you don’t retype it all day.
        - \`~/.ssh/config\` holds shortcuts and which key to use for which host, useful if you have separate work and personal GitHub accounts.

        "Permission denied (publickey)" means GitHub didn’t accept any key you offered. \`ssh -T git@github.com\` shows which account you are authenticated as.` },

    { kind: 'pitfall', title: 'Small mistakes, big consequences',
      body: `- **Spaces instead of tabs** in a Makefile: "missing separator". Your editor may convert tabs silently.
        - **Scripts without \`set -euo pipefail\`** keep running after a failed step, sometimes deleting or overwriting the wrong thing.
        - **Unquoted variables** in scripts break on spaces and empty values.
        - **Sharing a private key** (in Slack, a repo, a ticket) means it must be replaced everywhere. Only ever share the \`.pub\` file.
        - **Running scripts against production** by accident: scripts that touch data should ask which environment, and default to dev.` },

    { kind: 'tip', title: 'What to search for',
      body: `- \`makefile tutorial phony targets\`
        - \`bash set -euo pipefail explained\`
        - \`github ssh key ed25519 setup\`
        - \`ssh config multiple github accounts\`
        - \`Permission denied (publickey) github\`

        Read: your project’s Makefile top to bottom on day one, and GitHub’s docs on connecting with SSH.` }
  ],

  activities: [
    { type: 'match', after: 2, prompt: 'Match each item to its meaning.',
      pairs: [['make test', 'Run the project’s test target'], ['.PHONY', 'Marks targets that aren’t files'], ['set -euo pipefail', 'Make a script stop on errors'], ['id_ed25519.pub', 'The public key you can share'], ['~/.ssh/config', 'Shortcuts and which key per host']] },

    { type: 'tf', after: 2, statement: 'Recipe lines in a Makefile can be indented with spaces or tabs.', answer: false,
      explain: 'False. They must start with a tab character. Spaces give the famous "missing separator" error.' },

    { type: 'mcq', after: 4, q: '`git push` says "Permission denied (publickey)". What do you check first?',
      options: ['Which account `ssh -T git@github.com` reports', 'Whether the Makefile has a push target', 'Whether Go is installed', 'Your GitHub password'],
      answer: 0,
      why: [null, 'Make has nothing to do with Git authentication.', 'Go isn’t involved in pushing.', 'SSH doesn’t use your GitHub password at all.'],
      explain: '`ssh -T git@github.com` tells you which account your key authenticates as, or that none does. Then check the key is added to the right account and loaded in your agent.' },

    { type: 'spot', prompt: 'This seed script is risky. Tap the line that makes it most dangerous.',
      code: { lang: 'sh', src: `
        #!/usr/bin/env bash
        TABLE=$1
        echo "Deleting all test items from $TABLE"
        aws dynamodb delete-table --table-name $TABLE
        echo "Recreating..."` },
      lines: [4],
      explain: 'It deletes a whole table named by an unchecked argument, with no `set -euo pipefail`, no quoting and no environment check. One wrong argument deletes a real table.' },

    { type: 'order', prompt: 'Set up SSH for GitHub in order.',
      items: ['Generate a key pair with ssh-keygen', 'Add the private key to your SSH agent', 'Paste the public key into GitHub', 'Test with ssh -T git@github.com'],
      explain: 'Create, load, register the public half, then test which account you are.' },

    { type: 'short', q: 'Which file extension marks the half of an SSH key pair that is safe to share?', accept: ['.pub', 'pub'],
      explain: 'The `.pub` file is the public key. The file without an extension is private and must never leave your machine.' },

    { type: 'scenario', title: 'Improving the Makefile', intro: 'Every new starter on your team asks how to run the integration tests, which need three environment variables and Docker.',
      meters: { 'Team speed': 40, Safety: 60 },
      steps: [
        { text: 'What do you suggest?',
          choices: [
            { label: 'Add a `make test-integration` target that starts Docker and sets defaults', feedback: 'Now it’s one command for everyone, and CI can use it too.', score: 2, effects: { 'Team speed': 30 } },
            { label: 'Write the steps in Slack each time someone asks', feedback: 'Helpful once, lost forever.', score: 0, effects: { 'Team speed': -10 } }
          ] },
        { text: 'The target needs a table name. What default should it use?',
          choices: [
            { label: 'A local DynamoDB table, never a real environment', feedback: 'Safe by default: tests can’t touch real data by accident.', score: 2, effects: { Safety: 20 } },
            { label: 'The UAT table, because it has realistic data', feedback: 'Tests writing to a shared environment cause flaky tests and surprises for QA.', score: 0, effects: { Safety: -25 } }
          ] }
      ],
      outro: 'Turn repeated questions into Makefile targets, and make every default the safe one.' }
  ],

  flashcards: [
    { q: 'What is a Makefile for?', a: 'A menu of the project’s commands (test, lint, run, build) that everyone and CI share.' },
    { q: 'Why "missing separator" in a Makefile?', a: 'Recipe lines indented with spaces instead of a tab.' },
    { q: 'What does set -euo pipefail do?', a: 'Stops a script on errors, unset variables and failures inside pipes.' },
    { q: 'Which SSH key file can you share?', a: 'The .pub public key. Never the private key.' },
    { q: 'Check which GitHub account your SSH key uses?', a: '`ssh -T git@github.com`' }
  ],

  glossary: [
    { term: 'Makefile', aka: ['make', 'make target'], def: 'A file of named commands (targets) run with make, used as a project’s shared command menu.' },
    { term: 'Phony target', aka: ['.PHONY'], def: 'A Makefile target that names a command rather than a file to build.' },
    { term: 'set -euo pipefail', def: 'A line at the top of bash scripts that makes them stop on errors, unset variables and failed pipes.' },
    { term: 'SSH', aka: ['Secure Shell'], def: 'A protocol for secure connections, used to authenticate to GitHub and log in to servers with key pairs.' },
    { term: 'SSH key pair', aka: ['public key', 'private key'], def: 'Two linked keys: the public one is shared (e.g. with GitHub), the private one never leaves your machine.' },
    { term: 'SSH agent', def: 'A background program that holds your unlocked private keys so you don’t retype the passphrase.' }
  ],

  takeaways: [
    'Read the Makefile on day one; add targets for anything people keep asking about.',
    'Every script starts with set -euo pipefail and quotes its variables.',
    'Share only the .pub key; protect the private key with a passphrase and an agent.',
    'Make safe defaults: local resources, never real environments, unless asked explicitly.'
  ]
});

// ═══════════════════════════════════════════════════════════════════════════
KS.boss('dev-tools', {
  title: 'The Terminal Troll',
  intro: 'Logs to search, APIs to poke, branches to untangle and scripts to fix. Prove the terminal is your friend.',
  questions: [
    { type: 'mcq', q: 'Which pipeline shows the five most common error messages?',
      options: ['grep -o … | sort | uniq -c | sort -nr | head -5', 'grep -o … | head -5 | uniq -c | sort -r', 'sort | grep -o … | uniq | wc -l | head -5', 'uniq -c | grep -o … | sort -n | tail -5'],
      answer: 0,
      explain: 'Extract, sort so duplicates are adjacent, count, sort by count descending, take the top five.' },

    { type: 'tf', statement: '`&&` runs the next command only if the previous one exited with 0.', answer: true,
      explain: 'True. It is the shell’s "only if that worked".' },

    { type: 'tf', statement: 'Plain `git push --force` is fine on a branch your teammates also push to.', answer: false,
      explain: 'False. It can overwrite their commits. Use --force-with-lease, on your own branches only.' },

    { type: 'tf', statement: 'A Makefile recipe line must start with a tab.', answer: true,
      explain: 'True. Make treats only lines starting with a tab as recipe lines; indenting with spaces gives the "missing separator" error.' },

    { type: 'match', prompt: 'Match the tool to the job.',
      pairs: [['curl -i', 'See an endpoint’s status and headers'], ['jq select()', 'Keep matching JSON items'], ['git cherry-pick', 'Copy one commit to a branch'], ['git revert', 'Undo a pushed commit safely'], ['tail -f', 'Watch a log as it grows']] },

    { type: 'order', prompt: 'Resolve a rebase conflict, in order.',
      items: ['git status', 'Edit the files, remove the markers', 'Build and test', 'git add', 'git rebase --continue'],
      explain: 'See which files conflict, decide the right code and remove the markers, prove it with a build and tests, mark them resolved with git add, then continue.' },

    { type: 'bucket', prompt: 'Safe to share or keep secret?', buckets: ['Safe to share', 'Keep secret'],
      items: [['id_ed25519.pub', 0], ['A curl command without the token', 0], ['id_ed25519', 1], ['curl -v output with an Authorization header', 1], ['A .env file', 1]],
      explain: 'Public keys and sanitised commands are fine; private keys, tokens and .env files never leave your control.' },

    { type: 'spot', prompt: 'Tap the line that would let this script carry on after a failure.',
      code: { lang: 'sh', src: `
        #!/usr/bin/env bash
        set -u
        aws s3 cp report.csv "s3://$BUCKET/daily/"
        aws s3 rm "s3://$BUCKET/tmp/" --recursive` },
      lines: [2],
      explain: 'Only `-u` is set. Without `-e` (and `pipefail`), a failed copy is ignored and the script deletes the temp files anyway. Use `set -euo pipefail`.' },

    { type: 'cloze', prompt: 'Complete the commands.', code: true, lang: 'sh',
      text: "curl -s localhost:8080/v1/orders | jq -r '.items[] | {{select}}(.status == \"delivered\") | .id'\ngit push --force-{{with-lease}}",
      distractors: ['filter', 'where', 'always'],
      explain: '`select()` filters in jq; `--force-with-lease` is the safe force-push.' },

    { type: 'short', q: 'Which Git command finds the commit that introduced a bug by binary search?', accept: ['git bisect', 'bisect'],
      explain: '`git bisect` checks out midpoints between a good and a bad commit until it finds the first bad one.' },

    { type: 'multi', q: 'Which belong at the top of, or in, a safe shell script? Pick all that apply.',
      options: ['set -euo pipefail', 'Quoted variables like "$TABLE"', '${VAR:?message} for required settings', 'A hard-coded production table name', 'rm -rf $DIR with no checks'],
      answers: [0, 1, 2],
      explain: 'Stop on errors, quote variables and require settings explicitly. Hard-coded production targets and unchecked deletes are accidents waiting to happen.' }
  ]
});

KS.sheet('dev-tools', {
  title: 'Command Line & Git cheat sheet',
  sections: [
    { title: 'Terminal', md: `\`\`\`
grep -c 'ERROR' app.log          # count
grep 'req_7f3a' app.log | less   # follow one request
grep -o '"msg":"[^"]*"' app.log | sort | uniq -c | sort -nr | head
tail -f app.log | grep --line-buffered ERROR
rg -n 'func .*Handler' --type go
\`\`\`
\`0\` = success. \`a && b\` (only if a worked), \`a || b\` (only if a failed). \`cmd > out.txt 2>&1\` captures everything.` },
    { title: 'curl and jq', md: `\`\`\`
curl -i URL                       # status + headers
curl -v URL                       # everything
curl -X POST URL -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" -d '{"a":1}'
jq '.items | length'
jq -r '.items[] | select(.status=="delivered") | .id'
\`\`\`
Remove tokens before sharing \`-v\` output.` },
    { title: 'Git day to day', md: `\`\`\`
git switch -c JH-512-thing
git add -p && git commit -m "What and why (JH-512)"
git fetch origin && git rebase origin/main
git push --force-with-lease
git log --oneline --graph -10
\`\`\`
Conflicts: status → edit, remove markers → build/test → add → \`--continue\` (or \`--abort\`).` },
    { title: 'Git rescues', md: `| Need | Command |
|---|---|
| One commit onto a release branch | \`git cherry-pick <sha>\` |
| Undo a pushed commit | \`git revert <sha>\` |
| Put work aside | \`git stash\` / \`git stash pop\` |
| Recover anything | \`git reflog\` |
| Find the bad commit | \`git bisect start / good / bad / run\` |

Never force-push main; never rebase shared branches.` },
    { title: 'Make, scripts, SSH', md: `- \`make test | lint | run\`: the project menu. Recipes need **tabs**.
- Scripts: \`set -euo pipefail\`, quote \`"$VARS"\`, \`\${VAR:?msg}\`, default to dev.
- SSH: \`ssh-keygen -t ed25519\`, share only \`.pub\`, \`ssh -T git@github.com\` to check the account.
- "Permission denied (publickey)": wrong or unloaded key, or wrong account.` }
  ]
});
