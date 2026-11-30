window.LESSONS = window.LESSONS || [];
/* challenge helpers (shared by every lesson file) */
window.O = {
  why: r => r.error ? 'the lab file is rejected: ' + r.error.split('\n').slice(0, 2).join(' ') : null,
  cmd: (r, re) => r.results.find(x => re.test(x.cmd)),
  okCmd: (r, re) => r.results.find(x => re.test(x.cmd) && x.ok),
  q: (r, kind, fn) => (r.queries || []).filter(q => q.kind === kind && (!fn || fn(q))),
  alarm: (r, fn) => r.alarms.find(fn),
  watches: (a, re) => re.test([a.cfg.metric, ...Object.values(a.cfg.metrics || {}).map(m => m.metric || m)].filter(Boolean).map(String).join(' ')),
  firstAlarm: a => { const h = a.history.find(x => x.to === 'ALARM'); return h ? h.m : null; },
  sev: (r, lv) => (r.findings || []).filter(f => lv.includes(f.sev)).sort((a, b) => ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].indexOf(a.sev) - ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].indexOf(b.sev)),
  find: (r, re) => (r.findings || []).find(f => re.test(f.msg))
};
window.PIPE_SCENE = { type: 'graph', nodes: [
  { id: 'app', x: 90, y: 250, icon: 'server', label: 'orders-api', sub: 'EC2 i-0a1 · i-0b2' },
  { id: 'agent', x: 280, y: 100, icon: 'gear', label: 'CloudWatch agent', sub: 'memory · disk · logs' },
  { id: 'logs', x: 280, y: 400, icon: 'log', label: 'CloudWatch Logs', sub: '/app/orders-api' },
  { id: 'cw', x: 480, y: 250, icon: 'cloud', label: 'CloudWatch Metrics', sub: 'namespaces · dimensions' },
  { id: 'alarm', x: 670, y: 100, icon: 'bell', label: 'Alarm', sub: 'threshold · M of N' },
  { id: 'dash', x: 670, y: 400, icon: 'screen', label: 'Dashboard', sub: 'golden signals' },
  { id: 'oncall', x: 830, y: 250, icon: 'user', label: 'On-call engineer', sub: 'SNS → email / chat' }
], edges: [{ a: 'app', b: 'agent' }, { a: 'app', b: 'logs' }, { a: 'app', b: 'cw' }, { a: 'agent', b: 'cw' }, { a: 'logs', b: 'cw' }, { a: 'cw', b: 'alarm' }, { a: 'cw', b: 'dash' }, { a: 'alarm', b: 'oncall' }, { a: 'dash', b: 'oncall' }] };
window.SIGNAL_SCENE = { type: 'graph', nodes: [
  { id: 'users', x: 90, y: 250, icon: 'users', label: 'Customers', sub: '"checkout is broken"' },
  { id: 'app', x: 320, y: 250, icon: 'server', label: 'orders-api', sub: 'v41 → v42 deploy' },
  { id: 'met', x: 580, y: 90, icon: 'cpu', label: 'Metrics', sub: 'WHAT: numbers over time' },
  { id: 'log', x: 580, y: 250, icon: 'log', label: 'Logs', sub: 'WHY: one line per event' },
  { id: 'trc', x: 580, y: 410, icon: 'search', label: 'Traces', sub: 'WHERE: one request, hop by hop' },
  { id: 'eng', x: 820, y: 250, icon: 'user', label: 'You', sub: 'ask any question' }
], edges: [{ a: 'users', b: 'app' }, { a: 'app', b: 'met' }, { a: 'app', b: 'log' }, { a: 'app', b: 'trc' }, { a: 'met', b: 'eng' }, { a: 'log', b: 'eng' }, { a: 'trc', b: 'eng' }] };

