window.SLO_SCENE = { type: 'graph', nodes: [
  { id: 'users', x: 80, y: 250, icon: 'users', label: 'Users', sub: 'good vs bad requests' },
  { id: 'sli', x: 300, y: 110, icon: 'cpu', label: 'SLI', sub: 'good ÷ total' },
  { id: 'slo', x: 530, y: 110, icon: 'shield', label: 'SLO 99.9%', sub: 'over 30 days' },
  { id: 'budget', x: 530, y: 400, icon: 'clock', label: 'Error budget', sub: '0.1% ≈ 43 min / 30 d' },
  { id: 'burn', x: 790, y: 250, icon: 'bell', label: 'Burn-rate alarm', sub: 'fast 14.4× · slow 6×' }
], edges: [{ a: 'users', b: 'sli' }, { a: 'sli', b: 'slo' }, { a: 'slo', b: 'budget' }, { a: 'budget', b: 'burn' }, { a: 'sli', b: 'burn' }] };
window.GOV_SCENE = { type: 'graph', nodes: [
  { id: 'app', x: 90, y: 250, icon: 'server', label: 'orders-api', sub: 'what it writes' },
  { id: 'logs', x: 320, y: 110, icon: 'log', label: 'Log groups', sub: 'retention · KMS · masking' },
  { id: 'met', x: 320, y: 400, icon: 'cpu', label: 'Metrics', sub: 'cardinality' },
  { id: 'iam', x: 560, y: 110, icon: 'key', label: 'IAM', sub: 'who can read logs' },
  { id: 'bill', x: 560, y: 400, icon: 'list', label: 'Bill', sub: 'GB in · GB stored · metrics' },
  { id: 'audit', x: 800, y: 250, icon: 'shield', label: 'Review', sub: 'zero findings' }
], edges: [{ a: 'app', b: 'logs' }, { a: 'app', b: 'met' }, { a: 'logs', b: 'iam' }, { a: 'met', b: 'bill' }, { a: 'logs', b: 'bill' }, { a: 'iam', b: 'audit' }, { a: 'bill', b: 'audit' }] };
window.INCIDENT_SCENE = { type: 'graph', nodes: [
  { id: 'page', x: 80, y: 250, icon: 'bell', label: 'Page', sub: 'ErrorRate ALARM' },
  { id: 'met', x: 300, y: 100, icon: 'cpu', label: 'Metrics: what', sub: 'since when, how bad' },
  { id: 'log', x: 300, y: 400, icon: 'log', label: 'Logs: why', sub: 'error message, instance' },
  { id: 'host', x: 540, y: 100, icon: 'terminal', label: 'Host: confirm', sub: 'ssm df -h' },
  { id: 'fix', x: 540, y: 400, icon: 'gear', label: 'Mitigate', sub: 'stop the bleeding' },
  { id: 'rca', x: 790, y: 250, icon: 'book', label: 'RCA + prevention', sub: 'alarm earlier next time' }
], edges: [{ a: 'page', b: 'met' }, { a: 'page', b: 'log' }, { a: 'met', b: 'host' }, { a: 'log', b: 'host' }, { a: 'host', b: 'fix' }, { a: 'fix', b: 'rca' }] };

