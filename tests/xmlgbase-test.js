// Copyright KernelKatio
// Einmal-Check des xml_lxgrow-Arms: DOMParser-Stub liefert einen String mit
// gepflanztem gbase-Pointer (hi=8, lo=0x00123450), prueft r18Inspect/r18Report/Beacon-Felder.
const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const m = src.match(/<!-- KL_CANARY_START -->[\s\S]*?<script>([\s\S]*?)<\/script>/);
if (!m) { console.log('BLOCK NOT FOUND'); process.exit(1); }
global.window = global;
const beacons = [];
Object.defineProperty(global, 'navigator', { configurable: true, value: { sendBeacon: function (u, b) { beacons.push(String(b)); return true; } } });
global.appendTerm = function () {};
global.KLGuard = { log: function () {} };
global.document = {
  createElement: function () {
    var cv = { width: 0, height: 0, style: {} };
    cv.getContext = function () {
      return { lineWidth: 1, fillStyle: '#000', save: function () {}, restore: function () {}, setTransform: function () {}, getTransform: function () { return { a: 0, e: 0, f: 0 }; }, setLineDash: function () {}, getLineDash: function () { return []; } };
    };
    cv.appendChild = function () {};
    return cv;
  },
  head: { appendChild: function () {} },
  body: { appendChild: function () {}, childNodes: [] }
};
const gbaseChars = String.fromCharCode(0x50, 0x34, 0x12, 0x00, 0x08, 0x00, 0x00, 0x00);
global.DOMParser = function () {
  this.parseFromString = function (s) {
    return { documentElement: { getAttribute: function () { return 'A' + gbaseChars + 'B'; }, textContent: 'A' + gbaseChars + 'B', attributes: { length: 1 }, nodeName: 'r', firstChild: { textContent: 'A' + gbaseChars + 'B' } } };
  };
};
eval(m[1]);
beacons.length = 0;
const r = Registry.kl_canary_arm_name('xml', 'xml_lxgrow');
const hit = beacons.filter(b => b.indexOf('GBASE-HIT') >= 0)[0] || null;
const sum = beacons.filter(b => b.indexOf('[CANARY-XML] {') === 0)[0] || null;
const j = sum ? JSON.parse(sum.slice(sum.indexOf('{'))) : null;
const fields = j && ['variant', 'state', 'foreign', 'ptrcands', 'classes', 'best_kind', 'best_hex', 'crash_likely'].every(k => Object.prototype.hasOwnProperty.call(j, k));
const ok = r.ok === true && !!hit && !!j && fields && j.ptrcands >= 1 && j.best_kind === 'gbase' && j.classes.gbase >= 1 && j.crash_likely === true;
console.log(JSON.stringify({ ok: r.ok, gbaseHit: !!hit, summary: j }));
if (!ok) console.log('BEACONS:', JSON.stringify(beacons.slice(0, 8)));
console.log(ok ? 'PASS-XML-GBASE' : 'FAIL');
process.exit(ok ? 0 : 1);
