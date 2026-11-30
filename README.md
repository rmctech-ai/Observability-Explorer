# 📈 Observability Explorer — See Inside Production

Interactive lessons on **AWS observability** for cloud engineers: **CloudWatch metrics and percentiles, the CloudWatch agent and custom metrics, structured logs, Logs Insights, metric filters, alarms, alerting design, golden-signals dashboards, X-Ray tracing, Prometheus/PromQL and Grafana, SLOs and error budgets, observability security and cost**, ending with an **on-call incident capstone** from page to root-cause analysis. Every lesson animates what is happening, with analogies, memory hooks, trigger words, quizzes and an **Observability Lab** that replays one realistic production hour so you can query it, alarm on it and debug it.

> Created by **Raul** ([@rmctech-ai](https://github.com/rmctech-ai)) · Freelance AI Automation Specialist on the path to Cloud Security.
> 🏠 Part of **[Raul's Cloud Learning Hub](https://rmctech-ai.github.io/)** · Live course: https://rmctech-ai.github.io/Observability-Explorer/
> The Explorer course format is inspired by [Protocol Explorer](https://protocol-explorer-alpha.vercel.app/) by Dilum Sanjaya. All lessons, the observability simulator and study tools are my own work.

![Observability Explorer](docs/screenshots/hero.png)

---

## 📘 HOW IT WORKS

**Where it fits:** Cloud Engineer lane, step 12 of the [post-CCP study roadmap](https://rmctech-ai.github.io/roadmap.html), right after CI/CD and before Serverless.

| | |
|---|---|
| **The lab** | **▶ Observability Lab**: one simulated hour (09:00–09:59 UTC) of a production workload: ALB → two EC2 instances running `orders-api` → RDS and a payments API, plus SQS → Lambda and a nightly backup job. Pick a **scenario** (healthy, error-burst, slow-db, memory-leak, disk-full, traffic-spike, silent-failure) and the lab generates matching metrics, logs, traces and Prometheus series. Alarms are drawn as charts with red bands while in ALARM, pages show who got notified, and an observability review lists findings. |
| **What you type** | A `lab.yaml`: config sections (`scenario`, `agent`, `logging`, `metric_filters`, `custom_metrics`, `alarms`, `composite_alarms`, `sns_topics`, `dashboard`, `tracing`, `prometheus`, `slo`) plus a `run: \|` block of commands: `aws cloudwatch …`, `aws logs …` (including Logs Insights queries), `aws xray …`, `promql '…'`, `slo status`, `dashboard`, `ssm i-0a1 df -h`. `Ctrl+Enter` runs. |
| **Course tip** | Change one thing at a time and replay the hour. Every run of the same file gives identical data, so you can see exactly what your change did to an alarm. |
| **Then do it for real** | Add the same alarms, a golden-signals dashboard and an SLO to your own project (CloudWatch free tier covers 10 alarms and 3 dashboards), then write one real RCA. |

Everything runs in your browser. Nothing touches a real AWS account, so break things freely.

**The study loop (60–90 min per lesson)**

1. Read the overview and the "why" (5 min). Say where you'd use it at work.
2. Walk the 5 steps with the **Diagram** tab open (20 min). Write down each Memory Hook.
3. Retype the commands or code in the lab. Don't copy-paste (15 min).
4. Take the quiz (5 min). Reread the step behind every wrong answer.
5. Do the ⚑ challenge **without the hint** (15–30 min). Hint only after 15 minutes stuck.
6. Log it (5 min): one line in your learning log with what you built and what surprised you.

Progress and XP live in this browser's local storage, so study on one browser profile. Sunday: reread the Cheat Sheet and redo one old challenge with no hints.

---

## ▶ Run it

No build step. Plain HTML/CSS/JS.

```bash
python3 -m http.server 8000     # then open http://localhost:8000
```

### Publish on GitHub Pages

GitHub → **Settings → Pages → Deploy from a branch → `main` / root → Save** → `https://rmctech-ai.github.io/Observability-Explorer/`

---

## 🧭 How to use it

| Area | What it does |
|---|---|
| **Observability** (left) | 14 lessons in five tracks: signals & metrics, logs, alarms & dashboards, traces & Prometheus, SLOs/cost/incidents. |
| **◈ DIAGRAM** tab | Animated scene for every step: the app, the agent, CloudWatch, alarms, SNS, X-Ray, Prometheus, the SLO budget. |
| **$_ COMMANDS** tab | Types out real `aws cloudwatch`, `aws logs`, `aws xray`, PromQL and SSM commands with realistic output. |
| **▶ OBSERVABILITY LAB** tab | Edit `lab.yaml`, replay the hour, read the terminal, alarm charts, dashboard, pages sent and findings. |
| **Step Details** (right) | Explanation, **Analogy**, **Memory Hook**, **Trigger Words**. |
| **Command Flow** (bottom) | Log of every command so far with type, output and status. |
| **XP, review & flashcards** | Earn XP for steps, quizzes and challenges; spaced-repetition review of quiz questions. Saved in your browser. |
| **Cheat Sheet** | Key commands for every lesson (also [`CHEATSHEET.md`](CHEATSHEET.md)). |

**Keyboard:** `→` / `←` steps · `Space` play · `Ctrl+K` search · `Ctrl+Enter` run the lab · `Esc` close. Dark theme by default, light theme one click away.

### The Observability Lab

The engine replays a seeded, minute-by-minute hour, so results are repeatable:

- **Metrics** in real namespaces with real names and dimensions: `AWS/ApplicationELB` (RequestCount, HTTPCode_Target_5XX_Count that only reports when non-zero, TargetResponseTime with percentiles, healthy hosts), `AWS/EC2`, `AWS/RDS`, `AWS/Lambda`, `AWS/SQS`, `CWAgent` (only when the agent is on), `Jobs/Heartbeat`, EMF metrics and your own metric filters.
- **Alarms** with periods, all statistics including `pNN`, comparison operators, M of N, all four `treat_missing_data` modes, metric-math expressions with `FILL()`, composite alarm rules, SNS actions and alarm history.
- **Logs** in text or JSON (your choice), with levels, extra fields, retention and KMS settings, CloudWatch **filter patterns** (text terms, `?OR`, `-NOT`, `{ $.field op value }`) and a **Logs Insights** engine (`fields`, `filter`, `parse`, `stats … by … bin()`, `sort`, `limit`, `dedup`).
- **X-Ray** traces with segments, a service graph and filter expressions; **Prometheus** counters, histograms and a PromQL subset (`rate`, `increase`, `sum/avg/max by`, `histogram_quantile`, label regex matchers, vector math).
- **SLO** math (SLI, burn rate over 1 h and 5 min, budget consumed) and an **observability review** that flags PII in logs, never-expiring retention, DEBUG in production, high-cardinality dimensions, 100% trace sampling, missing error alarms, silent heartbeats, flapping alarms and alarms that page nobody.

![Alarm charts](docs/screenshots/lab-alarms.png)

![Golden-signals dashboard](docs/screenshots/lab-dashboard.png)

---

## 📚 Curriculum (14 lessons · 70 steps · 56 quiz questions · 14 hands-on challenges)

| # | Lesson | Track | Lab challenge |
|---|---|---|---|
| 01 | What Is Observability? | SIGNALS | Diagnose a failing checkout with a metric, a log search and a trace |
| 02 | CloudWatch Metrics & Percentiles | SIGNALS | Catch slow requests with p99 and confirm the database is the cause |
| 03 | CloudWatch Agent & Custom Metrics | SIGNALS | See a memory leak with the agent; remove a requestId dimension |
| 04 | CloudWatch Logs & Structured Logging | LOGS | JSON, INFO, 30-day retention, no card numbers or emails |
| 05 | Logs Insights Queries | LOGS | Find the failing route and version; p99 latency by bin(5m) |
| 06 | Metric Filters: Logs → Metrics | LOGS | Count slow queries from text logs and alarm on them |
| 07 | CloudWatch Alarms, Step by Step | ALERTING | Make a silent backup failure page on-call |
| 08 | Alerting That Works | ALERTING | Error-rate math, a p99 alarm and one composite page |
| 09 | Dashboards: The Golden Signals | ALERTING | Latency, traffic, errors and saturation during a traffic spike |
| 10 | Distributed Tracing with X-Ray | TRACING | Prove the database call is the slow hop, at 5% sampling |
| 11 | Prometheus, PromQL & Grafana | TRACING | Error ratio per route and p99 with histogram_quantile |
| 12 | SLIs, SLOs & Error Budgets | RELIABILITY | A 14.4× fast-burn alarm for a 99.9% SLO |
| 13 | Observability Security & Cost | RELIABILITY | Clean a careless setup to zero findings |
| 14 | Capstone: On-Call Incident to RCA | RELIABILITY | A full-disk incident: impact, logs, host, and an alarm 40 minutes earlier |

## 🎯 Study plan (about 25 hours/week)

- **Week 1:** Lessons 1–7: signals, metrics, logs and alarms.
- **Week 2:** Lessons 8–14: alert design, dashboards, tracing, Prometheus, SLOs and the capstone. Then add alarms, a dashboard and an SLO to your own portfolio app.

Pairs well with **Serverless Explorer**, **Docker & Kubernetes Explorer**, **Cloud Security Explorer** and **Well-Architected Explorer** in the hub.

---

## 🗂 Project structure

```
index.html              app shell
css/style.css           theme (dark default + light)
js/course.js            course constants (tracks, levels, command types)
js/lessons/*.js         14 lessons: steps, diagrams, commands, quizzes, challenges
js/obs.js               Observability Lab engine: simulated hour, metrics, logs, Insights, alarms, X-Ray, PromQL, SLOs, findings
js/yaml.js              small YAML parser for lab.yaml
js/lab.js               Observability Lab UI (terminal, alarm charts, dashboard, pages, findings)
js/app.js, diagram.js, explain.js, study.js, icons.js   Explorer framework
tools/check-challenges.js   every hint must pass and every starter must fail
tools/validate.js           lesson data checks
tools/build-cheatsheet.js   regenerates CHEATSHEET.md
```

```bash
node tools/validate.js js/lessons
node tools/check-challenges.js
node tools/build-cheatsheet.js
```

Simulated data is for learning. Prices are approximate (us-east-1, 2026); always confirm in the AWS documentation and pricing pages.

## 📄 License

MIT © 2026 Raul (rmctech-ai)
