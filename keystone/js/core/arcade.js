/* Keystone — arcade: flashcards (SRS), quick games, playlists and boss battles. Shared by Studio and Pocket. */
(function () {
  'use strict';
  const KS = window.KS, h = KS.h, S = KS.store, C = KS.content, U = KS.ui;
  const A = (KS.arcade = {});

  A.cats = [['action', '🕹️ Proper games', 'Real arcade games, with the learning hidden inside.'], ['simulator', '🎬 Work simulator', 'Simulated work: make the calls, write the code, review the PR. Scored at the end.'], ['work', '🛠️ Work skills', 'Hands-on games for the things you actually do at work.'], ['review', '🧠 Review and remember', 'Keep what you have learned from fading.'], ['quiz', '⚡ Quick-fire quizzes', 'Fast rounds from the lessons you have done.'], ['sim', '🎮 Simulations', 'Longer games to play with ideas.']];
  A.games = [
    { id: 'speedrun', cat: 'work', emoji: '⏱️', title: 'Status Code Speedrun', blurb: 'A real situation on each card. Tap the right HTTP status code. 60 seconds, combos count.', mins: 1 },
    { id: 'request', cat: 'work', emoji: '🧩', title: 'Build the Request', blurb: 'Snap together method, path, headers and body to hit the goal — then see the curl.', mins: 4 },
    { id: 'worksim', cat: 'simulator', emoji: '🎬', title: 'Work Simulator', blurb: 'Missions from a backend job: tickets, incidents, code reviews and design calls. Every choice is scored.', mins: 10 },
    { id: 'firewall', cat: 'action', emoji: '🛡️', title: 'Firewall Frenzy', blurb: 'Requests rain down on your API. Tap the attacks, let real patients through. It gets faster.', mins: 3 },
    { id: 'autoscale', cat: 'action', emoji: '📈', title: 'Autoscaler', blurb: 'Run the servers through a day of traffic. Spikes, bots, cold starts, a budget. Keep users happy.', mins: 2 },
    { id: 'whack', cat: 'action', emoji: '🔨', title: 'Whack-a-Bug', blurb: 'Lines of Go pop up. Whack the buggy ones, leave the good ones alone. 60 seconds.', mins: 1 },
    { id: 'plumber', cat: 'action', emoji: '🔧', title: 'Pipeline Plumber', blurb: 'Rotate the pipes to connect real AWS architectures from source to finish.', mins: 5 },
    { id: 'gocheck', cat: 'work', emoji: '🐹', title: 'Compile, Crash or Run?', blurb: 'Read a Go snippet. Will it compile, crash at runtime, or run? The classic gotchas.', mins: 4 },
    { id: 'loghunt', cat: 'work', emoji: '🪵', title: 'Log Hunter', blurb: 'Tap the slow requests, the leaked emails, the root cause. Real-looking logs.', mins: 4 },
    { id: 'awssnap', cat: 'work', emoji: '☁️', title: 'AWS Service Snap', blurb: 'A need flashes up. Name the AWS service before the clock runs out.', mins: 1 },
    { id: 'gitrush', cat: 'work', emoji: '🌿', title: 'Git Rescue Rush', blurb: 'Something’s gone wrong with Git. Pick the command that saves you. 60 seconds.', mins: 1 },
    { id: 'ladder', cat: 'work', emoji: '🪜', title: 'Latency Ladder', blurb: 'Put five operations in order from fastest to slowest. Nanoseconds to minutes.', mins: 3 },
    { id: 'oncall', cat: 'work', emoji: '📟', title: 'On-call Shift', blurb: 'Three production scenarios back to back. Every call has consequences.', mins: 8 },
    { id: 'quick', cat: 'review', emoji: '⚡', title: 'Quick Session', blurb: 'A smart mix for spare minutes: due flashcards, weak spots and fresh questions.', mins: 3 },
    { id: 'jargon', cat: 'review', emoji: '🗣️', title: 'Jargon Deck', blurb: 'Flip through the words from your tickets until they stick.', mins: 3 },
    { id: 'flash', cat: 'review', emoji: '🃏', title: 'Flashcards', blurb: 'Spaced repetition: cards return just before you would forget them.', mins: 3 },
    { id: 'daily', cat: 'review', emoji: '📅', title: 'Daily Challenge', blurb: 'Five fresh questions every day. Bonus XP the first time.', mins: 3 },
    { id: 'swipe', cat: 'quiz', emoji: '👆', title: 'Fact or Cap?', blurb: 'True or false, rapid fire. Swipe or tap.', mins: 2 },
    { id: 'rush', cat: 'quiz', emoji: '❤️', title: 'Quiz Rush', blurb: 'Twelve mixed questions, three hearts. Survive.', mins: 5 },
    { id: 'match', cat: 'quiz', emoji: '🧩', title: 'Speed Match', blurb: 'Pair terms with their meanings against the clock.', mins: 2 },
    { id: 'guess', cat: 'quiz', emoji: '🕵️', title: 'Name That Term', blurb: 'Read the definition, pick the jargon.', mins: 3 },
    { id: 'sorter', cat: 'quiz', emoji: '🧺', title: 'This or That', blurb: 'Lightning sorting rounds.', mins: 3 },
    { id: 'detective', cat: 'work', emoji: '🔎', title: 'Code Detective', blurb: 'Spot the bug. Pick the cleaner version.', mins: 4 },
    { id: 'estimator', cat: 'quiz', emoji: '📏', title: 'Fermi Estimator', blurb: 'Back-of-the-envelope guesses. Within 3× wins.', mins: 3 },
    { id: 'incident', cat: 'work', emoji: '🚨', title: 'Incident Room', blurb: 'A scenario where every decision has consequences.', mins: 5 },
    { id: 'weak', cat: 'review', emoji: '🩹', title: 'Weak Spots', blurb: 'The questions you got wrong before. Fix them.', mins: 4 },
    { id: 'tycoon', cat: 'sim', emoji: '📈', title: 'Startup Survival', blurb: 'Scale an app from 100 users to 10 million without it melting.', mins: 15, lab: 'startup-survival' }
  ];
  A.game = function (id) { return A.games.filter(function (g) { return g.id === id; })[0] || null; };
  A.hi = function (id) { const g = S.state.games[id]; return g ? g.hi || 0 : 0; };
  function record(id, score) { const g = S.state.games[id] || (S.state.games[id] = { hi: 0, plays: 0 }); g.plays++; const best = score > (g.hi || 0); if (best) g.hi = score; S.save(); KS.game.queueCheck(); return best; }
  A.record = record;
  A.extra = {};   // games defined in other files: A.extra[id] = function (host, opts) { return frame }

  // ---------- frame ----------
  function frame(host, game, opts) {
    const stage = h('div.game-stage'); const hud = h('div.game-hud'); const fill = h('div.bar-fill'); const bar = h('div.bar.game-bar', fill);
    let closed = false;
    const fr = {
      stage: stage, hud: hud, opts: opts, game: game, timers: [],
      progress: function (p) { fill.style.width = Math.round(KS.clamp(p, 0, 1) * 100) + '%'; },
      exit: function () { if (opts.onExit) opts.onExit(); },
      every: function (ms, fn) { const t = setInterval(fn, ms); fr.timers.push(function () { clearInterval(t); }); return t; },
      after: function (ms, fn) { const t = setTimeout(fn, ms); fr.timers.push(function () { clearTimeout(t); }); return t; },
      keys: null,
      destroy: function () { if (closed) return; closed = true; fr.timers.forEach(function (f) { f(); }); document.removeEventListener('keydown', onKey); root.remove(); }
    };
    function onKey(e) {
      if (!root.isConnected || e.defaultPrevented) return; if (document.querySelector('.modal-back') || document.querySelector('.palette-back') || document.querySelector('.popover')) return;
      const tag = (e.target && e.target.tagName) || ''; if (tag === 'INPUT' || tag === 'TEXTAREA') { if (e.key === 'Escape') e.target.blur(); return; }
      if (e.key === 'Escape') { fr.exit(); return; }
      if (fr.keys && fr.keys(e)) e.preventDefault();
    }
    document.addEventListener('keydown', onKey);
    const root = h('div.game' + (opts.compact ? '.compact' : ''), { dataset: { game: game.id } },
      h('header.game-top', h('button.icon-btn', { type: 'button', 'aria-label': 'Exit', title: 'Exit (Esc)', onclick: function () { fr.exit(); } }, U.icon('x')), h('div.game-title', game.emoji + ' ' + game.title), bar, hud), stage);
    fr.root = root; host.appendChild(root);
    return fr;
  }
  /** End-of-game screen. res: { title, score, outOf, unit, xp, lines: [], best, mood } */
  function gameOver(fr, res, again) {
    fr.keys = null; KS.clear(fr.stage); KS.clear(fr.hud); fr.progress(1);
    const xp = res.xp ? KS.game.award(res.xp, { silent: true }) : 0;
    const best = res.record != null ? record(fr.game.id, res.record) : (record(fr.game.id, res.score || 0));
    const ratio = res.outOf ? res.score / res.outOf : 1;
    if (ratio >= 0.8 || res.win) { U.sfx('win'); if (ratio >= 0.99 || res.win) U.confetti({ count: 90 }); }
    fr.stage.appendChild(h('div.game-over', U.mascot(res.mood || (ratio >= 0.8 ? 'cool' : ratio >= 0.5 ? 'happy' : 'sad'), 92),
      h('h1', res.title || (ratio >= 0.99 ? 'Perfect!' : ratio >= 0.8 ? 'Great round!' : ratio >= 0.5 ? 'Not bad!' : 'Tough round.')),
      res.outOf != null ? h('div.game-score', h('b', String(res.score)), h('span', ' / ' + res.outOf + (res.unit ? ' ' + res.unit : ''))) : (res.big ? h('div.game-score', h('b', res.big)) : null),
      (res.lines || []).map(function (l) { return h('p.muted', { html: KS.md.inline(l) }); }),
      h('div.game-chips', xp ? U.chip('+' + xp + ' XP', 'warn') : null, best && (res.record || res.score) ? U.chip('🏆 New best', 'good') : null, U.chip('🔥 ' + S.streak().current + ' day streak')),
      h('div.game-over-actions', again ? h('button.btn.primary.lg', { type: 'button', onclick: again }, 'Play again') : null, res.extra || null, h('button.btn.lg' + (again ? '.ghost' : '.primary'), { type: 'button', onclick: function () { fr.exit(); } }, 'Done'))));
    if (fr.opts.onDone) fr.opts.onDone(res);
  }
  function nothing(fr, emoji, title, sub, extra) {
    KS.clear(fr.stage); fr.stage.appendChild(U.empty(emoji, title, sub, h('div.game-over-actions', extra || null, h('button.btn.primary', { type: 'button', onclick: function () { fr.exit(); } }, 'Back'))));
  }

  // ---------- flashcard widget ----------
  /** Renders one flashcard; calls onGrade(0..3) once graded. Returns {key(e)}. */
  function flashView(stage, card, onGrade, compact) {
    let flipped = false; const meta = C.meta(card.lessonId);
    const front = h('div.fc-face.fc-front', h('div.fc-tag', meta ? meta.world.emoji + ' ' + meta.title : ''), h('div.fc-text', { html: KS.md(card.q) }), h('div.fc-hint', compact ? 'Tap to reveal' : 'Click or press Space to reveal'));
    const back = h('div.fc-face.fc-back', h('div.fc-tag', 'Answer'), h('div.fc-text', { html: KS.md(card.a) }));
    const cardEl = h('button.fc', { type: 'button', 'aria-label': 'Flashcard — reveal the answer', onclick: flip }, h('div.fc-inner', front, back));
    const labels = [['Again', 'bad'], ['Hard', 'warn'], ['Good', 'good'], ['Easy', 'info']];
    const grades = h('div.fc-grades', labels.map(function (l, g) { return h('button.fc-grade.g-' + l[1], { type: 'button', onclick: function () { grade(g); } }, h('b', l[0]), h('span', KS.srs.label(KS.srs.preview(card.id, g)))); }));
    grades.style.visibility = 'hidden';
    const wrap = h('div.fc-wrap', cardEl, grades); stage.appendChild(wrap);
    function flip() { if (flipped) return; flipped = true; cardEl.classList.add('flipped'); grades.style.visibility = ''; U.sfx('flip'); }
    let done = false;
    function grade(g) { if (!flipped || done) return; done = true; onGrade(g); }
    // swipe: left = again, right = good
    let tx = 0; cardEl.addEventListener('touchstart', function (e) { tx = e.touches[0].clientX; }, { passive: true });
    cardEl.addEventListener('touchend', function (e) { const dx = e.changedTouches[0].clientX - tx; if (!flipped || Math.abs(dx) < 70) return; grade(dx > 0 ? 2 : 0); }, { passive: true });
    return { key: function (e) { if (e.key === ' ' || e.key === 'Enter') { flip(); return true; } const n = +e.key; if (flipped && n >= 1 && n <= 4) { grade(n - 1); return true; } return false; } };
  }

  // ---------- generic playlist ----------
  /**
   * A.playlist(host, { game: {id, emoji, title}, items: [{t:'act', a, key} | {t:'flash', card} | {t:'card', card}],
   *                    hearts, xpPer, bonus, compact, onExit, onAgain, onDone, title })
   */
  A.playlist = function (host, cfg) {
    const fr = frame(host, cfg.game, cfg); const items = cfg.items; let i = 0, right = 0, graded = 0, xp = 0, hearts = cfg.hearts || 0, combo = 0, bestCombo = 0, reviewed = 0;
    const requeue = [];
    function hud() { KS.clear(fr.hud); if (cfg.hearts) fr.hud.appendChild(h('span.hearts', '❤️'.repeat(Math.max(0, hearts)) + '🖤'.repeat(Math.max(0, cfg.hearts - hearts)))); else if (graded) fr.hud.appendChild(h('span.game-count', right + ' ✓')); if (combo >= 3) fr.hud.appendChild(h('span.combo', '🔥 ' + combo)); }
    function next() {
      fr.keys = null; KS.clear(fr.stage); fr.stage.scrollTop = 0; hud(); fr.progress(i / Math.max(1, items.length));
      if (i >= items.length || (cfg.hearts && hearts <= 0)) return end();
      const it = items[i]; i++;
      const wrap = h('div.game-item.pop-in'); fr.stage.appendChild(wrap);
      if (it.t === 'flash') {
        const fv = flashView(wrap, it.card, function (g) { KS.srs.grade(it.card.id, g); reviewed++; xp += 1; if (g === 0 && !it.again) { items.push({ t: 'flash', card: it.card, again: true }); } U.sfx(g === 0 ? 'meh' : 'pop'); next(); }, cfg.compact);
        fr.keys = fv.key;
      } else if (it.t === 'card') {
        wrap.appendChild(KS.cards.render(it.card));
        const b = h('button.btn.primary.lg', { type: 'button', onclick: function () { if (wrap.firstChild._advance && wrap.firstChild._advance()) return; next(); } }, 'Got it');
        wrap.appendChild(h('div.act-foot', b)); fr.keys = function (e) { if (e.key === 'Enter' || e.key === 'ArrowRight') { b.click(); return true; } return false; };
      } else {
        if (it.lessonId || it.key) { const m = C.meta(it.lessonId || String(it.key).split(':')[0]); if (m) wrap.appendChild(h('div.game-from', m.world.emoji + ' ' + m.title)); }
        const inst = KS.act.mount(wrap, it.a, { compact: cfg.compact, key: it.key, continueLabel: 'Next', onResult: function (res) {
          graded++; if (it.key) S.recordAct(it.key, res.correct);
          if (res.score >= 0.6) { right++; combo++; if (combo > bestCombo) bestCombo = combo; xp += Math.round((cfg.xpPer || 3) * res.score); } else { combo = 0; if (cfg.hearts) { hearts--; U.buzz([40, 40, 40]); } }
          hud();
        }, onContinue: next });
        fr.keys = function (e) { if ((e.key === 'Enter' || e.key === 'ArrowRight')) { const b = wrap.querySelector('.act-main'); if (b && !b.disabled && b.offsetParent) { b.click(); return true; } } return inst.key(e); };
      }
    }
    function end() {
      const dead = cfg.hearts && hearts <= 0; const lines = [];
      if (reviewed) lines.push('🃏 ' + KS.plural(reviewed, 'flashcard') + ' reviewed.');
      if (bestCombo >= 3) lines.push('🔥 Best streak: ' + bestCombo + ' in a row.');
      if (cfg.lines) cfg.lines.forEach(function (l) { lines.push(l); });
      const bonus = !dead && cfg.bonus ? cfg.bonus(right, graded) : 0;
      gameOver(fr, { title: dead ? 'Out of hearts!' : cfg.endTitle, mood: dead ? 'sad' : null, score: right, outOf: graded || null, big: graded ? null : (reviewed ? reviewed + ' reviewed' : 'Done'), xp: xp + bonus, lines: lines, record: cfg.recordScore ? cfg.recordScore(right, graded) : right }, cfg.onAgain);
    }
    if (!items.length) nothing(fr, cfg.emptyEmoji || '🌱', cfg.emptyTitle || 'Nothing to play yet', cfg.emptySub || 'Finish a lesson or two and come back.'); else next();
    return fr;
  };
  function actItems(list) { return list.map(function (x) { return { t: 'act', a: x.a, key: x.key, lessonId: x.lessonId }; }); }

  // ---------- flashcards (SRS) ----------
  function playFlash(host, opts) {
    const game = A.game('flash'); const due = KS.srs.due(opts.limit || 30);
    if (!due.length) {
      const fr = frame(host, game, opts); const counts = KS.srs.counts();
      nothing(fr, counts.total ? '🎉' : '🃏', counts.total ? 'All caught up!' : 'No flashcards yet', counts.total ? 'Nothing is due right now. ' + counts.total + ' cards are scheduled for later — that is the point: you only review what you are about to forget.' : 'Finish a lesson and its flashcards join your deck automatically.',
        counts.total ? h('button.btn', { type: 'button', onclick: function () { fr.destroy(); A.playlist(host, Object.assign({}, opts, { game: game, items: KS.srs.due(15, { fill: true }).map(function (c) { return { t: 'flash', card: c }; }), onAgain: null })); } }, 'Practise ahead anyway') : null);
      return fr;
    }
    return A.playlist(host, Object.assign({}, opts, { game: game, items: due.map(function (c) { return { t: 'flash', card: c }; }), endTitle: 'Deck done!', onAgain: KS.srs.counts().due > due.length ? function () { opts.restart(); } : null }));
  }

  // ---------- Fact or Cap (true / false swipe) ----------
  function playSwipe(host, opts) {
    const game = A.game('swipe'); const fr = frame(host, game, opts);
    const pool = KS.sampleN(C.poolSmart({ types: ['tf'] }, 8), 12); let i = 0, right = 0, combo = 0, best = 0, locked = false;
    if (!pool.length) { nothing(fr, '🌱', 'No statements yet', 'Finish a lesson first.'); return fr; }
    function show() {
      KS.clear(fr.stage); fr.progress(i / pool.length); KS.clear(fr.hud); fr.hud.appendChild(h('span.game-count', right + ' ✓')); if (combo >= 3) fr.hud.appendChild(h('span.combo', '🔥 ' + combo));
      if (i >= pool.length) return gameOver(fr, { score: right, outOf: pool.length, xp: right * 2, lines: best >= 3 ? ['🔥 Best streak: ' + best] : [] }, function () { opts.restart(); });
      const it = pool[i]; locked = false; const meta = C.meta(it.lessonId);
      const card = h('div.sw-card.pop-in', h('div.fc-tag', meta ? meta.world.emoji + ' ' + meta.title : ''), h('div.sw-text', { html: KS.md.inline(it.a.statement) }));
      const fb = h('div.sw-fb');
      const bF = h('button.sw-btn.sw-false', { type: 'button', onclick: function () { answer(false); } }, h('span', '✗'), 'Cap');
      const bT = h('button.sw-btn.sw-true', { type: 'button', onclick: function () { answer(true); } }, h('span', '✓'), 'Fact');
      fr.stage.appendChild(h('div.sw-wrap', card, fb, h('div.sw-row', bF, bT), h('div.muted.small.sw-hint', opts.compact ? 'Swipe right for fact, left for cap' : '← Cap · Fact →')));
      let tx = 0, dragging = false;
      card.addEventListener('touchstart', function (e) { tx = e.touches[0].clientX; dragging = true; card.style.transition = 'none'; }, { passive: true });
      card.addEventListener('touchmove', function (e) { if (!dragging || locked) return; const dx = e.touches[0].clientX - tx; card.style.transform = 'translateX(' + dx + 'px) rotate(' + dx / 22 + 'deg)'; card.classList.toggle('lean-t', dx > 40); card.classList.toggle('lean-f', dx < -40); }, { passive: true });
      card.addEventListener('touchend', function (e) { dragging = false; card.style.transition = ''; const dx = e.changedTouches[0].clientX - tx; card.style.transform = ''; card.classList.remove('lean-t', 'lean-f'); if (Math.abs(dx) > 80) answer(dx > 0); }, { passive: true });
      function answer(v) {
        if (locked) return; locked = true; const ok = v === !!it.a.answer; S.recordAct(it.key, ok);
        if (ok) { right++; combo++; if (combo > best) best = combo; U.sfx('good'); U.buzz(12); } else { combo = 0; U.sfx('bad'); U.buzz([30, 40, 30]); }
        card.classList.add(ok ? 'ok' : 'no'); bF.disabled = bT.disabled = true; (it.a.answer ? bT : bF).classList.add('right');
        fb.className = 'sw-fb show ' + (ok ? 'ok' : 'no'); fb.innerHTML = '<b>' + (ok ? '✓ ' : '✗ ') + (it.a.answer ? 'Fact.' : 'Cap.') + '</b> ' + KS.md.inline(it.a.explain || '');
        const nb = h('button.btn.primary', { type: 'button', onclick: function () { i++; show(); } }, 'Next'); fb.appendChild(h('div.sw-next', nb));
        fr.keys = function (e) { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight' || e.key === 'ArrowLeft') { nb.click(); return true; } return false; };
        if (ok) fr.after(KS.reduceMotion() ? 900 : 1500, function () { if (locked && pool[i] === it) { i++; show(); } });
      }
      fr.keys = function (e) { if (e.key === 'ArrowRight' || e.key.toLowerCase() === 't') { answer(true); return true; } if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'f') { answer(false); return true; } return false; };
    }
    show(); return fr;
  }

  // ---------- Speed Match ----------
  function termPool() {
    const scope = S.state.settings.scope; let terms = [];
    const done = C.order.filter(function (id) { return S.isDone(id); });
    const ids = scope === 'all' || done.length < 2 ? C.order : done;
    const seen = {};
    ids.forEach(function (id) { const L = C.lessons[id]; if (!L) return; (L.glossary || []).forEach(function (g) { const s = KS.slug(g.term); if (!seen[s] && g.def) { seen[s] = 1; terms.push({ term: g.term, def: g.def, like: g.like, lessonId: id }); } }); });
    if (terms.length < 8) { terms = []; C.terms().forEach(function (g) { terms.push({ term: g.term, def: g.def, like: g.like, lessonId: g.lessons[0] }); }); }
    return terms;
  }
  function short(s, n) { s = KS.plain(s); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; }
  function playMatch(host, opts) {
    const game = A.game('match'); const fr = frame(host, game, opts); const terms = KS.sampleN(termPool(), 6);
    if (terms.length < 4) { nothing(fr, '🌱', 'Not enough terms yet', 'Finish a lesson to collect some jargon.'); return fr; }
    const tiles = []; terms.forEach(function (t, i) { tiles.push({ i: i, text: t.term, kind: 'term' }); tiles.push({ i: i, text: short(t.def, 96), kind: 'def' }); });
    let sel = null, matched = 0, mistakes = 0; const t0 = Date.now(); const clock = h('span.game-count', '0.0s');
    fr.hud.appendChild(clock); const tick = fr.every(100, function () { clock.textContent = ((Date.now() - t0) / 1000 + mistakes * 3).toFixed(1) + 's'; });
    const grid = h('div.sm-grid');
    KS.shuffle(tiles).forEach(function (t) {
      const b = h('button.sm-tile.k-' + t.kind, { type: 'button', onclick: function () { pick(t, b); } }, t.text); t.el = b; grid.appendChild(b);
    });
    fr.stage.appendChild(h('div.sm-wrap', h('p.muted.small', 'Tap a term, then its meaning. Each mistake costs 3 seconds.'), grid));
    function pick(t, b) {
      if (b.classList.contains('done')) return;
      if (!sel) { sel = t; b.classList.add('sel'); U.sfx('tap'); return; }
      if (sel === t) { sel = null; b.classList.remove('sel'); return; }
      if (sel.i === t.i && sel.kind !== t.kind) {
        [sel.el, b].forEach(function (x) { x.classList.remove('sel'); x.classList.add('done', 'm' + (matched % 6)); x.disabled = true; }); matched++; U.sfx('pop'); sel = null; fr.progress(matched / terms.length);
        if (matched === terms.length) { clearInterval(tick); const secs = (Date.now() - t0) / 1000 + mistakes * 3; const pts = Math.max(50, Math.round(700 - secs * 8)); gameOver(fr, { title: secs < 25 ? 'Lightning fast!' : 'All matched!', big: secs.toFixed(1) + 's', xp: Math.max(4, 12 - mistakes * 2), lines: [mistakes ? KS.plural(mistakes, 'mistake') + ' (+' + mistakes * 3 + 's)' : 'No mistakes 👌', 'Score: **' + pts + '**'], record: pts, win: mistakes === 0 }, function () { opts.restart(); }); }
      } else {
        mistakes++; const a = sel.el; [a, b].forEach(function (x) { x.classList.remove('sel'); x.classList.add('shake'); setTimeout(function () { x.classList.remove('shake'); }, 420); }); sel = null; U.sfx('bad'); U.buzz([20, 30, 20]);
      }
    }
    return fr;
  }

  // ---------- Name That Term ----------
  function playGuess(host, opts) {
    const game = A.game('guess'); const fr = frame(host, game, opts); const all = termPool();
    if (all.length < 6) { nothing(fr, '🌱', 'Not enough terms yet', 'Finish a lesson to collect some jargon.'); return fr; }
    const rounds = KS.sampleN(all, 8); let i = 0, score = 0, right = 0;
    function mask(def, term) { const rx = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'); return KS.plain(def).replace(rx, '▁▁▁'); }
    function show() {
      KS.clear(fr.stage); fr.progress(i / rounds.length); KS.clear(fr.hud); fr.hud.appendChild(h('span.game-count', score + ' pts'));
      if (i >= rounds.length) return gameOver(fr, { score: right, outOf: rounds.length, xp: right * 2, lines: ['Score: **' + score + '**'], record: score }, function () { opts.restart(); });
      const t = rounds[i]; let hinted = false, done = false;
      const others = KS.sampleN(all.filter(function (x) { return x.term !== t.term; }), 3); const options = KS.shuffle([t].concat(others));
      const hintBox = h('div.gs-hint');
      const hintBtn = t.like ? h('button.link-btn', { type: 'button', onclick: function () { hinted = true; hintBtn.remove(); hintBox.innerHTML = '🎭 <i>' + KS.md.inline(mask(t.like, t.term)) + '</i>'; } }, 'Need a hint? (−3 pts)') : null;
      const opts2 = h('div.opts'); const btns = [];
      options.forEach(function (o, k) { const b = h('button.opt', { type: 'button', onclick: function () { choose(o, b); } }, h('span.opt-key', String(k + 1)), h('span.opt-txt', o.term)); btns.push(b); opts2.appendChild(b); });
      fr.stage.appendChild(h('div.gs-wrap.pop-in', h('div.act-kind', '🕵️ Which term is this?'), h('div.gs-def', mask(t.def, t.term)), hintBox, hintBtn, opts2));
      function choose(o, b) {
        if (done) return; done = true; const ok = o === t;
        btns.forEach(function (x, k) { x.disabled = true; if (options[k] === t) x.classList.add('right'); else if (x === b) x.classList.add('wrong'); else x.classList.add('dim'); });
        if (ok) { right++; score += hinted ? 7 : 10; U.sfx('good'); } else { U.sfx('bad'); U.buzz([30, 40, 30]); }
        const nb = h('button.btn.primary', { type: 'button', onclick: function () { i++; show(); } }, 'Next');
        fr.stage.firstChild.appendChild(h('div.act-foot', nb)); fr.keys = function (e) { if (e.key === 'Enter' || e.key === 'ArrowRight') { nb.click(); return true; } return false; };
        if (ok) fr.after(900, function () { if (rounds[i] === t && done) { i++; show(); } });
      }
      fr.keys = function (e) { const n = +e.key; if (n >= 1 && n <= btns.length) { btns[n - 1].click(); return true; } return false; };
    }
    show(); return fr;
  }

  // ---------- boss battle ----------
  A.boss = function (host, moduleId, opts) {
    opts = opts || {}; const m = C.moduleById[moduleId];
    const game = { id: 'boss', emoji: '⚔️', title: 'Boss Battle' }; const fr = frame(host, game, opts);
    if (!m) { nothing(fr, '🧭', 'Module not found', ''); return fr; }
    fr.stage.appendChild(U.spinner('Summoning the boss…'));
    C.loadModule(moduleId).then(function () { if (fr.root.isConnected) intro(); });
    function build() {
      const b = C.bosses[moduleId]; let qs = b && b.questions ? b.questions.map(function (q, i) { return { a: q, key: 'boss-' + moduleId + ':' + i }; }) : [];
      const extra = C.pool({ scope: m.lessons.map(function (l) { return l.id; }), types: ['mcq', 'multi', 'tf', 'cloze', 'order', 'short', 'match', 'bucket'] });
      qs = qs.concat(KS.sampleN(extra, Math.max(0, 12 - qs.length) + 2));
      return KS.shuffle(qs).slice(0, 14);
    }
    function intro() {
      KS.clear(fr.stage); const b = C.bosses[moduleId]; const prev = S.state.bosses[moduleId]; const prog = C.moduleProgress(m);
      const qs = build();
      if (qs.length < 5) { nothing(fr, '🚧', 'This boss is not ready yet', 'The module needs its content first.'); return; }
      fr.stage.appendChild(h('div.boss-intro', { style: { '--wc': m.world.color } }, h('div.boss-emoji', m.emoji), h('div.boss-kicker', 'Boss battle · ' + m.title), h('h1', (b && b.title) || 'The ' + m.title + ' Boss'),
        h('p.boss-text', (b && b.intro) || 'Everything from this module, mixed up. Show it who is boss.'),
        h('ul.boss-rules', h('li', '⚔️ ' + qs.length + ' questions from across the module'), h('li', '❤️ Three hearts — a wrong answer costs one'), h('li', '🏆 Win with at most two mistakes: +50 XP')),
        prev && prev.passed ? h('p.good', '✓ You have beaten this boss. Best: ' + Math.round((prev.best || 0) * 100) + '%') : null,
        !prog.complete ? h('p.muted.small', 'Already know this topic? Beat the boss and you can mark the whole module as done.') : null,
        h('button.btn.boss-btn.lg', { type: 'button', onclick: function () { fight(qs); } }, 'Fight!')));
      fr.keys = function (e) { if (e.key === 'Enter') { fight(qs); return true; } return false; };
    }
    function fight(qs) {
      let i = 0, hearts = 3, right = 0; const maxHp = qs.length;
      const hpFill = h('div.boss-hp-fill'); const heartsEl = h('span.hearts');
      const head = h('div.boss-head', h('div.boss-you', heartsEl), h('div.boss-hp', h('div.boss-hp-label', m.emoji + ' Boss'), h('div.boss-hp-track', hpFill)));
      function hud() { heartsEl.textContent = '❤️'.repeat(hearts) + '🖤'.repeat(3 - hearts); hpFill.style.width = Math.round((1 - right / maxHp) * 100) + '%'; }
      function next() {
        KS.clear(fr.stage); fr.stage.appendChild(head); hud(); fr.progress(i / qs.length);
        if (hearts <= 0 || i >= qs.length) return end();
        const q = qs[i]; i++; const wrap = h('div.game-item.pop-in'); fr.stage.appendChild(wrap);
        const inst = KS.act.mount(wrap, q.a, { compact: opts.compact, continueLabel: 'Next', onResult: function (res) {
          if (res.score >= 0.6) { right++; head.classList.remove('hit'); void head.offsetWidth; head.classList.add('hit'); } else { hearts--; head.classList.remove('hurt'); void head.offsetWidth; head.classList.add('hurt'); U.buzz([50, 40, 50]); }
          if (q.key.indexOf('boss-') !== 0) S.recordAct(q.key, res.correct);
          hud();
        }, onContinue: next });
        fr.keys = function (e) { if (e.key === 'Enter' || e.key === 'ArrowRight') { const b = wrap.querySelector('.act-main'); if (b && !b.disabled && b.offsetParent) { b.click(); return true; } } return inst.key(e); };
      }
      function end() {
        const won = hearts > 0; const asked = i; const ratio = asked ? right / asked : 0;
        const st = S.state.bosses[moduleId] || (S.state.bosses[moduleId] = { best: 0, passed: 0, tries: 0 }); st.tries++; const first = won && !st.passed;
        if (won) { st.best = Math.max(st.best || 0, ratio); if (!st.passed) st.passed = Date.now(); }
        S.save();
        const prog = C.moduleProgress(m); let extra = null;
        if (won && !prog.complete) extra = h('button.btn.lg', { type: 'button', onclick: function (e) {
          m.lessons.forEach(function (l) { const ls = S.lesson(l.id); if (!ls.done) { ls.done = Date.now(); ls.stars = Math.max(ls.stars || 0, 1); ls.t = Date.now(); KS.srs.unlock(l.id); } });
          S.save(); KS.game.queueCheck(); e.currentTarget.disabled = true; e.currentTarget.textContent = '✓ Module marked as done'; U.toast('Tested out of **' + m.title + '**. Its flashcards joined your deck.', 'good');
        } }, 'Mark the whole module as done');
        gameOver(fr, { win: won, title: won ? 'Boss defeated!' : 'The boss wins… this time.', mood: won ? 'cool' : 'sad', score: right, outOf: asked, xp: (first ? 50 : won ? 10 : 0) + right, lines: [won ? (first ? '🏆 First victory: **+50 XP**' : 'Another win for the trophy cabinet.') : 'Re-read the cheat sheet and come back swinging.'], record: Math.round(ratio * 100), extra: extra }, function () { opts.restart ? opts.restart() : (KS.clear(host), A.boss(host, moduleId, opts)); });
      }
      next();
    }
    return fr;
  };

  // ---------- status code speedrun ----------
  const CODES = [
    ['A GET returns the list of orders', 200, 'OK: the request worked and the body has the result.'],
    ['A POST creates a new order', 201, 'Created: something new exists now (often with a Location header).'],
    ['A webhook is accepted and will be processed later', 202, 'Accepted: received, work happens asynchronously.'],
    ['A DELETE worked and there is nothing to send back', 204, 'No Content: success with an empty body.'],
    ['The old URL has moved for good', 301, 'Moved Permanently: clients and search engines update their links.'],
    ['The client’s cached copy is still fresh (ETag matched)', 304, 'Not Modified: use your cached copy.'],
    ['The email field fails validation', 400, 'Bad Request: the input is invalid.'],
    ['The request has no Authorization header', 401, 'Unauthorized: not signed in, or the token is missing or invalid.'],
    ['A signed-in pharmacist tries an admin-only action', 403, 'Forbidden: we know who you are, but you’re not allowed.'],
    ['The order ID doesn’t exist', 404, 'Not Found.'],
    ['A PUT is sent to a route that only supports GET', 405, 'Method Not Allowed (with an Allow header).'],
    ['Someone signs up with an email that’s already registered', 409, 'Conflict: clashes with the current state.'],
    ['A patient taps a one-time link they already used', 410, 'Gone: it existed but can no longer be used.'],
    ['The client sends XML to a JSON-only API', 415, 'Unsupported Media Type: wrong Content-Type.'],
    ['A new sign-in code is requested within 30 seconds of the last', 429, 'Too Many Requests: rate limited, often with Retry-After.'],
    ['A nil pointer panic in the handler', 500, 'Internal Server Error: our bug.'],
    ['The gateway got a garbage response from the Lambda behind it', 502, 'Bad Gateway: an upstream sent an invalid response.'],
    ['The service is down for planned maintenance', 503, 'Service Unavailable: try again later.'],
    ['The email provider didn’t answer before the gateway gave up', 504, 'Gateway Timeout: an upstream was too slow.']
  ];
  /** Timed multiple choice: a situation per card, four answers drawn from the deck, wrong costs 3 seconds. */
  function timedChoice(host, opts, game, cfg) {
    const fr = frame(host, game, opts);
    const LIMIT = cfg.limit || 60; let left = LIMIT, score = 0, combo = 0, best = 0, answered = 0, ended = false;
    const deck = KS.shuffle(cfg.deck.slice()); let di = 0; const missed = [];
    const timer = h('span.sr-time', LIMIT + 's');
    const tick = function () { left -= 0.25; timer.textContent = Math.max(0, Math.ceil(left)) + 's'; fr.progress(1 - left / LIMIT); if (left <= 0) end(); };
    function next() {
      if (ended) return;
      KS.clear(fr.stage); KS.clear(fr.hud); fr.hud.appendChild(timer); fr.hud.appendChild(h('span.game-count', score + (combo >= 3 ? ' 🔥' + combo : '')));
      if (di >= deck.length) { KS.shuffle(deck); di = 0; }
      const q = deck[di++]; const ans = String(q[1]);
      const labels = []; cfg.deck.forEach(function (c) { const l = String(c[1]); if (l !== ans && labels.indexOf(l) < 0) labels.push(l); });
      const opts4 = KS.shuffle([ans].concat(KS.shuffle(labels).slice(0, 3)));
      const fb = h('div.sr-fb');
      const btns = opts4.map(function (label) { return h('button.sr-code' + (cfg.small ? '.small' : ''), { type: 'button', onclick: function () { pick(label); } }, label); });
      fr.stage.appendChild(h('div.sr-wrap.pop-in', h('div.sr-kicker', cfg.kicker), h('div.sr-q', q[0]), h('div.sr-grid' + (cfg.mono ? '.one' : ''), btns), fb));
      let done = false;
      function pick(label) {
        if (done || ended) return; done = true; answered++;
        const ok = label === ans;
        btns.forEach(function (b) { b.disabled = true; if (b.textContent === ans) b.classList.add('right'); else if (b.textContent === label) b.classList.add('wrong'); });
        if (ok) { score++; combo++; if (combo > best) best = combo; U.sfx('pop'); U.buzz(8); fb.textContent = '✓ ' + q[2]; }
        else { combo = 0; missed.push(q); left = Math.max(0, left - 3); U.sfx('meh'); U.buzz([30, 30, 30]); fb.textContent = '✗ It’s ' + ans + ': ' + q[2] + ' (−3s)'; }
        fr.after(ok ? 500 : 1800, next);
      }
      fr.keys = function (e) { const n = +e.key; if (n >= 1 && n <= 4) { btns[n - 1].click(); return true; } return false; };
    }
    function end() {
      if (ended) return; ended = true;
      const lines = [best >= 3 ? '🔥 Best combo: ' + best + ' in a row.' : ''];
      missed.slice(0, 3).forEach(function (q) { lines.push('🔁 ' + q[0] + ' → **' + q[1] + '**'); });
      if (cfg.outro) lines.push(cfg.outro);
      gameOver(fr, { title: score >= 20 ? 'Speed demon!' : score >= 12 ? 'Sharp!' : 'Warm-up done', score: score, outOf: answered, record: score, xp: Math.min(30, score * 2), lines: lines.filter(Boolean) }, opts.restart || null);
    }
    fr.every(250, tick);
    next();
    return fr;
  }
  function playSpeedrun(host, opts) {
    return timedChoice(host, opts, A.game('speedrun'), { deck: CODES, kicker: 'Which status code?', outro: 'Status codes are a conversation with the client: the right one makes your API easy to use.' });
  }

  // ---------- AWS service snap ----------
  const AWS = [
    ['Store the photos patients upload with their prescriptions', 'S3', 'object storage for files of any size.'],
    ['Run a small piece of Go every time a file lands in a bucket', 'Lambda', 'functions that run on events, no servers to manage.'],
    ['Hold messages so a slow worker can catch up later', 'SQS', 'a queue: producers and consumers work at their own pace.'],
    ['Send one “order dispatched” event to email, push and analytics at once', 'SNS', 'pub/sub fan-out to many subscribers.'],
    ['Look up a customer by ID in single-digit milliseconds at any scale', 'DynamoDB', 'serverless key-value and document database.'],
    ['Sign-up, sign-in and tokens for your app’s users', 'Cognito', 'user pools issue the ID and access tokens.'],
    ['Keep the database password out of the code and rotate it', 'Secrets Manager', 'stores secrets and can rotate them automatically.'],
    ['Run a clean-up job every night at 2am', 'EventBridge', 'schedules and rules that trigger targets on time or on events.'],
    ['A public HTTPS front door that routes /v1/orders to a Lambda', 'API Gateway', 'HTTP APIs with auth, throttling and routing.'],
    ['Search your service’s logs and alarm when errors spike', 'CloudWatch', 'logs, metrics and alarms.'],
    ['Find out who deleted a table yesterday', 'CloudTrail', 'an audit log of every API call in the account.'],
    ['Allow one Lambda to read exactly one table, nothing else', 'IAM', 'roles and policies: who can do what to which resource.'],
    ['A multi-step workflow with waits, retries and branches', 'Step Functions', 'state machines that coordinate steps.'],
    ['A managed Postgres database with joins and transactions', 'RDS', 'managed relational databases.'],
    ['An in-memory Redis cache in front of a slow database', 'ElastiCache', 'managed Redis or Memcached.'],
    ['Serve the web app’s static files fast all over the world', 'CloudFront', 'a CDN with edge locations worldwide.'],
    ['Run a container without managing any servers', 'Fargate', 'serverless compute for ECS and EKS containers.'],
    ['Send password-reset and receipt emails', 'SES', 'the Simple Email Service.'],
    ['Follow one request across five services to see where it got slow', 'X-Ray', 'distributed tracing.'],
    ['Encrypt data with keys you control and audit every use', 'KMS', 'the Key Management Service.'],
    ['Point api.juniper.example at your load balancer', 'Route 53', 'AWS’s DNS service.'],
    ['A private network for your databases, away from the internet', 'VPC', 'your own isolated network with subnets and security groups.']
  ];
  function playAwsSnap(host, opts) {
    return timedChoice(host, opts, A.game('awssnap'), { deck: AWS, kicker: 'Which AWS service?', small: true, outro: 'In design meetings people name services as shorthand. Knowing what each one is for lets you follow along.' });
  }

  // ---------- git rescue rush ----------
  const GIT = [
    ['See what you’ve changed but not staged yet', 'git diff', 'shows unstaged changes line by line.'],
    ['See exactly what is about to be committed', 'git diff --staged', 'compares the staged snapshot with the last commit.'],
    ['Undo the last commit but keep the changes', 'git reset --soft HEAD~1', 'moves the branch back, leaves your work staged.'],
    ['Throw away uncommitted changes to one file', 'git restore file.go', 'puts the file back to the last commit.'],
    ['Unstage a file you added by mistake', 'git restore --staged file.go', 'takes it out of the staging area, keeps your edits.'],
    ['Park half-done work to quickly switch branch', 'git stash', 'saves your changes and cleans the working tree.'],
    ['Bring the parked work back', 'git stash pop', 'reapplies the latest stash and drops it.'],
    ['Create a new branch and switch to it', 'git switch -c feature/x', 'creates and checks out in one go.'],
    ['Copy one fix from another branch onto this one', 'git cherry-pick <sha>', 'replays that single commit here.'],
    ['Replay your branch on top of the latest main', 'git rebase origin/main', 'gives a straight history before review.'],
    ['Fix a typo in your last commit message (not pushed)', 'git commit --amend', 'rewrites the most recent commit.'],
    ['Undo a commit that is already on the shared main', 'git revert <sha>', 'adds a new commit that undoes it, without rewriting history.'],
    ['Find which commit out of 200 introduced a bug', 'git bisect', 'binary search through history.'],
    ['Find out who last changed this line and why', 'git blame file.go', 'shows the commit for every line.'],
    ['Get back a commit you “lost” with a bad reset', 'git reflog', 'lists everywhere HEAD has been, so nothing is really lost.'],
    ['Download the latest remote branches without merging', 'git fetch', 'updates origin/* and leaves your branch alone.'],
    ['Push your rebased branch without clobbering a teammate', 'git push --force-with-lease', 'refuses if the remote moved since you last fetched.'],
    ['A rebase has gone horribly wrong. Get out', 'git rebase --abort', 'back to exactly where you started.'],
    ['Compact history with branches drawn as a graph', 'git log --oneline --graph', 'one line per commit, with the branch shape.']
  ];
  function playGitRush(host, opts) {
    return timedChoice(host, opts, A.game('gitrush'), { deck: GIT, kicker: 'Which command?', small: true, mono: true, outro: 'Try them for real in the Git Rescue drill on the Practice page.' });
  }

  // ---------- Go: compile, crash or run? ----------
  const GO = [
    { src: 'x := 5\nfmt.Println("hi")', ans: 'compile', why: '`x declared and not used`. Go refuses to compile unused local variables.' },
    { src: 'var m map[string]int\nm["a"] = 1', ans: 'crash', why: '`panic: assignment to entry in nil map`. Make the map first: `m := map[string]int{}`.' },
    { src: 'var s []int\ns = append(s, 1, 2)\nfmt.Println(len(s))', ans: 'run', out: '2', why: 'Appending to a nil slice is fine; `append` allocates for you.' },
    { src: 's := []int{1, 2, 3}\ni := 3\nfmt.Println(s[i])', ans: 'crash', why: '`panic: index out of range [3] with length 3`. Indexes start at 0.' },
    { src: 'var a int = 1\nvar b int64 = 2\nfmt.Println(a + b)', ans: 'compile', why: '`mismatched types int and int64`. Go never converts number types for you: write `int64(a) + b`.' },
    { src: 'var m map[string]int\nfmt.Println(m["missing"])', ans: 'run', out: '0', why: 'Reading a nil map is safe and returns the zero value. Only writing panics.' },
    { src: 'type User struct{ Name string }\n\nvar u *User\nfmt.Println(u.Name)', ans: 'crash', why: '`invalid memory address or nil pointer dereference`. Check for nil before using a pointer.' },
    { src: 'type Sender interface{ Send() error }\ntype Email struct{}\n\nfunc (e *Email) Send() error { return nil }\n\nfunc main() {\n\tvar s Sender = Email{}\n\t_ = s\n}', ans: 'compile', why: '`Email does not implement Sender (method Send has pointer receiver)`. Use `&Email{}`.' },
    { src: 'ch := make(chan int)\nclose(ch)\nclose(ch)', ans: 'crash', why: '`panic: close of closed channel`. Only the sender closes, and only once.' },
    { src: 'ch := make(chan int, 1)\nch <- 7\nclose(ch)\nfmt.Println(<-ch, <-ch)', ans: 'run', out: '7 0', why: 'A closed channel still hands out buffered values, then zero values forever.' },
    { src: 'ch := make(chan int)\nch <- 1\nfmt.Println(<-ch)', ans: 'crash', why: '`fatal error: all goroutines are asleep - deadlock!` The send waits for a receiver that never comes.' },
    { src: 'import (\n\t"fmt"\n\t"os"\n)\n\nfunc main() { fmt.Println("hi") }', ans: 'compile', why: '`"os" imported and not used`. goimports removes these for you.' },
    { src: 'x := 1\nif true {\n\tx := 2\n\t_ = x\n}\nfmt.Println(x)', ans: 'run', out: '1', why: 'The inner `:=` makes a new `x` (shadowing). A classic source of “why is err still nil?” bugs.' },
    { src: 'var v any = "hello"\nn := v.(int)\nfmt.Println(n)', ans: 'crash', why: '`interface conversion: interface {} is string, not int`. Use the two-value form to check.' },
    { src: 'var v any = "hello"\nn, ok := v.(int)\nfmt.Println(n, ok)', ans: 'run', out: '0 false', why: 'The comma-ok form never panics.' },
    { src: 'func sign(n int) int {\n\tif n >= 0 {\n\t\treturn 1\n\t}\n}', ans: 'compile', why: '`missing return`. Every path of a function with a result must return.' },
    { src: 'var ErrNotFound = errors.New("not found")\n\nerr := fmt.Errorf("get order: %w", ErrNotFound)\nfmt.Println(errors.Is(err, ErrNotFound))', ans: 'run', out: 'true', why: '`%w` wraps the error, so `errors.Is` can still find it.' },
    { src: 'type MyErr struct{}\n\nfunc (*MyErr) Error() string { return "boom" }\n\nfunc find() error {\n\tvar e *MyErr\n\treturn e\n}\n\nfunc main() { fmt.Println(find() == nil) }', ans: 'run', out: 'false', why: 'An interface holding a nil pointer is not nil. Return a literal `nil` instead.' },
    { src: 'for i := 0; i < 3; i++ {\n\tdefer fmt.Print(i)\n}', ans: 'run', out: '210', why: 'Deferred calls run last-in, first-out when the function returns.' },
    { src: 's := "go"\ns[0] = \'G\'', ans: 'compile', why: '`cannot assign to s[0]`. Strings are immutable; convert to `[]byte` first.' },
    { src: 'type Order struct{ id string }\n\nb, _ := json.Marshal(Order{id: "ord_1"})\nfmt.Println(string(b))', ans: 'run', out: '{}', why: 'Unexported (lowercase) fields are invisible to encoding/json. Write `ID string `json:"id"``.' },
    { src: 'a := []int{1, 2, 3}\nb := a[:2]\nb[0] = 9\nfmt.Println(a[0])', ans: 'run', out: '9', why: 'A slice of a slice shares the same array underneath.' },
    { src: 'count := 0\n\nfunc main() {\n\tfmt.Println(count)\n}', ans: 'compile', why: '`non-declaration statement outside function body`. Use `var count = 0` at package level.' },
    { src: 'var wg sync.WaitGroup\nwg.Add(1)\ngo func() {\n\tfmt.Println("work")\n}()\nwg.Wait()', ans: 'crash', why: 'Nobody calls `wg.Done()`, so `Wait` blocks forever: `all goroutines are asleep - deadlock!`' }
  ];
  const GO_LABELS = { compile: '❌ Won’t compile', crash: '💥 Crashes', run: '✅ Runs' };
  function playGoCheck(host, opts) {
    const game = A.game('gocheck'); const fr = frame(host, game, opts);
    const deck = KS.sampleN(GO, 10); let i = 0, right = 0;
    function show() {
      fr.keys = null; KS.clear(fr.stage); KS.clear(fr.hud); fr.progress(i / deck.length);
      fr.hud.appendChild(h('span.game-count', right + ' ✓'));
      if (i >= deck.length) return end();
      const q = deck[i];
      const fb = h('div.gc-fb');
      const keys = ['compile', 'crash', 'run'];
      const btns = keys.map(function (k) { return h('button.gc-btn.gc-' + k, { type: 'button', onclick: function () { pick(k); } }, GO_LABELS[k]); });
      const next = h('button.btn.primary.lg.block', { type: 'button', onclick: function () { i++; show(); } }, i + 1 < deck.length ? 'Next ▸' : 'Finish');
      next.hidden = true;
      fr.stage.appendChild(h('div.gc-wrap.pop-in',
        h('div.sr-kicker', 'What happens when you run it?'),
        h('pre.gc-code', h('code', { html: KS.highlight(q.src, 'go') })),
        h('div.gc-note.muted.small', /func main/.test(q.src) ? 'package main, imports assumed.' : 'Inside func main; imports assumed.'),
        h('div.gc-btns', btns), fb, next));
      let done = false;
      function pick(k) {
        if (done) return; done = true;
        const ok = k === q.ans; if (ok) right++;
        btns.forEach(function (b, n) { b.disabled = true; if (keys[n] === q.ans) b.classList.add('right'); else if (keys[n] === k) b.classList.add('wrong'); });
        fb.className = 'gc-fb ' + (ok ? 'good' : 'bad');
        fb.innerHTML = KS.md((ok ? '**Correct.** ' : '**It ' + (q.ans === 'run' ? 'runs' : q.ans === 'crash' ? 'crashes at runtime' : 'won’t compile') + '.** ') + (q.out != null ? 'Prints `' + q.out + '`. ' : '') + q.why);
        U.sfx(ok ? 'pop' : 'meh'); U.buzz(ok ? 10 : [30, 30]);
        next.hidden = false; next.focus({ preventScroll: true });
        fb.scrollIntoView({ behavior: KS.reduceMotion() ? 'auto' : 'smooth', block: 'nearest' });
        fr.keys = function (e) { if (e.key === 'Enter' || e.key === 'ArrowRight') { next.click(); return true; } return false; };
      }
      fr.keys = function (e) { const n = +e.key; if (n >= 1 && n <= 3) { btns[n - 1].click(); return true; } return false; };
    }
    function end() {
      gameOver(fr, { title: right >= 9 ? 'Human compiler!' : right >= 6 ? 'Solid Go instincts' : 'Go has some surprises', score: right, outOf: deck.length, record: right, xp: right * 3,
        lines: ['Most of these show up in real code review. The nil map, nil interface and shadowed variable ones bite seniors too.'] }, opts.restart || null);
    }
    show();
    return fr;
  }

  // ---------- latency ladder ----------
  const LAT = [
    ['Read from the CPU’s L1 cache', 1], ['Read from RAM', 100], ['Start a goroutine', 1e3], ['Compress 1 KB in memory', 3e3],
    ['Random read from an SSD', 1e5], ['Network round trip inside one data centre', 5e5], ['DynamoDB GetItem', 5e6],
    ['Seek on a spinning hard disk', 1e7], ['Round trip London ↔ New York', 7e7], ['Blink of an eye', 1.5e8],
    ['Round trip London ↔ Sydney', 2.5e8], ['Full table scan of 10 million Postgres rows', 2e9], ['Build a medium Go service from scratch', 2e10],
    ['A CI pipeline from push to deploy', 6e11]
  ];
  function fmtNs(n) { return n < 1e3 ? n + ' ns' : n < 1e6 ? (n / 1e3) + ' µs' : n < 1e9 ? (n / 1e6) + ' ms' : n < 6e10 ? (n / 1e9) + ' s' : (n / 6e10) + ' min'; }
  function ladderRound() {   // five items, each at least 3x slower than the one before, so the order is unambiguous
    for (let tries = 0; tries < 50; tries++) {
      const pick = KS.shuffle(LAT.slice()).slice(0, 5).sort(function (a, b) { return a[1] - b[1]; });
      if (pick.every(function (x, k) { return !k || x[1] / pick[k - 1][1] >= 3; })) return pick;
    }
    return [LAT[0], LAT[2], LAT[4], LAT[8], LAT[13]];
  }
  function playLadder(host, opts) {
    const game = A.game('ladder'); const fr = frame(host, game, opts);
    const ROUNDS = 5; let r = 0, points = 0;
    function show() {
      fr.keys = null; KS.clear(fr.stage); KS.clear(fr.hud); fr.progress(r / ROUNDS);
      fr.hud.appendChild(h('span.game-count', points + ' pts'));
      if (r >= ROUNDS) return end();
      const answer = ladderRound(); const shown = KS.shuffle(answer.slice()); const chosen = [];
      const check = h('button.btn.primary.lg.block', { type: 'button', disabled: true, onclick: grade }, 'Check order');
      const fb = h('div.ll-fb');
      const tiles = shown.map(function (it) {
        const badge = h('span.ll-n', '');
        const b = h('button.ll-tile', { type: 'button', onclick: function () { if (graded) return; const k = chosen.indexOf(it); if (k >= 0) chosen.splice(k, 1); else chosen.push(it); draw(); U.buzz(6); } }, badge, h('span.ll-t', it[0]), h('span.ll-v'));
        b._it = it; return b;
      });
      let graded = false;
      function draw() { tiles.forEach(function (b) { const k = chosen.indexOf(b._it); b.classList.toggle('on', k >= 0); b.firstChild.textContent = k >= 0 ? String(k + 1) : ''; }); check.disabled = chosen.length !== answer.length; }
      function grade() {
        graded = true; let ok = 0;
        tiles.forEach(function (b) {
          const want = answer.indexOf(b._it); const got = chosen.indexOf(b._it); const good = want === got; if (good) ok++;
          b.classList.add(good ? 'right' : 'wrong'); b.disabled = true;
          b.querySelector('.ll-v').textContent = '≈ ' + fmtNs(b._it[1]) + (good ? '' : ' · #' + (want + 1));
        });
        points += ok; fr.hud.lastChild.textContent = points + ' pts';
        fb.textContent = ok === answer.length ? '✅ Perfect ladder!' : ok + ' of ' + answer.length + ' in the right place. The numbers show the real order.';
        U.sfx(ok === answer.length ? 'win' : 'meh');
        check.disabled = false; check.textContent = r + 1 < ROUNDS ? 'Next round ▸' : 'Finish'; check.onclick = function () { r++; show(); };
        fr.keys = function (e) { if (e.key === 'Enter') { check.click(); return true; } return false; };
      }
      fr.stage.appendChild(h('div.ll-wrap.pop-in', h('div.sr-kicker', 'Round ' + (r + 1) + ' of ' + ROUNDS), h('div.ll-q', 'Tap from fastest to slowest'), h('div.ll-list', tiles), check, fb));
      fr.keys = function (e) { const n = +e.key; if (n >= 1 && n <= 5 && tiles[n - 1]) { tiles[n - 1].click(); return true; } if (e.key === 'Enter' && !check.disabled) { check.click(); return true; } return false; };
    }
    function end() {
      gameOver(fr, { title: points >= 23 ? 'You feel the nanoseconds' : points >= 15 ? 'Good instincts' : 'Latency is weird', score: points, outOf: ROUNDS * 5, unit: 'pts', record: points, xp: points,
        lines: ['Why it matters: one network hop costs as much as thousands of memory reads. That’s why N+1 queries, chatty services and cross-region calls hurt.'] }, opts.restart || null);
    }
    show();
    return fr;
  }

  // ---------- log hunter ----------
  function logHunterRound(kind, rnd) {
    const pickR = function (arr) { return arr[Math.floor(rnd() * arr.length)]; };
    const hex = function () { return Math.floor(rnd() * 0xfff + 0x100).toString(16); };
    let t = 9 * 3600 + 42 * 60 + Math.floor(rnd() * 600);
    const time = function () { t += 1 + Math.floor(rnd() * 4); const hh = Math.floor(t / 3600), mm = Math.floor(t / 60) % 60, ss = t % 60; return [hh, mm, ss].map(function (n) { return String(n).padStart(2, '0'); }).join(':'); };
    const line = function (lvl, svc, req, msg) { return time() + ' ' + lvl.padEnd(5) + ' ' + svc + ' req=' + req + ' ' + msg; };
    const svcs = ['gateway', 'orders', 'profile', 'notify', 'followup'];
    const okMsg = function () { return pickR(['GET /v1/orders/ord_' + (1 + Math.floor(rnd() * 40)) + ' 200 ' + (20 + Math.floor(rnd() * 200)) + 'ms', 'POST /v1/orders 201 ' + (60 + Math.floor(rnd() * 200)) + 'ms', 'cache hit customer=cus_' + Math.floor(rnd() * 90) + ' 2ms', 'reminder queued fup_' + Math.floor(rnd() * 99), 'GET /health 200 1ms']); };
    const noise = function () { return { text: line('INFO', pickR(svcs), 'req_' + hex(), okMsg()), hit: false }; };
    const out = [];
    let task;
    if (kind === 'slow') {
      task = 'Tap every request that took longer than 1 second.';
      const durs = KS.shuffle([1240, 3001, 1870, 980, 999, 640, 120, 85, 1003, 450]).slice(0, 9);
      durs.forEach(function (d) { out.push({ text: line('INFO', pickR(svcs), 'req_' + hex(), 'GET /v1/orders/ord_' + Math.floor(rnd() * 40) + ' 200 ' + d + 'ms'), hit: d > 1000 }); });
    } else if (kind === 'pii') {
      task = 'Tap every line that leaks personal data.';
      const leaks = [line('ERROR', 'notify', 'req_' + hex(), 'send failed email=ana.kowal@example.com'), line('INFO', 'profile', 'req_' + hex(), 'updated phone=07700 900123 for cus_41')];
      const safe = [line('INFO', 'notify', 'req_' + hex(), 'send ok emailSent=true customer=cus_12'), line('ERROR', 'notify', 'req_' + hex(), 'send failed email=[redacted] customer=cus_8'), line('INFO', 'profile', 'req_' + hex(), 'updated contact prefs for cus_41')];
      leaks.forEach(function (x) { out.push({ text: x, hit: true }); }); safe.forEach(function (x) { out.push({ text: x, hit: false }); });
      for (let k = 0; k < 4; k++) out.push(noise());
      KS.shuffle(out);
    } else if (kind === 'trace') {
      const id = 'req_7f3' + hex().slice(0, 1), twin = id.slice(0, -1) + (id.slice(-1) === 'a' ? 'b' : 'a');
      task = 'Request ' + id + ' failed. Tap every line from that request.';
      const chain = [['INFO', 'gateway', 'POST /v1/followups started'], ['INFO', 'followup', 'loading patient'], ['ERROR', 'profile', 'GetItem timeout after 3000ms'], ['ERROR', 'gateway', 'POST /v1/followups 504 3012ms']];
      const twins = [['INFO', 'followup', 'loading patient'], ['INFO', 'gateway', 'POST /v1/followups 201 140ms']];
      chain.forEach(function (c, k) {   // the chain stays in time order; the look-alike ID and noise are mixed in between
        out.push({ text: line(c[0], c[1], id, c[2]), hit: true });
        if (twins[k]) out.push({ text: line(twins[k][0], twins[k][1], twin, twins[k][2]), hit: false });
        if (rnd() < 0.6) out.push(noise());
      });
    } else if (kind === 'root') {
      const id = 'req_' + hex();
      task = 'A customer got a 504 on ' + id + '. Tap the one line that is the root cause.';
      out.push(noise());
      out.push({ text: line('INFO', 'gateway', id, 'GET /v1/orders/ord_7 started'), hit: false });
      out.push(noise());
      out.push({ text: line('ERROR', 'profile', id, 'dynamodb GetItem: context deadline exceeded after 3000ms'), hit: true });
      out.push({ text: line('ERROR', 'orders', id, 'get profile: upstream error'), hit: false });
      out.push(noise());
      out.push({ text: line('WARN', 'gateway', id, 'GET /v1/orders/ord_7 504 3020ms'), hit: false });
      out.push({ text: line('ERROR', 'orders', 'req_' + hex(), 'validation failed: quantity must be > 0'), hit: false });
      out.push(noise());
    } else {
      task = 'Tap every server error (5xx). Those are the ones that page someone.';
      const codes = KS.shuffle([200, 201, 404, 401, 500, 502, 503, 429, 400]);
      codes.forEach(function (c) { out.push({ text: line('INFO', 'gateway', 'req_' + hex(), (c === 201 ? 'POST /v1/orders ' : 'GET /v1/orders/ord_' + Math.floor(rnd() * 40) + ' ') + c + ' ' + (30 + Math.floor(rnd() * 300)) + 'ms'), hit: c >= 500 }); });
    }
    return { task: task, lines: out, kind: kind };
  }
  const LOG_TIPS = {
    slow: 'On the job: `grep -E "[0-9]{4,}ms" app.log` finds requests of 1000 ms or more.',
    pii: 'Personal data in logs is a data-protection problem. Log IDs like `cus_41`, never emails or phone numbers.',
    trace: 'Watch the near-miss IDs. Search for the exact request ID: `grep req_7f3a app.log`.',
    root: 'The root cause is usually the earliest error in the chain. Everything after it is a symptom.',
    status: '4xx means the client got something wrong. 5xx means we did, so that’s what alerts are built on.'
  };
  function playLogHunter(host, opts) {
    const game = A.game('loghunt'); const fr = frame(host, game, opts);
    const rnd = KS.rng('logs-' + Date.now());
    const kinds = KS.shuffle(['slow', 'pii', 'trace', 'root', 'status']); let r = 0, right = 0;
    function show() {
      fr.keys = null; KS.clear(fr.stage); KS.clear(fr.hud); fr.progress(r / kinds.length);
      fr.hud.appendChild(h('span.game-count', right + ' ✓'));
      if (r >= kinds.length) return end();
      const round = logHunterRound(kinds[r], rnd); const sel = new Set(); let graded = false;
      const rows = round.lines.map(function (l, k) {
        const b = h('button.lh-line', { type: 'button', 'aria-pressed': 'false', onclick: function () { if (graded) return; if (sel.has(k)) sel.delete(k); else sel.add(k); b.classList.toggle('on', sel.has(k)); b.setAttribute('aria-pressed', String(sel.has(k))); U.buzz(5); } }, l.text);
        return b;
      });
      const fb = h('div.gc-fb');
      const check = h('button.btn.primary.lg.block', { type: 'button', onclick: grade }, 'Check');
      function grade() {
        graded = true; let miss = 0, extra = 0;
        round.lines.forEach(function (l, k) {
          const b = rows[k]; b.disabled = true;
          if (l.hit && sel.has(k)) b.classList.add('right'); else if (l.hit) { b.classList.add('missed'); miss++; } else if (sel.has(k)) { b.classList.add('wrong'); extra++; }
        });
        const ok = !miss && !extra; if (ok) right++;
        fb.className = 'gc-fb ' + (ok ? 'good' : 'bad');
        fb.innerHTML = KS.md((ok ? '**Nailed it.** ' : '**' + (miss ? miss + ' missed' : '') + (miss && extra ? ', ' : '') + (extra ? extra + ' wrong' : '') + '.** Dashed lines are the ones you missed. ') + LOG_TIPS[round.kind]);
        U.sfx(ok ? 'win' : 'meh');
        check.textContent = r + 1 < kinds.length ? 'Next log ▸' : 'Finish'; check.onclick = function () { r++; show(); };
        fb.scrollIntoView({ behavior: KS.reduceMotion() ? 'auto' : 'smooth', block: 'nearest' });
      }
      fr.stage.appendChild(h('div.lh-wrap.pop-in', h('div.lh-task', '🔎 ' + round.task), h('div.lh-log', rows), check, fb));
      fr.keys = function (e) { if (e.key === 'Enter') { check.click(); return true; } return false; };
    }
    function end() {
      gameOver(fr, { title: right === kinds.length ? 'Log whisperer!' : 'Logs read', score: right, outOf: kinds.length, record: right, xp: right * 5,
        lines: ['For a bigger version, try the Log Detective drill on the Practice page: 325 real-looking lines and your terminal.'] }, opts.restart || null);
    }
    show();
    return fr;
  }

  // ---------- build the request ----------
  const HDR = [['auth', 'Authorization: Bearer $TOKEN'], ['json', 'Content-Type: application/json'], ['debug', 'X-Debug: true']];
  const REQUESTS = [
    { goal: 'Fetch order **ord_7** for the signed-in patient.', method: 'GET', paths: ['/v1/orders/ord_7', '/v1/orders?id=ord_7&delete=false', '/v1/getOrder/ord_7'], path: 0,
      headers: ['auth'], bodies: ['No body', '{"id":"ord_7"}', '{"order":"ord_7","action":"get"}'], body: 0,
      why: 'Reading is GET on the resource’s URL. GET has no body, and the patient’s token proves who is asking.' },
    { goal: 'Create an order for patient **pat_9**: 28 × vmp-amlo.', method: 'POST', paths: ['/v1/orders', '/v1/orders/new', '/v1/createOrder'], path: 0,
      headers: ['auth', 'json'], bodies: ['{"patientId":"pat_9","items":[{"vmpId":"vmp-amlo","quantity":28}]}', 'No body', '{"action":"create","patient":"pat_9"}'], body: 0,
      why: 'Creating is POST to the collection, with a JSON body and a Content-Type saying so. Expect 201 Created and a Location header.' },
    { goal: 'Cancel order **ord_7**, changing only its status.', method: 'PATCH', paths: ['/v1/orders/ord_7', '/v1/orders/ord_7/delete', '/v1/cancelOrder?id=ord_7'], path: 0,
      headers: ['auth', 'json'], bodies: ['{"status":"cancelled"}', 'No body', '{"id":"ord_7","patientId":"pat_9","items":[],"status":"cancelled"}'], body: 0,
      why: 'PATCH changes part of a resource. PUT would replace the whole order, so you’d have to send every field.' },
    { goal: 'Remove saved address **adr_2** from customer **cus_3**.', method: 'DELETE', paths: ['/v1/customers/cus_3/addresses/adr_2', '/v1/addresses/delete?id=adr_2', '/v1/customers/cus_3?removeAddress=adr_2'], path: 0,
      headers: ['auth'], bodies: ['No body', '{"delete":true}', '{"addressId":"adr_2"}'], body: 0,
      why: 'DELETE on the nested resource’s URL. Usually no body; expect 204 No Content.' },
    { goal: 'A brand-new user (no account, no token yet) asks for a sign-in code by email.', method: 'POST', paths: ['/v2/auth/code/start', '/v2/users', '/v2/auth/code/start?email=ana@example.com'], path: 0,
      headers: ['json'], bodies: ['{"email":"ana@example.com","target":"juniper-ios"}', 'No body', '{"email":"ana@example.com","password":"…"}'], body: 0,
      why: 'No token exists yet, so no Authorization header. The email goes in the JSON body, never in the URL, where it would end up in access logs.' },
    { goal: 'List only the **delivered** orders for the signed-in patient.', method: 'GET', paths: ['/v1/orders?status=delivered', '/v1/orders/delivered/list', '/v1/orders'], path: 0,
      headers: ['auth'], bodies: ['No body', '{"status":"delivered"}', '{"filter":{"status":"delivered"}}'], body: 0,
      why: 'Filtering a collection is a query parameter on GET. GET requests shouldn’t carry a body.' },
    { goal: 'Replace customer **cus_3**’s whole contact preferences record.', method: 'PUT', paths: ['/v1/customers/cus_3/preferences', '/v1/preferences/update', '/v1/customers/cus_3?prefs=all'], path: 0,
      headers: ['auth', 'json'], bodies: ['{"email":true,"push":false,"sms":false}', '{"push":false}', 'No body'], body: 0,
      why: 'PUT replaces the whole resource, so send every field. Sending only one field would be a PATCH.' },
    { goal: 'Check the service is up (a public health check).', method: 'GET', paths: ['/health', '/v1/orders?health=1', '/admin/restart'], path: 0,
      headers: [], bodies: ['No body', '{"check":"health"}', '{"ping":true}'], body: 0,
      why: 'Health checks are simple unauthenticated GETs that load balancers and monitors call constantly.' }
  ];
  function playRequest(host, opts) {
    const game = A.game('request'); const fr = frame(host, game, opts);
    const order = KS.shuffle(REQUESTS.map(function (_, i) { return i; })).slice(0, 5);
    let qi = 0, right = 0;
    function show() {
      fr.keys = null; KS.clear(fr.stage); KS.clear(fr.hud); fr.progress(qi / order.length);
      fr.hud.appendChild(h('span.game-count', right + ' ✓'));
      if (qi >= order.length) return end();
      const R = REQUESTS[order[qi]];
      const pathOrder = KS.shuffle(R.paths.map(function (_, i) { return i; }));
      const bodyOrder = KS.shuffle(R.bodies.map(function (_, i) { return i; }));
      const sel = { method: null, path: null, headers: {}, body: null };
      const preview = h('pre.br-curl');
      const segRow = function (label, items, onPick) {
        const row = h('div.br-row', h('div.br-label', label));
        const btns = items.map(function (it) { const b = h('button.br-chip', { type: 'button', onclick: function () { btns.forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); }); b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); onPick(it[0]); draw(); } }, it[1]); b.setAttribute('aria-pressed', 'false'); return b; });
        row.appendChild(h('div.br-chips', btns)); return row;
      };
      const methods = segRow('Method', ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map(function (m) { return [m, m]; }), function (v) { sel.method = v; });
      const paths = segRow('Path', pathOrder.map(function (i) { return [i, R.paths[i]]; }), function (v) { sel.path = v; });
      const hdrRow = h('div.br-row', h('div.br-label', 'Headers (tap all that apply)'));
      const hdrChips = HDR.map(function (hd) { const b = h('button.br-chip', { type: 'button', 'aria-pressed': 'false', onclick: function () { sel.headers[hd[0]] = !sel.headers[hd[0]]; b.classList.toggle('on', !!sel.headers[hd[0]]); b.setAttribute('aria-pressed', String(!!sel.headers[hd[0]])); draw(); } }, hd[1]); return b; });
      hdrRow.appendChild(h('div.br-chips', hdrChips));
      const bodies = segRow('Body', bodyOrder.map(function (i) { return [i, R.bodies[i]]; }), function (v) { sel.body = v; });
      const check = h('button.btn.primary.lg.block', { type: 'button', onclick: grade }, 'Send it');
      const fb = h('div.br-fb');
      function draw() {
        const parts = ['curl -i -X ' + (sel.method || '…') + ' https://api.juniper.example' + (sel.path != null ? R.paths[sel.path] : '/…')];
        HDR.forEach(function (hd) { if (sel.headers[hd[0]]) parts.push('  -H "' + hd[1] + '"'); });
        if (sel.body != null && R.bodies[sel.body] !== 'No body') parts.push("  -d '" + R.bodies[sel.body] + "'");
        preview.textContent = parts.join(' \\\n');
      }
      function grade() {
        if (!sel.method || sel.path == null || sel.body == null) { fb.className = 'br-fb warn'; fb.textContent = 'Pick a method, a path and a body first.'; return; }
        const wrong = [];
        if (sel.method !== R.method) wrong.push('Method: it should be **' + R.method + '**.');
        if (sel.path !== R.path) wrong.push('Path: **' + R.paths[R.path] + '**.');
        const wantH = {}; R.headers.forEach(function (x) { wantH[x] = true; });
        HDR.forEach(function (hd) { if (!!sel.headers[hd[0]] !== !!wantH[hd[0]]) wrong.push((wantH[hd[0]] ? 'Add ' : 'Drop ') + '`' + hd[1] + '`.'); });
        if (sel.body !== R.body) wrong.push('Body: **' + R.bodies[R.body] + '**.');
        const ok = !wrong.length; if (ok) right++;
        [methods, paths, hdrRow, bodies].forEach(function (r) { r.querySelectorAll('button').forEach(function (b) { b.disabled = true; }); });
        fb.className = 'br-fb ' + (ok ? 'good' : 'bad');
        fb.innerHTML = KS.md((ok ? '✅ **Perfect request.** ' : '❌ **Not quite.** ' + wrong.join(' ') + '\n\n') + R.why);
        U.sfx(ok ? 'win' : 'meh'); U.buzz(ok ? 12 : [30, 30]);
        check.textContent = qi + 1 < order.length ? 'Next ▸' : 'Finish';
        check.onclick = function () { qi++; show(); };
        fb.scrollIntoView({ behavior: KS.reduceMotion() ? 'auto' : 'smooth', block: 'center' });
      }
      draw();
      fr.stage.appendChild(h('div.br-wrap.pop-in', h('div.br-goal', { html: '🎯 ' + KS.md.inline(R.goal) }), methods, paths, hdrRow, bodies, h('div.br-label', 'Your request'), preview, check, fb));
    }
    function end() {
      gameOver(fr, { title: right === order.length ? 'API whisperer!' : 'Requests sent', score: right, outOf: order.length, xp: right * 5,
        lines: ['Every request you built is a real curl command. Try them against the drill API on the Practice page.'] }, opts.restart || null);
    }
    show();
    return fr;
  }

  // ---------- quick session: a smart mix sized for spare minutes ----------
  function weakList() {
    const out = []; const acts = S.state.acts;
    Object.keys(acts).forEach(function (key) {
      const v = acts[key]; if (!(v[1] > 0 && v[1] >= v[0])) return;
      const p = key.split(':'); const L = C.lessons[p[0]]; const a = L && L.activities && L.activities[+p[1]];
      if (a && QUICK.indexOf(a.type) >= 0) out.push({ key: key, lessonId: p[0], a: a, ts: v[2] });
    });
    return out.sort(function (x, y) { return y.ts - x.ts; });
  }
  function playQuick(host, opts, base) {
    const mins = [1, 3, 5].indexOf(+opts.mins) >= 0 ? +opts.mins : 3;
    const n = ({ 1: 5, 3: 12, 5: 20 })[mins];
    const flash = KS.srs.due(Math.ceil(n * 0.4)).map(function (c) { return { t: 'flash', card: c }; });
    const weak = weakList().slice(0, Math.ceil(n * 0.2));
    const used = {}; weak.forEach(function (w) { used[w.key] = true; });
    const fresh = KS.sampleN(C.poolSmart({ types: QUICK }, n).filter(function (x) { return !used[x.key]; }), Math.max(0, n - flash.length - weak.length));
    const acts = KS.shuffle(actItems(weak.concat(fresh)));
    const items = []; let fi = 0;   // spread the flashcards through the session
    acts.forEach(function (a, i) { if (fi < flash.length && i % 2 === 0) items.push(flash[fi++]); items.push(a); });
    while (fi < flash.length) items.push(flash[fi++]);
    const game = Object.assign({}, A.game('quick'), { title: mins + '-minute session' });
    return A.playlist(host, Object.assign({}, base, { game: game, items: items, xpPer: 3, endTitle: 'Session done!',
      lines: [weak.length ? '🩹 ' + KS.plural(weak.length, 'weak spot') + ' revisited.' : ''].filter(Boolean),
      emptyEmoji: '🌱', emptyTitle: 'Nothing to mix yet', emptySub: 'Finish a lesson or two and your quick sessions fill up.' }));
  }

  // ---------- jargon deck: Leitner boxes over the glossary terms on your path ----------
  const JARGON_IVL = [1, 1, 3, 7, 14, 30];   // days until a term comes back, by box
  function jargonPool() {
    const seen = {}; const out = [];
    const add = function (lessonId) {
      const L = C.lessons[lessonId];
      ((L && L.glossary) || []).forEach(function (g) { const sl = KS.slug(g.term); const e = C.glossary[sl]; if (e && !seen[sl]) { seen[sl] = 1; out.push(e); } });
    };
    C.pathLessons().forEach(function (l) { add(l.id); });
    return out;
  }
  A.jargonStats = function () {
    const J = S.state.jargon || {}; const today = KS.dayNum(); const pool = jargonPool();
    let known = 0, due = 0;
    pool.forEach(function (e) { const st = J[e.slug]; if (!st) return; if (st[0] >= 2) known++; if (today - st[1] >= JARGON_IVL[st[0]]) due++; });
    return { total: pool.length, known: known, due: due, fresh: pool.filter(function (e) { return !J[e.slug]; }).length };
  };
  function playJargon(host, opts) {
    const game = A.game('jargon'); const fr = frame(host, game, opts);
    const J = S.state.jargon || (S.state.jargon = {}); const today = KS.dayNum(); const pool = jargonPool();
    const due = pool.filter(function (e) { const st = J[e.slug]; return st && today - st[1] >= JARGON_IVL[st[0]]; });
    const fresh = pool.filter(function (e) { return !J[e.slug]; });
    const queue = due.slice(0, 10).concat(fresh.slice(0, Math.max(0, 12 - Math.min(10, due.length))));
    if (!queue.length) { nothing(fr, '🎉', 'Jargon all caught up', pool.length ? 'Every term on your path has been seen and nothing is due. Come back tomorrow.' : 'Your path’s lessons are still loading. Try again in a moment.'); return fr; }
    const start = queue.length; let i = 0, knew = 0, missed = 0; const retried = {};
    function show() {
      fr.keys = null; KS.clear(fr.stage); KS.clear(fr.hud); fr.progress(i / queue.length);
      fr.hud.appendChild(h('span.game-count', knew + ' ✓'));
      if (i >= queue.length) return end();
      const e = queue[i]; const meta = C.meta(e.lessons[0]); let flipped = false;
      const back = h('div.jg-back', h('div.jg-def', { html: KS.md.inline(e.def) }),
        e.like ? h('div.jg-like', '🎭 ', h('span', { html: KS.md.inline(e.like) })) : null,
        meta ? h('div.jg-from', 'From: ' + meta.world.emoji + ' ' + meta.title) : null);
      back.hidden = true;
      const hint = h('div.jg-hint', 'Tap to reveal');
      const card = h('button.jg-card', { type: 'button', 'aria-label': 'Reveal the meaning of ' + e.term, onclick: flip },
        h('div.jg-kicker', 'What does this mean?'), h('div.jg-term', e.term),
        (e.aka && e.aka.length) ? h('div.jg-aka', 'also: ' + e.aka.slice(0, 3).join(', ')) : null, hint, back);
      const btns = h('div.jg-btns',
        h('button.btn.lg.jg-no', { type: 'button', onclick: function () { answer(false); } }, '🤔 Didn’t know'),
        h('button.btn.lg.primary.jg-yes', { type: 'button', onclick: function () { answer(true); } }, '✅ Knew it'));
      btns.style.visibility = 'hidden';
      fr.stage.appendChild(h('div.jg-wrap.pop-in', card, btns, h('div.jg-swipe.muted.small', 'Swipe right if you knew it, left if you didn’t')));
      function flip() { if (flipped) return; flipped = true; back.hidden = false; hint.remove(); card.classList.add('flipped'); btns.style.visibility = ''; U.sfx('flip'); }
      function answer(ok) {
        if (!flipped) return;
        const st = J[e.slug] || [0, 0];
        J[e.slug] = ok ? [retried[e.slug] ? 0 : Math.min(5, st[0] + 1), today] : [0, today];
        if (ok) knew++; else { missed++; if (!retried[e.slug]) { retried[e.slug] = true; queue.push(e); } }
        S.save(); U.sfx(ok ? 'pop' : 'meh'); U.buzz(ok ? 10 : [20, 30, 20]); i++; show();
      }
      let tx = 0;
      card.addEventListener('touchstart', function (ev) { tx = ev.touches[0].clientX; }, { passive: true });
      card.addEventListener('touchend', function (ev) { const dx = ev.changedTouches[0].clientX - tx; if (!flipped || Math.abs(dx) < 70) return; answer(dx > 0); }, { passive: true });
      fr.keys = function (ev) {
        if (ev.key === ' ' || ev.key === 'Enter') { flip(); return true; }
        if (flipped && (ev.key === 'ArrowRight' || ev.key === '2')) { answer(true); return true; }
        if (flipped && (ev.key === 'ArrowLeft' || ev.key === '1')) { answer(false); return true; }
        return false;
      };
    }
    function end() {
      const stats = A.jargonStats();
      gameOver(fr, { title: 'Jargon session done', score: knew, outOf: knew + missed, xp: start,
        lines: ['🗣️ You know **' + stats.known + ' of ' + stats.total + '** terms on your path.', missed ? '🔁 Terms you didn’t know come back tomorrow.' : '💪 Known terms come back less and less often.'] },
        opts.restart || null);
    }
    show();
    return fr;
  }

  A._frame = frame; A._over = gameOver; A._nothing = nothing;

  // ---------- launcher ----------
  const QUICK = ['mcq', 'multi', 'tf', 'cloze', 'order', 'short'];
  /** Mount a game by id. opts: { compact, onExit, onDone }. Returns {destroy}. */
  A.mount = function (host, id, opts) {
    opts = Object.assign({}, opts || {}); const game = A.game(id);
    let current = null, dead = false;
    const ctl = { destroy: function () { dead = true; if (current && current.destroy) current.destroy(); } };
    opts.restart = function () { if (current && current.destroy) current.destroy(); start(); };
    if (!game) { host.appendChild(U.empty('🕹️', 'Unknown game', '')); return ctl; }
    if (game.lab) { // labs live in the lab kit
      const fr = frame(host, game, opts); current = fr; let lab = null;
      const go = function () { if (dead) return; KS.clear(fr.stage); lab = KS.labs.mount(fr.stage, game.lab, { compact: opts.compact }); };
      if (KS.labs.whenReady) { fr.stage.appendChild(U.spinner('Loading…')); KS.labs.whenReady().then(go); } else go();
      const d0 = fr.destroy; fr.destroy = function () { if (lab) lab.destroy(); d0(); };
      return ctl;
    }
    const loading = h('div.game', U.spinner('Loading questions…')); host.appendChild(loading);
    const need = id === 'flash' ? Promise.all(Object.keys(S.state.srs).map(function (k) { return k.split('#')[0]; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).map(function (lid) { return C.loadLesson(lid); })) : C.loadAll();
    need.then(function () { loading.remove(); if (!dead) start(); });
    function start() {
      const again = function () { opts.restart(); };
      const base = { game: game, compact: opts.compact, onExit: opts.onExit, onDone: opts.onDone, onAgain: again };
      if (A.extra[id]) current = A.extra[id](host, opts);
      else if (id === 'flash') current = playFlash(host, opts);
      else if (id === 'speedrun') current = playSpeedrun(host, opts);
      else if (id === 'request') current = playRequest(host, opts);
      else if (id === 'awssnap') current = playAwsSnap(host, opts);
      else if (id === 'gitrush') current = playGitRush(host, opts);
      else if (id === 'gocheck') current = playGoCheck(host, opts);
      else if (id === 'ladder') current = playLadder(host, opts);
      else if (id === 'loghunt') current = playLogHunter(host, opts);
      else if (id === 'oncall') current = A.playlist(host, Object.assign(base, { game: A.game('oncall'), items: actItems(KS.sampleN(C.poolSmart({ types: ['scenario'] }, 3), 3)), xpPer: 12, endTitle: 'Shift over. Hand over to the next person.' }));
      else if (id === 'quick') current = playQuick(host, opts, base);
      else if (id === 'jargon') current = playJargon(host, opts);
      else if (id === 'swipe') current = playSwipe(host, opts);
      else if (id === 'match') current = playMatch(host, opts);
      else if (id === 'guess') current = playGuess(host, opts);
      else if (id === 'rush') current = A.playlist(host, Object.assign(base, { hearts: 3, xpPer: 3, items: actItems(KS.sampleN(C.poolSmart({ types: QUICK }, 8), 12)), bonus: function (r, g) { return g >= 12 && r >= 10 ? 10 : 0; } }));
      else if (id === 'daily') {
        const rnd = KS.rng('daily-' + KS.today()); let pool = C.pool({ types: QUICK.concat(['match', 'bucket']), scope: 'learned' }); if (pool.length < 15) pool = C.pool({ types: QUICK.concat(['match', 'bucket']), scope: 'all' });
        const first = !S.dayTotals().d;
        current = A.playlist(host, Object.assign(base, { items: actItems(KS.sampleN(pool, 5, rnd)), xpPer: 4, onAgain: null, endTitle: 'Daily challenge done!', lines: [first ? '📅 First run today: **+15 bonus XP**' : 'Already claimed today’s bonus — this one was for practice.'], bonus: function () { if (first) { S.day().d = 1; S.save(); return 15; } return 0; } }));
      }
      else if (id === 'sorter') current = A.playlist(host, Object.assign(base, { items: actItems(KS.sampleN(C.poolSmart({ types: ['bucket'] }, 3), 4)), xpPer: 5 }));
      else if (id === 'detective') current = A.playlist(host, Object.assign(base, { items: actItems(KS.sampleN(C.poolSmart({ types: ['spot', 'ab'] }, 3), 6)), xpPer: 5 }));
      else if (id === 'estimator') current = A.playlist(host, Object.assign(base, { items: actItems(KS.sampleN(C.poolSmart({ types: ['estimate'] }, 3), 6)), xpPer: 5 }));
      else if (id === 'incident') current = A.playlist(host, Object.assign(base, { items: actItems(KS.sampleN(C.poolSmart({ types: ['scenario'] }, 1), 1)), xpPer: 12, endTitle: 'Incident closed.' }));
      else if (id === 'weak') {
        const weak = []; const acts = S.state.acts;
        Object.keys(acts).forEach(function (key) { const v = acts[key]; if (v[1] > 0 && v[1] >= v[0]) { const p = key.split(':'); const L = C.lessons[p[0]]; const a = L && L.activities && L.activities[+p[1]]; if (a && a.type !== 'explain') weak.push({ key: key, lessonId: p[0], a: a, ts: v[2] }); } });
        weak.sort(function (x, y) { return y.ts - x.ts; });
        current = A.playlist(host, Object.assign(base, { items: actItems(weak.slice(0, 10)), xpPer: 4, emptyEmoji: '💪', emptyTitle: 'No weak spots!', emptySub: 'Questions you get wrong in lessons show up here until you beat them.', endTitle: 'Patched up!' }));
      }
    }
    return ctl;
  };
})();
