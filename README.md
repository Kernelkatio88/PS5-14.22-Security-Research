Copyright KernelKatio

# PS5 14.22 Security Research

Reverse-Engineering und WebKit-Exploit-Research auf der eigenen PlayStation 5
(Firmware 14.22) - Harness, Testflaechen, Kernel-Analyse und Dokumentation.

> Eigenes Geraet, eigene Forschung. Keine Secrets in diesem Repo.

---

## Was hier drin ist

```
harness/Kerlapse.html     komplette Test-Harness (ein HTML-Artefakt, inline Module)
tests/                    Node-Tests der Harness-Module
docs/                     Reports + NEURAL_MAP (laufendes Forschungs-Log)
canaries/CANARIES.md      Katalog aller 49 Canary-Arme
kernel/relapse1422.js     13-Stage-Kernel-Kette (dry-run, fuer 14.22)
```

## Umgebung (PS5 14.22, gemessen)

- WebKit 605.1.15 / 616-Fork, Safari-17.0-Basis
- **JIT/DFG/FTL aus**, kein WebAssembly, kein SharedArrayBuffer, kein WebGL/WebGPU,
  kein OffscreenCanvas, kein ServiceWorker/indexedDB
- Allokator: TZone/libpas, `USE_ISO_MALLOC` OFF
- Browser: User-Guide-WebKit, gesteuert ueber eine lokale Bridge (Registry-Kommandos
  als JSON, Ergebnisse als Beacons)

## Harness-Module (Auszug)

- **PointerCls / PointerProbe** - Same-Type-Reclaim-Messungen auf Canvas-Objekten
  (transformScan, matrix, ffRun/ffRace, sfRun, xmlRun, gateRun, mabRun, pairScan/pairWatch, dazCheck)
- **OobProbe** - Decoder-Overread-Suiten (webp, apng, gif, gifsweep, apngv674, v674exact)
  mit gehaertetem Pointer-Filter (user_stack, mmap_heap, gigacage, kernel, GBASE, DL_AREA, JSC)
- **KLT** - reload-persistente Crash-Triage (letzte Stage ueberlebt einen Page-Tod)
- **KLDIAG / KSCAN / KLMEM / KLO** - Diagnose-Queue, seeded Bug-Scanner, Speicher-Checks, Optimizer
- **KLF** - forensischer Ring-Buffer (Snapshot/Resume/Diff, reload-persistent)
- **KL_CANARY** - 49 einzeln selektierbare Arme, siehe `canaries/CANARIES.md`

## Tests

```
node tests/check-scripts.js harness/Kerlapse.html
node tests/pprobe-test.js harness/Kerlapse.html
```

Erwartung: `0 with syntax errors` und `ALL: PASS`.

## Nutzung auf der Konsole

Die Seite wird ueber einen kleinen Bridge-Server im lokalen Netz an die PS5 ausgeliefert
(PS5 -> User Guide -> eigene Seite). Kommandos erreichen die Page als Registry-JSON
(`{"fn":"<Registry-Funktion>","args":[...]}`) oder mit opt-in Prefix `eval:<code>`;
Ergebnisse kommen als Beacons (`navigator.sendBeacon('/send_result', ...)`) zurueck.

```js
Registry.kl_canary_list()                       // alle 49 Arme
Registry.kl_canary_arm_name("wb", "weakptr_sweep")
OobProbe.run({ suite: "v674exact" })
```

## Ergebnis-Stand

- Canvas-2D-UAF triggert live; Same-Type-Reclaim stabil (shared state)
- 49 Canaries gemessen: **kein JS-sichtbarer Pointer-Leak** bisher
- Kernel 14.22 vollstaendig vermessen (siehe `docs/KERNEL-14.22.md`),
  13-Stage-Kette gegen verifizierte Offsets umgebaut
- Alle Details im laufenden Log `docs/NEURAL_MAP/NM-Findings.md`

## Herkunft

Fuer die Kern-Sequenz der Harness gibt es ein oeffentliches Vorbild: `arw.js` aus
zecoxao.github.io/motosquid (PS5 14.00, WebKit-Stufe bis JS arb R/W). Unser Code ist
eigenstaendig, die Analyse dazu steht im Vault.

## Disclaimer

Nur fuer die eigene Konsole und die eigene Forschung. Alles hier ist Mess- und
Analysecode fuer ein selbst kontrolliertes Geraet.
