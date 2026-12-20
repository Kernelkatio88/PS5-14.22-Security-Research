// Copyright KernelKatio
// Stub-Test fuer KL_ORACLE, KL_WORKER und KL_REPORT
const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
function block(name) {
  const m = src.match(new RegExp('<!-- ' + name + '_START -->[\\s\\S]*?<script>([\\s\\S]*?)<\\/script>'));
  if (!m) { console.log('BLOCK NOT FOUND ' + name); process.exit(1); }
  return m[1];
}
global.window = global;
const store = {};
Object.defineProperty(global, 'localStorage', { configurable: true, value: {
  getItem: function (k) { return (k in store) ? store[k] : null; },
  setItem: function (k, v) { store[k] = String(v); },
  removeItem: function (k) { delete store[k]; }
} });
const beacons = [];
Object.defineProperty(global, 'navigator', { configurable: true, value: { sendBeacon: function (u, b) { beacons.push(String(b)); return true; }, userAgent: 'stub-ua' } });
global.appendTerm = function () {};
global.KLF = { ring: function (n) { return [{ seq: 1, tag: 'stage', payload: { x: 1 } }].slice(0, n || 1); } };

const ctxStub = {
  lineWidth: 1, fillStyle: '#112233',
  getContextAttributes: function () { return { alpha: true, desynchronized: false, willReadFrequently: false, colorSpace: 'srgb' }; },
  getTransform: function () { return { a: 0.25, e: 0, f: 0 }; },
  getLineDash: function () { return [2.5, 3.5]; }
};
global.alias = ctxStub;
global.KL_V9_FIX = { triggerUAF: function () { global.alias = ctxStub; return { aliasExists: true }; }, reset: function () {} };
global.document = {
  createElement: function () {
    const c = { width: 0, height: 0 };
    c.getContext = function () { return ctxStub; };
    c.appendChild = function () {};
    c.querySelectorAll = function () { return {}; };
    return c;
  },
  body: { appendChild: function () {} }
};

const workers = [];
global.Worker = function (url) {
  const self = this;
  workers.push(this);
  this.url = url; this.terminated = false; this.onmessage = null; this.onerror = null;
  this.postMessage = function () { setTimeout(function () { if (!self.terminated && self.onmessage) self.onmessage({ data: 'hi' }); }, 10); };
  this.terminate = function () { self.terminated = true; };
};
function fakeURL() {}
fakeURL.createObjectURL = function (blob) { return 'blob:stub/' + (blob && blob.size); };
fakeURL.revokeObjectURL = function () {};
global.URL = fakeURL;
global.Blob = function (parts) { this.size = String(parts && parts[0] || '').length; };

eval(block('KL_ORACLE'));
eval(block('KL_WORKER'));
eval(block('KL_REPORT'));

// ---- ORACLE ----
beacons.length = 0;
const op = Registry.oracle_probe({});
const op2 = Registry.oracle_probe({ maxStep: 2 });
const oracleLines = beacons.filter(b => b.indexOf('[ORACLE] step=') === 0);
const okOracle = op && op.survived === 5 && op.steps.length === 5 && op.steps[0].field === 'attrs' &&
                 op.steps[0].value.indexOf('alpha:true') >= 0 && op2 && op2.steps.length === 2 &&
                 oracleLines.length === 7 && !!Registry.oracle_status();

// ---- WORKER ----
beacons.length = 0;
const wr = Registry.worker_run({ code: "report('pong');", ms: 300 });
const wrBad = Registry.worker_run({ code: "", ms: -5 });
const okWorkerSync = wr && wr.started === true && wr.ms === 300 && wrBad && wrBad.ms === 5000 && workers.length === 2;

// ---- REPORT ----
store['class_inventory_1422'] = JSON.stringify({ Array: { className: 'Array', canInstantiate: true }, Object: { className: 'Object' } });
store['reclaim_matrix_1422'] = JSON.stringify({ Array: { reclaimed: false } });
store['size_class_map_1422'] = JSON.stringify({ Array: { lastOkN: 100 } });
beacons.length = 0;
const rep = Registry.report_build({ chunk: 200 });
const chunks = beacons.filter(b => b.indexOf('[REPORT] chunk=') === 0);
const joined = chunks.map(b => b.replace(/^\[REPORT\] chunk=\d+\/\d+ /, '')).join('');
const maxLine = chunks.reduce((a, b) => Math.max(a, b.length), 0);
const okReport = rep && rep.chunks > 0 && chunks.length === rep.chunks && maxLine <= 230 &&
                 joined.indexOf('# Kerlapse Auto-Report') >= 0 && joined.indexOf('class_inventory_1422=2') >= 0 &&
                 beacons.some(b => b.indexOf('[REPORT] begin') === 0) && beacons.some(b => b.indexOf('[REPORT] end') === 0) &&
                 !!Registry.report_status();

setTimeout(function () {
  const wk = workers[0];
  const okWorkerAsync = wk && wk.terminated === true && beacons.some(b => b.indexOf('[WRK] end id=1') === 0);
  console.log(JSON.stringify({ oracle: { survived: op && op.survived, steps: op && op.steps.length, maxStep2: op2 && op2.steps.length }, worker: { started: wr && wr.started, terminated: wk && wk.terminated, defaultMs: wrBad && wrBad.ms }, report: { chunks: rep && rep.chunks, maxLine: maxLine, enc: rep && rep.enc } }));
  console.log('oracle:', okOracle ? 'PASS' : 'FAIL');
  console.log('worker:', (okWorkerSync && okWorkerAsync) ? 'PASS' : 'FAIL');
  console.log('report:', okReport ? 'PASS' : 'FAIL');
  console.log((okOracle && okWorkerSync && okWorkerAsync && okReport) ? 'PASS-ALL' : 'FAIL');
  process.exit((okOracle && okWorkerSync && okWorkerAsync && okReport) ? 0 : 1);
}, 800);
