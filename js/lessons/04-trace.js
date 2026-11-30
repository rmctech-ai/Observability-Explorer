window.TRACE_SCENE = { type: 'graph', nodes: [
  { id: 'user', x: 80, y: 250, icon: 'users', label: 'Customer', sub: 'GET /orders' },
  { id: 'alb', x: 250, y: 250, icon: 'firewall', label: 'ALB', sub: 'adds X-Amzn-Trace-Id' },
  { id: 'api', x: 450, y: 250, icon: 'server', label: 'orders-api', sub: 'segment' },
  { id: 'db', x: 680, y: 100, icon: 'disk', label: 'orders-db (RDS)', sub: 'subsegment: SQL' },
  { id: 'pay', x: 680, y: 400, icon: 'api', label: 'payments-api', sub: 'subsegment: HTTP' },
  { id: 'xray', x: 450, y: 420, icon: 'search', label: 'X-Ray / ADOT', sub: 'service map · traces' }
], edges: [{ a: 'user', b: 'alb' }, { a: 'alb', b: 'api' }, { a: 'api', b: 'db' }, { a: 'api', b: 'pay' }, { a: 'api', b: 'xray' }] };
window.PROM_SCENE = { type: 'graph', nodes: [
  { id: 'app', x: 90, y: 250, icon: 'server', label: 'orders-api', sub: 'GET /metrics' },
  { id: 'prom', x: 330, y: 250, icon: 'cpu', label: 'Prometheus', sub: 'AMP · scrape every 15 s' },
  { id: 'graf', x: 580, y: 100, icon: 'screen', label: 'Grafana', sub: 'Amazon Managed Grafana' },
  { id: 'am', x: 580, y: 400, icon: 'bell', label: 'Alertmanager', sub: 'rules → routes' },
  { id: 'you', x: 810, y: 250, icon: 'user', label: 'On-call', sub: 'Slack · PagerDuty' }
], edges: [{ a: 'app', b: 'prom' }, { a: 'prom', b: 'graf' }, { a: 'prom', b: 'am' }, { a: 'am', b: 'you' }, { a: 'graf', b: 'you' }] };

