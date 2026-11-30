/* Observability Lab engine (simulated; nothing leaves your browser).
   A lab file is YAML: config sections that change a default AWS workload, plus `run: |` with one command per line.
   The workload "orders-api": an ALB (app/orders-alb) in front of two EC2 instances (i-0a1, i-0b2), an RDS
   database (orders-db), a payments-api dependency, an SQS queue (invoice-queue) feeding a Lambda (invoice-worker)
   and a nightly backup-job that sends a heartbeat metric. The lab replays one hour, 09:00 to 09:59 UTC on
   2026-12-15, minute by minute, from a seeded random generator, so every run of the same file is identical. */
window.OBSLAB = (function () {
  const DAY = '2026-12-15', MINS = 60, NOW = 59;
  const INST = ['i-0a1', 'i-0b2'];
  const ROUTES = [['GET', '/orders', 0.5], ['GET', '/products', 0.3], ['POST', '/checkout', 0.2]];
  const SCENARIOS = ['healthy', 'error-burst', 'slow-db', 'memory-leak', 'disk-full', 'traffic-spike', 'silent-failure'];
  const PII = { userEmail: 'HIGH', email: 'HIGH', phone: 'HIGH', cardNumber: 'CRITICAL', password: 'CRITICAL', token: 'CRITICAL', ssn: 'CRITICAL' };
  const pad = n => String(n).padStart(2, '0');
  const hhmm = m => `09:${pad(Math.min(59, Math.max(0, Math.floor(m))))}`;
  const ts = sec => `${DAY}T09:${pad(Math.floor(sec / 60))}:${pad(Math.floor(sec % 60))}.${String(Math.floor((sec % 1) * 1000)).padStart(3, '0')}Z`;
  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const fmt = (v, d = 2) => v == null || Number.isNaN(v) ? '-' : Number.isInteger(v) ? String(v) : Math.abs(v) < 1 ? String(Number(v.toPrecision(3))) : String(Number(v.toFixed(d)));
  const pct = (arr, p) => { if (!arr.length) return null; const s = arr.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.ceil(p / 100 * s.length) - 1))]; };
  const sum = a => a.reduce((x, y) => x + y, 0);
  const asList = v => v == null ? [] : Array.isArray(v) ? v : [v];
  const hex = (r, n) => { let s = ''; for (let i = 0; i < n; i++) s += '0123456789abcdef'[Math.floor(r() * 16)]; return s; };

  function DEF() {
    return {
      scenario: 'healthy',
      agent: { enabled: false, metrics: ['mem_used_percent', 'disk_used_percent'] },
      logging: { format: 'text', level: 'INFO', retention_days: 'never', kms_key: 'none', fields: ['userId'], emf: false },
      metric_filters: [], custom_metrics: [], alarms: [], composite_alarms: [],
      sns_topics: { oncall: { subscriptions: ['email:oncall@cloudops.example'] } },
      dashboard: null,
      tracing: { enabled: false, sampling_rate: 0.05 },
      prometheus: { enabled: false, scrape_interval: '15s' },
      slo: null
    };
  }
  function merge(base, over) {
    for (const k of Object.keys(over || {})) {
      const v = over[k];
      if (v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) merge(base[k], v);
      else base[k] = v;
    }
    return base;
  }

  /* ---------------- the simulated hour ---------------- */
  function simulate(cfg) {
    const r = rng(20261215 + SCENARIOS.indexOf(cfg.scenario) * 7919);
    const scn = cfg.scenario, reqs = [], perMin = [];
    const mem = { 'i-0a1': [], 'i-0b2': [] }, disk = { 'i-0a1': [], 'i-0b2': [] }, cpu = { 'i-0a1': [], 'i-0b2': [] }, up = { 'i-0a1': [], 'i-0b2': [] };
    const rds = { cpu: [], conn: [], lat: [] }, lam = { inv: [], err: [], thr: [], dur: [], conc: [] }, sqs = { age: [], vis: [] }, beat = [];
    let backlog = 0, oldest = 0, n = 0;
    for (let m = 0; m < MINS; m++) {
      const rate = scn === 'traffic-spike' && m >= 40 ? 480 : 120;
      const version = scn === 'error-burst' && m >= 35 ? 'v42' : 'v41';
      // instance health
      for (const i of INST) {
        let mu = 52 + (i === 'i-0b2' ? 3 : 0) + r() * 2, du = 61 + (i === 'i-0a1' ? 2 : 0) + m * 0.02;
        if (scn === 'memory-leak' && i === 'i-0b2') mu = m < 54 ? 55 + m * 0.8 + r() : m < 57 ? 99 : 41 + r();
        if (scn === 'disk-full' && i === 'i-0a1') du = Math.min(100, 82 + m * 0.35);
        mem[i].push(+mu.toFixed(1)); disk[i].push(+du.toFixed(1));
        up[i].push(scn === 'memory-leak' && i === 'i-0b2' && m >= 54 && m < 57 ? 0 : 1);
      }
      const row = { m, total: 0, e5: 0, e4: 0, lat: [], byInst: { 'i-0a1': 0, 'i-0b2': 0 }, checkoutOk: 0 };
      for (let k = 0; k < rate; k++) {
        const sec = m * 60 + (k + r()) * 60 / rate;
        let x = r(), route = ROUTES[0]; for (const rt of ROUTES) { if (x < rt[2]) { route = rt; break; } x -= rt[2]; }
        let inst = INST[(n + (r() < 0.5 ? 0 : 1)) % 2];
        if (up[inst][m] === 0) inst = INST[0]; // ALB stops sending to an unhealthy target after a short while
        const base = route[1] === '/checkout' ? 150 + r() * 220 : route[1] === '/orders' ? 55 + r() * 120 : 35 + r() * 80;
        let lat = base * (r() < 0.02 ? 2.4 : 1), status = r() < 0.015 ? (r() < 0.5 ? 404 : 401) : 200, msg = '', level = 'INFO', db = route[1] === '/products' ? 0 : lat * 0.35, pay = 0;
        if (route[1] === '/checkout') pay = lat * 0.45;
        if (r() < 0.002) { status = 500; msg = 'internal error: unexpected null customer'; level = 'ERROR'; }
        if (scn === 'error-burst' && version === 'v42' && route[1] === '/checkout' && r() < 0.35) { status = 502; lat = 2000 + r() * 40; pay = 2000; msg = 'PaymentClient timeout after 2000ms (payments-api)'; level = 'ERROR'; }
        if (scn === 'slow-db' && m >= 30 && route[1] === '/orders') { const extra = 1600 + r() * 900; lat += extra; db += extra; if (r() < 0.04) { status = 504; msg = 'upstream timeout waiting for orders-db'; level = 'ERROR'; } else { msg = `slow query ${Math.round(db)}ms: SELECT * FROM orders WHERE customer_email = ?`; level = 'WARN'; } }
        if (scn === 'memory-leak' && m === 53 && inst === 'i-0b2' && r() < 0.3) { status = 503; msg = 'FATAL out of memory: heap 2031MB/2048MB, process killed (OOMKilled)'; level = 'ERROR'; }
        if (scn === 'memory-leak' && m >= 54 && m < 56 && r() < 0.06) { status = 502; msg = 'target i-0b2 failed health checks, connection reset'; level = 'ERROR'; }
        if (scn === 'disk-full' && inst === 'i-0a1' && disk['i-0a1'][m] >= 100 && route[1] === '/checkout') { status = 500; msg = "ENOSPC: no space left on device, write '/var/log/app/orders.log'"; level = 'ERROR'; }
        if (scn === 'traffic-spike' && m >= 40) lat *= 1.25;
        const q = { sec, m, method: route[0], route: route[1], status, lat: Math.round(lat), inst, version, id: hex(r, 8), user: 'u-' + (1000 + Math.floor(r() * 900)), level, msg, db: Math.round(db), pay: Math.round(pay) };
        reqs.push(q); n++;
        row.total++; row.byInst[inst]++; row.lat.push(q.lat / 1000);
        if (status >= 500) row.e5++; else if (status >= 400) row.e4++;
        if (route[1] === '/checkout' && status < 400) row.checkoutOk++;
      }
      perMin.push(row);
      for (const i of INST) cpu[i].push(+(Math.min(99, 12 + row.byInst[i] * 0.33 + r() * 4 + (scn === 'memory-leak' && i === 'i-0b2' && m > 45 ? (m - 45) * 4 : 0))).toFixed(1));
      const slow = scn === 'slow-db' && m >= 30;
      rds.cpu.push(+(slow ? 93 + r() * 5 : 28 + r() * 6).toFixed(1)); rds.conn.push(slow ? 180 + Math.floor(r() * 18) : 38 + Math.floor(r() * 6)); rds.lat.push(+(slow ? 0.8 + r() * 0.4 : 0.002 + r() * 0.002).toFixed(4));
      const demand = row.checkoutOk, cap = 60;
      const inv = Math.min(cap, demand + backlog), thr = Math.max(0, demand - cap);
      backlog = Math.max(0, backlog + demand - inv); oldest = backlog > 0 ? oldest + 60 : 0;
      lam.inv.push(inv); lam.err.push(Math.round(inv * 0.003)); lam.thr.push(thr); lam.dur.push(+(420 + r() * 120).toFixed(0)); lam.conc.push(Math.min(10, Math.ceil(inv * 0.5 / 6)));
      sqs.age.push(oldest); sqs.vis.push(backlog);
      beat.push(scn === 'silent-failure' && m >= 20 ? null : 1);
    }
    return { reqs, perMin, mem, disk, cpu, up, rds, lam, sqs, beat };
  }

  /* ---------------- metrics store ---------------- */
  function buildMetrics(cfg, sim, logs) {
    const M = [];
    const add = (ns, name, dims, unit, samplesByMin) => M.push({ ns, name, dims, unit, s: samplesByMin });
    const one = arr => arr.map(v => v == null ? [] : [v]);
    const LB = { LoadBalancer: 'app/orders-alb/5f1c' };
    add('AWS/ApplicationELB', 'RequestCount', LB, 'Count', sim.perMin.map(p => [p.total]));
    add('AWS/ApplicationELB', 'HTTPCode_Target_5XX_Count', LB, 'Count', sim.perMin.map(p => p.e5 ? [p.e5] : []));
    add('AWS/ApplicationELB', 'HTTPCode_Target_4XX_Count', LB, 'Count', sim.perMin.map(p => p.e4 ? [p.e4] : []));
    add('AWS/ApplicationELB', 'TargetResponseTime', LB, 'Seconds', sim.perMin.map(p => p.lat));
    add('AWS/ApplicationELB', 'HealthyHostCount', LB, 'Count', sim.perMin.map((p, m) => [sim.up['i-0a1'][m] + sim.up['i-0b2'][m]]));
    add('AWS/ApplicationELB', 'UnHealthyHostCount', LB, 'Count', sim.perMin.map((p, m) => [2 - sim.up['i-0a1'][m] - sim.up['i-0b2'][m]]));
    for (const i of INST) add('AWS/EC2', 'CPUUtilization', { InstanceId: i }, 'Percent', one(sim.cpu[i]));
    if (cfg.agent && cfg.agent.enabled) {
      const want = asList(cfg.agent.metrics);
      for (const i of INST) {
        if (want.includes('mem_used_percent')) add('CWAgent', 'mem_used_percent', { InstanceId: i }, 'Percent', one(sim.mem[i]));
        if (want.includes('disk_used_percent')) add('CWAgent', 'disk_used_percent', { InstanceId: i, path: '/' }, 'Percent', one(sim.disk[i]));
      }
    }
    const DB = { DBInstanceIdentifier: 'orders-db' };
    add('AWS/RDS', 'CPUUtilization', DB, 'Percent', one(sim.rds.cpu)); add('AWS/RDS', 'DatabaseConnections', DB, 'Count', one(sim.rds.conn)); add('AWS/RDS', 'ReadLatency', DB, 'Seconds', one(sim.rds.lat));
    const FN = { FunctionName: 'invoice-worker' };
    add('AWS/Lambda', 'Invocations', FN, 'Count', one(sim.lam.inv)); add('AWS/Lambda', 'Errors', FN, 'Count', sim.lam.err.map(v => v ? [v] : []));
    add('AWS/Lambda', 'Throttles', FN, 'Count', sim.lam.thr.map(v => v ? [v] : [])); add('AWS/Lambda', 'Duration', FN, 'Milliseconds', one(sim.lam.dur)); add('AWS/Lambda', 'ConcurrentExecutions', FN, 'Count', one(sim.lam.conc));
    const Q = { QueueName: 'invoice-queue' };
    add('AWS/SQS', 'ApproximateAgeOfOldestMessage', Q, 'Seconds', one(sim.sqs.age)); add('AWS/SQS', 'ApproximateNumberOfMessagesVisible', Q, 'Count', one(sim.sqs.vis));
    add('Jobs', 'Heartbeat', { Job: 'backup-job' }, 'Count', one(sim.beat));
    if (cfg.logging && cfg.logging.emf) {
      for (const rt of ROUTES) {
        const lat = Array.from({ length: MINS }, () => []), err = Array.from({ length: MINS }, () => []);
        for (const q of sim.reqs) if (q.route === rt[1]) { lat[q.m].push(q.lat); }
        for (let m = 0; m < MINS; m++) { const e = sim.reqs.filter(q => q.m === m && q.route === rt[1] && q.status >= 500).length; err[m].push(e); }
        add('OrdersApi', 'Latency', { Service: 'orders-api', Route: rt[1] }, 'Milliseconds', lat);
        add('OrdersApi', 'Errors', { Service: 'orders-api', Route: rt[1] }, 'Count', err);
      }
    }
    // metric filters: logs -> metrics
    for (const f of asList(cfg.metric_filters)) {
      const grp = logs.groups[f.log_group]; const by = Array.from({ length: MINS }, () => []);
      let matcher; try { matcher = filterPattern(f.pattern == null ? '' : String(f.pattern)); } catch (e) { throw new Error(`metric_filters ${f.name || ''}: ${e.message}`); }
      if (grp) for (const ev of grp.events) if (matcher(ev)) { const v = f.metric_value == null || f.metric_value === 1 || f.metric_value === '1' ? 1 : Number(String(f.metric_value).startsWith('$.') ? (ev.json || {})[String(f.metric_value).slice(2)] : f.metric_value); if (!Number.isNaN(v)) by[Math.floor(ev.sec / 60)].push(v); }
      const agg = by.map(a => a.length ? [sum(a)] : f.default_value != null ? [Number(f.default_value)] : []);
      add(f.metric_namespace || 'LogMetrics', f.metric_name || f.name, {}, 'Count', agg);
    }
    for (const c of asList(cfg.custom_metrics)) add(c.namespace || 'Custom', c.name, Object.fromEntries(asList(c.dimensions).map(d => [d, '*'])), 'Count', sim.perMin.map(p => [p.total]));
    return M;
  }
  function parseMetricRef(x) {
    if (!x) return null;
    if (typeof x === 'string') { const p = x.trim().split(/\s+/); return p.length >= 2 ? { ns: p[0], name: p[1] } : { ns: null, name: p[0] }; }
    return { ns: x.namespace || null, name: x.metric || x.metric_name, dims: x.dimensions };
  }
  function findSeries(M, ref, dims) {
    dims = dims || ref.dims;
    return M.filter(s => (!ref.ns || s.ns === ref.ns) && s.name === ref.name && (!dims || Object.entries(dims).every(([k, v]) => s.dims[k] === String(v))));
  }
  function samplesFor(series, m) { const out = []; for (const s of series) out.push(...s.s[m]); return out; }
  function stat(vals, st) {
    if (!vals.length) return null; st = String(st || 'Average');
    if (/^p\d+(\.\d+)?$/i.test(st)) return pct(vals, +st.slice(1));
    switch (st.toLowerCase()) { case 'sum': return sum(vals); case 'average': case 'avg': return sum(vals) / vals.length; case 'maximum': case 'max': return Math.max(...vals); case 'minimum': case 'min': return Math.min(...vals); case 'samplecount': return vals.length; default: throw new Error(`unknown statistic ${st} (use Sum, Average, Maximum, Minimum, SampleCount or pNN)`); }
  }
  function datapoints(M, ref, st, period, dims) {
    const pm = Math.max(1, Math.round((period || 60) / 60)), series = findSeries(M, ref, dims), out = [];
    for (let k = 0; k * pm < MINS; k++) { let v = []; for (let m = k * pm; m < Math.min(MINS, (k + 1) * pm); m++) v = v.concat(samplesFor(series, m)); out.push({ m: k * pm, end: Math.min(MINS, (k + 1) * pm) - 1, v: stat(v, st) }); }
    return { pts: out, found: series.length > 0 };
  }

  /* ---------------- tiny expression evaluator (metric math + filters) ---------------- */
  function mathExpr(src, env) {
    const t = src.match(/\s*(\d+\.?\d*|[A-Za-z_]\w*|[-+*/(),])/g) || []; let i = 0;
    const peek = () => (t[i] || '').trim(), take = () => (t[i++] || '').trim();
    function prim() {
      const x = take();
      if (x === '(') { const v = add(); if (take() !== ')') throw new Error('missing ) in expression'); return v; }
      if (x === '-') { const v = prim(); return v == null ? null : -v; }
      if (/^\d/.test(x)) return +x;
      if (/^FILL$/i.test(x)) { if (take() !== '(') throw new Error('FILL needs ('); const a = add(); if (take() !== ',') throw new Error('FILL(metric, value)'); const b = add(); take(); return a == null ? b : a; }
      if (/^[A-Za-z_]/.test(x)) { if (!(x in env)) throw new Error(`expression uses "${x}" but no metric has that id`); return env[x]; }
      throw new Error(`unexpected "${x}" in expression`);
    }
    function mul() { let v = prim(); while (peek() === '*' || peek() === '/') { const o = take(), b = prim(); v = v == null || b == null ? null : o === '*' ? v * b : b === 0 ? null : v / b; } return v; }
    function add() { let v = mul(); while (peek() === '+' || peek() === '-') { const o = take(), b = mul(); v = v == null || b == null ? null : o === '+' ? v + b : v - b; } return v; }
    const v = add(); if (i < t.length) throw new Error(`unexpected "${peek()}" in expression`); return v;
  }

  /* ---------------- logs ---------------- */
  function buildLogs(cfg, sim) {
    const L = cfg.logging || {}, json = String(L.format).toLowerCase() === 'json', lvl = String(L.level || 'INFO').toUpperCase();
    const order = { DEBUG: 0, INFO: 1, WARN: 2, ERROR: 3 }, min = order[lvl] == null ? 1 : order[lvl];
    const extra = asList(L.fields);
    const groups = {};
    const G = (name, retention) => groups[name] = groups[name] || { name, retention, kms: name.startsWith('/app') ? L.kms_key : 'none', events: [] };
    G('/app/orders-api', L.retention_days);
    for (const q of sim.reqs) {
      if (order[q.level] < min) continue;
      const rec = { timestamp: ts(q.sec), level: q.level, requestId: 'req-' + q.id, method: q.method, route: q.route, status: q.status, latencyMs: q.lat, instance: q.inst, version: q.version };
      if (extra.includes('userId')) rec.userId = q.user;
      if (extra.includes('userEmail') || extra.includes('email')) rec.userEmail = q.user.replace('u-', 'customer') + '@mail.example';
      if (extra.includes('cardNumber')) rec.cardNumber = '4111 1111 1111 ' + q.id.slice(0, 4).replace(/\D/g, '7').padEnd(4, '1');
      if (q.msg) rec.msg = q.msg;
      const text = `${rec.timestamp} ${q.level} ${q.inst} ${q.version} req-${q.id} ${q.method} ${q.route} ${q.status} ${q.lat}ms${rec.userId ? ' user=' + rec.userId : ''}${rec.userEmail ? ' email=' + rec.userEmail : ''}${rec.cardNumber ? ' card=' + rec.cardNumber : ''}${q.msg ? ' ' + q.msg : ''}`;
      groups['/app/orders-api'].events.push({ sec: q.sec, stream: q.inst + '/app.log', msg: json ? JSON.stringify(rec) : text, json: json ? rec : null });
      if (min === 0) groups['/app/orders-api'].events.push({ sec: q.sec + 0.001, stream: q.inst + '/app.log', msg: json ? JSON.stringify({ timestamp: rec.timestamp, level: 'DEBUG', requestId: rec.requestId, msg: 'cache lookup orders:' + q.user }) : `${rec.timestamp} DEBUG ${q.inst} ${q.version} req-${q.id} cache lookup orders:${q.user}`, json: json ? { level: 'DEBUG', requestId: rec.requestId } : null });
    }
    const lg = G('/aws/lambda/invoice-worker', 14);
    sim.lam.inv.forEach((n, m) => { for (let k = 0; k < n; k++) { const s = m * 60 + (k + 0.5) * 60 / Math.max(1, n); lg.events.push({ sec: s, stream: '2026/12/15/[$LATEST]7c1e', msg: `REPORT RequestId: ${m}-${k} Duration: ${sim.lam.dur[m]} ms Billed Duration: ${sim.lam.dur[m]} ms Memory Size: 512 MB Max Memory Used: 141 MB`, json: null }); } });
    const bj = G('/jobs/backup', 30);
    sim.beat.forEach((b, m) => { if (b != null) bj.events.push({ sec: m * 60 + 5, stream: 'backup-job', msg: `${ts(m * 60 + 5)} INFO backup-job heartbeat: snapshot sync ok`, json: null }); });
    if (cfg.scenario === 'silent-failure') bj.events.push({ sec: 20 * 60 + 5, stream: 'backup-job', msg: `${ts(20 * 60 + 5)} ERROR backup-job AccessDenied: s3:PutObject on arn:aws:s3:::cloudops-backups (role backup-job-role). Job exited.`, json: null });
    for (const g of Object.values(groups)) g.events.sort((a, b) => a.sec - b.sec);
    return { groups, json };
  }
  // CloudWatch Logs filter pattern (metric filters, filter-log-events, tail --filter-pattern)
  function filterPattern(p) {
    p = p.trim();
    if (!p) return () => true;
    if (p.startsWith('{')) {
      if (!p.endsWith('}')) throw new Error('JSON filter pattern must end with }');
      const body = p.slice(1, -1);
      const t = body.match(/\s*(\$\.[\w.]+|"[^"]*"|'[^']*'|-?\d+\.?\d*|&&|\|\||!=|>=|<=|=|>|<|\(|\)|[A-Za-z_*][\w*]*)/g) || []; let i = 0;
      const pk = () => (t[i] || '').trim(), tk = () => (t[i++] || '').trim();
      function cmp() {
        if (pk() === '(') { tk(); const f = or(); if (tk() !== ')') throw new Error('missing ) in filter pattern'); return f; }
        const f = tk(); if (!f.startsWith('$.')) throw new Error(`expected $.field, got "${f}"`); const op = tk(); let v = tk();
        if (!['=', '!=', '>', '<', '>=', '<='].includes(op)) throw new Error(`unknown operator "${op}"`);
        const isNum = /^-?\d/.test(v); if (/^["']/.test(v)) v = v.slice(1, -1);
        const key = f.slice(2);
        return ev => { if (!ev.json) return false; let x = ev.json[key]; if (x == null) return false;
          if (isNum) { x = Number(x); const n = Number(v); return op === '=' ? x === n : op === '!=' ? x !== n : op === '>' ? x > n : op === '<' ? x < n : op === '>=' ? x >= n : x <= n; }
          const re = new RegExp('^' + v.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$'); return op === '!=' ? !re.test(String(x)) : op === '=' ? re.test(String(x)) : false; };
      }
      function and() { let f = cmp(); while (pk() === '&&') { tk(); const a = f, b = cmp(); f = ev => a(ev) && b(ev); } return f; }
      function or() { let f = and(); while (pk() === '||') { tk(); const a = f, b = and(); f = ev => a(ev) || b(ev); } return f; }
      const f = or(); if (i < t.length) throw new Error(`unexpected "${pk()}" in filter pattern`); return f;
    }
    const terms = (p.match(/"[^"]*"|\S+/g) || []).map(x => x.replace(/^(\?|-)?"(.*)"$/, '$1$2'));
    const anyOf = terms.filter(x => x.startsWith('?')).map(x => x.slice(1)), not = terms.filter(x => x.startsWith('-')).map(x => x.slice(1)), all = terms.filter(x => !/^[?-]/.test(x));
    return ev => all.every(x => ev.msg.includes(x)) && (!anyOf.length || anyOf.some(x => ev.msg.includes(x))) && !not.some(x => ev.msg.includes(x));
  }

  /* ---------------- Logs Insights ---------------- */
  function insights(group, q, since) {
    const evs = group.events.filter(e => e.sec >= (MINS - since) * 60);
    let rows = evs.map(e => { const o = { '@timestamp': ts(e.sec), '@message': e.msg, '@logStream': e.stream, '@log': group.name, __sec: e.sec }; if (e.json) for (const [k, v] of Object.entries(e.json)) o[k] = v; return o; });
    const cmds = splitPipes(q); let cols = null, grouped = false, limit = null, matched = null;
    for (const raw of cmds) {
      const c = raw.trim(); const kw = (c.match(/^(\w+)/) || [])[1];
      if (!kw) continue;
      const rest = c.slice(kw.length).trim();
      if (kw === 'fields' || kw === 'display') cols = rest.split(',').map(s => s.trim()).filter(Boolean);
      else if (kw === 'filter') { const f = boolExpr(rest); rows = rows.filter(f); }
      else if (kw === 'parse') {
        const m = rest.match(/^(@?\w+)\s+("([^"]*)"|'([^']*)')\s+as\s+(.+)$/); if (!m) throw new Error('parse syntax: parse @message "pattern * with * stars" as a, b');
        const pat = m[3] != null ? m[3] : m[4], names = m[5].split(',').map(s => s.trim());
        const re = new RegExp(pat.split('*').map(s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('(.*?)') + (pat.endsWith('*') ? '$' : ''));
        if ((pat.match(/\*/g) || []).length !== names.length) throw new Error(`parse: the pattern has ${(pat.match(/\*/g) || []).length} * but you named ${names.length} fields`);
        rows.forEach(o => { const mm = String(o[m[1]] || '').match(re); if (mm) names.forEach((n, j) => { const v = mm[j + 1]; o[n] = /^-?\d+(\.\d+)?$/.test(v) ? +v : v; }); });
      } else if (kw === 'stats') { matched = rows.length; const r = statsCmd(rest, rows); rows = r.rows; cols = r.cols; grouped = true; }
      else if (kw === 'sort') { const m = rest.match(/^(@?[\w.()*,\s]+?)\s*(asc|desc)?$/i); if (!m) throw new Error('sort syntax: sort field desc'); const f = m[1].trim(), d = (m[2] || 'asc').toLowerCase() === 'desc' ? -1 : 1; rows.sort((a, b) => (a[f] > b[f] ? 1 : a[f] < b[f] ? -1 : 0) * d); }
      else if (kw === 'limit') limit = +rest;
      else if (kw === 'dedup') { const f = rest.trim(), seen = new Set(); rows = rows.filter(o => !seen.has(o[f]) && seen.add(o[f])); }
      else throw new Error(`unknown Logs Insights command "${kw}" (fields, filter, parse, stats, sort, limit, dedup, display)`);
    }
    if (matched == null) matched = rows.length;
    if (!cols) cols = ['@timestamp', '@message'];
    if (!grouped && !cmds.some(c => /^\s*sort/.test(c))) rows.sort((a, b) => b.__sec - a.__sec);
    rows = rows.slice(0, limit || 1000);
    return { cols, rows: rows.map(o => cols.map(c => o[c] == null ? '' : o[c])), matched, scanned: evs.length };
  }
  function splitPipes(q) { const out = []; let cur = '', qu = null, sl = false; for (const ch of q) { if (qu) { cur += ch; if (ch === qu) qu = null; continue; } if (ch === '"' || ch === "'") { qu = ch; cur += ch; continue; } if (ch === '/' && /like\s*$/.test(cur)) { qu = '/'; cur += ch; continue; } if (ch === '|') { out.push(cur); cur = ''; continue; } cur += ch; } out.push(cur); return out; }
  function boolExpr(src) {
    const t = src.match(/\s*(\/(?:[^/\\]|\\.)*\/|"[^"]*"|'[^']*'|-?\d+\.?\d*|>=|<=|!=|==|=|>|<|\(|\)|,|\[|\]|@?[\w.]+)/g) || []; let i = 0;
    const pk = () => (t[i] || '').trim(), tk = () => (t[i++] || '').trim();
    const lit = x => /^["']/.test(x) ? x.slice(1, -1) : /^-?\d/.test(x) ? +x : x;
    function cmp() {
      if (pk() === '(') { tk(); const f = or(); if (tk() !== ')') throw new Error('missing ) in filter'); return f; }
      if (/^not$/i.test(pk())) { tk(); const f = cmp(); return o => !f(o); }
      if (/^ispresent$/i.test(pk())) { tk(); tk(); const f = tk(); tk(); return o => o[f] != null && o[f] !== ''; }
      const f = tk(), op = tk().toLowerCase();
      if (op === 'like' || op === '=~') { const v = tk(); const re = v.startsWith('/') ? new RegExp(v.slice(1, v.lastIndexOf('/')), v.slice(v.lastIndexOf('/') + 1).replace(/[^i]/g, '')) : null; const s = re ? null : lit(v); return o => o[f] != null && (re ? re.test(String(o[f])) : String(o[f]).includes(s)); }
      if (op === 'in') { if (tk() !== '[') throw new Error('in needs [a, b]'); const vals = []; while (pk() !== ']' && i < t.length) { const x = tk(); if (x !== ',') vals.push(lit(x)); } tk(); return o => vals.includes(o[f]); }
      if (!['=', '==', '!=', '>', '<', '>=', '<='].includes(op)) throw new Error(`unknown operator "${op}" in filter (use = != > < >= <= like in)`);
      const v = lit(tk());
      return o => { const x = o[f]; if (x == null) return false; return op === '=' || op === '==' ? x == v : op === '!=' ? x != v : op === '>' ? x > v : op === '<' ? x < v : op === '>=' ? x >= v : x <= v; };
    }
    function and() { let f = cmp(); while (/^and$/i.test(pk())) { tk(); const a = f, b = cmp(); f = o => a(o) && b(o); } return f; }
    function or() { let f = and(); while (/^or$/i.test(pk())) { tk(); const a = f, b = and(); f = o => a(o) || b(o); } return f; }
    const f = or(); if (i < t.length) throw new Error(`unexpected "${pk()}" in filter`); return f;
  }
  function statsCmd(rest, rows) {
    const m = rest.match(/^(.*?)(?:\s+by\s+(.+))?$/i); const aggSrc = splitTop(m[1]), bySrc = m[2] ? splitTop(m[2]) : [];
    const aggs = aggSrc.map(a => { const mm = a.match(/^(\w+)\((.*?)\)(?:\s+as\s+(\w+))?$/i); if (!mm) throw new Error(`stats: can't read "${a}"`); const args = mm[2].split(',').map(s => s.trim()); return { fn: mm[1].toLowerCase(), args, name: mm[3] || a.replace(/\s+as\s+\w+$/i, '') }; });
    const bys = bySrc.map(b => { const mm = b.match(/^bin\((\d+)([smh])\)(?:\s+as\s+(\w+))?$/i); if (mm) { const sz = +mm[1] * (mm[2] === 'h' ? 3600 : mm[2] === 'm' ? 60 : 1); return { name: mm[3] || b, key: o => ts(Math.floor(o.__sec / sz) * sz).replace('.000Z', 'Z'), bin: true }; } const n = b.trim(); return { name: n, key: o => o[n] == null ? '' : o[n] }; });
    const G = new Map();
    for (const o of rows) { const k = JSON.stringify(bys.map(b => b.key(o))); if (!G.has(k)) G.set(k, []); G.get(k).push(o); }
    if (!bys.length && !G.size) G.set('[]', []);
    const out = [];
    for (const [k, list] of G) {
      const o = {}; JSON.parse(k).forEach((v, j) => o[bys[j].name] = v);
      for (const a of aggs) {
        const f = a.args[0], nums = list.map(x => x[f]).filter(v => typeof v === 'number');
        let v;
        if (a.fn === 'count') v = f === '*' || f === '' ? list.length : list.filter(x => x[f] != null && x[f] !== '').length;
        else if (a.fn === 'count_distinct') v = new Set(list.map(x => x[f]).filter(x => x != null)).size;
        else if (a.fn === 'sum') v = sum(nums); else if (a.fn === 'avg') v = nums.length ? +(sum(nums) / nums.length).toFixed(2) : null;
        else if (a.fn === 'min') v = nums.length ? Math.min(...nums) : null; else if (a.fn === 'max') v = nums.length ? Math.max(...nums) : null;
        else if (a.fn === 'pct' || a.fn === 'percentile') v = pct(nums, +a.args[1]);
        else throw new Error(`stats: unknown function ${a.fn}() (count, count_distinct, sum, avg, min, max, pct)`);
        o[a.name] = v;
      }
      out.push(o);
    }
    if (bys.some(b => b.bin)) { const bn = bys.find(b => b.bin).name; out.sort((a, b) => a[bn] < b[bn] ? -1 : 1); }
    return { rows: out, cols: bys.map(b => b.name).concat(aggs.map(a => a.name)) };
  }
  function splitTop(s) { const out = []; let d = 0, cur = ''; for (const ch of s) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && !d) { out.push(cur.trim()); cur = ''; } else cur += ch; } if (cur.trim()) out.push(cur.trim()); return out; }

  /* ---------------- alarms ---------------- */
  const CMP = { GreaterThanThreshold: (a, b) => a > b, GreaterThanOrEqualToThreshold: (a, b) => a >= b, LessThanThreshold: (a, b) => a < b, LessThanOrEqualToThreshold: (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b, '<': (a, b) => a < b, '<=': (a, b) => a <= b };
  function alarmSeries(M, a) {
    if (a.expression) {
      const env = {}, defs = a.metrics || {};
      if (typeof defs !== 'object' || !Object.keys(defs).length) throw new Error(`alarm ${a.name}: expression needs metrics: { id: { metric, stat } }`);
      const sets = {};
      for (const [id, d] of Object.entries(defs)) { const ref = parseMetricRef(d.metric ? d.metric : d); const ds = datapoints(M, ref, d.stat || 'Sum', a.period, d.dimensions); if (!ds.found) throw new Error(`alarm ${a.name}: metric ${d.metric} not found (try: aws cloudwatch list-metrics)`); sets[id] = ds.pts; }
      const first = Object.values(sets)[0];
      return first.map((p, k) => { for (const id in sets) env[id] = sets[id][k].v; return { m: p.m, end: p.end, v: mathExpr(String(a.expression), env) }; });
    }
    const ref = parseMetricRef(a.metric || { namespace: a.namespace, metric: a.metric_name });
    if (!ref || !ref.name) throw new Error(`alarm ${a.name || '(unnamed)'}: needs metric: "Namespace MetricName" (or an expression)`);
    const ds = datapoints(M, ref, a.stat || a.statistic || 'Average', a.period, a.dimensions);
    if (!ds.found) throw new Error(`alarm ${a.name}: metric "${[ref.ns, ref.name].filter(Boolean).join(' ')}" with dimensions ${JSON.stringify(a.dimensions || {})} does not exist (try: aws cloudwatch list-metrics)`);
    return ds.pts;
  }
  function evalAlarm(M, a) {
    const pts = alarmSeries(M, a), N = +(a.evaluation_periods || 1), Mn = +(a.datapoints_to_alarm || N), thr = Number(a.threshold);
    const op = CMP[a.comparison || a.comparison_operator || 'GreaterThanThreshold']; if (!op) throw new Error(`alarm ${a.name}: unknown comparison ${a.comparison}`);
    if (Number.isNaN(thr)) throw new Error(`alarm ${a.name}: threshold must be a number`);
    if (Mn > N) throw new Error(`alarm ${a.name}: datapoints_to_alarm (${Mn}) can't be bigger than evaluation_periods (${N})`);
    const tmd = a.treat_missing_data || 'missing';
    if (!['missing', 'notBreaching', 'breaching', 'ignore'].includes(tmd)) throw new Error(`alarm ${a.name}: treat_missing_data must be missing, notBreaching, breaching or ignore`);
    let state = 'INSUFFICIENT_DATA'; const hist = [], byMin = Array(MINS).fill('INSUFFICIENT_DATA'), fired = [];
    for (let k = 0; k < pts.length; k++) {
      const win = pts.slice(Math.max(0, k - N + 1), k + 1); let next = state;
      const cur = pts[k];
      if (win.length >= 1) {
        const marks = win.map(p => p.v == null ? (tmd === 'breaching' ? 'B' : tmd === 'notBreaching' ? 'n' : 'm') : op(p.v, thr) ? 'B' : 'n');
        const present = marks.filter(x => x !== 'm').length, br = marks.filter(x => x === 'B').length;
        if (tmd === 'ignore' && cur.v == null) next = state;
        else if (tmd === 'missing' && present === 0) next = 'INSUFFICIENT_DATA';
        else if (br >= Mn) next = 'ALARM';
        else if (win.length >= Math.min(N, pts.length) || present >= Mn) next = 'OK';
      }
      if (next !== state) {
        const reason = next === 'ALARM' ? `Threshold Crossed: ${win.filter(p => p.v != null && op(p.v, thr)).length + (tmd === 'breaching' ? win.filter(p => p.v == null).length : 0)} out of the last ${win.length} datapoints [${win.map(p => fmt(p.v)).join(', ')}] were ${a.comparison || 'GreaterThanThreshold'} ${thr}` : next === 'OK' ? `Threshold not crossed: [${win.map(p => fmt(p.v)).join(', ')}]` : 'Insufficient Data: no datapoints in the evaluation window';
        hist.push({ m: cur.end, from: state, to: next, reason });
        const acts = next === 'ALARM' ? asList(a.actions || a.alarm_actions) : next === 'OK' ? asList(a.ok_actions) : asList(a.insufficient_data_actions);
        for (const x of acts) fired.push({ m: cur.end, alarm: a.name, action: x, state: next });
        state = next;
      }
      for (let m = cur.m; m <= cur.end; m++) byMin[m] = state;
    }
    return { name: a.name, state, history: hist, fired, pts, threshold: thr, byMin, cfg: a };
  }
  function evalComposite(c, alarms) {
    const idx = Object.fromEntries(alarms.map(a => [a.name, a]));
    const t = String(c.rule || '').match(/\s*(ALARM|OK|INSUFFICIENT_DATA|AND|OR|NOT|\(|\)|"[^"]*"|[\w.-]+)/g) || [];
    function at(m) {
      let i = 0; const pk = () => (t[i] || '').trim(), tk = () => (t[i++] || '').trim();
      function prim() { const x = tk(); if (x === 'NOT') return !prim(); if (x === '(') { const v = or(); tk(); return v; }
        if (/^(ALARM|OK|INSUFFICIENT_DATA)$/.test(x)) { if (tk() !== '(') throw new Error('composite rule: ALARM("name")'); let n = tk(); if (n.startsWith('"')) n = n.slice(1, -1); tk(); if (!idx[n]) throw new Error(`composite ${c.name}: no alarm named ${n}`); return idx[n].byMin[m] === x; }
        throw new Error(`composite ${c.name}: unexpected "${x}" (use ALARM("name") AND / OR / NOT)`); }
      function and() { let v = prim(); while (pk() === 'AND') { tk(); const b = prim(); v = v && b; } return v; }
      function or() { let v = and(); while (pk() === 'OR') { tk(); const b = and(); v = v || b; } return v; }
      return or();
    }
    let state = 'OK'; const hist = [], fired = [], byMin = [];
    for (let m = 0; m < MINS; m++) { const nx = at(m) ? 'ALARM' : 'OK'; if (nx !== state) { hist.push({ m, from: state, to: nx, reason: `rule ${c.rule} became ${nx === 'ALARM' ? 'true' : 'false'}` }); if (nx === 'ALARM') asList(c.actions).forEach(x => fired.push({ m, alarm: c.name, action: x, state: nx })); state = nx; } byMin.push(state); }
    return { name: c.name, composite: true, state, history: hist, fired, byMin, cfg: c, pts: [] };
  }

  /* ---------------- PromQL (instant query at 09:59) ---------------- */
  function promSeries(sim) {
    const S = []; const key = l => JSON.stringify(l);
    const cnt = new Map(), buck = new Map();
    const LE = [0.1, 0.25, 0.5, 1, 2.5, 5, Infinity];
    const series = (name, labels) => { const k = name + key(labels); if (!cnt.has(k)) { const s = { name, labels, v: Array(MINS).fill(0) }; cnt.set(k, s); S.push(s); } return cnt.get(k); };
    for (const q of sim.reqs) {
      series('http_requests_total', { instance: q.inst, method: q.method, route: q.route, status: String(q.status) }).v[q.m]++;
      for (const le of LE) if (q.lat / 1000 <= le) series('http_request_duration_seconds_bucket', { route: q.route, le: le === Infinity ? '+Inf' : String(le) }).v[q.m]++;
      series('http_request_duration_seconds_count', { route: q.route }).v[q.m]++;
      series('http_request_duration_seconds_sum', { route: q.route }).v[q.m] += q.lat / 1000;
    }
    for (const s of S) for (let m = 1; m < MINS; m++) s.v[m] += s.v[m - 1]; // counters are cumulative
    for (const i of INST) { S.push({ name: 'up', labels: { instance: i, job: 'orders-api' }, v: sim.up[i].slice() }); S.push({ name: 'process_resident_memory_bytes', labels: { instance: i }, v: sim.mem[i].map(p => Math.round(p / 100 * 2048 * 1048576)) }); S.push({ name: 'node_filesystem_avail_bytes', labels: { instance: i, mountpoint: '/' }, v: sim.disk[i].map(p => Math.round((100 - p) / 100 * 20 * 1073741824)) }); }
    return S;
  }
  function promql(src, S) {
    const t = src.match(/\s*("[^"]*"|\d+\.?\d*(?:e\d+)?|[A-Za-z_:][\w:]*|=~|!~|!=|==|>=|<=|[{}()[\],=+\-*/<>])/g) || []; let i = 0;
    const pk = () => (t[i] || '').trim(), tk = () => (t[i++] || '').trim();
    const expect = x => { const y = tk(); if (y !== x) throw new Error(`PromQL: expected "${x}" but found "${y || 'end of query'}"`); };
    const lkey = l => JSON.stringify(Object.keys(l).sort().map(k => [k, l[k]]));
    function selector(name) {
      const ms = [];
      if (pk() === '{') { tk(); while (pk() !== '}') { const l = tk(), op = tk(); let v = tk(); if (!/^"/.test(v)) throw new Error('PromQL: label values need double quotes'); v = v.slice(1, -1); ms.push([l, op, v]); if (pk() === ',') tk(); if (i > t.length) throw new Error('PromQL: missing }'); } tk(); }
      let range = null; if (pk() === '[') { tk(); const d = tk(); const u = tk(); expect(']'); range = +d * (u === 'h' ? 60 : u === 'm' ? 1 : 1 / 60); if (!['s', 'm', 'h'].includes(u)) throw new Error('PromQL: range like [5m]'); }
      const sel = S.filter(s => s.name === name && ms.every(([l, op, v]) => { const x = s.labels[l] || ''; return op === '=' ? x === v : op === '!=' ? x !== v : op === '=~' ? new RegExp('^(?:' + v + ')$').test(x) : op === '!~' ? !new RegExp('^(?:' + v + ')$').test(x) : false; }));
      if (!S.some(s => s.name === name)) throw new Error(`PromQL: no series named ${name}`);
      return range == null ? { vec: sel.map(s => ({ labels: Object.assign({ __name__: name }, s.labels), v: s.v[NOW] })) } : { range, sel };
    }
    function call(fn) {
      expect('(');
      if (fn === 'rate' || fn === 'increase') { const a = unary(); expect(')'); if (!a.range) throw new Error(`PromQL: ${fn}() needs a range vector like metric[5m]`); const w = Math.max(1, Math.round(a.range)); return { vec: a.sel.map(s => { const d = s.v[NOW] - s.v[NOW - w]; return { labels: s.labels, v: fn === 'rate' ? d / (w * 60) : d }; }) }; }
      if (fn === 'histogram_quantile') { const q = add(); expect(','); const b = add(); expect(')'); const groups = new Map(); for (const e of b.vec) { const l = Object.assign({}, e.labels); const le = l.le; delete l.le; delete l.__name__; const k = lkey(l); if (!groups.has(k)) groups.set(k, { labels: l, b: [] }); groups.get(k).b.push([le === '+Inf' ? Infinity : +le, e.v]); }
        return { vec: [...groups.values()].map(g => { g.b.sort((x, y) => x[0] - y[0]); const tot = g.b[g.b.length - 1][1]; if (!tot) return { labels: g.labels, v: NaN }; const rank = q.scalar * tot; let prevLe = 0, prevC = 0; for (const [le, c] of g.b) { if (c >= rank) { if (le === Infinity) return { labels: g.labels, v: prevLe }; return { labels: g.labels, v: prevLe + (le - prevLe) * ((rank - prevC) / Math.max(1e-9, c - prevC)) }; } prevLe = le; prevC = c; } return { labels: g.labels, v: prevLe }; }) }; }
      if (['sum', 'avg', 'max', 'min', 'count'].includes(fn)) { const a = add(); expect(')'); let by = null; if (pk() === 'by' || pk() === 'without') { const w = tk(); by = [w, labelList()]; } return agg(fn, a, by); }
      if (fn === 'abs') { const a = add(); expect(')'); return { vec: a.vec.map(e => ({ labels: e.labels, v: Math.abs(e.v) })) }; }
      throw new Error(`PromQL: unknown function ${fn}() (rate, increase, sum, avg, max, min, count, histogram_quantile)`);
    }
    function labelList() { expect('('); const ls = []; while (pk() !== ')') { const x = tk(); if (x !== ',') ls.push(x); if (i > t.length) throw new Error('PromQL: missing )'); } tk(); return ls; }
    function agg(fn, a, by) {
      if (!a.vec) throw new Error(`PromQL: ${fn}() needs an instant vector (wrap a range in rate())`);
      const g = new Map(); for (const e of a.vec) { const l = {}; if (by && by[0] === 'by') by[1].forEach(k => { if (e.labels[k] != null) l[k] = e.labels[k]; }); else if (by && by[0] === 'without') Object.keys(e.labels).filter(k => k !== '__name__' && !by[1].includes(k)).forEach(k => l[k] = e.labels[k]); const k = lkey(l); if (!g.has(k)) g.set(k, { labels: l, vs: [] }); g.get(k).vs.push(e.v); }
      return { vec: [...g.values()].map(x => ({ labels: x.labels, v: fn === 'sum' ? sum(x.vs) : fn === 'avg' ? sum(x.vs) / x.vs.length : fn === 'max' ? Math.max(...x.vs) : fn === 'min' ? Math.min(...x.vs) : x.vs.length })) };
    }
    function unary() {
      const x = tk();
      if (x === '(') { const v = cmpE(); expect(')'); return v; }
      if (/^\d/.test(x)) return { scalar: +x };
      if (/^[A-Za-z_:]/.test(x)) {
        if (['sum', 'avg', 'max', 'min', 'count'].includes(x) && (pk() === 'by' || pk() === 'without')) { const w = tk(); const by = [w, labelList()]; expect('('); const a = add(); expect(')'); return agg(x, a, by); }
        if (pk() === '(') return call(x);
        return selector(x);
      }
      throw new Error(`PromQL: unexpected "${x || 'end of query'}"`);
    }
    function bin(a, b, op) {
      const f = (x, y) => op === '+' ? x + y : op === '-' ? x - y : op === '*' ? x * y : op === '/' ? x / y : op === '>' ? (x > y ? x : null) : op === '<' ? (x < y ? x : null) : op === '>=' ? (x >= y ? x : null) : op === '<=' ? (x <= y ? x : null) : op === '==' ? (x === y ? x : null) : (x !== y ? x : null);
      if (a.scalar != null && b.scalar != null) return { scalar: f(a.scalar, b.scalar) };
      if (a.vec && b.scalar != null) return { vec: a.vec.map(e => ({ labels: e.labels, v: f(e.v, b.scalar) })).filter(e => e.v != null) };
      if (a.scalar != null && b.vec) return { vec: b.vec.map(e => ({ labels: e.labels, v: f(a.scalar, e.v) })).filter(e => e.v != null) };
      const strip = l => { const o = Object.assign({}, l); delete o.__name__; return o; };
      const bi = new Map(b.vec.map(e => [lkey(strip(e.labels)), e]));
      return { vec: a.vec.map(e => { const o = bi.get(lkey(strip(e.labels))); return o ? { labels: strip(e.labels), v: f(e.v, o.v) } : null; }).filter(e => e && e.v != null) };
    }
    function mul() { let v = unary(); while (pk() === '*' || pk() === '/') { const o = tk(); v = bin(v, unary(), o); } return v; }
    function add() { let v = mul(); while (pk() === '+' || pk() === '-') { const o = tk(); v = bin(v, mul(), o); } return v; }
    function cmpE() { let v = add(); while (['>', '<', '>=', '<=', '==', '!='].includes(pk())) { const o = tk(); v = bin(v, add(), o); } return v; }
    const v = cmpE(); if (i < t.length) throw new Error(`PromQL: unexpected "${pk()}"`);
    if (v.range) throw new Error('PromQL: a range vector can\'t be shown directly; wrap it in rate() or increase()');
    return v;
  }

  /* ---------------- X-Ray ---------------- */
  function traces(cfg, sim) {
    const tr = cfg.tracing || {}; if (!tr.enabled) return null;
    const rate = Math.max(0, Math.min(1, Number(tr.sampling_rate == null ? 0.05 : tr.sampling_rate))); const r = rng(77);
    const out = [];
    for (const q of sim.reqs) { if (q.sec % 1 < 0.02 || r() < rate) { // reservoir: about 1 per second, plus the sampling rate
      const segs = [{ name: 'orders-api', ms: q.lat, fault: q.status >= 500, http: q.status }];
      if (q.db) segs.push({ name: 'orders-db (RDS)', ms: q.db, fault: q.status === 504 });
      if (q.pay) segs.push({ name: 'payments-api', ms: q.pay, fault: q.status === 502 && q.pay >= 2000 });
      out.push({ id: `1-675e${pad(q.m)}a0-${hex(r, 24)}`, q, segs }); } }
    return out;
  }

  /* ---------------- commands ---------------- */
  function words(line) { const out = []; let cur = '', qu = null, any = false; for (const ch of line) { if (qu) { if (ch === qu) qu = null; else cur += ch; continue; } if (ch === '"' || ch === "'") { qu = ch; any = true; continue; } if (/\s/.test(ch)) { if (cur || any) out.push(cur); cur = ''; any = false; continue; } cur += ch; } if (qu) throw new Error('unclosed quote'); if (cur || any) out.push(cur); return out; }
  function flags(w) { const o = { _: [] }; for (let i = 0; i < w.length; i++) { if (w[i].startsWith('--')) { const k = w[i].slice(2); const vals = []; while (i + 1 < w.length && !w[i + 1].startsWith('--')) vals.push(w[++i]); o[k] = vals.length ? (vals.length === 1 ? vals[0] : vals) : true; } else o._.push(w[i]); } return o; }
  const since = f => { const s = f.since || f['start-time']; if (!s) return MINS; const m = String(s).match(/^(\d+)([mh])$/); if (!m) throw new Error('--since like 15m or 1h'); return Math.min(MINS, +m[1] * (m[2] === 'h' ? 60 : 1)); };
  function table(cols, rows, max = 25) {
    const shown = rows.slice(0, max).map(r => r.map(x => String(x == null ? '' : typeof x === 'number' ? fmt(x) : x)));
    const w = cols.map((c, j) => Math.min(70, Math.max(c.length, ...shown.map(r => r[j].length))));
    const line = r => r.map((x, j) => (x.length > w[j] ? x.slice(0, w[j] - 1) + '…' : x).padEnd(w[j])).join(' | ');
    return [line(cols), w.map(n => '-'.repeat(n)).join('-+-'), ...shown.map(line)].join('\n') + (rows.length > max ? `\n… ${rows.length - max} more rows` : '');
  }

  function run(text, ch) {
    const R = { results: [], findings: [], alarms: [], pages: [], queries: [], dashboard: null, slo: null, config: null, error: null };
    let cfg; try { cfg = text.trim() ? YAML.parse(text) : {}; } catch (e) { R.error = e.message; return R; }
    if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) { R.error = 'The lab file must be a YAML map (config sections + run: |).'; return R; }
    const runText = cfg.run == null ? '' : String(cfg.run); delete cfg.run;
    const known = Object.keys(DEF()); for (const k of Object.keys(cfg)) if (!known.includes(k)) { R.error = `Unknown section "${k}". Sections: ${known.join(', ')}, run`; return R; }
    cfg = merge(DEF(), cfg); R.config = cfg;
    if (!SCENARIOS.includes(cfg.scenario)) { R.error = `scenario must be one of: ${SCENARIOS.join(', ')}`; return R; }
    let sim, logs, M, traceList, prom;
    try {
      sim = simulate(cfg); logs = buildLogs(cfg, sim); M = buildMetrics(cfg, sim, logs);
      R.alarms = asList(cfg.alarms).map(a => { if (!a || !a.name) throw new Error('every alarm needs a name'); return evalAlarm(M, a); });
      const names = new Set(); for (const a of R.alarms) { if (names.has(a.name)) throw new Error(`two alarms are named ${a.name}`); names.add(a.name); }
      R.alarms = R.alarms.concat(asList(cfg.composite_alarms).map(c => evalComposite(c, R.alarms)));
      for (const a of R.alarms) for (const f of a.fired) { const topic = String(f.action).replace(/^(arn:aws:sns:[^:]+:\d+:|sns:)/, ''); const tp = cfg.sns_topics[topic]; R.pages.push(Object.assign({}, f, { topic, delivered: !!tp, to: tp ? asList(tp.subscriptions) : [] })); }
      R.pages.sort((a, b) => a.m - b.m);
      traceList = traces(cfg, sim);
      prom = cfg.prometheus && cfg.prometheus.enabled ? promSeries(sim) : null;
    } catch (e) { R.error = e.message; return R; }
    R.sim = sim; R.logs = logs; R.metrics = M;
    if (cfg.slo) {
      const s = cfg.slo, target = Number(s.target);
      if (!(target > 0 && target < 100)) { R.error = 'slo.target is a percentage like 99.9'; return R; }
      const lat = Number(s.latency_ms || 0), isLat = String(s.sli || 'availability') === 'latency';
      const good = q => isLat ? q.lat <= lat && q.status < 500 : q.status < 500;
      const all = sim.reqs, last5 = all.filter(q => q.m >= 55);
      const ratio = l => l.length ? l.filter(good).length / l.length : 1;
      const budget = 1 - target / 100, burn = l => (1 - ratio(l)) / budget;
      const win = +(s.window_days || 30);
      R.slo = { name: s.name || 'orders-api', sli: isLat ? `latency <= ${lat}ms` : 'availability (non-5xx)', target, sliHour: ratio(all) * 100, sli5m: ratio(last5) * 100, burn1h: burn(all), burn5m: burn(last5), consumed: burn(all) * (1 / (win * 24)) * 100, window: win };
    }
    if (cfg.dashboard) {
      try { R.dashboard = { name: cfg.dashboard.name || 'dashboard', widgets: asList(cfg.dashboard.widgets).map(w => { const ref = parseMetricRef(w.metric); if (!ref) throw new Error(`dashboard widget "${w.title || ''}" needs metric: "Namespace MetricName"`); const ds = datapoints(M, ref, w.stat || 'Average', w.period || 60, w.dimensions); if (!ds.found) throw new Error(`dashboard widget "${w.title || w.metric}": metric not found`); return { title: w.title || `${ref.name} (${w.stat || 'Average'})`, stat: w.stat || 'Average', pts: ds.pts, alarm: w.alarm || null }; }) }; } catch (e) { R.error = e.message; return R; }
    }
    // findings
    const F = (sev, msg, fix) => R.findings.push({ sev, msg, fix });
    const watched = a => [a.cfg.metric, ...Object.values(a.cfg.metrics || {}).map(m => m.metric || m)].filter(Boolean).map(String).join(' ');
    const plain = R.alarms.filter(a => !a.composite);
    if (!plain.some(a => /5XX|Errors|5xx|error/i.test(watched(a)))) F('HIGH', 'No alarm watches errors (5XX or error metrics): users will find outages before you do.', 'Add an alarm on AWS/ApplicationELB HTTPCode_Target_5XX_Count or an error-rate expression, with an SNS action.');
    for (const a of R.alarms) {
      const acts = asList(a.cfg.actions || a.cfg.alarm_actions);
      const child = R.alarms.some(c => c.composite && String(c.cfg.rule || '').includes(a.name));
      if (!acts.length && !child) F('MEDIUM', `Alarm ${a.name} has no actions: it changes state but nobody is told.`, 'Add actions: [sns:oncall].');
      for (const x of acts) { const topic = String(x).replace(/^(arn:aws:sns:[^:]+:\d+:|sns:)/, ''); if (!cfg.sns_topics[topic]) F('HIGH', `Alarm ${a.name} notifies sns:${topic}, but that topic doesn't exist: the page goes nowhere.`, `Use an existing topic (${Object.keys(cfg.sns_topics).join(', ')}) or create it under sns_topics.`); }
      if (!a.composite && /Heartbeat/.test(watched(a)) && (a.cfg.treat_missing_data || 'missing') !== 'breaching') F('HIGH', `Alarm ${a.name} watches a heartbeat but treats missing data as ${a.cfg.treat_missing_data || 'missing'}: when the job dies silently, no datapoints arrive and the alarm never fires.`, 'Set treat_missing_data: breaching for heartbeat and "should always report" metrics.');
      if (!a.composite && +(a.cfg.evaluation_periods || 1) === 1 && (a.cfg.period || 60) <= 60 && /p9|Average|Maximum/i.test(String(a.cfg.stat || 'Average')) && /ResponseTime|Latency|CPU/i.test(watched(a))) F('LOW', `Alarm ${a.name} fires on a single 1-minute datapoint of a noisy metric: expect flapping pages at 3 a.m.`, 'Use evaluation_periods: 5 with datapoints_to_alarm: 3 (M out of N).');
    }
    const L = cfg.logging;
    if (L.retention_days === 'never' || L.retention_days == null) F('MEDIUM', 'Log group /app/orders-api never expires: you pay to store every log line forever.', 'Set logging.retention_days (for example 30, and archive to S3 if compliance needs longer).');
    if (String(L.format).toLowerCase() !== 'json') F('LOW', 'Application logs are plain text: Logs Insights can\'t discover fields, and metric filters can\'t use $.field.', 'Set logging.format: json (structured logging).');
    if (String(L.level).toUpperCase() === 'DEBUG') F('MEDIUM', 'Production logs at DEBUG level: twice the log volume (and cost), and noise that hides real errors.', 'Use INFO in production; turn DEBUG on temporarily when investigating.');
    for (const f of asList(L.fields)) if (PII[f]) F(PII[f], `Logs contain ${f}: personal or secret data in logs is a privacy and compliance breach (and anyone with logs:GetLogEvents can read it).`, `Remove ${f} from logging.fields; log an opaque userId or requestId instead.`);
    if (asList(L.fields).some(f => PII[f]) && (!L.kms_key || L.kms_key === 'none')) F('LOW', 'Sensitive log group isn\'t encrypted with a customer-managed KMS key.', 'Set logging.kms_key to a KMS key alias.');
    for (const c of asList(cfg.custom_metrics)) for (const d of asList(c.dimensions)) if (/request.?id|user.?id|session|email|trace/i.test(d)) F('HIGH', `Custom metric ${c.name} uses ${d} as a dimension: every value creates a new metric (high cardinality), at about $0.30 per metric per month.`, 'Keep dimensions low-cardinality (Service, Route, Status). Put ids in logs or traces instead.');
    if (cfg.tracing.enabled && Number(cfg.tracing.sampling_rate) >= 1) F('LOW', 'X-Ray samples 100% of requests: costs grow with traffic for little extra insight.', 'Sample 5% or less; X-Ray already keeps the first request each second.');
    if (!cfg.agent.enabled) F('LOW', 'No CloudWatch agent: EC2 memory and disk usage are invisible (EC2 only reports CPU, network and disk I/O by default).', 'agent: { enabled: true, metrics: [mem_used_percent, disk_used_percent] }');

    // run commands
    const lines = runText.split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#'));
    for (const line of lines) {
      let out = '', ok = true;
      try { out = exec(line); } catch (e) { out = 'error: ' + e.message; ok = false; }
      R.results.push({ cmd: line, out, ok });
    }
    return R;

    function exec(line) {
      const w = words(line);
      if (w[0] === 'aws' && w[1] === 'cloudwatch') return cw(w[2], flags(w.slice(3)));
      if (w[0] === 'aws' && w[1] === 'logs') return lg(w[2], flags(w.slice(3)));
      if (w[0] === 'aws' && w[1] === 'xray') return xr(w[2], flags(w.slice(3)));
      if (w[0] === 'promql') return pq(w.slice(1).join(' '));
      if (w[0] === 'curl' && /api\/v1\/query\?query=/.test(line)) return pq(decodeURIComponent(line.match(/query=([^'"\s]+)/)[1]));
      if (w[0] === 'slo') return sloCmd();
      if (w[0] === 'dashboard') return dash();
      if (w[0] === 'ssm') return ssm(w[1], w.slice(2).join(' '));
      if (w[0] === 'aws' && w[1] === 'sns') { const t = Object.entries(cfg.sns_topics); return table(['Topic', 'Subscriptions'], t.map(([k, v]) => [k, asList(v.subscriptions).join(', ')])); }
      throw new Error(`unknown command "${w[0]}${w[1] ? ' ' + w[1] : ''}". Try: aws cloudwatch …, aws logs …, aws xray …, promql '…', slo status, dashboard, ssm i-0a1 df -h`);
    }
    function cw(sub, f) {
      if (sub === 'list-metrics') {
        const rows = M.filter(s => (!f.namespace || s.ns === f.namespace) && (!f['metric-name'] || s.name === f['metric-name'])).map(s => [s.ns, s.name, Object.entries(s.dims).map(([k, v]) => `${k}=${v}`).join(',')]);
        if (!rows.length) throw new Error('no metrics match');
        return table(['Namespace', 'MetricName', 'Dimensions'], rows, 60);
      }
      if (sub === 'get-metric-statistics' || sub === 'get-metric-data') {
        if (!f['metric-name']) throw new Error('--namespace NS --metric-name NAME --statistics Sum [--period 300] [--dimensions Name=X,Value=Y]');
        const dims = {}; for (const d of asList(f.dimensions)) { const m = String(d).match(/Name=([^,]+),Value=(.+)/); if (m) dims[m[1]] = m[2]; }
        const stats = asList(f.statistics || []).concat(asList(f['extended-statistics'] || [])); if (!stats.length) stats.push('Average');
        const per = +(f.period || 300); const ref = { ns: f.namespace || null, name: f['metric-name'] };
        const sets = stats.map(s => datapoints(M, ref, s, per, Object.keys(dims).length ? dims : null));
        if (!sets[0].found) throw new Error(`no data: metric ${f.namespace || ''} ${f['metric-name']} ${Object.keys(dims).length ? JSON.stringify(dims) : ''} doesn't exist (check spelling, namespace and dimensions; aws cloudwatch list-metrics)`);
        const lim = since(f), rows = [];
        sets[0].pts.forEach((p, k) => { if (p.end >= MINS - lim && sets.some(s => s.pts[k].v != null)) rows.push([hhmm(p.m), ...sets.map(s => s.pts[k].v)]); });
        R.queries.push({ kind: 'metric', ns: ref.ns, name: ref.name, stats, period: per, rows });
        return `${ref.ns || ''} ${ref.name} · period ${per}s${Object.keys(dims).length ? ' · ' + Object.entries(dims).map(([k, v]) => k + '=' + v).join(',') : ''}\n` + (rows.length ? table(['Time', ...stats], rows, 60) : '(no datapoints: this metric only reports when something happens)');
      }
      if (sub === 'describe-alarms') {
        const st = f['state-value']; const list = R.alarms.filter(a => !st || a.state === st);
        if (!list.length) return st ? `(no alarms in ${st})` : '(no alarms: add some under alarms:)';
        return table(['AlarmName', 'State', 'Reason'], list.map(a => [a.name, a.state, a.history.length ? a.history[a.history.length - 1].reason : 'not evaluated']), 40);
      }
      if (sub === 'describe-alarm-history') {
        const a = R.alarms.find(x => x.name === f['alarm-name']); if (!a) throw new Error(`no alarm named ${f['alarm-name']}`);
        return a.history.length ? table(['Time', 'Change', 'Reason'], a.history.map(h => [hhmm(h.m), `${h.from} → ${h.to}`, h.reason])) : '(no state changes)';
      }
      if (sub === 'get-dashboard') return dash();
      throw new Error(`aws cloudwatch ${sub}: supported here: list-metrics, get-metric-statistics, describe-alarms, describe-alarm-history`);
    }
    function grp(n) { const g = logs.groups[n]; if (!g) throw new Error(`ResourceNotFoundException: log group ${n} does not exist. Groups: ${Object.keys(logs.groups).join(', ')}`); return g; }
    function lg(sub, f) {
      if (sub === 'describe-log-groups') return table(['logGroupName', 'retentionInDays', 'kmsKeyId', 'storedEvents'], Object.values(logs.groups).map(g => [g.name, g.retention === 'never' || g.retention == null ? 'never expire' : g.retention, g.kms && g.kms !== 'none' ? g.kms : '-', g.events.length]));
      if (sub === 'tail' || sub === 'filter-log-events') {
        const g = grp(sub === 'tail' ? f._[0] : f['log-group-name']); const mt = filterPattern(String(f['filter-pattern'] || '')); const lim = since(f);
        const ev = g.events.filter(e => e.sec >= (MINS - lim) * 60 && mt(e));
        R.queries.push({ kind: 'filter', group: g.name, pattern: f['filter-pattern'] || '', matched: ev.length });
        const show = sub === 'tail' ? ev.slice(-12) : ev.slice(0, 12);
        return `${ev.length} matching events in the last ${lim} min${ev.length > show.length ? ` (showing ${show.length})` : ''}\n` + show.map(e => `${e.stream}  ${e.msg}`).join('\n');
      }
      if (sub === 'start-query') {
        const g = grp(f['log-group-name']); const q = String(f['query-string'] || ''); if (!q) throw new Error("--query-string 'fields … | filter … | stats …'");
        const res = insights(g, q, since(f)); R.queries.push({ kind: 'insights', group: g.name, query: q, cols: res.cols, rows: res.rows, matched: res.matched });
        return `Logs Insights · ${g.name} · ${res.scanned} records scanned, ${res.matched} matched\n` + (res.rows.length ? table(res.cols, res.rows) : '(no results)');
      }
      if (sub === 'put-retention-policy') throw new Error('change retention in the lab file instead: logging.retention_days');
      throw new Error(`aws logs ${sub}: supported here: describe-log-groups, tail, filter-log-events, start-query`);
    }
    function xr(sub, f) {
      if (!traceList) throw new Error('no traces: X-Ray tracing is not enabled (tracing: { enabled: true })');
      const lim = since(f), tl = traceList.filter(x => x.q.m >= MINS - lim);
      if (sub === 'get-service-graph') {
        const nodes = {}; for (const x of tl) for (const s of x.segs) { const n = nodes[s.name] = nodes[s.name] || { c: 0, ms: [], f: 0 }; n.c++; n.ms.push(s.ms); if (s.fault) n.f++; }
        return `Service graph · ${tl.length} sampled traces\nclient → orders-api → orders-db (RDS)\n                    → payments-api\n\n` + table(['Service', 'Traces', 'Avg ms', 'p99 ms', 'Faults'], Object.entries(nodes).map(([k, n]) => [k, n.c, Math.round(sum(n.ms) / n.ms.length), Math.round(pct(n.ms, 99)), `${(n.f / n.c * 100).toFixed(1)}%`]));
      }
      if (sub === 'get-trace-summaries') {
        const fe = String(f['filter-expression'] || '');
        const conds = fe ? fe.split(/\s+AND\s+/i).map(c => c.trim()) : [];
        const test = x => conds.every(c => { let m;
          if ((m = c.match(/^responsetime\s*(>=|<=|>|<)\s*([\d.]+)$/i))) { const v = x.q.lat / 1000, n = +m[2]; return m[1] === '>' ? v > n : m[1] === '<' ? v < n : m[1] === '>=' ? v >= n : v <= n; }
          if ((m = c.match(/^(fault|error)\s*=\s*true$/i))) return m[1] === 'fault' ? x.q.status >= 500 : x.q.status >= 400 && x.q.status < 500;
          if ((m = c.match(/^http\.status\s*=\s*(\d+)$/i))) return x.q.status === +m[1];
          if ((m = c.match(/^http\.url\s+CONTAINS\s+"([^"]+)"$/i))) return x.q.route.includes(m[1]);
          if ((m = c.match(/^service\("([^"]+)"\)(?:\s*\{\s*fault\s*\})?$/i))) return x.segs.some(s => s.name.startsWith(m[1]) && (!/fault/.test(c) || s.fault));
          throw new Error(`filter expression "${c}" not supported here (responsetime > 1, fault = true, http.status = 502, http.url CONTAINS "/x", service("name"), joined with AND)`); });
        const hits = tl.filter(test); R.queries.push({ kind: 'traces', filter: fe, matched: hits.length });
        return `${hits.length} traces match${fe ? ` "${fe}"` : ''}\n` + hits.slice(0, 6).map(x => `${x.id}  ${hhmm(x.q.m)}  ${x.q.method} ${x.q.route} → ${x.q.status}  ${x.q.lat} ms  ${x.q.inst} ${x.q.version}\n` + x.segs.map(s => `   ${s.name.padEnd(17)} ${String(s.ms).padStart(5)} ms ${'█'.repeat(Math.max(1, Math.round(s.ms / Math.max(1, x.q.lat) * 24)))}${s.fault ? '  FAULT' : ''}`).join('\n')).join('\n');
      }
      throw new Error(`aws xray ${sub}: supported here: get-service-graph, get-trace-summaries`);
    }
    function pq(expr) {
      if (!prom) throw new Error('curl: (7) Failed to connect to prometheus port 9090: Connection refused (prometheus: { enabled: true })');
      expr = expr.replace(/^['"]|['"]$/g, '');
      const v = promql(expr, prom); R.queries.push({ kind: 'promql', expr, result: v });
      if (v.scalar != null) return `scalar ${fmt(v.scalar, 4)}`;
      if (!v.vec.length) return '(empty result)';
      return v.vec.slice(0, 20).map(e => `${e.labels.__name__ || ''}{${Object.entries(e.labels).filter(([k]) => k !== '__name__').map(([k, x]) => `${k}="${x}"`).join(', ')}}  ${fmt(e.v, 4)}`).join('\n');
    }
    function sloCmd() {
      if (!R.slo) throw new Error('no SLO defined (slo: { name, sli: availability, target: 99.9, window_days: 30 })');
      const s = R.slo;
      return `SLO ${s.name}: ${s.sli} ≥ ${s.target}% over ${s.window} days\nSLI last 60 min : ${s.sliHour.toFixed(3)}%\nSLI last 5 min  : ${s.sli5m.toFixed(3)}%\nburn rate 1h    : ${s.burn1h.toFixed(1)}×   (1× = budget lasts exactly ${s.window} days)\nburn rate 5m    : ${s.burn5m.toFixed(1)}×\nbudget used this hour: ${s.consumed.toFixed(2)}% of the ${s.window}-day error budget\n` + (s.burn1h >= 14.4 && s.burn5m >= 14.4 ? 'FAST BURN: page now (≥14.4× on 1h and 5m)' : s.burn1h >= 6 ? 'SLOW BURN: open a ticket (≥6×)' : 'within budget');
    }
    function dash() {
      if (!R.dashboard) throw new Error('no dashboard defined (dashboard: { name, widgets: [ { title, metric, stat } ] })');
      return `Dashboard ${R.dashboard.name} (${R.dashboard.widgets.length} widgets, last 60 min)\n` + R.dashboard.widgets.map(w => { const v = w.pts.map(p => p.v).filter(x => x != null); return `${w.title.padEnd(28)} min ${fmt(v.length ? Math.min(...v) : null)}  max ${fmt(v.length ? Math.max(...v) : null)}  last ${fmt(w.pts[w.pts.length - 1].v)}`; }).join('\n');
    }
    function ssm(inst, cmd) {
      if (!INST.includes(inst)) throw new Error(`ssm: unknown instance ${inst} (i-0a1, i-0b2)`);
      const d = sim.disk[inst][NOW], mm = sim.mem[inst][NOW];
      if (/^df/.test(cmd)) return `Filesystem      Size  Used Avail Use% Mounted on\n/dev/nvme0n1p1   20G  ${(d / 5).toFixed(1)}G  ${((100 - d) / 5).toFixed(1)}G  ${Math.round(d)}% /`;
      if (/^free/.test(cmd)) return `               total        used        free\nMem:            3906        ${Math.round(mm / 100 * 3906)}        ${Math.round((100 - mm) / 100 * 3906)}`;
      if (/^uptime/.test(cmd)) return ` 09:59:41 up ${cfg.scenario === 'memory-leak' && inst === 'i-0b2' ? '2 min' : '41 days'},  load average: 0.42, 0.38, 0.35`;
      if (/^(sudo )?du /.test(cmd)) return inst === 'i-0a1' && cfg.scenario === 'disk-full' ? '17G\t/var/log/app\n312M\t/var/lib/docker\n88M\t/home' : '1.1G\t/var/log/app\n312M\t/var/lib/docker\n88M\t/home';
      throw new Error('ssm: this lab supports df -h, free -m, uptime and du -sh /var/* on the instances');
    }
  }
  return { run, SCENARIOS, filterPattern, hhmm, MINS };
})();
