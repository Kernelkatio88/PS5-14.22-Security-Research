const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const m = src.match(/<!-- KL_TRIAGE_START -->[\s\S]*?<script>([\s\S]*?)<\/script>/);
if (!m) { console.log('BLOCK NOT FOUND'); process.exit(1); }

function makeEnv() {
  const data = {};
  const store = {
    getItem: k => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: k => { delete data[k]; }
  };
  const listeners = {};
  const win = { localStorage: store, addEventListener: (t, fn) => { (listeners[t] = listeners[t] || []).push(fn); } };
  return { data, store, win, listeners };
}

// bootet den Block wie ein Seiten-Load; setTimeout gestubbt (30s-Timer würde sonst node am Leben halten)
function boot(env, extra) {
  const window = Object.assign({}, env.win, extra || {});
  new Function('window', 'localStorage', 'setTimeout', m[1])(window, env.store, function () {});
  return window;
}
// normaler Reload: pagehide feuert, Session-Marker wird geräumt
function reload(env, extra) {
  (env.listeners['pagehide'] || []).forEach(fn => fn());
  return boot(env, extra);
}

let ok = true;
function check(name, cond) { console.log(name + ':', cond ? 'PASS' : 'FAIL'); if (!cond) ok = false; }

const env = makeEnv();

// 1) frischer Start
const w1 = boot(env);
check('fresh boot clean', w1.KLT.boot.prevUnclean === false && w1.KLT.boot.classification === null);

// 2) Lauf starten, dann "Seite stirbt" (kein end) -> naechster Boot klassifiziert DIED
w1.KLT.begin('r1');
w1.KLT.stage('spray');
const w2 = boot(env);
check('died classified', w2.KLT.boot.prevUnclean === true &&
  w2.KLT.boot.classification.cls === 'DIED' &&
  w2.KLT.boot.classification.runId === 'r1' &&
  w2.KLT.boot.classification.lastStage === 'spray');

// 3) sauber beendeter Lauf -> naechster Boot clean (normaler Reload feuert pagehide)
w2.KLT.begin('r2');
w2.KLT.end('r2', 'readback');
const w3 = reload(env);
check('clean end', w3.KLT.boot.prevUnclean === false);

// 4) Hang-Marker -> HANG
env.data['klt_run_pending'] = JSON.stringify({ id: 'r3', ts: 'x' });
env.data['klt_last'] = JSON.stringify({ stage: 'hard-timeout-30s', hangMarked: true });
const w4 = boot(env);
check('hang classified', w4.KLT.boot.classification.cls === 'HANG' && w4.KLT.boot.classification.runId === 'r3');

// 5) OOM-Annotation wird an die naechste Klassifikation gehaengt
w4.KLT.begin('r4');
w4.KLT.annotate('oom');
const w5 = boot(env);
check('oom note attached', w5.KLT.boot.classification.oomNote === 'oom');
const w6 = reload(env);
check('oom note consumed', w6.KLT.boot.prevUnclean === false);

// 6) pagehide raeumt den Session-Marker
const w7 = boot(env);
env.listeners['pagehide'].forEach(fn => fn());
const w8 = boot(env);
check('pagehide cleans', w8.KLT.boot.prevUnclean === false);

// 7) repro-Score aus der Test-History
const hist = [{ id: 'a', pass: true }, { id: 'a', pass: false }, { id: 'a', pass: true }, { id: 'b', pass: true }];
const w9 = boot(env, { KerlapseHistory: { all: () => hist } });
const rep = w9.KLT.repro('a', 10);
check('repro score', rep.attempts === 3 && rep.passes === 2 && rep.score === '2/3');

// 8) Trace enthaelt die Ereignisse
const tr = w9.KLT.trace();
check('trace kinds', tr.some(e => e.kind === 'PREV-UNCLEAN') && tr.some(e => e.kind === 'RUN_START'));

// 9) History-Verdrahtung: Absturz-Boot schreibt FAIL, end() schreibt PASS
const env2 = makeEnv();
const records = [];
const H = { record: e => records.push(e), all: () => [] };
const h1 = boot(env2, { KerlapseHistory: H });
h1.KLT.begin('p1');
boot(env2, { KerlapseHistory: H });   // naechster Load nach Absturz
h1.KLT.begin('p2');
h1.KLT.end('p2', 'readback');
const diedRec = records.filter(r => r.id === 'p1')[0];
const passRec = records.filter(r => r.id === 'p2')[0];
check('history died FAIL', !!diedRec && diedRec.pass === false && /^DIED/.test(String(diedRec.got)));
check('history end PASS', !!passRec && passRec.pass === true);

console.log('ALL:', ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
