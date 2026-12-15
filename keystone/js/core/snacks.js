/* Keystone — snack-sized learning for phones: the Scroll feed (one bite-sized card per screen, with quick
   checks and jargon mixed in) and the list of cards you saved from it. Used by Pocket. */
(function () {
  'use strict';
  const KS = window.KS, h = KS.h, S = KS.store, C = KS.content, U = KS.ui;
  const SN = (KS.snacks = {});

  const SKIP_TITLE = /what to search for/i;
  const FEED_KINDS = ['concept', 'metaphor', 'pitfall', 'realworld', 'story', 'example', 'history', 'deep', 'tip', 'compare', 'code', 'steps', 'sequence', 'layers', 'diagram'];
  const CAP_XP = 30;   // most XP the feed gives in one session: reading counts, but it shouldn’t beat doing

  /** Lessons the feed draws from: finished lessons (review), then your current module and the next few on your path. */
  function sourceLessons() {
    const done = C.order.filter(function (id) { return S.isDone(id) && C.lessons[id]; });
    const path = C.pathLessons().map(function (l) { return l.id; }).filter(function (id) { return C.lessons[id]; });
    const upcoming = path.filter(function (id) { return !S.isDone(id); }).slice(0, 8);
    const ids = done.concat(upcoming.filter(function (id) { return done.indexOf(id) < 0; }));
    return ids.length ? ids : path.slice(0, 8);
  }

  function buildPools() {
    const ids = sourceLessons(); const cards = [], terms = [], seenTerm = {};
    ids.forEach(function (id) {
      const L = C.lessons[id];
      (L.cards || []).forEach(function (c, i) { if (FEED_KINDS.indexOf(c.kind) >= 0 && !SKIP_TITLE.test(c.title || '')) cards.push({ t: 'card', lessonId: id, idx: i, card: c }); });
      (L.glossary || []).forEach(function (g) { const sl = KS.slug(g.term); const e = C.glossary[sl]; if (e && !seenTerm[sl]) { seenTerm[sl] = 1; terms.push({ t: 'term', lessonId: id, entry: e }); } });
    });
    const checks = C.pool({ types: ['tf', 'mcq'], scope: ids }).map(function (x) { return { t: 'check', lessonId: x.lessonId, key: x.key, a: x.a }; });
    return { cards: KS.shuffle(cards), terms: KS.shuffle(terms), checks: KS.shuffle(checks) };
  }

  function lessonChip(lessonId) {
    const m = C.meta(lessonId); if (!m) return null;
    return h('a.feed-from', { href: '#/lesson/' + lessonId, style: { '--wc': m.world.color } }, m.world.emoji + ' ' + m.title);
  }

  function renderItem(it, onNext) {
    const el = h('section.feed-item.feed-' + it.t, { style: it.lessonId && C.meta(it.lessonId) ? { '--wc': C.meta(it.lessonId).world.color } : null });
    const inner = h('div.feed-inner'); el.appendChild(inner);
    if (it.t === 'card') {
      const key = 'feed:' + it.lessonId + '#' + it.idx;
      const cardEl = KS.cards.render(it.card);
      if (cardEl._advance) { let n = 0; while (cardEl._advance() && n++ < 60) { /* show every step at once */ } }
      const save = h('button.feed-act' + (S.mark(key) ? '.on' : ''), { type: 'button', 'aria-pressed': String(S.mark(key)) }, S.mark(key) ? '♥ Saved' : '♡ Save');
      save.addEventListener('click', function () {
        const on = !S.mark(key); S.mark(key, on);
        save.classList.toggle('on', on); save.setAttribute('aria-pressed', String(on)); save.textContent = on ? '♥ Saved' : '♡ Save';
        U.buzz(10);
      });
      inner.appendChild(h('div.feed-top', lessonChip(it.lessonId), h('span.feed-kind', it.card.kind)));
      inner.appendChild(h('div.feed-body', cardEl));
      inner.appendChild(h('div.feed-actions', save, h('a.feed-act', { href: '#/lesson/' + it.lessonId }, '📖 Open lesson')));
    } else if (it.t === 'term') {
      const e = it.entry;
      inner.appendChild(h('div.feed-top', h('span.feed-badge', '🗣️ Jargon'), lessonChip(it.lessonId)));
      inner.appendChild(h('div.feed-body.feed-term',
        h('div.ft-term', e.term),
        (e.aka && e.aka.length) ? h('div.ft-aka', 'also: ' + e.aka.slice(0, 3).join(', ')) : null,
        h('div.ft-def', { html: KS.md.inline(e.def) }),
        e.like ? h('div.ft-like', '🎭 ', h('span', { html: KS.md.inline(e.like) })) : null));
      inner.appendChild(h('div.feed-actions', h('a.feed-act', { href: '#/play/jargon' }, '🗣️ Practise jargon')));
    } else {
      inner.appendChild(h('div.feed-top', h('span.feed-badge', '⚡ Quick check'), lessonChip(it.lessonId)));
      const body = h('div.feed-body'); inner.appendChild(body);
      KS.act.mount(body, it.a, { compact: true, key: it.key, continueLabel: 'Keep scrolling ↓',
        onResult: function (res) { S.recordAct(it.key, res.correct); if (res.correct) S.addXp(2); },
        onContinue: onNext });
    }
    return el;
  }

  /** The Scroll feed. Returns the element; call el._cleanup() when leaving. */
  SN.feed = function () {
    const root = h('div.feed-page');
    const counter = h('span.feed-count', '📖 0');
    const feed = h('div.feed', { tabindex: '0', 'aria-label': 'Card feed. Scroll or swipe up for the next card.' });
    root.appendChild(h('div.feed-head', h('b', 'Scroll'), counter, h('a.feed-head-link', { href: '#/play/quick/1' }, '⚡ 1-min quiz')));
    root.appendChild(feed);
    let pools = null, ci = 0, ti = 0, ki = 0, read = 0, xp = 0, dead = false;
    const seen = new WeakSet();
    const PATTERN = ['card', 'card', 'card', 'check', 'card', 'card', 'term', 'card'];

    const readObs = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting || seen.has(en.target)) return;
        seen.add(en.target);
        if (en.target.classList.contains('feed-check')) return;
        read++; counter.textContent = '📖 ' + read;
        if (xp < CAP_XP) { xp++; S.addXp(1); }
      });
    }, { root: feed, threshold: 0.6 }) : null;
    const moreObs = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
      if (entries.some(function (en) { return en.isIntersecting; })) addBatch();
    }, { root: feed, rootMargin: '0px 0px 200% 0px' }) : null;
    let sentinel = null;

    function nextItem() {
      for (let tries = 0; tries < PATTERN.length; tries++) {
        const want = PATTERN[(ci + ti + ki) % PATTERN.length];
        if (want === 'card' && pools.cards.length) { const it = pools.cards[ci % pools.cards.length]; ci++; return it; }
        if (want === 'term' && pools.terms.length) { const it = pools.terms[ti % pools.terms.length]; ti++; return it; }
        if (want === 'check' && pools.checks.length) { const it = pools.checks[ki % pools.checks.length]; ki++; return it; }
        ci++;   // nothing of that kind: move the pattern along
      }
      return null;
    }
    function scrollToNext(fromEl) {
      const nx = fromEl && fromEl.nextElementSibling;
      if (nx) nx.scrollIntoView({ behavior: KS.reduceMotion() ? 'auto' : 'smooth', block: 'start' });
    }
    function addBatch() {
      if (dead || !pools) return;
      for (let n = 0; n < 8; n++) {
        const it = nextItem(); if (!it) break;
        const el = renderItem(it, function () { scrollToNext(el); });
        feed.appendChild(el); if (readObs) readObs.observe(el);
      }
      if (moreObs) { if (sentinel) moreObs.unobserve(sentinel); sentinel = feed.lastElementChild; if (sentinel) moreObs.observe(sentinel); }
      try { C.linkTerms(feed); } catch (e) { /* optional */ }
    }

    feed.appendChild(U.spinner('Picking cards for you…'));
    C.loadAll().then(function () {
      if (dead) return;
      KS.clear(feed); pools = buildPools();
      if (!pools.cards.length) { feed.appendChild(U.empty('🌱', 'Nothing to scroll yet', 'Your path’s lessons are still loading. Try again in a moment.')); return; }
      addBatch(); if (!moreObs) addBatch();
    });
    root._cleanup = function () { dead = true; if (readObs) readObs.disconnect(); if (moreObs) moreObs.disconnect(); };
    return root;
  };

  /** Cards saved from the feed, newest first. */
  SN.saved = function () {
    const marks = S.state.marks || {};
    const keys = Object.keys(marks).filter(function (k) { return k.indexOf('feed:') === 0 && marks[k].on; }).sort(function (a, b) { return marks[b].u - marks[a].u; });
    const box = h('div.saved-list');
    if (!keys.length) { box.appendChild(h('p.muted', 'Tap ♡ Save on any card in Scroll and it lands here, so you can come back to it.')); return box; }
    keys.forEach(function (k) {
      const p = k.slice(5).split('#'); const L = C.lessons[p[0]]; const m = C.meta(p[0]);
      const card = L && L.cards && L.cards[+p[1]];
      const row = h('div.saved-row',
        h('a.saved-main', { href: '#/lesson/' + p[0] }, h('b', card ? card.title : 'Saved card'), h('span.muted.small', m ? m.world.emoji + ' ' + m.title : 'Loading…')),
        h('button.btn.sm.ghost', { type: 'button', 'aria-label': 'Remove from saved', onclick: function () { S.mark(k, false); row.remove(); } }, '✕'));
      box.appendChild(row);
    });
    return box;
  };
})();
