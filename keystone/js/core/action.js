/* Keystone — "proper games": arcade-style games with the learning hidden inside.
   Firewall Frenzy, Autoscaler, Whack-a-Bug and Pipeline Plumber. Work with touch, mouse and keyboard. */
(function () {
  'use strict';
  const KS = window.KS, h = KS.h, U = KS.ui, A = KS.arcade;
  const frame = A._frame, gameOver = A._over;
  const hearts = function (n, max) { return h('span.hearts', '❤️'.repeat(Math.max(0, n)) + '🖤'.repeat(Math.max(0, max - n))); };

  // ================= Firewall Frenzy =================
  const FW_GOOD = [
    ['GET /v1/orders/ord_7', 'valid token'], ['POST /v1/orders', 'JSON · valid token'], ['GET /health', 'load balancer check'],
    ['POST /v2/auth/code/start', 'email in the body'], ['GET /v1/orders?status=delivered', 'valid token'], ['PATCH /v1/orders/ord_7', '{"status":"cancelled"}'],
    ['OPTIONS /v1/orders', 'CORS preflight'], ['GET /v1/customers/cus_4', 'token for cus_4'], ['POST /v1/followups/fup_2/reply', 'valid token'],
    ['DELETE /v1/customers/cus_4/addresses/adr_1', 'token for cus_4']
  ];
  const FW_BAD = [
    ["GET /v1/orders?id=1' OR '1'='1", 'SQL injection: tries to make the WHERE clause always true.'],
    ['GET /static/../../etc/passwd', 'Path traversal: climbs out of the folder to read server files.'],
    ['GET /v1/customers/cus_9', 'Token belongs to cus_4. Reading someone else’s record is an IDOR attack.', 'token for cus_4'],
    ['POST /login', 'Brute force: the 50th password attempt this minute.', '50th try this minute'],
    ['GET /v1/orders', 'A flood from one IP. Rate-limit it.', '900 req/s · one IP'],
    ['PATCH /v1/customers/cus_4', 'Stored XSS: script in a name field.', 'name=<script>…</script>'],
    ['GET /admin/users', 'Privilege escalation: a patient token on an admin route.', 'role=patient'],
    ['GET /v1/orders/ord_7', 'Expired token: it should get a 401.', 'token expired 3 days ago'],
    ['GET /v1/orders/ord_7', 'Forged JWT with alg “none”: no signature at all.', 'JWT alg: none'],
    ['POST /v1/orders', 'No credentials at all.', 'no Authorization header']
  ];
  function playFirewall(host, opts) {
    const game = A.game('firewall'); const fr = frame(host, game, opts);
    const MAXL = 3; let lives = MAXL, score = 0, served = 0, blocked = 0, t = 0, spawnT = 0, over = false, combo = 0;
    const lessons = [];
    const field = h('div.fw-field'); const server = h('div.fw-server', '🖥️ Your API'); field.appendChild(server);
    const say = h('div.fw-say', 'Tap the attacks. Let real requests reach your API.');
    fr.stage.appendChild(h('div.fw-wrap', say, field));
    const items = [];
    function hud() { KS.clear(fr.hud); fr.hud.appendChild(hearts(lives, MAXL)); fr.hud.appendChild(h('span.game-count', String(score))); }
    function spawn() {
      const bad = Math.random() < 0.45;
      const src = bad ? FW_BAD[Math.floor(Math.random() * FW_BAD.length)] : FW_GOOD[Math.floor(Math.random() * FW_GOOD.length)];
      const lanes = KS.shuffle([0, 1]); let lane = -1;
      for (let k = 0; k < 2; k++) { const busy = items.some(function (it) { return it.lane === lanes[k] && it.y < 90; }); if (!busy) { lane = lanes[k]; break; } }
      if (lane < 0) return;
      const el = h('button.fw-req', { type: 'button' }, h('b', src[0]), h('span', bad ? (src[2] || ['valid token', 'from the web app', 'from the iOS app'][Math.floor(Math.random() * 3)]) : src[1]));
      el.style.left = lane ? '51%' : '2%';
      const it = { el: el, y: -80, lane: lane, bad: bad, src: src, done: false };
      el.addEventListener('pointerdown', function (e) { e.preventDefault(); tap(it); });
      field.appendChild(el); items.push(it);
    }
    function remove(it, cls) { it.done = true; it.el.classList.add(cls); fr.after(260, function () { it.el.remove(); }); items.splice(items.indexOf(it), 1); }
    function tap(it) {
      if (it.done || over) return;
      if (it.bad) { blocked++; combo++; score += 2 + Math.min(3, Math.floor(combo / 5)); U.sfx('pop'); U.buzz(8); say.textContent = '🛡️ Blocked: ' + it.src[1]; remove(it, 'zap'); }
      else { lives--; combo = 0; U.sfx('meh'); U.buzz([30, 40, 30]); say.textContent = '🙁 That was a real request (' + it.src[0] + '). Customers got an error.'; lessons.push('Blocked a real request: `' + it.src[0] + '`'); remove(it, 'oops'); if (lives <= 0) end(); }
      hud();
    }
    function reach(it) {
      if (it.bad) { lives--; combo = 0; server.classList.add('hit'); fr.after(300, function () { server.classList.remove('hit'); }); U.sfx('meh'); U.buzz([60]); say.textContent = '💥 Got through: ' + it.src[1]; lessons.push('Let through `' + it.src[0] + '`: ' + it.src[1]); if (lives <= 0) { remove(it, 'oops'); return end(); } }
      else { served++; score += 1; }
      remove(it, 'in'); hud();
    }
    fr.every(33, function () {
      if (over) return; t += 0.033; spawnT -= 0.033;
      const lvl = t / 15; const fall = Math.max(2.6, 7.5 - 0.6 * lvl); const every = Math.max(0.65, 1.7 - 0.13 * lvl);
      if (spawnT <= 0) { spawn(); spawnT = every; }
      const H = field.clientHeight - server.offsetHeight; const v = (H + 80) / fall * 0.033;
      items.slice().forEach(function (it) { it.y += v; it.el.style.transform = 'translateY(' + it.y + 'px)'; if (it.y + it.el.offsetHeight >= H) reach(it); });
      fr.progress(Math.min(1, t / 90));
    });
    function end() {
      if (over) return; over = true;
      const lines = ['🛡️ Blocked ' + blocked + ' attacks, served ' + served + ' real requests, lasted ' + Math.round(t) + 's.'];
      lessons.slice(-4).forEach(function (l) { lines.push('🔁 ' + l); });
      lines.push('Real APIs do this with auth middleware, input validation, parameterised queries, rate limits and a WAF, not a human tapping.');
      gameOver(fr, { title: t > 75 ? 'Unbreachable!' : t > 40 ? 'Solid defence' : 'Breached!', big: String(score), record: score, xp: Math.min(30, Math.round(score / 3)), lines: lines, mood: t > 40 ? 'cool' : 'sad' }, opts.restart || null);
    }
    fr.keys = function () { return false; };
    hud();
    return fr;
  }

  // ================= Autoscaler =================
  function playAutoscale(host, opts) {
    const game = A.game('autoscale'); const fr = frame(host, game, opts);
    const TICKS = 360, CAP = 100, BOOT = 12; let tick = 0, servers = 2, booting = [], cache = false, rl = false, queue = 0, spent = 0, qSum = 0, wSum = 0, over = false;
    const events = [
      { at: 95, warn: 16, kind: 'push', len: 40, size: 650, msg: '📣 Marketing is sending a push notification to 200k patients in 4 seconds…' },
      { at: 190, warn: 0, kind: 'bot', len: 48, size: 1100, msg: '🤖 One IP range is hammering /v1/orders. That’s not real users.' },
      { at: 285, warn: 12, kind: 'push', len: 28, size: 500, msg: '📺 The pharmacy just got mentioned on TV. Traffic incoming in 3 seconds…' }
    ];
    const notes = []; const say = h('div.as-say', 'Morning. Traffic is waking up. Keep latency low without burning money.');
    const el = {};
    const stat = function (k, label) { el[k] = h('b', '–'); return h('div.as-stat', h('span', label), el[k]); };
    const loadBar = h('div.as-load'), capBar = h('div.as-cap');
    const btn = function (label, fn, cls) { return h('button.btn.lg' + (cls || ''), { type: 'button', onclick: fn }, label); };
    const rlBtn = btn('🚦 Rate limit: off', function () { rl = !rl; rlBtn.textContent = '🚦 Rate limit: ' + (rl ? 'ON' : 'off'); rlBtn.classList.toggle('primary', rl); });
    const cacheBtn = btn('🧊 Add cache · £40', function () { if (cache) return; cache = true; spent += 40; cacheBtn.disabled = true; cacheBtn.textContent = '🧊 Cache on'; say.textContent = '🧊 Cache added: repeat reads no longer hit the servers.'; });
    const plus = btn('＋ Server', function () { if (servers + booting.length >= 20) return; booting.push(BOOT); U.buzz(6); }, '.primary');
    const minus = btn('－ Server', function () { if (booting.length) booting.pop(); else if (servers > 1) servers--; U.buzz(6); });
    fr.stage.appendChild(h('div.as-wrap',
      h('div.as-clock', el.clock = h('b', '07:00'), h('span.muted', ' · a day at Juniper Health')), say,
      h('div.as-meter', h('div.as-meter-k', 'Traffic vs capacity'), h('div.as-bars', capBar, loadBar)),
      h('div.as-grid', stat('rps', 'Traffic'), stat('cap', 'Capacity'), stat('lat', 'Latency'), stat('happy', 'Happy users'), stat('srv', 'Servers'), stat('cost', 'Spent')),
      h('div.as-ctl', minus, plus), h('div.as-ctl', cacheBtn, rlBtn)));
    function traffic(i) {
      const p = i / TICKS; let real = 60 + 520 * Math.pow(Math.sin(Math.PI * Math.min(1, p * 1.08)), 1.4) + Math.random() * 30; let bot = 0;
      events.forEach(function (e) { const k = i - e.at; if (k >= 0 && k < e.len) { const amt = e.size * (1 - k / e.len * 0.6); if (e.kind === 'bot') bot += amt; else real += amt; } });
      return { real: Math.max(0, real), bot: bot };
    }
    fr.every(250, function () {
      if (over) return;
      events.forEach(function (e) { if (tick === e.at - e.warn) { say.textContent = e.msg; U.sfx('flip'); } if (e.kind === 'bot' && tick === e.at + e.len) say.textContent = '🤖 The bot gave up. Turn the rate limit back off?'; });
      if (tick === 300) say.textContent = '🌙 Evening. Traffic will drop: scale down and save money.';
      booting = booting.map(function (b) { return b - 1; }); const ready = booting.filter(function (b) { return b <= 0; }).length; servers += ready; booting = booting.filter(function (b) { return b > 0; });
      const tr = traffic(tick);
      const realIn = tr.real * (rl ? 0.85 : 1); const load = realIn * (cache ? 0.55 : 1) + (rl ? 0 : tr.bot);
      const cap = servers * CAP; const work = load + queue; const done = Math.min(cap, work); queue = Math.max(0, work - done);
      let dropped = 0; if (queue > cap * 2) { dropped = queue - cap * 2; queue = cap * 2; }
      const lat = Math.round(40 + (queue / Math.max(1, cap)) * 1000 + (load / cap > 0.85 ? 120 : 0));
      let q = lat < 300 ? 1 : lat < 1000 ? 0.6 : 0.15; if (dropped > 0) q *= 0.5;
      const realShare = tr.real ? realIn / tr.real : 1; q *= realShare;
      qSum += q * tr.real; wSum += tr.real;
      spent += (servers + booting.length) * 0.25;
      el.clock.textContent = String(7 + Math.floor(tick / TICKS * 17)).padStart(2, '0') + ':' + String(Math.floor((tick / TICKS * 17 % 1) * 60)).padStart(2, '0');
      el.rps.textContent = Math.round(tr.real + tr.bot) + ' req/s'; el.cap.textContent = cap + (booting.length ? ' (+' + booting.length * CAP + ' booting)' : '');
      el.lat.textContent = lat + ' ms'; el.lat.className = lat < 300 ? 'good' : lat < 1000 ? 'warn' : 'bad';
      const happy = wSum ? Math.round(qSum / wSum * 100) : 100; el.happy.textContent = happy + '%'; el.srv.textContent = servers + (booting.length ? ' + ' + booting.length + '⏳' : ''); el.cost.textContent = '£' + Math.round(spent);
      const max = 2000; loadBar.style.width = Math.min(100, load / max * 100) + '%'; capBar.style.width = Math.min(100, cap / max * 100) + '%'; loadBar.classList.toggle('over', load > cap);
      if (lat > 1000 && tick % 8 === 0) U.buzz([20]);
      if (lat > 1000 && notes.indexOf('slow') < 0) notes.push('slow');
      if (tr.bot && !rl && servers > 8 && notes.indexOf('paidbots') < 0) notes.push('paidbots');
      if (rl && !tr.bot && notes.indexOf('rlreal') < 0 && tick > 250) notes.push('rlreal');
      fr.progress(tick / TICKS); tick++; if (tick >= TICKS) end();
    });
    function end() {
      over = true; const happy = wSum ? qSum / wSum : 1; const score = Math.max(0, Math.round(happy * 1000 - spent));
      const lines = ['😊 Happy users: **' + Math.round(happy * 100) + '%** · 💷 Spent: **£' + Math.round(spent) + '**'];
      if (notes.indexOf('slow') >= 0) lines.push('⏳ New servers take time to boot (like Lambda cold starts). Scale up *before* the spike when you get a warning.');
      if (notes.indexOf('paidbots') >= 0) lines.push('🤖 You scaled up to serve a bot. Rate-limit abuse instead of paying for it.');
      if (notes.indexOf('rlreal') >= 0) lines.push('🚦 The rate limit stayed on after the bot left, so it turned away some real users.');
      lines.push('🧊 A cache cuts load on every read. It’s often the cheapest capacity you can buy.');
      gameOver(fr, { title: happy > 0.95 && spent < 600 ? 'Ops legend' : happy > 0.85 ? 'Kept it up' : 'Rough day', big: String(score), record: score, xp: Math.min(30, Math.round(score / 30)), lines: lines }, opts.restart || null);
    }
    fr.keys = function (e) { if (e.key === '+' || e.key === '=' || e.key === 'ArrowUp') { plus.click(); return true; } if (e.key === '-' || e.key === 'ArrowDown') { minus.click(); return true; } if (e.key === 'r') { rlBtn.click(); return true; } if (e.key === 'c') { cacheBtn.click(); return true; } return false; };
    return fr;
  }

  // ================= Whack-a-Bug =================
  const WB = [
    ['if err != nil {\n  return nil\n}', 1, 'Swallows the error: the caller thinks it worked.'],
    ['resp, _ := client.Do(req)', 1, 'Ignores the error, then resp may be nil.'],
    ['password := "hunter2"', 1, 'Hard-coded secret. Read it from the environment or a secrets manager.'],
    ['log.Printf("login %s", email)', 1, 'Personal data in the logs. Log the customer ID instead.'],
    ['q := "WHERE id=\'" + id + "\'"', 1, 'SQL injection. Use a placeholder: `WHERE id=$1`.'],
    ['http.Get(url)', 1, 'The default client has no timeout: one slow server hangs you forever.'],
    ['time.Sleep(5 * time.Second)\n// wait for the DB', 1, 'Sleeping is not waiting. Retry with backoff or wait for a signal.'],
    ['for _, o := range orders {\n  db.Get(o.CustomerID)\n}', 1, 'N+1 queries: one database call per order. Batch them.'],
    ['var m map[string]int\nm[k]++', 1, 'Writing to a nil map panics.'],
    ['ctx := context.Background()\n// inside a handler', 1, 'Throws away the request’s context, so cancellations and deadlines are lost.'],
    ['return fmt.Errorf("get: %v", err)', 1, '`%v` loses the original error. Use `%w` so errors.Is still works.'],
    ['token := r.URL.Query().Get("token")', 1, 'Tokens in URLs end up in logs and browser history. Use the Authorization header.'],
    ['mu.Lock()\nreturn cache[k]', 1, 'Never unlocks. Every later caller deadlocks.'],
    ['rows, _ := db.Query(q)', 1, 'Ignores the error, and nothing closes rows.'],
    ['if err != nil {\n  return err\n}', 0, 'Fine: the error goes back to the caller.'],
    ['defer rows.Close()', 0, 'Fine: rows always get closed.'],
    ['ctx := r.Context()', 0, 'Fine: uses the request’s context.'],
    ['return fmt.Errorf("get order: %w", err)', 0, 'Fine: wraps with context and keeps the original.'],
    ['c := &http.Client{\n  Timeout: 5 * time.Second,\n}', 0, 'Fine: a client with a timeout.'],
    ['log.Printf("login customer=%s", id)', 0, 'Fine: an ID, not personal data.'],
    ['db.QueryRow("… WHERE id=$1", id)', 0, 'Fine: a parameterised query.'],
    ['m := make(map[string]int)', 0, 'Fine: an initialised map.'],
    ['mu.Lock()\ndefer mu.Unlock()', 0, 'Fine: the unlock always runs.'],
    ['secret := os.Getenv("DB_PASSWORD")', 0, 'Fine: the secret comes from the environment.'],
    ['if errors.Is(err, ErrNotFound) {', 0, 'Fine: checks a wrapped error properly.'],
    ['items := make([]Item, 0, len(ids))', 0, 'Fine: pre-sized slice, empty to start.'],
    ['w.WriteHeader(http.StatusCreated)', 0, 'Fine: 201 after creating something.']
  ];
  function playWhack(host, opts) {
    const game = A.game('whack'); const fr = frame(host, game, opts);
    const MAXL = 3, LIMIT = 60; let lives = MAXL, score = 0, left = LIMIT, over = false, combo = 0, missed = 0;
    const wrong = [], escaped = [];
    const say = h('div.fw-say', 'Whack the buggy lines. Leave the good ones.');
    const holes = []; const grid = h('div.wb-grid');
    for (let k = 0; k < 6; k++) { const hole = h('div.wb-hole'); grid.appendChild(hole); holes.push({ el: hole, card: null }); }
    fr.stage.appendChild(h('div.wb-wrap', say, grid));
    function hud() { KS.clear(fr.hud); fr.hud.appendChild(h('span.sr-time', Math.ceil(left) + 's')); fr.hud.appendChild(hearts(lives, MAXL)); fr.hud.appendChild(h('span.game-count', String(score))); }
    function pop() {
      const free = holes.filter(function (x) { return !x.card; }); if (!free.length) return;
      const hole = free[Math.floor(Math.random() * free.length)];
      const line = WB[Math.floor(Math.random() * WB.length)];
      const life = Math.max(1.3, 2.6 - (LIMIT - left) / 40);
      const card = h('button.wb-card', { type: 'button' }, h('code', line[0]));
      const c = { el: card, line: line, life: life, hole: hole };
      card.addEventListener('pointerdown', function (e) { e.preventDefault(); whack(c); });
      hole.card = c; hole.el.appendChild(card);
    }
    function clear(c, cls) { c.dead = true; c.el.classList.add(cls); fr.after(300, function () { c.el.remove(); if (c.hole.card === c) c.hole.card = null; }); }
    function whack(c) {
      if (c.dead || over) return;
      if (c.line[1]) { combo++; score += 1 + (combo >= 5 ? 1 : 0); U.sfx('pop'); U.buzz(10); say.textContent = '🔨 ' + c.line[2]; clear(c, 'bonk'); }
      else { lives--; combo = 0; U.sfx('meh'); U.buzz([30, 40, 30]); say.textContent = '🙅 ' + c.line[2]; wrong.push(c.line); clear(c, 'oops'); if (lives <= 0) end(); }
      hud();
    }
    let popT = 0;
    fr.every(100, function () {
      if (over) return; left -= 0.1; popT -= 0.1;
      if (popT <= 0) { pop(); popT = Math.max(0.45, 1.0 - (LIMIT - left) / 90); }
      holes.forEach(function (x) { const c = x.card; if (!c || c.dead) return; c.life -= 0.1; if (c.life <= 0) { if (c.line[1]) { missed++; combo = 0; escaped.push(c.line); } clear(c, 'gone'); } });
      fr.progress(1 - left / LIMIT); if (Math.ceil(left) !== Math.ceil(left + 0.1)) hud();
      if (left <= 0) end();
    });
    function end() {
      if (over) return; over = true;
      const lines = ['🐛 ' + KS.plural(missed, 'bug') + ' slipped past you.'];
      escaped.slice(-2).concat(wrong.slice(-2)).forEach(function (l) { lines.push('`' + l[0].split('\n')[0] + '`: ' + l[2]); });
      gameOver(fr, { title: lives <= 0 ? 'Out of hearts!' : score >= 25 ? 'Bug exterminator!' : 'Time!', big: String(score), record: score, xp: Math.min(30, score), lines: lines, mood: lives <= 0 ? 'sad' : null }, opts.restart || null);
    }
    hud();
    return fr;
  }

  // ================= Pipeline Plumber =================
  const COMP = {
    app: ['📱', 'Mobile app'], apigw: ['🚪', 'API Gateway'], lambda: ['λ', 'Lambda'], ddb: ['🗄️', 'DynamoDB'], sqs: ['📬', 'SQS queue'], sns: ['📣', 'SNS topic'],
    s3: ['🪣', 'S3 bucket'], cognito: ['🔐', 'Cognito'], ses: ['✉️', 'SES email'], stream: ['🌊', 'DynamoDB Stream'], worker: ['⚙️', 'Worker Lambda'], eb: ['⏰', 'EventBridge schedule']
  };
  const LEVELS = [
    { title: 'Place an order', src: 'app', comps: ['apigw', 'lambda', 'ddb'], why: 'The app calls **API Gateway**, which invokes a **Lambda** that writes the order to **DynamoDB**. The most common serverless shape there is.' },
    { title: 'Upload a prescription photo', src: 'app', comps: ['s3', 'lambda', 'ddb'], why: 'The app uploads straight to **S3** with a pre-signed URL. The upload event triggers a **Lambda** that records it in **DynamoDB**. Big files never pass through your API.' },
    { title: 'Sign up with a code', src: 'app', comps: ['apigw', 'lambda', 'cognito', 'ses'], why: 'A **Lambda** behind **API Gateway** asks **Cognito** to create the user, and Cognito sends the one-time code through **SES**.' },
    { title: 'Nightly follow-up reminders', src: 'eb', comps: ['lambda', 'sqs', 'worker', 'ses'], why: 'A schedule triggers a **Lambda** that puts one message per patient on **SQS**. Workers drain the queue at their own pace and send emails, so one failure doesn’t stop the rest.' },
    { title: 'Order dispatched fan-out', src: 'ddb', comps: ['stream', 'lambda', 'sns', 'sqs'], why: 'A **DynamoDB Stream** sees the status change, a **Lambda** publishes to **SNS**, and SNS fans out to an **SQS** queue for each consumer (email, push, analytics).' }
  ];
  const N = 1, E = 2, S = 4, W = 8;
  const rot = function (m, k) { for (let i = 0; i < k; i++) m = ((m << 1) | (m >> 3)) & 15; return m; };
  function makeLevel(L) {
    const R = 5; let r = Math.floor(Math.random() * R); const startRow = r; const cells = [];
    for (let c = 0; c < R; c++) {
      cells.push([r, c]);
      const t = Math.floor(Math.random() * R);
      while (r !== t) { r += t > r ? 1 : -1; cells.push([r, c]); }
    }
    const endRow = r;
    const grid = []; for (let i = 0; i < R; i++) { grid.push([]); for (let j = 0; j < R; j++) { const m = [5, 10, 3, 6, 12, 9][Math.floor(Math.random() * 6)]; grid[i].push({ m0: m, k: Math.floor(Math.random() * 4), path: false }); } }
    const dir = function (a, b) { return b[1] > a[1] ? E : b[1] < a[1] ? W : b[0] > a[0] ? S : N; };
    const opp = function (d) { return d === E ? W : d === W ? E : d === N ? S : N; };
    cells.forEach(function (cell, i) {
      const entry = i === 0 ? W : opp(dir(cells[i - 1], cell)); const exit = i === cells.length - 1 ? E : dir(cell, cells[i + 1]);
      const t = grid[cell[0]][cell[1]]; t.m0 = entry | exit; t.path = true; t.k = Math.floor(Math.random() * 4);
    });
    L.comps.forEach(function (c, i) { const at = cells[Math.min(cells.length - 1, Math.round((i + 1) * cells.length / (L.comps.length + 1)) - (i === 0 ? 0 : 0))]; grid[at[0]][at[1]].comp = c; });
    // make sure every component got its own cell
    const placed = []; cells.forEach(function (cell) { const t = grid[cell[0]][cell[1]]; if (t.comp) { if (placed.indexOf(t.comp) >= 0) delete t.comp; else placed.push(t.comp); } });
    let par = 0; cells.forEach(function (cell) { const t = grid[cell[0]][cell[1]]; const need = (4 - t.k) % 4; par += (t.m0 === 5 || t.m0 === 10) ? need % 2 : need; });
    return { grid: grid, startRow: startRow, endRow: endRow, par: par, R: R };
  }
  function trace(lv) {
    let r = lv.startRow, c = 0, from = W; const seen = [];
    for (let guard = 0; guard < 40; guard++) {
      const t = lv.grid[r][c]; const m = rot(t.m0, t.k); if (!(m & from)) return { seen: seen, ok: false };
      seen.push(r + ',' + c); const out = m & ~from;
      if (out === E) { if (c + 1 >= lv.R) return { seen: seen, ok: r === lv.endRow }; c++; from = W; }
      else if (out === W) { if (c - 1 < 0) return { seen: seen, ok: false }; c--; from = E; }
      else if (out === S) { if (r + 1 >= lv.R) return { seen: seen, ok: false }; r++; from = N; }
      else if (out === N) { if (r - 1 < 0) return { seen: seen, ok: false }; r--; from = S; }
      else return { seen: seen, ok: false };
      if (seen.indexOf(r + ',' + c) >= 0) return { seen: seen, ok: false };
    }
    return { seen: seen, ok: false };
  }
  function pipeSvg(m) {
    const seg = { 1: 'M50 50V0', 2: 'M50 50H100', 4: 'M50 50V100', 8: 'M50 50H0' };
    const d = [1, 2, 4, 8].filter(function (b) { return m & b; }).map(function (b) { return seg[b]; }).join(' ');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('class', 'pp-svg');
    svg.innerHTML = '<path d="' + d + '" stroke-width="26" stroke-linecap="round" fill="none"/><circle cx="50" cy="50" r="13"/>';
    return svg;
  }
  function playPlumber(host, opts) {
    const game = A.game('plumber'); const fr = frame(host, game, opts);
    let li = 0, stars = 0;
    function show() {
      KS.clear(fr.stage); KS.clear(fr.hud); fr.keys = null; fr.progress(li / LEVELS.length);
      fr.hud.appendChild(h('span.game-count', '⭐ ' + stars));
      if (li >= LEVELS.length) return end();
      const L = LEVELS[li]; let lv = makeLevel(L); let guard = 0; while (trace(lv).ok && guard++ < 10) lv = makeLevel(L);
      let moves = 0, solved = false, cur = [lv.startRow, 0];
      const tiles = [];
      const board = h('div.pp-board');
      for (let r = 0; r < lv.R; r++) {
        board.appendChild(h('div.pp-side', r === lv.startRow ? COMP[L.src][0] : ''));
        for (let c = 0; c < lv.R; c++) {
          const t = lv.grid[r][c]; const svg = pipeSvg(t.m0); t.deg = t.k * 90; svg.style.transform = 'rotate(' + t.deg + 'deg)';
          const el = h('button.pp-tile' + (t.comp ? '.comp' : ''), { type: 'button', 'aria-label': 'Pipe ' + (r + 1) + ',' + (c + 1) + (t.comp ? ', ' + COMP[t.comp][1] : '') }, svg, t.comp ? h('span.pp-comp', COMP[t.comp][0]) : null);
          el.addEventListener('click', function () { turn(r, c); });
          board.appendChild(el); tiles.push({ el: el, svg: svg, t: t, r: r, c: c });
        }
        board.appendChild(h('div.pp-side', r === lv.endRow ? '✅' : ''));
      }
      const legend = h('div.pp-legend', [L.src].concat(L.comps).map(function (k, i) { return h('span', (i ? '→ ' : '') + COMP[k][0] + ' ' + COMP[k][1] + ' '); }));
      const info = h('div.pp-info', 'Moves: 0 · par ' + lv.par);
      const fb = h('div.gc-fb');
      const next = h('button.btn.primary.lg.block', { type: 'button', onclick: function () { li++; show(); } }, li + 1 < LEVELS.length ? 'Next pipeline ▸' : 'Finish'); next.hidden = true;
      fr.stage.appendChild(h('div.pp-wrap.pop-in', h('div.sr-kicker', 'Level ' + (li + 1) + ' of ' + LEVELS.length), h('div.pp-title', L.title), legend, board, info, fb, next));
      function paint() {
        const tr = trace(lv);
        tiles.forEach(function (x) { x.el.classList.toggle('flow', tr.seen.indexOf(x.r + ',' + x.c) >= 0); x.el.classList.toggle('cursor', x.r === cur[0] && x.c === cur[1]); });
        return tr.ok;
      }
      function turn(r, c) {
        if (solved) return; cur = [r, c];
        const x = tiles[r * lv.R + c]; x.t.k = (x.t.k + 1) % 4; x.t.deg += 90; x.svg.style.transform = 'rotate(' + x.t.deg + 'deg)';
        moves++; info.textContent = 'Moves: ' + moves + ' · par ' + lv.par; U.sfx('flip'); U.buzz(5);
        if (paint()) {
          solved = true; const st = moves <= lv.par ? 3 : moves <= lv.par * 1.6 + 2 ? 2 : 1; stars += st;
          fr.hud.lastChild.textContent = '⭐ ' + stars; U.sfx('win'); U.confetti({ count: 40 });
          fb.className = 'gc-fb good'; fb.innerHTML = KS.md('**' + '⭐'.repeat(st) + ' Connected!** ' + L.why);
          next.hidden = false; fb.scrollIntoView({ behavior: KS.reduceMotion() ? 'auto' : 'smooth', block: 'nearest' });
        }
      }
      fr.keys = function (e) {
        if (solved) { if (e.key === 'Enter') { next.click(); return true; } return false; }
        const mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
        if (mv) { cur = [Math.max(0, Math.min(lv.R - 1, cur[0] + mv[0])), Math.max(0, Math.min(lv.R - 1, cur[1] + mv[1]))]; paint(); return true; }
        if (e.key === ' ' || e.key === 'Enter') { turn(cur[0], cur[1]); return true; }
        return false;
      };
      paint();
    }
    function end() {
      gameOver(fr, { title: stars >= 13 ? 'Master plumber' : 'Pipelines built', score: stars, outOf: LEVELS.length * 3, unit: 'stars', record: stars, xp: stars * 2,
        lines: ['These five shapes cover a huge share of real serverless backends: sync API, upload, auth, scheduled fan-out and event fan-out.'] }, opts.restart || null);
    }
    show();
    return fr;
  }

  A.extra.firewall = playFirewall;
  A.extra.autoscale = playAutoscale;
  A.extra.whack = playWhack;
  A.extra.plumber = playPlumber;
})();
