---
title: Coverage - what we have and what we miss
date: 2026-12-15
tags: [ps5, 14.10, neural-map, coverage, gaps]
status: active
---
# Coverage: what we have and what we miss

The graph is 971 node notes across 20 slice indexes. This note is the honest balance sheet - a "have" is only a "have" at its grade.

## What we have

| Area | Strongest asset | Grade |
|---|---|---|
| Userland WebKit | FontFace primitive chain with a device-confirmed RIP-control point ([[NM-WebKit]]) | PROVEN pieces, no escape |
| Userland heap | Canvas2D same-type alias, bidirectional across 16/16 channels ([[NM-WebKit]]) | PROVEN on 14.10 |
| Allocator | `USE_ISO_MALLOC` off; one proven 192-byte reclaim+leak ([[NM-Heap]]) | PROVEN |
| Kernel leak | RTM_GET `RTA_AUTHOR` 0x1c8 read-only leak with content ([[NM-Kernel]]) | PROVEN (read-only) |
| Kernel base | Guard anchor `__stack_chk_guard`, base candidate `0xffffffff83340000` ([[NM-01-kernel-base]]) | UNPROVEN |
| Libkernel | `T389 = GOT[389] = close` anchor ([[NM-04-libkernel-got]]) | PROVEN |
| JSC | `jR = 0x10001c8230` cross-boot stable ([[NM-JS]]) | PROVEN |
| Map | 971 linked facts with per-node evidence pointers | - |

## What we miss

Each gap: what it is, what would close it.

1. **A 14.10 kernel RVA** - [[NM-01-kernel-base]]. Without an independent 14.10 symbol the base candidate cannot be certified (the canary RVA drifts across firmware: 13.60 `0x391c310` vs 14.22 `0x394C310`). Closes with: one 14.10 kernel image or two independent agreeing RVAs.
2. **A kernel read primitive** - [[NM-03-kernel-rw-plan]]. RTM_GET leaks read-only bytes with no address selectivity. Closes with: a controlled read at two supervisor addresses with independent validation.
3. **Kernel write / kernel R/W** - [[NM-03-kernel-rw-plan]]. NOT PROVEN. Closes with: write+readback+restore at two kernel addresses from the same primitive.
4. **Sandbox escape and full 14.10 jailbreak** - [[NM-20-modules]]. NOT PROVEN.
5. **The map class consumed at +8** - [[NM-08-carrier]]. The family `+8` route is retired for both namable models (vector, packed graph); the real object lives beyond the 192-byte view. Closes with: a retargeted view onto the map itself.
6. **The display 16-byte tuple** - [[NM-15-display]]. Never observed: every read returned `auto`. Closes with: one read that returns a quoted 16-byte string.
7. **AtomString identity vs content** - [[NM-10-stringimpl]]. The unresolved fork the key-reuse plan depends on.
8. **libpas enabled/disabled** - [[NM-11-libpas]]. Sources conflict; the shipped binary has not been fingerprinted.
9. **The OOM** - [[NM-15-display]]. The census is never reached; allocation debt vs heap cap is still undecided (the census-first build is deployed but unrun with data).
10. **WeakPtr layout certainty** - [[NM-17-weakptr]]. `m_ptr` is build-scoped (+0x10 on 14.10, proven only by a crash); `m_backing` has a +0x30 model vs +0x10 live read conflict.
11. **Sigreturn stub identity and register install** - [[NM-05-srop]]. XOM blocks a byte check; install is UNPROVEN.
12. **`m_family` identity** - [[NM-16-family]]. Only "the setter rewrites +0x18" is measured; that it is `CSSFontFace::m_family` is not.
13. ~~**The transform channel**~~ **CLOSED 2026-12-19 (V8591, 14.10):** m11 never returns a pointer-shaped double - the recorded PS5 pointer shape `0x00000010008d8920` reads 0 (flush regime) on ldo/sox/m11/ga/sb and keeps the sentinel on lw/ml; 63 class-field entries x 6 identical runs, 0 partial. The transform channel is a value round-trip for normal doubles, not an address channel.
14. **Packed-path address validation** - [[NM-18-runtime-values]]. 44 `STAGE_ADDRESS_VALIDATION` misses (want=0x1001a2xxxx, nearMap=0:+80).
15. **A firmware build ID in the logs** - [[NM-18-runtime-values]]. Only probe build IDs are recorded, so runs cannot be attributed to a firmware build.

## Rule

A gap closes only with a measurement on our unit. Community material ([[NM-Community]]) never closes a gap by itself.
