// KLF-Forensik-Test: Ring-Ueberlauf, Persistenz, Snapshot/Resume, Diff, Hex-Scan,
// Instrument-Wrapper, Objekt-IDs, Registry.
const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const m = src.match(/<!-- KL_FORENSIC_START -->[\s\S]*?<script>([\s\S]*?)<\/script>/);
if (!m) { console.log('KLF BLOCK NOT FOUND'); process.exit(1); }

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

// 1) Modul + Registry-Befehle
check('module', !!global.KLF && typeof KLF.event === 'function', { version: global.KLF && KLF.version });
const regNames = ['klf_snapshot', 'klf_ring', 'klf_diff', 'klf_hex', 'klf_objects', 'klf_headroom', 'klf_resume', 'klf_find'];
check('registry', regNames.every(function (n) { return typeof global.Registry[n] === 'function'; }),
  { missing: regNames.filter(function (n) { return typeof global.Registry[n] !== 'function'; }) });

// 2) Ring-Ueberlauf: 2104 Events -> 2000 in memory, letzte 200 persistiert
for (let i = 0; i < 2100; i++) KLF.event('t' + i, 's', { i: i });
for (let j = 0; j < 4; j++) KLF.event('flush' + j, 's', { j: j });
const rr = global.Registry.klf_ring({ n: 5000 });
const rrFirst = rr.events[0] || {}, rrLast = rr.events[rr.events.length - 1] || {};
check('ring overflow', rr.size === 2000 && rrLast.tag === 'flush3' && rrFirst.tag === 't104' && rr.seq === 2105,
  { size: rr.size, first: rrFirst.tag, last: rrLast.tag, seq: rr.seq });

// 3) Reload-Fest: letzte 200 stehen in localStorage
const persisted = JSON.parse(memStore['klf_ring'] || '[]');
const pLast = persisted[persisted.length - 1] || {};
check('ring persist 200', persisted.length === 200 && pLast.seq >= rr.seq - 8 && pLast.seq <= rr.seq && persisted[0].seq === pLast.seq - 199,
  { n: persisted.length, lastSeq: pLast.seq, ringLast: rr.seq });

// 4) Snapshot / Resume (einmalig)
const sn = global.Registry.klf_snapshot({ reason: 'unit' });
const re = global.Registry.klf_resume();
const re2 = global.Registry.klf_resume();
check('snapshot/resume', sn.ok && re.found && re.snap.reason === 'unit' && re2.found === false,
  { reason: re.snap && re.snap.reason, second: re2.found });

// 5) Diff-Engine
const A5 = { a: { x: 1, y: 2, gone: 3 }, added: 1 };
const B5 = { a: { x: 1, y: 9 }, added: 2, fresh: 3 };
const d = global.Registry.klf_diff({ a: A5, b: B5 });
check('diff', !!(d.changed.a && d.changed.a.changed.y && d.changed.added && d.added.fresh),
  { changedY: d.changed.a && d.changed.a.changed.y, addedFresh: d.added.fresh });
check('diff removed', !!(d.changed.a && d.changed.a.removed.gone === '3') && global.Registry.klf_diff({ a: null, b: { x: 1 } }).added.x === '1',
  { gone: d.changed.a && d.changed.a.removed.gone });

// 6) Hex-Scan mit Signatur-Markern
const bytes = new Uint8Array([1, 2, 3, 0x4d, 0x41, 0x52, 0x4b, 9, 9, 0x50, 0x50, 0x52, 0x4f, 0x42, 0x45]);
const hs = global.Registry.klf_hex({ data: bytes, markers: ['MARK', 'PPROBE'] });
check('hex scan', hs.len === bytes.length && hs.hits.length === 2 && hs.hits[0].marker === 'MARK' && hs.hits[0].at === 3 && hs.hits[1].at === 9,
  { len: hs.len, hits: hs.hits.map(function (h) { return [h.marker, h.at]; }) });
check('hex string input', global.Registry.klf_hex({ data: 'ABMARK' }).hits[0].at === 2, {});

// 7) Instrument: Argumente/Rueckgabe unveraendert, ein Record
const wrapped = KLF.instrument('unit.fn', function (a, b) { return a + b; });
const wv = wrapped(2, 3);
const recs = global.KLF.ring(10).events.filter(function (e) { return e.tag === 'instrument'; });
check('instrument passthrough', wv === 5 && recs.length === 1 && recs[0].payload.name === 'unit.fn', { recs: recs.length });
const boom = new Error('boom');
let threw = null;
try { KLF.instrument('unit.throw', function () { throw boom; })(); } catch (e) { threw = e; }
const er = global.KLF.ring(50).events.filter(function (e) { return e.tag === 'instrument' && e.payload.name === 'unit.throw'; });
check('instrument error', threw === boom && er.length === 1 && /boom/.test(er[0].payload.err) &&
  global.KLF.ring(50).events.some(function (e) { return e.tag === 'exception'; }),
  { same: threw === boom, rec: er[0] && er[0].payload });
check('instrument non-fn', KLF.instrument('nf', 42) === 42);

