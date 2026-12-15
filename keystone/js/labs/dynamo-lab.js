/* Lab: dynamo-lab — in DynamoDB you design the keys from the questions you will ask; a question the keys cannot answer becomes a Scan. */
(function () {
  'use strict';
  const h = KS.h;

  // ======================= Juniper Health sample data =======================
  const ENT = {
    user: { label: 'User', icon: '👤', fields: ['id', 'email', 'name'] },
    order: { label: 'Order', icon: '🧾', fields: ['orderId', 'userId', 'createdAt', 'status', 'total'] },
    challenge: { label: 'Sign-in challenge', icon: '🔐', fields: ['id', 'email', 'attempts'] },
    rate: { label: 'Rate-limit record', icon: '🚦', fields: ['email', 'count', 'window'] }
  };
  const TYPES = Object.keys(ENT), KEYS = ['pk', 'sk', 'gpk', 'gsk'];
  const DATA = [
    ['user', { id: 'u-101', email: 'ana@jh.io', name: 'Ana' }], ['user', { id: 'u-102', email: 'ben@jh.io', name: 'Ben' }], ['user', { id: 'u-103', email: 'cy@jh.io', name: 'Cy' }],
    ['order', { orderId: 'o-7f3', userId: 'u-101', createdAt: '2026-03-02', status: 'SHIPPED', total: 42 }],
    ['order', { orderId: 'o-1c9', userId: 'u-101', createdAt: '2026-05-18', status: 'PENDING', total: 18 }],
    ['order', { orderId: 'o-a42', userId: 'u-101', createdAt: '2026-04-09', status: 'SHIPPED', total: 65 }],
    ['order', { orderId: 'o-5d0', userId: 'u-102', createdAt: '2026-02-11', status: 'DELIVERED', total: 23 }],
    ['order', { orderId: 'o-b17', userId: 'u-102', createdAt: '2026-06-01', status: 'SHIPPED', total: 31 }],
    ['order', { orderId: 'o-3e8', userId: 'u-103', createdAt: '2026-01-27', status: 'PENDING', total: 12 }],
    ['order', { orderId: 'o-c66', userId: 'u-103', createdAt: '2026-05-30', status: 'DELIVERED', total: 54 }],
    ['challenge', { id: 'ch-9k2', email: 'ana@jh.io', attempts: 1 }], ['challenge', { id: 'ch-4m7', email: 'ben@jh.io', attempts: 0 }],
    ['rate', { email: 'ana@jh.io', count: 3, window: '12:00' }], ['rate', { email: 'ben@jh.io', count: 1, window: '12:00' }]
  ];
  const PATTERNS = [
    { id: 'user-id', text: 'Get user by id', type: 'user', known: { id: 'u-102' }, hint: 'Build the partition key from the id, e.g. `USER#{id}`.' },
    { id: 'user-email', text: 'Get user by email', type: 'user', known: { email: 'cy@jh.io' }, hint: 'You only know the email, and the table key needs the id. Add a GSI and give users gsi1pk = `EMAIL#{email}`.' },
    { id: 'orders', text: 'List a user\'s orders, newest first', type: 'order', known: { userId: 'u-101' }, newest: true, hint: 'Store orders in their user\'s partition: pk = `USER#{userId}`, sk = `ORDER#{createdAt}`.' },
    { id: 'challenge', text: 'Get a challenge by id', type: 'challenge', known: { id: 'ch-9k2' }, hint: 'Use pk = `CHALLENGE#{id}`.' },
    { id: 'rate', text: 'Get the rate-limit record for an email', type: 'rate', known: { email: 'ben@jh.io' }, hint: 'Use pk = `RATE#{email}`.' },
    { id: 'status', text: 'List orders by status', type: 'order', known: { status: 'SHIPPED' }, hint: 'Add a GSI and give orders gsi1pk = `STATUS#{status}`, gsi1sk = `{createdAt}`.' }
  ];
  const START = { user: ['USER#{id}', 'PROFILE', '', ''], order: ['ORDERS', '{orderId}', '', ''], challenge: ['CHALLENGE#{id}', 'CHALLENGE', '', ''], rate: ['RATE#{email}', 'RATE', '', ''] };
  const SUGGEST = {
    user: [['USER#{id}', 'USER#{email}', 'APP'], ['PROFILE', '{email}', 'USER#{id}'], ['EMAIL#{email}', 'USERS'], ['USER', '{name}']],
    order: [['USER#{userId}', 'ORDERS', 'ORDER#{orderId}'], ['ORDER#{createdAt}', 'ORDER#{orderId}', '{createdAt}', 'ORDER'], ['STATUS#{status}', 'ORDERS'], ['{createdAt}', 'ORDER#{createdAt}']],
    challenge: [['CHALLENGE#{id}', 'CHALLENGE#{email}', 'APP'], ['CHALLENGE', '{id}'], ['EMAIL#{email}'], ['CHALLENGE']],
    rate: [['RATE#{email}', 'APP'], ['RATE', '{window}'], [], []]
  };
  const SCALE = 1e6, ITEM_KB = 0.4;

  // ======================= pure model =======================
  const fieldsOf = tpl => Array.from(String(tpl).matchAll(/\{(\w+)\}/g), m => m[1]);
  /** Fill a key template from an item's attributes; null if a placeholder has no value. */
  function fill(tpl, obj) { let ok = true; const v = tpl.replace(/\{(\w+)\}/g, (m, f) => { if (obj[f] == null) { ok = false; return m; } return String(obj[f]); }); return ok ? v : null; }
  /** The longest start of a sort-key template we can build from what we know: exact (=) or a prefix (begins_with). */
  function prefixOf(tpl, known) {
    const re = /\{(\w+)\}/g; let out = '', i = 0, m;
    while ((m = re.exec(tpl))) { out += tpl.slice(i, m.index); if (known[m[1]] == null) return { exact: false, prefix: out }; out += known[m[1]]; i = re.lastIndex; }
    return { exact: true, prefix: out + tpl.slice(i) };
  }
  const matches = (a, known) => Object.keys(known).every(k => String(a[k]) === String(known[k]));
  const cmp = (x, y) => x < y ? -1 : x > y ? 1 : 0;
  function newDesign() { const d = {}; TYPES.forEach(t => { d[t] = {}; KEYS.forEach((k, i) => { d[t][k] = START[t][i]; }); }); return d; }

  /** Write every sample item using the templates. Same pk + sk = the later item silently overwrites the earlier one. */
  function build(design, gsiOn) {
    const issues = [], table = new Map(), lost = {};
    TYPES.forEach(t => KEYS.forEach(k => {
      if (k[0] === 'g' && !gsiOn) return;
      fieldsOf(design[t][k]).forEach(f => { if (ENT[t].fields.indexOf(f) < 0) issues.push(ENT[t].label + ': `{' + f + '}` is not one of its fields (' + ENT[t].fields.join(', ') + ').'); });
    }));
    TYPES.forEach(t => { if (!design[t].pk.trim() || !design[t].sk.trim()) issues.push(ENT[t].label + ': every item needs a partition key **and** a sort key in this table.'); });
    DATA.forEach(([type, a], n) => {
      const d = design[type], pk = fill(d.pk.trim(), a), sk = fill(d.sk.trim(), a);
      if (!pk || !sk) return;
      const item = { n, type, a, pk, sk, gpk: null, gsk: null };
      if (gsiOn && d.gpk.trim() && d.gsk.trim()) { item.gpk = fill(d.gpk.trim(), a); item.gsk = fill(d.gsk.trim(), a); }
      const key = pk + '\u0001' + sk;
      if (table.has(key)) lost[type] = (lost[type] || 0) + 1;
      table.set(key, item);
    });
    const items = Array.from(table.values());
    return { items, gsiItems: items.filter(i => i.gpk != null && i.gsk != null), issues, lost, lostN: Object.keys(lost).reduce((s, k) => s + lost[k], 0) };
  }

  /** Partition keys that every item of a type shares (no placeholder), or one partition holding over half the table. */
  function hotSpots(design, gsiOn, B) {
    const out = [];
    TYPES.forEach(t => {
      const n = DATA.filter(d => d[0] === t).length, d = design[t];
      if (n > 1 && d.pk.trim() && !fieldsOf(d.pk).length) out.push({ where: 'table', key: d.pk.trim(), text: 'all ' + n + ' ' + ENT[t].label.toLowerCase() + ' items share pk `' + d.pk.trim() + '`' });
      if (gsiOn && n > 1 && d.gpk.trim() && d.gsk.trim() && !fieldsOf(d.gpk).length) out.push({ where: 'gsi', key: d.gpk.trim(), text: 'all ' + n + ' ' + ENT[t].label.toLowerCase() + ' items share gsi1pk `' + d.gpk.trim() + '`' });
    });
    const c = {}; B.items.forEach(i => { c[i.pk] = (c[i.pk] || 0) + 1; });
    Object.keys(c).forEach(k => { if (c[k] > B.items.length / 2 && !out.some(o => o.where === 'table' && o.key === k)) out.push({ where: 'table', key: k, text: c[k] + ' of ' + B.items.length + ' items sit in partition `' + k + '`' }); });
    return out;
  }

  /** How would the app answer this pattern? Try the table key, the GSI key, then fall back to a Scan. Real reads, real filtering. */
  function plan(p, design, gsiOn, B) {
    const truth = DATA.filter(d => d[0] === p.type && matches(d[1], p.known)).length, opts = [], d = design[p.type];
    const idxs = [['table', 'pk', 'sk', B.items]]; if (gsiOn) idxs.push(['gsi', 'gpk', 'gsk', B.gsiItems]);
    idxs.forEach(([ix, pf, sf, pool]) => {
      const ptpl = d[pf].trim(), stpl = d[sf].trim(); if (!ptpl || !stpl) return;
      const pkv = fill(ptpl, p.known); if (pkv == null) return;
      const sk = prefixOf(stpl, p.known);
      const read = pool.filter(i => i[pf] === pkv && (sk.exact ? i[sf] === sk.prefix : i[sf].indexOf(sk.prefix) === 0));
      read.sort((x, y) => cmp(x[sf], y[sf]) * (p.newest ? -1 : 1));
      opts.push({ op: ix === 'table' && sk.exact ? 'GetItem' : ix === 'table' ? 'Query' : 'GSI Query', ix, pkv, sk, read, pool, constPk: !fieldsOf(ptpl).length,
        got: read.filter(i => i.type === p.type && matches(i.a, p.known)) });
    });
    const got = B.items.filter(i => i.type === p.type && matches(i.a, p.known));
    if (p.newest) got.sort((x, y) => cmp(y.a.createdAt, x.a.createdAt));
    opts.push({ op: 'Scan', ix: 'table', read: B.items.slice(), pool: B.items, got, constPk: false });
    const RANK = { good: 0, warn: 1, bad: 2 }, OPR = { GetItem: 0, Query: 1, 'GSI Query': 2, Scan: 3 };
    opts.forEach(o => {
      o.truth = truth; o.waste = o.read.length - o.got.length; o.complete = o.got.length === truth;
      o.ordered = !p.newest || o.got.every((it, i) => i === 0 || o.got[i - 1].a.createdAt >= it.a.createdAt);
      o.tone = o.op === 'Scan' || !o.complete ? 'bad' : (!o.ordered || o.waste > 0) ? 'warn' : 'good';
    });
    opts.sort((x, y) => (RANK[x.tone] - RANK[y.tone]) || (OPR[x.op] - OPR[y.op]) || (x.read.length - y.read.length));
    return opts[0];
  }
  /** Rough read cost per request once the table holds a million items (0.4 KB items, eventually consistent reads). */
  function costOf(pl) {
    let n = pl.read.length;
    if (pl.op === 'Scan') n = SCALE; else if (pl.constPk && pl.pool.length) n = Math.round(pl.read.length / pl.pool.length * SCALE);
    return { n, rcu: pl.op === 'GetItem' ? 0.5 : Math.max(0.5, Math.ceil(n * ITEM_KB / 4) * 0.5) };
  }
  // Conditional writes: DynamoDB applies writes to one item one at a time, checking the condition against the current value.
  function updateAttempts(item, useCond) { if (useCond && !(item.attempts < 5)) return { ok: false }; item.attempts++; return { ok: true }; }
  function putItem(store, key, val, useCond) { if (useCond && store[key] != null) return { ok: false }; const prev = store[key]; store[key] = val; return { ok: true, overwrote: prev }; }

  // ======================= the lab =======================
  KS.labs.register({
    id: 'dynamo-lab',
    title: 'DynamoDB Key Designer',
    emoji: '🗝️',
    blurb: 'Design the keys for a real app, run its access patterns, and see which ones need a Scan. Then race two writes and outwait TTL.',
    tags: ['dynamodb', 'nosql', 'aws', 'single-table design', 'gsi', 'access patterns', 'conditional writes', 'ttl'],
    goals: [
      { id: 'hot', text: 'Spot the **hot partition** warning, then change the keys so it goes away' },
      { id: 'gsi', text: 'Add a **GSI** and serve "get user by email" or "orders by status" with it' },
      { id: 'patterns', text: 'Light up **every** access pattern green: no Scans, no wasted reads' },
      { id: 'condition', text: 'Let two requests **race** and break something, then stop it with a **condition expression**' },
      { id: 'ttl', text: 'Fast-forward time and **read an expired item** that TTL has not deleted yet' }
    ],
    help: `DynamoDB only finds items quickly by their **key**. Every item has a **partition key** (pk: which bucket it lives in) and a **sort key** (sk: its order inside the bucket). You write key **templates** such as \`USER#{id}\`; the table below fills with Juniper Health's users, orders, challenges and rate-limit records built from them.

Each **access pattern** is a question the app asks. If you can build the pk from what you know, it is a **GetItem** (exact pk + sk) or a **Query** (one partition, optionally \`begins_with(sk, …)\`). If not, it is a **Scan**: read the whole table. A **GSI** (global secondary index) is a second copy of the items keyed differently, e.g. by email. Items with blank GSI keys are left out of it.

A **hot partition** is one key that takes all the traffic; each partition has a throughput limit. **Conditional writes** make DynamoDB check a rule as it writes. **TTL** deletes expired items, but lazily, so your code must still check \`expires_at\`. Costs are rough, in read capacity units (RCU).`,

    _model: { fill, prefixOf, build, hotSpots, plan, costOf, newDesign, updateAttempts, putItem, PATTERNS },

    mount(root, api) {
      const ui = api.ui;
      const style = h('style', { text: '.dyn-field{display:flex;gap:6px;align-items:flex-end}.dyn-field>.lab-input{flex:1;min-width:0}.dyn-field>.lab-select select{max-width:6.5em}.dyn-card{border:1px solid var(--line);border-radius:12px;padding:10px;background:var(--panel-2)}.dyn-card h5{margin:0 0 6px}.dyn-pat td{vertical-align:top}' });
      document.head.appendChild(style); api.onCleanup(() => style.remove());
      const log = ui.log(60);
      let design = newDesign(), gsiOn = false, B, hot, plans, sel = null, view = 'table', sawHot = false, busy = false, pend = null, prev = null;
      const fmt = KS.fmtNum, rcuText = r => r < 1 ? '0.5' : fmt(r);

      // ---------- design tab ----------
      const fieldEls = {}, gsiEls = [];
      const LABELS = { pk: 'Partition key (pk)', sk: 'Sort key (sk)', gpk: 'GSI1 partition key', gsk: 'GSI1 sort key' };
      function field(t, k) {
        const inp = ui.input(LABELS[k], design[t][k], v => { design[t][k] = v; update(); }, { maxlength: '40', placeholder: k[0] === 'g' ? '(blank = not in GSI)' : '' });
        const sugg = SUGGEST[t][KEYS.indexOf(k)];
        const opts = [['__', 'pick…']].concat(sugg.map(s => [s, s]), k[0] === 'g' ? [['', '(blank)']] : []);
        const pick = ui.select(null, opts, '__', v => { if (v === '__') return; design[t][k] = v; inp.set(v); pick.set('__'); update(); });
        pick.querySelector('select').setAttribute('aria-label', 'Suggestions for ' + ENT[t].label + ' ' + LABELS[k]);
        const el = h('div.dyn-field', inp, sugg.length ? pick : null);
        (fieldEls[t] = fieldEls[t] || {})[k] = inp; if (k[0] === 'g') gsiEls.push(el);
        return el;
      }
      const cards = TYPES.map(t => h('div.dyn-card', h('h5', ENT[t].icon + ' ' + ENT[t].label), h('div.muted.small', 'Fields: ' + ENT[t].fields.map(f => '{' + f + '}').join(' ')), h('div.lab-stack', KEYS.map(k => field(t, k)))));
      const gsiTog = ui.toggle('Add a GSI (GSI1)', false, v => { gsiOn = v; log.add(v ? 'GSI1 added: a second copy of the table, keyed by **gsi1pk / gsi1sk**. Fill in those templates for the item types that need another way in.' : 'GSI1 removed.', 'info'); update(); });
      const resetBtn = ui.btn('↺ Start again', () => { design = newDesign(); TYPES.forEach(t => KEYS.forEach(k => fieldEls[t][k].set(design[t][k]))); gsiOn = false; gsiTog.set(false); sel = null; log.add('— Back to the starting design —', 'info'); update(); }, 'ghost');
      const issuesHost = h('div.lab-stack'), patHost = h('div'), detailHost = h('div.lab-stack'), tableHost = h('div.lab-stack');
      const runBtn = ui.btn('▶ Run every pattern', () => runAll(), 'primary');
      const scoreStat = ui.stat('patterns served efficiently', '–'), viewSeg = ui.seg([['table', 'Table'], ['gsi', 'GSI1']], 'table', v => { view = v; renderTable(); });
      const designPane = h('div.lab-stack',
        ui.panel('1 · Design the keys', ui.row(gsiTog, resetBtn), h('p.muted.small', 'Type a template or pick one. {field} is replaced by each item\'s value.'), h('div.lab-grid2.even', cards), issuesHost),
        ui.panel('2 · Access patterns', ui.row(runBtn, ui.stats(scoreStat)), patHost, detailHost),
        ui.panel('3 · The table', ui.row(viewSeg), tableHost));

      function update() {
        B = build(design, gsiOn); hot = hotSpots(design, gsiOn, B); plans = PATTERNS.map(p => plan(p, design, gsiOn, B));
        gsiEls.forEach(el => { el.style.display = gsiOn ? '' : 'none'; });
        if (hot.length) sawHot = true;
        renderIssues(); renderPatterns(); renderDetail(); renderTable();
        if (sawHot && !hot.length && !B.issues.length && !B.lostN) api.goal('hot');
        if (plans.some((pl, i) => pl.ix === 'gsi' && pl.tone === 'good' && (PATTERNS[i].id === 'user-email' || PATTERNS[i].id === 'status'))) api.goal('gsi');
        if (plans.every(pl => pl.tone === 'good')) api.goal('patterns');
        if (pend) pend(); pend = api.after(700, report);
      }
      /** Narrate what changed once typing settles. */
      function report() {
        const now = { tones: plans.map(p => p.tone), hot: hot.length, lost: B.lostN };
        if (prev) {
          plans.forEach((pl, i) => { if (pl.tone !== prev.tones[i]) log.add(narrate(i), pl.tone); });
          if (now.hot && !prev.hot) log.add('🔥 **Hot partition:** ' + hot[0].text + '. At real scale every write lands on one partition (roughly 1,000 writes/s each).', 'bad');
          if (!now.hot && prev.hot) log.add('Hot partition gone: the items now spread across many partition keys.', 'good');
          if (now.lost > prev.lost) log.add('⚠️ ' + now.lost + ' item(s) were **overwritten**: two items got the same pk + sk, and a put replaces whatever is there.', 'warn');
        }
        prev = now;
      }
      function opText(pl, p) {
        const k = pl.ix === 'gsi' ? ['gsi1pk', 'gsi1sk'] : ['pk', 'sk'], q = v => '"' + v + '"';
        if (pl.op === 'Scan') return 'Scan(filter: ' + Object.keys(p.known).map(f => f + ' = ' + q(p.known[f])).join(', ') + ')';
        if (pl.op === 'GetItem') return 'GetItem(pk = ' + q(pl.pkv) + ', sk = ' + q(pl.sk.prefix) + ')';
        const skc = pl.sk.exact ? ', ' + k[1] + ' = ' + q(pl.sk.prefix) : pl.sk.prefix ? ', begins_with(' + k[1] + ', ' + q(pl.sk.prefix) + ')' : '';
        return 'Query(' + (pl.ix === 'gsi' ? 'GSI1: ' : '') + k[0] + ' = ' + q(pl.pkv) + skc + (p.newest ? ', newest first' : '') + ')' + (pl.waste ? ' + filter' : '');
      }
      function why(pl, p) {
        if (pl.op === 'Scan') return 'No key can be built from just ' + Object.keys(p.known).map(f => '{' + f + '}').join(' + ') + ', so DynamoDB reads **every item** and throws most away. ' + p.hint;
        if (!pl.complete) return 'Only **' + pl.got.length + ' of ' + pl.truth + '** items came back: ' + (B.lostN ? 'some were overwritten because they got the same pk + sk. Put something unique, like `{createdAt}` or `{orderId}`, in the sort key.' : 'some items could not be written (see the problems above).');
        if (!pl.ordered) return 'Right items, **wrong order**: the sort key does not sort by date, so the code would have to sort in memory (impossible once you page through results). Put `{createdAt}` in the sort key.';
        if (pl.waste) return 'It read **' + pl.waste + ' extra item(s)** from the partition and filtered them out, and you pay for every item read. Give the sort key a prefix (like `ORDER#`) so `begins_with` skips the other item types.';
        return 'Served straight from the key: every item read is an item returned.';
      }
      const CHIP = { good: '✓ ', warn: '△ ', bad: '✗ ' };
      const narrate = i => { const pl = plans[i]; return '**' + PATTERNS[i].text + '** → ' + CHIP[pl.tone] + pl.op + ': read ' + pl.read.length + ', returned ' + pl.got.length + (pl.tone === 'good' ? '.' : '. ' + why(pl, PATTERNS[i])); };

      function renderIssues() {
        KS.clear(issuesHost);
        B.issues.forEach(t => issuesHost.appendChild(ui.note('⚠️ ' + t, 'warn')));
        if (B.lostN) issuesHost.appendChild(ui.note('⚠️ **' + B.lostN + ' item(s) overwritten**: ' + Object.keys(B.lost).map(t => B.lost[t] + ' ' + ENT[t].label.toLowerCase()).join(', ') + ' got the same pk + sk as another item.', 'warn'));
        if (hot.length) issuesHost.appendChild(ui.note('🔥 **Hot partition:** ' + hot.map(x => x.text).join('; ') + '. However big the table grows, all that traffic hits **one partition**, and each partition has a limit (about 3,000 reads and 1,000 writes a second). Put an id in the key so items spread out.', 'bad'));
      }
      function renderPatterns() {
        KS.clear(patHost);
        scoreStat.set(plans.filter(p => p.tone === 'good').length + ' / ' + plans.length, plans.every(p => p.tone === 'good') ? 'good' : '');
        patHost.appendChild(h('div.lab-table-wrap', h('table.lab-table', h('thead', h('tr', h('th', 'Access pattern'), h('th', 'Read → returned'), h('th', ''))),
          h('tbody', PATTERNS.map((p, i) => { const pl = plans[i];
            return h('tr.dyn-pat', { class: sel === i ? 'hl' : null },
              h('td', h('div', h('span.lab-chip.tn-' + pl.tone, CHIP[pl.tone] + pl.op), ' ', h('b', p.text))),
              h('td.lab-mono', pl.read.length + ' → ' + pl.got.length),
              h('td', h('button.btn.sm', { type: 'button', 'aria-label': 'Show how "' + p.text + '" runs', onclick: () => { select(i); log.add(narrate(i), pl.tone); } }, 'Show')));
          })))));
      }
      function select(i) { sel = i; if (plans[i].ix === 'gsi') { view = 'gsi'; viewSeg.set('gsi'); } else if (view === 'gsi') { view = 'table'; viewSeg.set('table'); } renderPatterns(); renderDetail(); renderTable(); }
      function renderDetail() {
        KS.clear(detailHost);
        if (sel == null) { detailHost.appendChild(h('p.muted.small', 'Tap Show on a pattern to see the request it needs and which items it reads.')); return; }
        const p = PATTERNS[sel], pl = plans[sel], c = costOf(pl), m = ui.meter('Rough cost per request at 1 million items');
        m.set(Math.log10(1 + c.rcu) / Math.log10(1 + SCALE * ITEM_KB / 8), '≈ ' + rcuText(c.rcu) + ' RCU (reads ≈ ' + fmt(c.n) + ' items)', pl.tone);
        detailHost.appendChild(h('div.lab-mono', { style: { overflowWrap: 'anywhere' } }, opText(pl, p)));
        detailHost.appendChild(m.el);
        detailHost.appendChild(ui.note(why(pl, p) + (pl.constPk && pl.op !== 'Scan' ? ' The partition key has no id in it, so this partition (and this cost) grows with the whole table.' : ''), pl.tone));
      }
      function renderTable() {
        KS.clear(tableHost);
        const isG = view === 'gsi';
        if (isG && !gsiOn) { tableHost.appendChild(ui.note('No GSI yet. Switch on **Add a GSI** in step 1.', 'info')); return; }
        const pool = isG ? B.gsiItems : B.items, kp = isG ? 'gpk' : 'pk', ks = isG ? 'gsk' : 'sk';
        const pl = sel != null && plans[sel].ix === (isG ? 'gsi' : 'table') ? plans[sel] : null;
        const readS = new Set(pl ? pl.read : []), gotS = new Set(pl ? pl.got : []);
        const counts = {}; pool.forEach(i => { counts[i[kp]] = (counts[i[kp]] || 0) + 1; });
        const hotKeys = hot.filter(x => x.where === (isG ? 'gsi' : 'table')).map(x => x.key);
        tableHost.appendChild(h('div.muted.small', pool.length + ' items in ' + Object.keys(counts).length + ' partition(s)' + (pl ? ' · highlighted = read, green = returned' : '') + ':'));
        tableHost.appendChild(h('div.lab-row', Object.keys(counts).sort().map(k => h('span.lab-chip' + (hotKeys.indexOf(k) >= 0 ? '.tn-bad' : ''), k + ' × ' + counts[k]))));
        if (!pool.length) { tableHost.appendChild(h('p.muted.small', isG ? 'Nothing in the GSI: fill in both GSI1 templates for an item type.' : 'No items could be written.')); return; }
        const rows = pool.slice().sort((x, y) => cmp(x[kp], y[kp]) || cmp(x[ks], y[ks]));
        tableHost.appendChild(h('div.lab-table-wrap', h('table.lab-table', h('thead', h('tr', [isG ? 'gsi1pk' : 'pk', isG ? 'gsi1sk' : 'sk', 'type', 'other attributes'].map(t => h('th', t)))),
          h('tbody', rows.map(i => h('tr', { class: gotS.has(i) ? 'good' : readS.has(i) ? 'hl' : pl ? 'dim' : null },
            h('td.lab-mono', i[kp]), h('td.lab-mono', i[ks]), h('td', i.type), h('td.small', Object.keys(i.a).map(k => k + '=' + i.a[k]).join(' · '))))))));
      }
      async function runAll() {
        if (busy) return; busy = true; runBtn.disabled = true;
        log.add('▶ Running all ' + PATTERNS.length + ' access patterns against your design…', 'info');
        for (let i = 0; i < PATTERNS.length; i++) {
          select(i); log.add(narrate(i), plans[i].tone);
          await api.sleep(900); if (!api.alive()) return;
        }
        const g = plans.filter(p => p.tone === 'good').length;
        log.add(g === plans.length ? '🎉 Every pattern is a GetItem or a tight Query. That is a DynamoDB design that will still be fast at a billion items.' : g + ' of ' + plans.length + ' patterns are efficient. Tap **Show** on a red or amber one for a hint.', g === plans.length ? 'good' : 'warn');
        busy = false; runBtn.disabled = false;
      }

      // ---------- conditional writes tab ----------
      const cs = { scen: 'attempts', cond: false, sawBug: false };
      const nA = ui.node('Request A', '🧑', { sub: 'idle' }), nDb = ui.node('DynamoDB item', '🗄️', { sub: '' }), nB = ui.node('Request B', '🧑', { sub: 'idle' });
      const stage = ui.stage(); stage.el.appendChild(ui.cols([nA], [nDb], [nB])); stage.wire(nA, nDb); stage.wire(nDb, nB);
      api.onCleanup(() => stage.destroy());
      const codeHost = h('div'), outHost = h('div');
      const CODE = {
        attempts0: '// read, check in code, write back: two separate steps\nch, _ := getChallenge(ctx, id)        // GetItem\nif ch.Attempts >= 5 {\n    return ErrTooManyAttempts\n}\nch.Attempts++\nputChallenge(ctx, ch)                 // PutItem\nreturn checkCode(ch, guess)',
        attempts1: '_, err := db.UpdateItem(ctx, &dynamodb.UpdateItemInput{\n    TableName:           aws.String("juniper"),\n    Key:                 key("CHALLENGE#"+id, "CHALLENGE"),\n    UpdateExpression:    aws.String("SET attempts = attempts + :one"),\n    ConditionExpression: aws.String("attempts < :max"),\n    ExpressionAttributeValues: vals(":one", 1, ":max", 5),\n})\nvar ccf *types.ConditionalCheckFailedException\nif errors.As(err, &ccf) {\n    return ErrTooManyAttempts\n}',
        create0: '// sign-up: claim the email so no one else can use it\n_, err := db.PutItem(ctx, &dynamodb.PutItemInput{\n    TableName: aws.String("juniper"),\n    Item:      item("EMAIL#"+email, "EMAIL", "userId", newID),\n})',
        create1: '_, err := db.PutItem(ctx, &dynamodb.PutItemInput{\n    TableName:           aws.String("juniper"),\n    Item:                item("EMAIL#"+email, "EMAIL", "userId", newID),\n    ConditionExpression: aws.String("attribute_not_exists(pk)"),\n})\nvar ccf *types.ConditionalCheckFailedException\nif errors.As(err, &ccf) {\n    return ErrEmailTaken // 409\n}'
      };
      function renderCond() {
        KS.clear(codeHost); codeHost.appendChild(ui.code(CODE[cs.scen + (cs.cond ? 1 : 0)], 'go'));
        [nA, nB].forEach(n => { n.setState(''); n.setSub('idle'); }); nDb.setState('');
        nDb.setSub(cs.scen === 'attempts' ? 'CHALLENGE#ch-9k2 · attempts = 4' : 'EMAIL#ana@jh.io · (none)');
        KS.clear(outHost); outHost.appendChild(h('p.muted.small', cs.scen === 'attempts' ? 'The challenge has had 4 wrong guesses: only 1 more is allowed. Two guesses arrive at the same moment.' : 'Ana double-taps "Sign up": two requests try to claim ana@jh.io at the same moment.'));
      }
      const scenSeg = ui.seg([['attempts', 'Count guesses (max 5)'], ['create', 'Claim an email once']], 'attempts', v => { cs.scen = v; renderCond(); });
      const condTog = ui.toggle('Use a condition expression', false, v => { cs.cond = v; renderCond(); });
      const fireBtn = ui.btn('⚡ Fire both requests', () => race(), 'primary');
      async function race() {
        if (busy) return; busy = true; fireBtn.disabled = true; renderCond(); KS.clear(outHost);
        const send = (a, b, label, tone) => stage.send(a, b, { label, tone, ms: 650 });
        const step = async ms => { await api.sleep(ms); return api.alive(); };
        let bad = false, ccfe = false;
        if (cs.scen === 'attempts') {
          const item = { attempts: 4 }; let checked = 0;
          if (!cs.cond) {
            nA.setSub('GetItem'); nB.setSub('GetItem');
            await Promise.all([send(nA, nDb, 'GetItem'), send(nB, nDb, 'GetItem')]); if (!api.alive()) return;
            const seenA = item.attempts, seenB = item.attempts;
            await Promise.all([send(nDb, nA, 'attempts=' + seenA), send(nDb, nB, 'attempts=' + seenB)]); if (!api.alive()) return;
            log.add('Both requests read **attempts = 4**. Each checks "4 < 5? yes" in Go code, so both go ahead and check their guess.', 'warn');
            nA.setSub('4 < 5 ✓ guess checked'); nB.setSub('4 < 5 ✓ guess checked'); checked = 2; if (!(await step(500))) return;
            item.attempts = seenA + 1; await send(nA, nDb, 'PutItem 5', 'warn'); if (!api.alive()) return;
            item.attempts = seenB + 1; await send(nB, nDb, 'PutItem 5', 'warn'); if (!api.alive()) return;
            nDb.setSub('attempts = ' + item.attempts); nDb.pulse('bad'); nDb.setState('down');
            log.add('✗ **Lost update.** Both wrote attempts = 5, so the counter says 5, but **6 guesses** were checked. Run this in a loop and an attacker gets far more than 5 tries at a 6-digit code.', 'bad'); bad = true;
          } else {
            nA.setSub('UpdateItem'); nB.setSub('UpdateItem');
            await Promise.all([send(nA, nDb, 'UpdateItem'), send(nB, nDb, 'UpdateItem', null)]); if (!api.alive()) return;
            const ra = updateAttempts(item, true); nDb.setSub('attempts = ' + item.attempts); nDb.pulse('good');
            log.add('DynamoDB applies writes to one item **one at a time**. A first: is attempts (4) < 5? **yes** → attempts = 5.', 'good');
            await send(nDb, nA, ra.ok ? 'OK' : 'CCFE', ra.ok ? 'good' : 'bad'); if (!api.alive()) return;
            nA.setSub('allowed: guess checked'); nA.setState('ok'); checked = 1;
            const rb = updateAttempts(item, true);
            await send(nDb, nB, rb.ok ? 'OK' : 'ConditionalCheckFailed', rb.ok ? 'good' : 'bad'); if (!api.alive()) return;
            nB.setSub('429 too many attempts'); nB.setState('down'); nB.pulse('bad'); ccfe = !rb.ok;
            log.add('B: is attempts (5) < 5? **no** → **ConditionalCheckFailedException**. Nothing was written; the Go handler catches it with errors.As and refuses the guess. Exactly 5 guesses, ever.', 'good');
          }
          outHost.appendChild(ui.kv([['guesses checked', checked + ' (1 was allowed)'], ['attempts stored', String(item.attempts)]]));
        } else {
          const store = {}; let r1, r2;
          nA.setSub('PutItem userId=u-201'); nB.setSub('PutItem userId=u-202');
          await Promise.all([send(nA, nDb, 'PutItem'), send(nB, nDb, 'PutItem')]); if (!api.alive()) return;
          r1 = putItem(store, 'EMAIL#ana@jh.io', 'u-201', cs.cond); nDb.setSub('EMAIL#ana@jh.io → ' + store['EMAIL#ana@jh.io']);
          await send(nDb, nA, 'OK', 'good'); if (!api.alive()) return; nA.setState('ok'); nA.setSub('201 created u-201');
          log.add('A arrives first: no item yet, so u-201 claims **ana@jh.io**.', 'info');
          r2 = putItem(store, 'EMAIL#ana@jh.io', 'u-202', cs.cond); nDb.setSub('EMAIL#ana@jh.io → ' + store['EMAIL#ana@jh.io']);
          await send(nDb, nB, r2.ok ? 'OK' : 'ConditionalCheckFailed', r2.ok ? 'warn' : 'bad'); if (!api.alive()) return;
          if (r2.ok) {
            nB.setState('ok'); nB.setSub('201 created u-202'); nDb.setState('down'); nDb.pulse('bad');
            log.add('✗ B\'s PutItem **silently replaced** A\'s item (a put overwrites by default). Two accounts were created, but the email now points only to u-202, and ' + r2.overwrote + ' is orphaned: Ana can never sign in to it.', 'bad'); bad = true;
          } else {
            nB.setState('down'); nB.setSub('409 email taken'); nB.pulse('bad'); ccfe = true;
            log.add('B: `attribute_not_exists(pk)` is **false** (A\'s item is there) → **ConditionalCheckFailedException**. Nothing overwritten; the handler returns 409.', 'good');
          }
          outHost.appendChild(ui.kv([['accounts created', r2.ok ? '2 (u-201, u-202)' : '1 (u-201)'], ['ana@jh.io points to', store['EMAIL#ana@jh.io'] + (r1.ok && r2.ok ? ' (u-201 lost)' : '')]]));
        }
        if (bad) { cs.sawBug = true; log.add('Now switch on **Use a condition expression** and fire again.', 'info'); }
        if (ccfe) { if (cs.sawBug) api.goal('condition'); else log.add('That is the safe version. Switch the condition **off** to see what it prevents.', 'info'); }
        busy = false; fireBtn.disabled = false;
      }
      const condPane = h('div.lab-stack', ui.panel('Two writes at once', ui.row(scenSeg), ui.row(condTog, fireBtn), stage.el, outHost), ui.panel('The Go code', codeHost));
      renderCond();

      // ---------- TTL tab ----------
      const T0 = 1781000000;
      const ts = { now: T0, check: false, items: [] };
      const TTL_ITEMS = [['RATE#ben@jh.io', 'rate-limit window', 1], ['CHALLENGE#ch-9k2', 'Ana\'s sign-in code', 5], ['CHALLENGE#ch-4m7', 'Ben\'s sign-in code', 15], ['RATE#ana@jh.io', 'rate-limit window', 60]];
      function resetTtl() { ts.now = T0; ts.items = TTL_ITEMS.map(x => ({ key: x[0], what: x[1], exp: T0 + x[2] * 60, lag: (10 + Math.floor(Math.random() * 170)) * 60, deleted: false })); }
      const ago = s => { const m = Math.round(Math.abs(s) / 60); const t = m >= 90 ? Math.round(m / 60) + ' h' : m + ' min'; return s >= 0 ? 'in ' + t : t + ' ago'; };
      const clock = s => { const m = Math.round((s - T0) / 60) + 12 * 60; return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
      const clockStat = ui.stat('time now', '12:00'), ttlHost = h('div');
      function advance(min) {
        ts.now += min * 60; log.add('⏩ Clock moved forward ' + (min >= 60 ? min / 60 + ' h' : min + ' min') + ' to **' + clock(ts.now) + '**.', 'dim');
        ts.items.forEach(it => { if (!it.deleted && ts.now >= it.exp + it.lag) { it.deleted = true; log.add('🧹 TTL sweeper finally deleted `' + it.key + '`, **' + Math.round(it.lag / 60) + ' min after** it expired. (AWS only promises "usually within a few days".)', 'info'); } });
        renderTtl();
      }
      function getItem(it) {
        if (it.deleted) { log.add('GetItem `' + it.key + '` → **not found**. TTL has deleted it.', 'dim'); return; }
        if (ts.now < it.exp) { log.add('GetItem `' + it.key + '` → returned; expires_at is ' + ago(it.exp - ts.now) + ', so it is still valid. ✓', 'good'); return; }
        log.add('GetItem `' + it.key + '` → **returned!** It expired ' + ago(it.exp - ts.now) + ', but TTL deletion is lazy, so the item is still in the table.', 'warn');
        log.add(ts.check ? '✓ Your handler compared expires_at with now and **rejected** it: "code expired, request a new one".' : '✗ Your handler did not check expires_at, so it **accepted an expired item** (' + it.what + '). Switch on the check.', ts.check ? 'good' : 'bad');
        api.goal('ttl');
      }
      function renderTtl() {
        clockStat.set(clock(ts.now)); KS.clear(ttlHost);
        ttlHost.appendChild(h('div.lab-table-wrap', h('table.lab-table', h('thead', h('tr', ['item', 'expires_at', 'state', ''].map(t => h('th', t)))),
          h('tbody', ts.items.map(it => { const expd = ts.now >= it.exp, st = it.deleted ? ['deleted by TTL', ''] : expd ? ['expired, still here', 'warn'] : ['live', 'good'];
            return h('tr', { class: it.deleted ? 'dim' : null }, h('td', h('div.lab-mono', it.key), h('div.muted.small', it.what)),
              h('td', h('div.lab-mono', String(it.exp)), h('div.muted.small', ago(it.exp - ts.now))), h('td', h('span.lab-chip' + (st[1] ? '.tn-' + st[1] : ''), st[0])),
              h('td', h('button.btn.sm', { type: 'button', 'aria-label': 'GetItem ' + it.key, onclick: () => getItem(it) }, 'GetItem')));
          })))));
      }
      const ttlPane = h('div.lab-stack',
        ui.panel('Items with expires_at (epoch seconds)', ui.row(ui.stats(clockStat)), ui.row(ui.btn('+1 min', () => advance(1), 'sm'), ui.btn('+10 min', () => advance(10), 'sm'), ui.btn('+1 hour', () => advance(60), 'sm'), ui.btn('+6 hours', () => advance(360), 'sm'), ui.btn('↺ Reset clock', () => { resetTtl(); log.add('Clock reset to 12:00; deletion delays re-rolled.', 'dim'); renderTtl(); }, 'ghost')),
          ui.toggle('My Go handler checks expires_at', false, v => { ts.check = v; }), ttlHost),
        ui.panel('The check your code still needs', ui.code('if ch.ExpiresAt <= time.Now().Unix() {\n    return ErrCodeExpired // TTL may not have deleted it yet\n}\n// Queries: add FilterExpression "expires_at > :now"', 'go')));
      resetTtl(); renderTtl();

      // ---------- assemble ----------
      const tabs = ui.tabs([['design', '🗝️ Key design', host => host.appendChild(designPane)], ['cond', '⚔️ Conditional writes', host => host.appendChild(condPane)], ['ttl', '⏳ TTL', host => host.appendChild(ttlPane)]]);
      root.appendChild(tabs.el);
      root.appendChild(ui.panel('What just happened', log.el));
      log.add('Juniper Health\'s table is half designed. Look at the **red** patterns and the 🔥 warning, then change the key templates.', 'info');
      update(); report();
    }
  });
})();