/* ============ 12 SLOs ============ */
LESSONS.push({
  id: 'slo', num: 12, cat: 'rel', layer: 6, mins: 25, lab: 'obs',
  title: 'SLIs, SLOs & Error Budgets', short: 'Decide what "reliable enough" means, then alert on burn rate',
  overview: `<p>100% reliability is impossible and not worth the cost. Instead, pick an <b>SLI</b> (a measure of good experience: the share of requests that are not 5xx, or faster than 300 ms), set an <b>SLO</b> (a target like 99.9% over 30 days), and treat the gap as an <b>error budget</b> (0.1% ≈ 43 minutes of failure per month). Then alert on how fast you are spending it: the <b>burn rate</b>. CloudWatch Application Signals can track SLOs for you.</p>`,
  hook: `<b>"SLI = good ÷ total. Budget = 100% − SLO. Page on fast burn."</b>`,
  why: `SLOs turn arguments ("is it reliable enough?") into numbers that product and engineering agree on. Burn-rate alerting is how modern SRE teams page less and catch more.`,
  scene: SLO_SCENE,
  steps: [
    { t: 'SLI: measure good experience', sub: 'Good events ÷ valid events',
      body: `<p>An <b>SLI</b> is a ratio: good requests ÷ all requests. Availability SLI: requests that didn't return 5xx. Latency SLI: requests served under 300 ms. Measure at the edge (the load balancer) because that is what users experience.</p>`,
      analogy: `The share of <b>on-time trains</b>, not the speed of one train.`,
      hook: `<b>SLI = good ÷ total.</b>`,
      words: ['SLI', 'availability SLI', 'latency SLI', 'good events', 'valid events'],
      flow: { from: 'users', to: 'sli', label: 'MEASURE', detail: ['99.7% non-5xx'], color: 'blue' }, focus: ['users', 'sli'],
      cmds: [{ c: "aws logs start-query --log-group-name /app/orders-api --query-string 'filter status >= 500 | stats count(*) as bad'", o: 'bad\n218        (SLI = (7200 − 218) ÷ 7200 = 96.97%)', k: 'query' }] },
    { t: 'SLO and error budget', sub: 'The target, and the room to fail',
      body: `<p>An <b>SLO</b> is the target for the SLI over a window: 99.9% over 30 days. The <b>error budget</b> is the rest: 0.1% of requests, roughly 43 minutes of full outage a month. Inside budget: ship features. Budget spent: freeze risky changes and fix reliability. An <b>SLA</b> is the contract with penalties, set looser than the SLO.</p>`,
      analogy: `A <b>monthly data allowance</b>: use it, but don't run out before the 30th.`,
      hook: `<b>99.9% = 43 minutes a month to spend.</b>`,
      words: ['SLO', 'error budget', 'SLA', 'window', 'feature freeze'],
      flow: { from: 'slo', to: 'budget', label: 'BUDGET', detail: ['0.1% = 43 min / 30 d'], color: 'teal' }, focus: ['slo', 'budget'],
      cmds: [{ c: 'slo status', o: 'SLO checkout-availability: availability (non-5xx) ≥ 99.9% over 30 days\nSLI last 60 min : 96.972%\nbudget used this hour: 4.21% of the 30-day error budget', k: 'query' }] },
    { t: 'Burn rate', sub: 'How fast the budget goes',
      body: `<p><b>Burn rate</b> = observed error ratio ÷ allowed error ratio. 1× spends the budget in exactly 30 days. 14.4× spends <b>2% of a 30-day budget in one hour</b>: page now. 6× over 6 hours: open a ticket. As a CloudWatch expression: <code>(FILL(e, 0) / r) / 0.001</code> for a 99.9% SLO.</p>`,
      analogy: `Spending your monthly salary at <b>14 times the normal pace</b>: you'll be broke in two days.`,
      hook: `<b>Burn rate = error ratio ÷ (1 − SLO).</b>`,
      words: ['burn rate', '14.4×', '6×', 'fast burn', 'slow burn'],
      flow: { from: 'budget', to: 'burn', label: 'BURN', detail: ['30× in the last hour'], color: 'red' }, focus: ['budget', 'burn'],
      cmds: [{ c: 'slo status', o: 'burn rate 1h    : 30.3×   (1× = budget lasts exactly 30 days)\nburn rate 5m    : 71.7×\nFAST BURN: page now (≥14.4× on 1h and 5m)', k: 'err' }] },
    { t: 'Multi-window burn alerts', sub: 'Fast and slow, long and short',
      body: `<p>Google's SRE pattern: page when burn ≥ 14.4× over <b>1 hour and 5 minutes</b> (big outage, still happening); ticket when ≥ 6× over <b>6 hours and 30 minutes</b> (slow leak). The short window makes the alert clear quickly once fixed. In CloudWatch: two expression alarms per window, joined by a composite with AND.</p>`,
      analogy: `A <b>flood sensor</b> (fast) and a <b>slow-drip sensor</b> (slow) on the same pipe.`,
      hook: `<b>14.4× (1h & 5m) pages. 6× (6h & 30m) tickets.</b>`,
      words: ['multi-window', 'multi-burn-rate', 'composite', 'reset time'],
      flow: { from: 'sli', to: 'burn', label: '1h & 5m', detail: ['both ≥ 14.4×'], color: 'amber' }, focus: ['burn'],
      cmds: [{ c: 'aws cloudwatch describe-alarms --state-value ALARM', o: 'AlarmName | State | Reason\nFastBurn  | ALARM | Threshold Crossed: 1 out of the last 1 datapoints [74.2] were GreaterThanThreshold 14.4', k: 'aws' }] },
    { t: 'Using the budget', sub: 'A decision tool, not a score',
      body: `<p>Review SLOs monthly with the product owner. Plenty of budget left: take more risk, deploy faster. Budget burned by one bad deploy: invest in canary deployments and automatic rollback. Use <b>CloudWatch Application Signals</b> SLOs to track attainment and budget on a dashboard without building the math yourself.</p>`,
      analogy: `A <b>household budget meeting</b>: spend on fun or save, based on what's left.`,
      hook: `<b>Budget left → ship. Budget gone → fix.</b>`,
      words: ['Application Signals', 'SLO review', 'canary', 'rollback', 'risk'],
      flow: { from: 'burn', to: 'slo', label: 'DECIDE', detail: ['freeze risky deploys'], color: 'green' }, focus: ['slo', 'burn'],
      cmds: [{ c: 'aws application-signals list-service-level-objectives', o: '{ "SloSummaries": [ { "Name": "checkout-availability", "Goal": { "AttainmentGoal": 99.9, "Interval": { "RollingInterval": { "Duration": 30, "DurationUnit": "DAY" } } } } ] }', k: 'aws' }] }
  ],
  summary: { title: 'You manage reliability with numbers', sub: 'SLI · SLO · error budget · burn rate · multi-window', text: `<p>Measure an SLI (good ÷ total), set an SLO over a window, and treat 100% − SLO as an error budget. Alert on burn rate: 14.4× over 1h and 5m pages, 6× over 6h and 30m opens a ticket. Use the budget to decide between shipping features and fixing reliability.</p>` },
  quiz: [
    { q: 'SLO is 99.9% over 30 days. Roughly how much full downtime does the error budget allow?', a: ['4 minutes', '43 minutes', '7 hours', '3 days'], c: 1, why: '0.1% of 43,200 minutes.', w: ['That is 99.99%.', null, 'That is 99%.', 'No.'] },
    { q: 'Burn rate of 1× means…', a: ['No errors', 'The budget lasts exactly the SLO window', 'Page immediately', 'The SLO is 100%'], c: 1, why: 'Spending at the planned pace.', w: ['No.', null, 'No.', 'No.'] },
    { q: 'Error ratio 1.44% with a 99.9% SLO. Burn rate?', a: ['1.44×', '14.4×', '0.144×', '144×'], c: 1, why: '1.44% ÷ 0.1% = 14.4.', w: [null, null, null, null] },
    { q: 'Difference between SLO and SLA?', a: ['None', 'SLO is the internal target; SLA is the customer contract with penalties', 'SLA is stricter', 'SLO is for logs only'], c: 1, why: 'Set the SLA looser than the SLO.', w: ['There is one.', null, 'Usually looser.', 'No.'] }
  ],
  challenge: {
    task: 'Scenario error-burst. Define slo: { name: checkout-availability, sli: availability, target: 99.9, window_days: 30 } and replace the useless count alarm with a burn-rate alarm FastBurn: expression (FILL(e, 0) / r) / 0.001 over 300-second periods, threshold 14.4, actions [sns:oncall]. It must fire between 09:35 and 09:40 and never before 09:35. Run slo status.',
    starter: `scenario: error-burst
slo:
  name: checkout-availability
  sli: availability
  target: 99.9
  window_days: 30
alarms:
  - name: TooManyErrors
    metric: AWS/ApplicationELB HTTPCode_Target_5XX_Count
    stat: Sum
    period: 300
    threshold: 100
    treat_missing_data: notBreaching
    actions: [sns:oncall]
run: |
  aws cloudwatch describe-alarms
`,
    hint: `scenario: error-burst
slo:
  name: checkout-availability
  sli: availability
  target: 99.9
  window_days: 30
alarms:
  - name: FastBurn
    expression: "(FILL(e, 0) / r) / 0.001"
    metrics:
      e: { metric: AWS/ApplicationELB HTTPCode_Target_5XX_Count, stat: Sum }
      r: { metric: AWS/ApplicationELB RequestCount, stat: Sum }
    period: 300
    threshold: 14.4
    evaluation_periods: 1
    actions: [sns:oncall]
run: |
  slo status
  aws cloudwatch describe-alarm-history --alarm-name FastBurn
`,
    check: r => {
      const w = O.why(r); if (w) return w;
      if (r.config.scenario !== 'error-burst') return 'keep scenario: error-burst';
      if (!r.slo || r.slo.target !== 99.9) return 'define the slo with target: 99.9';
      const a = O.alarm(r, x => !x.composite && x.cfg.expression && /0\.001|1000/.test(String(x.cfg.expression)));
      if (!a) return 'add the burn-rate alarm: expression "(FILL(e, 0) / r) / 0.001"';
      if (Number(a.cfg.threshold) !== 14.4) return 'burn-rate threshold: 14.4';
      if (a.state !== 'ALARM') return `${a.name} is ${a.state}`;
      const m = O.firstAlarm(a); if (m < 35 || m > 40) return `${a.name} first fired at ${OBSLAB.hhmm(m)}; it should fire between 09:35 and 09:40`;
      if (!r.pages.some(p => p.alarm === a.name && p.delivered)) return 'the burn-rate alarm must page sns:oncall';
      if (!O.okCmd(r, /^slo status/)) return 'run: slo status';
      return true;
    }
  },
  next: `Your observability is effective. Next: make it safe and affordable: personal data, encryption, access, retention, cardinality and sampling.`,
  cheat: [['SLI = good ÷ total', 'measure'], ['99.9% / 30 d ≈ 43 min budget', 'error budget'], ['burn = error ratio ÷ (1 − SLO)', 'burn rate'], ['(FILL(e,0)/r)/0.001 > 14.4', 'fast-burn alarm (99.9%)'], ['14.4× 1h&5m page · 6× 6h&30m ticket', 'multi-window']]
});

