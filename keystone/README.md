# Keystone

An interactive learning platform for becoming a working backend engineer. It covers the roadmap.sh **Backend**, **Software Design & Architecture** and **Software Architect** roadmaps, plus the day-to-day job: reading and breaking down tickets, what to search for, debugging, **Go**, and the **AWS** services backend teams use (DynamoDB, Cognito, Lambda, SQS and more).

408 bite-sized lessons in 16 worlds, hands-on simulation labs, 27 arcade games (arcade-style games, hands-on work skills, and a Work Simulator with 14 scored missions), spaced-repetition flashcards, boss battles, cheat sheets and a glossary, plus:

- **Project Bootcamp** (World 1, and **Bootcamp** in the menu): a focused section for joining a real project — a Go backend on AWS behind a pharmacy app. Domain language, reading architecture diagrams and design docs, your dev loop (setup, adding and changing APIs, QA and releases), event-driven features, production debugging and handling health data. It is the default path in My plan.
- **My plan**: pick a path (the *job-ready backend path* or everything) and a finish date. It shows where you are, what's left, the hours remaining, your pace, and what to do today.
- **Practice**: Go exercises and projects in [`../go-practice`](../go-practice) with real tests (`go test`) and reference solutions.
- **Ticket Decoder** (Library): paste a ticket from work to see its jargon explained and the lessons that teach it. It runs entirely in the browser; nothing is sent or saved.

It is a static website: plain HTML, CSS and JavaScript. No build step, no server code, no accounts.

## Two ways in

| | Where | For |
|---|---|---|
| **Studio** | `index.html` | the full desktop environment: journey map, lessons, labs, library, roadmaps, profile |
| **Pocket** | `pocket.html` | phones: four thumb tabs, two-minute sessions (flashcards, Fact-or-Cap swipes, daily challenge), lessons in a compact player |

Phones are sent to Pocket automatically. Both modes share the same progress.

## Run it locally

From this folder:

```bash
python3 -m http.server 8123    # on Windows: python -m http.server 8123
```

Then open http://localhost:8123. (Opening `index.html` straight from disk will not work, because lessons load on demand.)

## Host it

Upload this folder as-is to any static host. Two free options:

**Netlify Drop**: drag the `keystone` folder onto https://app.netlify.com/drop.

**GitHub Pages**: push the folder to a repository, then go to Settings → Pages → *Deploy from a branch*.

Updates show up for visitors straight away: the offline cache is only used when there's no connection.

## Saving progress

- Progress saves automatically in your browser (localStorage).
- **Profile → Your data** has three ways to move it between devices. Every one merges, so nothing is lost:
  - **Export / Import file**
  - **Sync code**: copy on one device, paste on the other.
  - **Cloud sync** (optional): paste a GitHub token that has only the *Gists: read and write* permission. Progress then syncs automatically to a secret (unlisted) gist in your own account. Secret gists aren't listed or searchable, but anyone with the exact link can read them.
- On a hosted copy (HTTPS), the whole site works offline after your first visit: the service worker caches every file. Profile → About says when it's ready. On a phone, use "Add to Home Screen" to install it like an app.
- After adding, removing or changing files, run `node tools/precache.mjs` so the offline file list stays complete (CI checks this).

## Project layout

```
index.html / pocket.html     the two shells
css/                         base (tokens + components), app (panels, games), labs, studio, pocket
js/core/                     engine: store, markdown, content registry, activities, player, game, arcade, labkit, sync, panels, plan (plan, practice, decoder)
js/studio/ js/pocket/        the two shells' routing and pages
js/labs/                     one file per interactive lab (+ manifest.js)
content/curriculum-*.js      the course structure: worlds → modules → lessons, and which roadmap topics each covers
content/practice.js          Go practice items (exercises/projects) and study paths for My plan
content/roadmaps.js          every node of the three roadmaps
content/modules/<id>.js      lesson content, a boss battle and a cheat sheet per module
docs/                        authoring guides (CONTENT_GUIDE, LAB_GUIDE, LAB_SPECS, WRITER_BRIEF)
tools/validate.mjs           content validator + roadmap coverage check
tools/labcheck.mjs           lab checker
tools/precache.mjs           writes precache.js (the offline file list for sw.js)
tests/                       unit tests (node --test)
js/dev/selftest.js           in-browser self-test (renders every card, answers every activity right and wrong)
```

## Checking content

```bash
node tools/validate.mjs            # all modules + roadmap coverage
node tools/validate.mjs authn      # one module
node tools/validate.mjs --stats    # size table
node tools/labcheck.mjs            # every lab
node tools/validate.mjs --glossary # glossary terms whose definitions differ a lot
npm test                           # unit tests (progress merging, import safety, markdown)
npm run check                      # everything CI runs: validator, labs, offline list, tests
```

The browser self-test renders every lesson and answers every activity: open `index.html?dev`, then run `await KS.selftest.content()` in the console.

Lessons whose content isn't written yet still show on the map, marked "coming soon".
