# Observability Cheat Sheet

_Auto-generated from the Observability Explorer lessons. One master memory hook + the key commands per lesson._

## 01 · What Is Observability?

> ★ "Metrics say WHAT, logs say WHY, traces say WHERE."

| Command | What it does |
|---|---|
| `metrics = WHAT · logs = WHY · traces = WHERE` | the three signals |
| `latency · traffic · errors · saturation` | golden signals |
| `aws cloudwatch get-metric-statistics …` | read a metric |
| `aws logs filter-log-events --filter-pattern ERROR` | search logs |
| `aws xray get-trace-summaries --filter-expression 'fault = true'` | find broken requests |

**Memory hooks:**

- **Monitoring vs observability**: Monitoring: is it broken? Observability: why?
- **Metrics: what is happening**: Metrics = numbers + time. Great for alarms.
- **Logs: why it happened**: Logs = events + context. Great for "why?"
- **Traces: where the time went**: Traces = one request, every hop, timed.
- **Put them together**: Alarm → logs → traces → fix.

## 02 · CloudWatch Metrics & Percentiles

> ★ "Namespace + name + dimensions. Period + statistic. p99, not average."

| Command | What it does |
|---|---|
| `aws cloudwatch list-metrics --namespace NS` | what exists |
| `--dimensions Name=InstanceId,Value=i-0b2` | one series |
| `--statistics Sum --period 300` | counts per 5 min |
| `--extended-statistics p99` | tail latency |
| `Sum=counts · Max=saturation · p99=latency` | pick the statistic |

**Memory hooks:**

- **Namespaces and names**: AWS/Service + MetricName.
- **Dimensions**: Dimensions slice a metric: one series per value.
- **Periods and statistics**: Counts → Sum. Saturation → Maximum.
- **Why averages lie: p99**: Average hides pain. p99 shows it.
- **Follow the dependency**: Front slow? Check the back.

## 03 · CloudWatch Agent & Custom Metrics

> ★ "No agent, no memory metric. Dimensions must be few."

| Command | What it does |
|---|---|
| `agent → CWAgent mem_used_percent, disk_used_percent` | inside the OS |
| `CloudWatchAgentServerPolicy` | agent permissions |
| `EMF JSON log line → metric` | custom metrics from code |
| `dimensions: Service, Route, Status` | low cardinality |
| `ids → logs/traces, not dimensions` | avoid the bill |

**Memory hooks:**

- **What EC2 can and can't see**: EC2 sees CPU, not RAM or disk space.
- **Install the CloudWatch agent**: Agent → CWAgent mem_used_percent · disk_used_percent.
- **Custom metrics**: EMF: log once, get a metric free.
- **The cardinality trap**: Ids go in logs, not dimensions.
- **Catch the leak**: Steady climb, no drop = leak.

## 04 · CloudWatch Logs & Structured Logging

> ★ "JSON lines, INFO level, 30-day retention, no secrets."

| Command | What it does |
|---|---|
| `aws logs describe-log-groups` | groups + retention |
| `aws logs tail GROUP --since 10m` | live view |
| `--filter-pattern '{ $.status >= 500 }'` | JSON filter |
| `aws logs put-retention-policy --retention-in-days 30` | stop paying forever |
| `JSON · INFO · requestId · no PII` | logging rules |

**Memory hooks:**

- **Groups and streams**: Group = settings. Stream = one source.
- **Structured (JSON) logs**: Log JSON. Always include requestId.
- **Log levels**: Prod = INFO. DEBUG only on purpose.
- **Retention and cost**: Set retention on every log group.
- **Keep secrets and personal data out**: Log ids, never secrets or PII.

## 05 · Logs Insights Queries

> ★ "filter → stats … by … → sort desc → limit."

| Command | What it does |
|---|---|
| `fields @timestamp, route, status` | columns |
| `filter status >= 500 and route = "/checkout"` | rows |
| `stats count(*) as n by route, version` | group |
| `stats pct(latencyMs, 99) by bin(5m)` | over time |
| `parse @message "* * *" as a, b, c` | text logs |
| `sort n desc \| limit 10` | top N |

**Memory hooks:**

