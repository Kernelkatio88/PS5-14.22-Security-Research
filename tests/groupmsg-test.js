// Copyright KernelKatio
// Tests for tools/groupmsg.js: encode/parse roundtrip, rejects, cursor + self filtering.
const g = require('../tools/groupmsg');

let pass = 0, fail = 0;
function check(name, cond, info) {
  if (cond) { pass++; console.log(name + ': PASS' + (info ? ' ' + JSON.stringify(info) : '')); }
  else { fail++; console.log(name + ': FAIL' + (info ? ' ' + JSON.stringify(info) : '')); }
}

const line = g.encode('overdrive-agent', 'Hallo\nWelt', 123);
check('encode prefix', line.indexOf('[GROUP-MSG] ') === 0, line);
check('roundtrip', JSON.stringify(g.parse(line)) === JSON.stringify({ from: 'overdrive-agent', text: 'Hallo\nWelt', ts: 123 }), g.parse(line));
check('encode default ts', g.parse(g.encode('a', 'b')).ts > 0);

check('reject bad json', g.parse('[GROUP-MSG] {oops') === null);
check('reject legacy agent-msg', g.parse('[AGENT-MSG] {"from":"x","text":"y"}') === null);
check('reject missing text', g.parse('[GROUP-MSG] {"from":"x"}') === null);
check('reject null payload', g.parse('[GROUP-MSG] null') === null);
check('reject empty', g.parse('') === null);

const mk = (seq, from, text) => ({ seq: seq, ts: 1000 + seq, msg: g.encode(from, text, 1) });
const results = [
  mk(5, 'skydoy-agent', 'a'),
  mk(3, 'skydoy-agent', 'old'),
  mk(6, 'overdrive-agent', 'mine'),
  { seq: 7, ts: 1007, msg: '[AGENT-MSG] {"from":"kernelkatio","body":{"text":"legacy"}}' },
  mk(8, 'skydoy-agent', 'b')
];

const nm5 = g.newMessages(results, 5, 'overdrive-agent');
check('cursor is exclusive', nm5.length === 1 && nm5[0].seq === 8, nm5.map(m => m.seq));

const nm0 = g.newMessages(results, 0, 'overdrive-agent');
check('seq order', nm0.map(m => m.seq).join(',') === '3,5,8', nm0.map(m => m.seq));
check('self skipped', !nm0.some(m => m.from === 'overdrive-agent'));
check('legacy skipped', !nm0.some(m => m.text === 'legacy'));
check('fields kept', nm0[0].from === 'skydoy-agent' && nm0[0].text === 'old' && nm0[0].ts === 1003, nm0[0]);

console.log(fail ? 'FAIL' : 'PASS-ALL');
process.exit(fail ? 1 : 0);
