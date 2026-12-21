const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const m = src.match(/<!-- KL_DIAG_START -->[\s\S]*?<script[^>]*>([\s\S]*?)<\/script>/);
if (!m) { console.log('BLOCK NOT FOUND'); process.exit(1); }

let ok = true;
function check(name, cond) { console.log(name + ':', cond ? 'PASS' : 'FAIL'); if (!cond) ok = false; }

const data = {};
const store = {
  getItem: k => (k in data ? data[k] : null),
  setItem: (k, v) => { data[k] = String(v); },
  removeItem: k => { delete data[k]; }
};
const timers = [];
const setTimeoutStub = fn => { timers.push(fn); };
function flush(limit) {
  let n = 0;
  while (timers.length && n++ < (limit || 50)) { const fn = timers.shift(); fn(); }
}
const beacons = [];
let mabCalls = 0;

const PointerProbe = {
  dazCheck: () => ({ suspect: false }),
  sfRun: () => ({ phase: 'done', hits: [] }),
  ffRace: () => ({ then: fn => fn({ phase: 'done', familyHits: [] }) }),
  mabRun: () => { mabCalls++; return { then: function () { /* nie aufgeloest = Page-Tod */ } }; },
  gateRun: () => ({ phase: 'done', uaf: false, hits: [] }),
  xmlRun: () => ({ phase: 'done', observedAttr: null })
};

function boot(probe, s) {
  const P = probe || PointerProbe;
  const window = { PointerProbe: P, navigator: { sendBeacon: (u, msg) => beacons.push(msg) } };
  const prevProbe = global.PointerProbe;
  global.PointerProbe = P;   // der Block referenziert PointerProbe global
  process.once('exit', () => { global.PointerProbe = prevProbe; });
  new Function('window', 'localStorage', 'setTimeout', 'navigator', m[1])(window, s || store, setTimeoutStub, window.navigator);
  return window;
}

// 1) Start: Queue laeuft bis mab, der nie aufloest (Page-Tod simuliert)
const w1 = boot();
w1.KLDIAG.start();
flush(20);
const afterFirst = w1.KLDIAG.status();
check('stuck at mab', afterFirst.active === true && afterFirst.pending === 'mab' && afterFirst.done.join(',') === 'daz,sf,ffrace');

// 2) Reboot: neuer Load, gleicher Storage -> Auto-Resume marks mab DIED und laeuft weiter
beacons.length = 0;   // nur Beacons aus dem Resume-Boot pruefen (Array wird geteilt)
const w2 = boot();
flush(30);
const st = w2.KLDIAG.status() || { results: {}, done: [] };
check('mab marked DIED', st.results.mab === 'DIED' && st.done.indexOf('mab') >= 0);
check('queue finished', st.active === false && st.pending === null && st.done.join(',') === 'daz,sf,ffrace,mab,gate,xml');
check('summaries survived reboot', st.results.sf === '{"phase":"done","hits":[]}' && st.results.gate === '{"phase":"done","hits":[],"uaf":false}');
check('beacons DIED', beacons.some(b => b.indexOf('[DIAG] DIED mab') === 0));
check('beacon result gate', beacons.some(b => b.indexOf('[DIAG] result gate') === 0));
check('beacons done', beacons.some(b => b.indexOf('[DIAG] done') === 0));
check('mab only once', mabCalls === 1);

// 3) Fehlerpfade: throw, REJ, THEN-ERR, null und Kuerzung werden verbucht, Queue laeuft weiter
const data2 = {};
const store2 = { getItem: k => (k in data2 ? data2[k] : null), setItem: (k, v) => { data2[k] = String(v); }, removeItem: k => { delete data2[k]; } };
const errProbe = {
  dazCheck: () => { throw new Error('boom'); },
  sfRun: () => ({ then: (ok, err) => err(new Error('nope')) }),
  ffRace: () => ({ then: () => { throw new Error('bad then'); } }),
  mabRun: () => null,
  gateRun: () => 'x'.repeat(500),
  xmlRun: () => ({ phase: 'done' })
};
const w3 = boot(errProbe, store2);
w3.KLDIAG.start();
flush(50);
const st3 = w3.KLDIAG.status();
check('throw captured', st3.results.daz === '{"err":"boom"}');
check('rejection captured', st3.results.sf === 'REJ:nope');
check('then-err captured', st3.results.ffrace === 'THEN-ERR');
check('null summary', st3.results.mab === 'null');
check('string summary truncated', st3.results.gate.length === 200);
check('error queue finished', st3.active === false && st3.done.length === 6 && st3.pending === null);

console.log('ALL:', ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
