// KLO-Optimizer-Test: Bounds-Bisection mit Fake-Messer, Scoring-Klassen, Dead-End,
// Resume-State, Budget-Gate, Registry-Befehle.
const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const m = src.match(/<!-- KL_OPTIMIZER_START -->[\s\S]*?<script>([\s\S]*?)<\/script>/);
if (!m) { console.log('KLO BLOCK NOT FOUND'); process.exit(1); }

// --- Stubs ---
global.window = global;
const beacons = [];
try { Object.defineProperty(global, 'navigator', { value: { sendBeacon: function (u, d) { beacons.push(String(d)); return true; } }, configurable: true }); }
catch (_) { global.navigator = { sendBeacon: function (u, d) { beacons.push(String(d)); return true; } }; }
const memStore = {};
global.localStorage = {
  getItem: function (k) { return (k in memStore) ? memStore[k] : null; },
  setItem: function (k, v) { memStore[k] = String(v); },
  removeItem: function (k) { delete memStore[k]; }
};
global.addEventListener = function () {};

eval(m[1]);

let pass = 0, fail = 0;
function check(name, cond, info) {
  if (cond) { pass++; console.log(name + ': PASS' + (info ? ' ' + JSON.stringify(info) : '')); }
  else { fail++; console.log(name + ': FAIL' + (info ? ' ' + JSON.stringify(info) : '')); }
}

// 1) Modul + Registry
check('module', !!global.KLO && typeof KLO.bisect === 'function', { version: global.KLO && KLO.version });
const regNames = ['optimizer_start', 'optimizer_stop', 'optimizer_status', 'bounds_get', 'bounds_set', 'queue_list', 'score_list', 'force_probe', 'cleanup_now'];
check('registry', regNames.every(function (n) { return typeof global.Registry[n] === 'function'; }),
  { missing: regNames.filter(function (n) { return typeof global.Registry[n] !== 'function'; }) });

// 2) Bounds Roundtrip + Persistenz
global.Registry.bounds_set({ gc: { rounds: 4, delay: 100, src: 'unit' } });
const bg = global.Registry.bounds_get();
check('bounds set/get', bg.gc.rounds === 4 && bg.gc.delay === 100 && JSON.parse(memStore['klo_bounds']).gc.rounds === 4, { gc: bg.gc });

// 3) Bisection mit Fake-Messer: crash ab 70000
const bis = KLO.bisect('fake-probe', function (v) { return { crash: v >= 70000 }; }, { kind: 'maxIndex', candidates: [1024, 65536, 1048576], minGap: 1024, maxSteps: 12 });
check('bisection', bis.safe < 70000 && bis.unsafe >= 70000 && bis.unsafe > bis.safe && bis.bound.unsafe.indexOf(bis.unsafe) >= 0,
  { safe: bis.safe, unsafe: bis.unsafe, steps: bis.steps });

// 4) Scoring-Klassen und Rangfolge
const sCrash = KLO.score({ crash: true, repro: 2 }), sMark = KLO.score({ markerDiff: true }),
      sExc = KLO.score({ exception: 'TypeError: x', ms: 3000 }), sGc = KLO.score({ gcAnomaly: true }),
      sHang = KLO.score({ hang: true }), sSurv = KLO.score({});
const order = sCrash.score > sMark.score && sMark.score > sExc.score && sExc.score > sGc.score && sGc.score > sHang.score && sHang.score > sSurv.score;
check('scoring', order && sCrash.outcome === 'crash_reload' && sMark.outcome === 'marker_diff' && sExc.outcome === 'exception' &&
  sGc.outcome === 'gc_behavior' && sHang.outcome === 'watchdog_hang' && sSurv.outcome === 'survived_normal',
  { crash: sCrash.score, marker: sMark.score, exc: sExc.score, gc: sGc.score, hang: sHang.score, surv: sSurv.score });

// 5) Dead-End: drei identische Fehlschläge -> aus der Queue gepruned
KLO.registerProbe('bad', { schema: { index: [1] }, run: function () { throw new Error('always'); } });
for (let i = 0; i < 3; i++) global.Registry.force_probe({ probeId: 'bad', params: { index: 1 } });
const deadList = KLO.prune([{ index: 1 }]);
const scoreTail = global.Registry.score_list({ n: 3 });
check('dead-end', deadList.length === 0 && scoreTail.every(function (e) { return e.outcome === 'exception'; }),
  { pruned: deadList.length, tail: scoreTail.map(function (e) { return e.outcome; }) });

// 6) Resume-State: pending Parameter = crash_reload, als unsafe markiert
global.localStorage.setItem('klo_state', JSON.stringify({ probeId: 'p1', kind: 'maxIndex', phase: 'bisect', lo: 100000, hi: 200000, pending: 200000, ts: Date.now() }));
const rep = KLO.resume();
const bAfter = global.Registry.bounds_get();
check('resume', rep.found === true && rep.verdict === 'crash_reload' && rep.pendingParam === 200000 &&
  bAfter.maxIndex.unsafe.indexOf(200000) >= 0 && bAfter.maxIndex.safe < 200000,
  { verdict: rep.verdict, pending: rep.pendingParam, safe: bAfter.maxIndex.safe });

// 7) Budget-Gate
global.KLMEM = { snapshot: function () { return { totalKB: 100 * 1024, peakKB: 100 * 1024, live: {} }; } };
const budgetBefore = KLO.budgetOk(0);
const gateRes = global.Registry.force_probe({ probeId: 'bad', params: { index: 2 } });
KLO.setBudget(200);
const budgetAfter = KLO.budgetOk(0);
check('budget gate', budgetBefore === false && gateRes.err === 'budget' && budgetAfter === true,
  { before: budgetBefore, err: gateRes.err, after: budgetAfter });

// 8) Cleanup (WeakRef-Kanal vorhanden)
const cl = global.Registry.cleanup_now();
check('cleanup', cl && typeof cl.cleaned === 'number' && cl.gc && cl.gc.supported === true, cl);

// 9) Unsafe-Parameter ohne Canary wird abgelehnt
const unsafeRun = global.Registry.force_probe({ probeId: 'bad', params: { index: 200000 } });
check('canary guard', unsafeRun.err === 'unsafe parameter without canary', { err: unsafeRun.err });

// 10) Status + Beacons klein
const st = global.Registry.optimizer_status();
check('status', st && st.budgetMB === 200 && st.probes.indexOf('bad') >= 0, { probes: st.probes, budgetMB: st.budgetMB });
check('beacons small', beacons.length > 0 && beacons.every(function (b) { return b.length <= 240; }), { n: beacons.length });

console.log('KLO: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