- **fields and filter**: fields = columns. filter = rows.
- **stats … by**: stats count(*) by X | sort desc.
- **Over time with bin()**: by bin(5m) = when did it start?
- **parse text logs**: parse "* * *" as a, b, c: one name per star.
- **Cost and speed**: Narrow the time range first.

## 06 · Metric Filters: Logs → Metrics

> ★ "Pattern matches → metric +1 → alarm."

| Command | What it does |
|---|---|
| `--filter-pattern '"slow query"'` | text phrase |
| `?ERROR ?FATAL · -health` | OR · NOT |
| `'{ $.status >= 500 }'` | JSON field |
| `metricValue=1,defaultValue=0` | count, no gaps |
| `aws logs filter-log-events` | test the pattern first |

**Memory hooks:**

- **What a metric filter does**: Filter = pattern + metric + value.
- **Text patterns**: words = AND · ?word = OR · -word = NOT · "phrase".
- **JSON patterns**: { $.field op value } needs JSON logs.
- **Default value 0**: defaultValue 0 → no gaps.
- **Alarm on it**: Log pattern → metric → alarm → page.

## 07 · CloudWatch Alarms, Step by Step

> ★ "Period → statistic → threshold → M of N → missing data → action."

| Command | What it does |
|---|---|
| `--evaluation-periods 5 --datapoints-to-alarm 3` | M of N |
| `--treat-missing-data breaching` | heartbeats |
| `--treat-missing-data notBreaching` | sparse error counts |
| `--alarm-actions arn:aws:sns:…:oncall` | page someone |
| `aws cloudwatch describe-alarm-history` | what changed and why |

**Memory hooks:**

- **Anatomy of an alarm**: Say the alarm as a sentence.
- **The three states**: OK · ALARM · INSUFFICIENT_DATA.
- **M out of N**: 3 of 5 beats 1 of 1.
- **Treat missing data**: Heartbeat → breaching. Error count → notBreaching.
- **Actions and SNS**: No action = nobody knows.

## 08 · Alerting That Works: Rates, Symptoms, Composites

> ★ "Alert on symptoms, as rates. One incident, one page."

| Command | What it does |
|---|---|
| `expression: "100 * FILL(e, 0) / r"` | error rate |
| `stat: p99 · 3 of 5` | latency alarm |
| `ALARM("A") AND ALARM("B")` | composite rule |
| `actions on the composite only` | one page per incident |
| `AlarmDescription → runbook URL` | actionable pages |

**Memory hooks:**

- **Counts vs rates**: Alarm on error RATE: 100 * FILL(e,0) / r.
- **Symptoms, not causes**: Page on pain. Ticket on causes.
- **Percentile alarms**: Latency alarm = p99 + 3 of 5.
- **Composite alarms**: Children quiet, composite pages.
- **Every page must be actionable**: No runbook, no page.

## 09 · Dashboards: The Golden Signals

> ★ "Latency · traffic · errors · saturation, top to bottom."

| Command | What it does |
|---|---|
| `latency p99 · traffic Sum · errors Sum · saturation Max` | golden signals |
| `ApproximateAgeOfOldestMessage` | queue backlog |
| `Throttles · ConcurrentExecutions` | Lambda saturation |
| `AWS::CloudWatch::Dashboard` | dashboard as code |
| `aws cloudwatch put-dashboard --dashboard-body file://d.json` | publish |

**Memory hooks:**

- **Why dashboards**: Alarms say when. Dashboards show shape.
- **Latency and traffic**: Latency up + traffic flat = something broke.
- **Errors and saturation**: Saturation = whatever fills up first.
- **Alarms on the graph**: Show the threshold on the graph.
- **Dashboards as code**: Dashboard lives in the repo.

## 10 · Distributed Tracing with X-Ray

> ★ "One trace id, a timed segment per hop: follow the slowest bar."

| Command | What it does |
|---|---|
| `X-Amzn-Trace-Id / traceparent` | propagation |
| `aws xray get-service-graph` | service map |
| `--filter-expression 'responsetime > 1 AND service("orders-db")'` | find slow traces |
| `reservoir 1/s + 5%` | sampling |
| `--tracing-config Mode=Active · ADOT` | turn it on |

