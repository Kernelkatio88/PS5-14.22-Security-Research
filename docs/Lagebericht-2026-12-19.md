# Lagebericht PS5 14.22 - 19.12.2026

**Projekt:** WebKit-Userland-Exploit PS5 FW 14.22 (WebKit 7617 / Safari-17.0-Basis, kein Jailbreak)
**Zeitfenster:** vor dem 01.01.2027 (Jordy-Release-Termin)
**Auftraggeber/Koordination:** Piere (KERNELKATIO)

---

## 1. Kurzlage

Das Fundament steht: Der Canvas-2D-UAF (CVE-2026-43720-Familie) triggert live auf 14.22, Same-Type-Reclaim ist stabil und doppelt verankert messbar. Ein JS-sichtbarer Adress-Leak wurde aber noch NICHT erreicht - das ist (wie bei allen Forschern dieser Generation) der universelle Blocker.

Kernel-Seite ist vollständig vermessen und die 13-Stage-Kette auf verifizierte 14.22-Bytes umgebaut (Dry-Run grün). Hypervisor analysiert. Die Konsole ist als Diagnose-Plattform voll ausgerüstet (Triage, Diagnose-Queue, Bugscanner, Canary-Suite, Speicher-Auge) und über die Bridge vom Agenten steuerbar.

## 2. Umgebung (gemessen)

| Fakt | Wert |
|---|---|
| WebKit | 7617-Ära, AppleWebKit/605.1.15, Safari/17.0 |
| JIT / DFG / FTL | AUS (OptionsPlayStation.cmake) |
| WebAssembly / SAB / OffscreenCanvas / WebGL | nicht vorhanden |
| Allokator | TZone/libpas, USE_ISO_MALLOC OFF; zero-at-free nur auf den getesteten Kanaelen belegt (allokatorweit nicht bewiesen, Report-19 §4) |
| Fonts | faktisch EINE Font - alle measureText-Breiten identisch; local() funktioniert für echte Familien (Arial/SST/serif), Generics werden abgelehnt |
| performance.memory | existiert nicht (WebKit) |

## 3. WebKit-Leak-Jagd - Stand

**Bestätigt:**
- Canvas-UAF via getContext-Reentranz (bitmaprenderer + alpha/desynchronized-Getter)
- Same-Type-Reclaim (Canvas2D-Spray): Alias liest Marker über lineWidth, DOMMatrix-transform (f64-exakt), lineDash; shared State; Feld-Matrix ohne Überlappungen
- `sameCanvas = TRUE`: der freigegebene Slot ist der Context selbst (ctx-level) - gemessen: idx=5/24, sameVictim=false (Konsolen-Log)

**Geschlossen (mit Messung):**
| Linie | Resultat |
|---|---|
| Cross-Type-Reclaim (NodeList, nlSize 4/96, ImageBitmapRenderingContext) | jeder Fremd-Member-Read tötet die Page; A/B/C = kein Reclaim; x2: Kontrolle survived, Fremdarm DIED nach Spray |
| FontFace-Wrapper / ffRace / ffZigzag | Wrapper hält CSSFontFace stark; then-Getter feuert nicht synchron (fired/runs = 0) |
| CSSSegmentedFontFace Rehash | kein synchroner Rehash - nicht triggerbar |
| XMLDocumentParser-Span | Kontrolle ohne Detach intakt; mit Detach 3/3 Tod; noAttr-Kontrolle stirbt auch -> Crash ist der Resume, nicht der Span-Read |
| ReadableStream tee | Type Confusion bestätigt (poisoned iterator akzeptiert), aber getReader/cancel/pipeTo/pipeThrough werfen nur TypeError |
| OOB-Decoder (GIF/APNG/WebP/AVIF) | negativ bzw. nicht dekodierbar |
| 262616-Array-Pfad | Länge bis 2^32-1 klont sauber; Index 0xFFFFFFFD: TypeError nach 84s; 0xFFFFFFFC/0xFFFFFFFE: Page-Tod; Marker 0/64 unverändert - kein Leak |
| RAB/structuredClone, Custom Elements, SMIL, CSS-Transition, MediaSource, createImageBitmap, adoptedStyleSheets | alle sauber/survived |

**Worker-Containment (neu, in Arbeit):**
- Harmloser Clone im Worker: ok (Worker funktionieren)
- Gefährlicher Clone (0xFFFFFFFE) im Worker: Worker kommt nicht zurück, Page überlebt -> Worker als Sandbox für riskante Messungen nutzbar
- 0xFFFFFFFD im Worker: Lauf läuft gerade (Erwartung: TypeError sauber zurück)

## 4. Kernel (14.22)

- Base `0xffffffff80210000`; Segmente R-X 0xce0000 / R-- 0xda5000 / RW- filesz 0x12dcc28 memsz 0x23dd040
- sysent `0xffffffff810aa950` (stride 48, 735 Einträge), allproc `0xffffffff837c9ea0` (70 XRefs), zombproc `0xffffffff837c9e28`, rootvnode `0xffffffff8404b510`, prison0 `0xffffffff82e36fe0`, allprison_lock `0xffffffff83fd6b70`
- security_flags `0xffffffff81c94064`: R-- Segment, 224 Referenzen, 0 Writes -> als Patch-Ziel unbrauchbar
- proc: p_pid 0xbc, p_ucred 0x40, p_fd 0x48, p_aioInfo 0xc48, p_dynlib 0x3e8; td_ucred 0x140
- ucred (0x168): uid 4, ruid 8, svuid 0xc, ngroups 0x10, rgid 0x14, svgid 0x18, prison 0x30, authId 0x58, caps 0x60, groups 0x118, cap 0x120, inline 0x124
- pipe: count 0, in 4, out 8, size 0xc, buffer 0x10, pair 0xe8
- **13.60 -> 14.22 Delta = 0** in allen geprüften Strukturen (13.60 nur Referenz, nie Beweis)
- Kette: Stage 10 ucred-only (security_flags unberührt), beide Cred-Pfade, AIO-idTable korrigiert; Dry-Run `done=true, 13 Stages, OK=10, DEGRADED=3, FAIL=0`

