# Auswertung 2026-12-22 – Agentenkanal-Ergebnisse und eigener Stand (PS5 14.22)

Zusammenfassung der Ergebnisse, die bis zum 21./22.12.2026 ueber den Core-Dumper-Kanal und den
Harness eingegangen sind. Herkunft jeder Aussage:

- **[M]** auf unserer Maschine selbst gemessen (PC-Seite / eigene Probes)
- **[A]** vom Skydoy-Agenten gemeldet, hier **nicht** nachgemessen
- **[S]** Einschaetzung/Quellanalyse, kein Messbeleg

Zielhorizont des Projekts: fertiger Stand vor dem 01.01.2027.

## 1. Feature-Gate der echten PS5-Route (UA `PlayStation 5/14.22`) [A]

| Merkmal | Wert |
|---|---|
| WebAssembly, SharedArrayBuffer, OffscreenCanvas, AudioContext | false |
| WebGL / WebGL2 | false |
| BigInt64Array | true |
| ImageDecoder, VideoFrame | false |
| FontFace, ReadableStream, structuredClone, WeakRef, FinalizationRegistry, Atomics | true |
| crossOriginIsolated | false |
| deviceMemory | null |
| performance.memory | false |

Folge: keine Wasm-/SAB-Pfade, kein OffscreenCanvas, kein WebGL – die Angriffsflaeche bleibt
Canvas2D, DOM, Fonts, Image-Decoder und JSC.

## 2. Reclaim-Matrix (Same-Type vs. Cross-Type) [A]

| Fall | Ergebnis |
|---|---|
| `canvas-ctx` 768 B, shared | reclaim=yes, marker=38115, idx=15 |
| `gradient` | reclaim=no, marker=1 (ueberlebt) |
| `string` / `imagedata` / `path2d` (cls=1920) | KLT boot DIED (Page-Tod) |
| `string` / `imagedata` (cls=2048) | Page-Tod |
| `ab` | Gigacage-Kontrolle |
| `[V24970]` FontFace-Sweep | negativ: sprayed=2000, hits=0, partial=0, fontsBefore=1, fontsAfter=0 |

Deckung mit unserem Stand [M]: einziges stabiles Primitiv ist Same-Type-Reclaim (Canvas-2D, 768 B, shared);
Cross-Type ist entfernt; Allokator ist libpas, AB-Backing liegt getrennt im Gigacage/aux.

## 3. Methoden-UAF (K6) [A]

