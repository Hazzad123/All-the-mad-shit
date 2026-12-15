/* Keystone — Work Simulator: missions from a backend job. Each mission is a list of steps:
   brief (a message or ticket), choice (a decision with consequences), code (fill in the blanks in real Go),
   review (tap the problem lines in a teammate's diff), order (put steps in order) and type (type a command).
   Every step scores one or more dimensions; the mission ends with a scorecard. Missions live in content/sims.js. */
(function () {
  'use strict';
  const KS = window.KS, h = KS.h, S = KS.store, U = KS.ui, A = KS.arcade;
  const SIM = (KS.sims = { list: [] });
  KS.sim = function (def) { SIM.list.push(def); };
  const DIMS = { c: ['🎯', 'Correctness'], s: ['🛡️', 'Safety'], m: ['💬', 'Communication'], d: ['⚡', 'Delivery'] };
  const VIA = { slack: '💬 Slack', ticket: '🎫 Ticket', page: '📟 PagerDuty', email: '✉️ Email', pr: '🔀 Pull request', meet: '🗣️ Meeting', log: '🪵 Logs', dash: '📊 Dashboard' };
  const smooth = function () { return KS.reduceMotion() ? 'auto' : 'smooth'; };

  function grade(p) { return p >= 0.95 ? 'S' : p >= 0.85 ? 'A' : p >= 0.7 ? 'B' : p >= 0.55 ? 'C' : 'D'; }
  SIM.best = function (id) { const g = S.state.games['sim:' + id]; return g && g.hi ? g.hi : 0; };

  function codeHtml(src, lang) {
    let html = KS.highlight(src.replace(/⟦(\d)⟧/g, '__B$1__'), lang || 'go');
    return html.replace(/__B(\d)__/g, function (_, n) { return '<span class="ws-blank" data-b="' + n + '">' + '①②③④⑤⑥⑦⑧⑨'.charAt(+n - 1) + '</span>'; });
  }

  function playWorksim(host, opts) {
    const game = A.game('worksim'); const fr = frame(host, game, opts);
    function picker() {
      fr.keys = null; KS.clear(fr.stage); KS.clear(fr.hud); fr.progress(0);
      const done = SIM.list.filter(function (m) { return SIM.best(m.id); }).length;
      fr.hud.appendChild(h('span.game-count', done + '/' + SIM.list.length));
      const list = h('div.ws-missions', SIM.list.map(function (m) {
        const b = SIM.best(m.id);
        return h('button.ws-mission', { type: 'button', onclick: function () { play(m); } },
          h('span.ws-m-e', m.emoji), h('span.ws-m-main', h('b', m.title), h('span.muted.small', m.blurb)),
          h('span.ws-m-side', b ? h('span.ws-grade.g-' + grade(b / 100), grade(b / 100)) : h('span.muted.small', '~' + m.mins + 'm')));
      }));
      fr.stage.appendChild(h('div.ws-wrap.pop-in', h('div.ws-intro', h('b', 'You’re a backend engineer at Juniper Health.'), ' Pick a mission. Make the calls, write the code, review the PRs. You’re scored on ', Object.keys(DIMS).map(function (k) { return h('span.ws-dim-chip', DIMS[k][0] + ' ' + DIMS[k][1]); }), '.'), list));
    }
    function play(m) {
      const score = { c: 0, s: 0, m: 0, d: 0 }, max = { c: 0, s: 0, m: 0, d: 0 }; const missed = []; let i = 0;
      const add = function (dims, got) { Object.keys(dims).forEach(function (k) { max[k] += dims[k]; score[k] += Math.min(dims[k], (got && got[k]) || 0); }); };
      function step() {
        fr.keys = null; KS.clear(fr.stage); KS.clear(fr.hud); fr.progress(i / m.steps.length); fr.stage.scrollTop = 0;
        fr.hud.appendChild(h('span.game-count', (i + 1 <= m.steps.length ? i + 1 : m.steps.length) + '/' + m.steps.length));
        if (i >= m.steps.length) return end();
        const st = m.steps[i]; const wrap = h('div.ws-wrap.pop-in'); fr.stage.appendChild(wrap);
        const text = st.text ? st.text.replace(/([^\n])\n(?!\n)/g, '$1\n\n') : '';   // every line break in a message is a new line
        if (st.from || st.via) wrap.appendChild(h('div.ws-msg', h('div.ws-msg-top', h('b', st.from || ''), h('span', VIA[st.via] || '')), text ? h('div.ws-msg-body', { html: KS.md(text) }) : null));
        else if (text) wrap.appendChild(h('div.ws-scene', { html: KS.md(text) }));
        const fb = h('div.ws-fb'); const next = h('button.btn.primary.lg.block', { type: 'button', onclick: function () { i++; step(); } }, i + 1 < m.steps.length ? 'Continue ▸' : 'See your scorecard');
        const finish = function () { next.hidden = false; wrap.appendChild(fb); wrap.appendChild(next); fb.scrollIntoView({ behavior: smooth(), block: 'nearest' }); fr.keys = function (e) { if (e.key === 'Enter') { next.click(); return true; } return false; }; };
        if (st.type === 'brief') { wrap.appendChild(next); fr.keys = function (e) { if (e.key === 'Enter') { next.click(); return true; } return false; }; return; }
        if (st.q) wrap.appendChild(h('div.ws-q', { html: KS.md.inline(st.q) }));
        if (st.type === 'choice') choice(st, wrap, fb, finish);
        else if (st.type === 'code') code(st, wrap, fb, finish);
        else if (st.type === 'review') review(st, wrap, fb, finish);
        else if (st.type === 'order') order(st, wrap, fb, finish);
        else if (st.type === 'type') typed(st, wrap, fb, finish);
      }
      function choice(st, wrap, fb, finish) {
        const tot = function (o) { return Object.keys(o.s || {}).reduce(function (a, k) { return a + o.s[k]; }, 0); };
        const best = st.opts.reduce(function (a, o) { return tot(o) > tot(a) ? o : a; }, st.opts[0]);
        const shown = KS.shuffle(st.opts.slice());
        const btns = shown.map(function (o) { return h('button.ws-opt', { type: 'button', onclick: function () { pick(o); } }, h('span', { html: KS.md.inline(o.t) })); });
        wrap.appendChild(h('div.ws-opts', btns));
        let done = false;
        function pick(o) {
          if (done) return; done = true; add(best.s, o.s);
          const ok = o === best; const good = tot(o) >= tot(best) * 0.6;
          btns.forEach(function (b, n) { b.disabled = true; if (shown[n] === best) b.classList.add('right'); else if (shown[n] === o) b.classList.add(good ? 'meh' : 'wrong'); });
          fb.className = 'ws-fb ' + (ok ? 'good' : good ? 'warn' : 'bad');
          fb.innerHTML = KS.md(o.fb + (ok ? '' : '\n\n**Best call:** ' + best.t + (best.fb ? ' ' + best.fb.split('. ')[0].replace(/\.$/, '') + '.' : '')));
          if (!ok) missed.push(st.lesson || best.t);
          U.sfx(ok ? 'pop' : 'meh'); finish();
        }
        fr.keys = function (e) { const n = +e.key; if (n >= 1 && n <= btns.length) { btns[n - 1].click(); return true; } return false; };
      }
      function code(st, wrap, fb, finish) {
        wrap.appendChild(h('pre.gc-code.ws-code', h('code', { html: codeHtml(st.src, st.lang) })));
        const sel = []; const dim = st.dim || 'c';
        const rows = st.blanks.map(function (b, n) {
          const order = KS.shuffle(b.o.map(function (_, k) { return k; }));
          const chips = order.map(function (k) { const c = h('button.br-chip', { type: 'button', onclick: function () { if (checked) return; sel[n] = k; chips.forEach(function (x) { x.classList.remove('on'); }); c.classList.add('on'); check.disabled = sel.filter(function (v) { return v != null; }).length < st.blanks.length; } }, b.o[k]); c._k = k; return c; });
          const row = h('div.ws-blank-row', h('div.br-label', 'Blank ' + '①②③④⑤⑥⑦⑧⑨'.charAt(n)), h('div.br-chips', chips)); row._chips = chips; return row;
        });
        let checked = false;
        const check = h('button.btn.primary.lg.block', { type: 'button', disabled: true, onclick: function () {
          checked = true; check.remove(); let right = 0; const notes = [];
          st.blanks.forEach(function (b, n) {
            const ok = sel[n] === b.a; if (ok) right++;
            rows[n]._chips.forEach(function (c) { c.disabled = true; if (c._k === b.a) c.classList.add('right'); else if (c._k === sel[n]) c.classList.add('wrong'); });
            notes.push((ok ? '✅ ' : '❌ ') + '**' + '①②③④⑤⑥⑦⑧⑨'.charAt(n) + '** `' + b.o[b.a] + '`: ' + b.why);
            if (!ok) missed.push(b.lesson || b.why);
          });
          const d = {}; d[dim] = st.blanks.length * 2; const g = {}; g[dim] = right * 2; add(d, g);
          fb.className = 'ws-fb ' + (right === st.blanks.length ? 'good' : right ? 'warn' : 'bad');
          fb.innerHTML = KS.md(notes.join('\n\n') + (st.after ? '\n\n' + st.after : ''));
          U.sfx(right === st.blanks.length ? 'win' : 'meh'); finish();
        } }, 'Run the tests ▸');
        rows.forEach(function (r) { wrap.appendChild(r); }); wrap.appendChild(check);
      }
      function review(st, wrap, fb, finish) {
        const picked = new Set(); let done = false; const dim = st.dim || 'c';
        const lines = st.lines.map(function (l, n) {
          const b = h('button.ws-line', { type: 'button', 'aria-pressed': 'false', onclick: function () { if (done) return; if (picked.has(n)) picked.delete(n); else picked.add(n); b.classList.toggle('on', picked.has(n)); b.setAttribute('aria-pressed', String(picked.has(n))); } },
            h('span.ws-ln', String(n + 1)), h('code', { html: KS.highlight(l, st.lang || 'go') || '&nbsp;' }));
          return b;
        });
        wrap.appendChild(h('div.ws-diff', h('div.ws-diff-file', '📄 ' + (st.file || 'change.go') + ' · tap the lines you would comment on'), lines));
        const check = h('button.btn.primary.lg.block', { type: 'button', onclick: function () {
          done = true; check.remove(); let hits = 0, fp = 0; const bugs = Object.keys(st.bugs).map(Number); const notes = [];
          lines.forEach(function (b, n) { b.disabled = true; const bug = st.bugs[n] != null;
            if (bug && picked.has(n)) { hits++; b.classList.add('right'); } else if (bug) { b.classList.add('missed'); missed.push(st.bugs[n]); } else if (picked.has(n)) { fp++; b.classList.add('wrong'); } });
          bugs.forEach(function (n) { notes.push((picked.has(n) ? '✅' : '⚠️ missed') + ' **Line ' + (n + 1) + ':** ' + st.bugs[n]); });
          if (fp) notes.push('🙅 ' + KS.plural(fp, 'comment') + ' on lines that were fine. Noise in reviews costs everyone time.');
          const d = {}; d[dim] = bugs.length * 2; const g = {}; g[dim] = Math.max(0, hits * 2 - fp); add(d, g);
          fb.className = 'ws-fb ' + (hits === bugs.length && !fp ? 'good' : hits ? 'warn' : 'bad'); fb.innerHTML = KS.md(notes.join('\n\n'));
          U.sfx(hits === bugs.length && !fp ? 'win' : 'meh'); finish();
        } }, 'Submit review ▸');
        wrap.appendChild(check);
      }
      function order(st, wrap, fb, finish) {
        const shown = KS.shuffle(st.items.map(function (_, k) { return k; })); const chosen = []; let done = false; const dim = st.dim || 'd';
        const tiles = shown.map(function (k) {
          const b = h('button.ll-tile', { type: 'button', onclick: function () { if (done) return; const at = chosen.indexOf(k); if (at >= 0) chosen.splice(at, 1); else chosen.push(k); draw(); } }, h('span.ll-n', ''), h('span.ll-t', { html: KS.md.inline(st.items[k]) }));
          b._k = k; return b;
        });
        const check = h('button.btn.primary.lg.block', { type: 'button', disabled: true, onclick: function () {
          done = true; check.remove(); let ok = 0;
          tiles.forEach(function (b) { const good = chosen.indexOf(b._k) === b._k; if (good) ok++; b.classList.add(good ? 'right' : 'wrong'); b.disabled = true; if (!good) b.querySelector('.ll-n').textContent = String(b._k + 1); });
          const d = {}; d[dim] = st.items.length; const g = {}; g[dim] = ok; add(d, g);
          if (ok < st.items.length) missed.push(st.lesson || 'Order: ' + st.items.map(function (x) { return x.replace(/\*\*/g, ''); }).join(' → '));
          fb.className = 'ws-fb ' + (ok === st.items.length ? 'good' : ok >= st.items.length / 2 ? 'warn' : 'bad');
          fb.innerHTML = KS.md((ok === st.items.length ? '**Spot on.** ' : '**' + ok + ' of ' + st.items.length + ' in place.** The numbers show the right order. ') + (st.why || ''));
          U.sfx(ok === st.items.length ? 'win' : 'meh'); finish();
        } }, 'Lock it in ▸');
        function draw() { tiles.forEach(function (b) { const at = chosen.indexOf(b._k); b.classList.toggle('on', at >= 0); b.querySelector('.ll-n').textContent = at >= 0 ? String(at + 1) : ''; }); check.disabled = chosen.length !== st.items.length; }
        wrap.appendChild(h('div.ll-list', tiles)); wrap.appendChild(check);
      }
      function typed(st, wrap, fb, finish) {
        const input = h('input.ws-input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: st.placeholder || 'Type here…' });
        const dim = st.dim || 'c'; const pts = st.pts || 2;
        const submit = h('button.btn.primary.lg.block', { type: 'button', onclick: function () {
          const v = input.value.trim().replace(/\s+/g, ' '); if (!v) return;
          const ok = st.accept.some(function (re) { return new RegExp(re, 'i').test(v); });
          input.disabled = true; submit.remove(); const d = {}; d[dim] = pts; const g = {}; g[dim] = ok ? pts : 0; add(d, g);
          if (!ok) missed.push(st.lesson || 'Use `' + st.answer + '`');
          fb.className = 'ws-fb ' + (ok ? 'good' : 'bad'); fb.innerHTML = KS.md((ok ? '**That works.** ' : '**Not quite.** One answer: `' + st.answer + '`. ') + (st.why || ''));
          U.sfx(ok ? 'pop' : 'meh'); finish();
        } }, 'Run it ▸');
        input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); submit.click(); } });
        wrap.appendChild(h('div.ws-term', h('span', '$'), input)); wrap.appendChild(submit);
        setTimeout(function () { if (window.matchMedia('(pointer: fine)').matches) input.focus(); }, 50);
      }
      function end() {
        KS.clear(fr.stage); KS.clear(fr.hud); fr.progress(1); fr.keys = null;
        let s = 0, mx = 0; Object.keys(max).forEach(function (k) { s += score[k]; mx += max[k]; });
        const p = mx ? s / mx : 1; const pct = Math.round(p * 100); const g = grade(p);
        const best = A.record('sim:' + m.id, pct); const xp = KS.game.award(Math.round(10 + p * 30), { silent: true });
        if (p >= 0.85) { U.sfx('win'); U.confetti({ count: p >= 0.95 ? 110 : 60 }); }
        const bars = Object.keys(DIMS).filter(function (k) { return max[k]; }).map(function (k) {
          const q = Math.round(score[k] / max[k] * 100);
          return h('div.ws-bar', h('span.ws-bar-k', DIMS[k][0] + ' ' + DIMS[k][1]), h('span.ws-bar-track', h('span.ws-bar-fill' + (q >= 80 ? '.good' : q >= 55 ? '.warn' : '.bad'), { style: { width: q + '%' } })), h('b', q + '%'));
        });
        const titles = { S: 'Senior energy.', A: 'Your lead would be happy.', B: 'Solid, with things to tighten.', C: 'You got there, but it was bumpy.', D: 'Rough one. Run it again.' };
        fr.stage.appendChild(h('div.ws-wrap.ws-end.pop-in',
          h('div.ws-end-top', h('span.ws-grade.big.g-' + g, g), h('div', h('h1', titles[g]), h('div.muted', m.title + ' · ' + pct + '%'))),
          h('div.ws-bars', bars),
          h('div.game-chips', U.chip('+' + xp + ' XP', 'warn'), best ? U.chip('🏆 New best', 'good') : null),
          missed.length ? h('div.ws-debrief', h('b', '🧭 What a senior would have done'), h('ul', missed.slice(0, 6).map(function (x) { return h('li', { html: KS.md.inline(x) }); }))) : null,
          m.debrief ? h('div.ws-debrief', h('b', '📌 Takeaway'), h('p', { html: KS.md.inline(m.debrief) })) : null,
          h('div.game-over-actions', h('button.btn.primary.lg', { type: 'button', onclick: function () { play(m); } }, 'Replay mission'), h('button.btn.lg', { type: 'button', onclick: picker }, 'All missions'), h('button.btn.ghost.lg', { type: 'button', onclick: function () { fr.exit(); } }, 'Done'))));
        if (opts.onDone) opts.onDone({ score: pct });
      }
      step();
    }
    picker();
    return fr;
  }
  const frame = A._frame;
  A.extra.worksim = playWorksim;
})();
