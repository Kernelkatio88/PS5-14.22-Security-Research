const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const m = src.match(/<!-- KL_DIAG_START -->[\s\S]*?<script>([\s\S]*?)<\/script>/);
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

function boot() {
  const window = { PointerProbe: PointerProbe, navigator: { sendBeacon: (u, msg) => beacons.push(msg) } };
  global.PointerProbe = PointerProbe;   // der Block referenziert PointerProbe global
  new Function('window', 'localStorage', 'setTimeout', 'navigator', m[1])(window, store, setTimeoutStub, window.navigator);
  return window;
}

// 1) Start: Queue laeuft bis mab, der nie aufloest (Page-Tod simuliert)
const w1 = boot();
w1.KLDIAG.start();
flush(20);
const afterFirst = w1.KLDIAG.status();
check('stuck at mab', afterFirst.pending === 'mab' && afterFirst.done.indexOf('sf') >= 0 && afterFirst.done.indexOf('ffrace') >= 0);

// 2) Reboot: neuer Load, gleicher Storage -> Auto-Resume marks mab DIED und laeuft weiter
const w2 = boot();
flush(30);
const st = w2.KLDIAG.status();
check('mab marked DIED', st.results.mab === 'DIED' && st.done.indexOf('mab') >= 0);
check('queue finished', st.active === false && st.done.indexOf('gate') >= 0 && st.done.indexOf('xml') >= 0);
check('beacons DIED', beacons.some(b => b.indexOf('[DIAG] DIED mab') === 0));
check('beacons done', beacons.some(b => b.indexOf('[DIAG] done') === 0));
check('mab only once', mabCalls === 1);

console.log('ALL:', ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