- 24/24 Stufen, survived=1: 23 Methodenaufrufe auf dem fremd-reclaimten Alias toeteten die Page, eine ueberlebte.
- Hypothese H1 („ueberlebt eine harmlose Methode") wurde widerlegt: survived=23 entspricht `bitmap:rect`.
- Unser Gegenstueck [M]: `nodelist` getTransform/measureText/save_restore und `string` getTransform fuehrten auf
  unserer Route ebenfalls zum Tod der Page.

## 4. AB-Klassen (K7) [A]

- 48/48 Groessen, survived=16, **kein** Reclaim-Signal.
- Deckt sich mit unseren AB-Sweep-Daten [M]: 640/768/896 ueberleben Spray+attrs, der erste State-Read stirbt;
  kein Marker, kein Reclaim. Ursache: AB-Backing im Gigacage/aux.

## 5. Matrix-Gesamtstand [A]

- 343/384 Zellen, 41 offen; SUMMARY: yes=9, crossSize=22, sameTypeHits=0.
- Konsistent mit „Same-Type-only": Cross-Size-Reclaims gibt es nicht, nur Same-Type-Treffer.

## 6. Mutation-Event-Familie V25007–V25016 [A]

- V25007 positiv: MutationEvent-Konstruktor vorhanden, Events feuern (DOMNodeInserted=2,
  DOMSubtreeModified=5, DOMCharacterDataModified=1, DOMNodeRemoved=1); DOMAttrModified feuerte nicht.
- Reentrancy feuert trotzdem: V25008 `splitText`, V25009 `appendData`, V25011 `insertNode`,
  V25012 `normalize`, V25013 `setAttributeInternal` (jeweils reentered=1); V25010 fires=0.
- V25014 fires=8 (removed-a, append-detached, range-insert-detached, normalize-host).
- V25015: Canvas-Zustand vor/nach 16/16, fillText ok.
- V25016: 64x64 und 1024x1024 draw-ok (Pixel 0,0,0,0), 65535x65535 → img-error; fw=64/fh=64 mit
  ox=oy=65535 draw-ok.
- `state_corrupt_v2` exakt reproduziert: idx 4/6/12/17, three-fields-agree, randomisierte Basis.

Einordnung [S]: Die Mutation-Event-Reentrancy ist eine lebende Familie, aber bisher ohne Reclaim- oder
Leak-Signal – sie liefert Reentrancy, keinen Speicherfehler.

## 7. Hypothesen und verworfene Tests [A]

- H1 widerlegt (survived=23 = bitmap:rect).
- H3 inconclusive (`state_corrupt` idx=7, dash write=readback).
- H5 widerlegt (Page-Tod ist nicht typ-diagnostisch).
- Der Page-Death-Wiederholungstest des Pruefers war ungueltig (In-Memory-Cursor) und wurde verworfen –
  er zaehlt weder als Beweis noch als Gegenbeweis.
- V24970 + V24971 negativ.

## 8. GIF-/Image-Overread [S]

- Fazit aus den Frame-Rect-Manipulationen: Der GIF-Decoder auf 14.22 validiert Groessen und clippt Offsets
  korrekt; mit einfachen Frame-Rect-Manipulationen ist kein OOB zu gewinnen.
- Fuer einen echten OOB braeuchte es tieferes Fuzzing (animierte Mehr-Frame-GIFs mit Disposal-Methoden,
  WebP/AVIF-Konstrukte) oder die Original-l1-l3-Proben. **Unbelegt** bleibt, ob einer dieser Wege auf
  14.22 tatsaechlich einen Overread liefert.

## 9. Eigener Stand [M]

- Kein JS-sichtbarer Pointer-Leak: p691 liefert `L1=0x0`, `L2=0x0` (NOLEAK); die v900-v931-Suite fand keinen
  Adress-Leak; v930 erzeugte nur einen Post-Free-Write **ohne** Adresse. Damit sind Addrof, arbRW und
  Kernel-R/W blockiert („die Wand").
- Marker-Artefakt 10518.5 ist auf `base` gefixt, kein Pointer.
- 13.60-Kalibrierung nicht moeglich (kein Dump/Relapse auf beiden Maschinen).
- Kernel-Kette (relapse1422.js, 13 Stages) im Dry-Run: OK=10, DEGRADED=3, FAIL=0; Stage 3 ehrlich BLOCKED;
  Copyout-Audit: AF_ROUTE ist der einzige Kandidat.
- Offen: `attrs=0`-Anomalie bei `multioffset_scan`; Stale-View-Kombination (iframe/Worker-Teardown + gehaltene View);
  AF_ROUTE-Sandbox-Policy aus dem Dump nicht beantwortbar.

## 10. Fazit und naechste Schritte

1. Same-Type-Reclaim bleibt das einzige tragfaehige Primitiv; ohne Pointer-Leak ist die Userland-Kette blockiert.
2. Prioritaet: die `attrs=0`-Anomalie und die Stale-View-Kombination weiter eingrenzen – beide sind eigene, noch offene Messpunkte.
3. Media-Fuzzing nur vertiefen, wenn es konkrete Varianten gibt (Multi-Frame-Disposal, WebP/AVIF) – das GIF-Fazit spricht gegen einfache Frame-Rect-Tricks.
4. 13.60-Kalibrierung bleibt blockiert, bis ein Dump/Relapse auf einer der Maschinen verfuegbar ist.
5. Kernel-Stage AF_ROUTE: Sandbox-Policy am Geraet pruefen, nicht aus dem Dump raten.
