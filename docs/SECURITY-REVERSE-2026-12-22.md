# Security Reverse 14.22 – Angriffsfläche, Primitive und Befundlage

Stand 2026-12-22, PS5 FW 14.22, WebKit 616.1.27.211 / Branch 7617. Projektziel: belastbarer Stand vor dem 01.01.2027.

## 1. Ziel und Umfang

Reverse Engineering der WebKit-Angriffsfläche auf 14.22: Welche JS-APIs sind erreichbar, welche Speicher-Primitive lassen sich stabil erzeugen, was ist belegt und was ist eine Hypothese? Das Dokument fasst zusammen, es misst nichts neu.

## 2. Methodik und Herkunft

- **Harness** (`harness/Kerlapse.html`): Canary-Module (PointerProbe, OobProbe, KLT, KLF, KLDIAG, KLMEM, KLO, KSCAN, CanvasScanner, ClassScanner) plus Testsuite (`tests/*-test.js`).
- **Agentenkanal**: Ergebnisse der zweiten Maschine werden als Meldung uebernommen; sie sind hier nicht nachgemessen.
- Herkunft jeder Aussage:
  - **[M]** auf unserer Maschine selbst gemessen
  - **[A]** von einem anderen Agenten gemeldet, nicht nachgemessen
  - **[S]** Quellanalyse / Einschaetzung

## 3. Feature-Gate der echten PS5-Route (UA `PlayStation 5/14.22`) [A]

| API | Status |
|---|---|
| WebAssembly, SharedArrayBuffer, OffscreenCanvas, AudioContext | aus |
| WebGL / WebGL2 | aus |
| ImageDecoder, VideoFrame | aus |
| BigInt64Array, Atomics | an |
| FontFace, ReadableStream, structuredClone, WeakRef, FinalizationRegistry | an |
| crossOriginIsolated | false |
| deviceMemory | null |
| performance.memory | aus |

Konsequenz: Keine Wasm-/SAB-Pfade, kein OffscreenCanvas, kein WebGL. Die realistische Fläche sind Canvas2D, DOM, Fonts, Image-Decoder und JSC.

## 4. Speicher-Primitive

| Befund | Wert / Ergebnis | Herkunft |
|---|---|---|
| Stabiles Primitiv | Same-Type-Reclaim, Canvas-2D-Kontext, 768 B, shared (marker=38115, idx=15) | [A] |
| Cross-Type-Reclaim | entfernt / tot (string, imagedata, path2d: Page-Tod oder kein Reclaim) | [M]/[A] |
| Allokator | libpas (bmalloc) | [M] |
| AB-Backing | liegt getrennt im Gigacage/aux – daher ueberleben Spray+attrs, der erste State-Read stirbt | [M] |
| Marker 10518.5 | Artefakt, auf `base` gefixt – kein Pointer | [M] |
| Pointer-Leak aus JS | keiner: p691 `L1=0x0`, `L2=0x0` (NOLEAK); v900-v931 ohne Adress-Leak; v930 nur Post-Free-Write ohne Adresse | [M] |

**Die Wand:** Ohne JS-sichtbaren Pointer-Leak gibt es kein Addrof, kein arbRW und kein Kernel-R/W – unabhängig davon, wie viele UAFs sich noch finden.

## 5. Befundlage (Canaries und Serien) [A]

| Serie | Ergebnis |
|---|---|
| Reclaim-Matrix | 343/384 Zellen; yes=9, crossSize=22, sameTypeHits=0 |
| K6 `method_uaf` | 24/24, survived=1 (H1 widerlegt: survived=23 = bitmap:rect) |
| K7 `ab_class` | 48/48, survived=16, kein Reclaim |
| V25007–V25013 | MutationEvents vorhanden, Reentrancy feuert (splitText, appendData, insertNode, normalize, setAttributeInternal) |
| V25014–V25016 | DOM-Folgen; Canvas-Zustand 16/16; 64x64 und 1024x1024 draw-ok, 65535x65535 img-error |
| V24970 / V24971 | negativ (FontFace-Sweep: hits=0, fontsAfter=0) |
| `state_corrupt_v2` | exakt reproduziert: idx 4/6/12/17, three-fields-agree |
| `fontRanges`-UAF | WebProcess-Tod reproduzierbar (Reentranz, nicht Expand); Reclaim noch nicht erreicht |
| `serializer_reentrancy_uaf` | INTACT, fired=1, marker=0, ptr=0 |

