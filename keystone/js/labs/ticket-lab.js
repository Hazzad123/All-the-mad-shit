/* Lab: ticket-lab — a work ticket is a bundle of different kinds of statement; sort them, decode them, slice them and turn them into tests. */
(function () {
  'use strict';

  // ---------- data ----------
  const CATS = [
    ['req', 'Requirement', 'says **what** must be built or fixed'],
    ['ac', 'Acceptance criterion', 'is a **checkable** statement: you could write a test that passes or fails'],
    ['tech', 'Tech note', 'is advice on **how** to build it, usually from a senior developer'],
    ['dep', 'Dependency', 'is something **outside this ticket** that you rely on or must wait for'],
    ['q', 'Open question', 'is **not decided yet**: someone has to answer it'],
    ['oos', 'Out of scope', 'is deliberately **not** part of this ticket'],
    ['ctx', 'Context / evidence', 'is **background or proof** of the problem: it explains why, but asks for nothing']
  ];
  const CAT = {}; CATS.forEach(c => { CAT[c[0]] = { name: c[1], means: c[2] }; });

  // Built-in plain-English definitions (used when the app glossary has nothing for the word).
  const DEFS = {
    'story points': 'A rough size estimate agreed by the team (1, 2, 3, 5, 8…). It measures effort and uncertainty, not hours.',
    'epic': 'A big piece of work made of many tickets, like a folder that groups related stories.',
    'sprint': 'A fixed stretch of time (often two weeks) in which the team commits to finishing a set of tickets.',
    'endpoint': 'One URL plus method that your API answers, like `POST /v1/auth/code`.',
    'contract': 'The agreed shape of requests and responses. Other teams build against it, so you must not change it by surprise.',
    'challenge': 'A database row that remembers "we sent a code to this email": its hash, expiry and attempts so far.',
    'hash': 'A one-way scramble of a value. You can check a guess against it, but you cannot turn it back into the original.',
    'sha-256': 'A widely used hashing algorithm that turns any input into 64 hex characters.',
    'conditional update': 'An `UPDATE … WHERE` that only changes the row if a condition still holds, so two requests cannot both win a race.',
    'staging': 'A copy of production used for testing before real users see a change.',
    'migration': 'A versioned script that changes the database structure, such as adding a table or column.',
    'session token': 'A random string the app sends with every request to prove "I already signed in".',
    'idempotent': 'Safe to repeat: running it twice has the same effect as running it once.',
    'worker': 'A background program that picks up jobs (like "send reminders") outside the web request.',
    'autoscaling': 'The platform starting extra copies of a program when load goes up, and stopping them later.',
    'race condition': 'A bug that depends on timing: two things run at once and step on each other.',
    'spike': 'A short, time-boxed investigation whose output is knowledge (a write-up), not production code.',
    'timebox': 'A fixed amount of time you agree to spend. When it runs out you stop and report, finished or not.',
    'prototype': 'Quick throwaway code that proves something works. It is not reviewed or shipped.',
    'rate limit': 'A rule that refuses requests that come too often, usually with HTTP 429.',
    'retry-after': 'A response header telling the client how many seconds to wait before trying again.',
    'returning': 'A Postgres clause that makes an INSERT/UPDATE hand back the rows it changed, saving a second query.',
    'pm': 'Product manager: decides what gets built and why, and owns the priority order.',
    'blocked by': 'A link meaning "this ticket cannot finish until that other one does".'
  };
  const TERM_RE = new RegExp('\\b(' + Object.keys(DEFS).sort((a, b) => b.length - a.length).map(w => w.replace(/[-]/g, '\\-')).join('|') + ')\\b', 'gi');

  const TICKETS = [
    { key: 'JH-412', type: '📗 Story', title: 'Sign in with a one-time email code',
      fields: [['Status', 'To do'], ['Priority', 'High'], ['Epic', 'Passwordless sign-in'], ['Story points', '5'], ['Sprint', 'Sprint 31'], ['Reporter', 'Priya (PM)']],
      sections: [
        ['Description', [['req', 'As a patient, I want to sign in with a code sent to my email, so that I do not need a password.', 'This is the user story: who wants what, and why. It is the core thing to build.']]],
        ['Contract', [
          ['req', 'POST /v1/auth/code  {"email": "…"}  →  202 {"challenge_id": "ch_…"}', 'The endpoint contract defines what must exist. Other teams (the app) will build against exactly this.', 1],
          ['req', 'POST /v1/auth/verify  {"challenge_id", "code"}  →  200 {"session_token": "…"}', 'The second endpoint of the contract: a requirement, not a hint.', 1]]],
        ['Validation', [
          ['ac', 'email missing or not an address  →  400 invalid_email', 'A validation row is a ready-made test case: given this input, expect that status.', 1],
          ['ac', 'second code request within 30 s  →  429 with Retry-After', 'Checkable: send twice quickly and assert on the 429 and the header.', 1],
          ['ac', 'code older than 15 minutes  →  401 code_expired', 'Checkable with a fake clock. Acceptance criteria are what QA and your tests will verify.', 1]]],
        ['Acceptance criteria', [
          ['ac', 'Given a valid code, when I verify it, then I get a session token and the code cannot be used again.', 'Given / When / Then is the classic acceptance-criterion shape.'],
          ['ac', 'After 5 wrong codes the challenge is locked and returns 429 too_many_attempts.', 'Testable: send five wrong codes, then a sixth, and assert the answer.']]],
        ['Tech notes', [
          ['tech', 'Store only a SHA-256 hash of the code, never the code itself.', 'It does not change what the user sees; it tells you how to store the data safely.'],
          ['tech', 'Increment attempts with a conditional update (WHERE attempts < 5) so parallel guesses cannot skip the limit.', 'Implementation advice that prevents a race condition. Classic tech note.']]],
        ['Dependencies', [
          ['dep', 'Needs the Notifications team\'s send-email endpoint working in staging (JH-388).', 'You rely on another team\'s work. If it is late, you are late: chase it early.'],
          ['dep', 'Blocked by JH-405: migration that creates the auth_challenges table.', 'A "blocked by" link is a dependency on another ticket finishing first.']]],
        ['Open questions', [
          ['q', 'Six digits or eight? (@Priya checking with Security)', 'Undecided. Build so the length is easy to change, and do not guess silently.'],
          ['q', 'If the email has no account, do we still answer 202 so we do not reveal who is registered?', 'A real decision someone must make. Ask before you build either way.']]],
        ['Out of scope', [
          ['oos', 'SMS codes (separate spike: JH-450).', 'Explicitly excluded. Doing it anyway makes the PR bigger and the review slower.'],
          ['oos', 'Any change to the mobile app screens.', 'Another team owns this; your ticket stops at the API.']]]
      ],
      slices: [
        ['g1', 1, 'Check the Notifications email endpoint really works from staging (an hour, before anything else)', 'Risk first: the external dependency is the thing most likely to sink the ticket.'],
        ['g2', 2, 'Thin end-to-end slice: POST /auth/code saves a hashed challenge and sends the email (happy path only)', 'A vertical slice: one thin path through API, database and email that you can demo.'],
        ['g3', 3, 'POST /auth/verify: correct code → 200 + session token, end to end', 'Completes the happy path so the app team can start integrating.'],
        ['g4', 4, 'Validation (400) and the 30-second resend limit (429), with table tests', 'Rules added on top of a working path, each with its tests in the same PR.'],
        ['g5', 4, 'Expiry, the 5-attempt limit with the conditional update, and a concurrency test', 'Another thin slice of rules, independent of the previous one.'],
        ['g6', 5, 'Dashboards, alerts and a short runbook note', 'Last: it needs the real endpoints to exist.'],
        ['t1', 0, 'Do all the database work first (every table and query), then all the API work', 'A horizontal layer: nothing is demoable or testable end to end until the very end, so surprises arrive late.'],
        ['t2', 0, 'Add SMS codes too while you are in there', 'Out of scope on this ticket. It grows the PR and delays the thing that was asked for.'],
        ['t3', 0, 'Write all the tests at the end in one PR', 'Tests belong with each slice; saved for last they get rushed or cut.'],
        ['t4', 0, 'One big PR with everything', 'Huge PRs are slow to review and risky to merge. Small slices, small PRs.']],
      tests: { opts: ['200', '202', '400', '401', '429', '503'], rows: [
        ['Request a code for a valid email', '202', 'Accepted: the email is on its way, and you get a challenge id.'],
        ['Request a code for "bob@"', '400', 'Fails validation: invalid_email.'],
        ['Request a second code 10 s after the first', '429', 'Inside the 30 s resend window, with Retry-After: 20.'],
        ['Verify the right code after 16 minutes', '401', 'The code expired at 15 minutes: code_expired.'],
        ['Send a 6th wrong code', '429', 'The challenge is locked after 5 attempts: too_many_attempts.'],
        ['Request a code while the email service is down', '503', 'Your service is fine but a dependency is not: 503 Service Unavailable, try later.']] } },

    { key: 'JH-431', type: '🐞 Bug', title: 'Some patients get the same appointment reminder twice',
      fields: [['Status', 'To do'], ['Priority', 'Medium'], ['Component', 'reminder worker'], ['Reported by', 'Support'], ['Affects', 'v2.14 onwards']],
      sections: [
        ['What is happening', [
          ['ctx', 'Since the 3 March release some patients receive the same reminder twice, a few seconds apart.', 'Background: it describes the symptom, it does not ask for anything yet.'],
          ['ctx', 'Support has 41 complaints; logs show two reminder.sent events with the same appointment_id.', 'Evidence. Gold for you: it tells you where to look.'],
          ['ctx', 'Steps: run two copies of the reminder worker against staging with 50 reminders due.', 'Steps to reproduce: how to see the bug yourself before you fix it.']]],
        ['The ask', [['req', 'Stop duplicate reminders being sent.', 'The actual thing to fix.']]],
        ['Expected behaviour', [
          ['ac', 'Each appointment gets exactly one reminder, even when two workers run at once.', 'Checkable: run two workers in a test and count emails.'],
          ['ac', 'Re-running the job later never resends a reminder that was already sent.', 'Checkable, and it makes the job idempotent.']]],
        ['Notes from Sam (senior dev)', [
          ['tech', 'Suspect: both workers SELECT due rows before either marks them sent. Try claiming rows with UPDATE … WHERE sent_at IS NULL RETURNING.', 'A hypothesis plus a suggested technique: a tech note.']]],
        ['Links', [['dep', 'Needs Platform to give the worker\'s DB user UPDATE rights on reminders (JH-437).', 'You need another team to act before the fix can run.']]],
        ['Questions', [
          ['q', 'Is the second worker even meant to run? Autoscaling started adding one in March.', 'Unknown, and the answer may change the fix. Ask the Platform team.'],
          ['q', 'Do we contact the 41 patients, or is a support reply enough?', 'A product decision, not yours to guess.']]],
        ['Not in this ticket', [['oos', 'Redesigning the reminder email template.', 'Excluded: unrelated to the bug.']]]
      ],
      slices: [
        ['g1', 1, 'Reproduce it: a failing test that runs two workers against the same due reminders', 'Prove the bug first; the failing test also proves the fix later.'],
        ['g2', 2, 'Confirm the root cause from the logs and the test (the double SELECT)', 'Understand before changing anything.'],
        ['g3', 3, 'Fix: claim each reminder atomically with UPDATE … WHERE sent_at IS NULL RETURNING', 'The real fix, made safe by the test you already have.'],
        ['g4', 4, 'Add a metric and alert for duplicate reminder.sent events', 'So you would notice if it ever comes back.'],
        ['t1', 0, 'Add a 5-second sleep before sending', 'Hides the timing, does not remove the race. It will come back under load.'],
        ['t2', 0, 'Turn autoscaling off so only one worker runs, then close the ticket', 'Treats the symptom; the next scale-up brings the bug back.'],
        ['t3', 0, 'Rewrite the whole reminder service', 'Far bigger than the ask and adds new risk.']],
      tests: { opts: ['0 emails', '1 email', '2 emails'], rows: [
        ['One worker, one reminder due', '1 email', 'The normal case.'],
        ['Two workers start the same second, one reminder due', '1 email', 'The bug case: after the fix only one worker can claim the row.'],
        ['The job runs again an hour later', '1 email', 'sent_at is set, so nothing is resent (idempotent).'],
        ['The appointment was cancelled before the reminder was due', '0 emails', 'An edge case worth a test: cancelled means no reminder.']] } },

    { key: 'JH-450', type: '🔬 Spike', title: 'Spike: how should we send sign-in codes by SMS?',
      fields: [['Status', 'To do'], ['Priority', 'Low'], ['Timebox', '2 days'], ['Epic', 'Passwordless sign-in'], ['Reporter', 'Priya (PM)']],
      sections: [
        ['Why', [['ctx', 'Patients without email access keep phoning support; Product wants SMS codes next quarter.', 'Background that explains the motivation.']]],
        ['Question to answer', [['req', 'Which SMS provider should we use, and roughly what will it cost per month?', 'A spike\'s requirement is a question to answer, not a feature.']]],
        ['Done when', [
          ['ac', 'A one-page write-up compares at least two providers on price, delivery rate and UK support.', 'Checkable: does the write-up exist and cover those three things?'],
          ['ac', 'A throwaway prototype has sent one real SMS from staging.', 'Checkable: yes or no.'],
          ['ac', 'The write-up is shared within the 2-day timebox, even if some answers say "unknown".', 'The timebox is part of done: stop and report.']]],
        ['Hints', [['tech', 'Reuse the auth_challenges table from JH-412; only the delivery channel changes.', 'How to approach it: a tech note.']]],
        ['Needs', [['dep', 'Finance must create a company account before we can sign up for provider trials.', 'Waiting on another team: start that request on day one.']]],
        ['Unknowns', [['q', 'Do we need numbers outside the UK?', 'Nobody knows yet; note it and ask the PM.']]],
        ['Not part of this spike', [['oos', 'Production code, app screens and the real rollout: those become follow-up stories.', 'Spikes produce knowledge, not shipped features.']]]
      ],
      slices: [
        ['g1', 1, 'Ask Finance for the company account right now (it may take days)', 'Risk first: start the slow dependency before anything else.'],
        ['g2', 1, 'Write down the exact questions and agree them with the PM', 'Cheap and early: stops you researching the wrong thing.'],
        ['g3', 2, 'Prototype: send one SMS from staging with the two most likely providers', 'Real evidence beats reading brochures.'],
        ['g4', 3, 'Write the one-page comparison and recommendation, and share it before day 2 ends', 'The actual deliverable of a spike.'],
        ['t1', 0, 'Build the production SMS feature so the spike "isn\'t wasted"', 'Out of scope. A spike that ships code skips design review and estimates.'],
        ['t2', 0, 'Read every provider\'s documentation in full before trying anything', 'No timebox survives that; try things early.'],
        ['t3', 0, 'Keep going past 2 days until every question is answered', 'Breaks the timebox. Report what you know and list what is still unknown.']],
      tests: { opts: ['Done', 'Not done'], rows: [
        ['Day 2: write-up compares two providers on price, delivery and UK support, and is shared', 'Done', 'Every "done when" line is met.'],
        ['The prototype works, but nothing is written down yet', 'Not done', 'The write-up is the deliverable; knowledge in one head does not count.'],
        ['Write-up shared on day 2 says "international pricing: unknown, needs a follow-up"', 'Done', 'A spike may end with honest unknowns. That is still done.'],
        ['You built a production feature but only looked at one provider', 'Not done', 'Wrong output, and the comparison is missing.']] } }
  ];

  const CSS = `.tkl-ticket{border:1px solid var(--line-2);border-radius:14px;background:var(--panel);overflow:hidden}
.tkl-head{padding:10px 12px;border-bottom:1px solid var(--line);background:var(--panel-2)}
.tkl-key{font-family:var(--mono);color:var(--muted);font-size:.8rem}
.tkl-title{font-size:1.05rem;font-weight:800;margin:4px 0 0;line-height:1.3}
.tkl-body{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;padding:10px 12px}
@media (min-width:760px){.tkl-body{grid-template-columns:minmax(0,1fr) 190px}}
.tkl-sec h5{margin:12px 0 4px;font-size:.76rem;text-transform:uppercase;letter-spacing:.05em;color:var(--muted)}
.tkl-line{display:block;width:100%;text-align:left;padding:9px 10px;margin:4px 0;border-radius:10px;border:1.5px solid var(--line);background:var(--panel-2);color:var(--text);font:inherit;line-height:1.45;min-height:44px;overflow-wrap:anywhere}
button.tkl-line{cursor:pointer}
.tkl-line.mono{font-family:var(--mono);font-size:.8rem}
.tkl-line.good{border-color:var(--good);background:var(--good-soft)}
.tkl-line.open{border-color:var(--accent)}
.tkl-pick{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 6px}
.tkl-fb{font-size:.86rem;margin:2px 0 8px;padding:6px 10px;border-left:3px solid var(--line-2)}
.tkl-fb.good{border-color:var(--good)}.tkl-fb.bad{border-color:var(--bad)}
.tkl-term{background:none;border:0;border-bottom:2px dotted var(--accent);color:inherit;font:inherit;padding:0 1px;cursor:pointer;min-height:0}
.tkl-term.seen{border-bottom-style:solid;color:var(--accent-ink)}
.tkl-card{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px 10px;border:1.5px solid var(--line-2);border-radius:10px;margin:5px 0;background:var(--panel-2)}
.tkl-card .tkl-txt{flex:1 1 200px;min-width:0}
.tkl-card.good{border-color:var(--good)}.tkl-card.bad{border-color:var(--bad)}`;

  KS.labs.register({
    id: 'ticket-lab',
    title: 'Ticket Workshop',
    emoji: '🎫',
    blurb: 'Pull a real-looking ticket apart: sort its lines, decode its jargon, slice it into subtasks and predict what the tests should see.',
    tags: ['tickets', 'jira', 'acceptance criteria', 'user story', 'spike', 'bug report', 'planning', 'subtasks'],
    goals: [
      { id: 'jargon', text: 'Tap **4 jargon words** to see what they mean' },
      { id: 'tag', text: 'Correctly **tag every line** of one ticket' },
      { id: 'tests', text: 'Predict **every row** of one ticket\'s test plan' },
      { id: 'slice', text: 'Build a **subtask plan** with no traps, risk first' },
      { id: 'all', text: 'Tag every line of **all three** tickets' }
    ],
    help: `Three fictional tickets from **Juniper Health**: a feature (story), a bug and a spike. Pick one at the top, then choose a task:

- **Tag**: tap a line and say what *kind* of statement it is. Requirements say what to build; acceptance criteria are checkable; tech notes say how; dependencies are things you wait on; open questions are undecided; out of scope is deliberately excluded; context explains why.
- **Jargon**: underlined words are tappable. Definitions come from the Keystone glossary when it has the word, otherwise from a short built-in list.
- **Slice**: build a plan of subtasks from the pool, in order. Good plans are **vertical** (each step works end to end) and **risk first** (the scariest unknown goes early). Some cards are traps.
- **Test plan**: each row is an acceptance criterion turned into a test. Predict what the system should answer.

Once you can do this, a ticket stops being a wall of text and becomes a checklist.`,

    mount(root, api) {
      const ui = api.ui, h = api.h;
      const style = h('style', CSS); document.head.appendChild(style);
      const st = { t: 0, mode: 'tag', open: null, term: null, tags: {}, wrong: {}, fb: {}, seen: {}, plan: {}, planFb: {}, ans: {} };
      TICKETS.forEach(t => { st.plan[t.key] = []; st.ans[t.key] = {}; });
      const tk = () => TICKETS[st.t];
      const lineId = (t, si, li) => t.key + ':' + si + ':' + li;

      const seenStat = ui.stat('Words decoded', 0), tagStat = ui.stat('Lines tagged', '0 / 0'), firstStat = ui.stat('Right first time', '–');
      const pickT = ui.seg(TICKETS.map((t, i) => [String(i), t.type.split(' ')[0] + ' ' + t.key]), '0', v => { st.t = +v; st.open = null; st.term = null; render(); });
      const modeSeg = ui.seg([['tag', '🏷️ Tag'], ['jargon', '📖 Jargon'], ['slice', '🔪 Slice'], ['tests', '🧪 Test plan']], 'tag', v => { st.mode = v; st.open = null; st.term = null; render(); });
      const host = h('div');
      root.appendChild(ui.panel('Pick a ticket and a task', pickT, h('div', { style: { height: '8px' } }), modeSeg, ui.stats(seenStat, tagStat, firstStat)));
      root.appendChild(host);

      // ---------- model helpers ----------
      function allLines(t) { const out = []; t.sections.forEach((s, si) => s[1].forEach((l, li) => out.push({ id: lineId(t, si, li), cat: l[0], text: l[1], why: l[2], mono: !!l[3] }))); return out; }
      function tagCounts(t) { const ls = allLines(t); let done = 0, first = 0; ls.forEach(l => { if (st.tags[l.id] === l.cat) { done++; if (!st.wrong[l.id]) first++; } }); return { done, first, n: ls.length }; }
      function lookup(word) {
        const key = word.toLowerCase(); let g = null;
        try { g = KS.content && KS.content.term ? KS.content.term(word) : null; } catch (e) { g = null; }
        return { word: word, glossary: g && g.def ? g : null, builtin: DEFS[key] || null };
      }

      // ---------- rendering ----------
      function linkify(text, lid) {
        if (st.mode !== 'jargon') return [text];
        const out = []; let last = 0; TERM_RE.lastIndex = 0; let m;
        while ((m = TERM_RE.exec(text))) {
          if (m.index > last) out.push(text.slice(last, m.index));
          const w = m[0], k = w.toLowerCase();
          out.push(h('button.tkl-term' + (st.seen[k] ? '.seen' : ''), { type: 'button', 'aria-label': 'Define ' + w, onclick: () => openTerm(w, lid) }, w));
          last = m.index + w.length;
        }
        if (last < text.length) out.push(text.slice(last));
        return out;
      }
      function termNote() {
        const d = lookup(st.term.word); const parts = [];
        if (d.glossary) parts.push('**' + d.glossary.term + '** (Keystone glossary): ' + d.glossary.def + (d.glossary.like ? ' *Think of it as: ' + d.glossary.like + '*' : ''));
        if (d.builtin) parts.push((d.glossary ? '**In this ticket:** ' : '**' + st.term.word + ':** ') + d.builtin);
        return ui.note(parts.join('\n\n') || 'No definition found.', 'info');
      }
      function renderTicket() {
        const t = tk();
        const fields = h('div', h('div.small.muted', 'Details'), ui.kv(t.fields.map(f => [f[0], f[1]])));
        if (st.mode === 'jargon') { KS.clear(fields); fields.appendChild(h('div.small.muted', 'Details')); t.fields.forEach((f, i) => { fields.appendChild(h('div.small', { style: { margin: '3px 0' } }, h('b', linkify(f[0], 'f' + i)), ': ', linkify(f[1], 'f' + i))); if (st.term && st.term.lid === 'f' + i) fields.appendChild(termNote()); }); }
        const main = h('div');
        t.sections.forEach((s, si) => {
          const sec = h('div.tkl-sec', h('h5', linkify(s[0], 'h' + si))); main.appendChild(sec);
          if (st.term && st.term.lid === 'h' + si) sec.appendChild(termNote());
          s[1].forEach((l, li) => {
            const id = lineId(t, si, li), cat = l[0], done = st.tags[id] === cat;
            if (st.mode === 'tag') {
              const b = h('button.tkl-line' + (l[3] ? '.mono' : '') + (done ? '.good' : '') + (st.open === id ? '.open' : ''), { type: 'button', 'aria-expanded': String(st.open === id), onclick: () => { st.open = st.open === id ? null : id; render(); } },
                l[1], done ? h('div', h('span.lab-chip.tn-good', '✓ ' + CAT[cat].name)) : null);
              sec.appendChild(b);
              if (st.open === id) sec.appendChild(h('div.tkl-pick', { role: 'group', 'aria-label': 'What kind of line is this?' }, CATS.map(c => ui.btn(c[1], () => tag(id, cat, c[0], l[2]), 'sm'))));
              if (st.fb[id]) sec.appendChild(h('div.tkl-fb.' + st.fb[id].tone, { html: KS.md.inline(st.fb[id].text) }));
            } else {
              sec.appendChild(h('div.tkl-line' + (l[3] ? '.mono' : ''), linkify(l[1], id)));
              if (st.term && st.term.lid === id) sec.appendChild(termNote());
            }
          });
        });
        return h('div.tkl-ticket', h('div.tkl-head', h('div.tkl-key', t.type + ' · ' + t.key), h('div.tkl-title', linkify(t.title, 'title'))),
          st.term && st.term.lid === 'title' ? h('div', { style: { padding: '0 12px' } }, termNote()) : null, h('div.tkl-body', main, fields));
      }
      function renderSlice() {
        const t = tk(), plan = st.plan[t.key], byId = {}; t.slices.forEach(s => { byId[s[0]] = s; });
        const pool = t.slices.filter(s => plan.indexOf(s[0]) < 0);
        const poolEl = h('div', pool.length ? pool.map(s => h('div.tkl-card', h('span.tkl-txt', s[2]), ui.btn('＋ Add', () => { plan.push(s[0]); st.planFb[t.key] = null; render(); }, 'sm'))) : h('p.muted.small', 'Every card is in your plan.'));
        const fb = st.planFb[t.key] || {};
        const planEl = h('ol', { style: { paddingLeft: '1.4em', margin: '0' } }, plan.map((id, i) => h('li', h('div.tkl-card' + (fb.marks && fb.marks[id] ? '.' + fb.marks[id] : ''), h('span.tkl-txt', byId[id][2]),
          ui.btn('↑', () => move(i, -1), 'sm'), ui.btn('↓', () => move(i, 1), 'sm'), ui.btn('✕', () => { plan.splice(i, 1); st.planFb[t.key] = null; render(); }, 'sm')))));
        const btnUp = planEl.querySelectorAll('button'); btnUp.forEach(b => { const txt = b.textContent; b.setAttribute('aria-label', txt === '↑' ? 'Move up' : txt === '↓' ? 'Move down' : 'Remove'); });
        function move(i, d) { const j = i + d; if (j < 0 || j >= plan.length) return; const x = plan[i]; plan[i] = plan[j]; plan[j] = x; st.planFb[t.key] = null; render(); }
        return h('div.lab-grid2.even', ui.panel('Card pool for ' + t.key, ui.note('Add cards to your plan in the order you would do them. Not every card is a good idea.', 'dim'), poolEl),
          ui.panel('Your subtask plan', plan.length ? planEl : h('p.muted.small', 'Empty. Add cards from the pool.'), ui.row(ui.btn('✅ Check my plan', () => checkPlan(t), 'primary'), ui.btn('↺ Clear', () => { st.plan[t.key] = []; st.planFb[t.key] = null; render(); }, 'ghost')),
            fb.text ? ui.note(fb.text, fb.tone) : null));
      }
      function renderTests() {
        const t = tk(), ans = st.ans[t.key];
        const rows = t.tests.rows.map((r, i) => {
          const a = ans[i]; const ok = a === r[1];
          return h('div.tkl-card' + (a ? (ok ? '.good' : '.bad') : ''), h('div.tkl-txt', h('div', h('b', 'Test ' + (i + 1) + ': '), r[0]),
            a ? h('div.small', { html: KS.md.inline(ok ? '✓ **' + r[1] + '**. ' + r[2] : '✗ Not ' + a + '. Think again: what does the ticket say happens here?') }) : null),
            ui.seg(t.tests.opts.map(o => [o, o]), a || '', v => { ans[i] = v; render(); checkTests(t); }));
        });
        return ui.panel('Test plan for ' + t.key + ': predict the outcome', ui.note(t.key === 'JH-450' ? 'A spike ships no feature, so its "tests" are its **done when** lines. Is each situation done?' : 'Each acceptance criterion becomes a test. What should the system answer?', 'dim'), rows);
      }
      function render() {
        KS.clear(host);
        if (st.mode === 'slice') host.appendChild(renderSlice());
        else if (st.mode === 'tests') host.appendChild(renderTests());
        else host.appendChild(renderTicket());
        const c = tagCounts(tk());
        tagStat.set(c.done + ' / ' + c.n, c.done === c.n ? 'good' : undefined); firstStat.set(c.done ? c.first + ' / ' + c.done : '–');
        seenStat.set(Object.keys(st.seen).length);
      }

      // ---------- actions ----------
      function tag(id, right, pick, why) {
        if (pick === right) {
          st.tags[id] = right; st.open = null;
          st.fb[id] = { tone: 'good', text: '✓ **' + CAT[right].name + '**. ' + why };
        } else {
          st.wrong[id] = (st.wrong[id] || 0) + 1;
          st.fb[id] = st.wrong[id] >= 2
            ? { tone: 'bad', text: 'Not ' + CAT[pick].name.toLowerCase() + '. It is a **' + CAT[right].name.toLowerCase() + '**: it ' + CAT[right].means + '. ' + why }
            : { tone: 'bad', text: 'Not quite. Calling it a **' + CAT[pick].name.toLowerCase() + '** means it ' + CAT[pick].means + '. Does this line do that? Try again.' };
        }
        render(); checkTags();
      }
      function checkTags() {
        const full = TICKETS.filter(t => { const c = tagCounts(t); return c.done === c.n; });
        if (full.length) api.goal('tag');
        if (full.length === TICKETS.length) api.goal('all');
      }
      function openTerm(word, lid) {
        const k = word.toLowerCase(); st.seen[k] = true;
        st.term = st.term && st.term.lid === lid && st.term.word.toLowerCase() === k ? null : { word: word, lid: lid };
        render(); if (Object.keys(st.seen).length >= 4) api.goal('jargon');
      }
      function checkPlan(t) {
        const plan = st.plan[t.key], byId = {}; t.slices.forEach(s => { byId[s[0]] = s; });
        const marks = {}, msgs = [];
        if (!plan.length) { st.planFb[t.key] = { tone: 'warn', text: 'Add some cards to your plan first.' }; render(); return; }
        plan.filter(id => byId[id][1] === 0).forEach(id => { marks[id] = 'bad'; msgs.push('🪤 **Trap:** "' + byId[id][2] + '". ' + byId[id][3]); });
        const missing = t.slices.filter(s => s[1] > 0 && plan.indexOf(s[0]) < 0);
        if (missing.length > 2) msgs.push('➕ **' + missing.length + ' useful cards are still in the pool.** A complete plan covers the whole ticket.');
        else missing.forEach(s => msgs.push('➕ **Missing:** "' + s[2] + '". ' + s[3]));
        const good = plan.filter(id => byId[id][1] > 0);
        for (let i = 1; i < good.length; i++) {
          const a = byId[good[i - 1]], b = byId[good[i]];
          if (b[1] < a[1]) { marks[b[0]] = 'bad'; msgs.push('↕️ **Order:** "' + b[2] + '" should come before "' + a[2] + '". ' + b[3]); break; }
        }
        good.forEach(id => { if (!marks[id]) marks[id] = 'good'; });
        if (!msgs.length) {
          st.planFb[t.key] = { tone: 'good', marks: marks, text: '🎉 **Solid plan.** Riskiest thing first, then thin slices that each work end to end, so every step is demoable and each PR is small.\n\n' + good.map((id, i) => (i + 1) + '. ' + byId[id][3]).join('\n') };
          api.goal('slice');
        } else st.planFb[t.key] = { tone: 'warn', marks: marks, text: msgs.join('\n\n') };
        render();
      }
      function checkTests(t) { const ans = st.ans[t.key]; if (t.tests.rows.every((r, i) => ans[i] === r[1])) api.goal('tests'); }

      render();
      return () => style.remove();
    }
  });
})();
