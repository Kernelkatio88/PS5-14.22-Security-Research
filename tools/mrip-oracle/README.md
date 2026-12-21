<!-- Copyright KernelKatio -->
# MRIP - Marker-RIP Install Oracle

Vorbereitet 2026-12-21 aus `NM-NextStep.md` Rank 2 (Slice NM-04/NM-05). Fragt: konsumiert der Kernel das 156c-ucontext-Frame wirklich (Register installiert), oder ist der T374-Dispatch-Pfad falsch?

## Was es braucht (Kontext-Vertrag)

Das Modul schreibt das Frame per arb-Write - diese Chain lebt im Chain-Harness und wird hier nicht nachgebaut. `ctx` muss liefern:

| Feld | Bedeutung |
|---|---|
| `GO` | ucontext-Basis (per-Boot) |
| `SA` | SROP-Spray-Objekt (per-Boot) |
| `T374` | GOT-Eintrag des setcontext-artigen Entries |
| `T389` | close-Stub (mc_rip = T389+0x08, syscall-Byte) |
| `RFSP` | RSP-Slot; Marker liegt bei RFSP+0x600 |
| `w64(addr,val)` / `r64(addr)` | arb-Write/Read |
| `dispatch()` | ruft T374 durch den Chain-Pfad |

Fehlt etwas, beakt `MISSING <feld>` und es wird nichts geschrieben.

## Ablauf

1. `MRIP.arm(ctx, { base: "GO+0x40" })` - schreibt das volle Frame, liest jeden Slot zurueck, feuert `dispatch()` nur bei 0 Mismatches. Das Frame ist fatal by design (siehe unten).
2. Naechster Boot: `MRIP.classify(MRIP.lastArm(), { cls, crashText })`.

## Was das Frame macht

- `mc_rax = 20` (getpid, harmlos), `mc_rip = T389+0x07` (syscall-Opcode; G3 geklaert 2026-12-21: 7-Byte `mov rax, NR` -> syscall bei Stub+0x07, nicht +0x08/+0x09), `mc_rsp = RFSP+0x600`, `[RFSP+0x600] = 0xDEAD0001`.
- Achtung: T389-Identitaet ist CONFLICTED ([[NM04-got389-close]]) - GOT[389] ist nicht close; der Opcode bei +0x07 ist nur dann ein syscall, wenn T389 ein Syscall-Stub ist.
- Wenn die Register installiert werden: syscall getpid -> Stub-`ret` -> pop aus RFSP+0x600 -> Fault bei `0xDEAD0001`.

## Urteils-Tabelle

| Beobachtung | Urteil | Beweiskraft |
|---|---|---|
| Crash-Adresse = `0xDEAD0001` | INSTALLED | Register-Install bewiesen |
| Seite tot, keine Crash-Adresse | INCONCLUSIVE_DIED | nicht entscheidbar |
| Hang / Watchdog | INCONCLUSIVE_HANG | nicht entscheidbar |
| Saubrer Boot, kein `returned`-Beacon | RETURNED_OR_MANUAL_RELOAD | Dispatch kam zurueck belegt RETURNED |
| Beacon `[MRIP] dispatched (returned!)` | RETURNED | Frame nicht konsumiert -> Dispatch-Pfad falsch |

## Verkabelung in der Chain (mrip-walk0.html)

Quelle der Chain: `D:\ps5-14.10-research\probes\phase13_webkit\walk0.html` (14.10-Stand, voller arb-RW `rdG/wrG`, `d2`-Dispatch, `varr.pi`-Trigger, `T389`). Unveraendert kopiert (SHA256 vor/nach gleich) nach `mrip-walk0.html` und dort erweitert - das Original wurde NICHT angefasst.

- Das Modul wird per `node embed.js` zwischen `MRIP_INLINE_START/END` eingebettet (eine Quelle: `mrip-oracle.js` - nach Aenderungen neu einbetten).
- Arm nur mit `?oracle=1`; Basis ueber `?b=40` (SA+0x40) sonst SA+0x10.
- `T374 = rdG(GOT[389] - 0x78)`: die Index-Rechnung ist abgeleitet, der Wert wird live gelesen und gebeakt (`MRIP-T374`).
- Marker-Slot `SA+0x600` statt RFSP+0x600 (kein RFSP in dieser Chain); Writeback-Check im Oracle entscheidet, ob er beschreibbar ist.
- Dispatch: `wrG(nxAddr+0x28, T374); varr.pi('%20')`.
- Naechster Boot: `MRIP-PREV base=... marker=...` (Arm-Record im localStorage ueberlebt den Page-Tod).

Nicht deployt. Ob der 14.10-Probe auf 14.22 noch reproduziert, ist unbelegt.

## Grenzen (ehrlich)

- JS sieht die Fault-Adresse nicht: WebProcess-Crash und OOM sind nicht unterscheidbar (KLT kann nur DIED/HANG). Ohne externe Crash-Adresse ist der Marker-Arm nicht entscheidbar.
- `mcontext = GO+0x40` ist selbst umstritten (`NM04-mcontext-base-conflict`, GO+0x10/SA+0x10/SA+0x40 zirkulieren). Eine falsche Basis widerlegt den Dispatch NICHT - sie produziert nur ein weiteres INCONCLUSIVE. Deshalb ist die Basis ein Parameter; vier Boots (je eine Basis) sind der einzige saubere Weg.
- Das Frame ist fatal: ein Boot pro Arm. `dispatch:false` schreibt nur (Trockenlauf).

## Test

`node mrip-oracle-test.js` - Mock-Speicher statt Konsole: Plan je Basis, MISSING, unbekannte Basis, sauberer Arm, Writeback-Mismatch (kein Dispatch), Trockenlauf, SA-Basis ohne GO, Klassifikation. 10/10 ok. Rot-Probe: `frame + 0xC8` -> `0xD0` laesst Test 1 scheitern (geprueft 2026-12-21).
