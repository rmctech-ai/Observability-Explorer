window.LOG_SCENE = { type: 'graph', nodes: [
  { id: 'app', x: 90, y: 250, icon: 'server', label: 'orders-api', sub: 'writes log lines' },
  { id: 'agent', x: 290, y: 250, icon: 'gear', label: 'Agent / Lambda runtime', sub: 'ships stdout & files' },
  { id: 'group', x: 500, y: 110, icon: 'folder', label: 'Log group', sub: '/app/orders-api · retention' },
  { id: 'stream', x: 500, y: 390, icon: 'log', label: 'Log streams', sub: 'i-0a1/app.log · i-0b2/app.log' },
  { id: 'insights', x: 730, y: 110, icon: 'search', label: 'Logs Insights', sub: 'fields | filter | stats' },
  { id: 'mf', x: 730, y: 390, icon: 'cpu', label: 'Metric filter', sub: 'logs → metric' }
], edges: [{ a: 'app', b: 'agent' }, { a: 'agent', b: 'group' }, { a: 'group', b: 'stream' }, { a: 'group', b: 'insights' }, { a: 'group', b: 'mf' }, { a: 'stream', b: 'mf' }] };

/* ============ 04 LOGS ============ */
LESSONS.push({
  id: 'logs', num: 4, cat: 'logs', layer: 3, mins: 20, lab: 'obs',
  title: 'CloudWatch Logs & Structured Logging', short: 'Groups, streams, retention, JSON logs, no secrets',
  overview: `<p>Logs land in <b>CloudWatch Logs</b>: a <b>log group</b> per application (<code>/app/orders-api</code>), a <b>log stream</b> per source (each instance or Lambda container). How you <i>write</i> logs decides how useful they are: <b>JSON</b> lines with consistent fields can be searched, counted and graphed; free text can only be grepped. You'll also set <b>retention</b> so you don't pay forever, and keep personal data and secrets <b>out</b> of logs.</p>`,
  hook: `<b>"JSON lines, INFO level, 30-day retention, no secrets."</b>`,
  why: `Good logs cut incident time from hours to minutes. Bad logs (text blobs, DEBUG noise, card numbers) cost money, slow you down and can be a data breach that has to be reported.`,
  scene: LOG_SCENE,
  steps: [
    { t: 'Groups and streams', sub: 'How CloudWatch organises logs',
      body: `<p>A <b>log group</b> holds all logs for one app or function and carries the settings: retention, encryption, metric filters, subscriptions. Inside, each source writes its own <b>log stream</b>. Lambda creates <code>/aws/lambda/&lt;function&gt;</code> for you; EC2 needs the CloudWatch agent to ship files like <code>/var/log/app/orders.log</code>.</p>`,
      analogy: `Group = the <b>filing cabinet</b> for one department; streams = one <b>drawer per employee</b>.`,
      hook: `<b>Group = settings. Stream = one source.</b>`,
      words: ['log group', 'log stream', '/aws/lambda/', 'log event'],
      flow: { from: 'agent', to: 'group', label: 'PutLogEvents', detail: ['/app/orders-api'], color: 'teal' }, focus: ['group', 'stream'],
      cmds: [{ c: 'aws logs describe-log-groups', o: 'logGroupName               | retentionInDays | kmsKeyId | storedEvents\n/app/orders-api            | never expire    | -        | 14400\n/aws/lambda/invoice-worker | 14              | -        | 3510', k: 'log' }] },
    { t: 'Structured (JSON) logs', sub: 'Fields, not sentences',
      body: `<p>Compare <code>ERROR checkout failed for user 1042 after 2011ms</code> with <code>{"level":"ERROR","route":"/checkout","status":502,"latencyMs":2011,"userId":"u-1042","requestId":"req-31133fd3"}</code>. The JSON version lets CloudWatch <b>discover fields</b> automatically, so you can filter <code>status &gt;= 500</code> and average <code>latencyMs</code>. Always include a <b>requestId</b> so you can follow one request through every log.</p>`,
      analogy: `A <b>form with labelled boxes</b> vs a handwritten letter.`,
      hook: `<b>Log JSON. Always include requestId.</b>`,
      words: ['structured logging', 'JSON', 'requestId', 'correlation id', 'field discovery'],
      flow: { from: 'app', to: 'agent', label: 'JSON', detail: ['{"status":502,"latencyMs":2011}'], color: 'green' }, focus: ['app'],
      cmds: [{ c: 'aws logs tail /app/orders-api --since 1m', o: 'i-0a1/app.log  {"timestamp":"2026-12-15T09:59:10.234Z","level":"ERROR","requestId":"req-31133fd3","route":"/checkout","status":502,"latencyMs":2011,"version":"v42","msg":"PaymentClient timeout after 2000ms (payments-api)"}', k: 'log' }] },
    { t: 'Log levels', sub: 'DEBUG, INFO, WARN, ERROR',
      body: `<p>Use <b>INFO</b> in production: one line per request plus WARN and ERROR events. <b>DEBUG</b> can double or triple your volume (and bill) and buries real errors in noise; switch it on briefly while investigating. Logging only ERROR is the opposite mistake: you lose the normal traffic you need to compare against.</p>`,
      analogy: `A <b>volume knob</b>: too low you miss things, too high you can't hear anything.`,
      hook: `<b>Prod = INFO. DEBUG only on purpose.</b>`,
      words: ['log level', 'DEBUG', 'INFO', 'WARN', 'ERROR', 'log volume'],
      flow: { from: 'agent', to: 'stream', label: 'INFO', detail: ['1 line / request'], color: 'blue' }, focus: ['stream'],
      cmds: [{ c: 'aws logs filter-log-events --log-group-name /app/orders-api --filter-pattern DEBUG --since 1m', o: '120 matching events in the last 1 min (showing 12)\n… DEBUG i-0a1 v41 req-1f2e cache lookup orders:u-1042', k: 'log' }] },
    { t: 'Retention and cost', sub: 'Never expire = pay forever',
      body: `<p>New log groups default to <b>Never expire</b>. You pay for ingestion (about $0.50/GB) and for storage every month after. Set retention to what you need (for example 30 days for app logs, longer for audit logs), and export to S3 (with lifecycle rules) if compliance needs years.</p>`,
      analogy: `Throwing away <b>old newspapers</b> instead of renting a warehouse for them.`,
      hook: `<b>Set retention on every log group.</b>`,
      words: ['retention', 'put-retention-policy', 'ingestion cost', 'export to S3'],
      flow: { from: 'group', to: 'stream', label: 'RETENTION', detail: ['30 days'], color: 'amber' }, focus: ['group'],
      cmds: [{ c: 'aws logs put-retention-policy --log-group-name /app/orders-api --retention-in-days 30', o: '', k: 'aws' }] },
    { t: 'Keep secrets and personal data out', sub: 'Logs are read by many people',
      body: `<p>Anyone with <code>logs:GetLogEvents</code> can read every line. Never log passwords, tokens, card numbers or emails. Log an opaque <code>userId</code> instead. If something sensitive must be logged, encrypt the group with a customer-managed <b>KMS key</b> and use data-protection policies to mask it. A card number in logs is a PCI incident.</p>`,
      analogy: `Don't write the <b>safe combination</b> in the visitors' book.`,
      hook: `<b>Log ids, never secrets or PII.</b>`,
      words: ['PII', 'PCI', 'masking', 'data protection policy', 'KMS'],
      flow: { from: 'app', to: 'group', label: 'MASK', detail: ['card=**** **** **** 4111'], color: 'red' }, focus: ['app', 'group'],
      cmds: [{ c: 'aws logs filter-log-events --log-group-name /app/orders-api --filter-pattern card= --since 5m', o: '0 matching events in the last 5 min', k: 'log' }] }
  ],
  summary: { title: 'Your logs are useful and safe', sub: 'group · stream · JSON · INFO · retention · no PII', text: `<p>Each app gets a log group (settings) with a stream per source. Write JSON lines with consistent fields and a requestId, at INFO in production. Set retention on every group, and never log secrets or personal data.</p>` },
  quiz: [
    { q: 'Where do you set retention?', a: ['On each log stream', 'On the log group', 'On the IAM role', 'In Route 53'], c: 1, why: 'Retention is a log-group setting.', w: ['Streams inherit the group settings.', null, 'No.', 'No.'] },
    { q: 'Why log JSON instead of plain text?', a: ['It is shorter', 'CloudWatch discovers the fields so you can filter and aggregate them', 'Text is not allowed', 'It encrypts the logs'], c: 1, why: 'Structured logs are queryable.', w: ['Often longer.', null, 'Text is allowed.', 'No.'] },
    { q: 'What is the default retention of a new log group?', a: ['1 day', '30 days', 'Never expire', '1 year'], c: 2, why: 'Never expire, so set it.', w: [null, null, null, null] },
    { q: 'Which field is safe to log?', a: ['cardNumber', 'password', 'userId (opaque id)', 'userEmail'], c: 2, why: 'An opaque id identifies the request without exposing personal data.', w: ['PCI data.', 'Secret.', null, 'Personal data.'] }
  ],
  challenge: {
    task: 'Scenario error-burst. The app logs DEBUG text lines that contain emails and card numbers and never expire. Fix logging: JSON format, INFO level, retention 30 days, fields [userId] only. Then prove JSON works: filter-log-events on /app/orders-api with the pattern { $.status >= 500 } must find events. No CRITICAL, HIGH or MEDIUM findings.',
    starter: `scenario: error-burst
logging:
  format: text
  level: DEBUG
  retention_days: never
  fields: [userId, userEmail, cardNumber]
alarms:
  - name: Api5xx
    metric: AWS/ApplicationELB HTTPCode_Target_5XX_Count
    stat: Sum
    period: 60
    threshold: 5
    treat_missing_data: notBreaching
    actions: [sns:oncall]
run: |
  aws logs filter-log-events --log-group-name /app/orders-api --filter-pattern '{ $.status >= 500 }' --since 10m
`,
    hint: `scenario: error-burst
logging:
  format: json
  level: INFO
  retention_days: 30
  fields: [userId]
alarms:
  - name: Api5xx
    metric: AWS/ApplicationELB HTTPCode_Target_5XX_Count
    stat: Sum
    period: 60
    threshold: 5
    treat_missing_data: notBreaching
    actions: [sns:oncall]
run: |
  aws logs filter-log-events --log-group-name /app/orders-api --filter-pattern '{ $.status >= 500 }' --since 10m
  aws logs describe-log-groups
`,
    check: r => {
      const w = O.why(r); if (w) return w;
      const bad = O.sev(r, ['CRITICAL', 'HIGH', 'MEDIUM']); if (bad.length) return 'fix: ' + bad[0].msg;
      if (String(r.config.logging.format).toLowerCase() !== 'json') return 'logging.format: json';
      if (String(r.config.logging.retention_days) !== '30') return 'logging.retention_days: 30';
      if (!O.q(r, 'filter', q => /^\{/.test(String(q.pattern).trim()) && /status/.test(q.pattern) && q.matched > 0).length) return 'run filter-log-events with the JSON pattern { $.status >= 500 } and get matches';
      return true;
    }
  },
  next: `Your logs are now structured. Next: Logs Insights, the query language that turns them into answers in seconds.`,
  cheat: [['aws logs describe-log-groups', 'groups + retention'], ['aws logs tail GROUP --since 10m', 'live view'], ["--filter-pattern '{ $.status >= 500 }'", 'JSON filter'], ['aws logs put-retention-policy --retention-in-days 30', 'stop paying forever'], ['JSON · INFO · requestId · no PII', 'logging rules']]
});

/* ============ 05 LOGS INSIGHTS ============ */
LESSONS.push({
  id: 'insights', num: 5, cat: 'logs', layer: 3, mins: 25, lab: 'obs',
  title: 'Logs Insights Queries', short: 'fields, filter, stats, bin, parse',
  overview: `<p><b>CloudWatch Logs Insights</b> is a pipe-based query language: each command transforms the results of the one before. With five commands (<code>fields</code>, <code>filter</code>, <code>stats</code>, <code>sort</code>, <code>limit</code>) plus <code>bin()</code> and <code>parse</code>, you can answer most incident questions in seconds: which route is failing, since when, on which version, how slow.</p>`,
  hook: `<b>"filter → stats … by … → sort desc → limit."</b>`,
  why: `During an incident, "show me the errors by route and version over time" is the question that finds bad deploys. Being fast with Insights is a visible skill in on-call rotations and support jobs.`,
  scene: LOG_SCENE,
  steps: [
    { t: 'fields and filter', sub: 'Pick columns, keep matching rows',
      body: `<p><code>fields @timestamp, route, status, latencyMs</code> chooses the columns. <code>filter status &gt;= 500</code> keeps only matching events; combine with <code>and</code>/<code>or</code>, match text with <code>like /timeout/</code>. Built-in fields start with <code>@</code>: <code>@timestamp</code>, <code>@message</code>, <code>@logStream</code>. JSON keys are discovered automatically.</p>`,
      analogy: `<b>Spreadsheet filters</b>: show these columns, only rows where status ≥ 500.`,
      hook: `<b>fields = columns. filter = rows.</b>`,
      words: ['fields', 'filter', '@timestamp', '@message', 'like'],
      flow: { from: 'group', to: 'insights', label: 'QUERY', detail: ['filter status >= 500'], color: 'blue' }, focus: ['insights'],
      cmds: [{ c: "aws logs start-query --log-group-name /app/orders-api --query-string 'fields @timestamp, route, status, msg | filter status >= 500 | limit 3'", o: '@timestamp               | route     | status | msg\n2026-12-15T09:59:58.228Z | /checkout | 502    | PaymentClient timeout after 2000ms', k: 'query' }] },
    { t: 'stats … by', sub: 'Count and group',
      body: `<p><code>stats count(*) as errors by route, version</code> groups the remaining events and counts each group. Other functions: <code>avg()</code>, <code>max()</code>, <code>min()</code>, <code>sum()</code>, <code>count_distinct()</code>, <code>pct(latencyMs, 99)</code>. Add <code>| sort errors desc</code> and the culprit is on the first row.</p>`,
      analogy: `A <b>pivot table</b> in one line.`,
      hook: `<b>stats count(*) by X | sort desc.</b>`,
      words: ['stats', 'count(*)', 'by', 'pct()', 'count_distinct()'],
      flow: { from: 'group', to: 'insights', label: 'GROUP', detail: ['/checkout v42 → 204'], color: 'purple' }, focus: ['insights'],
      cmds: [{ c: "aws logs start-query --log-group-name /app/orders-api --since 30m --query-string 'filter status >= 500 | stats count(*) as errors by route, version | sort errors desc'", o: 'route     | version | errors\n/checkout | v42     | 204\n/orders   | v42     | 4', k: 'query' }] },
    { t: 'Over time with bin()', sub: 'When did it start?',
      body: `<p><code>stats count(*) by bin(5m)</code> buckets events into 5-minute slots, which is how you find the exact start of an incident and line it up with a deploy. <code>pct(latencyMs, 99) by bin(10m)</code> shows latency over time straight from logs.</p>`,
      analogy: `A <b>timeline</b> of when the phone started ringing.`,
      hook: `<b>by bin(5m) = when did it start?</b>`,
      words: ['bin()', 'time series', 'start time', 'deploy correlation'],
      flow: { from: 'insights', to: 'mf', label: 'TIMELINE', detail: ['09:35 jump'], color: 'amber' }, focus: ['insights'],
      cmds: [{ c: "aws logs start-query --log-group-name /app/orders-api --query-string 'stats count(*) as n, pct(latencyMs, 99) as p99 by bin(10m)'", o: 'bin(10m)             | n    | p99\n2026-12-15T09:20:00Z | 1200 | 364\n2026-12-15T09:30:00Z | 1200 | 2024', k: 'query' }] },
    { t: 'parse text logs', sub: 'When the logs aren\'t JSON',
      body: `<p>Plain-text lines have no fields, only <code>@message</code>. <code>parse @message "* * * * req-* * * * *ms *" as ts, level, inst, ver, rid, method, route, status, latency, rest</code> cuts each line at the spaces and names the pieces, one name per <code>*</code>. It works, but it is fragile; the real fix is JSON logs.</p>`,
      analogy: `Cutting a sentence into <b>labelled pieces with scissors</b>.`,
      hook: `<b>parse "* * *" as a, b, c: one name per star.</b>`,
      words: ['parse', 'glob pattern', '@message', 'unstructured logs'],
      flow: { from: 'stream', to: 'insights', label: 'PARSE', detail: ['@message → fields'], color: 'teal' }, focus: ['stream', 'insights'],
      cmds: [{ c: "aws logs start-query --log-group-name /app/orders-api --query-string 'parse @message \"* * * * req-* * * * *ms *\" as ts, level, inst, ver, rid, method, route, status, latency, rest | filter level = \"WARN\" | stats count(*) by route'", o: 'route   | count(*)\n/orders | 1762', k: 'query' }] },
    { t: 'Cost and speed', sub: 'You pay per GB scanned',
      body: `<p>Insights charges about <b>$0.005 per GB scanned</b>. Narrow the time range (<code>--since 30m</code>) and the log groups you query. Save useful queries, and turn the ones you run every day into <b>metric filters</b> or dashboards instead of re-scanning.</p>`,
      analogy: `Searching <b>one shelf</b> instead of the whole library.`,
      hook: `<b>Narrow the time range first.</b>`,
      words: ['GB scanned', 'time range', 'saved queries', 'query cost'],
      flow: { from: 'insights', to: 'group', label: '30 min', detail: ['3,600 records scanned'], color: 'green' }, focus: ['group', 'insights'],
      cmds: [{ c: "aws logs start-query --log-group-name /app/orders-api --since 15m --query-string 'stats count(*) by status'", o: 'Logs Insights · /app/orders-api · 1800 records scanned', k: 'query' }] }
  ],
  summary: { title: 'You query logs like a pro', sub: 'fields · filter · stats by · bin · parse · sort', text: `<p>Chain commands with pipes: fields picks columns, filter keeps rows, stats aggregates by fields or bin(5m), sort and limit order the answer. Parse can name pieces of text logs, but JSON logs are better. Keep queries cheap with short time ranges.</p>` },
  quiz: [
    { q: 'Which query finds the route with the most 5xx errors?', a: ['fields route | limit 1', 'filter status >= 500 | stats count(*) as e by route | sort e desc', 'stats avg(status)', 'parse @message "*" as route'], c: 1, why: 'Filter, group and sort.', w: ['Doesn\'t count anything.', null, 'Meaningless.', 'Doesn\'t count.'] },
    { q: 'What does bin(5m) do?', a: ['Deletes old logs', 'Groups events into 5-minute time buckets', 'Limits to 5 results', 'Samples 5%'], c: 1, why: 'Time buckets.', w: ['No.', null, 'That is limit.', 'No.'] },
    { q: 'Your logs are plain text. How do you get a status field?', a: ['You can\'t', 'parse @message with a pattern', 'stats status', 'Change the region'], c: 1, why: 'parse names pieces of the message.', w: ['You can, with parse.', null, 'Fields must exist first.', 'No.'] },
    { q: 'How do you make Insights queries cheaper?', a: ['Query a shorter time range', 'Use more log groups', 'Use DEBUG logs', 'Remove retention'], c: 0, why: 'You pay per GB scanned.', w: [null, 'More data scanned.', 'More data.', 'More data stored.'] }
  ],
  challenge: {
    task: 'Scenario error-burst: checkout fails since about 09:35. With Logs Insights on /app/orders-api, (1) count 5xx errors by route and version, sorted so the worst is first (it should be /checkout on v42), and (2) show the p99 of latencyMs over time with bin(). The starter fails because the logs are plain text: fix that too.',
    starter: `scenario: error-burst
logging:
  format: text
run: |
  aws logs start-query --log-group-name /app/orders-api --query-string 'filter status >= 500 | stats count(*) as errors by route'
`,
    hint: `scenario: error-burst
logging:
  format: json
  retention_days: 30
run: |
  aws logs start-query --log-group-name /app/orders-api --since 30m --query-string 'filter status >= 500 | stats count(*) as errors by route, version | sort errors desc'
  aws logs start-query --log-group-name /app/orders-api --query-string 'stats pct(latencyMs, 99) as p99 by bin(5m)'
`,
    check: r => {
      const w = O.why(r); if (w) return w;
      if (r.config.scenario !== 'error-burst') return 'keep scenario: error-burst';
      const qs = O.q(r, 'insights');
      const top = qs.find(q => q.cols.includes('route') && q.cols.includes('version') && q.rows.length);
      if (!top) return 'count 5xx by route AND version (stats count(*) as errors by route, version); it needs results, and plain-text logs have no route field';
      if (!(top.rows[0][top.cols.indexOf('route')] === '/checkout' && top.rows[0][top.cols.indexOf('version')] === 'v42')) return 'sort so the worst group is first (| sort errors desc): /checkout v42 should be row 1';
      if (!/status\s*>=?\s*5/.test(top.query)) return 'filter to 5xx first (filter status >= 500)';
      if (!qs.some(q => /pct\(\s*latencyMs\s*,\s*99\s*\)/.test(q.query) && /bin\(/.test(q.query) && q.rows.length)) return 'second query: stats pct(latencyMs, 99) by bin(5m)';
      return true;
    }
  },
  next: `Running the same query every hour is a waste. Next: metric filters turn log lines into metrics you can graph and alarm on.`,
  cheat: [["fields @timestamp, route, status", 'columns'], ['filter status >= 500 and route = "/checkout"', 'rows'], ['stats count(*) as n by route, version', 'group'], ['stats pct(latencyMs, 99) by bin(5m)', 'over time'], ['parse @message "* * *" as a, b, c', 'text logs'], ['sort n desc | limit 10', 'top N']]
});

/* ============ 06 METRIC FILTERS ============ */
LESSONS.push({
  id: 'metric-filters', num: 6, cat: 'logs', layer: 3, mins: 20, lab: 'obs',
  title: 'Metric Filters: Logs → Metrics', short: 'Count log patterns and alarm on them',
  overview: `<p>Some important events only exist in logs: "slow query", "payment declined", "AccessDenied". A <b>metric filter</b> watches a log group, counts every line that matches a <b>filter pattern</b>, and publishes the count as a CloudWatch metric. Now you can graph it and alarm on it, and you pay nothing extra to scan logs again.</p>`,
  hook: `<b>"Pattern matches → metric +1 → alarm."</b>`,
  why: `Metric filters are the classic way to alarm on application errors and security events (the CIS AWS benchmark uses them on CloudTrail logs for root logins and policy changes).`,
  scene: LOG_SCENE,
  steps: [
    { t: 'What a metric filter does', sub: 'A counter attached to a log group',
      body: `<p>You attach the filter to a log group with a <b>pattern</b>, a <b>metric namespace and name</b>, and a <b>value</b> (usually 1 per match). From then on, every new matching line adds to the metric. It works on new events only; it doesn't backfill history.</p>`,
      analogy: `A <b>clicker counter</b> at the door that clicks for every person in a red shirt.`,
      hook: `<b>Filter = pattern + metric + value.</b>`,
      words: ['metric filter', 'filter pattern', 'metric value', 'no backfill'],
      flow: { from: 'group', to: 'mf', label: 'MATCH', detail: ['"slow query" → +1'], color: 'teal' }, focus: ['mf'],
      cmds: [{ c: 'aws logs put-metric-filter --log-group-name /app/orders-api --filter-name SlowQueries --filter-pattern \'"slow query"\' --metric-transformations metricName=SlowQueryCount,metricNamespace=OrdersApi,metricValue=1,defaultValue=0', o: '', k: 'aws' }] },
    { t: 'Text patterns', sub: 'Terms, phrases, OR and NOT',
      body: `<p>For text logs: <code>ERROR timeout</code> matches lines containing both words; <code>"slow query"</code> matches the exact phrase; <code>?ERROR ?FATAL</code> matches either; <code>-health</code> excludes. Matching is case-sensitive. Test a pattern first with <code>aws logs filter-log-events --filter-pattern</code>.</p>`,
      analogy: `<b>Search terms</b> in a mail app: all of these words, or any of them.`,
      hook: `<b>words = AND · ?word = OR · -word = NOT · "phrase".</b>`,
      words: ['term pattern', 'quoted phrase', '?OR', '-exclude', 'case-sensitive'],
      flow: { from: 'stream', to: 'mf', label: 'TEXT', detail: ['?ERROR ?FATAL'], color: 'amber' }, focus: ['stream', 'mf'],
      cmds: [{ c: "aws logs filter-log-events --log-group-name /app/orders-api --filter-pattern '\"slow query\"' --since 5m", o: '296 matching events in the last 5 min (showing 12)\ni-0b2/app.log  … WARN i-0b2 v41 req-8f3c GET /orders 200 2214ms slow query 2140ms: SELECT * FROM orders WHERE customer_email = ?', k: 'log' }] },
    { t: 'JSON patterns', sub: 'Match on fields',
      body: `<p>For JSON logs: <code>{ $.status >= 500 }</code>, <code>{ $.level = "ERROR" }</code>, <code>{ ($.route = "/checkout") && ($.latencyMs > 1000) }</code>. You can also publish a field as the value (<code>metricValue=$.latencyMs</code>). A JSON pattern never matches a plain-text line, which is a common reason a filter "doesn't work".</p>`,
      analogy: `Filtering a <b>spreadsheet column</b> instead of searching the whole page for words.`,
      hook: `<b>{ $.field op value } needs JSON logs.</b>`,
      words: ['$.field', 'JSON pattern', '&&', '||', 'metricValue=$.field'],
      flow: { from: 'group', to: 'mf', label: 'JSON', detail: ['{ $.status >= 500 }'], color: 'blue' }, focus: ['mf'],
      cmds: [{ c: "aws logs filter-log-events --log-group-name /app/orders-api --filter-pattern '{ $.route = \"/checkout\" && $.status >= 500 }' --since 10m", o: '86 matching events in the last 10 min', k: 'log' }] },
    { t: 'Default value 0', sub: 'Quiet minutes still count',
      body: `<p>With no matches, a metric filter publishes <b>nothing</b>, so the metric has gaps and alarms see "missing data". Set <b>defaultValue = 0</b> to publish a zero every minute instead. Then graphs are continuous and alarms evaluate normally.</p>`,
      analogy: `Writing "<b>0 sales today</b>" in the ledger instead of leaving the page blank.`,
      hook: `<b>defaultValue 0 → no gaps.</b>`,
      words: ['defaultValue', 'missing data', 'continuous metric'],
      flow: { from: 'stream', to: 'mf', label: '0', detail: ['every minute'], color: 'gray' }, focus: ['mf'],
      cmds: [{ c: 'aws cloudwatch get-metric-statistics --namespace OrdersApi --metric-name SlowQueryCount --statistics Sum --period 600', o: 'Time  | Sum\n09:00 | 0\n09:10 | 0\n09:20 | 0\n09:30 | 1795', k: 'aws' }] },
    { t: 'Alarm on it', sub: 'From a log line to a page',
      body: `<p>The filter's metric is a normal CloudWatch metric: alarm on it like any other. "More than 10 slow queries a minute for 3 minutes" catches a database problem before the error rate climbs. Keep metric filters for <b>stable</b> patterns; for ad-hoc questions use Insights.</p>`,
      analogy: `The red-shirt counter <b>rings a bell</b> when 10 come in at once.`,
      hook: `<b>Log pattern → metric → alarm → page.</b>`,
      words: ['alarm on metric filter', 'CIS benchmark', 'security events'],
      flow: { from: 'mf', to: 'insights', label: 'ALARM', detail: ['SlowQueries ≥ 10/min'], color: 'red' }, focus: ['mf'],
      cmds: [{ c: 'aws cloudwatch describe-alarms --state-value ALARM', o: 'AlarmName   | State | Reason\nSlowQueries | ALARM | Threshold Crossed: 3 out of the last 3 datapoints [59, 60, 61] were GreaterThanOrEqualToThreshold 10', k: 'aws' }] }
  ],
  summary: { title: 'Logs now drive metrics', sub: 'pattern · metric · defaultValue 0 · alarm', text: `<p>A metric filter counts matching log lines into a CloudWatch metric. Use text patterns for text logs and { $.field } patterns for JSON logs, test them with filter-log-events, set defaultValue 0 to avoid gaps, and alarm on the result.</p>` },
  quiz: [
    { q: 'Your filter { $.level = "ERROR" } never matches. The logs are plain text. Why?', a: ['Wrong region', 'JSON patterns only match JSON log events', 'Filters need DEBUG', 'You need X-Ray'], c: 1, why: 'Use a text term like ERROR, or switch to JSON logs.', w: ['No.', null, 'No.', 'No.'] },
    { q: 'What does defaultValue: 0 change?', a: ['Publishes 0 when nothing matched, so there are no gaps', 'Disables the filter', 'Resets the alarm', 'Deletes old logs'], c: 0, why: 'Continuous data.', w: [null, 'No.', 'No.', 'No.'] },
    { q: 'Which text pattern matches lines with ERROR or FATAL?', a: ['ERROR FATAL', '?ERROR ?FATAL', '-ERROR', '{ ERROR }'], c: 1, why: '? means any of.', w: ['That requires both.', null, 'That excludes.', 'Invalid.'] },
    { q: 'Does a new metric filter count events logged last week?', a: ['Yes', 'No, only new events', 'Only on Mondays', 'Only with KMS'], c: 1, why: 'No backfill; use Insights for history.', w: [null, null, null, null] }
  ],
  challenge: {
    task: 'Scenario slow-db (plain-text logs). The starter filter uses a JSON pattern, so it never matches. Fix the metric filter SlowQueries on /app/orders-api so it counts lines containing the phrase slow query into OrdersApi SlowQueryCount with default_value 0, and alarm SlowQueries (Sum ≥ 10 per 60 s, 3 of 3, actions: [sns:oncall]). The alarm must be in ALARM, first firing between 09:30 and 09:35. Test the pattern with filter-log-events too.',
    starter: `scenario: slow-db
metric_filters:
  - name: SlowQueries
    log_group: /app/orders-api
    pattern: '{ $.msg = "slow query*" }'
    metric_namespace: OrdersApi
    metric_name: SlowQueryCount
alarms:
  - name: SlowQueries
    metric: OrdersApi SlowQueryCount
    stat: Sum
    period: 60
    threshold: 10
    comparison: GreaterThanOrEqualToThreshold
    evaluation_periods: 3
    actions: [sns:oncall]
  - name: Api5xx
    metric: AWS/ApplicationELB HTTPCode_Target_5XX_Count
    stat: Sum
    period: 60
    threshold: 5
    treat_missing_data: notBreaching
    actions: [sns:oncall]
run: |
  aws cloudwatch describe-alarms
`,
    hint: `scenario: slow-db
metric_filters:
  - name: SlowQueries
    log_group: /app/orders-api
    pattern: '"slow query"'
    metric_namespace: OrdersApi
    metric_name: SlowQueryCount
    default_value: 0
alarms:
  - name: SlowQueries
    metric: OrdersApi SlowQueryCount
    stat: Sum
    period: 60
    threshold: 10
    comparison: GreaterThanOrEqualToThreshold
    evaluation_periods: 3
    actions: [sns:oncall]
  - name: Api5xx
    metric: AWS/ApplicationELB HTTPCode_Target_5XX_Count
    stat: Sum
    period: 60
    threshold: 5
    treat_missing_data: notBreaching
    actions: [sns:oncall]
run: |
  aws logs filter-log-events --log-group-name /app/orders-api --filter-pattern '"slow query"' --since 5m
  aws cloudwatch describe-alarms
`,
    check: r => {
      const w = O.why(r); if (w) return w;
      if (r.config.scenario !== 'slow-db') return 'keep scenario: slow-db';
      const f = r.config.metric_filters.find(x => x.metric_name === 'SlowQueryCount' && x.log_group === '/app/orders-api');
      if (!f) return 'keep the metric filter that publishes OrdersApi SlowQueryCount from /app/orders-api';
      const a = O.alarm(r, x => !x.composite && O.watches(x, /SlowQueryCount/));
      if (!a) return 'alarm on OrdersApi SlowQueryCount';
      if (a.state !== 'ALARM') return `the SlowQueryCount alarm is ${a.state}: the pattern must match the text lines (try '"slow query"')`;
      if (f.default_value == null || Number(f.default_value) !== 0) return 'set default_value: 0 on the filter';
      const m = O.firstAlarm(a); if (m < 30 || m > 35) return `the alarm first fired at ${OBSLAB.hhmm(m)}; expected between 09:30 and 09:35 (3 of 3 one-minute periods, threshold 10)`;
      if (+(a.cfg.evaluation_periods || 1) !== 3) return 'use evaluation_periods: 3';
      if (!O.q(r, 'filter', q => /slow query/.test(q.pattern) && q.matched > 0).length) return 'test the pattern with aws logs filter-log-events --filter-pattern \'"slow query"\'';
      return true;
    }
  },
  next: `You can now alarm on anything. Next: how alarms really work, with periods, M of N and the setting that decides whether a silent failure ever pages you.`,
  cheat: [["--filter-pattern '\"slow query\"'", 'text phrase'], ['?ERROR ?FATAL · -health', 'OR · NOT'], ["'{ $.status >= 500 }'", 'JSON field'], ['metricValue=1,defaultValue=0', 'count, no gaps'], ['aws logs filter-log-events', 'test the pattern first']]
});
