// Copyright KernelKatio
// MRIP - Marker-RIP Install Oracle (NM-NextStep Rank 2, Slice NM-04/NM-05).
//
// Frage: Wird das 156c-ucontext-Frame vom Kernel wirklich konsumiert (Register
// installiert), oder ist der Dispatch-Pfad ueber T374 falsch?
//
// Bauart: volles Frame an EINER Basis-Hypothese schreiben, mc_rax=20 (getpid),
// mc_rip=T389+0x07 (syscall-Opcode; G3 geklaert 2026-12-21: 7-Byte mov rax,NR
// -> syscall bei Stub+0x07), mc_rsp=RFSP+0x600, und in
// [RFSP+0x600] den Marker 0xDEAD0001. Der Stub macht nach dem syscall `ret`,
// der pop liest 0xDEAD0001 -> ein Fault genau dort beweist, dass RSP aus dem
// Frame kam (= Register installiert).
//
// Das Frame selbst wird per arb-Write geschrieben - diese Chain (GO, SA, T374,
// T389, RFSP, w64) lebt im jeweiligen Chain-Harness und wird hier NICHT
// nachgebaut. Fehlt ein Teil, beakt das Oracle MISSING und schreibt nichts.
// Es simuliert nie einen Wert.
//
// Bekannte Grenze: JS sieht die Fault-Adresse nicht (WebProcess stirbt ohne
// Adresse, KLT kann nur DIED/HANG). Entscheidbar ist der Arm deshalb nur mit
// einer externen Crash-Adresse (crashText); sonst ist das Urteil ehrlich
// INCONCLUSIVE. Die Basis GO+0x40 ist zudem selbst umstritten
// (NM04-mcontext-base-conflict) - eine falsche Basis widerlegt den Dispatch
// NICHT, sie ist von "nicht konsumiert" ohne Adresse nicht unterscheidbar.
(function(){
  var VERSION = "v1";
  var KEY_ARM = "mrip_arm";
  var MK_RSP = 0xDEAD0001;

  // mcontext-Feldkarte (mcontext-relativ), Quelle NM04-srop-frame-field-map.
  // mc_rip/mc_rsp werden pro Lauf gesetzt, deshalb nicht in der Liste.
  var FRAME = [
    { off: 0x10, val: 0,       name: "mc_onstack" },
    { off: 0x18, val: 0,       name: "mc_rdi" },
    { off: 0x20, val: 0,       name: "mc_rsi" },
    { off: 0x28, val: 30000,   name: "mc_rdx" },
    { off: 0x78, val: 20,      name: "mc_rax" },      // 20 = getpid (harmlos, erlaubt)
    { off: 0x90, val: 0,       name: "trapno" },
    { off: 0x98, val: 0,       name: "addr" },
    { off: 0xA0, val: 0,       name: "flags" },
    { off: 0xA8, val: 0,       name: "err" },
    { off: 0xB8, val: 0x43,    name: "cs" },
    { off: 0xC0, val: 0x0202,  name: "rflags" },
    { off: 0xD0, val: 0x3B,    name: "ss" },
    { off: 0xD8, val: 0x0480,  name: "mc_len" },
    { off: 0xE0, val: 0x10002, name: "fpformat" }
  ];

  // Die vier zirkulierenden Basen. Jede ist eine eigene Hypothese = ein Boot.
  // GO-basierte brauchen GO, SA-basierte SA - nie beides erzwingen.
  var BASES = {
    "GO+0x40": { obj: "GO", off: 0x40 },
    "GO+0x10": { obj: "GO", off: 0x10 },
    "SA+0x10": { obj: "SA", off: 0x10 },
    "SA+0x40": { obj: "SA", off: 0x40 }
  };

  var NEEDED = ["T389", "w64", "r64", "dispatch"];

  function hex(v){ try { return "0x" + (v >>> 0 === v ? v.toString(16) : Math.floor(v).toString(16)); } catch(_) { return "?"; } }
  function missing(ctx, baseName, opts){
    opts = opts || {};
    var m = [], b = BASES[baseName || "GO+0x40"];
    for (var i = 0; i < NEEDED.length; i++) { var k = NEEDED[i]; if (!ctx || ctx[k] == null) m.push(k); }
    if (b && (!ctx || ctx[b.obj] == null)) m.push(b.obj);
    if (opts.rspSlot == null && (!ctx || ctx.RFSP == null)) m.push("RFSP (oder opts.rspSlot)");
    return m;
  }

  // Reine Planung: welche Adresse bekommt welchen Wert. Ohne Seiteneffekte, testbar.
  function plan(ctx, baseName, opts){
    opts = opts || {};
    var b = BASES[baseName || "GO+0x40"];
    if (!b) return { err: "unknown base " + baseName };
    var m = missing(ctx, baseName, opts);
    if (m.length) return { err: "MISSING " + m.join(",") };
    var frame = ctx[b.obj] + b.off;
    var rspSlot = (opts.rspSlot != null) ? opts.rspSlot : ctx.RFSP + 0x600;
    var slots = [];
    for (var i = 0; i < FRAME.length; i++) slots.push({ addr: frame + FRAME[i].off, val: FRAME[i].val, name: FRAME[i].name });
    // +0x07 = syscall-Opcode (G3, 2026-12-21). Achtung: T389-Identitaet ist CONFLICTED
    // (NM04-got389-close) - der Opcode ist nur dann ein syscall, wenn T389 ein Stub ist.
    slots.push({ addr: frame + 0xB0, val: (opts.rip != null) ? opts.rip : ctx.T389 + 0x07, name: "mc_rip" });
    slots.push({ addr: frame + 0xC8, val: rspSlot, name: "mc_rsp" });                                            // Marker-Slot
    slots.push({ addr: rspSlot, val: MK_RSP, name: "rsp_marker" });                                              // pop-Ziel
    return { base: baseName || "GO+0x40", frame: frame, rspSlot: rspSlot, marker: MK_RSP, slots: slots };
  }

  // Schreibt das Frame, prueft jeden Slot zurueck und feuert erst dann.
  // opts: { base, rspSlot, rip, dispatch (default true) }
  function arm(ctx, opts){
    opts = opts || {};
    var p = plan(ctx, opts.base, opts);
    if (p.err) return { err: p.err };
    var out = { base: p.base, frame: hex(p.frame), rspSlot: hex(p.rspSlot), marker: hex(p.marker), written: 0, mismatches: [], dispatched: false };
    for (var i = 0; i < p.slots.length; i++) {
      var s = p.slots[i];
      try { ctx.w64(s.addr, s.val); } catch(e) { out.mismatches.push(s.name + "@" + hex(s.addr) + " throw:" + (e && e.name)); continue; }
      var back = null;
      try { back = ctx.r64(s.addr); } catch(e) { out.mismatches.push(s.name + "@" + hex(s.addr) + " readback throw"); continue; }
      if (back !== s.val) out.mismatches.push(s.name + "@" + hex(s.addr) + " want=" + hex(s.val) + " got=" + hex(back));
      else out.written++;
    }
    out.ok = out.mismatches.length === 0;
    saveArm(out);
    if (!out.ok) return out;                        // nie feuern, wenn das Frame nicht steht
    if (opts.dispatch !== false) {
      out.dispatched = true;
      try { ctx.dispatch(); } catch(e) { out.dispatchErr = String(e && e.name || e); }
      // Wenn wir hier ankommen, kam der Dispatch zurueck -> Frame nicht konsumiert.
      out.returned = true;
    }
    return out;
  }

  function store(){ try { return (typeof localStorage !== "undefined") ? localStorage : null; } catch(_) { return null; } }
  function saveArm(o){
    var s = store(); if (!s) return;
    try { s.setItem(KEY_ARM, JSON.stringify({ v: VERSION, base: o.base, frame: o.frame, marker: o.marker, ts: Date.now() })); } catch(_){}
  }
  function lastArm(){
    var s = store(); if (!s) return null;
    try { var r = s.getItem(KEY_ARM); return r ? JSON.parse(r) : null; } catch(_) { return null; }
  }

  // Urteil auf dem NAECHSTEN Boot. prev = { cls: "DIED"|"HANG"|"clean"|null,
  // crashText: optional externe Crash-Adresse/Log }. Ohne Adresse ist ein
  // Todesfall nicht entscheidbar - das wird auch so gesagt, nie geraten.
  function classify(armRec, prev){
    if (!armRec) return { verdict: "NO_ARM" };
    var mk = String(armRec.marker || "").toLowerCase().replace(/^0x/, "");
    var txt = prev && prev.crashText ? String(prev.crashText).toLowerCase() : "";
    if (txt && (txt.indexOf("0x" + mk) >= 0 || txt.indexOf(mk) >= 0)) {
      return { verdict: "INSTALLED", base: armRec.base, marker: armRec.marker };
    }
    if (prev && prev.cls === "HANG") return { verdict: "INCONCLUSIVE_HANG", base: armRec.base };
    if (prev && prev.cls === "DIED") return { verdict: "INCONCLUSIVE_DIED", base: armRec.base, note: "Marker nicht lesbar ohne Crash-Adresse" };
    return { verdict: "RETURNED_OR_MANUAL_RELOAD", base: armRec.base, note: "Dispatch kam zurueck belegt RETURNED; sauberer Boot ohne das Beacon = manueller Reload" };
  }

  var API = { version: VERSION, plan: plan, arm: arm, classify: classify, lastArm: lastArm, marker: MK_RSP, bases: Object.keys(BASES) };
  if (typeof window !== "undefined") {
    window.MRIP = API;
    try {
      window.Registry = window.Registry || {};
      window.Registry.mrip_plan = function(o){ o = o || {}; return plan(o.ctx, o.base, o); };
      window.Registry.mrip_arm = function(o){ return arm(o && o.ctx, o || {}); };
      window.Registry.mrip_status = function(){ return lastArm(); };
    } catch(_){}
  }
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})();