/* ============ 13 SECURITY & COST ============ */
LESSONS.push({
  id: 'secure-cost', num: 13, cat: 'rel', layer: 6, mins: 20, lab: 'obs',
  title: 'Observability Security & Cost', short: 'PII, KMS, IAM, retention, cardinality, sampling',
  overview: `<p>Telemetry is data, and data can leak or cost a fortune. Logs often hold the most sensitive data in a company (tokens, emails, card numbers) and are readable by many engineers. And observability bills grow quietly: log ingestion, never-expiring retention, high-cardinality metrics, 100% trace sampling, wide Insights scans. This lesson is a review checklist you can run against any account.</p>`,
  hook: `<b>"Log less secret, keep less forever, label less, sample more wisely."</b>`,
  why: `This is where observability meets your security career: data protection, least privilege and audit trails. Cost awareness is a Well-Architected pillar and a frequent interview question.`,
  scene: GOV_SCENE,
  steps: [
    { t: 'Sensitive data in logs', sub: 'Mask, don\'t store',
      body: `<p>Never log passwords, tokens, card numbers, emails or phone numbers. Scrub them in code (logging libraries can redact fields) and add a <b>CloudWatch Logs data protection policy</b> to detect and mask patterns like card numbers and emails as a safety net. Treat a secret in logs as a leaked secret: rotate it.</p>`,
      analogy: `Shredding the <b>bank statement</b> before it goes in the recycling bin.`,
      hook: `<b>Redact in code, mask in CloudWatch, rotate if leaked.</b>`,
      words: ['redaction', 'data protection policy', 'masking', 'secret rotation'],
      flow: { from: 'app', to: 'logs', label: 'MASK', detail: ['card ****1111'], color: 'red' }, focus: ['app', 'logs'],
      cmds: [{ c: 'aws logs put-data-protection-policy --log-group-identifier /app/orders-api --policy-document file://mask-pii.json', o: '{ "logGroupIdentifier": "/app/orders-api" }', k: 'aws' }] },
    { t: 'Encryption and access', sub: 'KMS and least privilege',
      body: `<p>Log groups are encrypted by default; associate a <b>customer-managed KMS key</b> when you need control over who can decrypt and an audit trail of key use. Grant <code>logs:GetLogEvents</code> and <code>logs:StartQuery</code> only to the roles that need them, and use <b>cross-account observability</b> to view many accounts from one monitoring account without sharing credentials.</p>`,
      analogy: `A <b>locked filing cabinet</b> with a sign-out sheet for the key.`,
      hook: `<b>KMS for control, IAM for who.</b>`,
      words: ['KMS key', 'logs:GetLogEvents', 'least privilege', 'cross-account observability'],
      flow: { from: 'logs', to: 'iam', label: 'WHO?', detail: ['only on-call + SRE roles'], color: 'purple' }, focus: ['logs', 'iam'],
      cmds: [{ c: 'aws logs associate-kms-key --log-group-name /app/orders-api --kms-key-id arn:aws:kms:ap-southeast-1:111122223333:key/1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d', o: '', k: 'aws' }] },
    { t: 'App logs vs CloudTrail', sub: 'Know which log answers which question',
      body: `<p><b>CloudTrail</b> records AWS API calls: who changed the security group, who read the secret. <b>Application logs</b> record what your code did. <b>VPC Flow Logs</b> record network flows. Security investigations need all three. Protect CloudTrail separately (its own bucket, log file validation, Object Lock).</p>`,
      analogy: `The <b>building's door log</b> (CloudTrail) vs the <b>shop's sales book</b> (app logs).`,
      hook: `<b>CloudTrail = who did what to AWS.</b>`,
      words: ['CloudTrail', 'VPC Flow Logs', 'audit log', 'log file validation'],
      flow: { from: 'iam', to: 'audit', label: 'AUDIT', detail: ['CloudTrail + app logs'], color: 'blue' }, focus: ['iam', 'audit'],
      cmds: [{ c: 'aws cloudtrail lookup-events --lookup-attributes AttributeKey=EventName,AttributeValue=DeleteLogGroup --max-results 1', o: '{ "Events": [] }', k: 'aws' }] },
    { t: 'The cost levers', sub: 'Where the money goes',
      body: `<p>Ingestion (about $0.50/GB) is usually the biggest line: cut DEBUG logs and noisy health-check lines. <b>Retention</b>: stop paying forever. <b>Infrequent Access</b> log class halves ingestion for logs you rarely query. <b>Metrics</b>: about $0.30 each per month, so watch cardinality. <b>Traces</b>: sample. <b>Insights</b>: scan short ranges.</p>`,
      analogy: `Lowering the <b>electricity bill</b>: switch off rooms nobody uses.`,
      hook: `<b>Ingest less · keep shorter · label fewer · sample.</b>`,
      words: ['ingestion', 'Infrequent Access log class', 'retention', 'cardinality', 'sampling'],
      flow: { from: 'met', to: 'bill', label: 'COST', detail: ['1M metrics × $0.30'], color: 'amber' }, focus: ['met', 'bill', 'logs'],
      cmds: [{ c: 'aws ce get-cost-and-usage --time-period Start=2026-11-01,End=2026-12-01 --granularity MONTHLY --metrics UnblendedCost --filter file://cloudwatch-only.json', o: '{ "ResultsByTime": [ { "Total": { "UnblendedCost": { "Amount": "18.42", "Unit": "USD" } } } ] }', k: 'aws' }] },
    { t: 'Make it a review', sub: 'Zero findings as a habit',
      body: `<p>Turn this into a checklist you run on every new service: structured JSON logs at INFO, no PII, retention set, KMS where sensitive, low-cardinality dimensions, sampled traces, the memory/disk agent, and an error alarm that pages a real topic. Enforce parts with AWS Config rules (for example <code>cw-loggroup-retention-period-check</code>) and IaC defaults.</p>`,
      analogy: `A <b>pre-flight checklist</b>: same items, every flight.`,
      hook: `<b>Checklist + Config rules + IaC defaults.</b>`,
      words: ['review checklist', 'AWS Config', 'cw-loggroup-retention-period-check', 'IaC defaults'],
      flow: { from: 'bill', to: 'audit', label: 'REVIEW', detail: ['0 findings'], color: 'green' }, focus: ['audit'],
      cmds: [{ c: 'aws configservice describe-compliance-by-config-rule --config-rule-names cw-loggroup-retention-period-check', o: '{ "ComplianceByConfigRules": [ { "ConfigRuleName": "cw-loggroup-retention-period-check", "Compliance": { "ComplianceType": "COMPLIANT" } } ] }', k: 'aws' }] }
  ],
  summary: { title: 'Your telemetry is safe and affordable', sub: 'mask · KMS · IAM · retention · cardinality · sampling', text: `<p>Keep secrets and personal data out of logs (redact, mask, rotate), use KMS and least-privilege IAM for log access, know CloudTrail from app logs, and control cost with lower ingestion, set retention, low-cardinality metrics, sampled traces and narrow queries. Run the checklist on every service.</p>` },
  quiz: [
    { q: 'A token was found in application logs. First action?', a: ['Delete the log line and move on', 'Treat it as leaked: rotate the token, then fix the logging', 'Raise retention', 'Ignore it'], c: 1, why: 'Assume anyone with log access saw it.', w: ['Too late; it may have been read.', null, 'Makes it worse.', 'No.'] },
    { q: 'Which log answers "who deleted the log group"?', a: ['Application logs', 'CloudTrail', 'X-Ray', 'Lambda REPORT lines'], c: 1, why: 'API activity.', w: ['Your code didn\'t do it.', null, 'Tracing.', 'No.'] },
    { q: 'Biggest cost lever for most CloudWatch Logs bills?', a: ['Dashboard count', 'Ingestion volume (and retention)', 'Alarm names', 'Region choice'], c: 1, why: 'GB ingested and stored.', w: ['Minor.', null, 'Free.', 'Minor.'] },
    { q: 'Which AWS Config rule checks log retention?', a: ['s3-bucket-public-read-prohibited', 'cw-loggroup-retention-period-check', 'iam-root-access-key-check', 'ec2-instance-no-public-ip'], c: 1, why: 'It flags groups without retention.', w: ['S3.', null, 'IAM.', 'EC2.'] }
  ],
  challenge: {
    task: 'Scenario healthy. Clean up a careless setup until the observability review shows ZERO findings: JSON logs at INFO, retention 30 days, only userId in fields, no high-cardinality custom metric, X-Ray sampling 0.05, the CloudWatch agent on, and the 5XX alarm paging a topic that actually exists (sns:oncall). Run aws logs describe-log-groups.',
    starter: `scenario: healthy
logging:
  format: text
  level: DEBUG
  retention_days: never
  fields: [userId, userEmail, cardNumber]
custom_metrics:
  - namespace: Custom
    name: Latency
    dimensions: [requestId]
tracing:
  enabled: true
  sampling_rate: 1.0
alarms:
  - name: Api5xx
    metric: AWS/ApplicationELB HTTPCode_Target_5XX_Count
    stat: Sum
    period: 60
    threshold: 5
    treat_missing_data: notBreaching
    actions: [sns:pager]
run: |
  aws logs describe-log-groups
`,
    hint: `scenario: healthy
agent:
  enabled: true
  metrics: [mem_used_percent, disk_used_percent]
logging:
  format: json
  level: INFO
  retention_days: 30
  fields: [userId]
  kms_key: alias/orders-logs
tracing:
  enabled: true
  sampling_rate: 0.05
alarms:
  - name: Api5xx
    metric: AWS/ApplicationELB HTTPCode_Target_5XX_Count
    stat: Sum
    period: 60
    threshold: 5
    evaluation_periods: 3
    treat_missing_data: notBreaching
    actions: [sns:oncall]
run: |
  aws logs describe-log-groups
`,
    check: r => {
      const w = O.why(r); if (w) return w;
      if (r.config.scenario !== 'healthy') return 'keep scenario: healthy';
      if (r.findings.length) { const f = O.sev(r, ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']); return `${r.findings.length} finding${r.findings.length > 1 ? 's' : ''} left. Next: ${f[0].msg}`; }
      if (!r.config.tracing.enabled) return 'keep tracing enabled (with a sensible sampling rate)';
      if (!O.okCmd(r, /describe-log-groups/)) return 'run aws logs describe-log-groups';
      return true;
    }
  },
  next: `Everything comes together now. The capstone: a real incident, from page to root cause to prevention.`,
  cheat: [['aws logs put-data-protection-policy', 'mask PII'], ['aws logs associate-kms-key', 'customer KMS key'], ['CloudTrail = API audit · app logs = your code', 'which log'], ['retention · IA log class · sampling · cardinality', 'cost levers'], ['cw-loggroup-retention-period-check', 'Config rule']]
});

/* ============ 14 CAPSTONE ============ */
LESSONS.push({
  id: 'capstone', num: 14, cat: 'rel', layer: 6, mins: 30, lab: 'obs',
  title: 'Capstone: On-Call Incident to RCA', short: 'Page → metrics → logs → host → fix → prevent',
  overview: `<p>09:52, your phone buzzes: checkout errors. You'll run the incident the way on-call engineers do: confirm the impact with <b>metrics</b>, find the error and the instance with <b>Logs Insights</b>, confirm on the <b>host</b>, mitigate, and then do the part that separates seniors from juniors: a <b>root-cause analysis</b> with a prevention item, here an early-warning alarm that would have fired 40 minutes before customers noticed.</p>`,
  hook: `<b>"Impact → evidence → mitigate → root cause → prevent."</b>`,
  why: `"Walk me through an incident you handled" is the most common on-call interview question. This capstone gives you a complete, honest story with metrics, queries and a prevention alarm to show.`,
  scene: INCIDENT_SCENE,
  steps: [
    { t: 'Acknowledge and size the impact', sub: 'How bad, since when, who',
      body: `<p>Acknowledge the page so others know you're on it. Then measure impact with metrics: the 5XX count and error rate since when, which routes, how many users. Post a short status in the incident channel: "Checkout errors ~10% since 09:52, investigating."</p>`,
      analogy: `A paramedic checks <b>breathing and pulse</b> before anything else.`,
      hook: `<b>Ack, measure, communicate.</b>`,
      words: ['acknowledge', 'impact', 'incident channel', 'status update', 'severity'],
      flow: { from: 'page', to: 'met', label: 'IMPACT', detail: ['5XX from 09:52'], color: 'red' }, focus: ['page', 'met'],
      cmds: [{ c: 'aws cloudwatch get-metric-statistics --namespace AWS/ApplicationELB --metric-name HTTPCode_Target_5XX_Count --statistics Sum --period 300', o: 'Time  | Sum\n09:45 | 1\n09:50 | 37\n09:55 | 61', k: 'aws' }] },
    { t: 'Find the error in the logs', sub: 'Which message, which instance',
      body: `<p>Group the 5xx by instance and message: <code>filter status >= 500 | stats count(*) by instance, msg | sort desc</code>. If every error comes from one instance with the same message, you've narrowed a "the site is broken" page to one machine and one cause in a single query.</p>`,
      analogy: `All the complaints come from <b>one checkout lane</b>.`,
      hook: `<b>stats count(*) by instance, msg.</b>`,
      words: ['Logs Insights', 'group by instance', 'error message', 'narrowing down'],
      flow: { from: 'met', to: 'log', label: 'WHY?', detail: ['ENOSPC on i-0a1'], color: 'teal' }, focus: ['log'],
      cmds: [{ c: "aws logs start-query --log-group-name /app/orders-api --since 15m --query-string 'filter status >= 500 | stats count(*) as errors by instance, msg | sort errors desc'", o: "instance | msg                                                                | errors\ni-0a1    | ENOSPC: no space left on device, write '/var/log/app/orders.log' | 94", k: 'query' }] },
    { t: 'Confirm on the host', sub: 'Evidence, not guesses',
      body: `<p>Use SSM Session Manager or Run Command (no SSH keys, no open port 22): <code>df -h</code> shows the root volume at 100%, <code>du -sh /var/*</code> shows <code>/var/log/app</code> at 17 GB: local log files that were never rotated. Now you know the cause with evidence.</p>`,
      analogy: `Opening the <b>cupboard</b> to see it really is full.`,
      hook: `<b>df -h, then du -sh to find what filled it.</b>`,
      words: ['SSM Run Command', 'Session Manager', 'df -h', 'du -sh', 'logrotate'],
      flow: { from: 'log', to: 'host', label: 'CONFIRM', detail: ['/ 100% · /var/log/app 17G'], color: 'amber' }, focus: ['host'],
      cmds: [{ c: 'ssm i-0a1 df -h', o: 'Filesystem      Size  Used Avail Use% Mounted on\n/dev/nvme0n1p1   20G  20.0G  0.0G  100% /', k: 'err' }] },
    { t: 'Mitigate first', sub: 'Stop the bleeding',
      body: `<p>Mitigation comes before the perfect fix: take i-0a1 out of the target group (or let the Auto Scaling group replace it), so traffic goes to the healthy instance. Then free space (compress or remove old rotated logs) and enable <b>logrotate</b>. Confirm the error rate drops back to normal before you close the incident.</p>`,
      analogy: `Put a <b>bucket under the leak</b> before calling the plumber.`,
      hook: `<b>Mitigate, verify, then fix properly.</b>`,
      words: ['mitigation', 'deregister target', 'Auto Scaling replace', 'logrotate', 'verify recovery'],
      flow: { from: 'host', to: 'fix', label: 'DRAIN', detail: ['deregister i-0a1'], color: 'purple' }, focus: ['fix'],
      cmds: [{ c: 'aws elbv2 deregister-targets --target-group-arn arn:aws:elasticloadbalancing:ap-southeast-1:111122223333:targetgroup/orders/1a2b --targets Id=i-0a1', o: '', k: 'aws' }] },
    { t: 'RCA and prevention', sub: 'Make it impossible to repeat silently',
      body: `<p>Write a blameless <b>RCA</b>: timeline, impact, root cause (app logs written to local disk without rotation; no disk metric), and actions. Prevention: ship logs to CloudWatch instead of local files, set retention, install the agent, and alarm on <code>disk_used_percent &gt; 85</code>, which would have paged about <b>40 minutes before</b> customers saw errors.</p>`,
      analogy: `After the flood, install a <b>water-level alarm</b> in the basement.`,
      hook: `<b>Every RCA ends with an alarm that fires earlier.</b>`,
      words: ['RCA', 'blameless postmortem', 'timeline', 'action items', 'early warning'],
      flow: { from: 'fix', to: 'rca', label: 'PREVENT', detail: ['disk > 85% alarm'], color: 'green' }, focus: ['rca'],
      cmds: [{ c: 'aws cloudwatch describe-alarm-history --alarm-name DiskAlmostFull', o: 'Time  | Change                | Reason\n09:09 | OK → ALARM            | Threshold Crossed: 1 out of the last 1 datapoints [85.15]…', k: 'aws' }] }
  ],
  summary: { title: 'You can run an incident end to end', sub: 'impact · logs · host · mitigate · RCA · early alarm', text: `<p>Acknowledge and measure impact with metrics, narrow the cause with a Logs Insights query grouped by instance and message, confirm on the host with SSM, mitigate first (drain the bad instance), then write a blameless RCA whose action items include an alarm that would have warned you earlier.</p>` },
  quiz: [
    { q: 'First thing to do when paged?', a: ['Start fixing code', 'Acknowledge, size the impact, tell the team', 'Reboot everything', 'Write the RCA'], c: 1, why: 'Coordination and facts first.', w: ['Too early.', null, 'Risky and blind.', 'That comes after.'] },
    { q: 'All 5xx come from i-0a1 with ENOSPC. Fastest mitigation?', a: ['Rewrite the app', 'Take i-0a1 out of the target group so traffic goes to healthy instances', 'Increase the alarm threshold', 'Delete CloudWatch'], c: 1, why: 'Stop the bleeding now.', w: ['Too slow.', null, 'Hides it.', 'No.'] },
    { q: 'Why SSM instead of SSH to check the host?', a: ['It is faster typing', 'No open port 22 or shared keys, and commands are logged', 'SSH is not allowed on Linux', 'SSM is free and SSH is not'], c: 1, why: 'Safer and audited.', w: ['Not the reason.', null, 'It is allowed.', 'Not the reason.'] },
    { q: 'A good RCA action item for this incident?', a: ['"Be more careful"', 'Alarm on disk_used_percent > 85% and ship logs off the instance', 'Blame the developer', 'Disable logging'], c: 1, why: 'Concrete, prevents a silent repeat.', w: ['Not actionable.', null, 'Blameless.', 'Removes evidence.'] }
  ],
  challenge: {
    task: 'Scenario disk-full: checkout 500s start around 09:52. (1) Show the 5XX impact with a metric query; (2) with Logs Insights (JSON logs, retention 30), group 5xx by instance and msg so the top row shows i-0a1 and ENOSPC; (3) confirm with ssm i-0a1 df -h. Prevent: turn on the agent with disk_used_percent and add alarm DiskAlmostFull on CWAgent disk_used_percent for InstanceId i-0a1 (Maximum, period 300, > 85, actions sns:oncall) that fires BEFORE 09:52; and keep an error-rate alarm ErrorRate (expression with FILL) that pages too. No CRITICAL, HIGH or MEDIUM findings.',
    starter: `scenario: disk-full
alarms:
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
    hint: `scenario: disk-full
agent:
  enabled: true
  metrics: [mem_used_percent, disk_used_percent]
logging:
  format: json
  retention_days: 30
alarms:
  - name: ErrorRate
    expression: "100 * FILL(e, 0) / r"
    metrics:
      e: { metric: AWS/ApplicationELB HTTPCode_Target_5XX_Count, stat: Sum }
      r: { metric: AWS/ApplicationELB RequestCount, stat: Sum }
    period: 60
    threshold: 2
    evaluation_periods: 5
    datapoints_to_alarm: 3
    actions: [sns:oncall]
  - name: DiskAlmostFull
    metric: CWAgent disk_used_percent
    dimensions: { InstanceId: i-0a1 }
    stat: Maximum
    period: 300
    threshold: 85
    actions: [sns:oncall]
run: |
  aws cloudwatch get-metric-statistics --namespace AWS/ApplicationELB --metric-name HTTPCode_Target_5XX_Count --statistics Sum --period 300
  aws logs start-query --log-group-name /app/orders-api --since 15m --query-string 'filter status >= 500 | stats count(*) as errors by instance, msg | sort errors desc'
  ssm i-0a1 df -h
  ssm i-0a1 du -sh /var/*
  aws cloudwatch describe-alarm-history --alarm-name DiskAlmostFull
`,
    check: r => {
      const w = O.why(r); if (w) return w;
      if (r.config.scenario !== 'disk-full') return 'keep scenario: disk-full';
      if (!O.q(r, 'metric', q => q.name === 'HTTPCode_Target_5XX_Count' && q.rows.length).length) return '1) show the impact: get-metric-statistics for HTTPCode_Target_5XX_Count';
      const iq = O.q(r, 'insights', q => q.cols.includes('instance') && q.cols.includes('msg') && q.rows.length);
      if (!iq.length) return '2) Logs Insights: filter status >= 500 | stats count(*) as errors by instance, msg (JSON logs needed)';
      const top = iq[iq.length - 1]; const row = top.rows[0].join(' ');
      if (!/i-0a1/.test(row) || !/ENOSPC/.test(row)) return '2) sort the query so the top row is the i-0a1 ENOSPC error (| sort errors desc)';
      if (!O.okCmd(r, /^ssm i-0a1 df/)) return '3) confirm on the host: ssm i-0a1 df -h';
      const d = O.alarm(r, a => !a.composite && O.watches(a, /disk_used_percent/));
      if (!d) return 'prevent: add DiskAlmostFull on CWAgent disk_used_percent (agent must be enabled with disk_used_percent)';
      if (!d.cfg.dimensions || d.cfg.dimensions.InstanceId !== 'i-0a1') return 'DiskAlmostFull: dimensions: { InstanceId: i-0a1 }';
      const m = O.firstAlarm(d); if (m == null || m >= 52) return `DiskAlmostFull must fire before 09:52 (it ${m == null ? 'never fired' : 'fired at ' + OBSLAB.hhmm(m)}); threshold 85 on Maximum`;
      if (!r.pages.some(p => p.alarm === d.name && p.delivered)) return 'DiskAlmostFull must page sns:oncall';
      const er = O.alarm(r, a => a.cfg.expression && /FILL/i.test(a.cfg.expression)); if (!er || er.state !== 'ALARM' || !r.pages.some(p => p.alarm === er.name && p.delivered)) return 'keep an error-rate expression alarm (100 * FILL(e, 0) / r) that pages and is in ALARM';
      const bad = O.sev(r, ['CRITICAL', 'HIGH', 'MEDIUM']); if (bad.length) return 'fix: ' + bad[0].msg;
      return true;
    }
  },
  next: `🎉 You finished <b>Observability Explorer</b>: metrics, logs, traces, alarms, dashboards, Prometheus, SLOs and a full incident. Next: add CloudWatch alarms, a golden-signals dashboard and an SLO to your own portfolio project, and write one real RCA. Pair this course with the Serverless, Docker & Kubernetes and Cloud Security Explorers.`,
  cheat: [['get-metric-statistics 5XX Sum', 'impact'], ['filter status >= 500 | stats count(*) by instance, msg', 'narrow it down'], ['ssm i-0a1 df -h · du -sh /var/*', 'confirm'], ['aws elbv2 deregister-targets', 'mitigate'], ['disk_used_percent > 85 → page', 'prevent'], ['timeline · impact · root cause · actions', 'RCA']]
});
