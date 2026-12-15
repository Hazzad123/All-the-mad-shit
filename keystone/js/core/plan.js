/* Keystone — "where am I, what's left": the Plan page, the Practice page (Go exercises and projects),
   and the Ticket Decoder (paste a work ticket, see its jargon explained). Shared by Studio and Pocket. */
(function () {
  'use strict';
  const KS = window.KS, h = KS.h, S = KS.store, C = KS.content, U = KS.ui;
  const P = KS.panels;
  const DAY = 864e5;

  // ====================================================================
  // numbers behind the plan
  // ====================================================================
  function fmtTime(mins) {
    mins = Math.max(0, Math.round(mins));
    if (mins < 60) return mins + ' min';
    const hrs = Math.floor(mins / 60), m = mins % 60;
    return hrs + ' h' + (m ? ' ' + m + ' min' : '');
  }
  function fmtDate(ymd) { if (!ymd) return ''; const p = ymd.split('-'); const d = new Date(+p[0], +p[1] - 1, +p[2]); return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); }
  function defaultEnd() {
    const now = new Date();
    // Over Christmas, aim for the first Monday-ish of January; otherwise three weeks from today.
    if (now.getMonth() === 11) return now.getFullYear() + 1 + '-01-05';
    if (now.getMonth() === 0 && now.getDate() < 5) return now.getFullYear() + '-01-05';
    return KS.dateStr(new Date(Date.now() + 21 * DAY));
  }
  P.planEnd = function () { const v = S.state.settings.planEnd; return /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : defaultEnd(); };

  /** Everything the Plan page shows, computed once. */
  P.planStats = function () {
    const path = C.path(); const lessons = C.pathLessons();
    const left = lessons.filter(function (l) { return !S.isDone(l.id); });
    const done = lessons.length - left.length;
    const minsLeft = left.reduce(function (a, l) { return a + (l.mins || 8); }, 0);
    const minsTotal = lessons.reduce(function (a, l) { return a + (l.mins || 8); }, 0);
    const today = KS.dayNum(); const end = KS.dayNum(P.planEnd());
    const daysLeft = Math.max(1, end - today + 1);
    // pace: lessons finished in the last 7 days (any lesson counts; it is all learning)
    const weekAgo = Date.now() - 7 * DAY; let paceLessons = 0, paceMins = 0, doneToday = 0;
    const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
    Object.keys(S.state.lessons).forEach(function (id) {
      const l = S.state.lessons[id]; const meta = C.meta(id); if (!l || !l.done || !meta) return;
      if (l.done >= weekAgo) { paceLessons++; paceMins += meta.mins || 8; }
      if (l.done >= startOfToday.getTime() && lessons.indexOf(meta) >= 0) doneToday++;
    });
    const perDayMins = minsLeft / daysLeft; const perDayLessons = left.length / daysLeft;
    const paceMinsPerDay = paceMins / 7;
    const finishIn = paceMinsPerDay > 0 ? Math.ceil(minsLeft / paceMinsPerDay) : null;
    const projected = finishIn != null ? KS.dateStr(new Date(Date.now() + Math.max(0, finishIn - 1) * DAY)) : null;
    const items = C.practiceItems(); const pDone = items.filter(function (p) { return C.practiceProgress(p).complete; }).length;
    const pMinsLeft = items.reduce(function (a, p) { const pr = C.practiceProgress(p); return a + p.mins * (1 - pr.done / pr.total); }, 0);
    const bosses = path.modules.filter(function (m) { return C.moduleProgress(m).boss; }).length;
    const todayQuota = Math.max(1, Math.ceil(perDayLessons + doneToday)) ;
    return {
      path: path, lessons: lessons, left: left, done: done, total: lessons.length, pct: lessons.length ? done / lessons.length : 0,
      minsLeft: minsLeft, minsTotal: minsTotal, daysLeft: daysLeft, end: P.planEnd(), perDayMins: perDayMins, perDayLessons: perDayLessons,
      paceLessons: paceLessons, paceMinsPerDay: paceMinsPerDay, projected: projected, onTrack: projected ? KS.dayNum(projected) <= end : false,
      practiceDone: pDone, practiceTotal: items.length, practiceMinsLeft: pMinsLeft, bosses: bosses, bossesTotal: path.modules.length,
      doneToday: doneToday, todayQuota: todayQuota, todayLeft: Math.max(0, todayQuota - doneToday), current: C.nextUp()
    };
  };

  /** One-line status used on Home/Today: "34% · 12 h left · on track". */
  P.planStrip = function () {
    const st = P.planStats();
    const status = !st.left.length ? h('span.chip.good', '✓ path complete') : st.projected ? h('span.chip' + (st.onTrack ? '.good' : '.warn'), st.onTrack ? 'on track' : 'behind — see plan') : h('span.chip.accent', 'start today');
    return h('a.plan-strip', { href: '#/plan' },
      h('span.plan-strip-emoji', st.path.emoji),
      h('div.plan-strip-main', h('div.plan-strip-title', st.path.title, ' · ', Math.round(st.pct * 100) + '%'), U.bar(st.pct), h('div.muted.small', st.done + ' / ' + st.total + ' lessons · ' + fmtTime(st.minsLeft) + ' left · ' + KS.plural(st.daysLeft, 'day') + ' to your target')),
      status);
  };

  // ====================================================================
  // Plan page
  // ====================================================================
  P.plan = function (opts) {
    opts = opts || {}; const st = P.planStats(); const root = h('div.plan');

    // --- choose the path and the date ---
    const pathBtns = h('div.seg', { role: 'group', 'aria-label': 'Study path' }, (KS.paths || []).map(function (p) {
      const on = st.path.id === p.id || (!p.modules && st.path.id === 'all');
      return h('button' + (on ? '.on' : ''), { type: 'button', 'aria-pressed': String(on), onclick: function () { S.state.settings.path = p.id; S.save(); if (opts.redraw) opts.redraw(); } }, p.emoji + ' ' + p.title);
    }));
    const date = h('input', { type: 'date', value: st.end, min: KS.today(), 'aria-label': 'Target date' });
    date.addEventListener('change', function () { if (/^\d{4}-\d{2}-\d{2}$/.test(date.value)) { S.state.settings.planEnd = date.value; S.save(); if (opts.redraw) opts.redraw(); } });
    const pathDef = (KS.paths || []).filter(function (p) { return p.id === st.path.id; })[0];
    root.appendChild(h('div.panel.plan-setup',
      h('div.plan-setup-row', h('div', h('b', 'Your path'), h('div.muted.small', (pathDef && pathDef.blurb) || st.path.blurb)), pathBtns),
      h('div.plan-setup-row', h('div', h('b', 'Finish by'), h('div.muted.small', 'Pick the day you want this path done (for example, your first day back at work).')), date)));

    // --- where you are ---
    const status = !st.left.length ? ['good', '🎉 You have finished this path.', 'Pick the “Everything” path to keep going, or redo bosses and practice projects.']
      : !st.projected ? ['accent', 'Let’s start: ' + fmtTime(st.perDayMins) + ' a day gets you there.', 'That is about ' + Math.max(1, Math.round(st.perDayLessons * 10) / 10) + ' lessons a day until ' + fmtDate(st.end) + '.']
      : st.onTrack ? ['good', '✓ On track to finish by ' + fmtDate(st.end) + '.', 'At your recent pace (' + fmtTime(st.paceMinsPerDay) + ' a day) you would finish around ' + fmtDate(st.projected) + '.']
      : ['warn', 'A bit behind: you need ' + fmtTime(st.perDayMins) + ' a day.', 'At your recent pace (' + fmtTime(st.paceMinsPerDay) + ' a day) you would finish around ' + fmtDate(st.projected) + '. Either study a little more each day, or move your date.'];
    root.appendChild(h('div.plan-hero.tone-' + status[0],
      U.ring(st.pct, opts.compact ? 84 : 112, opts.compact ? 8 : 10, h('div', h('div.goal-num', Math.round(st.pct * 100) + '%'), h('div.goal-of', 'of path'))),
      h('div.plan-hero-main', h('h3', status[1]), h('p.muted', status[2]),
        h('div.plan-nums',
          num('📘', st.done + ' / ' + st.total, 'lessons done'),
          num('⏳', fmtTime(st.minsLeft), 'of lessons left'),
          num('📅', KS.plural(st.daysLeft, 'day'), 'until ' + fmtDate(st.end)),
          num('⚔️', st.bosses + ' / ' + st.bossesTotal, 'bosses beaten'),
          num('🛠️', st.practiceDone + ' / ' + st.practiceTotal, 'practice done')))));
    function num(e, big, label) { return h('div.plan-num', h('div.plan-num-big', e + ' ' + big), h('div.plan-num-label', label)); }

    // --- today ---
    const todayBox = h('div.panel.plan-today', h('h3', '📋 Today'));
    if (st.left.length) {
      const nextLessons = st.left.slice(0, Math.max(1, st.todayLeft)); const firstMod = st.current && st.current.module;
      todayBox.appendChild(h('p.muted.small', st.todayLeft ? 'To stay on track: ' + KS.plural(st.todayLeft, 'more lesson') + ' today (' + KS.plural(st.doneToday, 'done', 'done') + ' already).' : 'Today’s lessons are done ✓ Anything extra is a head start on tomorrow.'));
      const list = h('ol.plan-list');
      (st.todayLeft ? nextLessons : st.left.slice(0, 1)).forEach(function (l) {
        const ls = S.peek(l.id); const part = ls && ls.pos > 0;
        list.appendChild(h('li', h('a.plan-item', { href: '#/lesson/' + l.id, style: { '--wc': l.world.color } }, h('span.plan-item-emoji', l.module.emoji), h('span.plan-item-main', h('b', l.title), h('span.muted.small', l.module.title + ' · ' + (l.mins || 8) + ' min' + (part ? ' · in progress' : '') + (l.lab ? ' · 🧪 lab' : ''))), h('span.btn.sm.primary', part ? 'Resume' : 'Start'))));
      });
      todayBox.appendChild(list);
      if (firstMod) todayBox.appendChild(h('p.small.muted', 'You are in ', h('a', { href: '#/module/' + firstMod.id }, firstMod.emoji + ' ' + firstMod.title), ' (' + C.moduleProgress(firstMod).done + ' of ' + firstMod.lessons.length + ' lessons).'));
    }
    const due = KS.srs.counts().due;
    const extras = h('div.plan-extras');
    if (due) extras.appendChild(h('a.qa.hot', { href: '#/' + (opts.pocket ? 'play' : 'arcade') + '/flash' }, h('div.qa-emoji', '🃏'), h('div', h('div.qa-title', due + ' flashcards due'), h('div.qa-sub', 'Ten minutes keeps it all in your head.'))));
    const pr = P.suggestPractice();
    if (pr) extras.appendChild(h('a.qa', { href: '#/practice/' + pr.id }, h('div.qa-emoji', pr.emoji), h('div', h('div.qa-title', 'Practice: ' + pr.title), h('div.qa-sub', (pr.kind === 'project' ? 'Project' : pr.kind === 'drill' ? 'Drill' : 'Exercise') + ' · about ' + fmtTime(pr.mins) + ' · in Go'))));
    extras.appendChild(h('a.qa', { href: '#/' + (opts.pocket ? 'lib/decoder' : 'library/decoder') }, h('div.qa-emoji', '🔍'), h('div', h('div.qa-title', 'Decode a real ticket'), h('div.qa-sub', 'Paste one from work: see the jargon explained.'))));
    todayBox.appendChild(extras);
    root.appendChild(todayBox);

    // --- what's left, module by module ---
    root.appendChild(h('h2.section-title', 'The whole path'));
    const showDone = h('label.plan-toggle', h('input', { type: 'checkbox' }), ' Show finished modules');
    root.appendChild(showDone);
    const list = h('div.plan-mods');
    function drawMods() {
      KS.clear(list); const show = showDone.querySelector('input').checked; let lastWorld = null;
      st.path.modules.forEach(function (m, i) {
        const p = C.moduleProgress(m); if (p.complete && p.boss && !show) return;
        if (m.world !== lastWorld) { lastWorld = m.world; list.appendChild(h('div.plan-world', { style: { '--wc': m.world.color } }, m.world.emoji + ' ' + m.world.title)); }
        const left = m.lessons.filter(function (l) { return !S.isDone(l.id); }).reduce(function (a, l) { return a + (l.mins || 8); }, 0);
        const here = st.current && st.current.module === m;
        const pi = C.practiceFor(m.lessons.map(function (l) { return l.id; })).filter(function (x) { return x.kind === 'exercise' || x.lessons[0] && m.lessons.some(function (l) { return l.id === x.lessons[0]; }); });
        list.appendChild(h('a.plan-mod' + (here ? '.here' : '') + (p.complete ? '.done' : ''), { href: '#/module/' + m.id, style: { '--wc': m.world.color } },
          h('span.plan-mod-n', String(i + 1)),
          h('span.plan-mod-emoji', m.emoji),
          h('span.plan-mod-main', h('span.plan-mod-title', m.title, here ? h('span.chip.accent', 'you are here') : null), U.bar(p.pct, 'wc'),
            h('span.muted.small', p.done + ' / ' + p.total + ' lessons' + (left ? ' · ' + fmtTime(left) + ' left' : '') + (p.boss ? ' · ⚔️ boss beaten' : p.complete ? ' · boss waiting' : '') + (pi.length ? ' · 🛠️ ' + KS.plural(pi.length, 'practice item') : ''))),
          h('span.plan-mod-state', p.complete ? (p.boss ? '✓' : '⚔️') : p.done ? Math.round(p.pct * 100) + '%' : '')));
      });
      if (!list.children.length) list.appendChild(U.empty('🎓', 'Nothing left on this path', 'Tick “show finished” to see it all.'));
    }
    showDone.querySelector('input').addEventListener('change', drawMods); drawMods();
    root.appendChild(list);
    const others = C.modules.length - st.path.modules.length;
    if (st.path.id !== 'all' && others > 0) root.appendChild(h('p.muted.small.plan-after', 'After this path: ' + KS.plural(others, 'more module') + ' in the full course (architecture, scaling, AI and more). Switch to “Everything” any time — your progress carries over.'));
    return root;
  };

  /** The practice item to suggest next: started-but-unfinished first, then the first one whose lessons you've done. */
  P.suggestPractice = function () {
    const items = C.practiceItems().filter(function (p) { return !C.practiceProgress(p).complete; });
    return items.filter(function (p) { return C.practiceProgress(p).started; })[0] || items.filter(C.practiceReady)[0] || null;
  };

  // ====================================================================
  // Practice page
  // ====================================================================
  const REPO_GIT = 'https://github.com/Hazzad123/All-the-mad-shit.git';
  function copyBtn(text) {
    return h('button.btn.sm.ghost.copy-btn', { type: 'button', 'aria-label': 'Copy command', onclick: function (e) {
      const b = e.currentTarget;
      const ok = function () { b.textContent = 'Copied ✓'; setTimeout(function () { b.textContent = 'Copy'; }, 1400); };
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(ok, function () { U.toast('Select the command and copy it by hand.'); }); else U.toast('Select the command and copy it by hand.');
    } }, 'Copy');
  }
  function cmdRow(cmd) { return h('div.cmd-row', h('code.cmd', cmd), copyBtn(cmd)); }
  function levelDots(n) { return h('span.level-dots', { title: ['', 'Gentle', 'Moderate', 'Stretch'][n] + ' difficulty', 'aria-label': ['', 'Gentle', 'Moderate', 'Stretch'][n] + ' difficulty' }, [1, 2, 3].map(function (i) { return h('i' + (i <= n ? '.on' : '')); })); }

  P.practiceCard = function (item, opts) {
    opts = opts || {}; const pr = C.practiceProgress(item);
    const lessons = item.lessons.map(function (id) { return C.meta(id); }).filter(Boolean);
    const card = h('div.practice-card' + (pr.complete ? '.done' : ''), { id: 'practice-' + item.id });
    const steps = h('div.practice-steps');
    item.steps.forEach(function (stp) {
      const box = h('input', { type: 'checkbox', 'aria-label': 'Done: ' + stp.title }); box.checked = S.stepDone(item.id, stp.id);
      box.addEventListener('change', function () {
        S.setStep(item.id, stp.id, box.checked);
        if (box.checked) { S.addXp(item.kind === 'project' ? 40 : 30); U.toast(C.practiceProgress(item).complete ? '🎉 ' + item.title + ' complete!' : '✓ Nice — step ticked off.', 'good'); KS.game.check(true); }
        if (opts.redraw) opts.redraw();
      });
      steps.appendChild(h('div.practice-step' + (box.checked ? '.done' : ''), h('label.practice-step-head', box, h('span', stp.title)), cmdRow(stp.cmd)));
    });
    card.appendChild(h('div.practice-head', h('span.practice-emoji', item.emoji),
      h('div.practice-main', h('h3', item.title), h('p.muted', item.summary),
        h('div.practice-meta', U.chip(item.kind === 'project' ? '🏗️ project · ' + item.steps.length + ' milestones' : item.kind === 'drill' ? '⌨️ drill · ' + item.steps.length + ' tasks' : '🧩 exercise'), U.chip('⏱ ~' + fmtTime(item.mins)), levelDots(item.level), pr.complete ? U.chip('✓ done', 'good') : pr.started ? U.chip(pr.done + ' / ' + pr.total, 'accent') : null)),
      h('a.btn.sm', { href: item.url, target: '_blank', rel: 'noopener noreferrer' }, 'Open on GitHub ↗')));
    card.appendChild(h('div.practice-skills', item.skills.map(function (s) { return h('span.chip', s); })));
    if (lessons.length) card.appendChild(h('div.practice-lessons', h('span.muted.small', 'Learn it first: '), lessons.map(function (l) { return h('a.chip' + (S.isDone(l.id) ? '.good' : ''), { href: '#/lesson/' + l.id }, (S.isDone(l.id) ? '✓ ' : '') + l.title); })));
    card.appendChild(steps);
    card.appendChild(h('p.muted.small', 'Stuck? Read the exercise’s README (it lists what to search for), run one test with ', h('code', '-run TestName -v'), ', and after a proper try compare with ', h('code', 'solutions/' + item.dir), '.'));
    return card;
  };

  P.practice = function (opts) {
    opts = opts || {}; const root = h('div.practice');
    const items = C.practiceItems(); const done = items.filter(function (p) { return C.practiceProgress(p).complete; }).length;
    root.appendChild(h('div.panel.practice-intro',
      h('h3', '🐹 Real Go, real tests'),
      KS.mdEl('Reading about code only gets you so far. **Drills** are hands-on terminal and Git tasks with answers to check. **Exercises** are small, work-like tasks in **Go** with tests that tell you when it is right. **Projects** are small real services built in milestones. Everything uses only the standard library.\n\n**Set up once** (on your own machine, in a terminal):'),
      cmdRow('git clone ' + REPO_GIT), cmdRow('cd All-the-mad-shit/go-practice'),
      KS.mdEl('Then run the command next to each step. Tests fail until your code is right. Tick the step off here when they pass. Each folder’s **README** reads like a ticket, with hints and **what to search for**.'),
      h('div.muted.small', done + ' of ' + items.length + ' complete')));
    const tabBar = h('div.seg', { role: 'group', 'aria-label': 'Filter practice' }); let filter = opts.filter || 'all';
    const list = h('div.practice-list');
    function draw() {
      KS.clear(list); KS.clear(tabBar);
      [['all', 'All'], ['drill', 'Drills'], ['exercise', 'Exercises'], ['project', 'Projects']].forEach(function (t) { tabBar.appendChild(h('button' + (filter === t[0] ? '.on' : ''), { type: 'button', 'aria-pressed': String(filter === t[0]), onclick: function () { filter = t[0]; draw(); } }, t[1])); });
      items.filter(function (p) { return filter === 'all' || p.kind === filter; }).forEach(function (p) { list.appendChild(P.practiceCard(p, { redraw: draw })); });
      if (opts.focus) { const el = list.querySelector('#practice-' + opts.focus); if (el) { el.classList.add('focus'); setTimeout(function () { el.scrollIntoView({ block: 'start' }); }, 30); } opts.focus = null; }
    }
    draw();
    root.appendChild(tabBar); root.appendChild(list);
    return root;
  };

  /** Small side card for a module page: the practice items for these lessons. */
  P.practiceSide = function (lessonIds) {
    const items = C.practiceFor(lessonIds); if (!items.length) return null;
    return h('div.side-card.col', h('b', '🛠️ Practise in Go'), items.map(function (p) { const pr = C.practiceProgress(p); return h('a.side-lab', { href: '#/practice/' + p.id }, h('span', p.emoji + ' ' + p.title), h('span.muted.small', pr.complete ? '✓' : pr.done + '/' + pr.total)); }));
  };

  // ====================================================================
  // Project Bootcamp: the focused section for the current project
  // ====================================================================
  // One-time switch: the project path becomes the learner's focus when this version first loads.
  if (S.state && !S.state.flags['path-project']) { S.state.settings.path = 'project'; S.state.flags['path-project'] = true; S.save(); }

  const BOOTCAMP_PRACTICE = ['drill-01-log-detective', 'drill-02-curl-jq', 'drill-03-git-rescue', 'proj-followup-pipeline', 'proj-otp-signup', 'ex-03', 'ex-10', 'ex-11', 'ex-12', 'ex-13', 'proj-webhook-receiver', 'proj-job-queue'];
  P.bootcamp = function (opts) {
    opts = opts || {};
    const def = (KS.paths || []).filter(function (p) { return p.id === 'project'; })[0];
    const root = h('div.bootcamp');
    if (!def) return root;
    const modules = def.modules.map(function (id) { return C.moduleById[id]; }).filter(Boolean);
    const lessons = []; modules.forEach(function (m) { m.lessons.forEach(function (l) { lessons.push(l); }); });
    const left = lessons.filter(function (l) { return !S.isDone(l.id); });
    const done = lessons.length - left.length; const pct = lessons.length ? done / lessons.length : 0;
    const minsLeft = left.reduce(function (a, l) { return a + (l.mins || 8); }, 0);
    const inProg = lessons.filter(function (l) { const x = S.peek(l.id); return x && !x.done && x.pos > 0; })[0];
    const next = inProg || left[0];

    root.appendChild(h('div.plan-hero.tone-accent',
      U.ring(pct, opts.compact ? 84 : 112, opts.compact ? 8 : 10, h('div', h('div.goal-num', Math.round(pct * 100) + '%'), h('div.goal-of', 'bootcamp'))),
      h('div.plan-hero-main',
        h('h3', next ? (inProg ? 'Pick up where you left off' : done ? 'Up next' : 'Start here') : '🎉 Bootcamp complete'),
        next ? h('p.muted', next.module.emoji + ' ' + next.module.title + ' · ' + next.title) : h('p.muted', 'Keep going with practice projects and the rest of the course.'),
        h('div.plan-nums',
          h('div.plan-num', h('div.plan-num-big', '📘 ' + done + ' / ' + lessons.length), h('div.plan-num-label', 'lessons done')),
          h('div.plan-num', h('div.plan-num-big', '⏳ ' + fmtTime(minsLeft)), h('div.plan-num-label', 'of lessons left')),
          h('div.plan-num', h('div.plan-num-big', '🧩 ' + modules.length), h('div.plan-num-label', 'modules'))),
        next ? h('a.btn.primary', { href: '#/lesson/' + next.id, style: { marginTop: '12px' } }, inProg ? 'Resume ▸' : 'Start ▸') : null)));

    if (C.path().id !== 'project') {
      root.appendChild(h('div.panel', h('p', 'Your plan is following a different path. '),
        h('button.btn.sm', { type: 'button', onclick: function () { S.state.settings.path = 'project'; S.save(); if (opts.redraw) opts.redraw(); } }, 'Make the bootcamp my plan')));
    }

    root.appendChild(h('div.panel', h('h3', '🗓️ How to use the bootcamp'), KS.mdEl(
      '1. **Week 1 — speak the language.** Work through *The Domain & the Platform* and *Reading & Breaking Down Tickets*. Paste a real ticket into the **Ticket Decoder** and read the lessons it suggests.\n' +
      '2. **Week 2 — your dev loop.** *Your Dev Loop*, then Go services and testing. Start the **otp-signup** Go project: it builds an endpoint like the ones in your tickets, step by step.\n' +
      '3. **Week 3 — AWS and pipelines.** DynamoDB, Cognito, queues, then *Event-Driven Features & Production*. Finish with debugging and the worked tickets.\n\n' +
      'Little and often beats marathons: one lesson plus ten minutes of flashcards a day keeps it all in your head.')));

    root.appendChild(h('h2.section-title', 'The bootcamp, module by module'));
    const list = h('div.plan-mods'); let lastWorld = null;
    modules.forEach(function (m, i) {
      const p = C.moduleProgress(m);
      if (m.world !== lastWorld) { lastWorld = m.world; list.appendChild(h('div.plan-world', { style: { '--wc': m.world.color } }, m.world.emoji + ' ' + m.world.title)); }
      const mleft = m.lessons.filter(function (l) { return !S.isDone(l.id); }).reduce(function (a, l) { return a + (l.mins || 8); }, 0);
      const here = next && next.module === m;
      list.appendChild(h('a.plan-mod' + (here ? '.here' : '') + (p.complete ? '.done' : ''), { href: '#/module/' + m.id, style: { '--wc': m.world.color } },
        h('span.plan-mod-n', String(i + 1)), h('span.plan-mod-emoji', m.emoji),
        h('span.plan-mod-main', h('span.plan-mod-title', m.title, here ? h('span.chip.accent', 'you are here') : null), U.bar(p.pct, 'wc'),
          h('span.muted.small', p.done + ' / ' + p.total + ' lessons' + (mleft ? ' · ' + fmtTime(mleft) + ' left' : '') + (p.boss ? ' · ⚔️ boss beaten' : ''))),
        h('span.plan-mod-state', p.complete ? (p.boss ? '✓' : '⚔️') : p.done ? Math.round(p.pct * 100) + '%' : '')));
    });
    root.appendChild(list);

    root.appendChild(h('h2.section-title', 'Hands-on: Go practice for this project'));
    const pr = h('div.decoder-lessons');
    BOOTCAMP_PRACTICE.map(function (id) { return C.practiceItems().filter(function (x) { return x.id === id; })[0]; }).filter(Boolean).forEach(function (item) {
      const prog = C.practiceProgress(item);
      pr.appendChild(h('a.plan-item', { href: '#/practice/' + item.id }, h('span.plan-item-emoji', item.emoji),
        h('span.plan-item-main', h('b', (prog.complete ? '✓ ' : '') + item.title), h('span.muted.small', (item.kind === 'project' ? 'Project · ' : item.kind === 'drill' ? 'Drill · ' : 'Exercise · ') + prog.done + ' / ' + prog.total + ' · ~' + fmtTime(item.mins)))));
    });
    root.appendChild(pr);

    root.appendChild(h('h2.section-title', 'Quick tools'));
    root.appendChild(h('div.plan-extras',
      h('a.qa', { href: '#/' + (opts.pocket ? 'lib/decoder' : 'library/decoder') }, h('div.qa-emoji', '🔍'), h('div', h('div.qa-title', 'Ticket Decoder'), h('div.qa-sub', 'Paste a work ticket: jargon explained, lessons suggested.'))),
      h('a.qa', { href: '#/sheet/pb-landscape' }, h('div.qa-emoji', '📄'), h('div', h('div.qa-title', 'Bootcamp cheat sheets'), h('div.qa-sub', 'Domain, dev loop and pipelines on one page each.'))),
      h('a.qa', { href: '#/plan' }, h('div.qa-emoji', '🎯'), h('div', h('div.qa-title', 'My plan'), h('div.qa-sub', 'Set a finish date and see what to do today.')))));
    return root;
  };

  // ====================================================================
  // Ticket Decoder
  // ====================================================================
  const STATUS = {
    200: 'OK — it worked.', 201: 'Created — a new thing was made.', 202: 'Accepted — received, will be processed later.', 204: 'No Content — worked, nothing to send back.',
    301: 'Moved Permanently — redirect, forever.', 302: 'Found — temporary redirect.', 304: 'Not Modified — your cached copy is still good.',
    400: 'Bad Request — the input was invalid (e.g. failed validation).', 401: 'Unauthorized — not signed in, or the token is missing/invalid.', 403: 'Forbidden — signed in, but not allowed.',
    404: 'Not Found — no such thing.', 405: 'Method Not Allowed — wrong HTTP method for this URL.', 409: 'Conflict — clashes with the current state (e.g. already exists).', 410: 'Gone — existed once, not any more (e.g. expired).',
    415: 'Unsupported Media Type — wrong Content-Type.', 422: 'Unprocessable Content — well-formed but semantically wrong.', 423: 'Locked — temporarily locked (e.g. too many attempts).', 429: 'Too Many Requests — rate limited; try again later (often with a Retry-After header).',
    500: 'Internal Server Error — the server broke.', 502: 'Bad Gateway — a server in the middle got a bad answer from the next one.', 503: 'Service Unavailable — down or overloaded; try later.', 504: 'Gateway Timeout — a server in the middle gave up waiting.'
  };
  const NOT_STATUS_AFTER = /^\s*(ms|milliseconds?|s|secs?|seconds?|mins?|minutes?|hours?|days?|chars?|characters?|px|%|kb|mb|gb|items?|users?|rows?|lines?)\b/i;
  const CATEGORIES = [
    { id: 'env', title: '⚙️ Configuration settings', re: /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+){1,}\b/g,
      why: 'Names in CAPITALS_WITH_UNDERSCORES are usually **settings read from environment variables** (or a config/secrets store), so they can differ per environment without changing code.', lessons: ['go-config-shutdown', 'aws-config-secrets'] },
    { id: 'path', title: '🛣️ Endpoint paths', re: /(?:^|[\s`'"(])((?:\/[A-Za-z0-9_{}:.-]+){2,})/g, group: 1,
      why: 'These are **URL paths of HTTP endpoints**. The first segments often show the service and the API version (e.g. `/v4/`). The method (GET/POST…) and the request/response bodies form the endpoint’s *contract*.', lessons: ['http-methods', 'api-rest', 'go-http-server'] },
    { id: 'field', title: '🏷️ Field names (JSON or database)', re: /\b[a-z]+(?:[A-Z][a-z0-9]*)+\b|\b[a-z]+(?:_[a-z0-9]+)+\b/g,
      why: '`camelCase` and `snake_case` words are usually **field names**: keys in a JSON request/response, or columns/attributes in a database table. The ticket is telling you the exact names to use.', lessons: ['go-json', 'ddb-basics', 'db-keys-relationships'] },
    { id: 'name', title: '🏢 Your team’s own services, tables and repos', re: /\b[a-z][a-z0-9]*(?:-[a-z0-9{}]+){1,}\b/g,
      why: 'lower-case-with-hyphens names are usually **your company’s own services, repositories, queues or tables** (`{env}` means “dev/staging/prod goes here”). No search engine knows them: look them up in the service catalogue, README or codebase, or ask your team who owns them.', lessons: ['wc-services', 'wc-navigate'] },
    { id: 'acronym', title: '🔤 Acronyms Keystone doesn’t know yet', re: /\b[A-Z]{2,6}s?\b/g,
      why: 'Unrecognised acronyms are often **team or product shorthand**. Search your company wiki first; if it’s a tech term, search for it with the language or platform name.', lessons: ['dt-decode', 'fa-search'] }
  ];
  let index = null;
  function buildIndex() {
    // case-insensitive phrases (normal terms) and case-sensitive short ALL-CAPS acronyms, longest first
    const ci = [], cs = [];
    C.terms().forEach(function (g) {
      [g.term].concat(g.aka || []).forEach(function (t) {
        t = String(t || '').trim(); if (t.length < 2) return;
        const caps = t === t.toUpperCase() && /[A-Z]/.test(t);   // ALL-CAPS terms (OTP, UPDATE) only match in capitals
        if (!caps && t.length < 3) return;
        (caps ? cs : ci).push({ t: t, slug: g.slug });
      });
    });
    const esc = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'); };
    const mk = function (arr, flags) {
      if (!arr.length) return null; arr.sort(function (a, b) { return b.t.length - a.t.length; });
      const map = {}; arr.forEach(function (x) { const k = flags.indexOf('i') >= 0 ? x.t.toLowerCase().replace(/\s+/g, ' ') : x.t; if (!map[k]) map[k] = x.slug; });
      return { re: new RegExp('(?<![A-Za-z0-9_])(' + arr.map(function (x) { return esc(x.t); }).join('|') + ')(?![A-Za-z0-9_])', flags), map: map, ci: flags.indexOf('i') >= 0 };
    };
    index = { ci: mk(ci, 'gi'), cs: mk(cs, 'g'), n: C.terms().length };
  }
  /** Find glossary terms and status codes in text. Returns non-overlapping matches sorted by position. */
  function findTerms(text) {
    if (!index || index.n !== C.terms().length) buildIndex();
    const hits = [];
    [index.cs, index.ci].forEach(function (ix) {
      if (!ix) return; ix.re.lastIndex = 0; let m;
      while ((m = ix.re.exec(text))) { const key = ix.ci ? m[1].toLowerCase().replace(/\s+/g, ' ') : m[1]; const slug = ix.map[key]; if (slug) hits.push({ start: m.index, end: m.index + m[1].length, slug: slug, text: m[1] }); }
    });
    const sre = /\b([1-5]\d\d)\b/g; let m;
    while ((m = sre.exec(text))) { if (STATUS[m[1]] && !NOT_STATUS_AFTER.test(text.slice(m.index + 3, m.index + 20))) hits.push({ start: m.index, end: m.index + 3, status: m[1], text: m[1] }); }
    hits.sort(function (a, b) { return a.start - b.start || (b.end - b.start) - (a.end - a.start); });
    const out = []; let upto = -1;
    hits.forEach(function (x) { if (x.start >= upto) { out.push(x); upto = x.end; } });
    return out;
  }
  function unknowns(text, known) {
    const seen = {}; const res = [];
    CATEGORIES.forEach(function (cat) {
      cat.re.lastIndex = 0; let m; const found = [];
      while ((m = cat.re.exec(text))) {
        const w = (cat.group ? m[cat.group] : m[0]).replace(/[.,;:]+$/, '');
        const lw = w.toLowerCase();
        if (seen[lw] || known[lw] || w.length < 3 || C.term(w)) continue;
        if (cat.id === 'acronym' && /^(OK|ID|IDS|TBD|AC\d*|ETA|FYI|ASAP|NB|PR|PRS|QA|UI|UX|GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(w)) continue;
        seen[lw] = true; found.push(w);
      }
      if (found.length) res.push({ cat: cat, words: found.slice(0, 24) });
    });
    return res;
  }
  const SAMPLE = 'Title: Add order cancellation endpoint\n\nDescription: Customers can cancel an order before it is dispatched. Called from the Order Details screen in the mobile app.\n\nEndpoint: POST /orders/v2/{orderId}/cancel\nHeaders: Authorization: Bearer <access token>\n\nRules:\n- Return 404 if the order does not belong to the caller (avoid IDOR)\n- Return 409 if the order status is DISPATCHED\n- Make the call idempotent using the Idempotency-Key header\n- Publish an order.cancelled event to the order-events SNS topic\n- Refund via the payments-gateway service; retry with exponential backoff\n- Update the orders-{env} DynamoDB table with a conditional write on status\n\nResponse 200: { "orderId": "uuid", "status": "CANCELLED", "refundId": "string" }\n\nSettings: CANCEL_WINDOW_MINUTES (default 30)\n\nAcceptance criteria:\nAC1 Given a pending order, when cancelled, then status is CANCELLED and a refund is requested\nAC2 Given a dispatched order, expect 409 Conflict\nAC3 Repeating the same request with the same Idempotency-Key returns the same response';

  P.decoder = function () {
    const root = h('div.decoder');
    const ta = h('textarea.decoder-input', { rows: '12', spellcheck: 'false', 'aria-label': 'Ticket text', placeholder: 'Paste a ticket, a design comment, a Slack thread or an error message here…' });
    const out = h('div.decoder-out', { 'aria-live': 'polite' });
    root.appendChild(h('div.panel.decoder-intro',
      KS.mdEl('Paste anything from work: a ticket, a tech lead’s comment, an error. Keystone highlights every term it can explain (**tap one** for its meaning), lists the lessons that teach them, and sorts the rest — settings, field names, your team’s own service names — so you know what to look up and what to ask.\n\n🔒 **Private:** this runs entirely in your browser. Nothing you paste is sent anywhere or saved.'),
      ta,
      h('div.decoder-btns',
        h('button.btn.primary', { type: 'button', onclick: run }, '🔍 Decode'),
        h('button.btn', { type: 'button', onclick: function () { ta.value = SAMPLE; run(); } }, 'Try an example ticket'),
        h('button.btn.ghost', { type: 'button', onclick: function () { ta.value = ''; KS.clear(out); ta.focus(); } }, 'Clear'))));
    root.appendChild(out);
    function run() {
      KS.clear(out); const text = ta.value; if (!text.trim()) { ta.focus(); return; }
      if (!C.allLoaded) { out.appendChild(U.spinner('Loading the glossary…')); C.loadAll().then(run); return; }
      const hits = findTerms(text);
      // highlighted copy of the text
      let html = '', at = 0; const terms = {}; const statuses = {}; const known = {};
      hits.forEach(function (x) {
        html += KS.esc(text.slice(at, x.start));
        if (x.status) { statuses[x.status] = true; html += '<mark class="dec-status" title="' + KS.esc(STATUS[x.status]) + '">' + KS.esc(x.text) + '</mark>'; }
        else { terms[x.slug] = (terms[x.slug] || 0) + 1; known[x.text.toLowerCase()] = true; html += '<mark class="term dec-term" data-term="' + KS.esc(x.slug) + '" tabindex="0" role="button">' + KS.esc(x.text) + '</mark>'; }
        at = x.end;
      });
      html += KS.esc(text.slice(at));
      const slugs = Object.keys(terms); const codes = Object.keys(statuses);
      out.appendChild(h('div.panel', h('h3', '📄 Your text, decoded'), h('p.muted.small', slugs.length + ' known terms' + (codes.length ? ' and ' + codes.length + ' status codes' : '') + ' highlighted. Tap a highlighted word for its meaning.'), h('div.decoder-text', { html: html })));
      // terms with definitions
      if (slugs.length || codes.length) {
        const dl = h('div.decoder-terms');
        slugs.map(function (s) { return C.glossary[s]; }).filter(Boolean).sort(function (a, b) { return a.term.localeCompare(b.term); }).forEach(function (g) {
          const meta = C.meta(g.lessons[0]);
          dl.appendChild(h('div.dec-def', h('b', g.term), h('span', { html: ' — ' + KS.md.inline(g.def) }), meta ? h('a.small', { href: '#/lesson/' + meta.id }, ' · ' + (S.isDone(meta.id) ? '✓ ' : '') + meta.title) : null));
        });
        codes.sort().forEach(function (c) { dl.appendChild(h('div.dec-def', h('b', c), h('span', ' — ' + STATUS[c]), h('a.small', { href: '#/lesson/http-status' }, ' · Status Codes'))); });
        out.appendChild(h('div.panel', h('h3', '📖 What these words mean'), dl));
      }
      // lessons to read, most relevant first
      // Specific, multi-word terms say more about a lesson than generic ones ("service", "event"); a term's
      // first lesson is the one that teaches it, later ones only mention it.
      const score = {};
      slugs.forEach(function (s) {
        const g = C.glossary[s]; if (!g) return;
        const w = (1 + g.term.split(/\s+/).length * 0.5 + (g.term === g.term.toUpperCase() ? 0.5 : 0)) / Math.sqrt(g.lessons.length);
        g.lessons.forEach(function (id, i) { score[id] = (score[id] || 0) + w * (i === 0 ? 1 : 0.25); });
      });
      if (codes.length) score['http-status'] = (score['http-status'] || 0) + codes.length;
      const unk = unknowns(text, known);
      unk.forEach(function (u) { u.cat.lessons.forEach(function (id) { if (C.meta(id)) score[id] = (score[id] || 0) + 0.5; }); });
      const top = Object.keys(score).filter(function (id) { return C.meta(id); }).sort(function (a, b) { return score[b] - score[a] || C.meta(a).order - C.meta(b).order; }).slice(0, 10);
      if (top.length) out.appendChild(h('div.panel', h('h3', '🎓 Lessons that will help'), h('p.muted.small', 'Ranked by how much of this text they explain.'),
        h('div.decoder-lessons', top.map(function (id) { const l = C.meta(id); return h('a.plan-item', { href: '#/lesson/' + id, style: { '--wc': l.world.color } }, h('span.plan-item-emoji', l.module.emoji), h('span.plan-item-main', h('b', (S.isDone(id) ? '✓ ' : '') + l.title), h('span.muted.small', l.module.title + ' · ' + (l.mins || 8) + ' min'))); }))));
      // the rest, sorted into kinds
      if (unk.length) {
        const box = h('div.panel', h('h3', '🧩 Words Keystone can’t define — and what they probably are'), h('p.muted.small', 'These aren’t in the glossary. That’s normal: many are your team’s own names. Here is what each kind usually means and where to look.'));
        unk.forEach(function (u) {
          box.appendChild(h('div.dec-cat', h('b', u.cat.title), h('div.dec-words', u.words.map(function (w) { return h('code', w); })), KS.mdEl(u.cat.why, 'div.md.small'),
            h('div.small', 'Background: ', u.cat.lessons.filter(function (id) { return C.meta(id); }).map(function (id, i) { return [i ? ' · ' : '', h('a', { href: '#/lesson/' + id }, C.meta(id).title)]; }))));
        });
        out.appendChild(box);
      }
      out.appendChild(h('div.panel', h('h3', '🧭 Next steps'), KS.mdEl('1. Read the highlighted definitions, then the top lesson or two.\n2. For your team’s own names, check the README, the service catalogue or the codebase (`grep -r name`), or ask.\n3. Write down anything still unclear as a **question on the ticket** — see the lesson “Unknowns & Clarifying Questions”.\n4. Slice the work into small steps — see “Slicing Work into Steps”.')));
      try { C.linkTerms(out.querySelector('.decoder-terms') || out, []); } catch (e) { /* optional */ }
    }
    return root;
  };
})();
