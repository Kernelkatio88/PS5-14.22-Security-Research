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
check('ring overflow', rr.size === 2000 && rr.events[rr.events.length - 1].tag === 'flush3',
  { size: rr.size, last: rr.events[rr.events.length - 1].tag });

// 3) Reload-Fest: letzte 200 stehen in localStorage
const persisted = JSON.parse(memStore['klf_ring'] || '[]');
check('ring persist 200', persisted.length === 200 && persisted[persisted.length - 1].seq >= rr.events[rr.events.length - 1].seq - 8,
  { n: persisted.length, lastSeq: persisted[persisted.length - 1].seq, ringLast: rr.events[rr.events.length - 1].seq });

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

// 6) Hex-Scan mit Signatur-Markern
const bytes = new Uint8Array([1, 2, 3, 0x4d, 0x41, 0x52, 0x4b, 9, 9, 0x50, 0x50, 0x52, 0x4f, 0x42, 0x45]);
const hs = global.Registry.klf_hex({ data: bytes, markers: ['MARK', 'PPROBE'] });
check('hex scan', hs.hits.length === 2 && hs.hits[0].marker === 'MARK', { hits: hs.hits.length });

// 7) Instrument: Argumente/Rueckgabe unveraendert, ein Record
const wrapped = KLF.instrument('unit.fn', function (a, b) { return a + b; });
const wv = wrapped(2, 3);
const recs = global.KLF.ring(10).events.filter(function (e) { return e.tag === 'instrument'; });
check('instrument passthrough', wv === 5 && recs.length === 1 && recs[0].payload.name === 'unit.fn', { recs: recs.length });

// 8) Werte-Erfassung + stabile WeakMap-Objekt-IDs
const o1 = {}, o2 = {};
const idA = KLF.objectId(o1), idB = KLF.objectId(o1), idC = KLF.objectId(o2);
const val = KLF.value('v', 1.5);
check('object ids stable', idA === idB && idA !== idC, { a: idA, b: idB, c: idC });
check('value hex/dec/parity', val.hex === '0x3ff8000000000000' && val.dec === 1.5 && val.parity === 0, val);
check('klf_objects', global.Registry.klf_objects({ n: 5 }).length >= 2, { n: global.Registry.klf_objects({ n: 5 }).length });

// 9) Find im Ring
const f = global.Registry.klf_find({ q: 'unit.fn' });
check('find', f.n >= 1, { n: f.n });

// 10) Stage-Ledger + Bytes pro Klasse
KLF.klass('192B', 192, 3);
const stg = KLF.stage('unit-stage', { len: 4, type: 'test' });
check('stage ledger', stg.idx >= 0 && stg.parity === (stg.idx % 2) && stg.bytesPerClass['192B'] === 576,
  { idx: stg.idx, parity: stg.parity, bytes: stg.bytesPerClass['192B'] });

// 11) Headroom-Fallback ohne KLMEM
const hr = global.Registry.klf_headroom({});
check('headroom no KLMEM', hr && hr.err === 'no KLMEM', hr);

// 12) Beacons klein und gedrosselt
check('beacons small', beacons.length > 0 && beacons.every(function (b) { return b.length <= 240; }), { n: beacons.length });

console.log('KLF: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
