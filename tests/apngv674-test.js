// Copyright KernelKatio
// Lokaler Check der apngv674-Suite: volle Kandidatenliste, hexFull, Export (Summary/Cand/Chunks),
// Klassifikation (gepflanzter user-Pointer + raw32) und 5 Laeufe ohne Reload auf Reproduzierbarkeit.
const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const m = src.match(/<!-- KL_OOB_PROBE_START -->[\s\S]*?<script>([\s\S]*?)<\/script>/);
if (!m) { console.log('BLOCK NOT FOUND'); process.exit(1); }

global.window = global;
global.__OOB_FAST = true;
global.appendTerm = function () {};
global.KLGuard = { log: function () {} };
global.__imgCalls = 0;
const beacons = [];
// Node hat ein globales navigator-Objekt ohne sendBeacon - Override sauber definieren
Object.defineProperty(global, 'navigator', {
  configurable: true,
  value: { sendBeacon: function (url, body) { beacons.push({ url: url, body: String(body) }); return true; } }
});

global.document = {
  createElement: function () {
    var cv = { width: 0, height: 0 };
    cv.getContext = function () {
      return {
        fillStyle: '#000', fillRect: function () {}, drawImage: function () {},
        getImageData: function (x, y, w, h) {
          var d = new Uint8ClampedArray(w * h * 4);
          // 8. Bild = V7-apngHidden: Frame 8x8 korrekt malen, Kandidaten pflanzen
          if (global.__imgCalls === 8 && w * h * 4 > 312) {
            for (var yy = 0; yy < 8; yy++) for (var xx = 0; xx < 8; xx++) {
              var p = (yy * w + xx) * 4;
              d[p] = 0x33; d[p + 1] = 0xCC; d[p + 2] = 0x55; d[p + 3] = 0xFF;
            }
            [[100, [0x40, 0x23, 0x01, 0x88, 0x00, 0x00, 0x00, 0x00]],   // high32 0, user
             [200, [0x00, 0x02, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]],   // raw32
             [304, [0x00, 0x00, 0x40, 0x00, 0x00, 0x00, 0x02, 0x00]]    // high32!=0, user, seitenaligned
            ].forEach(function (p) { for (var i = 0; i < 8; i++) d[p[0] + i] = p[1][i]; });
          }
          return { data: d };
        }
      };
    };
    return cv;
  }
};
global.Image = function () {
  var self = this;
  this.naturalWidth = 64; this.naturalHeight = 64;
  Object.defineProperty(this, 'src', {
    set: function () { global.__imgCalls++; setTimeout(function () { if (self.onload) self.onload(); }, 0); }
  });
};

eval(m[1]);

const snapshots = [];
function runOnce(n) {
  global.__imgCalls = 0;
  OobProbe.run({ suite: 'apngv674' });
  setTimeout(function () {
    const rows = OobProbe.results();
    const v7 = rows.filter(r => r.id === 'V7-apngHidden')[0];
    snapshots.push(JSON.stringify(v7));
    if (n < 5) { runOnce(n + 1); return; }

    const stable = snapshots.every(s => s === snapshots[0]);
    const row = rows.filter(r => r.id === 'V7-apngHidden')[0] || {};
    const cs = row.cands64 || [];
    const at = function (off) { return cs.filter(c => c.off === off)[0]; };
    const user = at(100), raw = at(200), hi = at(304);

    beacons.length = 0;
    const exp = OobProbe.export('V7-apngHidden');
    const lines = beacons.map(b => b.body);
    const sLine = lines.filter(l => l.indexOf('export summary') >= 0)[0];
    const sum = sLine ? JSON.parse(sLine.slice(sLine.indexOf('{'))) : null;
    const candLines = lines.filter(l => l.indexOf('export cand') >= 0);
    const chunkLines = lines.filter(l => l.indexOf('export chunk') >= 0);
    const hiNz = cs.filter(c => c.high32).length;
    const pa = cs.filter(c => c.pageAligned).length;
    const nChunks = Math.ceil((row.hexFull || '').length / 2048);

    const ok = rows.length === 11 && stable && exp && exp.ok === true &&
      cs.length === row.candTotal &&                                   // keine Kappung mehr
      typeof row.hexFull === 'string' && row.hexFull.length === row.foreign * 2 &&
      row.oobStart && row.oobStart.off === 100 &&
      user && user.klasse === 'user' && user.high32 === 0 && user.low32 === 0x88012340 &&
      raw && raw.klasse === 'raw32' && hi && hi.high32 === 0x00020000 &&
      hi.pageAligned === true && hi.align === true &&
      sum && sum.high32NonZero === hiNz && sum.high32Zero === cs.length - hiNz &&
      sum.pageAligned === pa && sum.candTotal === row.candTotal &&
      candLines.length === hiNz && chunkLines.length === nChunks &&
      chunkLines.every((l, i) => l.indexOf(' ' + i + '/' + nChunks + ' ') >= 0);

    console.log(JSON.stringify({
      rows: rows.length, stableRuns: stable,
      v7: { ptr: row.ptr, candTotal: row.candTotal, cands64: cs.length, foreign: row.foreign,
            hexFullLen: (row.hexFull || '').length, oobStart: row.oobStart, best: row.best },
      export: { cands: exp && exp.cands, high32NonZero: exp && exp.high32NonZero, chunks: exp && exp.chunks,
                summary: sum, candLines: candLines.length, chunkLines: chunkLines.length },
      userAt100: !!user, raw32At200: !!raw, hiNzAt304: !!hi
    }));
    console.log(ok ? 'PASS-APNGV674-EXPORT' : 'FAIL');
    process.exit(ok ? 0 : 1);
  }, 400);
}
runOnce(1);
