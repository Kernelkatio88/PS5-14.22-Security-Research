const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const m = src.match(/<!-- KL_OOB_PROBE_START -->[\s\S]*?<script>([\s\S]*?)<\/script>/);
if (!m) { console.log('BLOCK NOT FOUND'); process.exit(1); }

global.window = global;
global.__OOB_FAST = true;
global.appendTerm = function () {};
global.KLGuard = { log: function () {} };

global.document = {
  createElement: function () {
    var cv = { width: 0, height: 0 };
    cv.getContext = function () {
      return {
        fillStyle: '#000',
        fillRect: function () {},
        drawImage: function () {},
        getImageData: function (x, y, w, h) {
          var d = new Uint8ClampedArray(w * h * 4);
          if (w === 4 && h === 4) {
            for (var j = 0; j < d.length; j += 4) {
              var px = j / 4 % 4, py = Math.floor(j / 4 / 4);
              d[j] = px * 40; d[j + 1] = py * 40; d[j + 2] = 7; d[j + 3] = 255;
            }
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
  this.naturalWidth = 32;
  this.naturalHeight = 32;
  Object.defineProperty(this, 'src', {
    set: function () { setTimeout(function () { if (self.onload) self.onload(); }, 0); }
  });
};

eval(m[1]);

OobProbe.run();

setTimeout(function () {
  const st = OobProbe.status();
  const rows = OobProbe.results();
  const ok = rows.length === 27 && st.ptrcands === 0 && st.corrupt === 0 && st.phase === 'done' && st.running === false;
  console.log(JSON.stringify({ rows: rows.length, ptrcands: st.ptrcands, corrupt: st.corrupt, phase: st.phase }));

  OobProbe.run({ suite: 'gifsweep', max: 4 });
  setTimeout(function () {
    const r2 = OobProbe.results();
    const st2 = OobProbe.status();
    const ok2 = r2.length === 4 && st2.phase === 'done';
    console.log('gifsweep:', ok2 ? 'PASS' : 'FAIL', r2.length, r2.map(r => r.id).join(','));
    console.log(ok && ok2 ? 'PASS-ALL' : 'FAIL');
    process.exit(ok && ok2 ? 0 : 1);
  }, 800);
}, 1500);