/* ============ 10 X-RAY ============ */
LESSONS.push({
  id: 'xray', num: 10, cat: 'trace', layer: 5, mins: 25, lab: 'obs',
  title: 'Distributed Tracing with X-Ray', short: 'Segments, service maps, sampling, OpenTelemetry',
  overview: `<p>Metrics show that <code>/orders</code> is slow; logs show slow requests. But <b>where</b> inside the request does the time go: the app code, the database, or another API? <b>AWS X-Ray</b> follows each sampled request with a <b>trace id</b> and records a timed <b>segment</b> per service and <b>subsegment</b> per call. The <b>service map</b> shows the whole system with latency and faults on every edge. Today most teams send traces through <b>OpenTelemetry</b> (the AWS Distro, ADOT).</p>`,
  hook: `<b>"One trace id, a timed segment per hop: follow the slowest bar."</b>`,
  why: `Microservices and serverless apps make "where is it slow?" hard. Tracing is how SREs find the guilty dependency in minutes instead of arguing between teams.`,
  scene: TRACE_SCENE,
  steps: [
    { t: 'Trace ids and propagation', sub: 'One id follows the request',
      body: `<p>The ALB adds an <code>X-Amzn-Trace-Id</code> header; the SDK reads it and passes it on every downstream call. Every service that sees the id records its part under the same trace. Without propagation you get disconnected fragments instead of one story.</p>`,
      analogy: `A <b>baggage tag</b> that stays on the suitcase through every airport.`,
      hook: `<b>Pass the trace id on every call.</b>`,
      words: ['trace id', 'X-Amzn-Trace-Id', 'context propagation', 'W3C traceparent'],
      flow: { from: 'alb', to: 'api', label: 'TRACE ID', detail: ['Root=1-675e…'], color: 'blue' }, focus: ['alb', 'api'],
      cmds: [{ c: 'curl -sI https://api.cloudops.example/orders | grep -i trace', o: 'x-amzn-trace-id: Root=1-675e30a0-8f2c1d6e9b4a7c3e5f0d2a1b', k: 'cli' }] },
    { t: 'Segments and subsegments', sub: 'Where the milliseconds go',
      body: `<p>Each service records a <b>segment</b> (orders-api: 2214 ms). Calls inside it become <b>subsegments</b> (orders-db SQL: 2140 ms, payments-api HTTP: 0 ms). Annotate segments with useful keys (route, version, customer tier) so you can filter traces later. Faults (5xx) and errors (4xx) are flagged per segment.</p>`,
      analogy: `A <b>receipt</b> listing every item, not just the total.`,
      hook: `<b>Longest bar = where the time went.</b>`,
      words: ['segment', 'subsegment', 'annotation', 'metadata', 'fault', 'error'],
      flow: { from: 'api', to: 'db', label: 'SQL 2140 ms', detail: ['SELECT * FROM orders WHERE customer_email = ?'], color: 'red' }, focus: ['api', 'db'],
      cmds: [{ c: "aws xray get-trace-summaries --filter-expression 'responsetime > 1'", o: '1-675e31a0-…  09:31  GET /orders → 200  2214 ms\n   orders-api       2214 ms ████████████████████████\n   orders-db (RDS)  2140 ms ███████████████████████', k: 'query' }] },
    { t: 'The service map', sub: 'Every dependency, health at a glance',
      body: `<p>X-Ray draws a <b>service map</b> from all the traces: nodes for services and dependencies, coloured by fault rate, with average and p99 latency. During an incident it often points straight at the red node. <code>aws xray get-service-graph</code> returns the same data.</p>`,
      analogy: `A <b>traffic map</b> where the jammed road is red.`,
      hook: `<b>Red node on the map = start there.</b>`,
      words: ['service map', 'service graph', 'edge', 'node', 'fault rate'],
      flow: { from: 'api', to: 'xray', label: 'MAP', detail: ['orders-db p99 2.6 s'], color: 'purple' }, focus: ['xray'],
      cmds: [{ c: 'aws xray get-service-graph', o: 'Service         | Traces | Avg ms | p99 ms | Faults\norders-api      | 610    | 918    | 2620   | 1.8%\norders-db (RDS) | 492    | 1102   | 2570   | 0.4%', k: 'query' }] },
    { t: 'Sampling', sub: 'Don\'t trace everything',
      body: `<p>Tracing every request costs money and adds overhead. X-Ray's default rule keeps the <b>first request each second</b> plus <b>5%</b> of the rest, which is plenty to find patterns. Raise sampling for a rare route while debugging; never run 100% in production at scale.</p>`,
      analogy: `A <b>quality inspector</b> checks a sample of bottles, not every one.`,
      hook: `<b>1 per second + 5% is enough.</b>`,
      words: ['sampling rule', 'reservoir', 'fixed rate', 'overhead'],
      flow: { from: 'xray', to: 'api', label: 'SAMPLE', detail: ['reservoir 1/s + 5%'], color: 'gray' }, focus: ['xray'],
      cmds: [{ c: 'aws xray get-sampling-rules --query "SamplingRuleRecords[].SamplingRule.[RuleName,ReservoirSize,FixedRate]"', o: '[["Default", 1, 0.05]]', k: 'aws' }] },
    { t: 'OpenTelemetry and ADOT', sub: 'One standard for all signals',
      body: `<p><b>OpenTelemetry</b> is the vendor-neutral standard for traces, metrics and logs. Instrument once with the OTel SDK, send to the <b>AWS Distro for OpenTelemetry</b> collector, and export to X-Ray, CloudWatch or another backend without changing code. Lambda: turn on active tracing or add the ADOT layer.</p>`,
      analogy: `A <b>universal plug adapter</b>: one plug, any socket.`,
      hook: `<b>Instrument with OTel, export anywhere.</b>`,
      words: ['OpenTelemetry', 'ADOT', 'collector', 'exporter', 'active tracing'],
      flow: { from: 'api', to: 'xray', label: 'OTLP', detail: ['ADOT collector → X-Ray'], color: 'green' }, focus: ['api', 'xray'],
      cmds: [{ c: 'aws lambda update-function-configuration --function-name invoice-worker --tracing-config Mode=Active', o: '{ "TracingConfig": { "Mode": "Active" } }', k: 'aws' }] }
  ],
  summary: { title: 'You can find the slow hop', sub: 'trace id · segments · service map · sampling · OTel', text: `<p>A trace id propagates through every call; each service records a segment and each call a subsegment, so the longest bar shows where time went. The service map summarises health per dependency. Sample about 1/second plus 5%, and instrument with OpenTelemetry (ADOT) so you can export anywhere.</p>` },
  quiz: [
    { q: 'What links the pieces of one request across services?', a: ['The log group', 'A propagated trace id header', 'The metric namespace', 'The instance id'], c: 1, why: 'X-Amzn-Trace-Id / traceparent.', w: ['No.', null, 'No.', 'Different per service.'] },
    { q: 'A trace shows orders-api 2214 ms and its orders-db subsegment 2140 ms. Where is the problem?', a: ['The ALB', 'The database call', 'The customer\'s browser', 'X-Ray'], c: 1, why: 'Almost all the time is in the SQL call.', w: ['Not in the trace.', null, 'Not measured here.', 'No.'] },
    { q: 'Default X-Ray sampling?', a: ['Every request', 'First request each second plus 5% of the rest', 'None', '50%'], c: 1, why: 'Reservoir plus fixed rate.', w: ['Too expensive.', null, 'No.', 'No.'] },
    { q: 'Why instrument with OpenTelemetry?', a: ['It is required by AWS', 'Vendor-neutral: change the backend without changing code', 'It replaces logs', 'It is only for Java'], c: 1, why: 'Portability.', w: ['Not required.', null, 'It complements them.', 'Many languages.'] }
  ],
  challenge: {
    task: 'Scenario slow-db: /orders is slow. Turn on X-Ray tracing with sampling_rate 0.05 (the starter traces 100%, which is a cost finding), then (1) show the service graph and (2) list traces with --filter-expression \'responsetime > 1 AND service("orders-db")\' to prove the database call is where the time goes. The trace query must return traces, and there must be no tracing finding.',
    starter: `scenario: slow-db
tracing:
  enabled: false
  sampling_rate: 1.0
run: |
  aws xray get-trace-summaries --filter-expression 'responsetime > 1'
`,
    hint: `scenario: slow-db
tracing:
  enabled: true
  sampling_rate: 0.05
run: |
  aws xray get-service-graph
  aws xray get-trace-summaries --since 20m --filter-expression 'responsetime > 1 AND service("orders-db")'
`,
    check: r => {
      const w = O.why(r); if (w) return w;
      if (r.config.scenario !== 'slow-db') return 'keep scenario: slow-db';
      if (!r.config.tracing.enabled) return 'tracing: { enabled: true }';
      if (O.find(r, /X-Ray samples/)) return 'lower sampling_rate to 0.05';
      if (!O.okCmd(r, /xray get-service-graph/)) return 'run aws xray get-service-graph';
      if (!O.q(r, 'traces', q => /responsetime\s*>\s*1/i.test(q.filter) && /service\("orders-db/i.test(q.filter) && q.matched > 0).length) return 'filter traces with responsetime > 1 AND service("orders-db") and get matches';
      return true;
    }
  },
  next: `CloudWatch and X-Ray are AWS's tools. Many teams (especially on Kubernetes/EKS) use Prometheus and Grafana instead. Next: PromQL.`,
  cheat: [['X-Amzn-Trace-Id / traceparent', 'propagation'], ['aws xray get-service-graph', 'service map'], ["--filter-expression 'responsetime > 1 AND service(\"orders-db\")'", 'find slow traces'], ['reservoir 1/s + 5%', 'sampling'], ['--tracing-config Mode=Active · ADOT', 'turn it on']]
});

/* ============ 11 PROMETHEUS & GRAFANA ============ */
LESSONS.push({
  id: 'prometheus', num: 11, cat: 'trace', layer: 5, mins: 25, lab: 'obs',
  title: 'Prometheus, PromQL & Grafana', short: 'Counters, rate(), sum by, histogram_quantile',
  overview: `<p><b>Prometheus</b> pulls (scrapes) metrics from a <code>/metrics</code> endpoint every few seconds and stores them as labelled time series. You query with <b>PromQL</b>, draw with <b>Grafana</b>, and alert with <b>Alertmanager</b>. On AWS the managed versions are <b>Amazon Managed Service for Prometheus</b> (AMP) and <b>Amazon Managed Grafana</b> (AMG). It's the standard on Kubernetes and EKS, so it appears in many cloud and DevOps job posts.</p>`,
  hook: `<b>"rate() the counter, sum by the label, histogram_quantile the buckets."</b>`,
  why: `If a job post says EKS, it probably means Prometheus and Grafana too. Four PromQL patterns cover most dashboards and alerts.`,
  scene: PROM_SCENE,
  steps: [
    { t: 'Pull model and labels', sub: 'Scrape /metrics',
      body: `<p>Your app exposes text like <code>http_requests_total{route="/checkout",status="502"} 1874</code>. Prometheus scrapes it on a schedule. The <b>labels</b> in braces work like CloudWatch dimensions, and the same cardinality warning applies: never put user ids in labels. <code>up</code> is 1 when a target was scraped successfully.</p>`,
      analogy: `A <b>meter reader</b> visiting every house on a schedule.`,
      hook: `<b>Prometheus pulls; labels are dimensions.</b>`,
      words: ['scrape', '/metrics', 'label', 'target', 'up'],
      flow: { from: 'prom', to: 'app', label: 'SCRAPE', detail: ['GET /metrics every 15 s'], color: 'blue' }, focus: ['app', 'prom'],
      cmds: [{ c: "promql 'up'", o: 'up{instance="i-0a1", job="orders-api"}  1\nup{instance="i-0b2", job="orders-api"}  1', k: 'query' }] },
    { t: 'Counters and rate()', sub: 'Never graph a raw counter',
      body: `<p>A <b>counter</b> only goes up (total requests since start), so its raw value is useless on a graph. <code>rate(http_requests_total[5m])</code> gives per-second increase over the last 5 minutes; <code>increase(…[1h])</code> gives the total added in an hour. Always wrap counters in <code>rate()</code> or <code>increase()</code>.</p>`,
      analogy: `A car's <b>odometer</b> (counter) vs its <b>speedometer</b> (rate).`,
      hook: `<b>Counter → rate(x[5m]).</b>`,
      words: ['counter', 'gauge', 'rate()', 'increase()', 'range vector'],
      flow: { from: 'prom', to: 'graf', label: 'rate()', detail: ['2 req/s per route'], color: 'teal' }, focus: ['prom'],
      cmds: [{ c: "promql 'sum(rate(http_requests_total[5m]))'", o: '{}  2', k: 'query' }] },
    { t: 'sum by and ratios', sub: 'Error ratio per route',
      body: `<p><code>sum by (route) (rate(http_requests_total{status=~"5.."}[5m])) / sum by (route) (rate(http_requests_total[5m]))</code> is the error ratio per route. <code>=~</code> matches a regex (<code>5..</code> = any 5xx). Dividing two vectors matches series with the same labels, here the same route.</p>`,
      analogy: `<b>Failed exams ÷ total exams</b>, per class.`,
      hook: `<b>sum by (route) errors ÷ sum by (route) all.</b>`,
      words: ['sum by', 'label matcher', '=~', 'vector division', 'error ratio'],
      flow: { from: 'prom', to: 'am', label: 'RATIO', detail: ['/checkout 0.40'], color: 'red' }, focus: ['prom', 'am'],
      cmds: [{ c: "promql 'sum by (route) (rate(http_requests_total{status=~\"5..\"}[5m])) / sum by (route) (rate(http_requests_total[5m]))'", o: '{route="/products"}  0\n{route="/orders"}  0\n{route="/checkout"}  0.4019', k: 'query' }] },
    { t: 'Histograms and p99', sub: 'histogram_quantile',
      body: `<p>Latency is exported as a <b>histogram</b>: counters per bucket (<code>le="0.25"</code>, <code>le="1"</code>, …). <code>histogram_quantile(0.99, sum by (le, route) (rate(http_request_duration_seconds_bucket[5m])))</code> estimates the p99 per route. Keep <code>le</code> in the <code>by</code> clause or the buckets are lost.</p>`,
      analogy: `Counting runners crossing the <b>1-minute, 2-minute, 5-minute</b> marks to estimate the slowest 1%.`,
      hook: `<b>histogram_quantile(0.99, sum by (le) (rate(…_bucket[5m]))).</b>`,
      words: ['histogram', 'bucket', 'le', 'histogram_quantile()', 'p99'],
      flow: { from: 'prom', to: 'graf', label: 'p99', detail: ['/checkout 2.29 s'], color: 'amber' }, focus: ['graf'],
      cmds: [{ c: "promql 'histogram_quantile(0.99, sum by (le, route) (rate(http_request_duration_seconds_bucket[5m])))'", o: '{route="/orders"}  0.2412\n{route="/products"}  0.2273\n{route="/checkout"}  2.4012', k: 'query' }] },
    { t: 'Grafana, alerts and AWS', sub: 'AMP, AMG, Alertmanager',
      body: `<p>Grafana panels run PromQL and can also read CloudWatch, X-Ray and Logs, so one dashboard can mix sources. Alert rules (PromQL + <code>for: 5m</code>, Prometheus's version of M of N) go to Alertmanager, which groups, silences and routes them. On EKS, use AMP for storage and AMG for dashboards with IAM Identity Center sign-in.</p>`,
      analogy: `Prometheus is the <b>recorder</b>, Grafana the <b>TV screen</b>, Alertmanager the <b>dispatcher</b>.`,
      hook: `<b>PromQL in Grafana; for: 5m in alert rules.</b>`,
      words: ['Grafana', 'Alertmanager', 'for:', 'AMP', 'AMG'],
      flow: { from: 'am', to: 'you', label: 'ALERT', detail: ['CheckoutErrors for 5m'], color: 'green' }, focus: ['am', 'you'],
      cmds: [{ c: 'cat alerts.yaml', o: 'groups:\n- name: orders\n  rules:\n  - alert: CheckoutErrors\n    expr: sum(rate(http_requests_total{route="/checkout",status=~"5.."}[5m])) / sum(rate(http_requests_total{route="/checkout"}[5m])) > 0.05\n    for: 5m', k: 'conf' }] }
  ],
  summary: { title: 'You speak PromQL', sub: 'scrape · rate() · sum by · ratios · histogram_quantile', text: `<p>Prometheus scrapes labelled series; wrap counters in rate() or increase(); aggregate with sum by (label); divide matched vectors for ratios; estimate percentiles with histogram_quantile over bucket rates, keeping le. Grafana draws it, Alertmanager routes alerts, AMP and AMG run it for you on AWS.</p>` },
  quiz: [
    { q: 'Why wrap http_requests_total in rate()?', a: ['It is a counter that only goes up', 'rate() makes it cheaper', 'Required syntax for all metrics', 'To remove labels'], c: 0, why: 'You want the speed, not the odometer.', w: [null, 'No.', 'Gauges don\'t need it.', 'No.'] },
    { q: 'What does status=~"5.." match?', a: ['Only 500', 'Any 5xx status', 'Status 5', 'Nothing'], c: 1, why: '=~ is a regex match.', w: ['No.', null, 'No.', 'No.'] },
    { q: 'What must stay in the by() clause for histogram_quantile?', a: ['instance', 'le', 'job', 'status'], c: 1, why: 'The bucket boundaries.', w: ['Optional.', null, 'Optional.', 'Optional.'] },
    { q: 'AWS managed service for Prometheus storage?', a: ['Amazon Managed Service for Prometheus (AMP)', 'Amazon Redshift', 'AWS X-Ray', 'Amazon MQ'], c: 0, why: 'AMP.', w: [null, 'Data warehouse.', 'Tracing.', 'Message broker.'] }
  ],
  challenge: {
    task: 'Scenario error-burst, on Prometheus. Turn on prometheus, then run two PromQL queries: (1) the 5xx error ratio per route, sum by (route) of rate(...{status=~"5.."}[5m]) divided by sum by (route) of rate(...[5m]), where /checkout must come out above 0.1; and (2) the p99 latency per route with histogram_quantile(0.99, ...) over http_request_duration_seconds_bucket. The starter uses rate() without a range, which PromQL rejects.',
    starter: `scenario: error-burst
prometheus:
  enabled: false
run: |
  promql 'rate(http_requests_total)'
`,
    hint: `scenario: error-burst
prometheus:
  enabled: true
run: |
  promql 'sum by (route) (rate(http_requests_total{status=~"5.."}[5m])) / sum by (route) (rate(http_requests_total[5m]))'
  promql 'histogram_quantile(0.99, sum by (le, route) (rate(http_request_duration_seconds_bucket[5m])))'
`,
    check: r => {
      const w = O.why(r); if (w) return w;
      if (r.config.scenario !== 'error-burst') return 'keep scenario: error-burst';
      if (!r.config.prometheus.enabled) return 'prometheus: { enabled: true }';
      const pq = O.q(r, 'promql');
      const ratio = pq.find(q => /status\s*=~\s*"5/.test(q.expr) && /\//.test(q.expr) && q.result.vec && q.result.vec.some(e => e.labels.route === '/checkout' && e.v > 0.1));
      if (!ratio) return 'error ratio per route: sum by (route) (rate(...{status=~"5.."}[5m])) / sum by (route) (rate(...[5m])), with /checkout above 0.1';
      if (!pq.some(q => /histogram_quantile\(\s*0\.99/.test(q.expr) && /_bucket/.test(q.expr) && q.result.vec && q.result.vec.length && q.result.vec.every(e => !Number.isNaN(e.v)))) return 'p99: histogram_quantile(0.99, sum by (le, route) (rate(http_request_duration_seconds_bucket[5m])))';
      return true;
    }
  },
  next: `You can measure anything now. But what is "good enough"? Next: SLIs, SLOs and error budgets, the way Google SRE decides when to page and when to ship.`,
  cheat: [["rate(http_requests_total[5m])", 'counter → per second'], ['sum by (route) (…)', 'aggregate'], ['{status=~"5.."}', 'regex label match'], ['histogram_quantile(0.99, sum by (le) (rate(x_bucket[5m])))', 'p99'], ['for: 5m', 'alert must hold'], ['AMP · AMG · Alertmanager', 'AWS managed stack']]
});
