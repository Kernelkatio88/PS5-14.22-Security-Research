// Copyright KernelKatio
// Stub-Test fuer KL_CANVAS_SCANNER (Klassen-Matrix) und KL_CLASS_SCANNER (Phase 1)
const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const mCanvas = src.match(/<!-- KL_CANVAS_SCANNER_START -->[\s\S]*?<script>([\s\S]*?)<\/script>/);
const mCls = src.match(/<!-- KL_CLASS_SCANNER_START -->[\s\S]*?<script>([\s\S]*?)<\/script>/);
if (!mCanvas || !mCls) { console.log('BLOCK NOT FOUND'); process.exit(1); }
if (!/KLCanvasScanner/.test(mCanvas[1]) || !/KLClassScanner/.test(mCls[1])) { console.log('WRONG BLOCK CAPTURED'); process.exit(1); }

global.window = global;
const store = {};
Object.defineProperty(global, 'localStorage', { configurable: true, value: {
  getItem: function (k) { return (k in store) ? store[k] : null; },
  setItem: function (k, v) { store[k] = String(v); },
  removeItem: function (k) { delete store[k]; }
} });
const beacons = [];
Object.defineProperty(global, 'navigator', { configurable: true, value: { sendBeacon: function (u, b) { beacons.push(String(b)); return true; } } });
global.appendTerm = function () {};
global.KLGuard = { log: function () {} };
global.KLT = { begin: function () {}, stage: function () {}, end: function () {}, annotate: function (n) { global.__note = n; return { note: n }; } };

const ctxStub = {
  lineWidth: 1, globalAlpha: 1, miterLimit: 10, lineDashOffset: 0, shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0,
  fillStyle: '#000000', strokeStyle: '#000000', font: '10px sans-serif', canvas: null,
  save: function () {}, restore: function () {}, setLineDash: function () {}, getLineDash: function () { return []; },
  getTransform: function () { return { a: 0, b: 0, c: 0, d: 1, e: 0, f: 0 }; },
  getImageData: function (x, y, w, h) { return { data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }; },
  putImageData: function () {}, drawImage: function () {}, fillRect: function () {}, fill: function () {}, stroke: function () {},
  rect: function () {}, arc: function () {}, ellipse: function () {}, bezierCurveTo: function () {},
  createPattern: function () { return {}; }, createLinearGradient: function () { return { addColorStop: function () {} }; },
  transferFromImageBitmap: function () {}, toDataURL: function () { return 'data:image/png;base64,'; },
  measureText: function () { return { width: 1 }; }, setTransform: function (a) { this._ta = a; }
};
function makeCanvas() {
  const c = { width: 0, height: 0, style: {}, className: '' };
  c.getContext = function () { ctxStub.canvas = c; return ctxStub; };
  c.appendChild = function () {};
  c.querySelectorAll = function () { return {}; };
  c.toDataURL = function () { return 'data:image/png;base64,'; };
  c.toBlob = function (cb) { setTimeout(function () { cb({ size: 0 }); }, 0); };
  return c;
}
global.document = {
  createElement: function (t) { return t === 'canvas' ? makeCanvas() : { style: {}, textContent: '', appendChild: function () {}, parentNode: null }; },
  createElementNS: function () { return { setAttribute: function () {}, appendChild: function () {} }; },
  head: { appendChild: function () {} },
  body: { appendChild: function () {}, childNodes: [] }
};
global.ImageData = function (w, h) { this.data = new Uint8ClampedArray(Math.max(0, w * h * 4)); };
global.Path2D = function () { this.lineTo = function () {}; this.addPath = function () {}; };
global.KL_V9_FIX = { reset: function () {}, triggerUAF: function () { global.alias = ctxStub; return { aliasExists: true }; } };
global.alias = null;
// cell 0 uses base 10000: 10002 must be marker idx 2 for it and out of range for cell 1 (base 10100)
ctxStub.lineWidth = 10002;

eval(mCanvas[1]);
eval(mCls[1]);

const out = {};
try {
  out.classes = Registry.canvas_scan_classes({ maxCells: 2 });
  out.sizes = Registry.canvas_scan_sizes(64, 128, 64, { maxCells: 2 });
  out.persisted = JSON.parse(store['kerlapse_canvas_classes'] || 'null');
} catch (e) { out.canvasErr = String(e && e.message); }
try {
  out.inv = KLClassScanner.inventory(40);
  out.status = KLClassScanner.status();
  out.invStored = JSON.parse(store['class_inventory_1422'] || 'null');
  out.cursorStored = JSON.parse(store['class_scan_cursor'] || 'null');
  out.reset = KLClassScanner.reset();
} catch (e) { out.clsErr = String(e && e.message); }

const rows = (out.persisted && out.persisted.rows) || [];
const okCanvas = out.classes && typeof out.classes.ran === 'number' && out.classes.ran > 0 &&
                 out.sizes && typeof out.sizes.ran === 'number' && out.sizes.ran > 0 &&
                 out.persisted && Array.isArray(out.persisted.rows) && out.persisted.rows.length >= 2 &&
                 typeof out.persisted.source === 'string' &&
                 rows.every(function (r) { return typeof r.size === 'number' && r.size > 0; }) &&
                 rows[0].reclaim === 'yes' && rows[1].reclaim === 'no' &&
                 beacons.some(function (b) { return /^\[CVS-CLASS\] SUMMARY tag=classes/.test(b); }) &&
                 beacons.some(function (b) { return /^\[CVS-CLASS\] RECLAIM/.test(b); });
const invKeys = Object.keys(out.invStored || {});
const okCls = out.inv && out.inv.done > 0 && out.inv.phase === 1 && out.inv.total > 0 && out.status && out.status.inv > 0 &&
              invKeys.length > 0 &&
              invKeys.every(function (k) { const e = out.invStored[k]; return typeof e.className === 'string' && typeof e.category === 'string' && Array.isArray(e.prototypeChain); }) &&
              invKeys.some(function (k) { return out.invStored[k].hasConstructor; }) &&
              invKeys.some(function (k) { return out.invStored[k].canInstantiate; }) &&
              out.cursorStored && out.cursorStored.phase === 1 && out.cursorStored.idx > 0 &&
              out.reset && out.reset.cleared === true &&
              !('class_inventory_1422' in store) && !('class_scan_cursor' in store) &&
              beacons.some(function (b) { return /^\[CLASS-SCAN-START\] phase=1/.test(b); });
console.log(JSON.stringify({ canvas: { ran: out.classes && out.classes.ran, rows: out.persisted && out.persisted.rows && out.persisted.rows.length, source: out.persisted && out.persisted.source }, cls: { done: out.inv && out.inv.done, inv: out.status && out.status.inv, cursor: out.cursorStored }, errs: [out.canvasErr || null, out.clsErr || null] }));
console.log('canvas-matrix:', okCanvas ? 'PASS' : 'FAIL');
console.log('class-inventory:', okCls ? 'PASS' : 'FAIL');
console.log(okCanvas && okCls ? 'PASS-ALL' : 'FAIL');
process.exit(okCanvas && okCls ? 0 : 1);
