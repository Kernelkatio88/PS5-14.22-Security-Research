---
title: Next step - kernel same-boot cross-check
date: 2026-12-15
tags: [ps5, 14.10, decision, next-step]
status: decided
---
# Next step: kernel same-boot cross-check

Team study of the whole vault (2026-12-15) produced four area proposals. The winner:

## The step

One console boot that runs the **fault-oracle span sweep** and the **RTM_GET leak** in the same session, then:
- checks `guard ∈ [S, E]` (the leaked `__stack_chk_guard` must sit inside the oracle's span),
- measures `guard − S` and compares it with the 13.60 anchor (`0x391c310`) and the 14.22 anchor (`0x394C310`),
- repeats on a second boot.

Needs: a combined probe change (both measurements in one run) and 1-2 manual boots.

## Why it wins

- It attacks the #1 shared blocker - a 14.10 kernel RVA - with only already-PROVEN components ([[NM-01-kernel-base]] leak, fault oracle slides).
- One boot either certifies or retires the `0xffffffff83340000` base candidate, and it measures the real 14.10 guard RVA (the 13.60→14.22 drift is `0x30000`, so a single anchor is not trustworthy).
- Cheapest decisive yes/no available: no new primitive, no new object, no shape guessing.

## Ranked after it

2. **Marker-RIP install oracle** ([[NM-05-srop]]) - 156c frame at `GO+0x40` via T374, `mc_rax=20` (getpid), `mc_rip=T389+0x08`, `mc_rsp=RFSP+0x600` = `0xDEAD0001`: proves register install or falsifies the dispatch path. ~30 lines + 1 boot; GO instability is the risk.
3. **Transform/DAZ class ladder** ([[NM-12-canvas-alias]]) - normal/subnormal/pointer doubles through lineWidth/globalAlpha/transform read back via both alias handles: decides gap 13 (community transform R/W). Cheap, but needs a boot where the alias reproduces.
4. **Hash-exact key drive** ([[NM-08-carrier]]) - port WTF's StringHasher offline, plant the true family hash at B+16: decides the `+8` map walk. Lowest value - the family route has been retired twice.

## What it does NOT prove

Not kernel R/W, not a sandbox escape, not a jailbreak. A base candidate is not a base; only a second independent 14.10 RVA certifies it.

## Housekeeping

The claims audit found 5 overgraded entries (3 hard conflicts: `mcontext=GO+0x40`, jR, T389=close; 2 overstatements: GOT[415]=sigreturn, "self-validates the anchor"). Fix at their slice notes.
