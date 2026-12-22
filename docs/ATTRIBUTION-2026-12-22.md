# Attribution & Reproduktion - 22.12.2026

Copyright KernelKatio

Was ist von uns, was ist von BreadJS/elnino, und mit welchen Werten ist es belegbar. Alles ohne Zugangsdaten.

## 0. Kurzfassung

- **Von uns (gemessen)**: WebKit-Quellidentitaet 616.1.27.211.1, CSSFontFace-Layout (192 B), HashTable-/StringImpl-Geometrie, Lebensdauer-/Finalizer-Matrix, der 808-B-Canvas-UAF (ASan-attribuiert + Konsolen-Reclaim), die Prozent-vs-px-Triggeranalyse, ARW-Replikation und Kettenmessung auf 14.22, Guard-Checks (BMP/PNG/WebP), Mutation-Event-Familie.
- **Von BreadJS/elnino (Mechanismus)**: die fontRanges-Reentranz-Idee, der 824-Zeichen-String-Träger, die Stage-1-Scan-Form `{ptr, cap=1, size>0}`, der Forge-Ansatz (FontRanges-Vektor auf eine Zieladresse zeigen lassen) und die m_data-Redirect-Technik mit drei ueberlappenden 16-bit-Range-Writes. Der Code nennt selbst: Seregon, SSN/Jaden Miller, TFujiwara, discodrew, UnknownLabs.
- **Extern behauptet, von uns geprueft**: 192-B-Klasse (war zuerst im ZigZag-14.10-Feldplan), 848->896 (14.23-Doc), FR_V_RVA 0x71a08f0 (von uns WIDERLEGT).

## 1. Eigene Messungen (Konsole 14.22 / offline ASan)

### 1.1 WebKit-Quelle
- `WebKit_1400.zip` von der PS5-OSS-Seite; `Version.xcconfig`: MAJOR 616, MINOR 1, TINY 27, MICRO 211, NANO 1 -> **616.1.27.211.1**.

### 1.2 CSSFontFace-Layout (aus 616.1.27.211.1)
- `CSSFontFace final : RefCounted`, Felder u. a. `WeakHashSet<Client> m_clients;` dann `WeakPtr<FontFace> m_wrapper;`.
- **sizeof = 192 B exakt**: Basis 8 + variant 16 + families 8 + ranges 16 + featureSettings 16 + loadingBehavior/sizeAdjust 8 + sources 16 + clients 16 + wrapper 8 (= 104 = 0x68) + capabilities 18 + Flags/Enums ~7 + Timer 48.
- Schluesselwert: `FontSelectionValue::BackingType = int16_t` -> Range 4 B, optional<Range> 6 B, Capabilities 18 B.
- `WeakPtrImpl` = ThreadSafeRefCounted + `void*` = 16-B-Klasse. `keyCount` bei T-0xC. `StringImpl::tailOffset = 20`.

### 1.3 Lebensdauer und Finalizer
- Document, 20 FontFaces, add/delete/Refs weg, `.loaded` nie angefasst: `t1=20, t2=0` (alle Wrapper bei ~1 s eingesammelt).
- Worker: Arm A (`alive=0` bei t3) ohne `.loaded`; B/C mit loaded bleiben 20 bis t40 -> **loaded-Promise ist der Halter**.
- `w5_finalizer_window` Main-Thread: `t1:a1:f0:c0`, ab `t2:a0:f1:c1` bis t20 -> FR feuert (Main-Thread).
- DOCLIFE2 (FontFace-Wrapper): `a0` bei t2, aber `f0` -> FR feuert fuer DOM-Wrapper NICHT.
- Offline jsc: resolved Promise haelt seinen Wert (`A_held_by_promise=1`), nach Fallenlassen `A_after=0`.

