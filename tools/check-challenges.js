// Runs every lesson challenge in the observability lab: the hint must pass, the starter must not.
// node tools/check-challenges.js [-v]
global.window = global; const fs = require('fs'), path = require('path');
['yaml.js', 'obs.js', 'lab.js'].forEach(f => eval(fs.readFileSync(path.join(__dirname, '../js', f), 'utf8')));
const dir = path.join(__dirname, '../js/lessons');
fs.readdirSync(dir).filter(f => /^\d/.test(f)).sort().forEach(f => eval(fs.readFileSync(path.join(dir, f), 'utf8')));
let bad = 0; const verbose = process.argv.includes('-v');
for (const l of LESSONS) {
  const ch = l.challenge; if (!ch || !ch.check) continue;
  const test = text => { const r = LAB.run('obs', text, ch); try { return ch.check(r); } catch (e) { return 'check error: ' + e.stack; } };
  const h = test(ch.hint), s = test(ch.starter);
  if (h !== true) { bad++; console.log(`HINT FAILS ${l.num} ${l.id}: ${h}`); }
  if (s === true) { bad++; console.log(`STARTER PASSES ${l.num} ${l.id}`); } else if (verbose) console.log(`ok ${l.num} ${l.id} starter says: ${s}`);
}
console.log(LESSONS.filter(l => l.challenge).length + ' challenges, problems ' + bad);
