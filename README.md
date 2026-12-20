Copyright KernelKatio

# PS5 14.22 Security Research

Reverse engineering and WebKit exploit research on our own PlayStation 5
(firmware 14.22) - harness, test surfaces, kernel analysis and documentation.

> Own console, own research. No secrets in this repository.

---

## Contents

```
harness/Kerlapse.html     full test harness (single HTML artifact, inline modules)
tests/                    Node tests for the harness modules
docs/                     reports + NEURAL_MAP (running research log)
canaries/CANARIES.md      catalogue of all canary arms
kernel/relapse1422.js     13-stage kernel chain (dry-run, for 14.22)
```

## Environment (PS5 14.22; measured unless marked assumed)

- WebKit UA 605.1.15 (frozen - says nothing about the real engine revision); Safari 17.0 base - **assumed** (harness: "PS5-Annahme"); "616 fork" - unsupported (no measurement)
- **JIT/DFG/FTL off**, no WebAssembly, no SharedArrayBuffer, no WebGL/WebGPU,
  no OffscreenCanvas (typeof/context probes) - ServiceWorker/indexedDB: not probed yet
- Allocator: libpas, `USE_ISO_MALLOC` off, `PAS_ENABLE_ISO` 0 (read from WebKit source/cmake; the shipped binary is not fingerprinted yet - open gap)
- Browser: User-Guide WebKit, driven over a local bridge (registry commands
  as JSON, results as beacons)

## Harness modules (excerpt)

- **PointerProbe** - same-type reclaim measurements on canvas objects
  (transformScan, matrix, ffRun/ffRace, sfRun, xmlRun, gateRun, mabRun, pairScan/pairWatch, dazCheck)
- **OobProbe** - decoder over-read suites (webp, apng, gif, gifsweep, apngv674, v674exact)
  with a hardened pointer filter (OobProbe classes: user, kernel, cell, aligned, raw32; canary codes us/mh/gg/k/gbase/dl/jsc)
- **KLT** - reload-persistent crash triage (last stage survives a page death)
- **KLDIAG / KLSCAN / KLMEM / KLO** - diagnostics queue, seeded bug scanner, memory checks, optimizer
- **KLF** - forensic ring buffer (snapshot/resume/diff, reload-persistent)
- **KLCANARY** (`Registry.kl_canary_*`) - selectable arms, see `canaries/CANARIES.md`

## Tests

```
node tests/check-scripts.js harness/Kerlapse.html
node tests/pprobe-test.js harness/Kerlapse.html
```

Expected: `0 with syntax errors` and `ALL: PASS`.

## Using it on the console

The page is served to the PS5 over a small bridge server on the local network
(PS5 -> User Guide -> our page). Commands reach the page as registry JSON
(`{"fn":"<Registry function>","args":[...]}`) or with the opt-in prefix `eval:<code>`;
results come back as beacons (`navigator.sendBeacon('/send_result', ...)`).

```js
Registry.kl_canary_list()
Registry.kl_canary_arm_name("wb", "weakptr_sweep")
OobProbe.run({ suite: "v674exact" })
```

## Result status

- Canvas-2D UAF triggers live; same-type reclaim is stable (shared state)
- All canary arms run so far: **no JS-visible pointer leak** (ab_vs_webcore not interpretable yet, some arms gate-skip)
- Kernel 14.22 constants mapped from the ELF dumps (see `docs/KERNEL-14.22.md`),
  13-stage chain rebuilt against verified offsets
- Full details in `docs/NEURAL_MAP/NM-Findings.md`

## Provenance

For the core sequence of the harness there is a public reference:
`arw.js` from zecoxao.github.io/motosquid (PS5 14.00, WebKit stage up to
JS arbitrary R/W). Our code is independent; the analysis is in the vault.

## Team

**The Core Dumper** - KernelKatio (Kernelkatio88) with OVERDRIVE (cloudx99) as contributor and Skydoy as research partner.

## Disclaimer

For our own console and our own research only. Everything here is
measurement and analysis code for a device we control.
