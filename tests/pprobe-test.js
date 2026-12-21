// Copyright KernelKatio
const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const m = src.match(/<!-- KL_POINTER_PROBE_START -->[\s\S]*?<script>([\s\S]*?)<\/script>/);
if (!m) { console.log('BLOCK NOT FOUND'); process.exit(1); }
const mc = src.match(/<!-- KL_CANARY_START -->[\s\S]*?<script>([\s\S]*?)<\/script>/);

global.window = global;
const sharedCtx = {
  lineWidth: 1, globalAlpha: 1, fillStyle: '#000',
  save: function () {}, restore: function () {}, setLineDash: function (a) { this._dash = a; }, getLineDash: function () { return this._dash || []; },
  fillRect: function () {},
  setTransform: function (a) { this._ta = a; },
  getTransform: function () { return { a: this._ta || 0, b: 0, c: 0, d: 1, e: 0, f: 0 }; }
};
global.document = {
  createElement: function (tag) {
    if (tag === 'style') return { textContent: '', parentNode: null };
    return { width: 0, height: 0, className: '', getContext: function () { return sharedCtx; }, appendChild: function () {}, querySelectorAll: function () { return {}; } };
  },
  head: { appendChild: function () {} },
  body: { appendChild: function () {} },
  fonts: {}
};
global.KLGuard = { log: function (m) { if (String(m).indexOf('error') >= 0 || String(m).indexOf('ERR') >= 0) console.log('KLGUARD:', m); } };
global.FontFace = function (n) { this.family = n; this.load = function () {}; };
global.KL_V9_FIX = {
  reset: function () { return {}; },
  readAlias: function () { if (global.__failReadAlias) throw new Error('cross-read'); return { lineWidth: 1002, globalAlpha: 0.1002, canvasW: 16, canvasH: 16, fillStyle: '#ff00aa', pixel: [1, 2, 3, 4] }; },
  triggerUAF: function () {
    global.__uafCalls = (global.__uafCalls || 0) + 1;
    global.alias = sharedCtx;
    global.victim = sharedCtx;
    return { aliasExists: true, victimExists: true };
  }
};
global.kl_pg_trigger = function () { return { wr: { deref: function () { return undefined; } } }; };
global.KL_MONITOR = { arm: function () { return {}; }, status: function () { return { phase: 'ready_for_spray' }; } };

const gateCalls = [];
global.ChainGates = {
  setStage: function (id, st, r) { gateCalls.push(['stage', id, st, r]); },
  setNote: function (id, t) { gateCalls.push(['note', id, t]); }
};

if (mc) eval(mc[1]);
eval(m[1]);

let ok1 = false, ok2 = false, ok3 = false;

PointerProbe.transformScan({ count: 10, markerBase: 1000, slice: 3, waitMs: 100, postMs: 10 });

