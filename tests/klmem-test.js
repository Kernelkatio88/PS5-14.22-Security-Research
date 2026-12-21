const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const m = src.match(/<!-- KL_MEM_START -->[\s\S]*?<script>([\s\S]*?)<\/script>/);
if (!m) { console.log('BLOCK NOT FOUND'); process.exit(1); }

let ok = true;
function check(name, cond) { console.log(name + ':', cond ? 'PASS' : 'FAIL'); if (!cond) ok = false; }

const data = {};
const store = {
  getItem: k => (k in data ? data[k] : null),
  setItem: (k, v) => { data[k] = String(v); },
  removeItem: k => { delete data[k]; }
};
const beacons = [];
const window = { navigator: { sendBeacon: (u, msg) => beacons.push(msg) } };
new Function('window', 'localStorage', 'navigator', m[1])(window, store, window.navigator);
const M = window.KLMEM;

// 1) Buchfuehrung
let s = M.add('canvas', 768, 10);
check('add tracked', s.totalKB === 8 && s.live.canvas.n === 10 && s.live.canvas.kb === 8);
check('budget ok', M.budget(1) === true);
M.add('string', 1048576, 2);                    // 2 MB
check('budget low', M.budget(1) === false);
s = M.release('canvas'); s = M.release('string');
check('release tracked', s.totalKB === 0 && Object.keys(s.live).length === 0);
check('peak survives release', s.peakKB === 2056);
check('release unknown noop', M.release('nope').totalKB === 0);
check('add default n', M.add('x', 100).live.x.n === 1); M.release('x');
M.add('edge', 1048576, 1);
check('budget boundary strict', M.budget(1) === false);   // genau 1 MB ist nicht "unter" Budget
check('budget default 96MB', M.budget() === true);
M.release('edge');

// 2) Checkpoint ueberlebt "Reload"
M.checkpoint({ stage: 'probe', idx: 0xFFFFFFFD, parity: 'even', bytes: 1234 });
const r = M.resume();
check('checkpoint resume', r && r.stage === 'probe' && r.idx === 0xFFFFFFFD && r.parity === 'even' && !!r.ts);
check('checkpoint beacon', beacons.some(b => b.indexOf('[CKPT]') === 0));
// echter "Reload": frische Instanz, gleicher localStorage
const w2 = { navigator: { sendBeacon: () => {} } };
new Function('window', 'localStorage', 'navigator', m[1])(w2, store, w2.navigator);
check('checkpoint survives reload', w2.KLMEM.resume().stage === 'probe');

// 3) Headroom
const h = M.headroom([1]);
check('headroom 1MB', h.max === 1 && h.sum === 1);
check('headroom beacon', beacons.some(b => b.indexOf('[MEM] headroom max=1MB sum=1MB') === 0));
const hf = M.headroom([4096 * 1024]);          // 4 TB: Allokation muss scheitern
check('headroom fail', hf.max === 0 && hf.sum === 0);

// 4) Klassen-Probe (klein)
const cp = M.classProbe([8, 16], 4);
check('class probe', cp.length === 2 && cp[0].n === 4 && cp[0].len === 8 && cp[1].n === 4 && cp[1].len === 16);
check('class beacon', beacons.some(b => b.indexOf('[MEM] class 8B') === 0));
check('class done checkpoint', M.resume().stage === 'classProbe-done');
const cpFail = M.classProbe([-2], 4);          // Array(-1) wirft -> catch-Zweig
check('class probe failure branch', cpFail[0].n === 0 && cpFail[0].len === -2);

// 5) clearCheckpoint
store.setItem('klt_checkpoint', '{oops');
check('resume corrupt', M.resume() === null);
check('clear returns cleared', M.clearCheckpoint().cleared === true);
check('checkpoint cleared', M.resume() === null);

console.log('ALL:', ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
