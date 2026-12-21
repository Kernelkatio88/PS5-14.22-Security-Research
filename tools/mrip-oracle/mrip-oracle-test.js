// Copyright KernelKatio
// Selbstcheck fuer mrip-oracle.js - laeuft ohne Konsole: Mock-Speicher statt arb-Write.
// node mrip-oracle-test.js
const assert = require("assert");
const MRIP = require("./mrip-oracle.js");

function mockCtx(over) {
  const mem = new Map();
  const calls = { w: 0, dispatch: 0 };
  const ctx = {
    GO: 0x1000200000, SA: 0x10008b09c0, T374: 0x83a43a890, T389: 0x83a43ac10, RFSP: 0x1000306ad8,
    w64(addr, val) { calls.w++; mem.set(addr, val); },
    r64(addr) { return mem.has(addr) ? mem.get(addr) : 0; },
    dispatch() { calls.dispatch++; },
  };
  return Object.assign(ctx, { mem, calls }, over || {});
}

// 1) Plan je Basis: RIP-/RSP-/Marker-Slot liegen relativ zur Behauptung.
for (const [base, frameOff] of [["GO+0x40", 0x40], ["GO+0x10", 0x10], ["SA+0x10", 0x10], ["SA+0x40", 0x40]]) {
  const ctx = mockCtx();
  const p = MRIP.plan(ctx, base);
  assert.ok(!p.err, base + ": " + p.err);
  const frame = (base.startsWith("GO") ? ctx.GO : ctx.SA) + frameOff;
  assert.strictEqual(p.frame, frame);
  const by = (n) => p.slots.find((s) => s.name === n);
  assert.strictEqual(by("mc_rip").addr, frame + 0xB0, base + " mc_rip");
  assert.strictEqual(by("mc_rip").val, ctx.T389 + 0x07, base + " mc_rip val");
  assert.strictEqual(by("mc_rsp").addr, frame + 0xC8, base + " mc_rsp");
  assert.strictEqual(by("mc_rsp").val, ctx.RFSP + 0x600, base + " mc_rsp val");
  assert.strictEqual(by("rsp_marker").addr, ctx.RFSP + 0x600, base + " marker");
  assert.strictEqual(by("rsp_marker").val, 0xDEAD0001, base + " marker val");
  assert.strictEqual(by("mc_len").val, 0x480);
  assert.strictEqual(by("fpformat").val, 0x10002);
  assert.strictEqual(by("mc_rax").val, 20);
}

// 2) Fehlender Kontext: MISSING, nichts geschrieben, nichts gefeuert.
{
  const ctx = mockCtx();
  delete ctx.T389;
  const r = MRIP.arm(ctx, {});
  assert.ok(/MISSING T389/.test(r.err), r.err);
  assert.strictEqual(ctx.calls.w, 0);
  assert.strictEqual(ctx.calls.dispatch, 0);
}

// 3) Unbekannte Basis: Fehler, keine Writes.
{
  const ctx = mockCtx();
  const r = MRIP.arm(ctx, { base: "GO+0x99" });
  assert.ok(/unknown base/.test(r.err), r.err);
  assert.strictEqual(ctx.calls.w, 0);
}

// 4) Sauberer Arm: alle Slots verifiziert, genau ein Dispatch, kam zurueck.
{
  const ctx = mockCtx();
  const r = MRIP.arm(ctx, {});
  assert.strictEqual(r.ok, true, JSON.stringify(r.mismatches));
  assert.strictEqual(r.dispatched, true);
  assert.strictEqual(r.returned, true);
  assert.strictEqual(ctx.calls.dispatch, 1);
  assert.strictEqual(ctx.mem.get(ctx.RFSP + 0x600), 0xDEAD0001);
  assert.strictEqual(ctx.mem.get(ctx.GO + 0x40 + 0xC8), ctx.RFSP + 0x600);
}

// 5) Writeback-Mismatch: ok=false und KEIN Dispatch (kaputtes Frame feuert nie).
{
  const ctx = mockCtx();
  const realR = ctx.r64;
  ctx.r64 = (a) => (a === ctx.GO + 0x40 + 0xD8 ? 0x111 : realR(a)); // mc_len liest falsch
  const r = MRIP.arm(ctx, {});
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.dispatched, false);
  assert.strictEqual(ctx.calls.dispatch, 0);
  assert.ok(r.mismatches.some((m) => /mc_len/.test(m)), JSON.stringify(r.mismatches));
}

// 6) dispatch:false = nur schreiben (fuer Trockenlauf ohne Absturz).
{
  const ctx = mockCtx();
  const r = MRIP.arm(ctx, { dispatch: false });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(ctx.calls.dispatch, 0);
}

// 7) SA-Basis ohne GO/RFSP, aber mit rspSlot: geht - GO wird nicht erzwungen.
{
  const ctx = mockCtx();
  delete ctx.GO; delete ctx.RFSP;
  const r = MRIP.arm(ctx, { base: "SA+0x10", rspSlot: ctx.SA + 0x600, dispatch: false });
  assert.strictEqual(r.ok, true, r.err || JSON.stringify(r.mismatches));
  assert.strictEqual(r.rspSlot, "0x" + (ctx.SA + 0x600).toString(16));
  assert.strictEqual(ctx.mem.get(ctx.SA + 0x600), 0xDEAD0001);
}

// 8) GO-Basis ohne GO: MISSING GO, keine Writes.
{
  const ctx = mockCtx();
  delete ctx.GO;
  const r = MRIP.arm(ctx, {});
  assert.ok(/MISSING GO/.test(r.err), r.err);
  assert.strictEqual(ctx.calls.w, 0);
}

// 9) Ohne RFSP und ohne rspSlot: MISSING, keine Writes.
{
  const ctx = mockCtx();
  delete ctx.RFSP;
  const r = MRIP.arm(ctx, { base: "SA+0x10" });
  assert.ok(/MISSING .*RFSP/.test(r.err), r.err);
  assert.strictEqual(ctx.calls.w, 0);
}

// 10) Klassifikation: ehrlich bei fehlender Crash-Adresse.
{
  const arm = { base: "GO+0x40", marker: "0xdead0001" };
  assert.strictEqual(MRIP.classify(null, null).verdict, "NO_ARM");
  assert.strictEqual(MRIP.classify(arm, { cls: "DIED", crashText: "SIGSEGV rip=0xDEAD0001" }).verdict, "INSTALLED");
  assert.strictEqual(MRIP.classify(arm, { cls: "DIED" }).verdict, "INCONCLUSIVE_DIED");
  assert.strictEqual(MRIP.classify(arm, { cls: "HANG" }).verdict, "INCONCLUSIVE_HANG");
  assert.strictEqual(MRIP.classify(arm, { cls: "clean" }).verdict, "RETURNED_OR_MANUAL_RELOAD");
}

console.log("mrip-oracle: 10/10 ok");
