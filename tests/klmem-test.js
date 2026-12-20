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
check('add tracked', s.totalKB === 8 && s.live.canvas.n === 10);
check('budget ok', M.budget(1) === true);
M.add('string', 1048576, 2);                    // 2 MB
check('budget low', M.budget(1) === false);
s = M.release('canvas'); s = M.release('string');
check('release tracked', s.totalKB === 0 && Object.keys(s.live).length === 0);

// 2) Checkpoint ueberlebt "Reload"
M.checkpoint({ stage: 'probe', idx: 0xFFFFFFFD, parity: 'even', bytes: 1234 });
const r = M.resume();
check('checkpoint resume', r && r.stage === 'probe' && r.idx === 0xFFFFFFFD && r.parity === 'even' && !!r.ts);
check('checkpoint beacon', beacons.some(b => b.indexOf('[CKPT]') === 0));

// 3) Headroom
const h = M.headroom([1]);
check('headroom 1MB', h.max === 1);

// 4) Klassen-Probe (klein)
const cp = M.classProbe([8, 16], 4);
check('class probe', cp.length === 2 && cp[0].n === 4 && cp[0].len === 8);
check('class beacon', beacons.some(b => b.indexOf('[MEM] class 8B') === 0));

// 5) clearCheckpoint
M.clearCheckpoint();
check('checkpoint cleared', M.resume() === null);

console.log('ALL:', ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
