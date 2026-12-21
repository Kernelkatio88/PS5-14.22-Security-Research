const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const m = src.match(/<!-- KL_SCAN_START -->[\s\S]*?<script>([\s\S]*?)<\/script>/);
if (!m) { console.log('BLOCK NOT FOUND'); process.exit(1); }

let ok = true;
function check(name, cond) { console.log(name + ':', cond ? 'PASS' : 'FAIL'); if (!cond) ok = false; }

function makeEnv() {
  const data = {};
  const store = {
    getItem: k => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: k => { delete data[k]; }
  };
  const timers = [];
  const delays = [];
  const setTimeoutStub = (fn, ms) => { timers.push(fn); delays.push(ms); };
  const flush = limit => { let n = 0; while (timers.length && n++ < (limit || 100)) timers.shift()(); };
  const beacons = [];
  // absichtlich kaputter Transform-Kanal: setTransform speichert, getTransform liefert Muell -> Anomalie
  const badCtx = { _a: 0, _e: 0, setTransform: function (a, b, c, d, e, f) { this._a = a; this._e = e; },
                   getTransform: function () { return { a: this._a + 1, e: this._e + 1 }; } };
  const document = {
    createElement: function () { return { width: 0, height: 0, getContext: function () { return badCtx; } }; },
    fonts: { add: function () {}, delete: function () {}, has: function () { return false; } }
  };
  const navigator = { sendBeacon: (u, msg) => beacons.push(msg) };
  global.FontFace = function (n) { this.family = n; };
  return { data, store, timers, delays, flush, beacons, document, navigator, setTimeoutStub };
}

function boot(env) {
  const window = { navigator: env.navigator, document: env.document };
  new Function('window', 'localStorage', 'setTimeout', 'navigator', 'document', 'FontFace', m[1])(
    window, env.store, env.setTimeoutStub, env.navigator, env.document, global.FontFace);
  return window;
}

// 1) Voller Scan: 10 Iterationen, transform-Mutator liefert Anomalie
const env = makeEnv();
const w1 = boot(env);
w1.KLSCAN.start({ max: 10, delay: 7, seed: 1 });
env.flush(50);
const st1 = w1.KLSCAN.status();
check('scan ran to max', st1.active === false && st1.iter === 10);
check('anomaly recorded', st1.anomalies.length >= 1 && st1.anomalies[0].m === 'transform');
check('anomaly beaconed', env.beacons.some(b => b.indexOf('[SCAN] ANOMALY transform') === 0));
check('done beaconed', env.beacons.some(b => b.indexOf('[SCAN] done') === 0));
check('scan uses configured delay', env.delays.length > 0 && env.delays.every(d => d === 7));
check('all anomalies are transform', st1.anomalies.every(a => a.m === 'transform'));

// 2) Crash-Resume: Scan startet, nach 3 Schritten "stirbt" die Page, naechster Load macht weiter
const env2 = makeEnv();
const w2 = boot(env2);
w2.KLSCAN.start({ max: 20, delay: 0, seed: 7 });
env2.flush(3);
const mid = w2.KLSCAN.status();
check('crashed mid-scan', mid.active === true && mid.iter === 4 && mid.iter < mid.max);
const w3 = boot(env2);          // Reboot: Auto-Resume plant step nach 2s
env2.flush(100);
const st2 = w3.KLSCAN.status();
check('resumed after crash', st2.active === false && st2.iter === 20);
check('auto-resume waits 2s', env2.delays.includes(2000));
check('anomalies survive crash', JSON.stringify(st2.anomalies.slice(0, mid.anomalies.length)) === JSON.stringify(mid.anomalies));

// 3) Determinismus: gleicher Seed = gleiche Folge, anderer Seed = andere Folge
function scan(seed) {
  const e = makeEnv();
  const w = boot(e);
  w.KLSCAN.start({ max: 10, delay: 0, seed });
  e.flush(50);
  const st = w.KLSCAN.status();
  return JSON.stringify({ anomalies: st.anomalies, beacons: e.beacons });
}
const d1 = scan(1), d2 = scan(1), d3 = scan(2);
check('same seed, same run', d1 === d2);
check('different seed, different run', d1 !== d3);

// 4) stop(): kein weiterer Schritt nach dem naechsten Timer
const env4 = makeEnv();
const w4 = boot(env4);
w4.KLSCAN.start({ max: 20, delay: 0, seed: 3 });
env4.flush(2);
w4.KLSCAN.stop();
const stopped = w4.KLSCAN.status();
env4.flush(10);
check('stop halts scan', w4.KLSCAN.status().iter === stopped.iter && w4.KLSCAN.status().active === false);

// 5) Defensive Zweige: korrupter State, Anomalie-Deckel
const env5 = makeEnv();
env5.data['klt_scan'] = '{broken';
check('corrupt state tolerated', boot(env5).KLSCAN.status() === null);
const env6 = makeEnv();
const w6 = boot(env6);
w6.KLSCAN.start({ max: 600, delay: 0, seed: 1 });
env6.flush(700);
check('anomaly list capped', w6.KLSCAN.status().anomalies.length === 100);

console.log('ALL:', ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