### 1.4 808-B-Canvas-UAF
- Offline ASan (WebKitGTK 2.46.6): heap-use-after-free, READ size 1 in `CanvasRenderingContext::hasActiveInspectorCanvasCallTracer` (CanvasRenderingContext.h:102); Region **808 B**, `IsoHeap<CanvasRenderingContext2D>`, freigegeben ueber `HTMLCanvasElement::createContextBitmapRenderer` (m_context unique_ptr reset) -> `~CanvasRenderingContext2D`.
- Fuenf Arme mit derselben Wurzel: method_uaf, grad_uaf, state_corrupt_v2, header_desync, neighbor_oob (voller Sweep: 95 Arme, 26 Reports, 25 in dieser Gruppe, 1 Sonderfall imagedata_residual).
- Konsole: Reclaim bewiesen - `read=1013` (= Spray #13), `write-hit=13`; zweiter Lauf `read=1007`/hit=7. Doppel-Unref NEGATIV: `innerAlive=0 lw=1007 afterWrite=4242.5 canvas-ok`.

### 1.5 fontRanges
- `m_cache = HashMap<tuple<FontDescriptionKey, FontPaletteValues>, FontRanges>`; Bucket 104 B, Kapazitaet 8 -> 16+8*104 = **848 B** -> Klasse 896.
- Expand-Policy 3/4 Last (kleine Tabellen); alter Puffer wird in `HashTable::expand` sofort per `HashTableMalloc::free` freigegeben (HashTable.h:1306).
- `fontRanges()` early-return bei existierendem Key (Zeile 120-121); UAF-Fenster 117-118 (ranges) ueber 136 (font()) bis 139 (appendFont) / 142 (shrinkToFit).
- Konsole: px-Insert im then-Getter toetet den WebProcess (`ins=1` wie `ins=6`); Prozent-Inserts davor entschaerfen; einzelner 137%-Insert ueberlebt.

### 1.6 ARW und Kette (14.22, Konsolen-Replikation des Henkatio-ARW)
- selfTest: `{"ok":true,"attempts":4,"refCount":4,"length":824,"mData":0x1000071b480,"alloc":0x1000071b480}` (zweimal unabhaengig).
- Kette: `leaked=0x1000710c20` -> `accessor=0x1001174500` -> `vtable=0x82cfc48f0` (endet auf 0x8F0) -> Vtable-Seite lesbar (`c017011b`).
- RVA-Hypothese 0x71a08f0: Read bei `0x825e24000` toetet den Prozess -> **WIDERLEGT**.
- BASECHECK: `{"68":1,"84":0,"92":0}` -> FORGE_BASE 68 empirisch bestaetigt.
- Forge-Konsum: mit distinkten Strings `S2-CONSUMED n=1 i8b4 sz=2 cap=2 buf=0x10010d3c60` (vorher n=0).

### 1.7 Guard-Checks
- BMP: Upstream lehnt `biHeight == INT32_MIN` ab (BMPImageReader.cpp), PS5-1400 negiert nur -> Guard fehlt. Laufzeit auf 14.22 und im ASan-Build: abgelehnt (IMG-ERR), kein OOB.
- PNG/APNG: Caps identisch vorhanden (kein fehlender Guard).
- WebP-Decoder: nur SharedBuffer-API-Drift; `applyPostProcessing`/`frameBufferAtIndex` in beiden Quellen.

### 1.8 Mutation-Event-Familie
- V25008 fires:6, V25009 fires:2, V25010 fires:0 (negativ), V25011 fires:6, V25012 fires:3, V25013 fires:2 - alle ueberlebt.
- normalize() reentrant dupliziert Text ("abcdcdef"); Quelle Node.cpp:682/698/712 haelt alles per RefPtr/Ref -> Logik-Bug, kein UAF.

## 2. Was von BreadJS/elnino stammt

- Mechanismus-Idee: fontRanges-Reentranz als UAF, Bucket-Reclaim, Forge auf FontRanges-Vektor, m_data-Redirect als Read-Primitive.
- Konkrete Formen, die wir uebernommen haben: 824-Zeichen-String-Carrier; Stage-1-Scan `{lo, hi, cap=1, sz>0}`; drei ueberlappende 16-bit-Range-Writes fuer den m_data-Pointer; die Idee, den 8-bit-Flag-Bit beim dritten Write zu erhalten (`(hi & ~7) | 4`).
- Der Code selbst nennt als Grundlage: Seregon, SSN/Jaden Miller, TFujiwara, discodrew, UnknownLabs.

## 3. Was NICHT von BreadJS ist

- Alle 14.22-Layoutzahlen in 1.2 (aus der 616.1.27.211.1-Quelle hergeleitet, nicht aus elnino).
- Die 808-B-UAF-Attribution (1.4), die Lebensdauer-/FR-Matrix (1.3), die Triggeranalyse (1.5), BMP/PNG-WebP-Guard-Checks (1.7), die Mutation-Event-Auswertung (1.8).
- Die Feststellung, dass elninos 14.22-Eintrag ein Platzhalter ist: `offsets/14.22.js` und `14.23.js` sind byte-identisch bis auf den firmware-String; `calibrated:false`; ableitbar aus 14.20.

## 4. Externe Zahlen und ihr Status

| Wert | Quelle | Status bei uns |
|---|---|---|
| CSSFontFace 192 B, +0x58/+0x68 | ZigZag-Feldplan (14.10, extern) | unabhaengig aus 616.1.27.211.1 hergeleitet + Hardware-Dump |
| Bucket 848 -> Klasse 896 | 14.23-Doc (confiacompany/ZigZag-Repo) | durch HashTable-Geometrie bestaetigt |
| FR_V_RVA 0x71a08f0 | Skydoy-Bericht | WIDERLEGT (Basis-Read crasht) |
| SAME-WRAPPER | eigene Messung | false (Alias != Owner) |

## 5. Reproduktion

Alle Arme liegen unter `tasks\skydoy-bridge\` (PC) bzw. im Vault `NEURAL_MAP\`:

- ARW + Kette: `arw-henkatio.js`, `arw-chain.js`, `arw-chain2.js`, `arw-chain3.js`, `arw-deep.js`
- fontRanges-Fenster: `cmd-frs8.js`..`cmd-frs11.js` (Log in `localStorage['frs8-log']` usw.)
- 808-Alias: `console-808-arm.js`, `state-owner2-arm.js`, `state-od3-arm.js`
- State-Alias: `state-statemap-arm.js`, `state-dash-arm.js`
- Ausfuehrung jeweils per Bridge: `eval:<dateiinhalt>`; Ergebnisse ueber `KerlapseDebug.run('<fn>')` oder `localStorage`.