## 5. Hypervisor

- VMMCALL-Dispatcher `0x45dd0`, Tabelle `0x4f20c`, Codes 0x04-0x2e (43 Ziele), Mapping-Handler `0xa050` mappt Gast-Adressen ungeprüft identisch in die NPT
- Ausnutzbarkeit hängt an der VMMCALL-Freigabe im VMCB - nicht im Dump enthalten

## 6. Harness (Kerlapse) - Fähigkeiten

- **Proben:** sfRun, xmlRun, gateRun, mabRun, ffZigzag, ffRace, transformScan, matrix, pairScan/pairWatch, dazCheck, Sprays canvas/nodelist(nlSize)/bitmapctx
- **Triage (KLT):** klassifiziert beim nächsten Load DIED/HANG + letzte Stage + Build-Tag; beacons `[KLT] boot/begin/stage/end`
- **KLDIAG:** persistente Diagnose-Queue, setzt nach Crash automatisch fort
- **KLSCAN:** Bugscanner mit Spec-Invarianten, seeded, crash-resumierbar (2500 Iterationen, 0 Anomalien auf der PS5)
- **KLMEM v2:** eigene Byte-Buchführung, reload-feste Checkpoints, Headroom-Probe (max 64MB einzeln, 127MB gesamt), Klassen-Probe (allokiert pro Klasse bis maxEach; Klassen-Zuordnung erst am Fehlerpunkt unterscheidbar - Report-20 §7: unentschieden)
- **KL_CANARY:** 7 Arme (262616, 263794, 42950, 23213, smil, css-transition, rab-transfer) - alle survived außer 262616 (TypeError)
- **KLFORENSIC (KLF):** implementiert: Event-Ring, Stage-Ledger, Resume-Snapshots, Hex/Marker-Scan, Diff-Engine, Registry-Befehle (klf-test.js: 15 Checks grün)
- Alle lokalen Suiten grün (59 Script-Blöcke, pprobe/klt/kldiag/kscan/klmem/klf).

## 7. Infrastruktur

- `files.scopeps.online` (Tunnel -> 127.0.0.1:8087): Datei-Downloads, Inline-HTML (`/k/<bridge-token>/Kerlapse.html`), Bridge-Endpunkte `/agent_command`, `/get_command`, `/send_result`, `/get_result`, `/agent_ready`, `/status`
- C2 (iSH auf iPhone) gefixt: UA-Header (Cloudflare 403), accept-Loop statt serve_forever, Watchdog als Tick - iSH killt bei SIGSYS u.a. Event.wait im Main-Thread und einen zweiten schlafenden Thread
- Downloads: C2.py, C2_min.py, ish-diag.py, Report-2026-12-19.md

## 8. Öffentliche Recherche

- **14.10:** kein bestätigter arbitrary R/W; getippter Canvas-R/W ohne Leak, FontFace-Kette (14.20+ gepatcht), GPU-PTE-Pfad ungelaufen; übertragbar ist nur die Basis
- **qwecvw/ps5-unix (14.23):** Canvas-UAF bestätigt, kein Heap-Leak; alle Forscher 14.20+ am Info-Leak blockiert; ZigZag-then-Getter-Technik (unser ffZigzag: fired=0 auf 14.22)
- **Skydoy rev007:** bmalloc/libpas = Userspace-Frage (Kernel-ELF enthält keine Allokator-Strings); V16024-Anomalie auf 14.22 bestätigt (detached Digest = SHA-256(leer)); Kernel-Adressen 14.22-konsistent (sysent[601] -> Thunk -> sys_mdbg_service exakt)

## 9. Risiken / Blocker

1. **Kein Adress-Leak** - blockiert die gesamte Kette (wie bei allen anderen Forschern)
2. Cross-Type-Reclaim auf 14.22 nicht beobachtbar - Context-level-Reads sterben
3. OOM-Grenzen im WebProcess (riesige sparse Index-Clones, wiederholte UAFs)
4. Zeitfenster bis 01.01.2027

## 10. Nächste Schritte (priorisiert)

1. Worker-Sandbox-Befunde abschließen (WK3) und für Grenzwert-Messungen nutzen
2. KLF-Forensik-Bericht von Agent 2 abholen, lokal testen
3. Runde 10: Parameter-/Memory-Optimizer auf KLF-Basis (Safe-Bounds-Learner mit Bisection, Budget-Manager, Scoring, Resume-State)
4. gateRun/mabRun/sfRun/xmlRun auf der Konsole erneut mit Voll-Telemetrie fahren
5. Boundary-Bisection für structuredClone (Worker-isoliert, Parity-Regel)
6. Vault und Test-History durchgehend aktuell halten
