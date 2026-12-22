# Harness-Arme - Stand 2026-12-22

Copyright KernelKatio

Dieses Dokument beschreibt, was seit dem Paket-Stand (Harness 855 KB) im Harness dazukam (jetzt 879 KB) und wie man die Arme faehrt.

## Was dazu kam

Acht neue Arme in `NAMES`/`ARMS` (KLCanary):

| Arm-ID | Zweck (aus dem Quellcode) |
|---|---|
| `v25078` | fontranges-range-validate: FontFace mit unicodeRange -> document.fonts.add -> ctx.font -> measureText. In-range vs out-of-range muessen verschiedene Breiten liefern, wenn die Range konsultiert wird; Kontrolle ohne Range. |
| `v25077` | fontranges-cycle-20: 5 Kontexte x 20 Zyklen, ctx.font abwechselnd Range-Face/Kontroll-Face, measureText, Beacon vor/nach jedem Aufruf. Sucht Width-Anomalie oder Seiten-Tod. |
| `w1_refcount_asym` | Alias- und Owner-Wrapper um dieselbe Native-Adresse: faellt der Alias-Wrapper, sinkt der Refcount des Owners -> vorzeitiges Free -> Reclaim durch zweites Spray? |
| `w3_serializer_detach` | structuredClone ueber einen Objekt-Graph; ein Getter detacht einen ArrayBuffer, der als TypedArray im selben Graph haengt. Erscheint das Spray (0xAA) im Klon, hat der Serializer die freigegebene Backing gelesen. Kontrolle ohne Detach muss 0x11 liefern. |
| `w4_byob_detach` | reader.read(view) haelt die View; wird ihr ArrayBuffer vor Erfuellung detached, darf die Stream-Fuellung nicht mehr in die alte Backing schreiben. Orakel: Reclaim-Spray (0xAA) nach dem Detach auf die Stream-Farbe (0x55). |
| `w5_finalizer_window` | Feuert FinalizationRegistry auf 14.22 ueberhaupt, und wann? FontFace + WeakRef + FinReg loslassen, 20 Ticks a 2 s: WeakRef alive? fin-Zaehler? |
| `w5_idle_finalizer` | wie oben, aber im Idle (ohne Beschaeftigung) - trennt "Fenster zu kurz" von "FR feuert grundsaetzlich nicht". |
| `w5_fr_matrix` | fuer welche Target-Arten wird der FR-Callback bedient: {} (Kontrolle), detached Element, FontFace, {} mit FontFace-Property - je WeakRef + eigene FR, 60 Ticks a 2 s. |

Dazu kleinere Aenderungen: JS-Error-Dedupe im globalen Handler, Helper `consultedOf`/`loadProbe` in der Range-Validierung.

## Befehle

Alle Arme laufen im Harness (PS5-Browser) und melden ueber Beacons `[CANARY-BEFORE]`, `[CANARY-AFTER]`, `[CANARY-ERR]` sowie KLF/KLT-Stages. Beacons sind lossy - den Endzustand liest man aus KLT (localStorage) nach.

Im Harness-Shell (Bridge `eval:`-Kommando):

```
KLCANARY.list()                        // alle Arm-IDs als Array
KLCANARY.arm('v25077','v25077')         // einen Arm fahren (name, id)
Registry.kl_canary_list()              // gleiche Liste ueber Registry
Registry.kl_canary_arm_name(name,id)   // Registry-Weg zu KLCANARY.arm
```

Debug-/Lesehilfen:

```
KLT.last()                            // letzte persistierte Stage + Status (ueberlebt Page-Tod)
KLT.trace()                           // Ring-Trace der Stages
KLT.clear()                           // Trace/Last/Pending loeschen
KerlapseDebug.run('<globaleFn>')       // fuehrt window.<fn> aus, beacons das Ergebnis als [DBG]
Registry.log_tail(20)                  // letzte Zeilen des Harness-Logs
Registry.state()                      // aktueller Harness-Zustand
```

fontRanges-Crash-Arm (sfRun, Parameter wie heute benutzt):

```
Registry.pointer_probe_sfrun({ perLen: 4, markerRange: 1, ins: 1, mode: 'reclaim' })
```

- `ins` - Anzahl Inserts im dann-Getter (1 und 6 crashen beide)
- `mode` - `reclaim` (Spray nach Inserts), `canary` (Null-Chunks nach dem Frame), `read` (kein neuer Key, laeuft am Ende trotzdem in den px-Teil), `other` (Insert in fremdes Face)
- `markerRange` - unicodeRange-Face (ohne ueberlebt der Arm)

H&RE (Node, offline):

```
node research/hre.js            // validiert hypotheses.jsonl gegen die Regeln (append-only, refuted terminal)
node research/hre-note.js       // Notiz an einen Eintrag anhaengen
node research/hre-update.js     // Statuswechsel mit history-Eintrag
```

## Gemessene Ergebnisse heute (14.22)

- `v25078`: unicodeRange wird konsultiert (`consulted-sync=1`, `consulted-loaded=1`); Breiten taugen wegen fontconfig-Substitution nicht als Orakel.
- `v25077`: cycles=20 ctxs=5 beacons=200, alle Breiten 33 - stabil, kein Crash.
- sfRun: px-Insert aufs Range-Face toetet den WebProcess (ins=1 wie ins=6, also Re-Entranz, nicht der 8->16-Expand); Prozent-Inserts davor entschaerfen; kein Reclaim-Hit in allen Sprays (AB-Klassen 64-2048, String-Klasse 848-896).