setTimeout(function () {
  const r = PointerProbe.results()[0];
  const gateStage4 = gateCalls.some(c => c[0] === 'stage' && c[1] === 4);
  const gateNote5 = gateCalls.some(c => c[0] === 'note' && c[1] === 5);
  ok1 = r && r.sprayed === 10 && r.hits.length >= 3 && r.hits[0].index === 9 && r.hits[0].field === 'lineWidth' && r.hits.some(function (h) { return h.field.indexOf('transform.') === 0; }) && r.hits.some(function (h) { return h.field.indexOf('lineDash.') === 0; }) && gateStage4 && gateNote5 && !!global.alias && !!global.victim && global.__uafCalls === 1;
  console.log('single run:', ok1 ? 'PASS' : 'FAIL', JSON.stringify(r.hits), 'ta:', sharedCtx._ta, 'aliasIsShared:', global.alias === sharedCtx, 'hasGetTransform:', typeof (global.alias && global.alias.getTransform));

  PointerProbe.scan({ sizes: [10, 20], markerBases: [1000], stopOnHit: false, slice: 5, waitMs: 100, postMs: 10 });

  setTimeout(function () {
    const s = PointerProbe.scanStatus();
    ok2 = s.done === 2 && s.total === 2 && s.hits.length === 2 && s.active === false;
    console.log('scan:', ok2 ? 'PASS' : 'FAIL', JSON.stringify({ done: s.done, total: s.total, hits: s.hits.length, active: s.active }));

    // ffRun: Wrapper-Pfad - der Stub liefert Familie "m3", also muss der Hit Index 3 sein
    const famStub = Object.assign(new String('m3'), { indexOf: function () { return 0; } });
    document.fonts = {
      size: 1,
      load: function () {},
      forEach: function (cb) { cb({ family: famStub, status: 'loaded' }); },
      delete: function () { this.size = 0; }
    };
    PointerProbe.ffRun({ count: 5, slice: 2, postMs: 5 });

    let thenableOk = false;
    document.fonts.size = 1;  // Stub zuruecksetzen: der erste Lauf hat ihn schon auf 0 gesetzt
    PointerProbe.ffRun({ count: 5, slice: 2, postMs: 5 }).then(function (o) { thenableOk = o.phase === 'done' && o.sprayed === 5; });

    let raceOk = false;
    document.fonts.size = 1;
    PointerProbe.ffRace({ count: 4, slice: 4, postMs: 5 }).then(function (o) { raceOk = o.phase === 'done' && o.race === true && o.sprayed === 4; });

    setTimeout(function () {
      const rs = PointerProbe.results();
      const byHit = rs.filter(function (r) { return r.race === false && (r.errs || []).length === 0 && r.familyHits && r.familyHits.length === 1 && r.familyHits[0].index === 3; })[0];
      ok3 = !!byHit && byHit.sprayed === 5 && byHit.fontsBefore === 1 && byHit.fontsAfter === 0 && thenableOk;
      console.log('ffRun:', ok3 ? 'PASS' : 'FAIL', JSON.stringify({ sprayed: byHit && byHit.sprayed, before: byHit && byHit.fontsBefore, after: byHit && byHit.fontsAfter, errs: byHit && byHit.errs, familyHits: byHit && byHit.familyHits, wrapperRead: byHit && byHit.wrapperRead }));
      console.log('ffRace:', raceOk ? 'PASS' : 'FAIL');

      // Fehlerpfad als letzter Test: FontFace wirft ab dem 3. Aufruf -> ffRun muss trotzdem aufloesen (kein Haenger)
      let errOk = false;
      const OrigFF = global.FontFace;
      let ffCalls = 0;
      global.FontFace = function (n) { if (++ffCalls > 2) throw new Error('mock-oom'); OrigFF.call(this, n); };
      document.fonts.size = 1;
      PointerProbe.ffRun({ count: 10, slice: 5, postMs: 5 }).then(function (o) { errOk = o.phase === 'done' && o.errs.indexOf('mock-oom') >= 0 && o.sprayed === 2; });

      setTimeout(function () {
        global.FontFace = OrigFF;
        console.log('ffRun error path:', errOk ? 'PASS' : 'FAIL');
        const okV = PointerProbe.version === 'v3';

        // --- DAZ check: plain stub ctx keeps the denormal, so no suspect ---
        const dzPlain = PointerProbe.dazCheck({});
        const okD1 = dzPlain.dazSuspect === false && dzPlain.probe === '0x0000000100000000' && dzPlain.channel === 'canvas-lineWidth' && dzPlain.discriminator === 'f64-ok';
        console.log('dazCheck plain:', okD1 ? 'PASS' : 'FAIL', JSON.stringify(dzPlain));

        // --- DAZ check: a readback that flushes to 0.0 must mark the f64 discriminator unusable ---
        const dzFlush = PointerProbe.dazCheck({ read: function () { return 0; }, channel: 'flush-stub' });
        const okD2 = dzFlush.dazSuspect === true && dzFlush.discriminator === 'bytes-only' && dzFlush.readback === '0x0000000000000000';
        console.log('dazCheck flush:', okD2 ? 'PASS' : 'FAIL', JSON.stringify(dzFlush));

        // --- integration: readback after a suspect dazCheck carries f64Unreliable ---
        PointerProbe.run({ count: 6, markerBase: 1000, slice: 6, waitMs: 100, postMs: 5 });
        setTimeout(function () {
          const rInt = PointerProbe.results()[PointerProbe.results().length - 1];
          const okD3 = !!rInt && rInt.f64Unreliable === true && rInt.discriminator === 'bytes-only' && rInt.daz && rInt.daz.suspect === true;
          console.log('daz integration (suspect):', okD3 ? 'PASS' : 'FAIL', JSON.stringify({ f64Unreliable: rInt && rInt.f64Unreliable, disc: rInt && rInt.discriminator }));

          PointerProbe.dazCheck({});   // back to a non-flushing channel
          PointerProbe.run({ count: 6, markerBase: 1000, slice: 6, waitMs: 100, postMs: 5 });
          setTimeout(function () {
            const rInt2 = PointerProbe.results()[PointerProbe.results().length - 1];
            const okD4 = !!rInt2 && rInt2.f64Unreliable === false && rInt2.discriminator === 'f64-ok';
            console.log('daz integration (no suspect):', okD4 ? 'PASS' : 'FAIL', JSON.stringify({ f64Unreliable: rInt2 && rInt2.f64Unreliable, disc: rInt2 && rInt2.discriminator }));

            // --- nodelist-Spray: Cross-Type-Reclaimer ueber den Canvas-UAF-Pfad ---
            // readAlias muss dabei umgangen werden (darf nicht werfen duerfen)
            global.__failReadAlias = true;
            PointerProbe.run({ count: 5, spray: 'nodelist', slice: 5, waitMs: 100, postMs: 0 });

            // --- pair verification: same carrier rescanned, bytes only ---
            const ab = new ArrayBuffer(0x80);
            const vv = new Uint8Array(ab);
            [0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88].forEach(function (x, i) { vv[0x58 + i] = x; });
            [0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff, 0x01, 0x02].forEach(function (x, i) { vv[0x68 + i] = x; });
            const ps = PointerProbe.pairScan([new ArrayBuffer(0x40), ab], { times: [0, 10, 20] });
            ps.watch.then(function (w) {
              const okP1 = ps.found === true && ps.index === 1 && w.pairStable === true && w.samples.length === 3 &&
                           w.p58 === '0x8877665544332211' && w.p68 === '0x0201ffeeddccbbaa' && w.reason === 'stable';
              console.log('pairScan/pairWatch stable:', okP1 ? 'PASS' : 'FAIL', JSON.stringify({ found: ps.found, index: ps.index, p58: w.p58, p68: w.p68, samples: w.samples.length }));

              // --- pair changes between samples -> pairStable false ---
              const ab2 = new ArrayBuffer(0x80);
              const v2 = new Uint8Array(ab2); v2[0x68] = 1; v2[0x6c] = 2;
              setTimeout(function () { v2[0x68] = 0x99; }, 30);
              PointerProbe.pairWatch(ab2, { times: [0, 50, 120] }).then(function (w2) {
                const okP2 = w2.pairStable === false && w2.reason === 'changed' && w2.samples.length === 3;
                console.log('pairWatch changed:', okP2 ? 'PASS' : 'FAIL', JSON.stringify({ stable: w2.pairStable, reason: w2.reason, samples: w2.samples.map(function (s) { return s.p68; }) }));

                // --- zero p68 is not a pair; pairScan must skip it ---
                const zeroLane = PointerProbe.pairScan([new ArrayBuffer(0x80)]);
                PointerProbe.pairWatch(new ArrayBuffer(0x80), { times: [0, 10] }).then(function (w3) {
                  const okP3 = zeroLane.found === false && w3.pairStable === false && w3.reason === 'p68zero';
                  console.log('pairWatch zero:', okP3 ? 'PASS' : 'FAIL', JSON.stringify({ scanFound: zeroLane.found, stable: w3.pairStable, reason: w3.reason }));
                  // nodelist-Run startet erst nach 300ms (kein GC-wr im UAF-Pfad) - spaeter pruefen
                  setTimeout(function () {
                  global.__failReadAlias = false;
                  const rNL = PointerProbe.results().filter(function (r) { return r.spray === 'nodelist'; })[0];
                  const okNL = !!rNL && rNL.sprayed === 5 && rNL.aliasKind === 'canvas' && !rNL.err;
                  console.log('nodelist run:', okNL ? 'PASS' : 'FAIL', JSON.stringify({ sprayed: rNL && rNL.sprayed, kind: rNL && rNL.aliasKind }));

                  // skipFields: lineWidth 1002 waere ein Marker, darf aber NICHT gelesen werden; transform 1003 schon
                  sharedCtx.lineWidth = 1002; sharedCtx._ta = 1003;
                  PointerProbe.run({ count: 5, spray: 'nodelist', slice: 5, waitMs: 100, postMs: 0, skipFields: true });
                  setTimeout(function () {
                    const rsA = PointerProbe.results(); const rA = rsA[rsA.length - 1];
                    const okSF = !!rA && rA.spray === 'nodelist' && rA.hits.length === 1 && rA.hits[0].field === 'transform.a' && rA.hits[0].index === 3;
                    console.log('skipFields:', okSF ? 'PASS' : 'FAIL', JSON.stringify(rA && rA.hits));

                    // skipTransform: transform 0 waere kein Marker; lineWidth 1004 muss gelesen werden
                    sharedCtx.lineWidth = 1004; sharedCtx._ta = 0;
                    PointerProbe.run({ count: 5, spray: 'nodelist', slice: 5, waitMs: 100, postMs: 0, skipTransform: true });
                    setTimeout(function () {
                      const rsB = PointerProbe.results(); const rB = rsB[rsB.length - 1];
                      const okST = !!rB && rB.spray === 'nodelist' && rB.hits.length === 1 && rB.hits[0].field === 'lineWidth' && rB.hits[0].index === 4;
                      console.log('skipTransform:', okST ? 'PASS' : 'FAIL', JSON.stringify(rB && rB.hits));

                      // matrix: Setter/Getter-Ueberlappungen auf dem geteilten State
                      PointerProbe.matrix({ count: 5, slice: 5, waitMs: 100, postMs: 0 });
                      setTimeout(function () {
                        const rm = PointerProbe.results().filter(function (r) { return r.rows && r.rows.length; })[0];
                        const okM = !!rm && rm.idx === 4 && rm.rows.length === 5 && rm.shared === true && rm.sameCanvas === false;
                        console.log('matrix:', okM ? 'PASS' : 'FAIL', JSON.stringify({ idx: rm && rm.idx, rows: rm && rm.rows && rm.rows.length, shared: rm && rm.shared }));

                        // nlSize-Wechsel: Host muss neu aufgebaut werden (kleiner Vektor)
                        PointerProbe.run({ count: 2, spray: 'nodelist', nlSize: 4, slice: 2, waitMs: 100, postMs: 0 });
                        setTimeout(function () {
                          const rsN = PointerProbe.results(); const rN = rsN[rsN.length - 1];
                          const okNS = !!rN && rN.spray === 'nodelist' && rN.sprayed === 2;
                          console.log('nlSize rebuild:', okNS ? 'PASS' : 'FAIL', JSON.stringify({ sprayed: rN && rN.sprayed }));

                          // bitmapctx: Routing synchron pruefen (Normalisierung passiert in run())
                          const rrB = PointerProbe.run({ count: 3, spray: 'bitmapctx', slice: 3, waitMs: 100, postMs: 0 });
                          const okB = !!rrB && rrB.started === true && rrB.cfg && rrB.cfg.spray === 'bitmapctx';
                          console.log('bitmapctx route:', okB ? 'PASS' : 'FAIL');

                          // --- sfRun: CSSSegmentedFontFace-UAF-Probe; im Stub fehlt measureText -> no-local-font, muss sauber enden ---
                          const sf = PointerProbe.sfRun({ perLen: 1 });
                          const sfLast = PointerProbe.results()[PointerProbe.results().length - 1];
                          const okSFR = !!sf && sf.phase === 'done' && sf.local === 'Arial' &&
                                       (sf.errs || []).some(function (e) { return e.indexOf('no-distinct-local') === 0; }) &&
                                       Array.isArray(sf.clobbered) && sf.clobbered.length === 0 && sf.control === 'clean' &&
                                       !!sfLast && sfLast.phase === 'done' && typeof sfLast.then !== 'function';
                          console.log('sfRun no-local:', okSFR ? 'PASS' : 'FAIL', JSON.stringify({ phase: sf && sf.phase, local: sf && sf.local, errs: sf && sf.errs, clobbered: sf && sf.clobbered }));

                          // --- sfRun restore: mit vorhandener lokaler Font muss der then-Getter danach wieder weg sein ---
                          sharedCtx.measureText = function (t) { return { width: String(this.font).indexOf('Arial') >= 0 ? 10.5 : 8 }; };
                          document.fonts.add = function () {};
                          const sf2 = PointerProbe.sfRun({ perLen: 1 });
                          delete sharedCtx.measureText;
                          const thenGone = Object.getOwnPropertyDescriptor(FontFace.prototype, 'then') === undefined;
                          const okSFR2 = !!sf2 && sf2.phase === 'done' && sf2.local === 'Arial' && sf2.getterRuns === 0 &&
                                         sf2.clobbered.length === 0 && sf2.control === 'clean' && thenGone;
                          console.log('sfRun restore:', okSFR2 ? 'PASS' : 'FAIL', JSON.stringify({ local: sf2 && sf2.local, runs: sf2 && sf2.getterRuns, control: sf2 && sf2.control, thenGone: thenGone }));

                          // --- xmlRun: XML-Span-UAF-Probe; Stub-iframe ohne contentDocument -> kontrollierter No-Op ---
                          const xr = PointerProbe.xmlRun({});
                          const xrLast = PointerProbe.results()[PointerProbe.results().length - 1];
                          const okXR = !!xr && xr.phase === 'done' && xr.errs.indexOf('no-iframe-support') >= 0 && xr.frameAttached === null &&
                                       xr.observedAttr === null && xr.clobbered === false && typeof xr.expectedMarker === 'string' && xr.expectedMarker.length === 512 &&
                                       !!xrLast && xrLast.phase === 'done' && typeof xrLast.then !== 'function';
                          console.log('xmlRun no-iframe:', okXR ? 'PASS' : 'FAIL', JSON.stringify({ phase: xr && xr.phase, errs: xr && xr.errs, markerLen: xr && xr.expectedMarker.length }));

                          // --- gateRun: Stub-KL_V9_FIX.triggerUAF setzt alias=sharedCtx (hat getTransform) -> bewaehrter Pfad greift ---
                          const go = PointerProbe.gateRun({ count: 2, slice: 2, markerBase: 1000, strCount: 2, postMs: 0 });
                          const okGate = !!go && go.phase === 'done' && go.uaf === true && typeof go.then === 'function' &&
                                         Array.isArray(go.errs);
                          console.log('gateRun uaf-path:', okGate ? 'PASS' : 'FAIL', JSON.stringify({ phase: go && go.phase, uaf: go && go.uaf, errs: go && go.errs }));

                          // --- mabRun: Stub-KL_V9_FIX.triggerUAF setzt alias=sharedCtx -> bewaehrter Pfad greift ---
                          const mo = PointerProbe.mabRun({});
                          const okMab = !!mo && mo.phase === 'done' && mo.uaf === true && typeof mo.then === 'function' &&
                                        Array.isArray(mo.errs);
                          console.log('mabRun uaf-path:', okMab ? 'PASS' : 'FAIL', JSON.stringify({ phase: mo && mo.phase, uaf: mo && mo.uaf, errs: mo && mo.errs }));

                          // --- ffZigzag: times:[] beendet synchron; then-Getter restauriert; zweiter Lauf ist one-shot ---
                          document.fonts.add = function () {};
                          const zz = PointerProbe.ffZigzag({ times: [], spray: 'strings' });
                          const zzThenGone = Object.getOwnPropertyDescriptor(FontFace.prototype, 'then') === undefined;
                          const zz2 = PointerProbe.ffZigzag({ times: [] });
                          const okZZ = !!zz && zz.phase === 'done' && zz.steps.length === 0 && zz.errs.length === 0 && zzThenGone &&
                                       !!zz2 && zz2.phase === 'done' && zz2.errs.indexOf('already-used') >= 0;
                          console.log('ffZigzag one-shot:', okZZ ? 'PASS' : 'FAIL', JSON.stringify({ phase: zz && zz.phase, fired: zz && zz.thenFired, thenGone: zzThenGone, second: zz2 && zz2.errs }));

                          // --- KL_CANARY: Registry-Liste exakt + Arm-Ausfuehrung + unbekannte ID ---
                          const canaryList = (global.Registry && global.Registry.kl_canary_list) ? global.Registry.kl_canary_list() : null;
                          const okCL = JSON.stringify(canaryList) === JSON.stringify(["bug_262616", "bug_263794", "cve_2023_42950", "cve_2024_23213", "svg_smil_removal", "css_transition_reentrancy", "rab_transfer_race", "waapi_reentrancy", "svguse_filter_refs", "range_selection_exec", "msgport_transfer", "observer_reentrancy", "array_proxy_species", "xslt_processor", "named_properties", "waapi_target_removal", "svguse_href_layout", "range_selection_reentrant", "dsh_aliasing", "grad_uaf", "method_uaf", "ab_class", "waapi_deep", "svg_deep", "xslt_deep", "css_parser", "regexp_yarr", "intl_icu", "history_state", "error_stack", "blob_reader", "proxy_reflect", "history_clones", "two_uaf", "xml_lxgrow", "tzone_location", "error_instance", "fontface_status", "cve_40447", "motosquid_arw", "ab_vs_webcore", "moto_free_check", "paint_uaf", "worker_font_uaf", "style_builder_reent", "moto_webcore", "weakptr_write", "weakptr_sweep", "shadow_font_then", "gc_races", "fillstyle_canary", "fillstyle_min", "fillstyle_size", "imagedata_residual", "path2d_reclaim"]);
                          const canaryRun = (global.Registry && global.Registry.kl_canary_arm_name) ? global.Registry.kl_canary_arm_name("canary-262616", "bug_262616") : null;
                          const okCR = !!canaryRun && canaryRun.ok === true && canaryRun.id === "bug_262616";
                          const canaryBad = (global.Registry && global.Registry.kl_canary_arm_name) ? global.Registry.kl_canary_arm_name("canary-bad", "nope") : null;
                          const okCB = !!canaryBad && canaryBad.ok === false;
                          const newArms = (global.Registry && global.Registry.kl_canary_arm_name) ? ["svg_smil_removal", "css_transition_reentrancy", "rab_transfer_race", "waapi_reentrancy", "svguse_filter_refs", "range_selection_exec", "msgport_transfer", "observer_reentrancy", "array_proxy_species", "xslt_processor", "named_properties", "waapi_target_removal", "svguse_href_layout", "range_selection_reentrant", "dsh_aliasing", "grad_uaf", "method_uaf", "ab_class", "waapi_deep", "svg_deep", "xslt_deep", "css_parser", "regexp_yarr", "intl_icu", "history_state", "error_stack", "blob_reader", "proxy_reflect", "history_clones", "two_uaf", "xml_lxgrow", "tzone_location", "error_instance", "fontface_status", "cve_40447", "motosquid_arw", "ab_vs_webcore", "moto_free_check", "paint_uaf", "worker_font_uaf", "style_builder_reent", "moto_webcore", "weakptr_write", "weakptr_sweep", "shadow_font_then", "gc_races", "fillstyle_canary", "fillstyle_min", "fillstyle_size", "imagedata_residual", "path2d_reclaim"].map(function (id) { return global.Registry.kl_canary_arm_name("canary-" + id, id); }) : [];
                          const okCN = newArms.length === 51 && newArms.every(function (r) { return !!r && typeof r.ok === 'boolean' && typeof r.name === 'string' && typeof r.id === 'string'; });
                          console.log('canary list/arm:', (okCL && okCR && okCB && okCN) ? 'PASS' : 'FAIL', JSON.stringify({ list: canaryList, run: canaryRun, bad: canaryBad, newArms: newArms }));

                          const okAll = ok1 && ok2 && ok3 && raceOk && errOk && okV && okD1 && okD2 && okD3 && okD4 && okNL && okSF && okST && okM && okNS && okB && okSFR && okSFR2 && okXR && okGate && okMab && okZZ && okCL && okCR && okCB && okCN && okP1 && okP2 && okP3;
                          console.log('ALL:', okAll ? 'PASS' : 'FAIL');
                          process.exit(okAll ? 0 : 1);
                        }, 500);
                      }, 500);
                    }, 500);
                  }, 500);
                  }, 400);
                });
              });
            });
          }, 150);
        }, 150);
      }, 300);
    }, 400);
  }, 2500);
}, 600);