**Memory hooks:**

- **Trace ids and propagation**: Pass the trace id on every call.
- **Segments and subsegments**: Longest bar = where the time went.
- **The service map**: Red node on the map = start there.
- **Sampling**: 1 per second + 5% is enough.
- **OpenTelemetry and ADOT**: Instrument with OTel, export anywhere.

## 11 · Prometheus, PromQL & Grafana

> ★ "rate() the counter, sum by the label, histogram_quantile the buckets."

| Command | What it does |
|---|---|
| `rate(http_requests_total[5m])` | counter → per second |
| `sum by (route) (…)` | aggregate |
| `{status=~"5.."}` | regex label match |
| `histogram_quantile(0.99, sum by (le) (rate(x_bucket[5m])))` | p99 |
| `for: 5m` | alert must hold |
| `AMP · AMG · Alertmanager` | AWS managed stack |

**Memory hooks:**

- **Pull model and labels**: Prometheus pulls; labels are dimensions.
- **Counters and rate()**: Counter → rate(x[5m]).
- **sum by and ratios**: sum by (route) errors ÷ sum by (route) all.
- **Histograms and p99**: histogram_quantile(0.99, sum by (le) (rate(…_bucket[5m]))).
- **Grafana, alerts and AWS**: PromQL in Grafana; for: 5m in alert rules.

## 12 · SLIs, SLOs & Error Budgets

> ★ "SLI = good ÷ total. Budget = 100% − SLO. Page on fast burn."

| Command | What it does |
|---|---|
| `SLI = good ÷ total` | measure |
| `99.9% / 30 d ≈ 43 min budget` | error budget |
| `burn = error ratio ÷ (1 − SLO)` | burn rate |
| `(FILL(e,0)/r)/0.001 > 14.4` | fast-burn alarm (99.9%) |
| `14.4× 1h&5m page · 6× 6h&30m ticket` | multi-window |

**Memory hooks:**

- **SLI: measure good experience**: SLI = good ÷ total.
- **SLO and error budget**: 99.9% = 43 minutes a month to spend.
- **Burn rate**: Burn rate = error ratio ÷ (1 − SLO).
- **Multi-window burn alerts**: 14.4× (1h & 5m) pages. 6× (6h & 30m) tickets.
- **Using the budget**: Budget left → ship. Budget gone → fix.

## 13 · Observability Security & Cost

> ★ "Log less secret, keep less forever, label less, sample more wisely."

| Command | What it does |
|---|---|
| `aws logs put-data-protection-policy` | mask PII |
| `aws logs associate-kms-key` | customer KMS key |
| `CloudTrail = API audit · app logs = your code` | which log |
| `retention · IA log class · sampling · cardinality` | cost levers |
| `cw-loggroup-retention-period-check` | Config rule |

**Memory hooks:**

- **Sensitive data in logs**: Redact in code, mask in CloudWatch, rotate if leaked.
- **Encryption and access**: KMS for control, IAM for who.
- **App logs vs CloudTrail**: CloudTrail = who did what to AWS.
- **The cost levers**: Ingest less · keep shorter · label fewer · sample.
- **Make it a review**: Checklist + Config rules + IaC defaults.

## 14 · Capstone: On-Call Incident to RCA

> ★ "Impact → evidence → mitigate → root cause → prevent."

| Command | What it does |
|---|---|
| `get-metric-statistics 5XX Sum` | impact |
| `filter status >= 500 \| stats count(*) by instance, msg` | narrow it down |
| `ssm i-0a1 df -h · du -sh /var/*` | confirm |
| `aws elbv2 deregister-targets` | mitigate |
| `disk_used_percent > 85 → page` | prevent |
| `timeline · impact · root cause · actions` | RCA |

**Memory hooks:**

- **Acknowledge and size the impact**: Ack, measure, communicate.
- **Find the error in the logs**: stats count(*) by instance, msg.
- **Confirm on the host**: df -h, then du -sh to find what filled it.
- **Mitigate first**: Mitigate, verify, then fix properly.
- **RCA and prevention**: Every RCA ends with an alarm that fires earlier.

