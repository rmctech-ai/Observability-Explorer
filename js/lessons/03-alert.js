window.ALARM_SCENE = { type: 'graph', nodes: [
  { id: 'metric', x: 90, y: 250, icon: 'cpu', label: 'Metric', sub: 'datapoints every period' },
  { id: 'eval', x: 320, y: 250, icon: 'process', label: 'Evaluate', sub: 'M of N vs threshold' },
  { id: 'ok', x: 560, y: 90, icon: 'shield', label: 'OK', sub: 'within threshold' },
  { id: 'alarm', x: 560, y: 250, icon: 'bell', label: 'ALARM', sub: 'threshold crossed' },
  { id: 'insuff', x: 560, y: 410, icon: 'clock', label: 'INSUFFICIENT_DATA', sub: 'no datapoints' },
  { id: 'sns', x: 800, y: 250, icon: 'user', label: 'SNS → on-call', sub: 'email · Slack · PagerDuty' }
], edges: [{ a: 'metric', b: 'eval' }, { a: 'eval', b: 'ok' }, { a: 'eval', b: 'alarm' }, { a: 'eval', b: 'insuff' }, { a: 'alarm', b: 'sns' }] };

/* ============ 07 ALARMS ============ */
LESSONS.push({
  id: 'alarms', num: 7, cat: 'alert', layer: 4, mins: 25, lab: 'obs',
  title: 'CloudWatch Alarms, Step by Step', short: 'Period, threshold, M of N, missing data, actions',
  overview: `<p>An alarm watches one metric (or a math expression), compares each <b>datapoint</b> with a <b>threshold</b>, and moves between three states: <b>OK</b>, <b>ALARM</b> and <b>INSUFFICIENT_DATA</b>. When it changes state it can run <b>actions</b>, usually publishing to an SNS topic that emails or pages the on-call engineer. The settings that people get wrong are <b>"M out of N"</b> and <b>treat missing data</b>, which decides whether a silent failure ever pages anyone.</p>`,
  hook: `<b>"Period → statistic → threshold → M of N → missing data → action."</b>`,
  why: `A wrong alarm is worse than none: it either pages you all night for nothing, or stays green while customers suffer. Getting these six settings right is daily cloud-engineer work.`,
  scene: ALARM_SCENE,
  steps: [
    { t: 'Anatomy of an alarm', sub: 'Six settings',
      body: `<p><b>metric + statistic</b> (Sum of 5XX), <b>period</b> (60 s), <b>comparison + threshold</b> (GreaterThanThreshold 5), <b>evaluation_periods</b> N (how many recent datapoints to look at), <b>datapoints_to_alarm</b> M (how many must breach), and <b>actions</b>. Read it as a sentence: "if the Sum of 5XX per minute is over 5 in 3 of the last 5 minutes, page on-call".</p>`,
      analogy: `A <b>smoke detector</b> with a sensitivity dial and a "beep only if smoke for 10 seconds" rule.`,
      hook: `<b>Say the alarm as a sentence.</b>`,
      words: ['threshold', 'comparison operator', 'period', 'evaluation periods', 'datapoints to alarm'],
      flow: { from: 'metric', to: 'eval', label: 'DATAPOINT', detail: ['Sum 5XX = 12 / 60 s'], color: 'blue' }, focus: ['metric', 'eval'],
      cmds: [{ c: 'aws cloudwatch put-metric-alarm --alarm-name Api5xx --namespace AWS/ApplicationELB --metric-name HTTPCode_Target_5XX_Count --statistic Sum --period 60 --threshold 5 --comparison-operator GreaterThanThreshold --evaluation-periods 5 --datapoints-to-alarm 3 --alarm-actions arn:aws:sns:ap-southeast-1:111122223333:oncall', o: '', k: 'aws' }] },
    { t: 'The three states', sub: 'OK, ALARM, INSUFFICIENT_DATA',
      body: `<p><b>OK</b>: the metric is within the threshold. <b>ALARM</b>: it crossed it in M of the last N datapoints. <b>INSUFFICIENT_DATA</b>: there aren't enough datapoints to decide, which is normal right after creation or for metrics that only report when something happens. Actions can run on entering any of the three.</p>`,
      analogy: `Traffic light: <b>green</b>, <b>red</b>, and <b>blinking amber</b> when the sensor is offline.`,
      hook: `<b>OK · ALARM · INSUFFICIENT_DATA.</b>`,
      words: ['OK', 'ALARM', 'INSUFFICIENT_DATA', 'state change', 'ok-actions'],
      flow: { from: 'eval', to: 'alarm', label: 'ALARM', detail: ['3 of 5 breaching'], color: 'red' }, focus: ['ok', 'alarm', 'insuff'],
      cmds: [{ c: 'aws cloudwatch describe-alarm-history --alarm-name Api5xx', o: 'Time  | Change                  | Reason\n09:01 | INSUFFICIENT_DATA → OK  | Threshold not crossed\n09:37 | OK → ALARM              | Threshold Crossed: 3 out of the last 5 datapoints…', k: 'aws' }] },
    { t: 'M out of N', sub: 'Stop flapping',
      body: `<p>With 1 of 1, a single bad minute pages you, and the next good minute clears it: <b>flapping</b>. "3 out of 5" ignores one-off spikes but still catches a real problem within minutes. Longer windows are calmer but slower. Tune by asking: how long can users suffer before I must act?</p>`,
      analogy: `Calling the doctor after <b>three fevers in five days</b>, not after one warm afternoon.`,
      hook: `<b>3 of 5 beats 1 of 1.</b>`,
      words: ['flapping', 'M out of N', 'datapoints to alarm', 'alert fatigue'],
      flow: { from: 'eval', to: 'ok', label: 'SPIKE', detail: ['1 of 5 → stay OK'], color: 'green' }, focus: ['eval', 'ok'],
      cmds: [{ c: 'aws cloudwatch describe-alarm-history --alarm-name CpuSpiky', o: '09:12 | OK → ALARM | 1 out of the last 1 datapoints [81.2]…\n09:13 | ALARM → OK | …\n09:19 | OK → ALARM | …', k: 'err' }] },
    { t: 'Treat missing data', sub: 'The setting that hides silent failures',
      body: `<p>When no datapoint arrives, the alarm follows <code>treat_missing_data</code>: <b>missing</b> (default: keep state, go INSUFFICIENT_DATA if all missing), <b>notBreaching</b> (count as good), <b>breaching</b> (count as bad) or <b>ignore</b>. Error counters that only report when errors happen: <b>notBreaching</b>. A <b>heartbeat</b> that should always report: <b>breaching</b>, because silence <i>is</i> the failure.</p>`,
      analogy: `If the night guard <b>stops calling in</b>, assume something is wrong. Don't assume all is well.`,
      hook: `<b>Heartbeat → breaching. Error count → notBreaching.</b>`,
      words: ['treat missing data', 'missing', 'notBreaching', 'breaching', 'ignore', 'heartbeat'],
      flow: { from: 'metric', to: 'insuff', label: 'SILENCE', detail: ['no heartbeat since 09:20'], color: 'gray' }, focus: ['insuff'],
      cmds: [{ c: 'aws cloudwatch get-metric-statistics --namespace Jobs --metric-name Heartbeat --statistics Sum --period 300', o: 'Time  | Sum\n09:00 | 5\n09:05 | 5\n09:10 | 5\n09:15 | 5', k: 'aws' }] },
    { t: 'Actions and SNS', sub: 'Someone must be told',
      body: `<p>An alarm with no action changes colour on a page nobody watches. Point <code>alarm_actions</code> (and usually <code>ok_actions</code>) at an <b>SNS topic</b> whose subscribers are email, chat (via AWS Chatbot) or a pager like PagerDuty or Opsgenie. Alarms can also act directly: stop or reboot an EC2 instance, or scale an Auto Scaling group.</p>`,
      analogy: `The fire alarm is <b>wired to the fire station</b>, not just a bell in an empty building.`,
      hook: `<b>No action = nobody knows.</b>`,
      words: ['alarm actions', 'SNS topic', 'AWS Chatbot', 'PagerDuty', 'EC2 actions'],
      flow: { from: 'alarm', to: 'sns', label: 'PAGE', detail: ['sns:oncall → email'], color: 'amber' }, focus: ['alarm', 'sns'],
      cmds: [{ c: 'aws sns list-subscriptions-by-topic --topic-arn arn:aws:sns:ap-southeast-1:111122223333:oncall', o: 'Topic  | Subscriptions\noncall | email:oncall@cloudops.example', k: 'aws' }] }
  ],
  summary: { title: 'Your alarms mean something', sub: 'states · M of N · missing data · actions', text: `<p>An alarm compares datapoints with a threshold and moves between OK, ALARM and INSUFFICIENT_DATA. Use M of N to avoid flapping, choose treat_missing_data on purpose (breaching for heartbeats, notBreaching for sparse error counts), and always send ALARM to an SNS topic someone watches.</p>` },
  quiz: [
    { q: 'A nightly job sends a heartbeat metric. It crashes and sends nothing. Which setting makes the alarm fire?', a: ['treat_missing_data: notBreaching', 'treat_missing_data: breaching', 'period: 3600', 'Sum instead of Average'], c: 1, why: 'Silence counts as a breach.', w: ['Silence would count as good.', null, 'Doesn\'t help.', 'Doesn\'t help.'] },
    { q: 'An alarm keeps going ALARM → OK → ALARM every few minutes. Best fix?', a: ['Delete it', 'Use M out of N, for example 3 of 5', 'Remove the actions', 'Lower the threshold'], c: 1, why: 'Require several breaching datapoints.', w: ['You lose coverage.', null, 'Then nobody knows.', 'More flapping.'] },
    { q: 'What does INSUFFICIENT_DATA usually mean?', a: ['The alarm is broken', 'Not enough datapoints to evaluate', 'The threshold was crossed', 'SNS failed'], c: 1, why: 'Normal at creation or for sparse metrics.', w: ['Not necessarily.', null, 'That is ALARM.', 'Unrelated.'] },
    { q: 'How does an alarm reach the on-call engineer?', a: ['It doesn\'t', 'An alarm action publishes to an SNS topic with subscriptions', 'Through CloudTrail', 'Through S3'], c: 1, why: 'SNS fans out to email, chat and pagers.', w: [null, null, 'CloudTrail records API calls.', 'No.'] }
  ],
  challenge: {
    task: 'Scenario silent-failure: the backup-job stopped at 09:20 (AccessDenied) and nobody was paged, because the heartbeat alarm treats missing data as notBreaching. Fix the alarm BackupHeartbeat (Jobs Heartbeat, Sum per 300 s, LessThanThreshold 1) so it reaches ALARM by 09:30 and pages sns:oncall. Then read the alarm history and find the error in /jobs/backup. No HIGH findings.',
    starter: `scenario: silent-failure
alarms:
  - name: BackupHeartbeat
    metric: Jobs Heartbeat
    stat: Sum
    period: 300
    threshold: 1
    comparison: LessThanThreshold
    treat_missing_data: notBreaching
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
    hint: `scenario: silent-failure
alarms:
  - name: BackupHeartbeat
    metric: Jobs Heartbeat
    stat: Sum
    period: 300
    threshold: 1
    comparison: LessThanThreshold
    treat_missing_data: breaching
    actions: [sns:oncall]
  - name: Api5xx
    metric: AWS/ApplicationELB HTTPCode_Target_5XX_Count
    stat: Sum
    period: 60
    threshold: 5
    treat_missing_data: notBreaching
    actions: [sns:oncall]
run: |
  aws cloudwatch describe-alarm-history --alarm-name BackupHeartbeat
  aws logs filter-log-events --log-group-name /jobs/backup --filter-pattern ERROR
`,
    check: r => {
      const w = O.why(r); if (w) return w;
      if (r.config.scenario !== 'silent-failure') return 'keep scenario: silent-failure';
      const a = O.alarm(r, x => !x.composite && O.watches(x, /Heartbeat/)); if (!a) return 'keep an alarm on Jobs Heartbeat';
      if (a.state !== 'ALARM') return `the heartbeat alarm is ${a.state}: what should silence count as?`;
      if (O.firstAlarm(a) > 30) return `it fired at ${OBSLAB.hhmm(O.firstAlarm(a))}; it must fire by 09:30 (period 300, 1 of 1)`;
      if (!r.pages.some(p => p.alarm === a.name && p.state === 'ALARM' && p.delivered)) return 'the alarm must page sns:oncall';
      const hi = O.sev(r, ['HIGH', 'CRITICAL']); if (hi.length) return 'fix: ' + hi[0].msg;
      if (!O.okCmd(r, /describe-alarm-history/)) return 'read the alarm history (aws cloudwatch describe-alarm-history --alarm-name …)';
      if (!O.q(r, 'filter', q => q.group === '/jobs/backup' && q.matched > 0 && /ERROR|Denied/.test(q.pattern)).length) return 'find the error in /jobs/backup (filter-log-events --filter-pattern ERROR)';
      return true;
    }
  },
  next: `Your alarms work. Next: make them good, alarming on rates instead of counts, on symptoms users feel, and with composite alarms that cut the noise.`,
  cheat: [['--evaluation-periods 5 --datapoints-to-alarm 3', 'M of N'], ['--treat-missing-data breaching', 'heartbeats'], ['--treat-missing-data notBreaching', 'sparse error counts'], ['--alarm-actions arn:aws:sns:…:oncall', 'page someone'], ['aws cloudwatch describe-alarm-history', 'what changed and why']]
});

/* ============ 08 ALERTING THAT WORKS ============ */
LESSONS.push({
  id: 'good-alerts', num: 8, cat: 'alert', layer: 4, mins: 25, lab: 'obs',
  title: 'Alerting That Works: Rates, Symptoms, Composites', short: 'Metric math, p99 alarms, composite alarms, less noise',
  overview: `<p>A count threshold (more than 5 errors a minute) breaks as traffic changes: at night it never fires, at peak it fires for normal noise. Better alerts use <b>rates</b> (errors ÷ requests), alarm on <b>symptoms users feel</b> (error rate, p99 latency) rather than causes (one CPU spike), and combine signals with <b>composite alarms</b> so one incident sends one page, not ten.</p>`,
  hook: `<b>"Alert on symptoms, as rates. One incident, one page."</b>`,
  why: `Alert fatigue is how real outages get missed: when the pager rings for nothing all week, people stop reading it. Good alert design is what senior on-call engineers are known for.`,
  scene: ALARM_SCENE,
  steps: [
    { t: 'Counts vs rates', sub: 'Errors ÷ requests',
      body: `<p>Twelve errors in a minute is a disaster at 50 requests and nothing at 50,000. Use <b>metric math</b>: <code>100 * FILL(e, 0) / r</code>, where <code>e</code> is the Sum of 5XX and <code>r</code> the Sum of RequestCount, gives an error <b>percentage</b> that means the same at any traffic level. <code>FILL(e, 0)</code> turns missing 5XX datapoints into zero.</p>`,
      analogy: `<b>Batting average</b>, not total strikeouts.`,
      hook: `<b>Alarm on error RATE: 100 * FILL(e,0) / r.</b>`,
      words: ['metric math', 'error rate', 'FILL()', 'expression', 'id'],
      flow: { from: 'metric', to: 'eval', label: 'MATH', detail: ['100 * FILL(e,0) / r = 7.1%'], color: 'purple' }, focus: ['metric', 'eval'],
      cmds: [{ c: 'aws cloudwatch put-metric-alarm --alarm-name ErrorRate --metrics file://error-rate.json --threshold 5 --comparison-operator GreaterThanThreshold --evaluation-periods 5 --datapoints-to-alarm 3', o: '', k: 'aws' }] },
    { t: 'Symptoms, not causes', sub: 'What do users feel?',
      body: `<p>Users feel <b>errors</b> and <b>slowness</b>. They don't feel 85% CPU. Page on symptoms (error rate, p99 latency, failed checkouts); keep cause metrics (CPU, memory, queue depth) on dashboards and in low-urgency tickets. A cause alarm that doesn't hurt users shouldn't wake anyone.</p>`,
      analogy: `Call the doctor for a <b>fever</b>, not because your thermometer is warm from the sun.`,
      hook: `<b>Page on pain. Ticket on causes.</b>`,
      words: ['symptom-based alerting', 'cause', 'page vs ticket', 'urgency'],
      flow: { from: 'eval', to: 'alarm', label: 'p99 > 1.5 s', detail: ['users wait'], color: 'red' }, focus: ['alarm'],
      cmds: [{ c: 'aws cloudwatch put-metric-alarm --alarm-name CheckoutP99 --namespace AWS/ApplicationELB --metric-name TargetResponseTime --extended-statistic p99 --period 60 --threshold 1.5 --comparison-operator GreaterThanThreshold --evaluation-periods 5 --datapoints-to-alarm 3', o: '', k: 'aws' }] },
    { t: 'Percentile alarms', sub: 'Watch the tail',
      body: `<p>Alarm latency on <b>p99 or p95</b>, never Average, which hides the slow tail. Combine with M of N (3 of 5) because percentiles of small samples are noisy. If traffic is very low, set a minimum sample count or use a longer period so one slow request doesn't page you.</p>`,
      analogy: `Watch the <b>slowest lane</b> at the toll plaza, not the average lane.`,
      hook: `<b>Latency alarm = p99 + 3 of 5.</b>`,
      words: ['p99 alarm', 'extended statistic', 'sample size', 'noise'],
      flow: { from: 'metric', to: 'eval', label: 'p99', detail: ['2.0 s for 3 of 5 min'], color: 'amber' }, focus: ['eval'],
      cmds: [{ c: 'aws cloudwatch describe-alarms --state-value ALARM', o: 'AlarmName   | State | Reason\nCheckoutP99 | ALARM | Threshold Crossed: 5 out of the last 5 datapoints [2.03, 2.02, 2.04, …]', k: 'aws' }] },
    { t: 'Composite alarms', sub: 'One page per incident',
      body: `<p>A <b>composite alarm</b> combines other alarms with a rule: <code>ALARM("ErrorRate") AND ALARM("CheckoutP99")</code>. Put the actions on the composite only, and leave the child alarms without actions. You get one page with the full picture instead of a storm of separate pages, and you can add <code>NOT ALARM("MaintenanceWindow")</code> to mute planned work.</p>`,
      analogy: `One <b>incident commander</b> calls you, instead of every alarm bell in the building.`,
      hook: `<b>Children quiet, composite pages.</b>`,
      words: ['composite alarm', 'alarm rule', 'AND', 'OR', 'NOT', 'suppression'],
      flow: { from: 'alarm', to: 'sns', label: 'ONE PAGE', detail: ['CheckoutDegraded'], color: 'green' }, focus: ['alarm', 'sns'],
      cmds: [{ c: "aws cloudwatch put-composite-alarm --alarm-name CheckoutDegraded --alarm-rule 'ALARM(\"ErrorRate\") AND ALARM(\"CheckoutP99\")' --alarm-actions arn:aws:sns:ap-southeast-1:111122223333:oncall", o: '', k: 'aws' }] },
    { t: 'Every page must be actionable', sub: 'Runbooks and review',
      body: `<p>For each paging alarm, write down: what it means, how bad it is, and the first three things to check (a <b>runbook</b> link in the alarm description). Review pages weekly: if an alarm fired and nobody needed to act, raise the threshold, lengthen the window or demote it to a ticket.</p>`,
      analogy: `A fire alarm with an <b>evacuation map</b> next to it.`,
      hook: `<b>No runbook, no page.</b>`,
      words: ['runbook', 'actionable alert', 'alert review', 'alert fatigue'],
      flow: { from: 'sns', to: 'alarm', label: 'REVIEW', detail: ['tune or demote'], color: 'teal' }, focus: ['sns'],
      cmds: [{ c: 'aws cloudwatch describe-alarms --alarm-names CheckoutDegraded --query "MetricAlarms[].AlarmDescription"', o: '"Checkout is failing or slow for users. Runbook: https://wiki.cloudops.example/runbooks/checkout"', k: 'aws' }] }
  ],
  summary: { title: 'Your pager is worth answering', sub: 'rates · symptoms · p99 · composites · runbooks', text: `<p>Alarm on error rates with metric math (FILL for sparse counts), on symptoms users feel (error rate, p99 latency) with M of N, and combine child alarms into one composite that pages. Every page needs a runbook; tune or demote alarms nobody acted on.</p>` },
  quiz: [
    { q: 'Why alarm on error RATE instead of error COUNT?', a: ['Rates are cheaper', 'A count threshold means different things at different traffic levels', 'Counts are not allowed', 'Rates need no SNS'], c: 1, why: 'The same rate is equally bad at any traffic level.', w: ['Same cost.', null, 'They are allowed.', 'No.'] },
    { q: 'What does FILL(e, 0) do in metric math?', a: ['Fills the disk', 'Replaces missing datapoints of e with 0', 'Sets the threshold', 'Deletes the metric'], c: 1, why: '5XX metrics have no datapoint when there are no errors.', w: ['No.', null, 'No.', 'No.'] },
    { q: 'Which should page someone at 3 a.m.?', a: ['CPU at 70% for one minute', 'Checkout error rate above 5% for 3 of 5 minutes', 'A new log group was created', 'Disk at 40%'], c: 1, why: 'Users are hurting.', w: ['A cause, not a symptom.', null, 'Not urgent.', 'Not urgent.'] },
    { q: 'Where do the actions go in a composite setup?', a: ['On every child alarm', 'On the composite alarm only', 'Nowhere', 'On the dashboard'], c: 1, why: 'One page per incident.', w: ['That causes a page storm.', null, 'Then nobody knows.', 'Dashboards don\'t page.'] }
  ],
  challenge: {
    task: 'Scenario error-burst. The starter pages on raw counts and average latency, so it is noisy. Replace it with: ErrorRate, an expression alarm 100 * FILL(e, 0) / r (e = 5XX Sum, r = RequestCount Sum), period 60, threshold 2 (percent), 3 of 5; CheckoutP99 on TargetResponseTime p99 > 1.5, 3 of 5; both WITHOUT actions; and a composite CheckoutDegraded = ALARM("ErrorRate") AND ALARM("CheckoutP99") that pages sns:oncall. The composite must be in ALARM, ErrorRate must first fire between 09:35 and 09:40, and at most 2 pages may be sent all hour. No LOW flapping finding.',
    starter: `scenario: error-burst
alarms:
  - name: Any5xx
    metric: AWS/ApplicationELB HTTPCode_Target_5XX_Count
    stat: Sum
    period: 60
    threshold: 0
    actions: [sns:oncall]
  - name: SlowAverage
    metric: AWS/ApplicationELB TargetResponseTime
    stat: Average
    period: 60
    threshold: 0.3
    actions: [sns:oncall]
run: |
  aws cloudwatch describe-alarms
`,
    hint: `scenario: error-burst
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
  - name: CheckoutP99
    metric: AWS/ApplicationELB TargetResponseTime
    stat: p99
    period: 60
    threshold: 1.5
    evaluation_periods: 5
    datapoints_to_alarm: 3
composite_alarms:
  - name: CheckoutDegraded
    rule: ALARM("ErrorRate") AND ALARM("CheckoutP99")
    actions: [sns:oncall]
run: |
  aws cloudwatch describe-alarms
  aws cloudwatch describe-alarm-history --alarm-name CheckoutDegraded
`,
    check: r => {
      const w = O.why(r); if (w) return w;
      if (r.config.scenario !== 'error-burst') return 'keep scenario: error-burst';
      const er = O.alarm(r, a => a.name === 'ErrorRate'); if (!er) return 'add an alarm named ErrorRate';
      if (!er.cfg.expression || !/FILL\s*\(/i.test(er.cfg.expression) || !/\//.test(er.cfg.expression)) return 'ErrorRate must be an expression like 100 * FILL(e, 0) / r';
      if (+(er.cfg.evaluation_periods || 1) < 3 || +(er.cfg.datapoints_to_alarm || er.cfg.evaluation_periods || 1) < 2) return 'ErrorRate: use M of N, for example evaluation_periods: 5, datapoints_to_alarm: 3';
      if (er.state !== 'ALARM') return `ErrorRate is ${er.state}`;
      const m = O.firstAlarm(er); if (m < 35 || m > 40) return `ErrorRate first fired at ${OBSLAB.hhmm(m)}; with threshold 2% and 3 of 5 it should fire between 09:35 and 09:40`;
      const p = O.alarm(r, a => a.name === 'CheckoutP99'); if (!p || !/^p99$/i.test(String(p.cfg.stat))) return 'add CheckoutP99 on TargetResponseTime with stat: p99';
      if (p.state !== 'ALARM') return `CheckoutP99 is ${p.state}`;
      const c = r.alarms.find(a => a.composite && /ErrorRate/.test(a.cfg.rule || '') && /CheckoutP99/.test(a.cfg.rule || '') && /AND/.test(a.cfg.rule || ''));
      if (!c) return 'add composite_alarms: CheckoutDegraded with rule ALARM("ErrorRate") AND ALARM("CheckoutP99")';
      if (c.state !== 'ALARM' || !r.pages.some(x => x.alarm === c.name && x.delivered)) return 'the composite must be in ALARM and page sns:oncall';
      if ((er.cfg.actions || []).length || (p.cfg.actions || []).length) return 'remove the actions from the child alarms: only the composite pages';
      if (r.pages.length > 2) return `${r.pages.length} pages were sent; one incident should give at most 2`;
      if (O.find(r, /flapping/)) return 'fix the flapping finding';
      return true;
    }
  },
  next: `Alarms tell you when. Dashboards show you the shape of the whole system at a glance. Next: the golden-signals dashboard.`,
  cheat: [['expression: "100 * FILL(e, 0) / r"', 'error rate'], ['stat: p99 · 3 of 5', 'latency alarm'], ['ALARM("A") AND ALARM("B")', 'composite rule'], ['actions on the composite only', 'one page per incident'], ['AlarmDescription → runbook URL', 'actionable pages']]
});

/* ============ 09 DASHBOARDS ============ */
LESSONS.push({
  id: 'dashboards', num: 9, cat: 'alert', layer: 4, mins: 20, lab: 'obs',
  title: 'Dashboards: The Golden Signals', short: 'Latency, traffic, errors, saturation on one screen',
  overview: `<p>A good dashboard answers "is the service healthy, and if not, where does it hurt?" in five seconds. Build it around the <b>four golden signals</b>: <b>latency</b> (p99), <b>traffic</b> (requests), <b>errors</b> (5XX or error rate) and <b>saturation</b> (how full the bottleneck is: CPU, memory, connections, queue age, throttles). Show alarm thresholds on the graphs, keep one dashboard per service, and define it as code.</p>`,
  hook: `<b>"Latency · traffic · errors · saturation, top to bottom."</b>`,
  why: `When the pager goes off, the dashboard is the first thing you open. Building one for your own portfolio app is also an easy, visual way to show observability skills to employers.`,
  scene: PIPE_SCENE,
  steps: [
    { t: 'Why dashboards', sub: 'Shape at a glance',
      body: `<p>Alarms tell you <b>when</b>; dashboards show <b>shape</b>: did errors start with traffic, or with a deploy? Is latency up everywhere, or just one route? Put the user-facing signals at the top, dependencies below, and the same time range on every widget so lines can be compared.</p>`,
      analogy: `A car <b>dashboard</b>: speed, fuel, temperature, warnings, all in one place.`,
      hook: `<b>Alarms say when. Dashboards show shape.</b>`,
      words: ['dashboard', 'widget', 'time range', 'correlation'],
      flow: { from: 'cw', to: 'dash', label: 'WIDGETS', detail: ['4 golden signals'], color: 'teal' }, focus: ['dash'],
      cmds: [{ c: 'aws cloudwatch get-dashboard --dashboard-name orders-golden-signals', o: 'Dashboard orders-golden-signals (4 widgets, last 60 min)', k: 'aws' }] },
    { t: 'Latency and traffic', sub: 'How slow, how busy',
      body: `<p><b>Latency</b>: TargetResponseTime p99 (and p50 for contrast). <b>Traffic</b>: RequestCount Sum per minute. Seen together they explain a lot: latency rising <i>with</i> traffic is saturation; latency rising with <i>flat</i> traffic is a dependency or a bad deploy.</p>`,
      analogy: `<b>Queue length</b> and <b>wait time</b> at a bank: together they tell you whether you need more tellers.`,
      hook: `<b>Latency up + traffic flat = something broke.</b>`,
      words: ['latency', 'traffic', 'p50', 'p99', 'RequestCount'],
      flow: { from: 'cw', to: 'dash', label: 'p99 · req/min', detail: ['480 req/min at 09:40'], color: 'blue' }, focus: ['cw', 'dash'],
      cmds: [{ c: 'aws cloudwatch get-metric-statistics --namespace AWS/ApplicationELB --metric-name RequestCount --statistics Sum --period 600', o: 'Time  | Sum\n09:30 | 1200\n09:40 | 4800\n09:50 | 4800', k: 'aws' }] },
    { t: 'Errors and saturation', sub: 'What is failing, what is full',
      body: `<p><b>Errors</b>: 5XX count or error rate. <b>Saturation</b>: the resource that runs out first: EC2 CPU, memory (agent), RDS connections, Lambda <code>ConcurrentExecutions</code> and <code>Throttles</code>, SQS <code>ApproximateAgeOfOldestMessage</code>. A queue whose oldest message keeps getting older is a backlog that will hurt soon.</p>`,
      analogy: `A <b>full parking lot</b> (saturation) causes the <b>cars circling</b> (errors and waits).`,
      hook: `<b>Saturation = whatever fills up first.</b>`,
      words: ['saturation', 'Throttles', 'ConcurrentExecutions', 'ApproximateAgeOfOldestMessage', 'backlog'],
      flow: { from: 'cw', to: 'alarm', label: 'BACKLOG', detail: ['oldest message 6 min'], color: 'red' }, focus: ['alarm'],
      cmds: [{ c: 'aws cloudwatch get-metric-statistics --namespace AWS/Lambda --metric-name Throttles --statistics Sum --period 600', o: 'Time  | Sum\n09:40 | 260\n09:50 | 357', k: 'err' }] },
    { t: 'Alarms on the graph', sub: 'Thresholds in context',
      body: `<p>Add alarm widgets or threshold annotations so everyone sees how close a metric is to paging, and where it crossed. Red bands show when the alarm was in ALARM; you can line them up with deploys and traffic changes on the other widgets.</p>`,
      analogy: `The <b>red zone</b> on a car's rev counter.`,
      hook: `<b>Show the threshold on the graph.</b>`,
      words: ['alarm widget', 'annotation', 'threshold line'],
      flow: { from: 'alarm', to: 'dash', label: 'ANNOTATE', detail: ['threshold 300 s'], color: 'amber' }, focus: ['alarm', 'dash'],
      cmds: [{ c: 'aws cloudwatch describe-alarms --state-value ALARM', o: 'AlarmName | State | Reason\nQueueAge  | ALARM | Threshold Crossed: 1 out of the last 1 datapoints [360]…', k: 'aws' }] },
    { t: 'Dashboards as code', sub: 'Reviewable and repeatable',
      body: `<p>Clicking dashboards together means they drift and nobody knows who changed what. Define them in CloudFormation (<code>AWS::CloudWatch::Dashboard</code>), CDK or Terraform next to the service, so every environment gets the same view. Use automatic dashboards and Container Insights / Lambda Insights for quick wins.</p>`,
      analogy: `A <b>recipe</b> instead of cooking from memory each time.`,
      hook: `<b>Dashboard lives in the repo.</b>`,
      words: ['AWS::CloudWatch::Dashboard', 'put-dashboard', 'Container Insights', 'Lambda Insights'],
      flow: { from: 'dash', to: 'oncall', label: 'SHARE', detail: ['same view for everyone'], color: 'green' }, focus: ['dash', 'oncall'],
      cmds: [{ c: 'aws cloudwatch put-dashboard --dashboard-name orders-golden-signals --dashboard-body file://dashboard.json', o: '{ "DashboardValidationMessages": [] }', k: 'aws' }] }
  ],
  summary: { title: 'One screen tells the story', sub: 'latency · traffic · errors · saturation · as code', text: `<p>Build one dashboard per service around the four golden signals: p99 latency, request count, errors, and the resource that saturates first. Show alarm thresholds on the graphs, keep one time range, and define the dashboard as code.</p>` },
  quiz: [
    { q: 'Which is a saturation metric?', a: ['RequestCount', 'HTTPCode_Target_5XX_Count', 'AWS/SQS ApproximateAgeOfOldestMessage', 'TargetResponseTime'], c: 2, why: 'A growing backlog shows a full consumer.', w: ['Traffic.', 'Errors.', null, 'Latency.'] },
    { q: 'Latency rises while traffic is flat. Most likely?', a: ['Normal growth', 'A dependency problem or a bad deploy', 'The dashboard is wrong', 'More users'], c: 1, why: 'Not load-related.', w: ['Traffic is flat.', null, 'Unlikely.', 'Traffic is flat.'] },
    { q: 'Why define dashboards as code?', a: ['They load faster', 'Same view in every environment, reviewed and versioned', 'Code dashboards are free', 'Required by AWS'], c: 1, why: 'Repeatable and auditable.', w: ['No.', null, 'Same price.', 'Not required.'] },
    { q: 'Which statistic for the latency widget?', a: ['Sum', 'p99 (and p50)', 'SampleCount', 'Minimum'], c: 1, why: 'Percentiles show the tail.', w: ['Meaningless.', null, 'That is traffic.', 'Hides problems.'] }
  ],
  challenge: {
    task: 'Scenario traffic-spike: at 09:40 traffic jumps 4×, Lambda invoice-worker throttles and SQS backs up. Build dashboard orders-golden-signals with at least 4 widgets covering all four golden signals: traffic (RequestCount Sum), errors (HTTPCode_Target_5XX_Count Sum), latency (TargetResponseTime p99) and saturation (for example AWS/SQS ApproximateAgeOfOldestMessage Maximum). Add alarm QueueAge (age Maximum > 300 s, actions sns:oncall) and link it to the saturation widget with alarm: QueueAge. QueueAge must be in ALARM. Run dashboard.',
    starter: `scenario: traffic-spike
dashboard:
  name: orders-golden-signals
  widgets:
    - { title: CPU i-0a1, metric: AWS/EC2 CPUUtilization, stat: Average, dimensions: { InstanceId: i-0a1 } }
    - { title: CPU i-0b2, metric: AWS/EC2 CPUUtilization, stat: Average, dimensions: { InstanceId: i-0b2 } }
alarms:
  - name: Api5xx
    metric: AWS/ApplicationELB HTTPCode_Target_5XX_Count
    stat: Sum
    period: 60
    threshold: 5
    treat_missing_data: notBreaching
    actions: [sns:oncall]
run: |
  dashboard
`,
    hint: `scenario: traffic-spike
dashboard:
  name: orders-golden-signals
  widgets:
    - { title: Traffic (req/min), metric: AWS/ApplicationELB RequestCount, stat: Sum }
    - { title: Errors (5XX/min), metric: AWS/ApplicationELB HTTPCode_Target_5XX_Count, stat: Sum }
    - { title: Latency p99 (s), metric: AWS/ApplicationELB TargetResponseTime, stat: p99 }
    - { title: Saturation (queue age s), metric: AWS/SQS ApproximateAgeOfOldestMessage, stat: Maximum, alarm: QueueAge }
alarms:
  - name: Api5xx
    metric: AWS/ApplicationELB HTTPCode_Target_5XX_Count
    stat: Sum
    period: 60
    threshold: 5
    treat_missing_data: notBreaching
    actions: [sns:oncall]
  - name: QueueAge
    metric: AWS/SQS ApproximateAgeOfOldestMessage
    stat: Maximum
    period: 60
    threshold: 300
    actions: [sns:oncall]
run: |
  dashboard
`,
    check: r => {
      const w = O.why(r); if (w) return w;
      if (r.config.scenario !== 'traffic-spike') return 'keep scenario: traffic-spike';
      const d = r.config.dashboard; if (!d || d.name !== 'orders-golden-signals') return 'name the dashboard orders-golden-signals';
      const ws = d.widgets || []; const has = (re, st) => ws.some(x => re.test(String(x.metric)) && (!st || st.test(String(x.stat || 'Average'))));
      if (!has(/RequestCount/, /^sum$/i)) return 'traffic widget: AWS/ApplicationELB RequestCount, stat Sum';
      if (!has(/5XX|Errors/, /^sum$/i)) return 'errors widget: HTTPCode_Target_5XX_Count, stat Sum';
      if (!has(/TargetResponseTime/, /^p9\d$/i)) return 'latency widget: TargetResponseTime with stat p99';
      if (!has(/CPUUtilization|mem_used|ConcurrentExecutions|Throttles|ApproximateAgeOfOldestMessage|DatabaseConnections/)) return 'saturation widget: queue age, throttles, concurrency, CPU or memory';
      const a = O.alarm(r, x => !x.composite && O.watches(x, /ApproximateAgeOfOldestMessage/)); if (!a) return 'add alarm QueueAge on AWS/SQS ApproximateAgeOfOldestMessage';
      if (a.state !== 'ALARM') return `QueueAge is ${a.state}: Maximum > 300 seconds`;
      if (!ws.some(x => x.alarm === a.name)) return `link the saturation widget to the alarm (alarm: ${a.name})`;
      if (!O.okCmd(r, /^dashboard/)) return 'run: dashboard';
      return true;
    }
  },
  next: `Dashboards show which service hurts. To see which hop inside one request is slow, you need traces. Next: X-Ray and OpenTelemetry.`,
  cheat: [['latency p99 · traffic Sum · errors Sum · saturation Max', 'golden signals'], ['ApproximateAgeOfOldestMessage', 'queue backlog'], ['Throttles · ConcurrentExecutions', 'Lambda saturation'], ['AWS::CloudWatch::Dashboard', 'dashboard as code'], ['aws cloudwatch put-dashboard --dashboard-body file://d.json', 'publish']]
});