/* ============ 01 WHAT IS OBSERVABILITY ============ */
LESSONS.push({
  id: 'what-is', num: 1, cat: 'signals', layer: 1, mins: 15, lab: 'obs',
  title: 'What Is Observability?', short: 'Metrics, logs and traces: the three ways to see inside',
  overview: `<p>Monitoring tells you <b>that</b> something is wrong. Observability lets you ask <b>why</b>, even for problems nobody predicted. A system is observable when its outputs (metrics, logs and traces) let you understand what is happening inside without shipping new code. In this course you'll watch a real-looking production workload, <code>orders-api</code> on AWS, through all three signals, then build the alarms, dashboards and SLOs that page the right person at the right time.</p>`,
  hook: `<b>"Metrics say WHAT, logs say WHY, traces say WHERE."</b>`,
  why: `Cloud Engineer, SRE and support job posts ask for "monitoring and troubleshooting" in almost every description. On-call work starts with an alarm and ends with a root-cause analysis, and both depend on good signals.`,
  scene: SIGNAL_SCENE,
  steps: [
    { t: 'Monitoring vs observability', sub: 'Known problems vs new questions',
      body: `<p><b>Monitoring</b> watches things you already know can break: CPU over 80%, disk over 90%. <b>Observability</b> is the ability to answer questions you didn't plan for: "why are only checkouts from version v42 slow?" You need monitoring (alarms) <i>and</i> observability (rich signals you can slice).</p>`,
      analogy: `A car's <b>warning lights</b> are monitoring. A mechanic's <b>diagnostic computer</b> that can read any sensor is observability.`,
      hook: `<b>Monitoring: is it broken? Observability: why?</b>`,
      words: ['monitoring', 'observability', 'unknown unknowns', 'telemetry'],
      flow: { from: 'users', to: 'app', label: 'REQUESTS', detail: ['GET /orders', 'POST /checkout'], color: 'blue' }, focus: ['users', 'app'],
      cmds: [{ c: 'curl -s -o /dev/null -w "%{http_code} %{time_total}s\\n" https://api.cloudops.example/checkout', o: '502 2.031s', k: 'err' }] },
    { t: 'Metrics: what is happening', sub: 'Numbers over time, cheap and fast',
      body: `<p>A <b>metric</b> is a number measured over time: request count, error count, latency, CPU. Metrics are small and cheap to keep, perfect for graphs and alarms. They answer "<b>what</b> changed and when?" but not "for which user?" In AWS they live in <b>CloudWatch Metrics</b>.</p>`,
      analogy: `A <b>heart-rate monitor</b>: one number per second tells you something is wrong, not what caused it.`,
      hook: `<b>Metrics = numbers + time. Great for alarms.</b>`,
      words: ['metric', 'time series', 'datapoint', 'CloudWatch Metrics'],
      flow: { from: 'app', to: 'met', label: 'METRIC', detail: ['5XX_Count = 48 / 5 min'], color: 'amber' }, focus: ['met'],
      cmds: [{ c: 'aws cloudwatch get-metric-statistics --namespace AWS/ApplicationELB --metric-name HTTPCode_Target_5XX_Count --statistics Sum --period 300', o: 'Time  | Sum\n09:30 | 2\n09:35 | 48\n09:40 | 41', k: 'aws' }] },
    { t: 'Logs: why it happened', sub: 'One record per event, with context',
      body: `<p>A <b>log</b> is a timestamped record of one event: "POST /checkout returned 502 after 2000ms because PaymentClient timed out". Logs carry the detail metrics throw away. They answer "<b>why</b>?" They cost more to store and search, so you keep them for days or weeks, not forever. In AWS they live in <b>CloudWatch Logs</b>.</p>`,
      analogy: `The <b>flight recorder</b>: you read it after something goes wrong.`,
      hook: `<b>Logs = events + context. Great for "why?"</b>`,
      words: ['log event', 'log group', 'log stream', 'context'],
      flow: { from: 'app', to: 'log', label: 'LOG', detail: ['ERROR 502 PaymentClient timeout'], color: 'teal' }, focus: ['log'],
      cmds: [{ c: "aws logs filter-log-events --log-group-name /app/orders-api --filter-pattern 'ERROR' --since 10m", o: '96 matching events in the last 10 min\ni-0a1/app.log  … ERROR i-0a1 v42 req-31133fd3 POST /checkout 502 2011ms PaymentClient timeout after 2000ms', k: 'log' }] },
    { t: 'Traces: where the time went', sub: 'One request followed across services',
      body: `<p>A <b>trace</b> follows one request through every service it touches, with a timed <b>span</b> (segment) per hop: orders-api 2036 ms, of which payments-api 2000 ms. Traces answer "<b>where</b> is the slow or broken part?" in a distributed system. In AWS that's <b>X-Ray</b> (often fed by OpenTelemetry).</p>`,
      analogy: `A <b>parcel tracking page</b>: every depot the package passed through, with times.`,
      hook: `<b>Traces = one request, every hop, timed.</b>`,
      words: ['trace', 'span', 'segment', 'X-Ray', 'OpenTelemetry'],
      flow: { from: 'app', to: 'trc', label: 'TRACE', detail: ['payments-api 2000 ms FAULT'], color: 'purple' }, focus: ['trc'],
      cmds: [{ c: "aws xray get-trace-summaries --filter-expression 'fault = true'", o: '1-675e41a0-520c…  POST /checkout → 502  2036 ms\n   orders-api     2036 ms  FAULT\n   payments-api   2000 ms  FAULT', k: 'query' }] },
    { t: 'Put them together', sub: 'Alarm on metrics, explain with logs, locate with traces',
      body: `<p>The everyday loop: a <b>metric alarm</b> pages you ("5XX up"), <b>logs</b> tell you the error message and which version, <b>traces</b> show the dependency that is failing. Add the <b>four golden signals</b> (latency, traffic, errors, saturation) and you can watch any service. The rest of this course builds each piece.</p>`,
      analogy: `Smoke alarm (metric) → look around the house (logs) → follow the smoke to the room (trace).`,
      hook: `<b>Alarm → logs → traces → fix.</b>`,
      words: ['golden signals', 'latency', 'traffic', 'errors', 'saturation'],
      flow: { from: 'trc', to: 'eng', label: 'ANSWER', detail: ['v42 + payments-api timeout'], color: 'green' }, focus: ['met', 'log', 'trc', 'eng'],
      cmds: [{ c: 'aws cloudwatch describe-alarms --state-value ALARM', o: 'AlarmName     | State | Reason\nCheckout5xx   | ALARM | Threshold Crossed: 2 out of the last 3 datapoints…', k: 'aws' }] }
  ],
  summary: { title: 'You know the three signals', sub: 'metrics · logs · traces · golden signals', text: `<p>Metrics are cheap numbers over time for graphs and alarms (what). Logs are detailed event records (why). Traces follow one request across services (where). Monitoring watches known failures; observability lets you ask new questions. Watch latency, traffic, errors and saturation on every service.</p>` },
  quiz: [
    { q: 'Which signal is best for a cheap, always-on alarm on error count?', a: ['Logs', 'Metrics', 'Traces', 'Screenshots'], c: 1, why: 'Metrics are small numbers over time, ideal for alarms.', w: ['Logs can feed metrics, but alarms act on metrics.', null, 'Traces are sampled and per request.', 'No.'] },
    { q: 'You need the exact error message and request id of failed checkouts. Where do you look?', a: ['CPU metric', 'Logs', 'Billing', 'Route 53'], c: 1, why: 'Logs carry per-event detail.', w: ['A number has no message.', null, 'Not there.', 'Not there.'] },
    { q: 'A request is slow and touches 5 services. Which signal shows which hop is slow?', a: ['A trace', 'A log retention policy', 'An SNS topic', 'A metric filter'], c: 0, why: 'Traces time every hop of one request.', w: [null, 'That controls storage.', 'That delivers notifications.', 'That turns logs into metrics.'] },
    { q: 'Which is NOT one of the four golden signals?', a: ['Latency', 'Traffic', 'Errors', 'Region'], c: 3, why: 'The four are latency, traffic, errors and saturation.', w: ['It is one.', 'It is one.', 'It is one.', null] }
  ],
  challenge: {
    task: 'Checkout is failing in the error-burst scenario. Use all three signals: (1) a metric query on AWS/ApplicationELB HTTPCode_Target_5XX_Count, (2) a logs search that finds ERROR lines in /app/orders-api (tail or filter-log-events with a filter pattern), and (3) turn on X-Ray tracing and list traces with fault = true. All three must return data.',
    starter: `scenario: error-burst
run: |
  aws cloudwatch get-metric-statistics --namespace AWS/ApplicationELB --metric-name RequestCount --statistics Sum --period 300
`,
    hint: `scenario: error-burst
tracing:
  enabled: true
run: |
  aws cloudwatch get-metric-statistics --namespace AWS/ApplicationELB --metric-name HTTPCode_Target_5XX_Count --statistics Sum --period 300
  aws logs filter-log-events --log-group-name /app/orders-api --filter-pattern ERROR --since 30m
  aws xray get-trace-summaries --since 30m --filter-expression 'fault = true'
`,
    check: r => {
      const w = O.why(r); if (w) return w;
      if (r.config.scenario !== 'error-burst') return 'keep scenario: error-burst';
      if (!O.q(r, 'metric', q => q.name === 'HTTPCode_Target_5XX_Count' && q.rows.length).length) return 'run get-metric-statistics for HTTPCode_Target_5XX_Count (namespace AWS/ApplicationELB)';
      if (!O.q(r, 'filter', q => q.group === '/app/orders-api' && /ERROR/.test(q.pattern) && q.matched > 0).length) return 'search /app/orders-api for ERROR lines (filter-log-events or tail with --filter-pattern ERROR)';
      if (!r.config.tracing.enabled) return 'turn on tracing: { enabled: true }';
      if (!O.q(r, 'traces', q => /fault\s*=\s*true/i.test(q.filter) && q.matched > 0).length) return "list traces with --filter-expression 'fault = true'";
      return true;
    }
  },
  next: `You've seen the three signals. Next: metrics in depth, with namespaces, dimensions, statistics and the percentiles that averages hide.`,
  cheat: [['metrics = WHAT · logs = WHY · traces = WHERE', 'the three signals'], ['latency · traffic · errors · saturation', 'golden signals'], ['aws cloudwatch get-metric-statistics …', 'read a metric'], ["aws logs filter-log-events --filter-pattern ERROR", 'search logs'], ["aws xray get-trace-summaries --filter-expression 'fault = true'", 'find broken requests']]
});

