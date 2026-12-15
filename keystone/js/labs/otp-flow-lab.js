/* Lab: otp-flow-lab — a passwordless email-code sign-in service: validation, resend limits, expiry, attempt limits and hashed storage. */
(function () {
  'use strict';

  // ---------- pure model (explicit clock in ms, no DOM) ----------
  const RESEND_MS = 30000, TTL_MS = 15 * 60000, MAX_ATTEMPTS = 5;
  const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
  function validEmail(raw) {
    const e = String(raw == null ? '' : raw).trim().toLowerCase();
    if (!e) return { error: 'email is required' };
    if (e.length > 254 || !EMAIL_RE.test(e)) return { error: 'email must look like name@example.com' };
    return { email: e };
  }
  function res(status, body, headers) { return { status: status, body: body, headers: headers || {} }; }
  /** Request a code. Mutates db. hashFn is already-computed (sync) so this stays pure. */
  function requestCode(db, rawEmail, now, code, hash, plain) {
    const v = validEmail(rawEmail);
    if (v.error) return res(400, { error: 'invalid_email', message: v.error });
    const rl = db.limits[v.email];
    if (rl && now - rl.last < RESEND_MS) { const wait = Math.ceil((rl.last + RESEND_MS - now) / 1000); return res(429, { error: 'too_many_requests', message: 'wait before asking for another code' }, { 'Retry-After': String(wait) }); }
    db.limits[v.email] = { last: now, sends: (rl ? rl.sends : 0) + 1 };
    const row = { id: 'ch_' + (db.next++), email: v.email, stored: plain ? code : hash, plain: !!plain, attempts: 0, expires: now + TTL_MS, created: now, used: null };
    db.rows.push(row);
    return res(202, { challenge_id: row.id, expires_in: TTL_MS / 1000 });
  }
  /** Pre-checks shared by single and concurrent verifies. Returns a response to send, or null to carry on. */
  function precheck(row, code, now) {
    if (!/^\d{6}$/.test(String(code))) return res(400, { error: 'invalid_code_format', message: 'code must be 6 digits' });
    if (!row) return res(401, { error: 'invalid_code' });
    if (row.used) return res(401, { error: 'code_already_used' });
    if (now >= row.expires) return res(401, { error: 'code_expired', message: 'ask for a new code' });
    return null;
  }
  function matches(row, code, hash) { return row.plain ? row.stored === code : row.stored === hash; }
  /** One verify: conditional increment (UPDATE … SET attempts = attempts + 1 WHERE id = ? AND attempts < 5), then compare. */
  function verify(db, id, code, hash, now) {
    const row = db.rows.find(r => r.id === id); const pre = precheck(row, code, now); if (pre) return pre;
    if (row.attempts >= MAX_ATTEMPTS) return res(429, { error: 'too_many_attempts', message: 'request a new code' });
    row.attempts++;
    if (!matches(row, code, hash)) return res(401, { error: 'invalid_code', attempts_left: MAX_ATTEMPTS - row.attempts });
    row.used = now;
    return res(200, { session_token: 'sess_' + Math.random().toString(36).slice(2, 12) });
  }
  /** N verifies that arrive at the same instant. atomic=false models "SELECT attempts, check in Go, UPDATE attempts = read + 1". */
  function verifyBurst(row, guesses, now, atomic) {
    const out = []; const read = row.attempts; let checked = 0;
    guesses.forEach(g => {
      const pre = precheck(row, g.code, now); if (pre) { out.push(pre); return; }
      if (atomic) { if (row.attempts >= MAX_ATTEMPTS) { out.push(res(429, { error: 'too_many_attempts' })); return; } row.attempts++; }
      else if (read >= MAX_ATTEMPTS) { out.push(res(429, { error: 'too_many_attempts' })); return; }
      checked++;
      if (matches(row, g.code, g.hash)) { row.used = now; out.push(res(200, { session_token: 'sess_race' })); } else out.push(res(401, { error: 'invalid_code' }));
    });
    if (!atomic && checked) row.attempts = read + 1;   // every request wrote back "what I read + 1": a lost update
    return { out: out, checked: checked };
  }
  /* model:end */

  const HAS = !!(typeof crypto !== 'undefined' && crypto && crypto.subtle);
  const REASON = { 200: 'OK', 202: 'Accepted', 400: 'Bad Request', 401: 'Unauthorized', 429: 'Too Many Requests' };
  const pad = n => (n < 10 ? '0' : '') + n;
  const hms = ms => { const d = new Date(ms); return pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + ':' + pad(d.getUTCSeconds()); };
  const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + pad(s % 60); };
  function randCode() { const a = new Uint32Array(1); (typeof crypto !== 'undefined' && crypto.getRandomValues) ? crypto.getRandomValues(a) : (a[0] = Math.floor(Math.random() * 4294967296)); return String(a[0] % 1000000).padStart(6, '0'); }
  function fnv(str) { let h1 = 0x811c9dc5, out = ''; for (let k = 0; k < 4; k++) { for (let i = 0; i < str.length; i++) { h1 ^= str.charCodeAt(i) + k; h1 = Math.imul(h1, 16777619) >>> 0; } out += h1.toString(16).padStart(8, '0'); } return out; }

  KS.labs.register({
    id: 'otp-flow-lab',
    title: 'Sign-in Code Simulator',
    emoji: '📬',
    blurb: 'Run a passwordless sign-in service: send codes, read the inbox, fast-forward the clock and try to break the rules the ticket asked for.',
    tags: ['otp', 'one-time code', 'passwordless', 'auth', 'rate limit', '429', 'hashing', 'race condition', 'api'],
    goals: [
      { id: 'happy', text: 'Request a code, copy it from the inbox and **sign in**' },
      { id: 'ratelimit', text: 'Ask for another code too soon and get a **429** with Retry-After' },
      { id: 'expired', text: 'Fast-forward past 15 minutes and try an **expired** code' },
      { id: 'lockout', text: 'Use up all **5 attempts** and get locked out' },
      { id: 'hash', text: 'Turn on **plain-text storage**, steal a code as the attacker, then see why a **hash** stops them' }
    ],
    help: `You are looking at a tiny sign-in service, the kind a ticket like "sign in with a one-time email code" asks for.

- **Phone**: the app. It calls \`POST /v1/auth/code\` with an email, then \`POST /v1/auth/verify\` with the challenge id and the code.
- **Inbox**: the emails the service sent.
- **HTTP**: the exact request and response of the latest call.
- **Storage**: the database. One **challenge** row per code sent (only a hash of the code, attempts so far, expiry), plus a **rate-limit** row per email.
- **Clock**: simulated time. Fast-forward to test expiry without waiting 15 minutes.

The rules: invalid email → **400**; another code within 30 s → **429** with **Retry-After**; a code older than 15 minutes → **401 code_expired**; after 5 tries → **429 too_many_attempts**. Attempts are counted with a **conditional UPDATE** so parallel guesses cannot sneak past. Codes are stored as an HMAC-SHA-256 hash keyed with a server secret, so a leaked table is useless.`,

    mount(root, api) {
      const ui = api.ui, h = api.h;
      const db = { rows: [], limits: {}, next: 1 };
      const st = { now: Date.UTC(2026, 2, 3, 9, 0, 0), screen: 'email', email: 'alex@example.com', code: '', chId: null, plain: false, atomic: true, busy: false, stolePlain: false, sawHashed: false, attacker: false };
      const inbox = [];
      let keyP = null; const pepper = new Uint8Array(32); if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(pepper);
      async function hashCode(id, code) {
        if (!HAS) return fnv('pepper:' + id + ':' + code);
        if (!keyP) keyP = crypto.subtle.importKey('raw', pepper, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
        const mac = new Uint8Array(await crypto.subtle.sign('HMAC', await keyP, new TextEncoder().encode(id + ':' + code)));
        let s = ''; for (let i = 0; i < mac.length; i++) s += mac[i].toString(16).padStart(2, '0'); return s;
      }
      const log = ui.log(60);
      const say = (t, tone) => log.add('`' + hms(st.now) + '` ' + t, tone);

      // ---------- clock ----------
      const clockOut = h('div.lab-big', { style: { fontFamily: 'var(--mono)' } });
      const fwd = ms => { st.now += ms; say('⏩ Clock moved forward **' + (ms >= 60000 ? ms / 60000 + ' min' : ms / 1000 + ' s') + '**.', 'dim'); tick(); };
      root.appendChild(ui.panel('🕒 Simulated clock (UTC)', ui.row(clockOut, ui.btn('+10 s', () => fwd(10000), 'sm'), ui.btn('+30 s', () => fwd(30000), 'sm'), ui.btn('+15 min', () => fwd(TTL_MS), 'sm'))));
      if (!HAS) root.appendChild(ui.note('Web Crypto is not available on this page (it needs https or localhost), so the lab uses a simple **demo hash** instead of HMAC-SHA-256. Everything else works the same.', 'warn'));

      // ---------- phone ----------
      const phoneBody = h('div');
      const emailIn = ui.input('Email', st.email, v => { st.email = v; }, { type: 'email', inputmode: 'email' });
      const codeIn = ui.input('6-digit code', '', v => { st.code = v.replace(/\s+/g, ''); }, { inputmode: 'numeric', maxlength: '7', placeholder: '123456', autocomplete: 'one-time-code' });
      const resendHint = h('div.small.muted');
      function renderPhone() {
        KS.clear(phoneBody);
        if (st.screen === 'email') phoneBody.appendChild(h('div', h('p.small', 'Sign in to Juniper Health. No password needed.'), emailIn, ui.btn('📨 Send me a code', sendCode, 'primary')));
        else if (st.screen === 'code') phoneBody.appendChild(h('div', h('p.small', 'We emailed a code to ', h('b', validEmail(st.email).email || st.email), '.'), codeIn,
          ui.row(ui.btn('🔓 Sign in', () => verifyOne(st.code, 'phone'), 'primary'), ui.btn('🔁 Resend code', sendCode, 'ghost')), resendHint,
          ui.btn('Use a different email', () => { st.screen = 'email'; renderPhone(); }, 'sm')));
        else phoneBody.appendChild(h('div', h('div.lab-note.tn-good', '🎉 ', h('b', 'Signed in'), ' as ' + (validEmail(st.email).email || '') + '. The app now keeps the session token.'), ui.btn('Sign out', () => { st.screen = 'email'; st.code = ''; codeIn.set(''); renderPhone(); }, 'ghost')));
      }

      // ---------- inbox ----------
      const inboxBody = h('div');
      function renderInbox() {
        KS.clear(inboxBody);
        if (!inbox.length) { inboxBody.appendChild(h('p.muted.small', 'No emails yet.')); return; }
        inbox.slice().reverse().forEach(m => {
          const chip = h('span.lab-chip'); m.chip = chip;
          inboxBody.appendChild(h('div', { style: { border: '1px solid var(--line-2)', borderRadius: '10px', padding: '8px 10px', margin: '6px 0', background: 'var(--panel-2)' } },
            h('div.small.muted', 'To ' + m.to + ' · ' + hms(m.at)), h('div', 'Your Juniper Health sign-in code is ', h('b.lab-mono', m.code.slice(0, 3) + ' ' + m.code.slice(3)), '. It expires in 15 minutes.'),
            ui.row(chip, ui.btn('Copy into the phone', () => { st.code = m.code; codeIn.set(m.code); if (st.screen !== 'code') { st.screen = 'code'; renderPhone(); } }, 'sm'))));
        });
        tickInbox();
      }
      function tickInbox() { inbox.forEach(m => { if (!m.chip) return; const left = m.at + TTL_MS - st.now; m.chip.className = 'lab-chip tn-' + (left > 0 ? 'good' : 'bad'); m.chip.textContent = left > 0 ? 'valid for ' + mmss(left) : 'expired'; }); }

      // ---------- HTTP ----------
      const pre = { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', margin: '0', background: 'var(--code-bg)', border: '1px solid var(--code-line)', borderRadius: '12px', padding: '10px 12px', fontSize: '.78rem', minHeight: '3em' };
      const reqPre = h('pre.lab-mono', { style: pre }, '(nothing sent yet)'), resPre = h('pre.lab-mono', { style: pre }, '');
      function showHttp(path, body, r) {
        const b = JSON.stringify(body);
        reqPre.textContent = 'POST ' + path + ' HTTP/1.1\nHost: api.juniper-health.test\nContent-Type: application/json\n\n' + b;
        const rb = JSON.stringify(r.body, null, 2);
        resPre.textContent = 'HTTP/1.1 ' + r.status + ' ' + REASON[r.status] + Object.keys(r.headers).map(k => '\n' + k + ': ' + r.headers[k]).join('') + '\nContent-Type: application/json\n\n' + rb;
      }

      // ---------- storage ----------
      const tablesHost = h('div'), attackerHost = h('div');
      function renderTables() {
        KS.clear(tablesHost);
        const rows = db.rows.slice().reverse().map(r => {
          const exp = st.now >= r.expires, locked = r.attempts >= MAX_ATTEMPTS;
          return h('tr' + (r.used ? '.good' : exp || locked ? '.dim' : r.id === st.chId ? '.hl' : ''), h('td', r.id), h('td', r.email),
            h('td.lab-mono', r.plain ? h('span', { style: { color: 'var(--bad)', fontWeight: '800' } }, r.stored + ' ⚠ plain') : r.stored.slice(0, 16) + '…'),
            h('td', r.attempts + ' / ' + MAX_ATTEMPTS + (locked ? ' 🔒' : '')), h('td', hms(r.expires) + (exp ? ' (expired)' : '')), h('td', hms(r.created)), h('td', r.used ? hms(r.used) : '–'));
        });
        tablesHost.appendChild(h('div.small.muted', 'auth_challenges'));
        tablesHost.appendChild(h('div.lab-table-wrap', h('table.lab-table', h('thead', h('tr', ['id', 'email', 'code_hash', 'attempts', 'expires_at', 'created_at', 'used_at'].map(c => h('th', c)))),
          h('tbody', rows.length ? rows : h('tr.dim', h('td', { colspan: '7' }, '(no rows yet)'))))));
        const lim = Object.keys(db.limits).map(e => { const l = db.limits[e], wait = l.last + RESEND_MS - st.now; return h('tr', h('td', e), h('td', hms(l.last)), h('td', String(l.sends)), h('td', wait > 0 ? 'in ' + Math.ceil(wait / 1000) + ' s' : 'now')); });
        tablesHost.appendChild(h('div.small.muted', { style: { marginTop: '10px' } }, 'auth_rate_limits'));
        tablesHost.appendChild(h('div.lab-table-wrap', h('table.lab-table', h('thead', h('tr', h('th', 'email'), h('th', 'last_sent_at'), h('th', 'sends'), h('th', 'next send allowed'))),
          h('tbody', lim.length ? lim : h('tr.dim', h('td', { colspan: '4' }, '(no rows yet)'))))));
      }
      function latestRow() { return db.rows.find(r => r.id === st.chId) || db.rows[db.rows.length - 1] || null; }
      function renderAttacker() {
        KS.clear(attackerHost); if (!st.attacker) return;
        const r = latestRow();
        if (!r) { attackerHost.appendChild(ui.note('The leaked table is empty. Request a code first.', 'dim')); return; }
        attackerHost.appendChild(ui.note('🕵️ A database backup leaked. The attacker sees row **' + r.id + '** for **' + r.email + '** with `code_hash` = `' + (r.plain ? r.stored : r.stored.slice(0, 24) + '…') + '`. ' +
          (r.plain ? 'That **is** the code. They can sign in as this person right now.' : 'That is a keyed hash. It cannot be turned back into the code, and without the server\'s secret key they cannot even try all 1,000,000 codes offline.'), r.plain ? 'bad' : 'info'));
        attackerHost.appendChild(ui.btn('🕵️ Try the stolen value on /verify', () => verifyOne(r.plain ? r.stored : r.stored.slice(0, 24), 'attacker', r.id), 'danger'));
      }

      // ---------- actions ----------
      async function sendCode() {
        if (st.busy) return; st.busy = true;
        try {
          const code = randCode(), id = 'ch_' + db.next; const hash = await hashCode(id, code); if (!api.alive()) return;
          const r = requestCode(db, st.email, st.now, code, hash, st.plain);
          showHttp('/v1/auth/code', { email: st.email }, r);
          if (r.status === 202) {
            st.chId = r.body.challenge_id; const em = validEmail(st.email).email; inbox.push({ to: em, code: code, at: st.now });
            say('**POST /v1/auth/code → 202**. New challenge **' + st.chId + '**: the code was emailed and ' + (st.plain ? 'stored in **plain text** (unsafe!)' : 'only a hash of it was stored') + '. Expires at ' + hms(st.now + TTL_MS) + '.', 'good');
            st.screen = 'code'; st.code = ''; codeIn.set(''); renderPhone(); renderInbox();
          } else if (r.status === 429) {
            say('**POST /v1/auth/code → 429** with **Retry-After: ' + r.headers['Retry-After'] + '**. Codes for one email can be sent at most once every 30 s, so nobody can flood an inbox (or your email bill).', 'warn'); api.goal('ratelimit');
          } else say('**POST /v1/auth/code → 400** ' + r.body.message + '. The server checks input before doing any work.', 'warn');
          renderTables(); renderAttacker();
        } finally { st.busy = false; }
      }
      async function verifyOne(code, who, id) {
        if (st.busy) return; st.busy = true;
        try {
          const cid = id || st.chId; const c = String(code || '').trim();
          if (!cid) { say('There is no challenge yet: request a code first.', 'warn'); return; }
          const hash = await hashCode(cid, c); if (!api.alive()) return;
          const row = db.rows.find(r => r.id === cid); const wasRight = row && matches(row, c, hash);
          const r = verify(db, cid, c, hash, st.now);
          showHttp('/v1/auth/verify', { challenge_id: cid, code: c }, r);
          const pfx = (who === 'attacker' ? '🕵️ Attacker: ' : '') + '**POST /v1/auth/verify → ' + r.status + '** ';
          if (r.status === 200) {
            if (who === 'attacker') { say(pfx + 'The attacker is **signed in as ' + row.email + '** using a code read straight from the database. This is why codes are only ever stored hashed.', 'bad'); st.stolePlain = true; }
            else { say(pfx + 'Correct code: a session token comes back and the row is marked used, so the same code cannot work twice.', 'good'); st.screen = 'done'; renderPhone(); api.goal('happy'); }
          } else if (r.body.error === 'code_expired') { say(pfx + '**code_expired**. ' + (wasRight ? 'The code was right, but' : 'Whatever the code,') + ' it is older than 15 minutes, so the server refuses it before even counting the attempt.', 'warn'); api.goal('expired'); }
          else if (r.body.error === 'too_many_attempts') { say(pfx + '**too_many_attempts**. The challenge is locked after 5 tries, so guessing a 6-digit code has odds of 5 in a million. Request a new code.', 'warn'); api.goal('lockout'); }
          else if (r.body.error === 'invalid_code') say(pfx + 'Wrong code. **' + r.body.attempts_left + '** attempt(s) left on ' + cid + '.', 'warn');
          else if (r.body.error === 'invalid_code_format') { say(pfx + 'A code is exactly 6 digits.' + (who === 'attacker' ? ' The attacker only has a **hash**, which is not a code and cannot be reversed. Stolen table, no sign-in.' : ''), 'info'); if (who === 'attacker') st.sawHashed = true; }
          else say(pfx + r.body.error + '.', 'warn');
          if (st.stolePlain && st.sawHashed) api.goal('hash');
          renderTables(); renderAttacker();
        } finally { st.busy = false; }
      }
      async function burst(n) {
        if (st.busy) return; const row = latestRow();
        if (!row) { say('Request a code first, then fire the parallel guesses at it.', 'warn'); return; }
        st.busy = true;
        try {
          const guesses = [];
          for (let i = 0; i < n; i++) { let g = randCode(); guesses.push({ code: g, hash: await hashCode(row.id, g) }); if (!api.alive()) return; }
          const before = row.attempts; const b = verifyBurst(row, guesses, st.now, st.atomic);
          const tally = {}; b.out.forEach(r => { const k = r.status + ' ' + (r.body.error || 'ok'); tally[k] = (tally[k] || 0) + 1; });
          showHttp('/v1/auth/verify', { challenge_id: row.id, code: guesses[n - 1].code }, b.out[n - 1]);
          say('⚡ **' + n + ' guesses at the same instant** on ' + row.id + ' (attempts was ' + before + '): ' + Object.keys(tally).map(k => tally[k] + '× ' + k).join(', ') + '.', 'info');
          if (st.atomic) say('Each request ran `UPDATE … SET attempts = attempts + 1 WHERE id = ? AND attempts < 5`. The database applies them one at a time, so only **' + b.checked + '** guess(es) were checked. The limit held.', 'good');
          else say('Each request did `SELECT attempts` (all read ' + before + '), checked "< 5" in Go, then wrote ' + (before + 1) + '. **' + b.checked + ' guesses were checked** but the counter only says ' + row.attempts + '. With enough parallel requests the 5-attempt limit is meaningless.', 'bad');
          if (before + n <= MAX_ATTEMPTS && b.checked === n) say('No limit was reached here, so both versions behave the same. The difference shows near the limit: fire 2 when attempts is 4, or fire 10.', 'dim');
          if (b.out.some(r => r.body.error === 'too_many_attempts')) api.goal('lockout');
          renderTables(); renderAttacker();
        } finally { st.busy = false; }
      }

      // ---------- layout ----------
      const plainT = ui.toggle('Store codes in plain text (bad idea)', false, v => { st.plain = v; say(v ? 'New challenges will store the **code itself**. Request a code, then look at the table as the attacker.' : 'New challenges store only a **keyed hash** of the code again.', v ? 'bad' : 'info'); });
      const atomT = ui.toggle('Count attempts with a conditional UPDATE', true, v => { st.atomic = v; say(v ? 'Attempts use one atomic `UPDATE … WHERE attempts < 5`.' : 'Attempts now use read-then-write: `SELECT`, check in Go, `UPDATE`. Try the parallel guesses.', v ? 'info' : 'warn'); });
      const attT = ui.toggle('Show the attacker\'s view of a leaked table', false, v => { st.attacker = v; renderAttacker(); });
      root.appendChild(h('div.lab-grid2.even', ui.panel('📱 Phone', phoneBody), ui.panel('📥 Inbox', inboxBody)));
      root.appendChild(h('div.lab-grid2.even', ui.panel('HTTP request', reqPre), ui.panel('HTTP response', resPre)));
      root.appendChild(ui.panel('🗄️ Storage', tablesHost, h('div', { style: { height: '10px' } }), plainT, attT, attackerHost, h('div', { style: { height: '10px' } }), atomT,
        ui.row(ui.btn('⚡ Fire 2 guesses at once', () => burst(2), 'sm'), ui.btn('⚡ Fire 10 guesses at once', () => burst(10), 'sm'))));
      root.appendChild(ui.panel('Server log', log.el));

      function tick() {
        clockOut.textContent = hms(st.now); tickInbox(); renderTables();
        const l = db.limits[validEmail(st.email).email || ''];
        const wait = l ? l.last + RESEND_MS - st.now : 0;
        resendHint.textContent = wait > 0 ? 'A real app would grey out Resend for another ' + Math.ceil(wait / 1000) + ' s. Press it anyway to see what the server does.' : 'You may ask for a new code now.';
      }
      renderPhone(); renderInbox(); tick();
      say('Press **Send me a code**, then copy the code from the inbox into the phone.', 'dim');
      api.every(1000, () => { st.now += 1000; tick(); });
    }
  });
})();