// 8) Werte-Erfassung + stabile WeakMap-Objekt-IDs
const o1 = {}, o2 = {};
const idA = KLF.objectId(o1), idB = KLF.objectId(o1), idC = KLF.objectId(o2);
const val = KLF.value('v', 1.5);
check('object ids stable', idA === idB && idA !== idC, { a: idA, b: idB, c: idC });
check('value hex/dec/parity', val.hex === '0x3ff8000000000000' && val.dec === 1.5 && val.parity === 0, val);
check('objectId primitive', KLF.objectId(null) === null && KLF.objectId(7) === null);
const vOdd = KLF.value('vOdd', 1.3), vStr = KLF.value('vStr', 'abc'), vObj = KLF.value('vObj', o1);
check('value odd parity', vOdd.parity === 1 && vOdd.hex === '0x3ff4cccccccccccd', { parity: vOdd.parity, hex: vOdd.hex });
check('value string', vStr.len === 3 && vStr.hex === '616263' && vStr.parity === 1, vStr);
check('value object', vObj.obj === idA, { obj: vObj.obj, id: idA });
const objs = global.Registry.klf_objects({ n: 5 });
check('klf_objects', objs.length === 2 && objs[0].id === idA && objs[1].id === idC, { ids: objs.map(function (o) { return o.id; }) });

// 9) Find im Ring
const f = global.Registry.klf_find({ q: 'unit.fn' });
check('find', f.n === 1 && f.hits[0].tag === 'instrument' && f.hits[0].stage === 'unit.fn' && global.Registry.klf_find({ q: '' }).n === 0,
  { n: f.n, hit: f.hits[0] });

// 10) Stage-Ledger + Bytes pro Klasse
KLF.klass('192B', 192, 3);
const stg = KLF.stage('unit-stage', { len: 4, type: 'test' });
check('stage ledger', stg.idx === 0 && stg.parity === (stg.idx % 2) && stg.stage === 'unit-stage' && stg.len === 4 && stg.type === 'test' && stg.allocCount === 3 && stg.bytesPerClass['192B'] === 576,
  { idx: stg.idx, parity: stg.parity, bytes: stg.bytesPerClass['192B'] });
const kd = KLF.klass('x', 10);
check('klass default n', kd.n === 1 && kd.bytes === 10, kd);

// 11) Headroom-Fallback ohne KLMEM
const hr = global.Registry.klf_headroom({});
check('headroom no KLMEM', hr && hr.err === 'no KLMEM', hr);
global.KLMEM = { headroom: function (s) { return { ok: 1, sizes: s }; }, classProbe: function (l) { return { probe: l }; } };
check('headroom with KLMEM', global.Registry.klf_headroom({ sizes: [8] }).ok === 1 && KLF.classProbe([8]).probe[0] === 8);
delete global.KLMEM;

// 12) Beacons klein und gedrosselt
check('beacons small', beacons.length > 0 && beacons.every(function (b) { return b.length <= 240; }), { n: beacons.length });
const realPerf = global.performance;
let fake = 1e9;
Object.defineProperty(global, 'performance', { value: { now: function () { return fake; } }, configurable: true });
const nb = beacons.length;
KLF.event('th1', 's'); fake += 100; KLF.event('th2', 's');
const one = beacons.length - nb;
fake += 250; KLF.event('th3', 's');
check('beacon throttle', one === 1 && beacons.length - nb === 2, { after100ms: one, after350ms: beacons.length - nb });
Object.defineProperty(global, 'performance', { value: realPerf, configurable: true });

// 13) Reload-Fest: Ring/Seq aus localStorage uebernehmen, offenen Snapshot melden
KLF.event('pre-snap', 's');
// Snapshot-Seq muss VOR dem persistierten Tail liegen, sonst beweist der Test nichts (PERSIST_EVERY > 1).
if (JSON.parse(memStore['klf_ring'] || '[]').slice(-1)[0].seq === global.KLF.ring(1).seq) KLF.event('pre-snap2', 's');
global.Registry.klf_snapshot({ reason: 'reload' });
const snapSeq = global.KLF.ring(1).seq;
const pre = JSON.parse(memStore['klf_ring']);
const nb2 = beacons.length;
delete global.KLF;
eval(m[1]);
const rr2 = global.KLF.ring(5000);
check('reload ring restored', rr2.events.length === pre.length + 1 && rr2.events[0].seq === pre[0].seq && rr2.events[rr2.events.length - 1].tag === 'boot',
  { size: rr2.events.length, first: rr2.events[0].seq, persistedFirst: pre[0].seq });
check('reload pending beacon', beacons.slice(nb2).some(function (b) { return /resume pending/.test(b); }), beacons.slice(nb2));
check('reload seq monotonic', rr2.seq === snapSeq + 1, { snapSeq: snapSeq, newSeq: rr2.seq, persistedSeq: pre[pre.length - 1].seq });
const re3 = global.Registry.klf_resume();
check('resume after reload', re3.found && re3.snap.reason === 'reload', { reason: re3.snap && re3.snap.reason });

console.log('KLF: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