/* ============ 02 CLOUDWATCH METRICS ============ */
LESSONS.push({
  id: 'cw-metrics', num: 2, cat: 'signals', layer: 2, mins: 20, lab: 'obs',
  title: 'CloudWatch Metrics & Percentiles', short: 'Namespaces, dimensions, periods, statistics, p99',
  overview: `<p>Every AWS service publishes metrics to <b>CloudWatch</b> for free: the ALB reports requests and response times, EC2 reports CPU, RDS reports latency. A metric is identified by a <b>namespace</b>, a <b>name</b> and its <b>dimensions</b>. When you read it you choose a <b>period</b> (bucket size) and a <b>statistic</b>. The most important lesson here: <b>averages lie</b>. Use percentiles (p99) for latency.</p>`,
  hook: `<b>"Namespace + name + dimensions. Period + statistic. p99, not average."</b>`,
  why: `"The site feels slow but the average looks fine" is a classic support ticket and a classic interview question. Percentiles are how you catch the 1% of users having a terrible time.`,
  scene: PIPE_SCENE,
  steps: [
    { t: 'Namespaces and names', sub: 'Where a metric lives',
      body: `<p>Metrics are grouped by <b>namespace</b>: <code>AWS/ApplicationELB</code>, <code>AWS/EC2</code>, <code>AWS/RDS</code>, <code>AWS/Lambda</code>, or your own like <code>OrdersApi</code>. Inside, each has a name: <code>RequestCount</code>, <code>CPUUtilization</code>. <code>aws cloudwatch list-metrics</code> shows what exists. Get the spelling exactly right; CloudWatch never guesses.</p>`,
      analogy: `Namespace = the <b>folder</b>, metric name = the <b>file</b>.`,
      hook: `<b>AWS/Service + MetricName.</b>`,
      words: ['namespace', 'metric name', 'list-metrics', 'AWS/ApplicationELB'],
      flow: { from: 'app', to: 'cw', label: 'PUBLISH', detail: ['AWS/EC2 CPUUtilization'], color: 'amber' }, focus: ['cw'],
      cmds: [{ c: 'aws cloudwatch list-metrics --namespace AWS/ApplicationELB', o: 'Namespace          | MetricName                | Dimensions\nAWS/ApplicationELB | RequestCount              | LoadBalancer=app/orders-alb/5f1c\nAWS/ApplicationELB | HTTPCode_Target_5XX_Count | LoadBalancer=app/orders-alb/5f1c\nAWS/ApplicationELB | TargetResponseTime        | LoadBalancer=app/orders-alb/5f1c', k: 'aws' }] },
    { t: 'Dimensions', sub: 'Which instance, which queue, which function',
      body: `<p>A <b>dimension</b> is a name/value pair that splits a metric: <code>InstanceId=i-0b2</code>, <code>FunctionName=invoice-worker</code>. <code>CPUUtilization</code> for i-0a1 and for i-0b2 are two separate time series. Filter with <code>--dimensions Name=InstanceId,Value=i-0b2</code> to look at one.</p>`,
      analogy: `The same thermometer reading, <b>labelled by room</b>.`,
      hook: `<b>Dimensions slice a metric: one series per value.</b>`,
      words: ['dimension', 'InstanceId', 'time series', '--dimensions'],
      flow: { from: 'agent', to: 'cw', label: 'DIMENSION', detail: ['InstanceId=i-0b2'], color: 'blue' }, focus: ['cw'],
      cmds: [{ c: 'aws cloudwatch get-metric-statistics --namespace AWS/EC2 --metric-name CPUUtilization --dimensions Name=InstanceId,Value=i-0b2 --statistics Maximum --period 900', o: 'Time  | Maximum\n09:00 | 35.2\n09:15 | 36.1\n09:30 | 34.8\n09:45 | 37.0', k: 'aws' }] },
    { t: 'Periods and statistics', sub: 'How datapoints are summarised',
      body: `<p>A <b>period</b> is the bucket size in seconds (60, 300, 3600). The <b>statistic</b> summarises the samples inside each bucket: <b>Sum</b> for counts, <b>Average</b>, <b>Maximum</b>, <b>Minimum</b>, <b>SampleCount</b>. Pick the statistic that matches the question: Sum of RequestCount, Maximum of CPU, never Average of an error count.</p>`,
      analogy: `Counting cars at a junction <b>per 5 minutes</b> (period) and asking for the <b>total</b> or the <b>busiest minute</b> (statistic).`,
      hook: `<b>Counts → Sum. Saturation → Maximum.</b>`,
      words: ['period', 'Sum', 'Average', 'Maximum', 'SampleCount'],
      flow: { from: 'cw', to: 'dash', label: 'SUM / 300s', detail: ['RequestCount 600 per 5 min'], color: 'teal' }, focus: ['cw', 'dash'],
      cmds: [{ c: 'aws cloudwatch get-metric-statistics --namespace AWS/ApplicationELB --metric-name RequestCount --statistics Sum --period 300', o: 'Time  | Sum\n09:00 | 600\n09:05 | 600\n09:10 | 600', k: 'aws' }] },
    { t: 'Why averages lie: p99', sub: 'Percentiles show the unhappy users',
      body: `<p>If 99 requests take 100 ms and one takes 10 s, the <b>average</b> is about 200 ms: "fine". The <b>p99</b> (99th percentile) is the time 99% of requests beat, here about 10 s: "1 in 100 customers waits 10 seconds". Use <code>--extended-statistics p99</code> for latency, and alarm on p95/p99, not on Average.</p>`,
      analogy: `"The average Filipino commute is fine" doesn't help the person <b>stuck for 3 hours</b>. p99 finds them.`,
      hook: `<b>Average hides pain. p99 shows it.</b>`,
      words: ['percentile', 'p50', 'p95', 'p99', 'tail latency', 'extended statistics'],
      flow: { from: 'cw', to: 'oncall', label: 'p99', detail: ['avg 0.33 s · p99 2.6 s'], color: 'red' }, focus: ['cw', 'oncall'],
      cmds: [{ c: 'aws cloudwatch get-metric-statistics --namespace AWS/ApplicationELB --metric-name TargetResponseTime --statistics Average --extended-statistics p99 --period 300', o: 'Time  | Average | p99\n09:25 | 0.11    | 0.37\n09:30 | 0.56    | 2.56\n09:35 | 0.58    | 2.61', k: 'aws' }] },
    { t: 'Follow the dependency', sub: 'App latency often comes from below',
      body: `<p>When the ALB's p99 jumps, check what the app depends on. <code>AWS/RDS ReadLatency</code>, <code>CPUUtilization</code> and <code>DatabaseConnections</code> tell you if the database is the bottleneck. Built-in metrics are free; EC2 basic monitoring reports every 5 minutes (detailed monitoring: every minute, paid).</p>`,
      analogy: `The cashier is slow because the <b>stock room</b> is slow.`,
      hook: `<b>Front slow? Check the back.</b>`,
      words: ['ReadLatency', 'DatabaseConnections', 'basic monitoring', 'detailed monitoring'],
      flow: { from: 'cw', to: 'alarm', label: 'RDS', detail: ['ReadLatency 1.1 s'], color: 'purple' }, focus: ['cw'],
      cmds: [{ c: 'aws cloudwatch get-metric-statistics --namespace AWS/RDS --metric-name ReadLatency --statistics Maximum --period 600', o: 'Time  | Maximum\n09:20 | 0.004\n09:30 | 1.13\n09:40 | 1.14', k: 'aws' }] }
  ],
  summary: { title: 'You can read any metric', sub: 'namespace · dimensions · period · statistic · p99', text: `<p>Find metrics with list-metrics, filter series with dimensions, pick a period and the statistic that matches the question (Sum for counts, Maximum for saturation, p99 for latency), and follow slow front ends to their dependencies.</p>` },
  quiz: [
    { q: 'Best statistic for "how many requests in 5 minutes"?', a: ['Average', 'Sum', 'Minimum', 'p99'], c: 1, why: 'Counts add up: Sum.', w: ['Average of a count per sample is meaningless here.', null, 'No.', 'Percentiles are for distributions like latency.'] },
    { q: 'Average latency is 200 ms but users complain. Which statistic reveals the problem?', a: ['SampleCount', 'p99', 'Sum', 'Minimum'], c: 1, why: 'p99 shows the slowest 1%.', w: ['That counts samples.', null, 'Sum of latency is not useful.', 'Shows the fastest.'] },
    { q: 'What makes CPUUtilization for i-0a1 a different series from i-0b2?', a: ['The namespace', 'The InstanceId dimension', 'The period', 'The region'], c: 1, why: 'Dimensions split one metric into series.', w: ['Same namespace.', null, 'Period is how you read it.', 'Same region.'] },
    { q: 'The ALB p99 jumps. Which metric checks whether the database is the cause?', a: ['AWS/RDS ReadLatency', 'AWS/S3 BucketSizeBytes', 'AWS/Billing EstimatedCharges', 'AWS/SNS NumberOfMessagesPublished'], c: 0, why: 'Database read latency.', w: [null, 'Storage size.', 'Cost.', 'Notifications.'] }
  ],
  challenge: {
    task: 'Scenario slow-db: users say /orders is slow, but someone only looked at the Average. Read TargetResponseTime (AWS/ApplicationELB) with both Average and the p99 extended statistic in one query, then confirm the cause with AWS/RDS ReadLatency (Maximum). Both queries must return datapoints.',
    starter: `scenario: slow-db
run: |
  aws cloudwatch get-metric-statistics --namespace AWS/ApplicationELB --metric-name TargetResponseTime --statistics Average --period 300
  aws cloudwatch get-metric-statistics --namespace AWS/EC2 --metric-name ReadLatency --statistics Maximum --period 300
`,
    hint: `scenario: slow-db
run: |
  aws cloudwatch get-metric-statistics --namespace AWS/ApplicationELB --metric-name TargetResponseTime --statistics Average --extended-statistics p99 --period 300
  aws cloudwatch get-metric-statistics --namespace AWS/RDS --metric-name ReadLatency --statistics Maximum --period 300
`,
    check: r => {
      const w = O.why(r); if (w) return w;
      if (r.config.scenario !== 'slow-db') return 'keep scenario: slow-db';
      const lat = O.q(r, 'metric', q => q.name === 'TargetResponseTime' && q.rows.length);
      if (!lat.length) return 'query AWS/ApplicationELB TargetResponseTime';
      if (!lat.some(q => q.stats.includes('Average') && q.stats.some(s => /^p99$/i.test(s)))) return 'ask for Average AND p99 in the same query (--statistics Average --extended-statistics p99)';
      if (!O.q(r, 'metric', q => q.ns === 'AWS/RDS' && q.name === 'ReadLatency' && q.rows.length).length) return 'ReadLatency lives in the AWS/RDS namespace (check the failed command)';
      return true;
    }
  },
  next: `Built-in EC2 metrics stop at CPU. Next: the CloudWatch agent for memory and disk, and your own custom metrics, without a surprise bill.`,
  cheat: [['aws cloudwatch list-metrics --namespace NS', 'what exists'], ['--dimensions Name=InstanceId,Value=i-0b2', 'one series'], ['--statistics Sum --period 300', 'counts per 5 min'], ['--extended-statistics p99', 'tail latency'], ['Sum=counts · Max=saturation · p99=latency', 'pick the statistic']]
});

