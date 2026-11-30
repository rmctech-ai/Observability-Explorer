window.COURSE = {
 "short": "Observability",
 "key": "observability-explorer-v1",
 "prompt": "$",
 "termTitle": "terminal",
 "where": "aws cli",
 "lab": "obs",
 "handsOn": "Observability Lab challenge",
 "errRe": "ALARM|error|Error|ERROR|FATAL|timed out|timeout|denied|Denied|throttl|Throttl|5\\d\\d |failed|OOMKilled|ENOSPC|FAST BURN",
 "cats": [["all", "ALL"], ["signals", "SIGNALS"], ["logs", "LOGS"], ["alert", "ALERTING"], ["trace", "TRACING"], ["rel", "RELIABILITY"]],
 "catTitle": { "signals": "SIGNALS & METRICS", "logs": "LOGS", "alert": "ALARMS & DASHBOARDS", "trace": "TRACES & PROMETHEUS", "rel": "SLOs, COST & INCIDENTS" },
 "kinds": {
  "cli": ["SHELL", "#16a34a"],
  "aws": ["AWS CLI", "#d97706"],
  "log": ["LOGS", "#0d9488"],
  "query": ["QUERY", "#2563eb"],
  "conf": ["CONFIG", "#7c3aed"],
  "err": ["FAILURE", "#e11d48"]
 },
 "layers": ["SIGNALS", "METRICS", "LOGS", "ALERTS", "TRACES", "RELIABILITY"],
 "levels": [[0, "FLYING BLIND"], [150, "LOG READER"], [400, "METRIC WATCHER"], [800, "ALARM TUNER"], [1300, "TRACE DETECTIVE"], [2000, "ON-CALL ENGINEER"], [2900, "SRE"]]
};
COURSE.errRe = new RegExp(COURSE.errRe);
