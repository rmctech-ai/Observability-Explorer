/* Observability Lab UI: one YAML lab file (config + run: | commands) → terminal, alarm timelines, dashboard, pages and findings. */
window.LAB = (function () {
  const DEFAULTS = {
    obs: `# Lab file: pick a scenario, add config sections, then list commands under run.
# Scenarios: healthy, error-burst, slow-db, memory-leak, disk-full, traffic-spike, silent-failure
scenario: healthy
run: |
  aws cloudwatch list-metrics --namespace AWS/ApplicationELB
  aws cloudwatch get-metric-statistics --namespace AWS/ApplicationELB --metric-name RequestCount --statistics Sum --period 600
  aws logs tail /app/orders-api --since 1m
`
  };
  const SEVORD = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
  const SEVCLS = { CRITICAL: 'bad', HIGH: 'bad', MEDIUM: 'skip', LOW: 'skip' };
  const modeOf = () => 'obs';
  function run(mode, text, ch) { return OBSLAB.run(text, ch || {}); }
  const fmt = v => v == null ? '-' : Math.abs(v) >= 100 ? Math.round(v) : Math.abs(v) >= 1 ? +v.toFixed(2) : +v.toPrecision(2);
  // a small time-series chart: line of datapoints, dashed threshold, red bands while in ALARM
  function chart(esc, pts, opt) {
    const W = 340, H = 92, L = 34, T = 8, B = 18, w = W - L - 6, h = H - T - B;
    const vals = pts.map(p => p.v).filter(v => v != null);
    let lo = Math.min(0, ...vals, opt.thr != null ? opt.thr : Infinity), hi = Math.max(...vals, opt.thr != null ? opt.thr : -Infinity, 1e-9);
    if (!vals.length) { lo = 0; hi = opt.thr != null ? opt.thr * 2 || 1 : 1; }
    hi = hi + (hi - lo) * 0.08;
    const X = m => L + (m / 59) * w, Y = v => T + h - ((v - lo) / (hi - lo || 1)) * h;
    let bands = '';
    if (opt.byMin) { let s = null; opt.byMin.concat(['END']).forEach((st, m) => { if (st === 'ALARM' && s == null) s = m; if (st !== 'ALARM' && s != null) { bands += `<rect x="${X(s - 0.5)}" y="${T}" width="${X(m - 0.5) - X(s - 0.5)}" height="${h}" fill="#e11d48" opacity=".16"/>`; s = null; } }); }
    let d = '', pen = false;
    for (const p of pts) { const xm = (p.m + p.end) / 2; if (p.v == null) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${X(xm).toFixed(1)} ${Y(p.v).toFixed(1)} `; pen = true; }
    const dots = pts.filter(p => p.v != null).length < 16 ? pts.filter(p => p.v != null).map(p => `<circle cx="${X((p.m + p.end) / 2)}" cy="${Y(p.v)}" r="2.2" fill="${opt.color || '#2563eb'}"/>`).join('') : '';
    const thr = opt.thr != null ? `<line x1="${L}" x2="${L + w}" y1="${Y(opt.thr)}" y2="${Y(opt.thr)}" stroke="#e11d48" stroke-dasharray="4 3" stroke-width="1.2"/><text x="${L + w}" y="${Y(opt.thr) - 3}" text-anchor="end" font-size="9" fill="#e11d48">threshold ${fmt(opt.thr)}</text>` : '';
    const ticks = [0, 15, 30, 45, 59].map(m => `<text x="${X(m)}" y="${H - 4}" text-anchor="${m === 59 ? 'end' : 'middle'}" font-size="9" fill="currentColor" opacity=".55">09:${String(m).padStart(2, '0')}</text>`).join('');
    const yl = `<text x="${L - 4}" y="${T + 8}" text-anchor="end" font-size="9" fill="currentColor" opacity=".55">${fmt(hi)}</text><text x="${L - 4}" y="${T + h}" text-anchor="end" font-size="9" fill="currentColor" opacity=".55">${fmt(lo)}</text>`;
    const missing = pts.filter(p => p.v == null).length;
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;max-width:${W}px;display:block" role="img" aria-label="${esc(opt.title || 'chart')}"><rect x="${L}" y="${T}" width="${w}" height="${h}" fill="none" stroke="currentColor" opacity=".18"/>${bands}${thr}<path d="${d}" fill="none" stroke="${opt.color || '#2563eb'}" stroke-width="1.6"/>${dots}${ticks}${yl}</svg>` + (missing ? `<div style="font-size:10px;opacity:.65">${missing} of ${pts.length} periods have no datapoint (missing data)</div>` : '');
  }
  const stateColor = s => s === 'ALARM' ? '#e11d48' : s === 'OK' ? '#16a34a' : '#64748b';
  function stateStrip(byMin) { return `<svg viewBox="0 0 340 10" style="width:100%;max-width:340px;display:block;margin-top:3px">${byMin.map((s, m) => `<rect x="${34 + m * 300 / 60}" y="0" width="${300 / 60 + 0.3}" height="10" fill="${stateColor(s)}" opacity=".8"/>`).join('')}</svg>`; }
  function findingsHTML(esc, fs) {
    if (!fs || !fs.length) return `<div class="lh" style="margin:10px 0 2px">OBSERVABILITY REVIEW</div><div class="tr ok">✓ no findings</div>`;
    const s = fs.slice().sort((a, b) => SEVORD[a.sev] - SEVORD[b.sev]); const cnt = {}; s.forEach(f => cnt[f.sev] = (cnt[f.sev] || 0) + 1);
    return `<div class="lh" style="margin:10px 0 2px">OBSERVABILITY REVIEW <span>${Object.entries(cnt).map(([k, v]) => v + ' ' + k).join(' · ')}</span></div>` + s.map(f => `<div class="tr ${SEVCLS[f.sev]}"><b>${f.sev}</b> ${esc(f.msg)}<br><i>Fix: ${esc(f.fix)}</i></div>`).join('');
  }
  function renderResult(esc, r) {
    if (r.error) return `<div class="dec err">✕ LAB FILE REJECTED</div><pre class="slog">${esc(r.error)}</pre><div class="why">Fix the lab file: nothing was run.</div>`;
    const okc = r.results.filter(x => x.ok).length, firing = r.alarms.filter(a => a.state === 'ALARM').length;
    let h = `<div class="dec ${okc === r.results.length ? 'allow' : 'deny'}">${okc === r.results.length ? '✓ ALL COMMANDS SUCCEEDED' : `${okc}/${r.results.length} COMMANDS SUCCEEDED`}</div>
      <div class="why">scenario <b>${esc(r.config.scenario)}</b> · 09:00–09:59 UTC · ${r.alarms.length} alarm${r.alarms.length === 1 ? '' : 's'} (${firing} in ALARM now) · ${r.pages.length} page${r.pages.length === 1 ? '' : 's'} sent · ${r.findings.length} finding${r.findings.length === 1 ? '' : 's'}</div>`;
    if (r.results.length) h += `<div class="lh" style="margin:10px 0 2px">TERMINAL</div><pre class="slog" style="max-height:none">` + r.results.map(x => `<span style="color:#22c55e;font-weight:700">$</span> <b>${esc(x.cmd)}</b>\n${esc(x.out)}${x.ok ? '' : '\n<span style="color:#f87171">[exit 1]</span>'}`).join('\n\n') + '</pre>';
    if (r.alarms.length) h += `<details class="stp" open><summary class="tr">ALARMS (${r.alarms.length}) · red bands = time in ALARM</summary><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px;margin-top:6px">` + r.alarms.map(a => `<div style="border:1px solid var(--line);border-radius:6px;padding:6px 8px"><div style="font-size:11px;font-weight:700;display:flex;justify-content:space-between;gap:6px"><span>${esc(a.name)}${a.composite ? ' <i style="opacity:.6">(composite)</i>' : ''}</span><span style="color:${stateColor(a.state)}">${a.state}</span></div>` +
      (a.composite ? `<div style="font-size:10px;opacity:.7;margin:3px 0">${esc(a.cfg.rule || '')}</div>` : chart(esc, a.pts, { thr: a.threshold, byMin: a.byMin, title: a.name, color: '#2563eb' })) + stateStrip(a.byMin) + `<div style="font-size:10px;opacity:.75;margin-top:3px">${a.history.filter(x => x.to === 'ALARM').length ? 'ALARM at ' + a.history.filter(x => x.to === 'ALARM').map(x => OBSLAB.hhmm(x.m)).join(', ') : 'never fired'}</div></div>`).join('') + '</div></details>';
    if (r.dashboard) h += `<details class="stp" open><summary class="tr">DASHBOARD · ${esc(r.dashboard.name)} (${r.dashboard.widgets.length} widgets)</summary><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px;margin-top:6px">` + r.dashboard.widgets.map(w => { const a = w.alarm && r.alarms.find(x => x.name === w.alarm); return `<div style="border:1px solid var(--line);border-radius:6px;padding:6px 8px"><div style="font-size:11px;font-weight:700">${esc(w.title)}</div>` + chart(esc, w.pts, { thr: a ? a.threshold : null, byMin: a ? a.byMin : null, title: w.title, color: '#0d9488' }) + '</div>'; }).join('') + '</div></details>';
    h += `<div class="lh" style="margin:10px 0 2px">PAGES SENT (SNS)</div>` + (r.pages.length ? r.pages.map(p => `<div class="tr ${p.state === 'ALARM' ? (p.delivered ? 'bad' : 'skip') : 'ok'}"><b>${OBSLAB.hhmm(p.m)}</b> ${esc(p.alarm)} → ${p.state} → ${esc(p.action)} ${p.delivered ? '→ ' + esc(p.to.join(', ')) : '<b>(topic missing: nobody notified)</b>'}</div>`).join('') : `<div class="tr">no notifications sent this hour</div>`);
    return h + findingsHTML(esc, r.findings);
  }
  function render(body, l, api) {
    const ch = l.challenge || {}; const esc = api.esc;
    const saved = api.drafts[l.id]; const text = saved != null ? saved : (ch.starter != null ? ch.starter : DEFAULTS.obs);
    body.innerHTML = `<div class="lab dk"><div class="col"><div class="lh">lab.yaml <span>config + run: | · Ctrl+Enter runs</span></div><textarea id="labText" spellcheck="false">${esc(text)}</textarea></div>
      <div class="col"><div class="lh">OBSERVABILITY LAB <span>orders-api · 09:00–09:59 UTC</span></div>
        <div class="btnrow"><button class="btn" id="runBtn">▶ replay the hour</button><button class="btn ghost" id="resetBtn">RESET</button></div>
        <div id="labOut" class="labout"><span class="cm">Replays one hour of a production workload (ALB → 2 EC2 instances running orders-api → RDS orders-db and payments-api, plus SQS → Lambda invoice-worker and a nightly backup-job). Pick a scenario, add logging, metric_filters, alarms, a dashboard, tracing, prometheus or an slo, then run aws cloudwatch / aws logs / aws xray commands, promql '…', slo status or ssm i-0a1 df -h. Every run of the same file gives the same data.</span></div></div></div>` + api.taskBar(l);
    const ta = body.querySelector('#labText');
    ta.oninput = () => api.drafts[l.id] = ta.value;
    ta.onkeydown = e => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); body.querySelector('#runBtn').click(); }
      else if (e.key === 'Tab') { e.preventDefault(); const p = ta.selectionStart; ta.value = ta.value.slice(0, p) + '  ' + ta.value.slice(ta.selectionEnd); ta.selectionStart = ta.selectionEnd = p + 2; api.drafts[l.id] = ta.value; }
      else if (e.key === 'Enter') { const p = ta.selectionStart; const line = ta.value.slice(0, p).split('\n').pop(); let ind = (line.match(/^\s*/) || [''])[0]; if (/:\s*(\|)?\s*$/.test(line)) ind += '  '; e.preventDefault(); ta.value = ta.value.slice(0, p) + '\n' + ind + ta.value.slice(ta.selectionEnd); ta.selectionStart = ta.selectionEnd = p + 1 + ind.length; api.drafts[l.id] = ta.value; }
      e.stopPropagation();
    };
    const out = body.querySelector('#labOut');
    body.querySelector('#runBtn').onclick = () => {
      const r = run('obs', ta.value, ch);
      let h = renderResult(esc, r);
      if (ch.check) { let res; try { res = ch.check(r); } catch (e) { res = 'check error: ' + e.message; }
        if (res === true) { api.solve(l.id); h = `<div class="dec allow" style="margin-bottom:8px">✓ Challenge requirements met</div>` + h; }
        else h = `<div class="dec imp" style="margin-bottom:8px;font-size:12px">Challenge: ${esc(typeof res === 'string' ? res : 'not met yet')}</div>` + h; }
      out.innerHTML = h; out.scrollTop = 0;
    };
    body.querySelector('#resetBtn').onclick = () => { api.drafts[l.id] = null; render(body, l, api); };
  }
  return { render, run, DEFAULTS, modeOf };
})();