/* ============ 03 AGENT & CUSTOM METRICS ============ */
LESSONS.push({
  id: 'agent-custom', num: 3, cat: 'signals', layer: 2, mins: 20, lab: 'obs',
  title: 'CloudWatch Agent & Custom Metrics', short: 'Memory, disk, EMF and the cardinality trap',
  overview: `<p>EC2 reports CPU, network and disk I/O from outside the instance, but it can't see inside the operating system: <b>memory and disk-space usage are missing</b>. The <b>CloudWatch agent</b> runs on the instance and publishes them (namespace <code>CWAgent</code>). For app-level numbers you publish <b>custom metrics</b>, best via the <b>Embedded Metric Format</b> (EMF) in your logs. And you'll learn the trap that ruins budgets: high-cardinality dimensions.</p>`,
  hook: `<b>"No agent, no memory metric. Dimensions must be few."</b>`,
  why: `"The instance died but CPU looked fine" is usually a memory leak or a full disk. Interviewers ask "how do you monitor memory on EC2?" The answer is the CloudWatch agent.`,
  scene: PIPE_SCENE,
  steps: [
    { t: 'What EC2 can and can\'t see', sub: 'The hypervisor view',
      body: `<p>EC2 metrics come from the hypervisor: <code>CPUUtilization</code>, <code>NetworkIn/Out</code>, <code>DiskReadOps</code>, <code>StatusCheckFailed</code>. Memory usage and free disk space are inside the guest OS, so AWS can't see them. A memory leak can kill an instance while CPU looks normal.</p>`,
      analogy: `Seeing a house <b>from the street</b>: lights on (CPU), cars moving (network). You can't see the <b>full fridge</b> (memory).`,
      hook: `<b>EC2 sees CPU, not RAM or disk space.</b>`,
      words: ['hypervisor metrics', 'StatusCheckFailed', 'guest OS', 'memory leak'],
      flow: { from: 'app', to: 'cw', label: 'EC2', detail: ['CPU 38% (looks fine)'], color: 'gray' }, focus: ['app', 'cw'],
      cmds: [{ c: 'aws cloudwatch list-metrics --namespace AWS/EC2 --metric-name MemoryUtilization', o: 'error: no metrics match', k: 'err' }] },
    { t: 'Install the CloudWatch agent', sub: 'Memory and disk from inside',
      body: `<p>The agent (installed with SSM or a user-data script) reads the OS and publishes <code>mem_used_percent</code> and <code>disk_used_percent</code> to the <code>CWAgent</code> namespace. It can also ship log files to CloudWatch Logs. The instance role needs the <code>CloudWatchAgentServerPolicy</code>.</p>`,
      analogy: `Putting a <b>sensor inside the fridge</b>.`,
      hook: `<b>Agent → CWAgent mem_used_percent · disk_used_percent.</b>`,
      words: ['CloudWatch agent', 'CWAgent', 'mem_used_percent', 'disk_used_percent', 'CloudWatchAgentServerPolicy'],
      flow: { from: 'agent', to: 'cw', label: 'CWAgent', detail: ['mem_used_percent 91%'], color: 'green' }, focus: ['agent'],
      cmds: [{ c: 'aws ssm send-command --document-name AWS-ConfigureAWSPackage --parameters action=Install,name=AmazonCloudWatchAgent --targets Key=tag:app,Values=orders-api', o: '{ "Command": { "Status": "Pending" } }', k: 'aws' }] },
    { t: 'Custom metrics', sub: 'Your own business and app numbers',
      body: `<p>Publish your own numbers: orders placed, payment failures, queue depth per tenant. <code>PutMetricData</code> works, but the easiest way from code is <b>EMF</b>: write a JSON log line in a special format and CloudWatch extracts the metric for you, so one log line is both a log and a metric.</p>`,
      analogy: `A shop counting <b>sales</b>, not just how busy the doors are.`,
      hook: `<b>EMF: log once, get a metric free.</b>`,
      words: ['custom metric', 'PutMetricData', 'Embedded Metric Format', 'EMF', 'Powertools'],
      flow: { from: 'logs', to: 'cw', label: 'EMF', detail: ['OrdersApi Latency Route=/checkout'], color: 'teal' }, focus: ['logs', 'cw'],
      cmds: [{ c: 'cat emf-line.json', o: '{"_aws":{"CloudWatchMetrics":[{"Namespace":"OrdersApi","Dimensions":[["Service","Route"]],"Metrics":[{"Name":"Latency","Unit":"Milliseconds"}]}]},"Service":"orders-api","Route":"/checkout","Latency":212}', k: 'conf' }] },
    { t: 'The cardinality trap', sub: 'Every dimension value is a new metric',
      body: `<p>Each unique combination of dimension values is a separate metric, billed at about <b>$0.30 per metric per month</b>. Use <code>Route</code> (3 values) as a dimension: 3 metrics. Use <code>requestId</code> (millions of values): millions of metrics and a shocking bill. High-cardinality ids belong in <b>logs and traces</b>, never in metric dimensions.</p>`,
      analogy: `Labelling jars by <b>fruit</b> (a few jars) vs by <b>each individual grape</b> (a warehouse of jars).`,
      hook: `<b>Ids go in logs, not dimensions.</b>`,
      words: ['cardinality', 'high cardinality', 'dimension', 'cost'],
      flow: { from: 'cw', to: 'oncall', label: 'BILL', detail: ['requestId dimension = ∞ metrics'], color: 'red' }, focus: ['cw'],
      cmds: [{ c: 'aws cloudwatch list-metrics --namespace Custom | wc -l', o: '1048577', k: 'err' }] },
    { t: 'Catch the leak', sub: 'Alarm on memory before the crash',
      body: `<p>With the agent running you can graph <code>mem_used_percent</code> per instance and alarm before the OOM killer strikes. A steady climb that never comes down is a <b>memory leak</b>. Restarting fixes the symptom; the alarm buys you time to find the bug.</p>`,
      analogy: `A <b>water-level gauge</b> on a leaking tank: you see the trend before the flood.`,
      hook: `<b>Steady climb, no drop = leak.</b>`,
      words: ['OOM killer', 'trend', 'memory alarm', 'restart'],
      flow: { from: 'cw', to: 'alarm', label: 'ALARM', detail: ['i-0b2 mem 91%'], color: 'amber' }, focus: ['alarm'],
      cmds: [{ c: 'aws cloudwatch get-metric-statistics --namespace CWAgent --metric-name mem_used_percent --dimensions Name=InstanceId,Value=i-0b2 --statistics Maximum --period 600', o: 'Time  | Maximum\n09:00 | 62.8\n09:20 | 79.0\n09:40 | 95.1\n09:50 | 99', k: 'aws' }] }
  ],
  summary: { title: 'You see inside the instance', sub: 'CloudWatch agent · CWAgent · EMF · cardinality', text: `<p>EC2 can't see memory or disk space; the CloudWatch agent publishes them to CWAgent. Publish app metrics with EMF log lines. Keep dimensions low-cardinality (Service, Route, Status) because every unique combination is a billed metric; put ids in logs and traces.</p>` },
  quiz: [
    { q: 'Why is there no memory metric for EC2 by default?', a: ['Memory is free', 'AWS sees the instance from the hypervisor, not inside the OS', 'It is in AWS/RDS', 'It needs a bigger instance'], c: 1, why: 'Memory usage lives inside the guest OS.', w: ['No.', null, 'Wrong service.', 'Size doesn\'t matter.'] },
    { q: 'Which namespace does the CloudWatch agent publish to by default?', a: ['AWS/EC2', 'CWAgent', 'AWS/Logs', 'Custom'], c: 1, why: 'CWAgent.', w: ['That is the hypervisor namespace.', null, 'No.', 'You choose Custom yourself.'] },
    { q: 'Which dimension is a cost disaster?', a: ['Route', 'Service', 'requestId', 'Status'], c: 2, why: 'Unique per request: infinite metrics.', w: ['Few values.', 'Few values.', null, 'Few values.'] },
    { q: 'Easiest way to publish custom metrics from a Lambda function?', a: ['Embedded Metric Format log lines', 'Email the numbers', 'Store them in S3', 'Add them to the function name'], c: 0, why: 'EMF: CloudWatch extracts metrics from structured logs.', w: [null, 'No.', 'Not a metric.', 'No.'] }
  ],
  challenge: {
    task: 'Scenario memory-leak: i-0b2 crashes around 09:54 but CPU looked normal. Turn on the CloudWatch agent with mem_used_percent and disk_used_percent, turn on EMF (logging.emf: true) for app metrics, remove the custom metric that uses requestId as a dimension, and read CWAgent mem_used_percent for i-0b2 (Maximum) so you can see it pass 90%. No HIGH findings allowed.',
    starter: `scenario: memory-leak
agent:
  enabled: false
custom_metrics:
  - namespace: Custom
    name: RequestLatency
    dimensions: [requestId]
alarms:
  - name: Api5xx
    metric: AWS/ApplicationELB HTTPCode_Target_5XX_Count
    stat: Sum
    period: 60
    threshold: 5
    treat_missing_data: notBreaching
    actions: [sns:oncall]
run: |
  aws cloudwatch get-metric-statistics --namespace AWS/EC2 --metric-name CPUUtilization --dimensions Name=InstanceId,Value=i-0b2 --statistics Maximum --period 600
`,
    hint: `scenario: memory-leak
agent:
  enabled: true
  metrics: [mem_used_percent, disk_used_percent]
logging:
  emf: true
alarms:
  - name: Api5xx
    metric: AWS/ApplicationELB HTTPCode_Target_5XX_Count
    stat: Sum
    period: 60
    threshold: 5
    treat_missing_data: notBreaching
    actions: [sns:oncall]
run: |
  aws cloudwatch get-metric-statistics --namespace CWAgent --metric-name mem_used_percent --dimensions Name=InstanceId,Value=i-0b2 --statistics Maximum --period 300
  aws cloudwatch list-metrics --namespace OrdersApi
`,
    check: r => {
      const w = O.why(r); if (w) return w;
      if (r.config.scenario !== 'memory-leak') return 'keep scenario: memory-leak';
      const a = r.config.agent; if (!a.enabled || !a.metrics.includes('mem_used_percent') || !a.metrics.includes('disk_used_percent')) return 'agent: { enabled: true, metrics: [mem_used_percent, disk_used_percent] }';
      if (!r.config.logging.emf) return 'set logging.emf: true';
      if (O.sev(r, ['HIGH', 'CRITICAL']).length) return 'fix the HIGH finding: ' + O.sev(r, ['HIGH', 'CRITICAL'])[0].msg;
      const q = O.q(r, 'metric', x => x.ns === 'CWAgent' && x.name === 'mem_used_percent' && x.rows.length);
      if (!q.length) return 'read CWAgent mem_used_percent for i-0b2 (--dimensions Name=InstanceId,Value=i-0b2)';
      if (!q.some(x => x.rows.some(row => row.slice(1).some(v => v >= 90)))) return 'use the Maximum statistic and a period that shows the climb past 90%';
      return true;
    }
  },
  next: `Metrics tell you something is wrong. Next, the logs that tell you why, written so machines can read them.`,
  cheat: [['agent → CWAgent mem_used_percent, disk_used_percent', 'inside the OS'], ['CloudWatchAgentServerPolicy', 'agent permissions'], ['EMF JSON log line → metric', 'custom metrics from code'], ['dimensions: Service, Route, Status', 'low cardinality'], ['ids → logs/traces, not dimensions', 'avoid the bill']]
});