Einordnung: Reentrancy und Zustandskorruption sind real vorhanden, aber bisher ohne Reclaim- oder Leak-Signal. MutationEvents allein liefern keine Speicherfehler.

## 6. Widerlegte Hypothesen und Dead Ends

- **H1** widerlegt (survived=23 = bitmap:rect).
- **H3** inconclusive (`state_corrupt` idx=7, dash write=readback).
- **H5** widerlegt (Page-Tod ist nicht typ-diagnostisch).
- Page-Death-Wiederholungstest mit In-Memory-Cursor war ungueltig – verworfen, zaehlt weder als Beweis noch als Gegenbeweis.
- GIF-Frame-Rect: Decoder validiert Groessen und clippt Offsets; mit einfachen Frame-Rect-Manipulationen kein OOB [S]. Ein echter OOB ueber Mehr-Frame-Disposal oder WebP/AVIF ist **unbelegt**.
- FontFace-Reclaim 14.10 war 100 % zuverlaessig; auf 14.22/14.23 NOLEAK – die Free/Reclaim-Verhalten wurde gepatcht (Meldung, nicht hier gemessen) [A].

## 7. Kernel-Seite [M]

- Kernel-Kette (`relapse1422.js`, 13 Stages) im Dry-Run: OK=10, DEGRADED=3, FAIL=0.
- Stage 3 ehrlich BLOCKED; Copyout-Audit: AF_ROUTE ist der einzige Kandidat.
- Sandbox-Policy fuer AF_ROUTE ist aus dem Dump nicht beantwortbar – am Geraet pruefen, nicht raten.
- Kernel-Anker (Base, sysent, allproc, rootvnode) sind aus dem KD_14.22.elf hergeleitet; Gap #1 (unabhaengige RVA-Quelle) bleibt offen.

## 8. Offene Punkte

1. `attrs=0`-Anomalie bei `multioffset_scan`.
2. Stale-View-Kombination (iframe/Worker-Teardown + gehaltene View).
3. Ob die Prozent-Inserts beim `fontRanges`-UAF den `m_cache` rehashen oder der Reclaim die falsche Klasse trifft (ASan-Build soll es zeigen).
4. 13.60-Kalibrierung blockiert (kein Dump/Relapse auf beiden Maschinen).
5. AF_ROUTE-Sandbox-Policy.

## 9. Fazit

Die 14.22-Angriffsfläche ist eng (kein Wasm, kein WebGL, kein SAB), und das einzige stabile Primitive ist Same-Type-Reclaim. Alle neu gefundenen UAFs und Reentrancy-Signale enden bisher an derselben Wand: kein Pointer-Leak. Der naechste sinnvolle Schritt ist nicht „mehr UAFs“, sondern ein Zustandskanal, der einen Zeiger sichtbar macht – oder ein anderer Weg aus dem WebProcess heraus. Die Media-Decoder-Linie ist mit dem GIF-Fazit schwach; WebP/AVIF bleiben unbelegt.

## 10. Referenzen

- `docs/NEURAL_MAP/NM-Findings.md` (Source of Truth, Vault)
- `docs/NEURAL_MAP/NM-Gaps.md`, `docs/NEURAL_MAP/NM-NextStep.md`
- `docs/Auswertung-2026-12-22.md`, `docs/SKYDOY-UPDATE-2026-12-22.md`
- `docs/Testbericht-2026-12-22.md`
