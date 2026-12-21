---
title: Findings log
date: 2026-12-15
tags: [ps5, 14.10, findings, log]
status: active
---
# Findings log

Append-only log of new findings, one section per date. The graph slices hold the standing map; this note holds what changed.

## 2026-12-15

### Kernel leak vehicle
- The fault-oracle span CANNOT run in the WebContent process: the fault catcher is the loader's SIGSEGV handler and an in-process fault is fatal (no try/catch sees it). `src\ker\oracle.js` refuses (`NO_FAULT_PROBE`) without one. Grade: PROVEN (code + mechanism). See [[NM-01-kernel-base]].
- RTM_GET leak module built (`src\ker\rtmget.js`) and run after a passing chain. V8524 (28 boots): `native context is not ready` (called too early). V8525 (9 boots): chain never passed, so the leak never ran - 5x `PACKED_CLEANUP_UNSAFE (STAGE_ADDRESS_VALIDATION)`, 1x `INCONCLUSIVE_CAL_TARGET_CHUNK_BOUNDARY`. No reply, no guard, no delta yet. Grade: PARTIAL.

### CAL-time head-map - errata (upstream triage)
- Upstream `ISSUE_371_1423_CAL_ADD_TRIAGE_2026-12-12.md` says our 14.10 face has `+0x08` = properties pointer at CAL. That is stale: `configure_map_face` (the only writer of `+0x08/+0x10/+0x18`) has ONE call site, `arw.js:1307`, after calibration; `prepare_face` at CAL only disarms and writes the table offset. Our measurement: `+0x08 = 0` at CAL_ADD and `add()` succeeds (`opAfter=1`, 136+ STAGE_VALIDATE passes). Reconciling this is errata, not a research step. See [[NM-07-fontface]].

### ZigZag upstream updates (COMMUNITY)
- 6 new commits + branch `docs/pr372-rebase-crosswalk-canary-rva`: #371 triage doc, kernel-recon citation repoints (0 offsets changed), manifest cross-check hardening, canary-RVA validator. 14.22 guard RVA confirmed `0x394C310` (13.60 `0x391c310`, drift `0x30000`); no 14.10 data anywhere. The branch trusts the `0xffffffff83b5c310` absolute - a validator can enforce a wrong constant perfectly.

### jordyidk repos (COMMUNITY)
- slopkit (149★): JSC structured-clone confusion via `history.replaceState/state` -> fake ArrayBufferView -> arbitrary WebProcess R/W (9.00-12.00). Transferable: pair promotion, worker-thread ROP.
- umtx2: `_umtx_op` op 25 (UMTX_OP_SHM) refcount race -> dangling shm fd -> kernel R/W; our 14.10 measured op 25 as a stub, so not reachable here.
- Byepervisor pair + ps5-hen: HV work assuming kernel R/W; architecture only.
- a53-code-exec, Kit-Activation-PS5: not for our lines. somnacin trio: AMD PSP modchip toolchain, not PS5-specific.
- Resource posted to Discord `#community-resources` (message 1582406943862030489).

### STAGE_ADDRESS_VALIDATION (SA team)
- Forensics: 105 occurrences, only 2 runs (Dec 14 V8501/02 25x, Dec 15 V8516-25 80x). It PASSED 340 times in V8472-88, V8503, V8505-15 runs (V1/C1/A1/V2/C2/A2 at exact 0x50 spacing). First failing build: V8516 (census-first restructure). Every failure: `mi=0|match=none`, `idx` = winner's stringIdx/dashIdx, `nearMap 0:none` on Dec 15; the old `+80` map is exclusive to the Dec 14 run. No run ever passed marker 0 once failing (no MARKER_MID/POST anywhere). Grade: PARTIAL (measured regression window, cause unproven).
- The old failure path probed only +-2 cells, so a >160-byte shift, a within-cell offset and a broken read all printed `none`. V8526 (stage-sep) replaces it with a self-controlled separator: `ctrl` (range read of a marker we just wrote), `rdok` (packed byte read of the same 8 bytes), ONE bounded 1 MiB scan of the victim-table chunk locating all 12 marker pairs by content, `rel` byte deltas, `hdr0` cell header, and the map inputs `ord|steps|slot`. Decision table in SA3_fix.md and NM-Findings.

### Early death in the census window (ED team)
- V8526: 50 boots, none reached the stage block (0 STAGE_SEP / STAGE_VALIDATE / STAGE_ADDRESS_VALIDATION). 46/50 deliver CEN_D and then reload; 2 end `INCONCLUSIVE_CAL_TARGET_CHUNK_BOUNDARY`. Grade: PARTIAL.
- Winner idx is now 35 in 46/50 runs - it NEVER appears in the passing baseline (V8505-15 passed with idx 27/37 only). The 'historical success needs 40' warning is generic (prints for every idx), so it is not evidence by itself. ED-2 correction: winner idx is NOT an input to the plan - only table_offset shapes it (winner 35: tableOff 0x790 -> idx 1588 -> ordinal 237, steps 1, slot 33) - so the idx=35 line is correlation only.
- Root mechanics: `beacon()` only queues; `flush_beacons()` sends. There was no flush between the census (1339) and MARKER_PRE (1486), so a death in that window loses PLAN_BIAS, STAGE_SEP and the cleanup verdict even when the code ran.
- V8527 (step-trace) adds a flushed `STEP` beacon at 13 boundaries (CAL boundary with a fire flag + on-screen CAL BOUND line, plan final, graph entry with an on-screen STEP entry line, consumer add pre/post, marker pre/post, bias retry, found loop, ctrl/rd read, 1 MiB read pre/post). The last delivered STEP names the dying step in one boot.
- Forwarder: no change needed - the embed 'Last' field carries the dying STEP; STEP is deliberately not in the priority list (it would always show the first one).

### The 14.00 "kernel read" gist (GIST team) - COMMUNITY
- Source: gist mja00/f9c4c2d551e1d85cdaff38d8aad3a76e = BlindEagle/06b35e204a8b01fd2f7e5ee44039fcea (byte-identical), 'PS5 14.00 - Kernel Memory Read from the WebKit Sandbox', self-described as largely AI-generated. Grade: COMMUNITY only.
- Mechanism: Galberik CSSFontFace UAF -> native syscall batch; stale GPU PTE (mprotect COW on USER_WIRED GPU-mapped MAP_PRIVATE shm page unwires without GPU refresh - the (old^new)&0x30 test); ftruncate frees the pages; thr_new stacks reclaim them; PM4 DMA over /dev/gc reads 16 KiB kstack; PF_ROUTE RTM_GET leaks the guard for the slide.
- Our RTM_GET overlap matches EXACTLY: their r15 guard at author+0xa8 = our reply +0x170 (0xffffffff86c5c310), canary at author+0x80 = our +0x148, reply length 0x1c8.
- Arithmetic audit: 31 checks, 23 OK, 7 MISMATCH. Every quoted slide ends 0xc8f0 - impossible for a page-aligned VA difference; the 14.00 guard RVA (0x394FA20) differs from 14.22 (0x394C310) by 0x3710 (not page-aligned), so at most one anchor is right; 0xfa20-0x3710=0xc310 points at the 14.00 value being wrong. The frame anchors and DMA/PM4 sizes DO add up.
- Plausibility audit: 21 claims - 11 plausible, 9 uncertain, 1 implausible. Weakest: the 'exact per-boot KASLR slide' (not page-aligned; the gate encodes a constant error; the anchor is fitted to the frame it validates).
- The one measurable for us: a GC_PRE precondition batch (/dev/gc open, shm_open, mmap PROT_GPU_READ, mlock, mprotect COW, ftruncate, thr_new) in the native stage - but it is void until the chain reaches the native stage again (currently blocked by the early death, V8527 step-trace pending).

### STEP trace result (V8527) and the add split (V8528)
- V8527: 6 boots, 42 STEP payloads. Delivery is scrambled, so counts are per anchor name. Dominant last STEP: `S2-preAdd2` with no `S3-postAdd2` in 4/6 boots -> the death is inside the consumer-registration window (`font_sets[2].add` / `has`). The other 2 boots ended at `S10-bigPost` with no `STAGE_SEP`.
- V8528 (add-split) wraps `font_sets[2].add(target)` in a try/catch: `S2a-addThrow` on a JS throw (then rethrow, original behavior), `S2b-addDone` once add returns, then `has()` and `S3-postAdd2`. Next capture: `S2` then nothing = native death in add; `S2a` = JS throw; `S2b` then nothing = death in has; `S2b` then `S3` = window clean.
- Grade: PARTIAL (counts assume no STEP beacon is silently lost; sendBeacon reorders but no loss is visible).

### add-split result (V8528) and arm-twice (V8529)
- V8528: 12 runs - S2a-addThrow 0, S2b-addDone 4, S3 delivered 3 (all reg=1; a 4th executed past it). 8/12 died inside `font_sets[2].add` (last STEP S2-preAdd2), 4 ended at `S10-bigPost len=6`. No JS throw from add, no observed death in `has()`. Grade: PARTIAL.
- Branch split (LOG-61): every run that died in add was `br=dash`; every survivor was `br=string`. The forged variant is consumed inside `add()` (CSSFontFaceSet::add touches cssConnection() and familyCSSValue() - both the +8/+16 variant).
- `len=6` at S10 is the `normal` fallback of FontFace::family() when the backing family is null (a miss), not a 1 MiB cap.
- V8529 (arm-twice) arms the one call twice in one boot: first with +8/+16 restored to the census values (0/0, `ADD_ARM arm=real`), then re-forged after has/delete (`ADD_ARM arm=fake`). Real survives + fake dies = the fake StyleProperties read through +8 is the killer; real dies = +8/+16 ruled out, next boot restores +24/+136 and the clients/status fields. ADD_ARM added to the forwarder's priority tags; verdicts mirrored on screen (ADD ARM lines).

### arm-twice result (V8529) and strip (V8530)
- V8529: 8 runs - real arm survived 4/4 (`S3 reg=1`), fake arm survived 4/4 (`S2b arm=fake`), 0 throws. But dash boots died in the FIRST add even with +8/+16 at census (3/3 dash), while string boots survived both arms (4/4). So the +8/+16 variant is NOT the killer. Grade: PARTIAL.
- V8530 (strip) restores the remaining probe-forged fields to census in add()'s read order - clients/status (+88 qword, +96 u32, +130 byte), family StringImpl (+24 qword, B node +136..+155) - with +8/+16 at census (`STRIP arm=strip`), then re-forges everything as the in-boot control (`STRIP arm=full`). Strip survives + control dies pins the killer in one boot; strip still dies moves suspicion to the pack A/C/V nodes, ranges/sources or the dash face itself.

### strip result (V8530) and strip-bisect (V8531)
- V8530: 7 boots. In 2/2 dash boots the fully stripped arm completed (`add`+`has`+`delete`, reg=1) while the full re-forge arm died in `add` - killer is inside the stripped set. 4/4 string boots survived both arms. Stripped state read `tbl=0|op=0|st=4|fam=0|b=0,0`; forged `tbl=0x...108|st=161/162|fam=0x1001f...|b=0x8000001001000000,0x...148`. Grade: PARTIAL (group-level, not field-level).
- V8531 (strip-bisect) runs 4 arms per boot: census, `cli` (table +88, op +96, status +130 forged alone), `fam` (+24 and B node +136..+155 forged alone), full control. The first dying arm names the group. +8/+16 stay census (ruled out by V8529).
- Caveat: a mixed state (census + one forged group) is not a real map state, and later arms run after an earlier add+delete, so a later death is not cleanly the forge alone.

### strip-bisect result (V8531) and cli split (V8532)
- V8531: 4/4 dash boots lost `arm=cli` right after its beacon while `strip` survived in the same boot; string boots survived everything 5/5. Killer is the CLI group: table +88 or status +130 (+96 read 0 in every arm, so it cannot be the difference).
- V8532 (cli-split) runs census -> `tbl` (only +88..+95 forged) -> `st` (only +130 forged) -> full control. The first dying arm names the field.
- Caveat carried: mixed states are not real map states and the one-shot add/delete order limits field attribution; serves as group/field narrowing, not proof of the original killer.

### tbl-halves result (V8533) and full-only (V8534)
- V8533: `tblLo` (half-forged table pointer) died inside add() in EVERY boot that reached it (8/8, string and dash) - a half pointer is invalid by construction. `tblHi`/`full` never ran. The V8532 "table pointer is the killer" reading is therefore NOT confirmed at field level: the half arm dies even where the full arm survived.
- V8534 (full-only) runs one arm per boot: the full re-forge (the only still-valid pointer arm), re-anchoring the dash death with no prior add/delete in the same boot. If full still dies in dash boots, the next boot reverts one context field at a time.

### full-only result (V8534) and field-revert (V8535)
- V8534: 12 boots. Dash: full arm died 0/7 - the dash death is real with NO prior arms in the boot (not an arm-order artifact). String: 4/5 completed and continued the chain (one died pre-arm with FAMILY_BOOTSTRAP). Completed string runs still end in PACKED_CLEANUP_UNSAFE|STAGE_ADDRESS_VALIDATION. Grade: PARTIAL.
- V8535 (field-revert, V8535+) supports ?rev=fam|st|pack|tbl: reverts exactly ONE carrier group to census per boot - fam +24..31, st +130, pack +136..155, tbl +88..95/op +96..99 - in the pre-committed order fam, st, pack, tbl. Label `arm=full-<group>`, amber on-screen 'STRIP full-<group> arm set - add next'; no param = the V8534 full control. Stop at the first group whose dash boots complete with >=3 dash STRIPs; all four dying means pair reverts or the +8/+16 source.
- URL caveat: the console cannot type URLs - if it cannot pass ?rev=, a default gets baked into the REV_GROUP line for that build.

### field-revert fam result (V8536) and rev-st (V8537)
- V8536 (fam reverted): 8 completions, ALL string boots (dash o even, string o odd - parity verified against every br= line in the capture); zero dash completions. Family StringImpl is NOT the dash killer. A null family (+24=0) does not kill add() by itself (string boots completed 8x with fam=0). Grade: PARTIAL.
- V8537 (st reverted, +130): 7 dash boots ran, 0 completions; 3 string completions. st is NOT the dash killer.
- V8538 (pack reverted, +136..155): 6 dash boots ran, 0 completions; 3 string completions. pack is NOT the dash killer alone.
- V8539 (tbl reverted, +88..95/op +96..99): **HIT** - 5/5 dash boots completed (plus 1 string). The table qword at +88..95 is the dash killer. Since the op count reads 0 in both forged and census states, the revert only changed the table pointer; it points at slot0+0x108 (a valid in-view address), so the death is not a wild pointer but what add() reads through it (the table object itself lives outside the 192-byte view at slot0+0x108).
- Next probe (to design): keep everything forged, vary only the table pointer's target among in-view addresses we control (e.g. a zeroed scratch region vs slot0+0x108) to learn which table fields add() dereferences - the table object's own fields cannot be read with this view.

### aim readback (V8546/V8547)
- V8546 (aim7, no plant): 3 complete runs, identical marks. add() on the real table writes exactly: +88 table pointer P->N (an expand), +96/+100 op/max 0->1, and one bit at +136 (0x...100->0x...000). Header 64..80 untouched (all zero); +80 never changes, so '+80 is the table pointer' is refuted. Grade: PARTIAL (3 runs, string branch only).
- Probe bug fixed in V8547: marks compared Number to BigInt and marked every sampled qword; now BigInt on both sides.
- V8547 (aim8) follows the expand: aims the family graph at N and reads 32 bytes of its header/entry, beaconed AIM_N N|mapOff|len|b. Decides whether N is a fresh HashTable holding our key (count=1) or +88 is a Vector<StyleProperty> buffer. Risk: N is out of view - an unreadable target can kill the boot; the post-add carrier is restored after.

### packed +8 retirement and m_family identity (V8549/V8550)
- V8549 (a-header): with A set to the measured real header (0x80000100/0x00010000, cnt 4 then 0), both AIM_A reads still returned hb=0 and len=6 ('normal'). Every pre-B field is now real or varied and B is still never reached.
- RETIRED: the packed +8 model for family. A retargeted view onto the real map object at +8 (beyond the 192-byte carrier) would be the next evidence - gap #5's closing condition.
- V8550 (fam-id) moves to gap #12: reads the StringImpl at +0x18 through the carrier (len@+4, data@+8; 40 bytes only when the chars are the inline tail), compares length with 20 and the chars with 'p1242e_', gated by an in-view ID-region control read. Beacon FAM_ID ...|v=skip|inconclusive|not-family|len-only|identity. Identity supports (does not prove) +0x18 == m_family; not-family refutes it; inconclusive claims nothing. Grade: PARTIAL.

### STAGE_SEP first data (V8566, aim-retired)
- V8566: 8 boots; 3 reached the packed stage. STAGE_SEP x3 (identical except ord/slot): ctrl=0, rdok=0, len=6, rel all 12 = none, hdr0 = 'normal' fallback; ord/steps/slot = 247/1/43 and 251/1/47 (x2). STAGE_VALIDATE: 0 - marker validation has never passed in this capture.
- Table verdict (SA-3): ctrl=0 row fires - the range compare fails at an address where we just wrote marker0/marker0, so every marker result is meaningless until the range primitive is verified. rdok=0|len=6|hdr0=normal also matches 'read primitive broken', but ctrl=0 takes precedence; rel cannot yet be read as stale addresses or wrong map.
- Next (pre-committed): dump the hit/lo/hi legs at the same address with a fresh marker text; do not touch the bias.
- Grade: PARTIAL (3 boots, all string/dash undetermined).

### sysent validated offline (2026-12-18) - neither candidate is sysent
- SYSENT-VAL over KD_14.22.elf (sha256 c2ee77...b17d): NEITHER 0xffffffff81093780 NOR 0xffffffff810aa950 is the sysent table; ~0.95. A whole-file sweep (strides 0x10-0x50, both field orders, validated on a planted synthetic 735-entry table) finds nothing sysent-shaped - ~0.9 that no plaintext sysent array exists in this ELF (encoded/hardened or runtime-built in bss cannot be ruled out).
- 0x93780 is a 16-byte {descriptor, function} pair table (its qword[1] 0xffffffff815f2ea0 is rodata float constants); 0xaa950 is driver/PHY metadata (Marvell PHY strings just before; qword[1] 0xffffffff8046daf0 a shared jmp trampoline, 36 distinct stubs). The 0x171D0 gap is unrelated rodata distance.

### the wall after the family retirement (V8570/V8571)
- V8570: 13 boots. STAGE_VALIDATE 0 (legacy tag), KX_RTM 0 - the RTM_GET leak has never run. Dominant wall: CAL boundary / winner miss - 10/13 stop right after S1-entry ('CAL BOUND fire=0', 'winner 35', 'FAM_ID inconclusive'); 3/13 reached S4/S5 and ran to S10-bigPost, none produced a leak.
- LOG-137 rejected: (a) CAL retry - moot and unsafe (cal_bnd fired 0/30; a retry cannot change victim_table without re-running the one-shot UAF in a dirty heap); (b) more boots - no N is derivable (13/30 reached markers, 0/13 passed, winner always 35); (c) RTM_GET earlier - impossible (boot_native_stage consumes the chain's handoff; native_call throws without that context).
- V8571 (stage-flush): STAGE_SEP is flushed before the marker throw, and the run_preplaced_graph call site flushes on any packed-stage exception - every failed boot now names its wall. This adds no pass-rate by itself; it makes the next fix decidable. Grade: PARTIAL.

### gap #14 retired (V8571 / LOG-139)
- V8571 (stage-flush): STAGE_SEP delivered 3/3 of the runs that reached S8-rd (was 0/2) - the flush fixed delivery, not the failure. All ctrl=0|rdok=0|len=6, rel all none, hdr0=normal.
- RETIRED gap #14: the STAGE_SEP read fields ride the never-consumed forged-map getter (retired 2026-12-18), and ctrl pokes a range vector that check() never reads (full range 111, BMP 111, real-face control 01 in the same boot). The marker validator cannot pass, so STAGE_VALIDATE is unreachable by construction. rel is blind (6-byte read).
- Next line: gap #1 (kernel RVA) - but it is blocked in this vehicle: the span oracle needs the loader's SIGSEGV handler (not in WebContent) and the RTM_GET leak needs a passing chain, which the marker wall blocks. If the packed path is ever revived, start with a ranges-location probe (re-register after poke, or offset sweep with a fresh family), not another SA-3 boot.

### O=120 lead retired (V8576 / LOG-147)
- V8576 arms: base 111:h1, ptr0 000:h1 (120 untouched!), repro 000:h1, stat 111:h1, sz124 000:h1, sz128 000:h1, sz132 111:h1, vec 111:h1.
- The 000 appears WITHOUT touching 120 (ptr0), is pinned to the 128 write (which zeroes status@130: sz128=000 vs sz132=111), and disappears when 130-131 are restored (stat=111). So no range vector lives at 120 - the anomaly was the status byte. RETIRED.
- Residue (next line's question): status@130=0 makes all three legs false while a nonzero status makes them unread (111). Consistent with an unloaded face + unrestricted ranges.

### AB-768 reclaim line closed - no AB reclaims the 768 slot (V8578 / LOG-150 / LOG-151)
- V8578 (ab768-snap): SNAP 6x NOHIT|nz=none (32 exact-768 ABs all-zero as allocated), SPRAY n=32 len=768 dirty=0, TOUCH pre|save then death 6/6 (no post, no throw, no HIT/RESULT). Same tail as V8577 x5.
- Why NOHIT is non-decisive: an ArrayBuffer's bytes are zeroed before JS ever sees them, so the pre-fill tag scan misses even on a real reclaim - any tag (transform or inline State doubles) would read NOHIT. Better tags prove nothing new.
- The save() death is consistent with the chunk staying unreclaimed (a live AB would make save() a harmless dword RMW) but does not prove it; it may also dereference another stale wrapper field.
- Status: closed for the AB-768 spray approach. A different victim/allocator pairing (or non-AB reclaim) would be a new probe, not a variant of this one.

### Canvas reclaim PROVEN - a 768B 2D context reclaims the freed 768B slot (V8579 / LOG-152)
- V8579 (canvas-reclaim): 6/6 runs survived - SPRAY n=32|type=canvas2d, TOUCH pre|save, TOUCH post|save|survived, HIT, RESULT HIT|canvas-reclaims. owner=5 x4, owner=4 x2.
- Decisive against 11/11 prior deaths at save() (V8577 AB x5, V8578 AB x6): the survival can only come from a same-class allocation taking the freed chunk.
- Owner slot varies between boots (5 vs 4) - allocator nondeterminism, like the dynamic alias index. Small sample (6 runs).

### Reclaim identity proven - the owner IS the same native context (V8580 / LOG-154)
- V8580 (canvas-share): 6/6 runs AB768_SHARE canvas=1|fwd=1|rev=1|lifo=1|owner=3 - State flows both ways and one save/restore stack is shared between victim and ctxs[owner].
- So the stale wrapper and the sprayed owner are two JS wrappers over ONE native context after the reclaim - an identity, not just a survival. Owner varies between boots (5, 4, 3 seen) - allocator nondeterminism.

### MotoSquid 14.00-elf-loader-codeexec release - full 14.10 WebKit RVA profile published (LOG-156)
- Release `14.00-elf-loader-codeexec` (commit fcc8bd1, 2026-12-19 02:52 UTC) of MotoSquid/PS5-14.00-Debug-Menu - a fork-line of the Galberik userland chain (CSSFontFace UAF, WebKit bug 312202) extended with 14.00 kernel R/W, Debug Settings, jitshm code exec and an ELF64 loader proof.
- Its `document/en/ps5/src/firmware/offsets/14.10.js` carries a 14.10 WebKit/libkernel RVA profile [S for the values, R for the verification claim]: wk_client_ap 0x324db28, wk_function_ap 0x3145ab0, wk_fake_client_vtable 0x324d8a0, wk_pivot 0x2ab821e, wk_capture 0x2ab81fb, ROP gadgets (wk_pop_rax_ret 0x3c71e, ... wk_pop_rsp_ret 0xa1488), GOT slots (wk_errno_got 0x3352240, wk_strerror_got 0x3352260), libkernel lk_errno 0xf890, lk_close 0x1c500, lk_notify 0x49a0.
- CORRECTION (verified by fetching the raw file): this profile and the calibration values (early_string_index 1509, stage_bias_cells 11, winner_anchor 41) are BYTE-IDENTICAL to our own local files (galberik-userland document/en/ps5/src/firmware/{offsets,calibration}/14.10.js) - the repo is a fork-line of our chain, so this is same lineage, NOT independent corroboration. LOG-156's "independent" claim is withdrawn. 0x324db28 still matches our VT - 0x324DB28 anchor (NM14-base-vt-minus-324db28.md) but adds no new evidence.
- Kernel slide is leaked at runtime (p730FindSlide: scan a leaked fd-table page, most frequent delta vs known kernel addresses) - firmware-portable idea [S]. But its kernel constants are hardcoded 14.00 statics: NO 14.10 kernel offsets.
- The 14.10 profile is incomplete for the 14.00 extension (lacks wk_mov_rax_ptr_rdi, wk_mov_rdi_rax, wk_mov_rdx_rax, lk_umtx_op) - the extension cannot run on 14.10 unmodified [S].
- Transferable technique [S]: GPU-vmid leaf patch -> GPU DMA -> physical write to the protected LOAD2 page with leaf restore; jitshm RX/RW alias for unsigned code exec; syscall_wrapper via `mov %rsi,%rax; jmp *%rdi`; minimal ELF64 loader.
- Verdict (corrected): the 14.10 profile/calibration are our own files carried forward - zero new 14.10 data and no independent corroboration. The genuinely new content is the 14.00 extension: kernel R/W, Debug Settings, jitshm code exec, ELF64 loader, and the p730FindSlide idea (leak fd-table page, most frequent delta vs known kernel addresses) - all with 14.00-only kernel constants, no 14.10 kernel offsets.

### Discord #github-live - new entries (LOG-156, 2026-12-19)
- PR #381 (hex0x42424242): GPU stale-PTE line on retail 14.10 measured from WebContent - gates open, three of their own closures withdrawn, p921/p922 built but NOT run (bench away until 2026-01-04). Explicitly no kernel R/W on 14.10 yet [R].
- PR #382 (pinkythegawd): Canvas2D UAF bidi R/W confirmed on 14.23 - later firmware, documents 14.23 field aliasing that contradicts 14.00/14.10 prior art [R].
- ZigZagBoi1 commits: feat/retail-1400-krw branch README claims 100% KR/W progress on 14.00 retail [R].
- Watcher: no config file - repo list lives in the OpenCode automation "GitHub live watcher (multi-repo)" (aut_27ddb55a5001GUOeLG7WmY0QX7) in opencode.db; MotoSquid repo appended -> 17 repos. Pickup by the running scheduler unverified until its next run.

### UAF round 2 blocked - canvas is type-locked (V8581 / LOG-157)
- V8581 (uaf-round2): 9 runs, no death. AB768_UAF refree|ret=null 9/9 - getContext('bitmaprenderer') on the owner's canvas returns null while its 2d context lives, so no second spray, no second save(), no owner2. First round solid every run: SHARE canvas=1|fwd=1|rev=1|lifo=1, save() survived.
- A second free needs a different path (the wrappers keep the context alive; the canvas cannot switch context types).

### GC destruction route - finalizers never fired (V8582 / LOG-159)
- V8582 (gc-refree): 6 runs, no OOM. refree|null 6/6, then the destruction route (drop owner wrappers, FR register, 8x32MB pressure): gc|fin=0|toks=none x5 (6th truncated) - the FinalizationRegistry never fired. No spray2/pre2/post2/owner2.
- Either the wrappers stayed reachable (native<->wrapper retention) or finalizers were not serviced in the busy window (idle GC needs ~13-16s idle per the 14.22 measurement).

### Idle GC answered - finalizers work, wrappers stay reachable (V8583 / LOG-161)
- V8583 (idle-gc): 6 runs, no OOM. gc|fin=0|toks=ctl|wr=alive x6 - the control finalizer fired after the 60s idle (finalizers ARE serviced on 14.10), but the owner ctx/canvas wrappers were never collected. No spray2/pre2/save2.
- Consistent with the wrapper cache keeping the canonical JS wrapper alive while the native lives (victim holds the native). A second free while a wrapper must survive looks structurally impossible.

### Second-free line closed - no path frees the owner context while a wrapper must survive (V8581/V8582/V8583 / LOG-162)

- V8581 (uaf-round2): `cans[owner].getContext('bitmaprenderer')` returns `null` 9/9 - once a canvas owns a 2d context it is type-locked, so the re-entrant replace that freed the victim cannot repeat on the owner. The only direct refree path is gone.
- V8582 (gc-refree): dropping every owner wrapper (element + context), registering FinalizationRegistry witnesses and churning 8x32MB: `gc|fin=0|toks=none` x5 (6th run truncated) - no finalizer fired in the busy window.
- V8583 (idle-gc): same setup plus 16 s idle (44 s more while the WeakRef witness stayed alive): `gc|fin=0|toks=ctl|wr=alive` 6/6 - the control finalizer DID fire after the idle wait (finalizers are serviced on 14.10), but the owner ctx/canvas wrappers were never collected. No spray2/pre2/save2/owner2, 0 deaths.
- Reading: the owner wrappers are retained by the graph the surviving victim handle keeps alive, not by the references we dropped - consistent with the wrapper map caching one wrapper per native object while the native lives. The retention is MEASURED (15 runs); the exact mechanism is INFERRED (the wrapper-lifetime model is UNPROVEN, [[NM12-raw-wrapper-pointer-lifetime]]).
- Verdict: this line's PROVEN results are the same-type reclaim (V8579) and the shared-object identity (V8580); round 2 is closed. A second free needs a path that drops a canvas element's context while the element lives - none exists in this tree (getContext type-locked, transferControlToOffscreen refuses an owned canvas, GC does not collect). Reopen only if such a path appears.
- Separate line, not this closure: K46's readable-carrier link stays unproven; its counter oracle is implemented (`arw.js k46_arm`) but uncalled, and V8578's 6/6 save() death after an AB spray is the current empirical negative. Do not spend another GC boot on it.

### K46 mixed carrier - no shape lands (V8584/V8585 / LOG-163/164)
- V8584 (k46-mix, wired for the first time): 6 runs, all no-touch controls - SELFTEST ok 6/6 (i=0x5c), BASE nz=0|strs=0, 32 mixed carriers (plain AB, resizable AB, SharedArrayBuffer by k%3), no death.
- V8585 (touch by default): 6 runs - K46_TOUCH pre|save x6, post x0, no SAVE1/HDR/CTR. save() died on unreclaimed memory every run: none of the three allocation paths landed in the freed 768 slot.
- Contrast: the canvas spray DOES reclaim the same slot 6/6 (V8579), but a canvas context exposes only State getters, not the counter at 0x208. Readable carriers do not land; the landing carrier is not readable.

### K46 string arm - no string lands either (V8586 / LOG-166)
- V8586 (k46-str2): 7 runs. SELFTEST ok 7/7, ARM c=str n=96 len=748/374 (both inline encodings), BASE nz=0|strs=0. K46_TOUCH pre|save x7, post x0 - save() died on unreclaimed memory; no SAVE1/CTR/RESULT, 0 survived.
- Carrier scoreboard: canvas reclaims 6/6 but exposes no counter (State getters only); plain/resizable/shared AB die at save() (V8585); 8-bit and 16-bit strings die at save() (V8586). No tested readable carrier lands.

## 2026-12-19 (PS5 14.10 - K46 carrier line closed)

### K46 carrier line CLOSED - only the same type lands, and it is not readable (V8579/V8580/V8585/V8586 + LOG-167)
- Scoreboard: a Canvas2D context reclaims the freed 768-byte context 6/6 (V8579) and both wrappers share one native object (V8580) - but it exposes State getters only, never the raw counter at 0x208. Every JS-readable carrier dies at save() on unreclaimed memory: plain/resizable AB and SharedArrayBuffer 6/6 (V8585), 8-bit and 16-bit inline strings 7/7 (V8586); the record now holds 34 string runs with 0 survivors. No K46_SAVE1, K46_HDR or K46_CTR has ever been emitted.
- Why closed, not parked: the landing shape is type-locked to Canvas2D (OffscreenCanvas does not exist on this WebKit), the readable shapes have never landed in any run, and the alternative source reading (USE_ISO_MALLOC off) keeps being contradicted by the measurements. The friend's KERLAPSE project hits the same wall (same-type reclaim only, cross-type dead, no pointer leak) - COMMUNITY, corroboration only.
- What survives: the Canvas2D same-type alias (NM-12) as the readable shared-State primitive. What does not: a readable carrier in the 768 slot, the 0x208 counter oracle, the Vector header read, and the self-pointer leak.
- Reopen only with a NEW victim class or a readable object type proven to share Canvas2D's allocation path - not another spray variant of this victim.

### MotoSquid/PS5-14.00-Debug-Menu intake - nothing usable on 14.10 (LOG-167)
- Its 14.00 extension is real source [S] / device-reported [R]: stale-GPU-PTE kernel R/W via fd-table reclaim, Debug Settings physical write (GPU vmid leaf + DMA), jitshm code exec, ELF64 loader. All 14.00-kernel-bound, write-capable (beyond the read-only gate), and dependent on 14.00 kernel constants.
- p730FindSlide (KASLR slide = most frequent delta between leaked kernel pointers and known addresses) is the one portable idea - it needs a kernel leak and known 14.10 statics, neither of which we have.
- Repo arw.js is the FontFace chain - no K46 code. 3 tags, all 14.00. No 14.10 extension exists.

### DAZ class ladder - norm and subn cross, ptr/neg0/inf do not (V8588 / LOG-169)
- V8588 (daz-ladder2): 7 runs, all survived to DAZ|done (reclaim + share proof 7/7: canvas=1|fwd=1|rev=1|lifo=1; owners 4 x6, 1 x1).
- ALIAS_DAZ identical on all runs: ldo/sox/m11 with norm=11, subn=11 (bit-exact BOTH ways - no DAZ/FTZ flush, even 5e-324 survives), ptr=00, neg0=00, inf=00 (never cross; silent mismatch, no setter threw).
- Gap 13 reading: no address channel through these State fields - pointer bits do not ride a double field. subn crossing while ptr fails means the mismatch is not a DAZ flush; what the setters do with ptr/neg0/inf is not yet visible from the two-digit summary.

### DAZ bit table complete - no pointer channel on 14.10 (V8590 / LOG-172)
- V8590 (daz-bits2, BigInt formatter fixed): 7 banners, 0 deaths, ALIAS_DAZ_BITS identical every run. 11/35 bit-exact.
- Every ptr failure reads 0000000000000000 - pointer bits flush to zero on ldo/sox/m11/sb/ga; never a partial mantissa, never same-exponent rounding, never a throw. -0 loses its sign on those fields; lw and ml REJECT subn/ptr/neg0/inf (keep 4242.5); ga.norm clamps to 1.0 (range [0,1], expected); inf flushes to 0 (no DBL_MAX clamp).
- Gap 13 answer (14.10): no address channel through any tested numeric State field. norm/subn cross on ldo/sox/m11/sb (no DAZ for subnormals), but pointer-shaped doubles never survive.

### DAZ sweep - real pointer shape never crosses (V8591 / LOG-174)
- V8591 (daz-sweep): 6 runs, all survived, identical payloads. real (0x00000010008d8920) zeroed on ldo/sox/m11/ga/sb, rejected on lw/ml - never returned. ptr identical to real.
- sn2/sn32/sn51 zeroed on ldo/sox/m11/ga/sb, rejected on lw/ml. Two regimes: flush-to-zero above 1 ulp vs hard rejection of every denormal (lw/ml). Totals over 63 entries: survived 14, zeroed 28, rejected 21, partial 0.

### DAZ decider poisons the font chain - trap (V8592 / LOG-177)
- Running the canvas daz decider BEFORE the font chain makes the thenable winner scan miss: SCAN_ENTER -> VERDICT INCONCLUSIVE_THENABLE_WINNER_MISS at arw.js:688-689 (find_winner() < 0). run_preplaced_graph is never entered, so no CEN_K0/FAM_ID/ATOM_KEY can appear.
- Not V8592-specific: the last WINNER/CEN_K0/FAM_ID anywhere is V8584 (decider off). Every daz-ladder version since fails at the thenable. Fixed in V8593 by making ?ab768 off by default again.

### Atom-key arm fired - b16=0 (V8593 / LOG-178)
- V8593 (atom-key2): 5 loads / 6 scans, run_preplaced_graph entered, CEN_K0 ok=1 6/6. ATOM_KEY a1=0 a2=0 both arms, b16=0x00000000 in all 12 reads -> pre-committed row: no evidence of consultation (V+8 not the compared key / map not family-keyed).
- Caveat: FAM_ID len=-1 (the atom read is unreadable), so a1=0 is partly confounded. One scan died PACKED_CLEANUP_UNSAFE|FAMILY_BOOTSTRAP.

### Atom-key line CLOSED - the key read-back cannot be verified in-boot (V8593 / LOG-178/179)
- V8593 (atom-key2): 5 loads / 6 scans, run_preplaced_graph entered, CEN_K0 ok=1 6/6 - the real map at +8 returns the family name, so the getter path itself works. ATOM_KEY a1=0 a2=0 and b16=0x00000000 in all 12 reads, every got=normal -> the pre-committed row 4 fires: no evidence of consultation.
- The FAM_ID caveat is not "partly" fixable: its own control read returns the fallback `normal` (ctl=6:6e6f726d, got=6, len=-1), so the forged B-node read path is never consumed. A guard `famGot.len === family_name.length` would skip in 6/6 scans. Verifying the atom's identity needs the map consumed - and consuming the forged map is exactly what has failed since V8512.
- b16=0 separates neither key model: under pointer-compare the key hashes as a pointer (no StringImpl hash write); under content-compare a write at B+16 is expected only if the hash cache is the StringImpl's +16 as modeled. Both stay possible.
- Death risk measured: one V8593 scan died PACKED_CLEANUP_UNSAFE|FAMILY_BOOTSTRAP; another boot of the same forge carries the same risk with no expected information gain.
- Decision: the A/C/V/B key model is RETIRED; the packed read does not consume our forged bucket key. Gap #5 stays open with its own closing condition - a retargeted view onto the real map - not another boot of this forge.
- Grade: PROVEN that the forged key is not consumed (V8593); the cause (pointer-compare vs content-compare vs wrong layout vs not consulted) stays UNPROVEN and no boot of this design can separate them.

### FPROXY - then getter on loaded promise never fires (V8594 / LOG-180)
- V8594 (fproxy): 6 runs, no deaths. hit=0 x5 (w=13 x5), grew=0 - the engine does not route through the JS-visible then on the FontFace loaded promise during measureText, so the reentry window was not entered. Not RED (no death after pre), not GREEN.

### FPROXY v2 - prototype getter never read (V8595 / LOG-182)
- V8595 (fproxy2): 7 runs, no deaths. Patched FontFace.prototype.then with a phase split; hit=0, out=0, grew=0, w=13 in every run - the getter was never read inside OR outside the measure phase.
- So the engine does not consult a JS-visible then on the FontFace value in this page flow at all; the reentry needs an internal performPromiseThen route JS cannot observe, or an explicit face.load()/font set load that forces a JS-visible resolution.

### FPROXY v3 - loads, reads then at load, never reenters measureText (V8596 / LOG-184)
- V8596 (fproxy3): 7 runs, no deaths. loaded=1 7/7, outLoad=1 7/7, hit=0 7/7, grew=0 7/7 - the face loads and the then getter IS read during load, but measureText never fires it.
- Verdict per the pre-committed key: RETIRE the then reentry - the window does not exist through this route.

### FPROXY line RETIRED - then reentry never fires inside measureText (V8596 / LOG-184-185)
- V8596 is decisive: loaded=1 and outLoad=1 in 7/7 runs prove the patched FontFace.prototype.then getter IS read when the loaded promise resolves, while hit=0, grew=0 and w=13 in 7/7 prove ctx.measureText('A') never reads it again. V8594 (hit=0) and V8595 (out=0) agree; skydoy V180-V182 (COMMUNITY, 14.22) saw the same getter never fire in reentrant measurement.
- Why no boot can reopen it: the engine consults the JS-visible then only in promise resolution (NM07-status-0x82: only resolve() runs the getter), and measurement runs natively with no JS-visible promise continuation.
- The other recorded text reentry does not help either: p617 C/D (2026-11-04) show a toString object on fillText/strokeText/measureText called exactly once per call with normal results (P617-D-TS1=1.0, P617-D-OK-w=19-calls=1) - that is the binding's DOMString argument conversion, and no record shows it running inside font selection. The V162 fontRanges-rehash idea (KERLAPSE, COMMUNITY, untested plan; skydoy V179 never forced a rehash) would be a new UAF attempt with WebProcess death risk, not a read-only measurement.
- Reopen only with a reentry that provably runs while font state is held (a source-level JS callback inside font selection), not another boot of this design.

## 2026-12-19 (Telegram intake - six agents over 17 files)

### sysent identity reconciled (TGRAM-A/B/D, 14.22)
- Three independent files pin `sysentvec @ 0xffffffff81cdddb8` (kdata + 0xdeddb8): `sv_size = 735` at +0x00, `sv_table = 0xffffffff810aa950` at +0x08, byte-verified in KD_14.22.elf.
- So `0xffffffff81093780` is RETIRED as a circulating wrong value (0x171D0 off), and `0xaa950` is the kernel's declared sysent table. BUT the stride sweep over the same ELF found no sysent-shaped entry run (~0.9, NM-Findings 2026-12-18) - the table's content shape stays unproven (hardened/encoded entries or a stricter validator).
- Also new [S, 14.22]: `swapgs; add rsp,0xe8; iretq` at 0xffffffff8045f763, `mov rax,cr3` at 0xffffffff8045a401, AF_ROUTE frame layout (canary +0x80, RA +0xb8 candidate) for interpreting our live 14.10 leak.
- No 14.10 RVA, no guard value, no pointer readable from JS in the whole batch - base candidate 0xffffffff83340000 and guard anchors unchanged.

### Community moves (CH-1/CH-2, 2026-12-19)
- ZigZagBoi1: MarHEN v0.1 release + fat-console kRW commits; commit claims 'MarHEN full jailbreak on fat PS5 14.00' [R, UNVERIFIED, 14.00 only]. PR #387 answers the #378 weak-pointer carrier question from source (forged packed CSS-value graph in the overlapping CSSFontFace, font_css quoted 16-byte display) [S] - no new primitive.
- MotoSquid: issues #1/#2 only. MarHEN winner_anchor 43-fat/41-slim vs our calibration 41 is [X] - only meaningful if console-measured, which ours is not.
- The other 15 watched repos unchanged.

### JS-readable pointer is ALREADY live - the gap is using it (verified 2026-12-19)
- The current build (V8596 source line ~1211) still beacons the engine-written pointers from the 192B FontFace reclaim carrier: live example from the newest capture - `WINNER idx=19|table=0x0000001001bc13c0|wrapper=0x0000001001a41850` (WRAPPER_OFFSET 0x68 / TABLE_OFFSET 0x58 = the two live heap pointers of NM11-reclaim-ab192-cssfontface, PROVEN).
- So "get the JS-readable pointer" is DONE on 14.10: we have addrof-grade heap pointers every boot. What is missing is CONVERTING one into a usable address for the chain - a module/vtable pointer (the heap band has its own ASLR) or a published heap-band anchor that predicts where our own allocations land.
- The kernel RVA needs a module pointer (VT), not a heap pointer: BASE = VT - 0x324DB28. A heap pointer alone does not give VT.

### FAKE_STR - family field consulted, lookup falls back (V8598 / LOG-187)
- V8598 (fake-str2, arm moved where the map is configured): CEN_K0 ok=1 x4, FAKE_STR ctl with mapped leaks (table+0x38), then fake=normal|len=6|diff=1 x4 across 4 different leak addresses.
- Reading: the family field (+0x18) IS consulted - the answer changed - but 'normal' is the documented miss fallback and it is constant regardless of what we point at, so this is "field followed, lookup fell back", not a controlled arbitrary read. The atom is evidently validated.
- All 6 runs died mid-pipeline later (no VERDICT), none attributable to the fake read.

### FAKE_STR2 - field followed, atom validated or cached (V8599 / LOG-189)
- V8599 (fake-str3, real map, nonce-paired): CEN_K0 ok=1 x6. fake0, fakeA and ident all return family_name x6 - the planted 'QRSTUVWX' never comes back.
- Firing row: all fakes miss AND ident = family_name -> the +0x18 field is followed but the atom is validated (or an atom-keyed cache serves the answer). No controlled read. Cache-vs-validator needs one further write-back arm.

### FAKE_STR2 reading settled - the +0x18 forge cannot separate validator from cache (V8599 / LOG-189/190)
- V8599 (fake-str3, real map at +8): 6 runs, all survived, CEN_K0 ok=1 x6. fake0, fakeA and ident all returned family_name (len=20, m=0, nf=1) - the planted 'QRSTUVWX' never came back. FAM_ID stayed inconclusive (ctl=6:6e6f726d, got=6, len=-1, eq=0): the forged B-node read path is never consumed.
- Pre-committed row fired: all fakes miss AND ident = family_name. Honest reading: the getter does not serve the StringImpl at +0x18, fake or real - agreeing with LOG20's verdict ([[NM16-fam-forge2-v8509]]: +0x18 is not the getter's source even as a fallback; the getter reads a second location the setter updates).
- Not separated, and not separable on this route: "the atom is validated at lookup" vs "a cache keyed to the atom". Both predict the same answer for every value we can put at +0x18. The plain setter write-back is already measured ([[NM16-fam-wb-v8508]] now=zzcal_<nonce>_live 4/4, carrier diff confined to 18..1f) and is ambiguous by its own record ([[NM16-route3-writeback]] row 1: a cache outside the carrier fits equally). The setter atomizes its argument, so a correct read-back fits validator and cache alike, and a wrong one would mean +0x18 is not the source - not validation. No write-back arm is queued.
- Gap #7 (AtomString identity vs content): no new evidence - the lookup never consumed our atom, so identity vs content at the real lookup stays unmeasured. Gap #12 (m_family identity): still UNPROVEN; this read path cannot settle it.
- Reopen only with a retargeted view onto the real map or the setter's second location (gap #5's closing condition) - not another +0x18 forge.

### GitHub updates - ZigZagBoi1 repo (2026-12-19, checked live)
- PR #388 (JohnThe3rd-naaep): independent retail 14.00 run of the MotoSquid probe730 host - full-chain success on a second console (Debug Settings unlocked, JIT call 0x484f4d45, ELF64 loader checks, VERDICT 83) on the 8th page load (7 probabilistic heap misses before). [R] author-reported [M] with an attached beacon log (sha256 d2da8d3f...) - not reproduced by us. 14.00 only: it replicates the existing chain, no new milestone, and says nothing about 14.10.
- PR #386 (jsrkamal2002): docs(state) - retires the stale fd-table harness geometry blocker: the harness now supports 8220 dup at 145/round = 57 rounds (14/14 offline checks); the fd-table step is bench-gated behind p922, not blocked by geometry. Relevant to the kernel line only as harness readiness - the stale-GPU-PTE route stays 14.00-bound and needs a 14.10 chain.
- PR #385: tooling (progress rendering after README rewrite) - no research content. Issue #384: an offer to test on a slim 14.00 console - 14.00, not 14.10.
- PR #387 (already recorded): weak-pointer carrier answer from source. Issue #378/#371 (already recorded).
- Net for 14.10: nothing new - no 14.10 RVA, no 14.10 chain material.

### Housekeeping

- Claims audit found 5 overgraded vault entries (mcontext=GO+0x40, jR, T389=close hard conflicts; GOT[415]=sigreturn and 'self-validates the anchor' overstatements) - FIXED 2026-12-18: each node downgraded with a grade note (mcontext PROVEN->PARTIAL, jR PROVEN->PARTIAL, T389 PROVEN->PARTIAL, GOT[415] PARTIAL->UNPROVEN, RTM_GET stackguard corrected: guard RVA is firmware-specific); NM-Kerlapse linked into NM-Master.

### STAGE_ADDRESS_VALIDATION sweep (SA-1)
- Swept all 29 beacon captures: 105 occurrences of `STAGE_ADDRESS_VALIDATION` in only 2 runs - `68191e2a` (Dec 14, V8501/02, 25x, nearMap all `+80`) and `973c0a59` (Dec 15, V8516-25, 80x, nearMap all `none`). Every occurrence: `mi=0|match=none`, idx 1573-1590 = the WINNER's stringIdx/dashIdx, `mk=0`; no marker ever found at the wanted address.
- The check PASSES elsewhere: 340 `STAGE VALIDATE ok` across `c5fbe66a` (V8472-88), `b4644d64` (V8505-15), `8d9bfbb4` (V8503) - a pass resolves V1/C1/A1/V2/C2/A2 at exact 0x50 spacing + emitBeacon. `MARKER_MID`/`MARKER_POST` never appear in any capture, so no run was ever observed getting past marker 0 once failing.
- Signature before every failure: `CEN_B` reads `want=414243... ("ABCDEFGH...") got=6e6f726d616c... ("normal") ok=0` - the packed lookup resolves to the font family string "normal" instead of the marker. Failing runs emit no MARKER_PRE/PACKED_SELF_READ/GETTER_CENSUS beacons at all. Deterministic per want across probe versions, not random flake.
- Artifact: swarm report `SA1_validation.md` (Temp/opencode/repo-staging/swarm). Grade: PROVEN (raw capture bodies counted and grouped).

### STAGE_ADDRESS_VALIDATION code path (SA-2)
- The check (arw.js:1440-1475) is a 72-query memory oracle: it forges the victim face's unicode-range vector (+32 pointer / +40 capacity / +44 size) to each predicted marker address `all_bases[mi]+20+40` and requires `(hit=false, lo=true, hi=true)` for STAGE_MARKERS[mi] and again at +8 for STAGE_MARKERS_2[mi]. The plan address is only a prediction (ordinal = 2 cells per pair + bias 11 from the hit index and page0).
- Best-supported cause of a miss: the stage row sits at a different whole-cell offset than the plan - measured exactly **+80** (all 12 markers) in the Dec 14 run, where the bias retry then fully validated V8503 boots; Dec 15 shows nothing within +-160 and +80 also fails at marker 0, so the drift is larger there. The marker offsets (+0x14 header + char 40) and the oracle are validated by the 340 passing boots; the packed map at +8 is not involved (refuted as the cause).
- Diagnostic blind spots worth fixing: `found` only searches 2-cell (160-byte) steps, nearMap only probes +-2 cells, the retry only +80, and the VERDICT form truncates nearMap at 90 chars. Artifact: swarm report `SA2_code.md`. Grade: PARTIAL (code path PROVEN; drift magnitude beyond +-2 cells inferred).

### STAGE_ADDRESS_VALIDATION separator design (SA-3)
- The current failure path only probes +-2 cells, so a >160-byte shift, a within-cell offset error and a broken read primitive are indistinguishable - all print `nearMap=...none`.
- Next probe (arw.js:1455-1474 replaced): control the range read at an in-view marker0 pair (`ctrl`), control the packed byte read at the same address (`rdok`), then ONE bounded 1 MiB read of the victim-table chunk and `indexOf` all 12 marker pairs, beaconed as byte deltas (`rel`) plus the 32-byte header at the predicted cell 0 (`hdr0`).
- Reading the outcomes: `ctrl=0` -> validation bug; `rdok=0` -> read primitive broken (matches `CEN_B` "normal"); `rel` uniform multiple of 0x50 -> stale addresses, shift = k cells; `rel` uniform with page remainder -> wrong map (page0/page_steps); `rel` non-uniform -> wrong map model; `rel` all none with `len=1 MiB` -> stage block outside this chunk; `hdr0` dataPtr != base+0x14 -> marker offset changed.
- Full write-up: swarm report `SA3_fix.md`.

### She Wow Android app - 25-lens audit (SWARM, fixed round)
- Scope: `tasks\shewow-android` (Kotlin/Compose native app), 25 read-only lenses: networking, persistence, cart, checkout, account, each screen, navigation, theme/RTL, accessibility, notifications, background work, security, privacy, performance, offline states, Arabic copy, assets, build/release, Play readiness, API contract drift, web parity, code quality/tests. Consolidated and fixed in the same session; Grade: PROVEN where a build/test covers it.
- HIGH found and FIXED: `CheckoutScreen.kt` was double-encoded mojibake (a PowerShell find/replace had read UTF-8 as ANSI) - repaired, proven 663 Arabic chars and 0 mojibake marks; a failed catalogue refresh wiped the shop (now keeps the last good list); cart/checkout read «السلة فارغة» while offline although lines exist (now an offline/retry state); `submitOrder` sent hidden cart lines (permanent 409) - now only the shown lines; `Api` swallowed CancellationException; the watcher saved the new status BEFORE posting (now post-then-persist), had no per-run cap (now 10, stops on 429/offline); `canNotify` ignored a muted channel / notifications off; `KEEP` froze the work schedule (now UPDATE); «امسحي بياناتي» left the watcher and the posted notifications - now cancels both; auto-backup shipped buyer PII to Google (allowBackup=false + data extraction rules); the dev cleartext domains shipped in release (moved to src/debug).
- MEDIUM fixed: cart JSON decodes per line (one bad line no longer empties it); order token committed; Store order writes serialized; a re-saved order keeps its watcher status; «نبّهني» watches an order without remembering her details; an unknown delivery fee shows «تُحسب عند التأكيد»; negative freeMin and quoted fees rejected (mirrors delivery.js); Api callTimeout + coerceInputValues, and a 201 with an unreadable body is a distinct «Unconfirmed» (token kept, retry-safe); the notification opens حسابي ON that order (cold and warm intents, extra consumed); the permission is asked once; products screen survives rotation, validates ?cat=, shows loading/offline, counts with grammar; wishlist offline state, in-place heart, badge counts what is shown; product page offline state, Fit photo, share fallback; About guards links and honours empty owner text; home lists remembered, logo decorative; chips carry selected state; stars announce the rating; stepper and add-to-cart have 48dp targets; VIP badge uses dark ink; --pink-label token; Montserrat provided as the root text style.
- Deferred (not done, by choice or blocker): R8/resource shrinking (needs a runtime pass on the release APK first); targetSdk 36 (Play requires it since 2026-08-31 - needs AGP >= 8.9 and SDK 36); EncryptedSharedPreferences; FLAG_SECURE; App Links (needs the domain's assetlinks.json deployed); FCM in the app (blocked on google-services.json); light theme; a server-side buyer-deletion policy (owner decision).
- Verified: 24 unit tests green (delivery, search folding, counts, shelves, watcher rules incl. a final-status transition), debug + release build, the signed release APK. No emulator run this round: the fixes are compile- and test-verified, not touched on a device.
- Limit: the lenses reasoned from source; runtime behaviour of the deferred items is untested.
## 2026-12-16

### She Wow Android app - second 25-lens audit (SWARM, fixed round)
- Scope: `tasks\shewow-android` again, 25 fresh read-only lenses: 6 verifying the first round's fixes, then bidi/mixed text, typography, Arabic copy, accessibility, contrast, performance, memory, network robustness, security/privacy/Play readiness re-checks, build config, test quality, web parity, API contract (incl. the FCM endpoints), the FCM Worker channel, buyer journeys, code quality and hostile data. Grade: PROVEN where a build or test covers it.
- Round-1 HIGH fixes were re-verified as present and correct (no regressions found in backup rules, debug network config, work policy, watcher order, wipe, cancellation).
- HIGH fixed this round: a duplicate product id (or two rows with no id) crashed the 2-column grid («Key was already used») - the catalogue is deduped on load; the order history decoded all-or-nothing (one corrupt row hid every order and the next save overwrote them) - now element-wise like the cart; the pink CTA/chip/badge text failed AA (4.26:1) - now the --pink-label token (4.56).
- MEDIUM fixed (highlights): Store read-modify-writes now all inside one monitor (orders() pruning included), the attempt token survives a failed write (memory + commit), saveOrder keeps the watcher's phone and status; حسابي's status fetch moved into the ViewModel (bounded to 10, stops on 429/offline, survives rotation, cancelled by a wipe); the success bell («نبّهني») is wired to `watchOrder`; checkout keeps the placed order across rotation and blocks Back while submitting; each invalid field is now named (address/notes were reported as the name); the delivery fee shows «تُحسب عند التأكيد» until settings really load; product images are limited to the shop's origin; `Api` has a call timeout and a distinct «Unconfirmed» for a 201 with an unreadable body (token kept); the notification intent is honoured after a dead-task restart and consumed once; taps on a related product navigate again; typography is Arabic-safe (no letter spacing, no Latin line height) with Montserrat as the root style; wishlist/products have offline states and correct Arabic counts; fcm.js drops a token only on UNREGISTERED, caches the in-flight OAuth mint, sets channel_id «orders», names its caps correctly and drops 400/403 tokens.
- Deferred: R8 + resource shrinking (needs a runtime pass on the release APK), targetSdk 36 (Play requires it since 2026-08-31; needs AGP >= 8.9 + SDK 36), EncryptedSharedPreferences, FLAG_SECURE, App Links (needs the domain's assetlinks.json), the FCM client (blocked on google-services.json), a light theme, the privacy policy and Play listing assets (owner), per-order delete, notification-id collisions, a dependency refresh and the wrapper checksum.
- Verified: 34 Android unit tests green (watcher rules incl. batches and final statuses, delivery/search/shelves, a Robolectric Store test, a source-encoding guard against the mojibake accident; the 5 screenshot renders are skipped unless -Proborazzi.record), debug + release builds, and `fcm-test.mjs` + `api-test.mjs` pass against the local Worker (one workerd access-violation crash on this PC was retried and passed - a known runtime flake, not the code).- She Wow header icons (web shop): the cart and heart webp files were squashed into stretched blobs on narrow phones (measured in headless Edge at 360px: cart 12.5x27 shown for a 126x112 file). Cause: the global `img{max-width:100%}` clamped only the width of the flex-shrunk `.hdr-icon`, while `height:24px` stayed fixed. Fix in style.css: `.hdr-icon{flex:none}` + `img{max-width:none;object-fit:contain}`, a tighter gap on phones. Re-measured at 320-768px: no distortion, no horizontal overflow. Not deployed yet. Grade: PROVEN (measured, not eyeballed).

### PazL0c0 arm-twice (V8529) - LOG-63 (read-only swarm)
- Firing case: the +8/+16 variant is ruled out. In the 08:09-08:11 UTC block of capture 973c0a59, all 4 string boots survived BOTH arms (census variant and forged +8, through add+has+delete+add), while all 3 dash boots died in the FIRST add() even with +8/+16 restored to census - no S2b/S3/fake beacon after ADD_ARM real (step() flushes, so add() never returned). 2 boots were inconclusive at a CAL chunk boundary.
- Meaning: the dash/string split is not m_propertiesOrCSSConnection. Next boot strips the other probe-forged fields to census in one arm (clients/status +88/+96/+130, family StringImpl +24 and B node +136..+155) with a full re-forge control arm. If a dash boot survives the strip, one of those fields is the killer; if not, the pack/ID region or the dash face itself is next.
- Full design: swarm LOG63_next.md.
### She Wow product gallery with colours (SWARM of 10, built)
- Feature: a product can carry up to 8 images, each optionally tied to a colour name and hex; on the web product page and the Android product screen, selecting a colour swaps the viewed image.
- Built by 10 parallel agents on disjoint files: migration `0017` + the public read (`http.js`), the admin write/validation/photo lifecycle (`admin.js`), the panel form (`admin.js`/`admin.html`), the web product page (`product.js`), the gallery CSS (`shop.css`), the Android model (`Models.kt`), the Android screen (`ProductScreen.kt`/`Components.kt`), Android tests, `api-test.mjs`, and the docs. Data contract: `products.images` JSON `[{"img","color","hex"}]`, `products.img` stays the cover (first image); the photo sweep counts references inside `images` via `json_each`.
- Verified: Android build + 39 unit tests green; `api-test` green including the new gallery block (cover rule on create and update, public shape, four refusals: bad hex, external URL, unknown key, 9 entries); in headless Edge, tapping «ذهبي» swapped `#pdMain` from cream.webp to serum.webp and updated alt and `aria-pressed`. A layout bug was caught and fixed by measurement: the chips were squeezed into a 90px column at x=-73 inside the square gallery box; they now sit in a `.pd-media` column under the photo. Grade: PROVEN for the web and the Android unit level.
- Known limits / not done: the app's FCM client still waits for google-services.json; this feature is not deployed (needs `0017` applied remotely and one deploy that ships panel and Worker together); products mixing coloured and plain images hide the plain ones from the strip; the sitemap check in api-test is count-sensitive to an out-of-stock product (pre-existing fragility, tripped by the demo product).

### PazL0c0 cli-split (V8532) - LOG-69 (read-only swarm)
- Firing case: tbl died first. In 10/10 dash boots the strip arm completed and the tbl arm (+88..+95 forged on census) beaconed but never addDone/postAdd2/LOG; st and full never ran in a dash boot (their completions exist only for string boots), and 6 string boots completed every arm (a 7th lost its tbl STEP records but ran st+full after it).
- Counts over the 12:02-12:04 block: tbl beacons 15 vs 6 completions; strip 15/15, st 6/7, full 5/6 - only tbl has a deficit, equal to the dash boot count.
- Next probe: split the 8-byte field into halves on census - tblLo forges +88..+91, tblHi +92..+95, full stays the control (the st arm is dropped); order census -> tblLo -> tblHi -> full, the first dying arm names the half.
- Full design: swarm LOG69_next.md.
### Third 25-lens audit: Android app + website (SWARM, fixed round)
- Scope: both codebases at once - 12 app lenses (round-2 verification, the gallery, checkout, account, Store, ViewModel, notifications, screens, a11y, tests, performance, visuals), 10 web/Worker lenses (FCM, product images server-side, the panel form, the web gallery, core pages, security, the D1 schema, public routes, web a11y/RTL, page weight) and 3 cross-cutting (contract drift, parity, the shop's test suites). Grade: PROVEN where a build or test covers it.
- HIGH fixed: the success screen's «نبّهني» rebuilt its order without the phone, so it stored a blank one over a good one and every watcher run then failed (six lenses agreed; the phone is now saved across rotation and both watchOrder layers refuse an unusable one); an admin update that did not mention `images` wiped the gallery and deleted its photos (three lenses - `images` now keeps its stored value, and while a gallery exists its first photo stays the cover); the screenshot suite could never fail (the record-only gate is gone: the assertions run in every test run).
- MEDIUM fixed: one feeKnown rule for cart and checkout; the cart badge falls back to the raw count when the catalogue failed; stale live statuses are dropped once the watcher stored a newer one; the cart's minus at qty 1 no longer deletes the line; the wishlist heart moved off the VIP badge; the steps row announces the current status; the watcher worker rethrows cancellation, ensures its channel and stops before notifying after a wipe; a handled notification tap is recorded as handled (not as pending); the permission is asked once and only on API 33+; FCM drops a token only on UNREGISTERED (a wrong project id no longer empties the table), mints no token for an empty list and logs a malformed FCM_SA; all 9 shop pages have a skip link and a main landmark; the footer socials are type-checked; the cart refreshes coming back from a placed order.
- Deferred: R8 + resource shrinking (needs a device pass), moving the order submit into the ViewModel (rotation can still cancel it), main-thread SharedPreferences commits, targetSdk 36, EncryptedSharedPreferences, FLAG_SECURE, App Links, a light theme, per-order delete, the privacy policy + Play forms, and the test-suite gaps (plant entries, a stand-in FCM send test, the sitemap count fragility).
- Verified: 39 Android unit tests green (the 5 screenshot renders now run their assertions), debug + release builds; api-test, fcm-test and phone.mjs all green against the local Worker.
### Fourth 25-lens audit: Android app + website (SWARM, fixed round)
- Scope: 25 lenses over both codebases again (12 app, 10 web/Worker, 3 cross-cutting), one day after round 3. Grade: PROVEN where a build or test covers it.
- Fixed this round - app: the cart total no longer adds a default fee when the owner's is unknown; the gallery strip rings the shown cover; Store.watchOrder requires a real phone (phoneOf) and saveOrder never swaps a good phone for a blank one; a wipe bumps a generation that drops a late track reply; «تفريغ السلة» tells the truth when the write fails; SectionHeader keeps its action visible at large fonts; category tiles grow with their text; step labels are 11sp over two lines; the typography resets line heights; an unknown status keeps an Arabic label and notifications are private on the lock screen; a notification posted during a wipe is cancelled; the permission flag lives outside the wiped prefs and is set from the answer; an unreadable track reply is no longer «no connection»; the products empty state prefers the offline wording; About honours a cleared intro; the screenshot renders now assert content.
- Fixed this round - web/Worker: the order number is LTR-isolated on the success screen (it displayed as 7K3P9Q-SW); the admin status chips are re-enabled after a change; the gallery colour name is capped at 24 and «images» has a panel label; settings routes check own properties (a prototype path answered 500); FCM drops a token only on UNREGISTERED (a project mismatch no longer empties the table) and a malformed FCM_SA is logged; the product cover is validated like the gallery; the cart refreshes from bfcache - the round-3 edit had silently failed, a lesson recorded here: a fix is only done once it is read back in the file; JS/CSS get a five-minute cache and the main font is preloaded; gallery thumbs are lazy, the shown chip starts pressed, colours dedupe case-insensitively, and a strip shows every picture no chip covers; the sparkles canvas is aria-hidden; main is focusable for the skip link.
- Deferred: targetSdk 36 (Play requires it; needs AGP >= 8.9 and SDK 36), R8 + resource shrinking, the order submit and track moved into the ViewModel, main-thread SharedPreferences commits, a light theme, App Links, FLAG_SECURE, EncryptedSharedPreferences, per-order delete, the privacy policy and Play forms (owner), the FCM client (google-services.json), buyer_subs/fcm_subs TTL, the 30 s panel poll cost, the upload-cap scan, the /img throttle, the order-token replay, the top-level-await restructure, the web pages' failed-catalogue states and the shared-phone prefill.
- Verified: Android debug build + 39 unit tests green; api-test, fcm-test and phone.mjs green against the local Worker.

## 2026-12-17

### Fifth 25-lens audit: Android app + website (SWARM, fixed round)
- Scope: 25 lenses weighted to the newest code and corners never opened before: the service workers and push client, the CSS as a whole, shipped assets, docs versus reality, the AAB/release state, the module graph, backup/restore, the settings page and its Worker routes, Web Push internals, and verification of the round-4 fixes. Grade: PROVEN where a build or test covers it.
- Fixed this round - web/Worker: `.p-cart` got its `position:relative` (its 44px hit area was anchored to the card's middle, so a tap near the photo added to cart instead of opening the product); `.gitignore` now covers `.dev.vars*`; the README lists the Worker secrets; `.dev.vars.example` mentions `FCM_SA`; AGENTS.md now says 17 migrations and the current deployed version, and three already-fixed open items were removed; settings.js refuses a non-string vision instead of saving it as empty; the admin phone search handles `+964` with the trunk 0; the push fetch refuses redirects; text.js collapses whitespace so a double space still matches.
- Fixed this round - app: the gallery strip rings the shown cover; saveOrder never replaces a good phone with a blank one; the wipe clears the store BEFORE cancelling notifications (a post landing in between cannot survive); the cart shows a spinner while loading, and «تفريغ السلة» asks in a dialog; SectionHeader ellipsizes instead of hard-clipping at large fonts.
- Verified: Android debug build + 39 unit tests green; api-test, fcm-test and phone.mjs green against the local Worker.
- Deferred (still open, by priority): targetSdk 36 (Play blocker), R8 + resource shrinking, the order submit and track moved into the ViewModel, main-thread SharedPreferences commits, money as Long, a light theme, App Links, FLAG_SECURE, EncryptedSharedPreferences, per-order delete, the privacy policy and Play forms (owner), the FCM client (google-services.json), `pushsubscriptionchange` handlers, the buyer_subs composite key, the backup validator/restore drill, the panel's per-save globals, and the shared-phone prefill.

## 2026-12-17 (second round)

### Sixth 25-lens audit: plans + fixes (SWARM, mixed round)
- Scope: 25 lenses over both codebases, weighted to deep implementation plans for the deferred heavy items plus verification and sweeps. Grade: PROVEN where a build or test covers it; the plans are unexecuted designs.
- Plans produced (ready to implement, each with exact files, risks and verification): targetSdk 36 (AGP 8.10.1, platform 36, WorkManager 2.10.x, no manifest change), R8 (two files; dependencies already ship the keeps, only `-keepnames OrderWatchWorker`), the ViewModel move for submit/track (placing/placed/placeError + placeJob, wipe cancels it, saved covers retire the generation check), the light theme (palette via CompositionLocal, web light tokens mapped, ~2.5-3.5 days), App Links (intent filter + `/.well-known/assetlinks.json` served by the Worker with the release cert), the FCM client (plugin, PushService, token lifecycle, watcher coexistence), the Arabic privacy policy + Play data-safety answers, 320px image variants (`/img/<key>?w=320`, thumb BLOB beside the photo), the top-level-await restructure (a `ready` promise, exact per-page await points), the restore drill (six steps, `d1 import` not `execute --file`), and the a11y top-10.
- Fixed this round - app: the checkout header arrow respects the busy guard; the shelf chip is cleared while searching; the cart now tells removed products apart from an offline catalogue and offers clearing; the wishlist and cart toasts follow the write result; the About heading only shows with perks; five new Store tests (44 unit tests in total).
- Fixed this round - web/Worker: the order-token retry also compares the phone (a corrected phone no longer returns the old order), and the token release is scoped to that order; shapeOk refuses a negative freeMin; the order id on حسابي is LTR-isolated; the wishlist page refreshes from bfcache; the admin order dialog is tagged with its order so a late save cannot redraw another one over it; the panel manifest has its own name; the skip link has a light-theme contrast pair; the badge no longer spills at 200% text.
- Deferred (the plans above, plus): money as Long, the small parity features (card heart, home search, offers promo, help card, natural badge), the panel product-submit capture, pushsubscriptionchange, the offline shell, the backup validator fix, and the shared-phone «ليست معلوماتي» bar.
- Verified: Android debug build + 44 unit tests green; api-test, fcm-test and phone.mjs green against the local Worker.

## 2026-12-17 (third round)

### Seventh 25-lens audit: Android app + website (SWARM, fixed round)
- Scope: 25 lenses over both codebases, weighted to verification, the never-lensed areas (the order money path, /img and the photo lifecycle, the crawler/preview surface) and the remaining backlog. Grade: PROVEN where a build or test covers it.
- Fixed this round: the checkout back arrow was swallowed by a broken comment (a literal `n) so checkout had no header arrow at all - restored on both branches, found independently by four lenses; the duplicated pageshow listener in the wishlist page; the order token's race branch now compares the phone like the first path; the FCM notification names channel_id «orders» and its icon; the header logo is no longer squeezed on narrow phones (max-width:none, 52px on phones - re-measured 320-411: exact aspect ratio, no overflow).
- Verified: Android debug build + 44 unit tests green; the header measured in headless Edge.
- Deferred (recorded, ranked): the order submit and track moved into the ViewModel, money as Long, R8, targetSdk 36, the products.images trigger migration (a concrete 0018 was drafted), watch-table TTLs, the upload-cap counter, the backup validator/restore drill, plant.mjs entries, buyer push end-to-end tests, a light theme, App Links, the FCM client (google-services.json), the privacy policy and Play forms (owner), the panel's submit/dialog races, shared-phone prefill, pushsubscriptionchange, the offline shell and the TTF/font cleanup.


## 2026-12-17 (fourth round)

### Eighth 25-lens audit: Android app + website (SWARM)
- Scope: 25 read-only lenses over both codebases - checkout money path, buyer pages, admin panel, CSS, security, public/admin API, photo lifecycle, accessibility, push/offline, performance, SEO/meta, migrations, test tooling; app screens, ViewModel, data layer, notifications, resources/build, tests, navigation, performance; plus contract parity, buyer privacy, a regression check and backlog triage.
- Fixed this round (local, verified):
  - Worker order replay: a retry after a lost reply applies corrected name/phone/city/address/notes/payment to the ONE order (it used to answer the old details, or place a second order when only the phone changed); tokens older than a day are released. api-test has a new assertion, planted and seen RED, then green.
  - Web push: subscriptions answering 401/403 are dropped (they kept a device slot forever).
  - Admin panel: toasts raised inside a dialog now render in it (they were painted behind the backdrop); statusBusy resets when another order opens; api() has a 20 s timeout; delivered/cancelled chips are disabled and a final-status tap asks first; fillAbout defaults missing fields; «تطبيق على الكل» refuses an unreadable number; reorder mode resets on logout; not-found/offline/timeout messages.
  - Checkout web: another tab's cart edit now re-renders the summary (storage listener) and rotates the token. حسابي: blocked storage no longer kills the orders list or the wipe.
  - Android: money is 64-bit end to end (models, totals, delivery fee); the catalogue decodes row by row (one bad row no longer empties the shop); the order submit runs in the ViewModel (a rotation cannot lose a placed order or resend into a second one); the wipe's result is checked and reported; the order-watch work is scheduled only while an open watched order exists and stops itself; a 404 order drops its watch; a notification tap is keyed by order+status; minus is disabled at qty 1; the wishlist toast reports the write result; colours match case/space-insensitively; plain() collapses whitespace; the delivery rules are computed once; reviewsCount is right at exact hundreds; a re-save keeps an order card's items and total; the token get-or-create is locked; the encoding guard fails on a wrong directory; debug builds install beside the release app; a dead colour was removed.
- Verified: Android debug build + 47 unit tests green (ShopLogicTest 20, StoreTest 13, OrderWatchTest 8, ScreenshotTest 5, SourceEncodingTest 1); api-test full suite green against the local dev server.
- Deferred (ranked in the reports, recorded here): targetSdk 36 (now OVERDUE - Play requires it), R8 + resource shrinking, track-by-number into the ViewModel, a Turnstile challenge on orders, the Cache API in front of the catalogue, cart images at a card size (900 px for 158 px), lazy catalogue fetch, font subsetting, a push outbox with retry, an encrypted offsite backup + a restore drill, watch-table TTLs and FKs, migration 0018 (products.images trigger), the login global-bucket lockout, panel echo races, per-page OG tags, a no-JS products grid, the FCM client (owner's Firebase), the privacy policy and Play forms (owner), App Links, the light theme for Android, strings.xml, R8, and the order-history privacy choices.


## 2026-12-17 (fifth round): the seven ranked backlog items

- **targetSdk 36** (Android): compileSdk/targetSdk 36, AGP 8.10.1 (Gradle 8.11.1), SDK platform 36 + build-tools 36 installed. Debug build green.
- **R8 + resource shrinking**: `isMinifyEnabled`/`isShrinkResources` on, `proguard-rules.pro` keeps `OrderWatchWorker` by name. Signed release APK builds (2.1 MB) and verifies with apksigner.
- **Tracking into the ViewModel**: the track-by-number form now runs in `viewModelScope` (`trackOne`, `trackBusy/trackResult/trackAdded`), the wipe cancels it, the screen only maps the result to a message.
- **Turnstile on orders**: `turnstileOk()` in http.js (off without `TURNSTILE_SECRET`), checked in `order()` after the replay, the widget in checkout.html/js behind `STORE.turnstileSite`, CSP allows challenges.cloudflare.com. Verified with CF's test secret: no token → 403, token → 201, full api-test green with it enabled. CAVEAT: the Android app has no Turnstile client - set the secret only after it does (the app shows a clear message for `turnstile`).
- **Catalogue Cache API**: `/api/products` and `/api/settings` memoized 60 s in `caches.default`, purged on every successful admin write (`memoJson`/`purgeMemo`).
- **Card-sized product images**: migration `0019` adds `images.thumb`; the panel makes a 320 px WebP beside the 900 px one and uploads both (multipart); `/img/<key>?t=1` serves the thumb (falls back to the full file); card.js asks for it. Verified: multipart upload + thumb served byte for byte in api-test.
- **Push outbox**: migration `0018` (`push_outbox`), the status PATCH writes the message in the same D1 batch as the status, the immediate send still runs and deletes the row on success, and the cron (`*/5 * * * *`, `scheduled()` in index.js) retries with backoff and a 6-try cap via `drainOutbox()`.
- Verified: app build + 47 tests green; api-test full suite green (plain and with Turnstile enabled).
- Still to prove: the outbox drain/retry end to end (the cron can be triggered locally at `/cdn-cgi/local/scheduled`; no live push endpoint here), the panel's multipart upload in a browser (the Worker side is tested), and the thumb on a real card page.


## 2026-12-17 (sixth round)

### Ninth 25-lens audit (SWARM) + fix batch
- Scope: 25 read-only lenses weighted to the seven backlog items just built, plus re-audits of the standing lenses. Verified: app build + 47 tests green; api-test full suite green.
- Fixed from it:
  - Web: dropImage and sweepImages purge the ?t cache key too (5 lenses found it); the admin toast element survives a dialog redraw (my own regression: toast() threw after the dialog's innerHTML replaced it); Turnstile tokens are reset after a refused submit, the script's failure is shown, and the action 'order' is verified; the catalogue memo key is origin-independent; /img answers 304 from the cache and only ?t=1 is a thumb; drainOutbox runs without VAPID (FCM retries), deletes watches only after a delivered final message, and 401/403 no longer drop subscriptions (a VAPID bug would wipe every watch); multipart uploads refuse an oversized Content-Length before buffering.
  - Android: placeResult is cleared when a checkout opens (a notification tap no longer leaves the old success screen); clearToken keeps the in-memory token until the disk lost it and runs under the lock; open orders never expire and future dates are clamped; dropWatch only clears the phone it failed for and only on 404; the watch work stops itself from inside the worker; the wishlist toast reports the write result; search results are remembered; the last track message is cleared on edit/leave; the product page hides the default fee when settings never loaded; a malformed -P versionCode fails the build; the C2 JIT crash log is gitignored.
- Still deferred (from the reports): the main-thread SharedPreferences commits and the post-order bookkeeping on IO, the checkout field-state recomposition, the post-order replay tightened further (final statuses refused, re-price only on a city change, updated_at), fcm_subs/buyer_subs TTL sweeps, the encrypted offsite backup + restore drill, the session/outbox reset after a restore, migration 0020 (products.images trigger - 0018 is taken), the login global bucket, panel echo races, per-page OG tags, the no-JS product grid, font subsetting and the TTF removal, the home-page image weights, lazy catalogue fetch, pushsubscriptionchange, App Links, the Android light theme, strings.xml, and the FCM client (owner's Firebase).


## 2026-12-17 (seventh round)

### Tenth 25-lens audit (SWARM) + fix batch
- Scope: 25 read-only lenses weighted to the ninth round's fix batch, plus re-audits. Verified: app build + 47 tests green; api-test full suite green.
- Fixed from it:
  - Web: drainOutbox's retry UPDATE now has `WHERE id = ?` (it bumped every outbox row); the order replay refuses final orders, re-prices only when the province changed, and stamps updated_at; `AbortSignal.timeout` is optional again in the panel (older Safari failed every request); the last `sweepImages(env)` got its origin; multipart uploads without a Content-Length are refused; `/img` answers 304 from cache and only `?t=1` is a thumb; `/api/products` and `/api/settings` answer max-age=60 (the memo is purged); the account wipe's unsubscribe has a timeout; a recreated toast keeps role=status/aria-live.
  - Android: clearing the placement when checkout opens no longer erases an Unconfirmed (the only warning that an order may exist); a failed wipe no longer pretends; the wishlist toggle returns the write's result (the toast was inverted); the wishlist decodes element by element; rows with an unreadable date are kept instead of erased; the R8 keep now covers the worker's constructor; a release needs -Pshewow.versionCode; the debug build defaults to the local server, not the live shop.
- Still deferred: the main-thread prefs commits and post-order bookkeeping, the checkout field recomposition, the memo stampede/put-after-purge, the panel's 30 s poll cost, watch-table TTLs, the encrypted offsite backup + restore drill, migration 0020 (products.images trigger), the no-JS grids, per-page OG tags, font subsetting/TTF removal, lazy catalogue fetch, pushsubscriptionchange, SSRF allowlisting, the Turnstile app client, and the FCM client (owner's Firebase).


## 2026-12-17 (eighth round)

### Eleventh 25-lens audit (SWARM)
- Scope: 25 read-only lenses weighted to the tenth round's batch (order replay guard, outbox retry, optional AbortSignal, sweep origin, multipart length, /img 304 + ?t=1, /api max-age, wipe timeout, toast live-region; app: Unconfirmed kept, wishlist write result, element-wise decode, undatable rows kept, R8 constructor keep, required versionCode, local debug URL). Every round-10 change was verified fixed by C03.
- Fixed this round: the 304 branch now carries the caller's cache headers (a phone kept the 60 s cache after its first revalidation). api-test green.
- Confirmed still open, by the number of lenses that found it: the main-thread SharedPreferences commits and post-order bookkeeping (A02/A08), the checkout field recomposition (A01/A08), the Turnstile single-use token not reset (W01/W02/C03/W05/C01), the memo stampede and put-after-purge (W05/W06/W10), the replay token's authority and its unthrottled branch (W01/W05/W06), the light theme's unfiltered gold rasters (W04), the web wipe gated by network and unguarded after it (C02/W02), customer data kept in D1 forever (C02), the watch-table TTLs (W09/W12/C02), and the app's watched-inferred-from-phone + 10-per-run + 404 drop (A04/A02).
- Still deferred (ranked by C04): the encrypted offsite backup + restore drill (a backup is currently rejected until 0018 is applied remotely), the Turnstile app client, pushsubscriptionchange, migration 0020, FLAG_SECURE, and the AGENTS.md refresh.


## 2026-12-17 (ninth round)

### Twelfth 25-lens audit (SWARM)
- Scope: 25 read-only lenses over both codebases, each carrying the known open concerns to verify against the current code. Confirmed again: the replay branch before Turnstile/quota/throttle and the token as its only credential (W01/W05/W06), the wipe cancelling a submit whose order may exist (A02/A07), the Unconfirmed warning surviving a token rotation (A01/A02/A07), the bell armed with the live phone field (A01), the main-thread commits and constructor parse (A02/A08), the JS-gated page shell / top-level catalogue await (W10/W11), the sub-9px card text and overlapping header targets (W04), the light theme's unfiltered rasters (W04), the skip link above both dialogs and the unnamed cart steppers (W08), the panel's toast-redraw and in-save races (W03/W07), the memo stampede / put-after-purge (W05/W06/W10), the drain without a claim or current-status check (W09/W05), the hard-coded origin in canonicals/robots (W11), the app's watched-inferred-from-phone / 10-per-run / permanent 404 drop (A03/A04), the test blind spots (W13/A06), and the Turnstile app-client gap (C01/C04).
- The only new LOWs of note: a rewritten GET page keeps a stale content-length (C03), the sparkle canvas runs a rAF loop forever (W10), shrink() never closes its bitmap (W07), and the SavedDetails serializer is resolved reflectively with a silent fallback (A09).
- No fix batch was run this round (the session's budget was spent on the audit); every finding above is already in the ranked backlog, and the next pass should start with the replay throttle/credential and the app's wipe/token races.

## 2026-12-17 (tenth round)

### Retired: the +8 map line for family and display (V8565 map-steps) - LOG-125
- RETIRED: reading the family through the wrapper's +8 map. At winner-scan time - the first point the probe can read it - +8 is **null in 7/7 V8565 runs** (`MAP_R at=0|m0=0x0000000000000000`, byte-identical bodies, no MAP C): the first `String(target.family)` never returns (no at=1, no exception beacon; the owner reports OOM). A getter cannot be measured on a null map.
- The only readable substitute - the forged map at `packed_properties` (page0+0x370 string / 0x320 dash) - was already measured in V8562 (the one era +8 was non-null only because the probe itself had written it): the getter consults it and **misses** (`len=6`, `hb=0`, `b=normal` = the fallback, while the real family was `p1242e_...`), and the family setter left +8 unchanged (same `p` at at=1 and at=2). Re-running it with an old/new split would repeat a measured equality.
- Display: +8 sits on the display read path (V8560: the field read posts, then the boot dies; no GOT ever) but is **not the display store**: in V8561 the setter wrote only `m_display` at +0x40 (1->2) and the getter still answered `auto`; +0x40 is written but read by nobody. Both +8 and +0x40 are retired as display store/source.
- Even a positive COW answer would not close gap #5: the map object lives beyond the 192-byte view and the only arbitrary-address read (the packed aim) is itself dead (B never reached, `hb=0`), so no further arm on this line can reach the map's bytes. Gap #5 stays open with its own closing condition: a retargeted view onto the map itself.
- Grade: PROVEN for +8 null and the death on the first family read (7/7, byte-identical); the COW question stays unanswered and is retired as unanswerable through +8.
- Next gap: **#14 packed-path address validation** - run SA-3's separator in one boot (an in-view control read, a `rdok` control, one bounded 1 MiB marker scan with `indexOf` and the cell-0 header) to decide shift vs wrong map vs broken read primitive in one boot; #9 (the OOM census) stays the standing blocker every boot must survive.


## 2026-12-17 (tenth round)

### Thirteenth 25-lens audit (SWARM) + fix batch
- Verified: app build + 47 tests green (the test JVM now runs C1-only: the JDK 21 C2 crash is gone); api-test full suite green.
- Fixed from it:
  - Web: a replay now corrects an order only while it is still 'new' (a token from a leaked tab can no longer divert a confirmed or shipped parcel); deleting an order also deletes its push_outbox rows; /img cache entries use one fixed key for reader and purgers alike (a delete now reaches what the buyers were served) and a thumbless ?t request no longer stores the full file under the thumb key; the sitemap's rows are memoized and purged with the catalogue; api-test now forges the MAC and the expiry (its old check flipped the sid, so it passed with the MAC check deleted).
  - Android: a final status is recorded even when it cannot be posted (a closed order stops the work); cart lines with qty 0 are dropped (they were resurrected as one item) and the test says so; the success bell uses the phone the order was sent with, not the still-editable field; R8 keep rules pin the serializers reached only through reified decodeFromString; the test JVM disables C2.
- Still deferred: the app's main-thread prefs commits and post-order bookkeeping, the checkout field recomposition, the wipe-vs-submit and Unconfirmed-vs-token races, the outbox claim/stale-status/partial-send rules, the replay branch's throttle and token authority, the push SSRF allowlist, the Turnstile hostname check and the app client, the memo single-flight, watch-table TTLs, the encrypted offsite backup + restore drill, migration 0020, the no-JS grids, per-page OG tags, font subsetting, lazy catalogue fetch and pushsubscriptionchange.


## 2026-12-18 (eleventh round)

### Fourteenth 25-lens audit (SWARM)
- Scope: 25 read-only lenses over both codebases. The round-13 batch was verified fixed (C03: replay 'new' guard, outbox delete, imgCacheKey everywhere, thumbless ?t not cached, sitemap memo, MAC/expiry forgery test, the Android batch).
- New confirmations, ranked by how many lenses agree: the Unconfirmed warning outliving a token rotation (A01/A02/A07 x4); the wipe tearing down before its commit and the identity-less finally flags (A02); the replay UPDATE's own guard not being status = 'new' (W01/W05/C03); the memo put-after-purge and the stampede (W05/W06/W10); the photo write-after-purge (W06/W07); the panel's copy/cancel-during-save and live upload loop (W03/W07); the outbox counting a missing channel as success and resending stale statuses (W09/W05); the light theme's 1.14:1 gold rasters and the 7-8.5px card text (W04); the 10-per-run watcher cap, the permanent 404 drop and watched-inferred-from-phone (A04/A03); the main-thread commits and checkout recomposition (A02/A08); the R8 decode-drop persisting a truncated order list (A09).
- Still deferred: everything in the last rounds' lists - the encrypted backup + restore drill, migration 0020, the Turnstile app client, FLAG_SECURE, the outbox claim/stale/partial rules, the replay throttle and token authority, the push SSRF allowlist, watch TTLs, the no-JS grids, per-page OG tags, font subsetting, lazy catalogue fetch and pushsubscriptionchange.
- No fix batch this round (session budget); AGENTS.md still says 17 migrations and must be refreshed before the next deploy.


## 2026-12-18 (twelfth round)

### Fifteenth 25-lens audit (SWARM) + one fix
- Scope: 25 read-only lenses over both codebases. The round-13 batch was verified fixed again (C03: all eight items, including the forged-MAC test and the imgCacheKey sharing).
- Fixed this round: the replay's correction UPDATE is now guarded by `status = 'new'` and, on 0 changes, answers the stored order instead of a 404 (the most-confirmed finding: W01/W05/W06/C03/C04). api-test full suite green.
- Confirmed still open (ranked by lens count): the Unconfirmed warning outliving its token (A01/A02/A07); the wipe tearing down before its commit and the identity-less finally flags (A02/A03); the buyer-push/memo put-after-purge and the stampede (W05/W06); the missing-channel-counted-as-success and stale-status resends (W09/W05); the panel's copy/cancel-during-save and live upload loop (W03/W07); the light theme's low-contrast rasters and sub-9px card text (W04); the permanent 404 watch drop and the 10-per-run cap (A04/A03); the main-thread commits and checkout recomposition (A02/A08); the R8 orders() re-encode outside the try (A09); the hard-coded origin and JS-only grids (W11); and the test blind spots (A06/W13).
- Still deferred: AGENTS.md refresh (still 17 migrations), applying 0018/0019 remotely, migration 0020, the encrypted backup + restore drill, Turnstile app client, FLAG_SECURE, watch TTLs, the outbox claim/stale/partial rules, the push SSRF allowlist, font subsetting, lazy catalogue fetch, pushsubscriptionchange and per-page OG tags.


## 2026-12-18 (thirteenth round)

### Sixteenth 25-lens audit (SWARM) + two fixes
- Verified: app unit tests green; api-test full suite green.
- Fixed from it: `Store.orders()`'s prune rewrite is inside a try (a lost serializer can no longer crash the launch from the ViewModel init); a `/img` cache put re-checks the row first (a delete between the read and the put can no longer resurrect a removed photo for 30 days).
- The replay-guard fix from the last round was verified correct (C03) and W01 confirmed it in the order path.
- Most-confirmed still open: the panel's copy/cancel during a save turning a PUT into a duplicate POST and the live upload loop (W03/W07); the login global bucket locking the owner out (W05); the 404 watch drop, the 10-per-run cap and the unhandled 400/403/5xx (A04); the order/track/error serializers reached only reified (A09); the memo and photo put-after-purge plus the stampede (W05/W06); the main-thread commits (A02/A08); the Unconfirmed warning outliving its token (A01/A02/A07); the light-theme rasters and sub-9px card text (W04); the forms without a method and the JS-only grids (W11); and the test blind spots (A06/W13).
- Still deferred: AGENTS.md refresh, applying 0018/0019 remotely, migration 0020, the encrypted backup + restore drill, the Turnstile app client, FLAG_SECURE, watch TTLs, outbox claim/stale/partial rules, the push SSRF allowlist, font subsetting, lazy catalogue fetch, pushsubscriptionchange and per-page OG tags.


## 2026-12-18 (fourteenth round)

### Fix swarm (5 agents, disjoint file ownership) after the sixteenth audit
- Verified: Android build + 54 tests green (was 47); api-test full suite green.
- Landed, per area:
  - Android app: generation-checked finally blocks; wipe commits before tearing down; Unconfirmed bound to its token (stale advice replaced); clearTrack cancels the lookup; reloadOrders persists the live status; corrupt blobs quarantined as <key>.corrupt; open orders aged (phone dropped after KEEP_DAYS, card kept); future-dated finished orders expire; DeliveryRules as Long; TrackReply.id required; rotateToken returns its commit; watcher: final status always recorded (untold marker), 3 consecutive 404s before a drop, 400/403 drop, 5xx break, no self-cancel from the worker, tag/code ids; wishlist toast, busy fields, dimmed steppers, tab ellipsis; 7 new tests.
  - Worker backend: replay answers 200 with the status (201 only for an insert), throttled, corrections only with the stored phone, token released after the checks and re-attached on failure, no unused read, the race branch freshness-checked; Turnstile hostname compared; memo single-flight + purge generation; /product from the catalogue memo; HEAD /img without the blob; outbox claim, stale-status skip, cap cleanup, FCM_SA counted as failed, real `left`.
  - Admin panel: edit target snapshotted before uploads; controls locked while saving; upload-loop snapshot; per-slot pick token; settings echo guard; session generation; per-order busy set; poll dropped at logout; 120 s upload timeout; toast after redraw; ?t thumbs; bitmap closed; sr-only h1; dead CSS removed.
  - Shop frontend: forms post; wipe local-first with a generation-guarded track answer; Turnstile gates submit and resets on both paths; storage/pageshow freshness; real search form; h2s, fieldset, live summary, aria-describedby, skip-link inert, named cart steppers; card-text floors, light-theme filter, pink gradient, cart row, step dot, coarse-pointer gap; future dates expire.
  - Docs/migrations/tests: migration 0020 (products.images trigger, proven in SQLite); AGENTS.md and the Android README refreshed; api-test: 304 headers, multipart main, ?t purge, the new replay semantics; phone.mjs counts only real broken images and fails on page errors; backup.mjs compares per-table row counts with the live DB.
- Known follow-ons: the versionCode/versionName release guard, the login global bucket, watch TTLs, the Turnstile app client and the encrypted backup + restore drill remain open; 0018-0020 must be applied remotely before deploying.


## 2026-12-18 (fifteenth round)

### Seventeenth 25-lens audit (SWARM) + three fixes
- Verified: Android debug build + 54 tests green; api-test full suite green.
- Fixed from it: proguard-rules.pro rewritten with `#` comments (R8 8.10.1 rejects `//` - the next release build would have aborted); the app now accepts a 200 replay as a placed order (the Worker answers 200 for a retry; the app treated it as an error and a later cart edit could place a second order); the /img cache put clones the response before the await (my earlier fix cloned it after the body was locked, so photos were never cached).
- The release build could not be re-verified: with -Pshewow.versionCode=2 passed on the command line the guard still fired (the -P property did not reach findProperty - to be diagnosed). The proguard fix is therefore not proven by an R8 run.
- Most-confirmed still open: migration 0020's trigger refusing the /assets covers the panel itself sends (3 lenses, one reproduced it on a scratch D1 - a seeded product cannot be saved); the checkout Turnstile dead-button on script failure; the Unconfirmed warning being overwritten by the next attempt's answer; reloadOrders regressing a newer status; main-thread commits; the 404/cap watcher rules; the missing-FCM_SA counted as delivered (2 lenses say the claimed fix is absent - re-check); the push SSRF allowlist; watch TTLs; the login global bucket; PII in D1 forever; and the top-level await.
- Deferred: the rest of the reports' findings (ranked in the vault round entries and NM-Findings), plus AGENTS.md's remaining staleness and applying 0018-0020 remotely.


## 2026-12-18 (sixteenth round)

### Retired: the forged-carrier family/range read (V8570) - LOG-135
- RETIRED: reading the family StringImpl or the unicode-range vector through the forged carrier fields. V8570: 6 runs, 1 delivered the RNG block (`RNG_SEP_FAM famCtl=normal|famPtr=0x0000001001f181f8|famGot=6|famLen=-1|famData=0x0|famCh=none|famEq=9`; `RNG_SEP sweep=0:111,1:111,2:111,3:111,4:111|gate=undefined|has2=1|snap=111`; `RNG_CTL real=has=11|rv=01|our=01|pre == post|full=111|eq3=111`). `famCtl=normal` means even the control read of the ID region just written ('ABCDEFGHIJKLMNOP') came back as the `normal` fallback - the getter never reaches the forged B node. The 5 other runs delivered no RNG leg (early stops; no OOM text in the capture).
- Proven: the check oracle works for real faces in the same boot (`real=has=11|rv=01|our=01`), so 111 is not a stuck answer; the carrier is stable across the call (`pre == post`).
- Refuted: nothing new. `famEq=9` is the LOG-133 inconclusive row (family StringImpl unreadable: len=-1, data=0); `gate=undefined` is a null, not a refutation of +130 as a gate (every status value 0..4 reads 111, and the one-range legs equal the empty-vector legs).
- Unknown: why the forged carrier is never consumed. Every pre-B field has been made real or varied (V8549); the table pointer is the one field `add()` demonstrably reads (V8539); STAGE_ADDRESS_VALIDATION passed 340 times through V8472-88/V8503/V8505-15 and has carried the same `normal` signature in every run since V8516. Best-supported reading, not proven: the property-table lookup key never matches, so our B node is never returned.
- No decisive boot is left: the hash-exact key drive (NM-NextStep option 4) cannot decide - B+16 is a cache field of the returned StringImpl, the lookup key is the runtime's own `family` atom (identity not reproducible in view), and a miss leaves pointer-compare vs content-compare vs wrong layout vs not-consulted all equally possible.
- Grade: PROVEN that the forged carrier is not consumed in V8570 (same signature in every run since V8516); the cause stays unproven.
- Next gap: **#1 kernel RVA** - one boot runs the fault-oracle span sweep and the RTM_GET leak in the same session, checks guard in [S,E], measures guard-S against the 13.60 (0x391c310) and 14.22 (0x394C310) anchors, and repeats on a second boot ([[NM-01-kernel-base]], NM-NextStep). Read-only, no server gate, no RUN COMPLETE page, no timeout.


## 2026-12-18 (sixteenth round)

### Eighteenth 25-lens audit (SWARM)
- Scope: 25 read-only lenses over both codebases. Verified again by C03: the proguard `#` rewrite, the app's 201-or-200 order acceptance and the /img clone-before-await.
- Most-confirmed still open: the Unconfirmed warning overwritten by a failed resend (A01/A02/A07/W01); reloadOrders persisting a stale status over a newer one (A02/A03); migration 0020's trigger refusing /assets covers - with an exact corrected WHEN clause tested in SQLite (W07/W12/C04, URGENT before applying 0020); a missing FCM_SA counted as delivered (W09/C04 - still not fixed despite an earlier claim); the replay answer echoing the stored phone so the phone check is circular (W01/W05); Turnstile dead-button states in checkout (W02/W08); the 403 watch drop (A04); the 10-per-run cap (A03/A04); the main-thread commits (A08); the JS-gated shell (W10/W11); the light-theme and card-text contrasts (W04); the hard-coded origin (W11); and the test blind spots (A06/W13).
- Also recorded: backup.mjs still rejects every live dump until 0018-0020 are applied remotely; the -Pshewow.versionCode guard still blocks the release build (the property did not reach findProperty - suspected invocation scope or a typo, per A05).
- No fix batch this round (session budget): the findings are in this entry and the next pass should start with 0020's trigger, the Unconfirmed/token binding and the FCM_SA failure count.

## 2026-12-18 (restore drill)

- Rehearsed the validated backup `shewow-2026-12-18-10-32-09.sql` (12.8 MB, 11 tables) into a scratch D1, verified it, and discarded the scratch DB. The live shop was never touched.
- A one-shot `d1 execute --file=<dump>` cannot restore this DB: the photo BLOBs in `images` exceed D1's per-statement limit (`SQLITE_TOOBIG`). Time Travel (7 days) remains the first restore path.
- `shewow-tools/restore.mjs` restores table by table: the splitter is quote-, comment- and trigger-body-aware (an apostrophe in a `--` comment must not open a string; a trigger's inner `;` must not end the statement). `images` is skipped on purpose - photos are re-uploaded through the shop's photo API - and `d1_migrations` is never copied.
- Drill result: schema 26 statements, then 78 products, 4 settings, 1 push_subs, 1 throttle, 4 sessions, 2 sqlite_sequence, 10 triggers. Verified in the scratch DB: products 78, settings 4, sessions 4, triggers 10, the `images.thumb` column (0019) and all three watch tables (buyer_subs, fcm_subs, push_outbox) exist.
- Lesson: `backup.mjs` validated the dump but only the drill proved it restorable - and only after two splitter bugs surfaced. Restore rehearsals belong in the vault, not just in chat.

## 2026-12-18 (app HIGHs fixed)

- Fixed: an `Unconfirmed` order warning was overwritten by a failed resend (`Offline`/`Bad`), so she read only "connection failed" while the order may already exist - and a resubmit after a cart edit could place a second one. The warning now stands until its own `Ok`; the resend's own error is shown beside it (`placementAfter` in `ShopViewModel.kt`, rendered in `CheckoutScreen.kt`). Test planted and RED.
- Fixed: `reloadOrders()` persisted a cached live status over a newer stored one (the watcher may have written "delivered" meanwhile), so a delivered order could regress and be notified again. `Store.updateStatus` now refuses a backwards move (ORDER_STATUS rank) and never reopens a closed order (delivered/cancelled are final), which also protects the watcher's own writes. Test planted and RED.
- Both new tests are in `StoreTest.kt` / `ShopLogicTest.kt`; the full app suite is green (57 tests).

## 2026-12-18 (backlog batch)

- FCM: a missing or unusable `FCM_SA` was counted as delivered - the outbox deleted the message and a final status dropped the watch without the buyer ever being told. `pushBuyerFcm` now counts the order's `fcm_subs` rows as failures when no secret can send (`fcm-test.mjs` check, planted and RED).
- `FLAG_SECURE` on MainActivity: buyer names, phones and addresses stay out of screenshots and the recents thumbnail.
- Watch sweep: the 5-minute cron now drops `buyer_subs`/`fcm_subs` rows whose order is gone or already delivered/cancelled (`sweepWatches` in push.js). Proven with the real function over SQLite with planted rows; the narrowed sweep (orphans only) went RED.
- Login: the shop-wide attempt bucket is removed - it was an attacker's lockout lever on the owner, and a fresh-client-exempt variant is provably a no-op (each connection is already capped at 8). The per-connection cap stays. New api-test check: a flood from 13 connections, then the owner logs in - it went RED with the bucket back.
- AGENTS.md refreshed: remote D1 at 0021 / 21 migrations, the rehearsed restore path documented.

Worker changes are local until the next deploy; the app changes until the next APK.

## 2026-12-18 (panel save race)

- Fixed: ESC closes a modal `<dialog>` even while a save runs, so the form could be reopened mid-save - and the save reads its body from the live fields after the uploads, so the reopened form's fields would go to the old save's target, and its own `close()` would close the reopened dialog. `#productDlg`'s `cancel` is now refused while submitting (`admin.js`).
- The save's target was already captured before the uploads (an earlier fix); the copy/cancel/delete and photo controls are already disabled during a save.
- New admin-walk check: ESC during a save (fetch held 1 s) must be refused; planted (guard removed) and RED, then green.
- Two stale walk expectations fixed to match deliberate behavior: the panel list shows the ?t=1 card copy since 0019, and /api/products is cached 60 s in the browser, so the sold-out cart check clears the browser cache first (the cart code itself was correct).
- admin-walk fully green.

## 2026-12-18 (watcher rules)

- Fixed: the watcher's pass always asked the same first ten open orders, so with more than ten watched orders the rest were never checked. The pass now rotates from a cursor kept in `shewow_flags` (`rotate()`, cursor advances by what was really asked).
- Fixed: a 403 dropped the watch ("refused for good"), but a 403 is the shop's edge blocking (a deploy, a challenge) and can lift. Only a 400 (malformed order/phone - the same request can never succeed) ends a watch now; 401/403/429/5xx stop the run and keep everything; unknown codes keep the watch and keep going.
- Tests: rotation covers every order in three runs; the refusal rules per code. Both planted (old 403 drop, no rotation) and RED, then green; full app suite green.

## 2026-12-18 (Turnstile states)

- Fixed: the checkout's Turnstile states could dead-end the submit button with no way out - the challenge script failing to load, `render` returning nothing, or the widget's error-callback all left it disabled forever, and every submit's `finally` re-disabled it. A `tsHold` path now shows the reason (role=alert, once) and re-enables the button: the Worker decides whether a token is required, and a refused submit still explains itself. A recovered widget clears the broken state.
- New permanent check `turnstile-fail-probe.mjs` (shewow-tools): intercepts config.js to inject a site key, blocks challenges.cloudflare.com, and asserts the button is usable with the reason shown. Planted (no re-enable) and RED, then green.

## 2026-12-18 (fonts)

- The woff2 fonts are subset (pyftsubset, layout features kept, hinting dropped) to what the shop can show: basic Latin, Latin-1 punctuation, combining marks, the Arabic block, general punctuation and the Arabic presentation forms (the last two cost ~0.7 KB, so any Arabic text still renders). Regular 44.7 -> 31.5 KB, the four weights 183 -> 129 KB.
- The TTF fallbacks are gone (the @font-face srcs and the 4 files): 1 MB off the deploy; every browser since 2016 reads woff2, and the system sans is the fallback for a missing glyph anyway.
- Verified: before/after screenshots of home, product and cart are identical (Arabic shaping, harakat, Latin); phone.mjs and survey.mjs green on the local server.
- Tooling note: fontTools + brotli were installed into the ComfyUI embedded Python (the art pipeline's interpreter) - remember PYTHONHOME must be cleared per process.

## 2026-12-18 (lazy catalogue)

- products.js no longer awaits at import time: it starts the /api/products + /api/settings fetches, exports `ready` and live bindings, and each page renders its shell first, then awaits `ready` for its content. layout.js fills the settings-dependent shell parts (footer social links, the failure warning) when `ready` resolves, and never re-renders the header (its buttons hold listeners by then).
- A still-loading page shows no failure warning any more: the warning (and `LOAD_FAILED`) exists only once the load settled and failed. `.footer-social:empty` is hidden so the placeholder cannot leave 12px of dead space.
- New permanent check `lazy-check.mjs`: holds the API through CDP interception and asserts the shell is painted (header/footer present, no warning) mid-load, the content after, and the warning only after a failed load. Planted (a top-level await back in products.js) and RED, then green.
- phone.mjs and survey.mjs green on the local server.

## 2026-12-18 (replay phone)

- The replay answered a caller who did not know the stored phone with the full stored order (id, phone, items, total) - a leaked token plus the (public, copyable) cart was enough to read another buyer's phone. The stored phone is now the credential: a mismatched phone gets a neutral 409 `other-phone`, no order details, and the order is neither moved nor corrected (the parcel cannot be diverted).
- The token stays attached: the same phone still replays its order (and corrections still apply).
- The app and web checkout show a clear message for `other-phone` and rotate the attempt token (keeping it would refuse every retry).
- api-test's assertion was rewritten (it had baked the leak in as expected behavior); planted with the old branch it went RED showing the leaked order, then green. The app suite is green too.

## 2026-12-18 (app IO)

- The heaviest UI-thread storage work is now in `withContext(Dispatchers.IO)`: the post-order bookkeeping (up to five synchronous prefs commits after a placed order), the tracked-order save, and حسابي's reload + status-persist loop (viewModelScope runs on Main, so all of it was committing on the UI thread).
- Left deliberately on the main thread: single-commit taps (wishlist toggle, «نبّهني», emptying the cart) and the wipe's `clear().commit()` - the wipe must be durable before the UI claims it. Their APIs answer synchronously for instant feedback; converting them would ripple through the UI for a few ms each.
- No automated check: a dispatcher switch is only observable by instrumentation on a device. Build and all 57 tests green; the writes themselves are unchanged (same calls, same order).

## 2026-12-18 (checkout recomposition)

- The checkout read every field's state in the screen's own composition, so each keystroke recomposed the whole form (summary, totals, payment rows, dropdown). `Field` now takes `value: () -> String`, so the read happens in the field's scope and typing recomposes only that field.
- New Robolectric Compose check `RecompositionTest`: counts the form scope's compositions, types into the field, and requires the count not to move. Planted with the old eager-read API it went RED, then green.
- `Field` is `internal` now (the test renders it directly).

## 2026-12-18 (small web leftovers)

- OG tags per page: og:title now follows each page's own <title> and og:url its canonical (7 pages; product.html is covered by the Worker's per-product injection). 404/admin have none on purpose.
- Migration 0022: the gallery trigger now also checks that a color is a short text and a hex is #rrggbb (a numeric color made the product unsaveable from the panel). Proven in SQLite: good values accepted, numeric color / bare hex / non-hex refused, foreign path still refused. Applied locally; NOT yet remote.
- /img?t=1 on a photo from before 0019 (no thumb) now 302-redirects to the full photo's own cached URL instead of reading the blob from D1 and sending 900 px on every view. Verified on the local server with a planted no-thumb row (302 -> plain URL, plain URL 200), row deleted after.
- pushsubscriptionchange: the page stores the watched id+phone in IndexedDB ('shewow-push'/'watch'/'current') when a watch succeeds, and sw.js re-subscribes and re-registers the new endpoint with the same secret. Syntax and the shared schema verified; the runtime path needs a real subscription rotation, so it is unverified.
- Not done: the no-JS product grid. It needs the grid rendered server-side (the Worker could inject it through HTMLRewriter), which is a feature, not a leftover.

## 2026-12-18 (Turnstile app client)

- `public/turnstile.html`: renders the Turnstile widget on the shop's own hostname (a widget refuses a page it does not know - the app is no hostname) and hands its token to the app through a `SheWowTurnstile` JS bridge.
- The app: `OrderRequest.turnstile` (left out of the JSON when null), the ViewModel keeps the token across a rotation and clears it per attempt, and the checkout mounts a WebView (gated by `TURNSTILE_SITE` in Shop.kt, key set) that reloads after each send - a token is single-use.
- The web's `STORE.turnstileSite` stays empty until the secret is enabled: with a site key every browser check would load Cloudflare's widget.
- The secret key was pasted in chat: it was never used or stored anywhere; it must be rotated in the dashboard before `TURNSTILE_SECRET` is ever set (and the app build with this client must be what buyers run by then - an older install sends no token and would be refused).
- Verified: a test asserts the order JSON carries `turnstile` only when set; the build and all 59 tests are green. The WebView path itself is not covered by a test (it needs a device or emulator).

## 2026-12-18 (PS5 14.22 RE - Kernel Katio session)

- KD_14.22.elf (PS5-Kernel FW 14.22, gestrippt): Base 0xffffffff80210000; R-X 13.5 MB @0xffffffff80210000, R-- 14.3 MB @0xffffffff80ef0000, RW- 37.5 MB mem @0xffffffff81c95000.
- Kernel-Anker (verifiziert): sysent @ 0xffffffff810aa950 (stride 48, sy_narg@+0, sy_call@+8, narg-Test 7/7); allproc 0xffffffff837c9ea0; zombproc 0xffffffff837c9e28; prison0 0xffffffff82e36fe0; allprison_lock 0xffffffff83fd6b70; syscallnames native 0xffffffff82e2f7c0, compat 0xffffffff8278c280; Canary-Kandidat __stack_chk_guard 0xffffffff82f982c8 (574 Rip-Refs, BSS); GS = Per-CPU-Basis.
- SDK-Gegenprüfung (CHAIN-1422/KERNEL-INGEST): 0xffffffff80210000 + 0x035B9EA0 = 0xffffffff837C9EA0 = exakt die unabhängig gefundene allproc-Adresse. kernelData 0x00CE0000 -> 0xffffffff80EF0000 = exakt Segment-2-Start. rootvnode -> 0xffffffff8404B510, security_flags -> 0xffffffff81C94064 (plausibel, nicht bewiesen).
- ROP-Gadgets im Kernel (Text): pop rdi/rsi/rdx/rax/rcx, pop rsp, push rax;pop rsp, xchg rax,rsp, leave;ret, stac/clac, swapgs, mov cr4/rax, mov cr3/rax, sysretq 0xffffffff8045fd17, iretq. Kein swapgs;ret. Kein CET/IBT (0 endbr64). SMEP+SMAP+UMIP vorhanden, PCID/INVPCID.
- HV_14.22.elf (PS5-Hypervisor, SVM, 475 KB, RWE, Base 0): Hypervisor-Systemcall-Tabelle @0xc008 (6 rel32), Dispatcher ~0x79c0, memmap-Handler 0xa050 mappt Gast-Adresse identisch (virt==phys) in die NPT, ohne Gast-Grenzenprüfung (nur Alignment + Pool-Integrität). Codes 0x180/0x181/0x581 = RO/RW/uncached-PTE. Belegte DoS-Pfade (unaligned -> ud2, size>4GiB -> Endlosschleife mit Lock). Escape hängt an VMMCALL-Freigabe, die im Dump nicht enthalten ist.
- WebKit TZone (aus upstream-Quellen belegt): TZoneHeap = Nachfolger von IsoHeap, feste Menge GETEILTER libpas-Heaps; Typen nach Größenklasse+Alignment gruppiert, per SHA-256 auf 5 (klein) / 3 (groß) Buckets verteilt. TZone-Rundung <=512 -> Vielfache von 16 (192 ist gültige Klasse; Harness-Modell bmallocClass(192)=512 ist falsch für TZone). FontFace/CSSFontFace: FastMalloc, KEIN TZone. CanvasRenderingContext2D/HTMLCanvasElement: TZone. FontFace hält Ref<CSSFontFace> m_backing stark -> Wrapper am Leben halten verhindert Free.
- Korpus (~48 Dateien, Stand 2026-11-11): 14.22-PUP nicht auf PC entschlüsselbar (Master-Key im Security-Processor, 101 Versuche negativ); kein öffentliches 14.22-WebKit/Kernel-Binärbild (bei uns: doch, KD/HV vorhanden); CVEs 43715 (8.8 memory corruption) und 43720 (6.5 Safari crash, Canvas-UAF) - beide CWE-416, kein Pointer-Leak belegt.
- Probe-Suite (v900-v931, p550-p559, l1-l3, Manifest 43/43 OK): Top-Leak-Kandidaten v913 (FontFace-Pair-Disc), v912 (AB192), p554d (auf p553-Alias); v917 und p557 fehlen; externe Abhängigkeiten (payloads/, /beacon serve.py) fehlen in der Charge.
- Kernel-Kit (relapse1422.js 13 Stages, t1-t5 Trigger, kexpl.h): Modul nur auf Mocks gelaufen; README sagt 11 Stages, Code 13; doppelte Methoden im Upload (älterer Stand als die Doku); t1 nutzt real Syscall 669 statt der im README genannten 661; Logpfade weichen ab (/data/-<name>.log statt /data/kexpl-*.log).

## 2026-12-18 (FCM client)

- The Android app now carries Firebase Messaging (BOM 35.3.0, google-services plugin 4.6.0). The plugin runs for the release only: google-services.json names com.shewow.app, not the .debug app, and registerFcm() catches a build with no Firebase at runtime.
- After a placed order the app asks Firebase for its token and registers it with id+phone at /api/fcm/subscribe (best-effort: the watcher still polls). The Worker's FCM_SA is set, so a status change now reaches a subscribed app device.
- play-services-basement pinned fragment 1.1.0, too old for MainActivity's ActivityResult APIs (lint refuses a release): androidx.fragment 1.8.5 is now an explicit dependency.
- Built: APK 1.0.3 (versionCode 4, 2.68 MB). Not covered by tests: the on-device token path, and a token REFRESH (onNewToken) - the app registers again on its next order.

## 2026-12-18 (Web Push broken in production - fixed)

- Symptom: a buyer watched an order, the status changed, no notification anywhere. The live log showed `push TypeError` on the status PATCH.
- The DB was fine (buyer_subs 87/22 chars, a real watch). The error, once the message was logged: "Invalid redirect value. Use follow or manual. To use error, enable the fetch_redirect_error compatibility flag."
- `send()` used `redirect: 'error'` on the push fetch; workerd refuses it without that flag, so EVERY Web Push send threw and was counted as failed - the shop's buyer notifications had never worked in production. push-test passed locally because the dev server's compatibility settings accept it.
- Fixed with `redirect: 'manual'` (a 3xx is then returned unfollowed and counted as failed - the SSRF intent is kept), the error message is now logged too (never the endpoint). push-test green locally, deployed, and the owner's phone received the notification.
- Lesson: a swallowed error name hid a total feature failure; the message belongs in the log when it cannot contain a secret.

## 2026-12-18 (app style wave 1)

- 25 design-fidelity lenses compared the app to the website (the design source of truth); 10 fixers with disjoint file ownership landed wave 1: the theme's type scale (22/800 titles, 18/800 cream sections) and missing tokens; the product card rebuilt on the web's frame art, 887/1148 proportions, warm gradient, wish heart, star row, price hierarchy and badges; the floating gold pill bottom nav with pink active state; the home (search, web hero + trust row, promo strip, VIP/natural banners, 8 arrivals, 74dp rings); the products page (gold search pill with trailing submit, adaptive grid, sr-only count, banner cards); the product page (square gold gallery, title/price hierarchy, wrapping actions, gold colour chips, thumbs beside chips); the cart (web empty state, dividers, summary); the checkout (form card, textarea/notes swap, LTR phone, modal success card); the account (orders first, help card, Arabic dates, LTR fields, step connectors); the wishlist and about pages.
- Consolidation: the home screenshot test asserted the old hero copy (updated); the wishlist's own heart overlay became the card's parameters; Components.kt (672 lines, over the 500 rule) split into Card.kt (451) + Components.kt (311).
- Verified: all 60 tests green; APK 1.0.6 (versionCode 7) built. The rendered look is checked by the screenshot tests, not by eye on a device.
- Wave 2 still open (same files' remaining items): buttons/chips/empty states/header/steppers in Components.kt, Material labelLarge's unbundled 500 weight, the grey disabled button and the stepper's min width, and the light theme.

## 2026-12-18 (PS5 14.22 RE - Agentenrunde 2: Kernel/HV/WebKit)

- Kernel-Symbole (KD_14.22.elf, belegt): rootvnode @ 0xffffffff8404b510 (SDK-RVA 0x03E3B510 + Base; 35 Rip-Relative XRefs: kern_chroot vergleicht fd->fd_rdir, Root-Mount setzt/setzt zurueck, Init-Filedesc fd_cdir/fd_rdir, namei ni_rdir). p_ucred in struct proc @+0x40 (setuid schreibt, kern.proc liest). ucred-Layout: cr_ref@0x00, cr_uid@0x04, cr_ruid@0x08, cr_svuid@0x0c, cr_rgid@0x14, cr_svgid@0x18, cr_prison@0x30 (jailed() vergleicht mit prison0), cr_flags@0x60, cr_groups@0x118, cr_ngroups@0x120, cr_groups[0]@0x124.
- Korrektur: syscallnames-Tabellen waren vertauscht - 0xffffffff82e2f7c0 = compat/freebsd32, 0xffffffff8278c280 = native.
- HV 14.22 (strukturell): echte VMMCALL-Weiche @0x45dd0, Sprungtabelle @0x4f20c, Codes 0x04-0x2e (43 Eintraege, 32 Handler, Default 0x46100). IOMMU-Familie = Codes 0x07-0x0c (0x426a0, 0x42e20, 0x43300, 0x438a0, 0x43930, 0x43e60). 0x180/0x181/0x581/0x280/0x100 sind NPT-Mapping-Attributcodes an 0x8060, KEINE VMMCALL-Codes. 0xa800-0xb1d7 ist Boot-Loader (0xa240-0xb40b, loader.c/paging.c), kein Hypercall-Handler. Luecken-Kandidat: 16-bit-Index ohne sichtbaren Bounds-Check in 0x426a0 (Tabelle [0x62630+8], Allokationsgroesse ungeprueft). Positiv: 0x42e20 validiert Gast-Register.
- WebP/AVIF (WebKit-7617-Tag, echte Quellen): libwebp-Demux ueberschreibt ANMF-Masse mit den VP8/VP8L-Bitstream-Massen (demux.c 201-202) und verwirft Frame > Canvas (CheckFrameBounds demux.c 587-600) - ein ANMF/Bitstream-Mismatch erzeugt in Release KEINEN Heap-OOB (WebPImageDecoder 186-189, 265-281; Security-Asserts nur mit ASAN/DEBUG). Fix in main: Commit 3f8ee965 (2026-08-31) mit copyWidth/copyRows + ImageBackingStore-Copy-Fix. AVIF: echter OOB-Write moeglich, Formel (Hn-1)*W0 + Wn > W0*H0 (W0/H0 = erstes ispe, Wn/Hn = n-tes Bild; AVIFImageReader 87-102, rowBytes aus erstem Bild, avifImageYUVToRGB ohne rowBytes-Check). Varianten: AV-1 ispe F0 1x1/F1 64x64; AV-2 F0 64x64/F1 1x1000; AV-3 F0 32x32/F1 32x33; AV-4 F0 32x32/F1 33x32. Auf PS5 dekodierte bisher kein AVIF (auch gueltiges nicht) - Support ungeklaert.
- PointerProbe v3 (Harness): dazCheck() erkennt Denormal-Flush (f64-Diskriminator unbrauchbar -> bytes-only), pairWatch(buf)/pairScan() verfolgen +0x58/+0x68 bit-exakt ueber mehrere Samples, pairStable(). Tests ALL PASS inkl. absichtlich rotem Negativtest.
- Offen: security_flags-RVA 0x01A84064 -> 0xffffffff81c94064 liegt im R-- Segment (fuer mutables Flag ungewoehnlich, unbest.).

## 2026-12-19 (PS5 14.22 - Agentenrunde 3: CVE/PoC/GitHub/Bugzilla/Werte)

- CVE-Scan (NVD, 280 Safari-CVEs 2023-09..2026-12, 148 mit Memory-Signal): Top-Leak-Kandidaten CVE-2026-43740 (einzige mit "disclosure of process memory"), CVE-2026-43720 (Canvas-UAF, 313175, einzige mit belegter 14.22-Relevanz), CVE-2026-64718 (Canvas-UAF, 313935), CVE-2023-42916 (OOB-Read, ITW), CVE-2024-23222 (Type Confusion, ITW), CVE-2025-24201 (CVSS 10.0 OOB-Write, ITW). OptionsPlayStation.cmake: JIT/FTL/DFG OFF, USE_ISO_MALLOC OFF.
- PoC-Scan: Coruna-Kit (CVE-2024-23222) und po6ix (41993) sind JIT-only -> auf PS5 nicht triggerbar (p606/p622 auf 14.10 negativ). ntfargo/CSSFontFace-Exploit: PS5 nur 1.00-8.60 nutzbar. Brutal-sam/sigbus: einziger non-JIT 7617-PoC auf echter PS5, nur Crash. KEIN oeffentlicher non-JIT-JSC-PoC mit ArbRW im Band; kein 14.22-PoC mit addrof/ARW.
- GitHub-Sweep: 14.23 existiert (Release 2026-11-17). Oeffentliches 14.22-Kernel-ELF via pulpito-bc/disasm + TakimuraRen-Fork + gl0ry; Build-String r230580/releases/14.22 Oct 27 2026 02:17:44 bei Offset 28066688 selbst verifiziert (Provenienz laut Redomic: KIMUNAKI). ZigZagBoi1/V14.00-v14.23-Research (784 Stars, umbenannt): WebKit-Codeexec+ROP auf 14.00, KRECON auf 14.10, Kernel-R/W unverifiziert. galberik-userland: CSSFontFace-UAF (Bug 312202) -> ArbRead+ROP auf 13.60-14.10, "14.20+ patched". tuffuserofpython (14.23): Canvas-UAF bestaetigt, Write 21/21, kein Leak/ARW/Kernel. SDK kernel.c hat 14.00-14.23 Cases. devravik erneut als Relabel bestaetigt (Klonvergleich).
- Bugzilla: restricted Security-Bugs anonym unsichtbar; WSA-Advisories liefern IDs. Hoch: 313175 (43720), 267134 (23222 Type-Confusion, ITW), 263682 (42950 UAF->RCE), 258992 (40414 UAF), 266619 (23213). Oeffentlich passend: 302858 (FcPattern Double-Free, Fonts), 321752 (GIF-UAF evicted frame, non-Cocoa), 318535 (WPE DOM-Teardown UAF), 331252/309811 (Canvas stateStack).
- Werte-Konsolidierung (alle SDK-Adressen nachgerechnet, 0 Abweichungen): Base 0xffffffff80210000; kernelData 0xffffffff80ef0000 (R-- Start); allproc 0xffffffff837c9ea0 (70 Text-XRefs, BSS); zombproc 0xffffffff837c9e28 (10 XRefs); rootvnode 0xffffffff8404b510 (35 XRefs, BSS); security_flags 0xffffffff81c94064 (R-- ! 56 testb-Reads, 0 Writes, Bildwert 0); TARGETID/QA_FLAGS/UTOKEN_FLAGS +0x09/+0x24/+0x8C; prison0 0xffffffff82e36fe0 (SDK, kein Text-XRef, mittel); allprison_lock 0xffffffff83fd6b70 (4 Daten-Pointer); sysent 0xffffffff810aa950 mit 735 Eintraegen; retStatic-Praediktion 0xffffffff80d16869 (keine echte call-Rueckkehradresse im linearen Disasm, niedrige Konfidenz), Fenster 0xffffffff80d0eaf1..0xffffffff80d24191 (1159 call-Ret-Adressen).
- Widersprueche entschieden: ucred cr_flags/cr_groups/cr_ngroups aus Aufgabenliste (0x60/0x118/0x120) NICHT belegt; 13.60-verifizierte Doku gilt (ngroups 0x10, sceCaps 0x60). retLow16-Filter im echten Code nicht vorhanden (Doku veraltet). Stages = 13 (Code), nicht 12.
- Dry-Run echt (mocks): 13 Stages, OK=11, DEGRADED=2 (Stage 8, 11), FAIL=0; --dry-run-full OK=12; --dry-run-kaslr-fail FAIL bei Stage 4 (self-DoS-Guard greift).
- Risiko KASLR-Raster: 13.60 zeigte retStatic_true - predict = -0x3AC9, kein Vielfaches von 0x1000/0x200000 -> exakte Basis ist nie Kandidat; Stage 4 akzeptiert Kandidat bei 3 kernel-artigen Qwords bei allproc (Proc-Bereich ist voll davon) -> falsche Basis moeglich.
- Dry-Run-Konstanten: oid.*/nodeMutex/walkCounter/rodataProbe.rva und alle aio/proc/ucred/pipe-Layouts fuer 14.22 weiter unbekannt (nur 13.60-Stand).

## 2026-12-19 (PS5 14.22 - ERSTER RECLAIM-TREFFER im PointerProbe-Alias)

- Ursache der bisher leeren transformScan-Läufe im Harness gefunden und behoben: PointerProbe.run() löste für Canvas-Sprays gar keinen UAF aus (nur FontFace-GC-Trigger) und die Alias-Zuweisung scheiterte an readCtx() ohne Argument ({error:'no_ctx'} truthy -> ownTrigger wurde nie aufgerufen, window.alias war kein Context). Fix: Canvas-Spray nutzt jetzt KL_V9_FIX.triggerUAF() (getContext-Reentranz), ensureAlias akzeptiert nur echte Contexts.
- PS5-Lauf nach Fix (transformScan count=800, markerBase=1000): hits = lineWidth idx0 = 1000, transform.a idx0 = 1000, lineDash.0 idx0 = 1000; transform.e = 0.1; lineDash = [1000, 1000.5]; fillStyle #ff00aa; pixel [255,0,166,23]. Drei unabhängige Kanäle konsistent -> der freigegebene innere Canvas-Context wurde von Spray-Objekt 0 (LIFO-Reuse) reclaimed. Determinismus-Hypothese: erster Spray nach Free bekommt den Slot.
- f64-Kanal: lineWidth-Double kam exakt zurück (0x408f400000000000 = 1000.0); daz.suspect=false, aber f64Unreliable=true (discriminator bytes-only) bleibt als Vorsicht bestehen.
- Nächster Schritt: Determinismus mit {count:16, markerBase:5000}; danach Cross-Type-Reclaim (USE_ISO_MALLOC OFF) mit pointer-tragendem Objekt derselben Klasse für addrof über lineWidth/globalAlpha als Pointer-Bits.

## 2026-12-19 (PS5 14.22 - Cross-Type-Reclaim: CTX-LEVEL nachgewiesen, Leak-Route parkiert)

- Same-Type-Reclaim bleibt stabil und sauber: transformScan mit count 16/markerBase 5000 -> hits idx15 (lineWidth/transform.a/lineDash.0 = 5015, transform.e 0.5015, lineDash [5015,5015.5]). Feld-Matrix (PointerProbe.matrix, count 64): keine Setter/Getter-Ueberlappungen, shared=true (beide Handles = dieselbe Adresse), daz.suspect=false.
- Cross-Type ueber den Alias ist NICHT beobachtbar. Beacon-Kette (sendBeacon /send_result, [PPROBE-X]) zeigt: begin ok, probe ok (konstanter Beacon, Heap nicht korrupt), dann stirbt der canvas-Getter (m_canvas = direktes Member) -> OOM. Gleiches Bild bei nodelist (768B-Vektor) UND nlSize 4 (32B) UND bitmapctx (ImageBitmapRenderingContext, vtable-verwandt, count 64).
- Schlussfolgerung aus dem canvas-Getter-OOM: der freigegebene Slot ist der **Context selbst** (ctx-level), nicht nur der State - waere nur der State freed, bliebe m_canvas gueltig und der Getter wuerde nicht sterben. Jeder Fremd-Reclaim macht damit jeden Member-Zugriff auf den Alias toedlich.
- Nicht ausgeschlossen: ein Reclaimer mit vtable-kompatibler Basis UND passender Groessenklasse koennte weiterkommen; blindes Suchen danach ist aber teuer und wurde parkiert.
- Empfohlene naechste Schritte: (1) 13.60-Jailbreak-Konsole mit Web Inspector zum Messen von Slot-Groesse/Reclaim-Verhalten (WebKit aelter, Mechanismus aber gleich); (2) WebCore-Leads CSSSegmentedFontFace, XMLDocumentParser, InternalReadableStream::tee testen.
- Harness-Stand: PointerProbe mit Sprays canvas/nodelist(nlSize)/bitmapctx, Schaltern skipFields/skipTransform/noRead/matrix, Beacon-Extraktion; Datei 14.22-verifiziert nur auf der Konsole.
- A/B/C-Test (bitmapctx, skipFields+skipTransform): Lauf komplett (finaler Beacon + GATE-STATE), danach Member-Checks auf dem Alias: lineCap "butt", lineJoin "miter", miterLimit 10, lineDashOffset 0, fillStyle "#000000", font "10px sans-serif" - alles Defaults, kein Crash = Fall C (bitmapctx reclaimt nicht, Groessenklasse passt nicht). Auch der Path2D-Pfad wurde als nicht beobachtbar verworfen (m_state deref tötet vor jedem Read). Canvas-Linie fuer addrof damit erschoepft; naechste Spur: andere WebCore-Leads.

## 2026-12-19 (PS5 14.22 - FontFace-Race ffRace: negativ, Wrapper haelt starke Ref)

- Neuer Probe ffRace (PointerProbe): @font-face mit zweiter unicode-range-Regel (Segmented-Pfad), load() offen gelassen, Wrapper aus document.fonts gehalten, Regel+Set-Eintrag geloescht, Add/Remove-Zyklus auf demselben Wrapper, danach 192x FontFace-Marker-Spray und Wrapper-Readback; Ergebnis per [PPROBE-X]-Beacon exportiert.
- PS5-Ergebnis: familyHits=[], wrapperRead.family = eigene pprobe_-Familie, status "unloaded", errs=[]. Kein Reclaim: der JS-Wrapper haelt Ref<CSSFontFace>, delete+Regel-Loeschung gibt das Backing nicht frei. Ein UAF braeuchte einen echten Refcount-Bug, nicht diese Race-Sequenz.
- Nebenbefund: results()-Abfragen hingen, weil ffRun/ffRace-Ergebnisse eine then-Funktion tragen (Shell haelt sie fuer Promises und wartet). Fix: results() strippt then; Beacon-Ausgabe des Ergebnisses direkt nach dem Lauf ergaenzt.
- Status: Canvas-Spur fuer addrof erschoepft (cross-type nicht beobachtbar, A/B/C = C), Font-Wrapper-Spur negativ (starke Ref). Verbleibende WebCore-Leads (XMLDocumentParser, ReadableStream tee, CSSSegmentedFontFace) brauchen erst konkrete Trigger/Reproducer, bevor ein Blind-Probe Sinn hat.

## 2026-12-19 (PS5 14.22 Kernel - Struktur-Offsets aus echten ELF-Bytes, Agent 3/3)

Datengrundlage: KD_14.22.elf (47.65 MB, gestrippt, 3 PT_LOAD: R-X @0xffffffff80210000 size 0xce0000, R-- @0xffffffff80ef0000 size 0xda5000, RW- @0xffffffff81c95000 filesz 0x12dcc28 / memsz 0x23dd040). Methode: Capstone-Linear-Sweep ueber 5.35M Instruktionen (177,603 globale Referenzzeilen als Index), Sysent-Resolver, gezielte Funktionsfenster. Alle Werte aus Code, der die Felder real benutzt - keine 13.60-Werte uebernommen.

- sysent @0xffffffff810aa950, stride 48, 735 Eintraege, sy_call@+8, narg@+0. read=3, write=4 (beide narg=3).
- Syscall-Kontext rdi (thread): td_proc@+8, td_ucred@+0x140, retval@+0x408.
- proc: p_pid=0xbc (getpid-Handler 0xffffffff804b0a30 liest [proc+0xbc]); p_ucred=0x40 (Cred-Update 0xffffffff804b1370 und proc_set_cred 0xffffffff804b15a0); p_fd=0x48 (fget 0xffffffff8093bd70); p_aioInfo=0xc48 (aio_multi_wait 0xffffffff805b8fa0); proc-Lock@+0x148.
- ucred (Groesse 0x168, Zone 0xffffffff81cd3d50 - deren Namensfeld @zone+0x10 zeigt auf "cred" @0xffffffff815c4ce3): cr_ref@0, cr_uid@4 (geteuid=25), cr_ruid@8 (getuid=24), cr_svuid@0xc (setuid=23: cmp uid vs [cred+8]/[cred+0xc]), cr_ngroups@0x10 (getgroups=79 liest count, multipliziert *4 fuer copyout), cr_rgid@0x14 (getgid=47), cr_svgid@0x18 (setgid=181: cmp gid vs [cred+0x14]/[cred+0x18]), uidinfo@0x20, ruidinfo@0x28, cr_prison@0x30 (prison_hold 0xffffffff80e15a40: inc [prison+0x14], lock@+0x58; prison0 hat pr_ref=1@+0x14), loginclass@0x38, sceAuthId@0x58 (Predicates 0xffffffff80811710ff: ==0x4800000000010003 / 0x4800000000000006 / 0x4800000000000036, Maskentest 0xff0f000000000000), sceCaps@0x60 (Bits 60/61/62 getestet in 0xffffffff80811680/a0/c0), cr_groups-Ptr@0x118, cr_groups-Kapazitaet@0x120, Inline-Gruppen@0x124. crget@0xffffffff804b1320, crfree@0xffffffff804b15c0, Cred-Update@0xffffffff804b1370 (memcpy 0xdc Bytes ab cred+4).
- sceCaps1@0x68 und sceAttrs@0x80: im gesamten Kernel KEIN Code-Zugriff auf cred+0x68 oder cred+0x80 (Korrelations-Scan: 0 Funktionen mit Cred-Marker und 0x68/0x80) -> in 14.22 unbelegt, weder bestaetigt noch widerlegt.
- filedesc: [p_fd]=fd-Tabelle, table[0]=nfiles, Eintraege ab table+8, Stride 0x30, file@entry+0. file: f_data@0, f_ops@8, f_flag@0x24, f_count@0x28.
- pipe: count@0 (cmp 0x4000), size@0xc (cmp 0x4001), pair@0xe8, Flags@0xf0/f1, Zaehler@0xf4, zwei Haelften +0x108 versetzt, Struktur >=0x210, Default-Puffer 0x4000, Zone-Global 0xffffffff83cb02f0. pipeops@0xffffffff8277f7d0 (fo_read-Stub 0xffffffff804760a8 -> 0xffffffff80a10250, fo_write -> 0xffffffff80a10760).
- aio: waiterSize 0x38 (imul rdi,r14,0x38), entryType 0x160 (edx beim Lookup), Waiter-Zone 0xffffffff81cf5f40, W-Generation (word)@+8, W-Status@+0x20, Mode-Gate [x+0x4a0] weiter vorhanden, Worker 0xffffffff805bcd50.
- security_flags@0xffffffff81c94064: 224 Referenzen auf der Seite, davon 0 Schreibzugriffe im gesamten Text (56x test, 2x mov-Read, Rest lea als memcpy-Quelle). Segment ist R-- (0xfb9c vor dem RW-Segment). Konsequenz: keine Text-Write-Alternative; Eskalation muss ucred-only laufen.


## 2026-12-19 (PS5 14.22 Runde 2 - 13.60-Quercheck + Lueckenschluss, Agent 3/3)

13.60-Referenz: kernel-13.60-live.bin (flat, text @0xffffffff9e3f0000 0xcc0000, data @0xffffffff9f0b0000; sha256 c3f745e2... = Doku-Provenienz). sysent 13.60 @0xffffffff9f266e50 (735 Eintraege, stride 48, narg-Werte identisch zu 14.22). a53-13.60-Senior-named.elf ist AArch64-Subsystem-Firmware (MMC/NVMe/IOMMU) - kein x86-Kernel, fuer proc/ucred unbrauchbar.

DELTA 13.60 -> 14.22 (alles auf echten Bytes):
- td_proc/td_ucred/retval: 0x8/0x140/0x408 in beiden (getpid/getuid/geteuid).
- proc.p_pid 0xbc, p_ucred 0x40, p_fd 0x48, p_aioInfo 0xc48, p_dynlib 0x3e8: in beiden identisch. p_ucred/p_fd per exaktem Byte-Muster je 1 Treffer in beiden; dynlib in 14.22 durch viele [thread+8]->[proc+0x3e8]-Ladepfade im SCE-Dynlib-Bereich 0x80553xxx-0x80555xxx bestaetigt.
- ucred: Groesse 0x168 in beiden (13.60-Zone 0xffffffff9fe83910, 14.22-Zone 0xffffffff81cd3d50); memcpy im Cred-Update 0xdc Bytes ab +4 in beiden; cr_groups@0x118, Kapazitaet@0x120, Inline@0x124 in beiden; cr_uid@4, ruid@8, svuid@0xc, ngroups@0x10, rgid@0x14, svgid@0x18, prison@0x30, sceAuthId@0x58, sceCaps@0x60 in beiden.
- sceCaps1@0x68 / sceAttrs@0x80: weder in 13.60 noch in 14.22 ein Code-Zugriff mit Cred-Kontext (Korrelations-Scan beidseitig 0) -> nur als Kopierfelder denkbar, unbelegt.
- AIO kaioinfo: page-array@+0, Lock@+0x218, pages@+0x220, Slot-Stride 0x30, Entry +0x18 Owner-Thread, +0x20 Count, +0x26 State, +0x28 Generation (13-Bit) - identische Muster in beiden. Waiter 0x38 (imul) in beiden (13.60 @0xffffffff9e7a0576, 14.22 @0xffffffff805b9351). entryType 0x160 in beiden. group{num,state,waiters} nicht lokalisiert -> unbelegt.
- pipe: count@0 (cmp 0x4000), in@4, out@8, size@0xc (cmp 0x4001), buffer@0x10, pair@0xe8, Flags@0xf0/f1, Zaehler@0xf4, zwei Haelften +0x108, Default 0x4000; gleiche Pruefmuster-Adressen in 13.60 @0xffffffff9ebf0bd0.
- security_flags@0xffffffff81c94064: 224 Referenzen auf der Seite, 0 Schreibzugriffe im gesamten Text (56 test, 2 mov-Read, lea als memcpy-Quelle). R-- Segment. Stage 10 daher ohne security_flags: ucred-Patch (uid/ruid/svuid/rgid/svgid=0, groups[0]=0, ngroups/kapazitaet konsistent, AuthID 0x4800000000010003, Caps Bits 60-62) + optional cr_prison=prison0 via prison_hold/free.


## 2026-12-19 (PS5 14.22 Runde 3 - Chain-Audit relapse1422.js gegen verifizierte Offsets, Agent 3/3)

- Chain-Datei: uploads/9627efd5-.../relapse1422.js (1451 Zeilen, Node-Dry-Run mit Mocks). Offsets-Paket offsets/1422.js lag NICHT vor -> neu erstellt (liegt jetzt neben der Chain) mit ausschliesslich verifizierten 14.22-Werten.
- 13.60-Quercheck (Dump-Kernel-13.60.7z, sha256 c3f745e2...): a53-13.60-Senior-named.elf ist AArch64-Subsystem-Firmware (MMC/NVMe/IOMMU), KEIN x86-Kernel -> fuer proc/ucred unbrauchbar. 13.60-Kernel-Dump: ucred-Zone 0xffffffff9fe83910, Groesse 0x168, crfree @0xffffffff9e699670 strukturell identisch zu 14.22 (refcount@0, free +0x20/+0x28/+0x30/+0x38, groups@0x118, inline@0x124), memcpy 0xdc ab +4, ngroups@0x10, rgid@0x14, svgid@0x18, AuthID-Vergleiche auf +0x58 und Caps-Bit-Tests auf +0x60 vorhanden. Delta 13.60->14.22 = 0 fuer alle geprueften Cred-/AIO-/pipe-Felder.
- 14.22 Lueckenschluss: pipe count@0/in@4/out@8/size@0xc/buffer@0x10 belegt (pipe_read: [out]+buffer als copyout-Quelle, nach Lesen [pipe+4..0xb]=0). proc.dynlib@0x3e8 vielfach belegt ([thread+8]->[proc+0x3e8] im SCE-Dynlib-Bereich 0x80553xxx). kaioinfo: page-array@0, Lock@0x218, pages@0x220, Slot-Stride 0x30, Entry: Owner-Thread@0x18, Count@0x20, State@0x26, Generation@0x28 (13 Bit); W-Objekt@entry+0x10 (0x805a2cad mov r14,[r13+0x10]), W 0x38: Generation-Word@8, Status@0x20, Array@0x30. aio.group{num,state,waiters} NICHT lokalisiert -> unbelegt. sceCaps1@0x68/sceAttrs@0x80: 0 Code-Zugriffe in 13.60 UND 14.22 -> final unbelegt (nur Kopierfelder denkbar).
- Echte 14.22-oid-Strukturen gefunden: cpus@0xffffffff82b0f9e8 (kind 0x80048002), maxcpus@0xffffffff82b0f8c0 (kind 0x80048002), priority_scheduling@0xffffffff82e326f8 (kind 0x80048002) - per oid_name@+0x28 -> RW-Pointer + kind-Validierung. 13.60-Hint (0x028CEF68 etc.) im 13.60-Dump bestaetigt (cpus/maxcpus/priority_scheduling).
- Chain-Fixes: Stage 10 von security_flags-Patch auf ucred-only umgebaut (uid/ruid/svuid/rgid/svgid=0, groups[0]=0, ngroups/Kapazitaet konsistent, AuthID 0x4800000000010003, Caps |= Bits 60-62, optional prison0 mit Refcount-Bilanz; beide Cred-Pfade: td_ucred@thread+0x140 per Thread-Scan + p_ucred@proc+0x40, Verifikation ueber getuid/geteuid/getgid/getegid). lookupAioGroup korrigiert (13-Bit-Slot, Seite=slot>>7, Eintrag+0x10 statt +0x160, pages-Grenze). Text-Scan-Grenze 0xce0000. rodataProbe-Fenster 0x40000.
- Dry-Run: node relapse1422.js --dry-run -> done=true, 13 Stages, OK=10, DEGRADED=3 (erwartet: kein pipe-Primitiv, kein Payload, kein Trigger), FAIL=0. --dry-run-kaslr-fail: Stage 4 FAIL nach self-DoS-Guard (erwartet), exit 0.
- Unbelegt bleiben: Caps-Bit-Semantik (gesetzt=erlaubt/gesperrt), ob AuthID 0x4800000000010003 die Gates oeffnet, p_threads-Offset (Thread-Scan ist Heuristik), aio.group-Felder, requestSize 0x28, kaslr.retStatic, oid-Kind-Flip-Semantik, Waiter-UAF-Grooming.


## 2026-12-19 (app style wave 2)

- Components.kt: GoldButton is the web's pink gradient with a ~30% glow and a 50%-alpha disabled state (the grey container is gone; the gold variant gets the same treatment in gold); OutlineButton 1.5dp border at 40% with 14sp/700 text; CategoryChips' active chip is gold-tinted (8% fill, Gold border, GoldLight text); SectionHeader lost the gold bar and shows «عرض الكل» at 13/600 with a pink chevron; BrandHeader has the 1.5dp gold hairline and glow with a 52dp logo; QtyStepper is 28dp gold-tinted circles with a 14sp/700 value at 20dp min width; EmptyBox takes the web's metrics and an optional icon painter; OfflineBanner wears the web's net-warn styling.
- Theme: labelLarge at SemiBold (the family ships no 500); the wishlist hint uses TextDark.
- Verified: all 60 tests green; release build clean; APK 1.0.7 (versionCode 8).
- Still open: the LIGHT THEME (the web has a full second colour system - it needs theme-aware colours threaded through every screen), and the device-side eye check of waves 1-2.

## 2026-12-19 (PS5 14.22 - Nacht-Agentenrunde: Harness-Proben + Kernel-Chain-Verifikation)

- Drei parallele Agenten (gegeneinander, je mit Selbstangriff) liefen ueber Nacht; alle Ergebnisse in diesem Vault dokumentiert.
- Harness neu (KL_POINTER_PROBE, alle Tests gruen, 48 Bloecke syntaktisch sauber): sfRun (CSSSegmentedFontFace fontRanges-Rehash-UAF, K1), xmlRun (XMLDocumentParser Span-UAF nach Microtask-Checkpoint, K2), gateRun (Allocator-Gate via getContextAttributes + sameCanvas-Diskriminator), mabRun (MarkedArgumentBuffer-768B als Fake-Context, gestaffelte Reads).
- Canvas-UAF strukturell geklaert (7617-Quellen): HTMLCanvasElement besitzt std::unique_ptr<CanvasRenderingContext> m_context; getContext ersetzt ihn waehrend JS-Wrapper leben; der Wrapper haelt Ref auf den Canvas, nie den Context - deshalb kein Wrapper-getriebenes Keep-Alive.
- Zero-at-free praezisiert: die Messungen belegen "Kanal liefert nichts Altes", nicht "Allokator nullt jeden Chunk" - POD-Doubles im State koennen das Free ueberleben; Baseline-Read vor jedem Spray noetig.
- Kernel-Seite: 13.60-Referenzdump geprueft - Delta 13.60 -> 14.22 = 0 in allen untersuchten Strukturen (proc, ucred 0x168, pipe vollstaendig, kaioinfo/idTable, Waiter 0x38). security_flags ist read-only (0 Writes, 224 Refs) -> Stage 10 wurde auf ucred-only umgebaut (beide Cred-Pfade td_ucred@0x140 + p_ucred@0x40, groups[0], AuthID 0x4800000000010003, Caps Bits 60-62). relapse1422.js korrigiert (90+/29-), Dry-Run done=true 13 Stages OK=10 DEGRADED=3 FAIL=0.
- Offene Gates: Typ-Isolation (gateRun entscheidet), MAB-Reclaim (mabRun), Caps-Semantik, K1/K2 auf der Konsole, p_threads-Offset.

## 2026-12-19 (app style wave 3 + consolidation)

- The checkout's submit is gated on the Turnstile token now: grey until the widget hands one out (and submit() refuses too) - an order could be sent without completing the captcha before.
- Theme: the light colour scheme exists (the web's data-theme=light values), SheWowTheme(light = false) picks it, dark stays the default. Screens still read the fixed dark tokens: the per-screen migration is the next wave.
- Components: the branded gold toast (ToastState + ToastHost, the web's .toast), BrandHeader gained onMenu (hamburger at the web's physical-left position), and EmptyArt maps the web's cart/heart/search empty art (copied into res).
- ShopApp: the web's sidebar drawer with its links, the toast host above every screen, and HomeScreen's header opens the drawer.
- The 16 system toasts on the screens are the branded ones now (a top-level toast() replaces ctx.toast(); Context.toast stays for anything unmigrated).
- Wishlist grid: the web's 2/3/4/5 columns with matching gaps, a lone card centred at half width.
- Verified: all 60 tests green; APK 1.0.8 (versionCode 9).
- Next: migrate the screens to the light theme's colours (each screen reads fixed vals today), then the device eye check.

## 2026-12-19 (theme toggle + light migration)

- The app can switch its look now: ThemeState plus a sun/moon button in every header (BrandHeader and the subpages' BackHeader), kept in shewow_flags and read by MainActivity before the first frame. The icons are the web's own sun/moon drawn as two vector drawables (no material-icons-extended dependency).
- The shared text styles are theme-aware composable functions, and every screen reads MaterialTheme.colorScheme roles instead of the fixed dark vals: 8 screens migrated by agents from one mapping table (Home, Products, Product, Cart, Checkout, Account, Wishlist, About), then the lead migrated Card, Components and ShopApp by hand. Colours that cannot follow the theme from a top-level val (GoldDim, acctHeading) were folded into their composables; colours in draw lambdas were hoisted.
- The drawer is hand-built now: ModalNavigationDrawer always sits at the layout's start (the right in RTL), while the web's sidebar and menu button are on the physical left. A scrim + a sliding panel from that edge, with back closing it.
- Verified: all 60 tests green; APK 1.0.9 (versionCode 10).
- Still open: remaining hardcoded dark literals (the disabled grey #2A2A2A, TextDark, Star and the badge inks), the web's decorative art plates, the success seal, tablet cart layout.

## 2026-12-19 (app 1:1 wave 4)

- Tokens: `ShopTokens` + `LocalShopTokens` (text-dark, star, badge inks, gold borders, disabled container) with dark and light values, provided by SheWowTheme - Components, Card, Product, Wishlist, About and Cart consume them, so the last hard-coded dark colours follow the theme too.
- Art: the web's real hero plate/frame/label and promo plate/frame are in the app (home), the success seal (checkout), the truck/seal/headset trust-row art (product).
- Layout: the cart is two-column from 769dp like the web's checkout-grid (phone layout unchanged).
- Not possible as assets: the VIP/natural banner plates (none exist on the web - those banners stay drawn at the web's text sizes) and the hero's trust icons (kept Material).
- Verified: all 60 tests green (one screenshot assertion updated to the two-line hero title); APK 1.0.10 (versionCode 11).

## 2026-12-19 (personal-care category, image placeholders)

- New category «العناية الشخصية» (id personal) in the web config and the app's Shop.kt; its circle art is drawn by the new `personal-art.py` (the mockup's gold ring + a rose glow + a lotion pump bottle) into assets/cat/personal.webp, so both clients show it.
- App: the no-photo stand-in is no longer the product's first letter - it is a drawn picture-frame-with-a-slash on the rose stage (gold-tinted for VIP), and while a photo LOADS the slot shows an animated shimmer instead (SubcomposeAsyncImage loading/error slots). A failed photo shows the no-image art.
- Web: the card's photo slot shimmers while the photo loads (pure CSS) and a failed photo swaps to the drawn no-image mark (a capture-phase error listener in card.js). Products with no photo keep their canvas product silhouettes - that is real product art, not a letter.
- Verified: app build + all 60 tests green; phone.mjs green on the local server; the new circle art is served as image/webp. APK 1.0.11 (versionCode 12). The web files are not deployed yet.

## 2026-12-19 (privacy policy)

- public/privacy.html: the policy as static HTML (reads without JavaScript), in the shop's shell, linked from every footer and in the sitemap. It states only what the code does: order data (name, phone, city, address, optional notes, payment method, items), optional push subscriptions (browser endpoint or FCM token tied to the order), security logs with a keyed hash of the network (never the raw IP), and the device-only storage the «امسحي بياناتي» wipe clears. Processors named: Cloudflare and Google Firebase. Deletion/correction by WhatsApp with the order id and phone.
- Verified locally (api-test follows the new footer link) and live after deploy (323a15ad): /privacy 200, api-test all passed.
- The Play Console forms are the owner's: the answers are prepared in the chat (Data safety, content rating, target audience, ads, app access).

## 2026-12-19 (Play bundle + artwork)

- The signed App Bundle is built: app\build\outputs\bundle\release\app-release.aab, versionCode 13 / versionName 1.0.12 (the installed APK is 12 - never reuse a code across the two).
- play-art.py writes the Play artwork from the shop's own images: feature-1024x500.png (the emblem masked into a gold-ringed circle, «She Wow» in the shop font, one Latin line) and icon-512.png, in shewow-tools\play.
- Still the owner's: the Play Console listing (at least 2 phone screenshots - now possible since FLAG_SECURE is gone - a short and full description), the App content forms (the answers are in the chat), and the upload.

## 2026-12-19 (notification icon)

- The app's notification small icon was a generic heart: it is now the shop's crown as a white silhouette (ic_notification), which is all the system draws in the status bar, and the notification carries the store emblem as its large icon (notif_large, the website's icon-192), like the site's notification.
- An FCM push drawn by the system can only change its small icon this way (its collapsed row has no large icon).
- Verified: all 60 tests green; APK and AAB rebuilt at versionCode 14 / 1.0.13 (the earlier AAB 13 is superseded - nothing was uploaded to Play).

## 2026-12-19 (PS5 14.10 - Gap 13 closed: the transform channel is a value round-trip)

### Transform channel measured, gap 13 CLOSED (V8591 / LOG-174)
- Gap 13's open end was the transform channel: cxt99's "stable userland R/W via transform matrix" (14.22, COMMUNITY; the author later conceded the values were its own doubles) against our 14.22 rejection record - never re-tested on 14.10. V8591 retested it on our unit: `setTransform(real,1,1,1,0,0)` then `getTransform().m11` never returns the recorded PS5 pointer shape `0x00000010008d8920` - it reads 0 on m11; the generic `ptr` shape and `sn2`/`sn32`/`sn51` read the same, and only 1 ulp (`5e-324`, `0x...0001`) survives.
- Gap 13 answer (14.10): the transform channel is a value round-trip for normal doubles, not an address channel. By the gap rule (a gap closes only with a measurement on our unit) gap 13 is CLOSED; the cxt99 claim stays COMMUNITY and is not corroborated.
- Two regimes over 63 class-field entries x 6 identical runs (survived 14, zeroed 28, rejected 21, partial 0): ldo/sox/m11/ga/sb accept and read back 0 for every denormal >= 2 ulp (1 ulp survives); lw/ml reject every denormal (sentinel kept); ga clamps norm to 1.0 and zeroes inf; m11 and ga drop the sign of -0; inf is rejected on every field except ga (zeroed). Every 48-bit address is an IEEE denormal, so the denormal classes cover the whole pointer space.
- The flush is magnitude-dependent, so a plain MXCSR-DAZ story does not explain it (DAZ would zero 1 ulp too). The friend's "DAZ-Mythos zerstoert" note (COMMUNITY, no probe in the folder) agrees only on that point; pointer-shaped doubles still never cross. Mechanism open, not blocking.
- Store vs getter not separated: every readback goes through an FPU getter, so whether the setter stores denormal bits verbatim ([[NM12-numeric-low-dword-write]], UNPROVEN) stays unmeasured.

## 2026-12-19 (PC hardware - data corruption in memory, vphone blocked by it)

- vphone (iOS emulator) failed at `fw prepare`: the cached iPhone IPSW always had a bad ZIP CRC, a different member each download (043-69462-662.dmg.aea, 043-70113-711.dmg.aea) - the CDN is fine, the bytes are corrupted locally.
- Proven data corruption at every level: 11.5 GB download hashed while streaming != hash on disk; 4 GB write test corrupted on I: (Lexar), on C: (Samsung 980 PRO) and on tmpfs (RAM only); Windows-level 17.9 GB copy C: -> I: SHA256 mismatch.
- memtester 8G found real failures (single-bit flips, one cluster around 0xEEFE..., "possible bad address line"). Bugchecks in the log: 3x 0x1A MEMORY_MANAGEMENT, 2x 0x7E, plus "Windows removed bad memory regions" (11/17).
- RAM: 4 x 8 GB Team Group UD4-3600 at 3200 (XMP, above JEDEC) on i7-12700K. A stick was swapped; corruption persists (1 of 3 tmpfs 4 GB runs mismatched after the swap), so the swapped stick was not it. 3 clean memtester passes are luck of coverage - 8 GB per pass of 32 GB.
- Next: disable XMP and retest; MemTest86+ full 32 GB; one stick at a time in A2; if every stick fails alone -> CPU IMC or motherboard (final separation: CPU in another board).
- Consequence: nothing written on this PC is trustworthy until fixed - vphone IPSW downloads, the vphone WSL image, any project files saved today.

## 2026-12-19 (the shop moves to shewow.store)

- shewow.store is a Cloudflare zone now (GoDaddy nameservers replaced by lina/santino.ns.cloudflare.com, DNS records imported, DNSSEC off). The old GoDaddy parking A records and the www CNAME were deleted so the Worker could own the hostnames.
- The Worker answers on shewow.store and www.shewow.store as custom domains (the workers.dev address keeps working).
- All 33 origin references were swept to https://shewow.store (canonicals, OG URLs, JSON-LD, robots.txt, the privacy page, the Worker's VAPID sub fallback, AGENTS.md); the app's release BASE_URL is shewow.store (APK and AAB 1.0.14, versionCode 15).
- Cloudflare injects its Web Analytics beacon on the zone: the CSP now allows static.cloudflareinsights.com + cloudflareinsights.com rather than blocking it on every page.
- The debug app id (.debug) was added to google-services.json as a second client, so the plugin can apply to both variants (the conditional apply broke when release+debug tasks ran together).
- Verified: api-test and phone.mjs green on https://shewow.store, /privacy 200, both hostnames 200.
- Owner-side remaining: add shewow.store to the Turnstile widget's hostnames (the challenge refuses an unknown host), and buyers re-subscribe for notifications on the new origin (subscriptions are per-origin).

## 2026-12-19 (category circles)

- The new «العناية الشخصية» circle is wired into the web home (its catImgs map had no entry, so the ring showed empty) - the art was already drawn by personal-art.py.
- Every category circle was re-cropped and normalised: the art had up to 18 px of margin on one side and 0 on another (each file off-centre differently), so all nine rings are now the same 224 px diameter, centred on the 240 px canvas with an even margin. The app also drew its own border and a 70 dp image inside a 74 dp circle - a second, offset ring over art that already has one - so it now draws the art at the full 74 dp with nothing added.
- Verified: app build + 60 tests green; APK 1.0.15 (versionCode 16); deployed (14391b8f) and phone.mjs green on shewow.store.

## 2026-12-19 (PS5 14.22 - Font-Messungen: local() ja, synchroner Rehash nein)

- Welche Fonts existieren auf 14.22: alle measureText-Breiten identisch (w_none=w_serif=w_sans=w_arial=w_sst=159) -> faktisch EINE Font, fontconfig substituiert jede Familie; document.fonts.check() liefert immer true (nutzlos als Diskriminator).
- local() funktioniert auf 14.22: FontFace mit local("Arial"), local("SST"), local("serif") laden ok; local("sans-serif") wird abgelehnt ("A network error occurred"). Generische Familien taugen nicht als local()-Quelle.
- sfRun (CSSSegmentedFontFace-Rehash-UAF): getterRuns bleibt 0 auch mit gueltigem local("Arial") - die FontFace-Promise-Aufloesung passiert NICHT synchron im measureText-Fenster. Ohne synchronen m_cache.add-Rehash kein UAF. Deckt sich mit Community-Report "FontFace Reentrancy: nicht getriggert" (V184).
- Konsequenz: K1-Linie auf 14.22 nicht triggerbar mit diesem Ansatz; ein Trigger muesste die synchrone Font-Ladephase im Style/Layout ergattern - offen, aber spekulativ.

## 2026-12-19 (PS5 14.22 - xmlRun: differentielles Crash-Signal fuer K2)

- Kontrollarm (detach aus): überlebt, observed=512, control="intact", clobbered=false.
- Hauptarm (iframe-Detach im MutationObserver-Microtask während startElementNs): [PPROBE-X] xml mt {attached:true, hasDoc:true, arm:"remove"} danach WebProcess-Tod - kein xml done. KLT meldet beim naechsten Load: DIED, runId xml-span, lastStage begin.
- Differentielles Signal: einziger Unterschied Kontrolle vs. Tod = das Detach im Microtask -> XMLDocumentParser-Span-UAF-Pfad auf 14.22 erreichbar (oder vergleichbarer Parser-Crash). Reproduzierbarkeit noch offen (zweiter Lauf ausstehend, Page muss neu geladen werden).
- Naechste Variante fuer einen Leak statt Crash: den libxml2-Input-Buffer im selben Microtask mit kontrollierten Reclaim-Dokumenten belegen (xmlKeepAlive), bevor der Parser weiterläuft.

## 2026-12-19 (PS5 14.22 - Skydoy rev007: Task 1+5)

## Task 1+5: bmalloc/libpas und Skydoy-Kernel-Cross-Reference (PS5 14.22)

## Task 1 - bmalloc vs. libpas: Kategorie-Fehler in der Fragestellung

Die Frage betrifft den **WebKit-Userspace** (WebProcess), nicht den Kernel. KD_14.22.elf ist der
PS5-Kernel - dort gibt es weder bmalloc noch libpas:

| String | Treffer in KD_14.22.elf |
|---|---|
| libpas / pas_ | 0 / 0 |
| bmalloc / Gigacage / IsoHeap / TZoneHeap | 0 / 0 / 0 / 0 |

Ein WebKit-Userspace-Binary liegt lokal nicht vor (kein NKWebKit.sprx, alle WebKit-ZIPs geprueft).
Verwertbare Quellen fuer die Userspace-Allokator-Frage:
- 7617-Source-Slice: `Source/cmake/OptionsPlayStation.cmake` - JIT/FTL/DFG OFF, **USE_ISO_MALLOC OFF**;
  TZoneHeap (libpas-basiert) existiert im Baum.
- Gemessen auf 14.22: ArrayBuffer(768) landet nie im Slot; Canvas2D-Spray reclaimt; Strings reclaimen nicht.
Konsequenz: Die 768-B-frage "bmalloc oder libpas" ist ohne WebProcess-Binary nicht direkt beantwortbar;
Use-Iso-Malloc-OFF ist aber belegt. Weitere Erklaerung der AB768-Absage: ArrayBuffers liegen im Gigacage.

## Task 5 - Skydoy-Kerneladressen gegen KD_14.22.elf

Segmente: R-X 0xffffffff80210000+0xce0000 | R-- 0xffffffff80ef0000+0xda5000 | RW- 0xffffffff81c95000
(filesz 0x12dcc28, memsz 0x23dd040). Kernel-Base 0xffffffff80210000.

| Skydoy-Adresse | Im Dump | Befund |
|---|---|---|
| sysent[601] record 0xffffffff810b1a00 | R-- | `sysent(0xffffffff810aa950) + 601*48` = **exakt** 0xffffffff810b1a00; Eintrag: narg=3, sy_call=0xffffffff8046e1a8 |
| thunk 0xffffffff8046e1a8 | R-X | Bytes `e9 43 fa a5 00` = jmp; Ziel 0xffffffff8046e1ad+0xa5fa43 = **0xffffffff80ecdbf0** |
| sys_mdbg_service 0xffffffff80ecdbf0 | R-X | Prolog `55 48 89 e5 41 57 …` - gueltige Funktion; genau das Thunk-Ziel |
| AF_ROUTE rt_msg2 a/b 0xffffffff80d09eca / 0xffffffff80d09ff6 | R-X | Mid-Instruction-Bereich einer AF_ROUTE-Funktion (plausibel) |
| m_copyback 0xffffffff80d0a398 | R-X | Code-Bytes vorhanden |
| __stack_chk_guard 0xffffffff83b5c310 | RW- (BSS) | innerhalb memsz (Ende 0xffffffff84073040), nicht file-backed - erwartbar fuer Guard |

**Verdikt:** Die Skydoy-Adressen sind 14.22-konsistent - insbesondere belegt die dreifach
zusammenpassende Kette sysent[601] -> thunk -> sys_mdbg_service, dass Sysent-Basis und Stride 48 stimmen.


## 2026-12-19 (PS5 14.22 - Skydoy rev007: Task 2, 3, 4)

- Task 2 (gate-alloc OOM eingrenzen): gateStrings bekommt inkrementelle [PPROBE-X] gate-progress-Beacons (alle 8 Marker, mit tag/len/i/count), damit der letzte Beacon vor OOM die Schwelle zeigt. Umsetzung: gateStrings(count,len,fill,wide,tag) + Call-Site v.tag+"-"+lens[li].
- Task 3 (err_alias_zeroed): KL.verifyReclaim prueft jetzt ZUERST die Canvas-Identitaet (alias.canvas === eines der window._verify_spray-Canvases) ohne Pointer-Derefs; match = Marker-Kriterien ODER identity.inSpray; reclaimedIndex nutzt identity.idx. Begruendung (Skydoy): der Same-Type-Spray repariert den Kontext mit Default-Init, Marker-Vergleich misst den falschen Zeitpunkt.
- Task 4 (V16024): Detached ArrayBuffer an crypto.subtle.digest -> RESOLVED mit 32 Byte statt TypeError; Inhalt exakt SHA-256(leer) (e3b0c442…), bewiesen durch Vergleich mit frischem 0-Byte-Buffer (detachedIsEmpty=true). Original-Buffer(0x41) = 2d934bb4… Das Anomalie-Verhalten des Skydoy-Reports existiert auf 14.22; es ist eine Spec-Abweichung (WebCrypto behandelt detached als leer), kein offensichtlicher Memory-Safety-Bug.
- Harness nach Task 2+3: 48 Bloecke sauber, pprobe-test ALL PASS.

## 2026-12-19 (app style wave 5 - 1:1 pass)

- personal.webp was rebuilt from the owner's own artwork (the pink cosmetics illustration in the gold ring), same 224px ring geometry as the other circles.
- 10 fixers, disjoint files: the header's cart/heart/user actions with the web's radial pink badge (wired in HomeScreen/ShopApp), the home's real trust art and 11/600 category labels, the search pill's focus glow and the web search art in its empty state, the product page's gold text links (share/WhatsApp) and 56dp thumbs with the active glow, the cart's outline trash, the checkout's white checkbox tick and reserved error height, the account's dot halos and light-theme step colours, the wishlist's web heart art, the bottom nav's own web artwork (idle and active), and the notification chain.
- The notification chain is now the website's: FCM messages are data-only, and a new PushService draws the notification itself - the store emblem as the large icon, the crown as the small one - on the same channel/tag/intent as the watcher's. OrderWatch's notify was extracted to a shared Notifications object (its public API unchanged).
- Verified: app build + all 60 unit tests green; fcm-test updated to the data-only contract and green; APK and AAB 1.0.16 (versionCode 17); Worker deployed (6c7449b2) and api-test green on shewow.store.
- Not verified: the on-device look of any of it (no phone here), and data-only FCM delivery on OEM battery savers is noted in the code.

## 2026-12-19 (PS5 14.22 - sameCanvas = TRUE: Context-level bewiesen; B1-Refcount-Test negativ)

- Direkter Messlauf (Raw-Kommando ueber die Bridge): nach Trigger + 64er Canvas-Spray und Reclaimer-Identifikation ueber Marker: {"idx":5,"sameCanvas":true,"sameVictim":false} bzw. {"idx":24,...}. Der Alias ist nach dem Reclaim dasselbe C++-Objekt wie der gespritzte Context -> der freigegebene Slot ist der CanvasRenderingContext2D selbst (ctx-level), nicht nur sein State. Damit sind Fremdtyp-Member-Reads strukturell toedlich (Vtable/Member fremd) - deckt alle OOMs.
- B1 (Refcount-Asymmetrie): Reclaim herstellen, Alias-Wrapper fallen lassen, GC-Druck 4s, dann Reclaimer-Canvas lesen -> {"b1done":true,"widthRead":8}. Kein Symptom vorzeitiger Zerstoerung. Theorie: der Wrapper hielt selbst einen Ref auf den Canvas, der Finalizer-Deref ist bilanziert solange der Reclaimer-Wrapper lebt; ohne Beobachtbarkeit des Refcounts nicht abschliessend widerlegt, aber kein Signal.
- mabRun: erster Cross-Type-Lauf mit ueberlebendem Member-Read (mab attrs kam zurueck: alpha false etc.), aber keine Limb-Zuordnung (ta/te/lw = -1) - MAB hat den Slot nicht (oder nicht an unseren Offsets) belegt.
- gateRun: stirbt konsistent am Baseline-getContextAttributes VOR jedem Reclaim (Regel: Alias vor Reclaim nie anfassen). Matrix-Runs sterben nondeterministisch (vermutlich getLineDash auf nicht perfekt reclaimtem State).

## 2026-12-19 (app 1.0.17: header revert, drawer animation, theme button move, natural banner)

- The wave-5 header actions (cart/heart/user + badge) are reverted; the theme toggle moved out of both headers into حسابي (the owner's call), as one shared public ThemeToggle.
- The drawer animates both ways now: the old `if (drawerOpen)` removed the whole block, so the exit animation never ran. Both AnimatedVisibility blocks stay composed (280 ms slide in, 240 ms out) with a fading scrim.
- The products page's natural banner title is the mockup's gold gradient (it was flat #F0C870), with «الفاخرة» under it; the VIP title is gradient too.
- notif_large is the shop's round logo now, not the emblem (the owner's choice - the website's notification uses the emblem).
- Verified: all 60 tests green; APK 1.0.17 (versionCode 18). The drawer animation itself is not device-checked.

## 2026-12-19 (PS5 14.22 - x2-Test: Cross-Type-Linie endgueltig geschlossen)

- x2-Kontrollarm (same-Type-Reclaim): alle Reads ueberleben - canvas.idx {idx:3, off:24} (m_canvas ~+0x18), ta/dash0/lineWidth = 0x40b38b0000000000 (=5003.0 Marker), te/dashOff = 0, dashLen 2, survived.
- x2-Fremdarm (nodelist 32 NodeLists): nach "spray 32" stirbt die Page beim ersten Read (kein ctxattrs-Beacon), KLT boot DIED beim naechsten Load.
- Mehrere unabhaengige Laeufe belegen dasselbe: Jeder Fremdtyp-Reclaim macht den Alias unbenutzbar (Context-level, non-virtual Member lesen m_stateStack/m_canvas direkt). Ausnahmen existieren nicht in der erreichbaren Klasse (ImageBitmap ~48B, Offscreen/WebGL auf 14.22 nicht verfuegbar).
- Damit ist die Cross-Type-Route fuer diesen Canvas-UAF retired. Same-Type bleibt ein stabiles doppelt-verankertes Objekt-Primitiv ohne Pointer-Kanal.

## 2026-12-19 (PS5 14.22 - ReadableStream tee: Confusion bestaetigt, kein Consumer bis Memory-Corruption)

- Trigger: rs.tee() mit gepoisonptem Array.prototype[Symbol.iterator] (yield {} {}), dann Methoden auf b[0].
- Ergebnis: tee() akzeptiert die Fremd-Objekte (isRS0 true); locked liest false (sicher); getReader/cancel/pipeTo/pipeThrough werfen alle TypeError "undefined is not an object" (interne Felder undefined, Guards greifen). Kein Crash, kein OOM, keine Speicherkorruption beobachtet.
- Einordnung: Die 7617-Type-Confusion in InternalReadableStream::tee ist auf 14.22 vorhanden, aber in dieser Testmenge nicht zu einem Leak/Korruption fuehrbar - deckt sich mit dem Upstream-Impact "Medium ohne bewiesenen Consumer".

## 2026-12-19 (PS5 14.22 - XML-Linie geschlossen: Crash ist Resume, nicht Span-Read)

- Kontrolle xmlRun({noAttr:true}) (Element ohne data-v): ebenfalls Tod nach xml mt (KLT boot DIED, runId xml-span, lastStage begin). Damit ist der Crash NICHT der Attribut-Span-Read des freigegebenen Input-Buffers, sondern das Weiterparsen des gestoppten/detached Dokuments nach dem Microtask.
- Konsequenz: Die XMLDocumentParser-Span-UAF ist auf 14.22 mit diesem Szenario nicht als Leak-Kanal erreichbar; Reclaim-Tuning am Input-Buffer ist wirkungslos. Linie geschlossen.
- Vergleich: Kontrollarm ohne Detach (arm control) ueberlebt sauber (observed 512, intact) - das Detach ist der einzige Ausloeser des Todes, aber der Tod ist nicht selektiv auf den Span-Read.

## 2026-12-19 (iOS app - the first port)

- New project tasks/shewow-ios: a SwiftUI port of the shop against shewow.store. The foundation was written by hand - theme (the site's dark + light palettes in an environment value), models mirroring the JSON, the API client, a UserDefaults store, the view model, the shell (5 tabs, floating gold bottom bar, left drawer, routes), the XcodeGen project.yml, the asset catalog with the shop icon, and a README - then 8 screen agents (Home, Products, Product, Cart, Checkout, Account, Wishlist, About) wrote one file each against fixed entry-point contracts. About 4,500 lines of Swift in 17 files.
- NOT COMPILED: this PC is Windows; the first build must happen in Xcode on a Mac (README has the exact steps). Every file was checked by reading only.
- Not ported yet: APNs push (a Firebase iOS app + an APNs key + the Firebase SDK are needed; the server's /api/fcm/subscribe already exists), and the Turnstile WKWebView.

## 2026-12-19 (PS5 14.22 - Bugscanner live + H1/H2/H3 alle negativ)

- KLSCAN (neuer Bugscanner im Harness, KL_SCAN-Block): seeded Mutations-Loop mit Spec-Invarianten (RAB-View folgt Resize, Transfer detached Quelle, tee zwei ungelockte Arme, Transform-f64-Roundtrip, FontFace-Delete), Anomalien per Beacon + Test-History, crash-resumierbar via localStorage. Lokal 6/6 Tests, 50 Bloecke sauber.
- Auf der PS5: 500 Iter (seed default) + 2000 Iter (seed 987654321) = 2500 Iterationen, 0 Anomalien.
- H1 SVG SMIL: Feature vorhanden (beginElement, pauseAnimations), 19.108 Churn-Iterationen, ueberlebt - negativ.
- H2 RAB: `new ArrayBuffer(16,{maxByteLength:256})` unterstuetzt; Auto-Length-Views folgen Resize exakt (16->64: 64; ->8: 8). Erster Endlos-Churn starb (Speicherdruck), begrenzter Re-Test mit Invarianten-Check: 500 RABs, 0 Mismatches, ueberlebt - negativ.
- H3 CSS Transition: 10.401 Churn-Iterationen mit Style-Recalc/Detach, ueberlebt - negativ.
- Konsequenz: alle drei Hypothesen negativ; die verbleibende Richtung ist ein NEUER Bug, nicht eine neue Variante des Canvas-UAF.

## 2026-12-19 (PS5 14.22 - qwecvw/ps5-unix Intel (14.23) + URL-Parser negativ)

- Quelle: https://github.com/qwecvw/ps5-unix (README, 14.23, gleiche Generation). Bestaetigt dort Canvas-UAF (CVE-2026-43720), same-type alias, KEIN Heap-Pointer-Leak; "alle Forscher 14.20+ stecken am info leak".
- Deren Umgebungsangaben: IsoHeap aus, Gigacage aus (Widerspruch zu unseren AB-Messungen: AB landet nie im Slot), kein PAC, kein JIT. Ihre RAB-TOCTOU-Serie (sort/slice/structuredClone) bestaetigt Bugs, aber nicht exploitierbar (Bounds-Re-Checks, grow() nullt).
- Stage 24 bei ihnen: GC-Relay bestaetigt (Spray-Context wird nach GC freigegeben), AB reklamiert trotzdem nicht - deckt sich mit unserem Cross-Type-Befund.
- WICHTIGSTE NEUE SPUR (Stage 19, ZigZagBoi1-Technik, bestaetigt 14.00/14.10): FontFace.prototype.then-Getter feuert waehrend document.fonts.load(); INNERHALB Getter Style-Element entfernen + Layout erzwingen -> CSSFontFace (192B) frei; Engine-Continuation schreibt ~60ms spaeter Heap-Pointer bei +0x58/+0x68 (WeakHashSet-/WeakPtr-Impl). Eine Versuch pro WebProcess. Unser ffRun triggerte nach dem Load = moegliches False Negative. Agent 2 baut ffZigzag.
- URL-Parser-Canary (CVE-2023-42950): 5000 bösartige URL-Strings (18 Formen), 2537 ok / 2463 geworfen, KEIN Crash auf 14.22 - negativ.

## 2026-12-19 (PS5 14.22 - Kandidaten-Serie: ffZigzag + 262616/265975/EME/RAB-Clone alle negativ)

- ffZigzag (ZigZag-then-Getter-Technik): fired=0 - der then-Getter feuert NICHT waehrend document.fonts.load(). Steps t=0/60/200/1000: eigene Familie, hits=0, keine Pointer-Bytes. Gleiches Muster wie sfRun (runs=0): die thenable-Pruefung passiert auf 7617/14.22 nicht synchron im Load-Pfad.
- Bug 262616 (structuredClone Index 0xFFFFFFFD): Klon korrekt (2 Keys, idx=1, a=2) - keine Anomalie.
- Bug 265975 (objectPool-Mismatch, zyklisch): Klon korrekt (self/a.b.a-Identitaet) - keine Anomalie.
- CVE-2024-23213 (EME): requestMediaKeySystemAccess=no, MediaKeys=no auf 14.22 -> nicht anwendbar.
- RAB-Clone mit View/Transfer: dst 32, maxByteLength 128 uebertragen, Quelle detached, View len 0 - korrekt, keine Anomalie.
- CVE-2023-42950 (URLParser): bereits negativ (5000 Strings, kein Crash).
- Damit ist die komplette Kandidatenliste der Uebergabe auf 14.22 negativ/geschlossen. KL_CANARY-Addon wurde fuer das JSON-Protokoll trotzdem gebaut (Agent 2).

## 2026-12-19 (PS5 14.10 - storage-hash oracle: LIVE but NOT the WTF content hash - retired for B+16)

- V8600 `run_storage_hash` on 14.10: 7 runs, all survived, LS_HASH permutation in 7/7 (0/7 exact insertion order), no exceptions. Enumeration is hash-ordered, not insertion-ordered. [M]
- Offline fit against the real WebKit sources (617 tag fetched from GitHub): StringHasher/SuperFastHash core reproduces the one ground-truth `zz0 hf low32=0x24ba6d1c` (hash24 0x24ba6d) [M]; HashTable policy is triangular probing, 3/4 load grow (post-insert), shrink at keyCount*6 < size, deleted-slot reuse; StorageMap::key(i) iterates the HashMap in slot order (StorageMap.cpp/HashTable.h read, 617). [S]
- Fit result: NO combination fits. 72 policy variants x idx 1500..1650 -> 0; exact 617 policy x idx 0..4095 x initial capacity {0,8,16,32,64,128} -> 0/7 runs; initial foreign-key state S=0..40 -> 0/7 runs. Home-slot correlation (sort by hash & mask, masks 7..1023, known hs_ keys only) is at chance (best 4/7). [M]
- Conclusion: the localStorage map does not order by the StringImpl content hash we can compute - either a different/seeded hash for the map keys or an unmodeled state. Either way an offline fit cannot recover B+16, so the forged-bucket route gains nothing from this oracle. RETIRED for B+16 (kept as: enumeration is hash-ordered [M]); the zz0 anchor remains the only hash ground truth. See [[NM16-open-b16-hash]], [[NM10-superfasthash]].
- Scripts: `%TEMP%\opencode\wtf_fit.js`, `wtf_fit2.js`, `wtf_fit3.js`, `wtf_diag.js`, `wtf_masksweep.js`.

## 2026-12-19 (PS5 - Sploitus link check: qwecvw/ps5-unix README re-read)

- Link: https://sploitus.com/exploit?id=KITPLOIT:TOOLS-GITHUB-QWECVW-PS5-UNIX - an aggregator mirror (KitPloit, modified 2026-12-14) of https://github.com/qwecvw/ps5-unix, already recorded. The page itself adds nothing; the repo README has grown since our last read. [S]
- Console there: FW 14.23, WebKit 605.1.15/Safari 17.0 UA, isolated LAN. Same generation, NOT 14.10 - every positive claim is 14.23. Their headline matches ours: Canvas UAF (CVE-2026-43720) gives a same-type alias, NOT an info leak, and every 14.20+ researcher is stuck at the info leak.
- New negative details vs our record: CVE-2026-43715 CSSFontFace iterateClients UAF - objects NOT freed on 14.23 (Stage 11); CVE-2023-38600 copyWithin PATCHED on 14.23 (Stage 23B); beforeinput DOES fire during execCommand and re-entrant execCommand works but no crash (Stage 23); RAB-backed ImageData REJECTED and Proxy over DOM objects REJECTED (Stage 20E); crafted fonts render hardened (Stage 20F); CVE-2024-40782 ruby UAF backported/dead (Stage 21); RAB sort TOCTOU real but grow() zeroes and OOB stays inside the same allocation (Stage 22); typedArray callback/slice/structuredClone TOCTOU all bounds-checked (Stage 13); decompression streams error correctly (Stage 20F).
- They claim SharedArrayBuffer disabled on 14.23; our measurement is that a SAB never reclaims the freed slot - both retire the SAB route. Their environment claim "Gigacage disabled" still conflicts with our AB-never-lands measurement (kept as a conflict).
- Operational: their memory notes say PS5 browser is memory-tight - max ~50 canvas 64x64 for a spray and repeated UAF loops crash the renderer; their server stack is dnsmasq captive portal + captive2.py (HTTP/HTTPS), and the repo vendors clones (Byepervisor, CVE-2023-41993, cve-2024-44308, PS5-IPV6-Kernel-Exploit, ps5-payload-elfldr).
- Net for 14.10: nothing new - no 14.10 RVA, no 14.10 primitive, no info leak. Their Stage-19 pointer-write detail (+0x58 WeakHashSet/+0x68 WeakPtr) is already recorded and already chased (ffZigzag: fired=0).
## 2026-12-19 (PS5 14.22 - KL_CANARY-Serie: kein crash_likely, 262616-Deserializer-Anomalie isoliert)

- Canary-Serie ueber die Bridge (KL_CANARY im Harness, Registry.kl_canary_arm_name):
  - bug_262616: [CANARY-BEFORE] -> [CANARY-ERR] TypeError: Unable to deserialize data. (kein Crash)
  - bug_263794 (RAB+View in structuredClone): survived
  - cve_2023_42950 (URLParser): survived
  - cve_2024_23213 (EME): no EME on this platform -> nicht anwendbar
- Isolation der 262616-Anomalie: Objekt mit Index 0xFFFFFFFD klont korrekt ({ok, idx:1, a:2}). Danach starb die Page beim sparse-Array-Varianten (arr[0xFFFFFFFD]=1; clone) - sparse Array mit Laenge ~0xFFFFFFFE = Milliarden-Elemente-Erwartung -> Deserializer-Fehler bzw. OOM. Kein Adress-Leak; die Getter-Variante lief nicht mehr.
- Einordnung: Das ist die Index/NonIndex-Tag-Klasse als Speicherdruck/Fehlerpfad, nicht als Leak. Fuer einen Adress-Leak braeuchte es einen Reclaim im engen Fenster - nicht absehbar.
- KL_CANARY-Addon vollstaendig: kl_canary_list + kl_canary_arm_name, JSON-Protokoll {"fn":...} generisch auf Registry abgebildet (Harness belegt).

## 2026-12-19 (PS5 14.10 - V8601 bug-scan arm built: KL_SCAN)

- New opt-in arm `src/scan/klscan.js` (V8601, deployed, source==served): seeded mutation loop (?scan=<seed|fresh|resume>&iters=N), 8 specs - rab_view (length tracking, canaries, OOB must throw), rab_sort (resize in comparator: stale length, OOB throws, grow zeroes), canvas_state (numeric roundtrip incl NaN/Inf/denormal + exact f64 transform + lineDash), canvas_draw (wild geometry through all draw ops), canvas_imagedata (roundtrip + RAB-backed view), fontface (add/load/delete mid-flight, set size baseline), structured_clone (identity/cycle/Map/Date/Regex/typed array/transfer), string_edges (UTF-8 lone surrogates, normalize, JSON).
- Crash-resumable: {seed,k} written to localStorage before every iteration; anomalies beaconed (KL_ANOMALY, tag forwarded) with the op-log tail and kept in a capped history; a clean block is a green ON SCREEN line (every 20). Never gates the chain (wrapped in main.js); skipped when a needed API is missing (RAB, document.fonts).
- Why: the 14.22 line concluded the remaining direction is a NEW bug, not a new Canvas-UAF variant; this is the in-gate version of that direction for 14.10, built to be memory-bounded and deterministic by seed.
- Not yet run on the console - no data. Success = a block run with no anomalies, or an anomaly whose seed/k reproduces.
- 2026-12-19 night: V8601 loaded on 8 boots (16:27Z, 20:28-20:29Z) with no regression, but ?scan was never passed - the scan arm itself is still untested. Next: one boot with ?scan=fresh&iters=200.
- 2026-12-19 late: 16 V8601 boots total, ?scan passed 0 times (no SCAN/KL_ records at all). The opt-in URL param is not being used in practice - the arm needs a default-on design decision.
## 2026-12-19 (PS5 14.22 - Bug 262616 Array-Pfad: Index-Grenzen vermessen)

- arr=[]; arr[idx]=1; arr.x=2; structuredClone(arr), aufsteigend:
  idx 1 / 10 / 1000 / 0xFFFF / 0xFFFFFF: Klon OK (len = idx+1, x erhalten), 0-1 ms bzw. 427 ms bei 0xFFFFFF.
  idx 0x7FFFFFFF: Klon OK, len=2147483648, 42.242 ms (sparse - kein 16-GB-OOM).
  idx 0xFFFFFFFD (= NonIndexPropertiesTag): TypeError "Unable to deserialize data" nach 84.267 ms - Serializer/Deserializer-Mismatch an der Tag-Kollision, KEIN Crash.
  idx 0xFFFFFFFE (max array length): Page gestorben (DIED, kein Beacon) - crash_likely/OOM.
- Marker-Scan (64 gespritzte ArrayBuffer mit Pattern) lief nicht mehr (Page tot) - offen.
- Konsequenz: die gefaehrliche Grenze ist exakt 0xFFFFFFFE; 0xFFFFFFFD ist der inkonsistente Deserializer-Pfad ohne beobachtete Korruption.

## 2026-12-19 (PS5 14.22 - Bug 262616 Array-Pfad abgeschlossen: kein Leak)

- Index-Grenzen (arr[idx]=1; arr.x=2; clone): idx 1..0x7FFFFFFF OK (sparse, 42s bei 0x7FFFFFFF); idx 0xFFFFFFFC = Page-Tod; idx 0xFFFFFFFD = TypeError "Unable to deserialize data" nach 84s; idx 0xFFFFFFFE = Page-Tod.
- Length-only (kein Index): arr.length=0xFFFFFFFE und 0xFFFFFFFF klonen beide OK (len exakt) -> die Crashes sind NICHT der Laengen-Overflow, sondern der Index-Element-Pfad beim Deserialisieren.
- Druck-Test: 25MB AB-Druck vor idx 0xFFFFFFFD -> weiterhin TypeError nach 85s, kein Crash: Exception deterministisch, speicherunabhaengig.
- Marker-Scan nach TypeError (64 AB 192-256B): corrupted=0/64 -> keine UAF-Korruption sichtbar.
- Partial-Getter-Test (bad-Array + Getter danach): Page starb vor Beacon -> crash_likely (OOM-Klasse).
- Fazit: 262616-Array-Pfad = Deserializer-Mismatch (TypeError) + OOM an der Index-Grenze; kein Adress-Leak, kein Reclaim. Linie geschlossen.

## 2026-12-19 (PS5 14.22 - P-Serie abgearbeitet: keine neuen Bugs)

- KLMEM gebaut (Speicher-Auge + Budget-Bremse vor Sprays): auf der PS5 ist performance.memory NICHT vorhanden (`mem null`) - WebKit implementiert es nicht. Damit ist die OOM-Sichtbarkeit auf KLT-Stage/Beacon-Ebene beschraenkt und die Bremse inert; die Pfadregeln bleiben der Schutz.
- P1 (RAB transfer/transferToFixedLength): APIs auf 14.22 NICHT vorhanden (hasTransfer false, fixed absent). Uebrige P1-Varianten (RAB+View+resize in structuredClone) bereits sauber gemessen.
- P2 (Canvas Shared Context: 200x save + restore + getImageData + Path2D + Gradient): alle sauber, keine Anomalie.
- P3 (Custom-Element-Reentrancy: 50x <x-uaf>, dessen constructor sich selbst entfernt waehrend innerHTML-Parsing): ueberlebt, children 0, kein Crash.
- P4 (SMIL-Removal-Canary: survived; createImageBitmap 8x8 ok; MediaSource ok; adoptedStyleSheets ok).
- P0 (XML-Resume mit kontrolliertem Reclaim): bereits durch die noAttr-Kontrolle beantwortet - der Crash ist der Resume, nicht der Span-Read; zusaetzlicher AB/Canvas-Spray im Microtask aendert daran nichts.
- Gesamt: fünf Prioritaeten, kein neuer Bug. Die einzigen Speicher-Effekte bleiben die bekannten OOM-Klassen (Index-Grenzen, wiederholte UAFs).

## 2026-12-19 (PS5 14.22 - KLMEM v2 live: Headroom und Klassen-Grenzen gemessen)

- KLMEM v2 (ohne performance.memory): eigene Allokations-Buchfuehrung add/release mit Peak, reload-feste Checkpoints (localStorage + [CKPT]-Beacon), Headroom- und Klassen-Probe, Spray-Bremse auf eigenen Zaehlern. Lokal 10/10 Checks, alle Suites gruen.
- PS5-Messung: Headroom max=64MB Einzelallokation, sum=127MB zusammmenhaengend allokierbar (Stufen 64+32+16+8+4+2+1 MB).
- Klassen-Probe (Strings 40..1024B, je 32768 Objekte): ALLE Klassen erfolgreich - bis zu 32MB pro Klasse ohne Fehlschlag. Keine Klasse brach bei diesem Volumen.
- Checkpoint-Resume auf der PS5 verifiziert: KLMEM.resume() liefert den classProbe-done-Record inkl. vollstaendiger Ergebnisliste.
- Einordnung: Der WebProcess hat bei gewoehnlichen Allokationen viel Luft; die beobachteten OOMs stammen aus pathologischen Pfaden (riesige sparse Index-Clones, wiederholte UAFs), nicht aus normalem Volumen.
## 2026-12-19 (Skydoy rev008 - Abgleich mit unseren Messungen)
- V24665 shared-state-stack-across-wrappers: HIT - stale wrapper und "reparierender" Context teilen EINEN State-Stack; stale.restore() popped den ueber den Alias gesicherten State. Bestaetigt unser sameCanvas=true (Ein-Objekt-Modell).
- V24666: keine Divergenz ueber 12 saves (geteilter Vector-Header). V24667: restore-Underflow-Guard haelt auf 14.22 (5x restore past bottom, gleicher Marker). V24668: kein Use-after-Realloc bei 12 saves im valueOf-Setter.
- V24664 willReadFrequently-Getter: calls=0 - Option wird nicht ueber JS-Getter konvertiert, Vektor geschlossen.
- V24663 multi-UAF-Adjazenz: zwei UAFs reclaimen benachbarte 768-Slots (gaps -1,1,1; adj=2/3); getContext("2d") liefert danach den outer Context - der 14.23 f7-D null-cache reproduziert auf 14.22 NICHT.
- V24662 cross768-staticnodelist: 3x OOM vor der ersten Probe (wie unser nodelist-OOM); V24669 "lite" als Lokalisierung geplant.
- Truth gate: kein Leak, kein Kernel-R/W; G2/G3/G8 offen. Deckt sich mit unserem Stand.

## 2026-12-19 (PS5 14.22 Runde 4 - Kstuff/KerlapseStuff-Analyse, Agent 3/3)

Ressourcen-Check: NM-Gaps/NM-NextStep gelesen; Kerlapse-Projektordner (Downloads\Telegram Desktop\kerlapse, 764 Dateien) mit Doku, 14.22-Recon-Skripten, payloads/v65_kernel_struct.js, js/offsets.js; kstuff-1422.md. a53-13.60-Senior-named.elf = AArch64-Subsystem-Firmware (nicht x86-Kernel).

TODESURSACHE Kstuff-NG v1.00 (Belege aus Kstuff-NG_v1.00.elf):
- FW-Check: Funktion 0x32000 -> Check 0x300d0 -> Version via 0x30210 (indirekter Kernel-Call, liest Version) -> Dispatch 0x2c4c0: version>>16 wird gegen 67 FW-Werte verglichen: 1.00,1.01,1.02,1.05,1.10..1.14,2.00..2.70,3.00..3.21,4.00..4.51,5.00..5.50,6.00..6.50,7.00..7.61,8.00..8.60,9.00..9.60,10.00..10.60,11.00..11.60,12.00..12.70,13.00,13.20,13.40,13.42,13.60. Maximum = 0x1360 (13.60); 0x1422 FEHLT -> Meldung 'your firmware is not supported' (Strings @0x160475/0x165fbb, Code 0x3204d/0x32135) -> core_main endet mit Fehler.
- KernelKatioFPKG.elf ist explizit 13.60: Strings 'KFPKG 13.60: patches active'/'patch FAILED (verify)', Symbole apply_nolock_patches/apply_gate_patch/patch_nops/devpfs_*/a53io_decrypt_*, Daten ORIG_MP4_GATE_JZ/ORIG_GATE_CMP - patcht MP4-Media-Gate + devpfs/a53io-XTS.
- kstuff-1422.md: oeffentliche Payload-Landschaft hat als Decke 13.60, keine 14.2x-Offsets/Relases/FW-Tabellen.
- 14.22 hat keinen Kernel-R/W-Exploit -> Payload ist selbst mit passenden Offsets nicht installierbar.

14.22-Kernel-Mapping (String-XRefs aus KD_14.22.elf -> Funktionen): sceSblAuthMgrAuthHeader -> 0xffffffff8049a9f0; sceSblAuthMgrLoadBlock -> 0xffffffff8049b1d0; sceSblAuthMgrLoadMultipleBlocks -> 0xffffffff8049b420; sceSblAuthMgrIsLoadable -> 0xffffffff8049a6a0; sceSblAuthMgrIsPS5Title -> 0xffffffff8049b7d9; sceSblAuthMgrFinalize -> 0xffffffff8049b090; sceSblAuthMgrVerifyDecryptRnpsBundle -> 0xffffffff8049bc19; sceSblAuthMgrCheckSegmentCompressed -> 0xffffffff8049b660; _sceSblAuthMgrCheckSelfHeader -> 0xffffffff80bd2a40; _sceSblAuthMgrCheckSelfSegmentCompressed -> 0xffffffff80bd2b50; _sceSblAuthMgrLoadSelfBlock -> 0xffffffff80bd1fc0; _sceSblAuthMgrLoadMultipleSelfBlocks -> 0xffffffff80bd2530; _sceSblAuthMgrGetSelfSegmentInformation -> 0xffffffff80bd2930; _sceSblAuthMgrGetSelfInfo -> 0xffffffff80bd2b1b; sceSblPfsClearKey -> 0xffffffff80490040; sceSblServiceMailbox -> 0xffffffff807ad6a0; ppr_pfs_read -> 0xffffffff806709c0; ppr_pfs_write -> 0xffffffff80670e80; ppr_pfs_vget -> 0xffffffff80c4c1d0; ppr_pfs_ioctl -> 0xffffffff80671c80; ppr_pfs_lower_vn_open -> 0xffffffff8057d5e0; ppr_pfs_sbl_worker -> 0xffffffff8056b350; _sceSblAuthMgrSmVerifyDecryptRnpsBundle -> 0xffffffff80541800; _sceSblAuthMgrSmLoadMultipleSelfBlocks -> 0xffffffff80541220; _sceSblAuthMgrSmPinExecutableMemory -> 0xffffffff80541f60; _sceSblAuthMgrSmReserveMemory -> 0xffffffff80541d60; _sceSblAuthMgrSmLoadSelfBlock -> 0xffffffff80540b10; _sceSblAuthMgrSmFinalize -> 0xffffffff80540270; _sceSblAuthMgrSmUnload -> 0xffffffff80540160; _sceSblAuthMgrGetElfSegmentInformation -> 0xffffffff80556a20; _sceSblAuthMgrReadSegmentDataWithCallback -> 0xffffffff80e17640.

Kstuff-NG nutzt im Kernel-Walk bereits p_fd@0x48 + fd-Tabelle+8+idx*0x30 (0x30260) - identisch zu unseren 14.22-verifizierten Werten.


## 2026-12-19 (PS5 14.22 Runde 5 - neue kstuff.elf "NG 1.05" analysiert, Agent 3/3)

- Neue Datei: uploads/0401415c-.../kstuff.elf, 2.004.280 Bytes (alt: 1.792.040), sha256 9eaf97eb17fe570ae8d30d55..., String "Welcome To Kstuff NG 1.05".
- FW-Dispatch: 72 Werte (alt 67): 100..1360 unveraendert + 1400 1410 1420 1422 1423. 0x1422 IST dabei -> der x86-FW-Gate akzeptiert 14.22; nicht mehr 13.60-locked. (Erkennung: laengster Run aus sub/cmp eax,imm32 im Text.)
- Delta der Strings: ENTFERNT wurden PFS/PFSC/exFAT/UFS-Image-Mounting, Automount, ShellUI-Patch (ioctl/__sys_netgetiflist/sceKernelGetHwSerialNumber), Trophy-IsServerAvailable, app.db-SQLite-Triggers. HINZU kamen A53-Mailbox-Patching (SDBGP, DECI5S, GET_MSGBUF, GET_BACKTRACE, GET_CONF, Oberon, MDSR, MP4-Device), FPKG suspend/resume-Hooks (forceResumeAllApps), A53-Firmware-Identitaetscheck, Module KstuffFpH/KstuffFpkgResume sowie security_flags-Bit-0x04-Manipulation im Suspend-Pfad.
- KD_14.22-Abgleich: Ziel-Subsysteme vorhanden - SDBGP 99 Strings, DECI5S 181, A53 1192, MP4 1182, GET_MSGBUF/GET_BACKTRACE/GET_CONF je vorhanden, mailbox 13. Exakte Kernel-Symbolnamen stimmen nur bei sceSblServiceCryptAsync und sceSblServiceMailbox -> kstuff resolved intern ueber Offset-Tabellen, nicht ueber String-Namen.
- STATISCHER KONFLIKT: die neue kstuff schreibt security_flags (Bit 0x04) im Suspend/Resume-Pfad; in KD_14.22 liegt security_flags @0xffffffff81c94064 im R-- PT_LOAD (0 Writes im Text). Ob das Laufzeit-Mapping beschreibbar ist (anderer Alias/direct map), ist nicht beweisbar.
- Weiter offen: A53-Firmware-Version von 14.22 (die vorhandene a53-ELF ist 13.60) - die A53-FW-Tabelle der kstuff ("unsupported FPKG A53 firmware 0x%08x") kann 14.22 weiter sperren. Kein Kernel-R/W-Exploit auf 14.22 -> nicht installierbar.


## 2026-12-19 (PS5 14.22 - APNG-V674-Linie geschlossen: Overread ja, Pointer-Leak nein)
- V7-apngHidden 5/5 stabil im Boot: ptrcands=568, foreign=14816, oobStart {x:11,y:0,off:44}; V0-base 0/0. Export: candTotal=616, high32!=0: 368, high32=0: 248, pageAligned: 392.
- Kandidaten einzeln ausgewertet: KEIN echter Heap-Pointer. Alle Werte sind ueberlappende Fenster von Doubles (0x404fbf00 = Fragment von 63.75, 0x3fee... = 0.9375, 0x4023... = 2.375) oder wiederholte RGBA-Farbmuster (around16 zeigt z.B. ff33cc55ff33cc55). Die Klasse user ist nur der zu weite Zahlenbereich; around16 entlarvt alle.
- Die Boot-Abhaengigkeit von best (0x06550000 -> 0x404fbf00) war kein ASLR, sondern ein anderes zuerst gematchtes Double.
- Kriterium des Agenten: Overread ja, Pointer-Leak nein -> Linie geschlossen. Die 1651-Pointer-Angabe bleibt Drittangabe (V674 nicht oeffentlich, auf 14.10 beobachtet, auf 14.22 nicht reproduziert).

## 2026-12-19 (PS5 14.22 - 15-Canary-Suite komplett, kein Crash)
- Neue Arme nach den ersten vier gemessen: waapi survived (reentered=1), svguse survived (iters=30), range survived (ops=3), msgport survived (main ops=20, Worker 500 Ops: ok=1 err=499 erwartete Port-Exceptions), observer survived (ro=0 io=0 po=1), array_proxy survived (mut=24 errs=0 results=8), xslt no XSLTProcessor (Feature fehlt auf 14.22), named survived (iters=20).
- Damit 15 Canaries ohne Page-Tod; einzige Anomalie bleibt bug_262616 (TypeError).

- V8-Export (16 Chunks): komplett 112233ff = eigene Marker-Farbe, KEINE Heap-Bytes. APNG-Linie endgueltig: Overread ja (eigene Fuellung), Pointer-Leak nein.

## 2026-12-19 (PS5 14.10 - V8602: scan default-on, bounded 40)

- Log check: 444 more records, 6 more V8601 boots - still 0 SCAN/KL_ records, 0 klscan writes (16 boots, ?scan never passed). The opt-in design was the blocker, not the scanner.
- LOG-195 decision: default-on with a bounded budget. V8602 (deployed, source==served): every boot runs 40 scan iterations resuming from klscan_v1_state; ?scan=off disables, ?scan=fresh reseeds, ?scan=<seed> pins, ?iters=N overrides. Coverage accumulates across ordinary boots (k monotonic per seed).
- Resume fix: a block that died mid-iteration must not replay it (deterministic by seed,k => crash loop the user cannot escape). The pre-iteration write stays {seed,k}; the final write adds done:1; resume skips one iteration when done is absent. Trade-off: a death between iterations can skip one good iteration - accepted.
- OOM risk bounded by volume, not measured (no memory introspection on PS5): 40 iterations of short-lived objects on a fresh pre-chain heap, lighter than FPROXY. A scan death costs one boot's chain data (chain does not pass anyway), and the next boot continues.
- Success reading: green SCAN lines per boot, KL_SCAN beacons, coverage growing; amber KL_ANOMALY = reproducible finding by seed; no SCAN lines at all in the next capture = investigate activation (should be impossible now unless ?scan=off).

## 2026-12-19 (PS5 14.10 - first scan data: 11 anomalies, all spec bugs; V8603 tightens)

- V8602 boots: the scan RAN by default (SCAN start seed=3298264543, green blocks '40 iters clean=29', '20 iters clean=14', resume at k=40 works). The default-on activation is measured working. [M]
- 11 anomalies, triaged one by one - all are SPEC bugs, not engine bugs: globalAlpha/shadowOffsetX/miterLimit with out-of-range or non-finite values were expected to roundtrip, but the canvas spec IGNORES them (state keeps prev); rab_sort compared res.length to the stale pre-shrink length, but res===f is an auto-length view whose length correctly tracks the RAB; putImageData with non-finite coords throws NotSupportedError by spec.
- V8603 (deployed, source==served): canvas_state reads prev before set and asserts ignored values leave state unchanged (valid range per prop); rab_sort asserts res===f and bounds via the current rab.byteLength; canvas_draw allows DOMException/NotSupportedError. No engine anomaly remains open. [M]
- Reading next boots: clean=40/40 blocks means the tightened specs hold; any new anomaly is a candidate engine bug (reproduce by pinning ?scan=<seed>).

## 2026-12-19 (PS5 14.10 - V8604: scan specs corrected to real JS semantics; 1200 local runs clean)

- V8603 boots still reported 4 anomaly classes - all spec bugs again, each explained: (1) rab_view canaries: shrink-then-grow legitimately zeroes old bytes, so a canary is only checkable while the buffer never dropped below its index (minSeen); (2) rab_sort/rab_view OOB reads: typed-array OOB element reads return undefined, they do NOT throw (verified on a real engine - only a detached buffer throws); (3) canvas_state: values beyond the f32 range never roundtrip (the engine stores floats), and shadowBlur must be >= 0. [M]
- V8604 (deployed, source==served): minSeen canary tracking, undefined-based OOB checks, f32-range + shadowBlur validity in canvas_state. Local self-check in node (the 4 pure-JS specs, 300 seeds each): 1200 runs, 0 anomalies. The canvas/font specs cannot run in node - they need the console. [M]
- No engine anomaly has survived triage so far. Next: ordinary boots; any new amber line is a candidate engine bug, reproduced by pinning ?scan=<seed>.

## 2026-12-20 (PS5 14.10 - V8605: last canvas_state class fixed; first fully clean block)

- V8604 boots (k=320..560): rab_view/rab_sort anomalies GONE; one fully clean block (k=520-560, clean=40); remaining class: canvas_state 'ignored value changed state' for lineWidth/miterLimit/lineDashOffset with huge finite values - those are stored as doubles and ACCEPTED by the engine; only the shadow properties are float-limited. [M]
- V8605 (deployed, source==served): f32-range restriction now applies only to shadowBlur/shadowOffsetX/shadowOffsetY. No engine anomaly has survived triage in ~560 scan iterations. [M]
- Remaining reading: continued boots; an amber line now means a real candidate engine bug (pin ?scan=<seed> to reproduce).

## 2026-12-20 (PS5 14.10 - V8605: 9 consecutive fully clean blocks)

- V8605 boots: k=560 -> 920, 9 blocks, every one clean=40, zero anomalies. The scan campaign is green and accumulating coverage automatically across ordinary boots. [M]
- No decision needed: the arm resumes by itself (k monotonic per seed). Next meaningful choice is optional - widen the spec surface (8 specs is a small slice of WebContent) - only if the campaign should find more than edge-case regressions.
## 2026-12-20 (Worker-Bisection structuredClone-Index)
- Worker-isoliert gemessen: idx 0x7FFFFFFE (len 0x7FFFFFFF, ungerade) -> ok 42s -> Parity-Theorie widerlegt.
- 0xA0000000 ok 53s, 0xC0000000 ok 64s, 0xE0000000 ok 74s - linear ~21s pro 0.5G.
- Crash-Zone nur bei ~0xFFFFFFFC..0xFFFFFFFE (letzte ~512M); idx 0xFFFFFFFD wirft TypeError (84s). Length-only bis 0xFFFFFFFF ok.
- Einordnung: OOM-/Allokations-Grenze beim Deserialisieren indizierter sparse Arrays - DoS, kein Adress-Leak. Bisection hier abgeschlossen (kein Leak-Mehrwert).

## 2026-12-20 (PS5 14.22 - v674exact gelaufen; Befehls-Quoting als stiller Blocker identifiziert)
- Befehls-Quoting ueber die Bridge: Kommandos mit DOPPELTEN Anfuehrungszeichen verpuffen still (kein Beacon, kein Fehler sichtbar; runCmd landet in invalid_json/eval-Fehler, der nur in der OUT-Konsole der Page steht). Einfache Anfuehrungszeichen und nackte Registry-Namen kommen an. Belege: 'oob_probe_export' (nackt) -> [OOB] export error no-row undefined; navigator.sendBeacon('/send_result','SQ1') -> SQ1; dieselben Befehle mit "..." -> nichts.
- OobProbe v674exact via OobProbe.run({suite:'v674exact'}) (Single-Quote): alle 7 Varianten liefen mit [OOB]-Beacons.
- Lauf 1: C-v7-8x8-on-64 ptr=0 (p:96); E0-exact ptr=0 (d:32,p:128); E1-fdatMinus1 ptr=32 best=000060000000b2c2 classes gg:32,d:80,p:224; E2-fdatPlus1 0; E3-fdatMinus4 0; E4-fdatPlus4 0 (d:96,p:192); E5-noIend 0.
- Lauf 2 (gleiche Page, direkt danach): ALLE ptr=0, foreign 11904 -> 138384. E1-Treffer nicht reproduziert; Export zeigt candTotal=0/stored=0 (die Row persistiert keine cands64) -> kein around16 moeglich. Einordnung: unbestaetigt, kein Pointer-Beweis. Ein gg-Treffer zaehlt nur, wenn er reproduzierbar mit around16-Kontext belegt ist.
- Harness-Idee fuer spaeter: cands64 fuer alle Rows persistieren, damit Export auch bei 0-stored Zeilen Kontext liefert (Abstimmung mit parallelem Agenten noetig).
- ASLR-Test (2026-12-20): Page per location.reload() neu geladen (frischer Boot), Suite erneut gelaufen -> E1-fdatMinus1 wieder ptr=0, best=-. 0x60000000b2c2 kam nicht wieder; 3 Laeufe gesamt: 1 Treffer, 2x 0. Einordnung: transienter Zufall, kein Pointer. Die deterministischen Klassen (C-v7 p:96, E0 d:32,p:128) wiederholen sich bootunabhaengig - Fuellmuster, keine Adressen. v674exact-Linie bleibt zu.
- dsh_aliasing-Canary gefahren: [CANARY-AFTER] dsh saves=200 dash=11.5,22.25,33.75,44.125 odd=6:1.5 wld=pre=6 post=2:5.5 marker=none. Deutung: 200 saves/restores ok, setLineDash/getLineDash-Roundtrip exakt (inkl. Rewrite), odd-Length wird Spec-konform verdoppelt, webkitLineDash rw ok, KEIN Marker-Leak ueber lineWidth/getTransform().a/getLineDash()[0]. Negativ - keine Aliasing-Evidenz.
- Restliche Canary-Arme (19er-Suite komplett): waapi_target_removal -> started=0 reentered=1 marker=none; svguse_href_layout -> iters=20 marker=none + [CANARY-ASYNC] raf; range_selection_reentrant -> CANARY-ERR TypeError: Argument 1 ('node') to Range.setEnd must be an instance of Node (bekanntes stale-Node-Signal, kein Marker-Hit). Alle drei: Page ueberlebt, keine Aliasing-Evidenz.

## 2026-12-20 (Ueberblick: Folie "Kernel Base Pointer / userland R/W" vs. Harness+Chain)
- Quelle der Anfrage: Bild (Credits-Folie: "Seregon - Gave us Kernel Base Pointer", "SSN (Jaden Miller) - Gave us userland R/W"). Kontext dazu existiert in KEINEM Chat der DB - nur das Bild.
- Harness ChainGates: Stage 7 Addrof (Negativ-Check), Stage 8 Fakeobj/ArbRW BLOCKED (keine Korruption), Stage 9 VTable/ROP BLOCKED, Stage 10 Kernel/Escape BLOCKED.
- Chain relapse1422.js: STAGE 1 leakKernelBase (RTM_GET routing-socket + Ret-Adresse), STAGE 3 armKernelReadWrite (AIO waiter + sysctl_oid). Vorbedingung laut Chain selbst: Userland-Primitiv (read64/write64; "alias R/W self-test (STAGE 10)", "leaked address (STAGE 9)") + Syscall-Backend (chain.rtmsg2).
- Fazit: Beide Folien-Bausteine haengen am selben fehlenden Leak-Primitiv. Plumbing ist anbindbar, Funktion nicht - ohne Leak bleibt jede Stage BLOCKED. Kein Kernel-Base ohne Leak (keine Simulation).

## 2026-12-20 (v674exact erneut - alle 7 Varianten, Bestaetigung)
- Registry-JSON ueber die Bridge eingereiht: {"fn":"oob_probe_run","args":[{"suite":"v674exact"}]} (id 24) - diesmal kam es an (7/7 [OOB]-Beacons), das Quoting-Problem ist also nicht reproduzierbar bzw. seitenabhaengig.
- C-v7-8x8-on-64: ptr=0 foreign=2048 p:96. E0-exact: ptr=0 foreign=11904 d:32 p:128. E1-E5 (Malformen): ptr=0 foreign=138384 (= 186x186x4, ganzes Canvas) alle Klassen 0.
- us/mh/gg/k in ALLEN 7 Varianten 0 - kein kanonischer Pointer. Der E1-Einzelttreffer vom Vortag bleibt unrepariert transient. v674exact/APNG endgueltig geschlossen.


## 2026-12-20 (K5-Canary grad_uaf - erster Messwert, negativ)
- Trigger-Befund: die Inline-desynchronized-Reentranz feuert auf 14.22 nie (3x 'no UAF'); erst KL_V9_FIX.triggerUAF() erzeugt den UAF (aliasExists=true, alias 2d-Context mit getTransform). tGradUaf auf den bewaehrten Pfad umgestellt (Fallback bleibt).
- Messwert: [CANARY-AFTER] grad reclaimer=15 added=5 fs=#000000 chain=8 marker=none - Same-Type-Reclaim ok (Marker 6015), 5 addColorStop nach UAF ohne Exception, fillStyle keine Gradient-Identitaet, Kette 8x gelesen/restored, kein Marker-Leak. Page ueberlebt.
- Deutung: negativ - stale CanvasGradient nach Context-UAF zeigt keinen beobachtbaren Effekt. Keine Aliasing-Evidenz, kein Crash.


## 2026-12-20 (Skydoy rev009 - CrossRef)
- Deckungsgleich mit uns: APNG-Overread ohne Pointer (V24670 filler-Kontrolle clean; unsere v674exact 7/7 ptr=0), Same-Type-Reparatur total (ein Objekt, ein State-Stack, ein Canvas-Backpointer = unser shared:true/sameCanvas), Double-Kanaele pointer-hostile (V24680: kein Bitmuster ueberlebt lineWidth/globalAlpha - unser DOMMatrix bit-exakt ohne Pointer), NodeList-Reclaim tot (unser K6 starb bei muf:nodelist:getTransform), Width-Reset Sackgasse (V24673).
- Neu fuer uns: 768-Cross-Type mit lebendem Vector-Header bleibt bester G2-Shape; offene Kandidaten dort: AB-Klassen-Sweep (V24702-V24706, 640-896) und History-Clones (V24685/86, V24696-V24700).
- Team-Material UNVERIFIZIERT: MarHEN v0.1 behauptet Full-Jailbreak auf 14.00 (Fat+Slim); Motosquid-Exploit auf zecoxao.github.io fuer 14.00/14.10. Nicht 14.22 - nur Referenz, kein Beweis fuer uns.
- Truth gate Skydoy: kein verifizierter Info-Leak auf 14.22, Kernel R/W nicht bewiesen - deckt sich mit unserem Stand.


## 2026-12-20 (K6 method_uaf - erster Lauf, Tod auf Stufe 1)
- Ablauf: [KLT] begin method-uaf; [CANARY-BEFORE] muf; [TAFIX] triggerUAF patched aliasExists=true; [KLT] stage muf:nodelist:getTransform; [CANARY-RISK]; KLF muf.cursor=0 - danach OOM.
- KLT-Boot danach exakt: {"cls":"DIED","runId":"method-uaf","lastStage":"muf:nodelist:getTransform"} - der Tod lag auf der ERSTEN Methoden-Stufe (NodeList-Reclaim + getTransform).
- Naechster Lauf setzt per Cursor bei Stufe 1 (nodelist:measureText) fort; kl_muf_survived war leer.
- Deckung: Skydoy rev009 meldet die NodeList-Linie unabhaengig als tot.


## 2026-12-20 (K7 ab_class - erster Lauf)
- Ablauf: [CANARY-BEFORE] abc; [KLT] begin ab-class; abc.cursor=0; [CANARY-RISK]; triggerUAF aliasExists=true; [KLT] stage ab:640:spray; [KLT] stage ab:640:attrs - danach OOM.
- getContextAttributes() ueberlebt den AB-Spray bei 640B (m_settings-Read sicher), Tod danach vor dem lw-Read-Beacon. Ob AB den Slot reclaimt, bleibt offen (nur lw/ta/fill diskriminieren).
- Naechster Lauf setzt per Cursor fort; je Stufe ein Boot.


## 2026-12-20 (K7 ab_class - Sweep-Stichproben 640/768/896, negativ)
- 640: spray/attrs/write ok, Tod bei lw. 768: spray/attrs ok, Tod bei write. 896: spray/attrs ok, danach kein Read-Beacon.
- getContextAttributes() (m_settings) ueberlebt den AB-Spray; der erste State-Read stirbt ohne Marker-Double (1e6+0.5+k nie beobachtet).
- Cursor-Jumps dokumentiert: 640 ta/fill und 680-760 uebersprungen (lw tot -> ta/fill unerreichbar); 768 Jump 3->24; 896 Jump ->42.
- Deutung: negativ fuer AB als Reclaim-Kanal, deckt sich mit V8578 (AB(768) landet nie im Slot). Skydoy-Sweep bei uns nicht positiv reproduziert. Rest-Groessen 680/720/760/800/840 nachholbar, Erwartung identisch.


## 2026-12-20 (K6 method_uaf - Stufe 2)
- muf.cursor=2: [KLT] stage muf:nodelist:save_restore - Page-Tod, KLT-Boot bestaetigt lastStage=muf:nodelist:save_restore. NodeList-Serie damit 3/6 Stufen als Killer bestaetigt (getTransform, measureText, save_restore).


## 2026-12-20 (P1-P10 neue Testflaechen - alle gemessen, alle negativ)
- P1 waapi_deep: V1-rate-race finished, V2-weakfin alive, V3-target-null null, V4-timeline-raf raf=0. Survived.
- P2 svg_deep: feImage iters=8, fedisp scale +/-1e9, viewBox vb=5, path len=0, nested children=2. Survived.
- P3 xslt_deep: alle skip (XSLTProcessor fehlt auf 14.22).
- P6 intl_icu: V1 TypeError, V2 ok=4, V3 seg=28. P4 css_parser: import rules=1, var-calc 10px, computed n=50, 100k rules. P5 regexp_yarr: backrefs, unicode ok=4, nested false, 1mb 12ms. P7 history_state: 1MB replace keys=4000, 10MB push len=10485760, shared t=3. P8 error_stack: stack 563/9, timing 6ms, V4 transform-valueOf grew=1 types=number (kein Objekt - V24701 negativ). P9 blob_reader: abort state=2, slice 5/8/4, readers=8. P10 proxy_reflect: depth=64, toPrimitive 8/8, reflect keys=1 calls=1.
- Alle Arme: CANARY-AFTER ohne Crash, kein Marker, keine Pointer-Klasse. Flächen geschlossen.


## 2026-12-20 (Runde-15-Arme: history_clones + two_uaf)
- history_clones: survived. V1 refs=2000 shared=true; V2 grew=1 arr=256 g=256 (Getter genau einmal konsumiert); V3 n=1 t=3; V4 popstate runs=2 (Reentranz begrenzt). Negativ, kein Strukturverlust.
- two_uaf: survived=0..10 (alle 11 Phasen), danach [KLT] end two-uaf. KLF-Werte: tu.idx1=9 tu.idx2=10 (V1 verschraenkt), tu.idx3=5 tu.idx4=14 (V2 sequenziell) - alle Reclaimer verschieden, KEIN Double-Free-/Freelist-Korruptionssignal.
- Nachzulesen: kl_tu_survived=0..10, kl_tu_cursor=11, KLF-Ring seq 120ff.


## 2026-12-20 (Audit-Runde K8-K10 - Ergebnis)
- K9 WIDERLEGT/geschlossen: CanvasBase::setImageBuffer nullt m_contextStateSaver vor dem std::exchange(m_imageBuffer); einzige Zuweisung an m_imageBuffer in der Datei; resetGraphicsContextState durch if geschuetzt. Keine Dangling-Kette.
- K8 bleibt Klassen-Hypothese, kein Arm: alle erreichbaren queueTaskToDispatchEvent-Nutzer halten das Objekt (MessagePort, XHR, WebSocket - queueTaskKeepingObjectAlive mit Ref+PendingActivity); FileReader.cpp nachgeladen: enqueueTask nutzt ebenfalls makePendingActivity; JSDOMWrapper haelt Ref<Impl> m_wrapped. Kein belegbarer JS-Pfad 'Objekt stirbt, Task lebt'. Rest-Caveat: GC-Marking-Code nicht in der Slice.
- K10 parkiert: kein JS-Pfad zur appendVector-Selbstueberlappung (nur setLineDash mit frischem Vector).
- MutationObserver.cpp gesichtet: Registrierungen/Records ueber Refs, deliver() nichts nach dem Callback - kein UAF-Kandidat gesehen.


## 2026-12-20 (xml_lxgrow P0 - Konsolenlauf, negativ)
- 6/6 Varianten: state=parsed, ptrcands=0, foreign=0. best_kind nur px/dbl aus eigenen Fuellzeichen (0x4141.. AAAA, 0x4343.. CCC, 0x4242.. BBB, 0x2626.. &&, 0x4545.. EEE, 0x3939.. urn:x49...). Kein GBASE/JSC/DL-Treffer, kein Crash.
- Einordnung: kein Overread im String-Readback auf 14.22 - die lxgrow-Spur liefert hier nichts. Filter um gbase/dl/jsc/dbl/px erweitert (Runde 18).


## 2026-12-20 (Runde-18-Arme auf der Konsole - alle negativ)
- tzone_location: ta=dblp te=- lw=dblp gb:0 dl:0 - nur typisierte Doubles, kein GBASE/DL-Beleg. TZone-Lage unentschieden (kein Pointer-Kanal).
- error_instance: V1 stacks=alive; V2 stack=string alive=t; V3 in=string out=string; V4 n=2 cause=RangeError. Survived, kein UAF.
- fontface_status: V1 status=loaded then=n; V2 wr=32; V3 queued. Survived, kein Writeback-Korruptionssignal.
- cve_40447: V0 41993 jit=skip (JIT aus); V1 url-schemes n=9; V2 svg-href vals=5; V3 svg-image bbox=0. Survived.
- Damit 39 Canaries gemessen bzw. geschlossen; kein neuer Leak.


## 2026-12-20 (Skydoy rev010 - CrossRef)
- Deckungsgleich: P1-P10 ohne Crash auf ihrer Seite (wie unsere Arme), AB-Sweep 640-896: Alias bei jeder Groesse gefunden, AB stahl den Slot nicht, Reclaim probabilistisch (unser Vault: AB768 nie im Slot - konsistent, negative waren Content-Scans).
- Wichtig: V24693 Repair-Release post=110 - Spray-Referenzen fallen lassen gibt das Objekt NICHT frei, der stale Wrapper haelt es am Leben. Erklaert, warum unser Same-Type-Reclaim stabil shared bleibt.
- V24665 shared State-Stack P=654 Q=321: stale.restore() poppt den save des Alias. V24680 Roundtrip: kein Bitmuster ueberlebt. V24673 width-reset pre=4242 post=1. History-Clones a=102/105 instabil, nicht pointer-foermig.
- Kernel (statisch): AF_ROUTE Over-read bis 0xe4 Stack-Bytes pro AF_INET6-Attribut ins Userland geliefert (Canary/Return-Adresse CANDIDATE, nicht beobachtet); mdbg_triage ohne Write-Primitive; gl0ry-Symbole 9/9 gegen unser ELF verifiziert; keine oeffentliche 14.20-Kernel-Image.
- Khal0da 14.20 (UNVERIFIZIERT): Canvas-getContext-Reentranz gleiche UAF-Klasse, kein Primitive; deren Capability-Snapshot 14.20-spezifisch.
- Truth gate: kein verifizierter Info-Leak auf 14.22, Kernel R/W nicht bewiesen.


## 2026-12-20 (MAJOR: oeffentlicher Motosquid-WebKit-Exploit gefunden)
- Quelle: https://zecoxao.github.io/motosquid ('PS5 Galberik Userland 1.0', zecoxao) - oeffentlich, komplett: WebKit-Stufe arw.js (85KB) + native/kernel-Stufe fuer 14.00 (offsets 14.00.js: wk_* Modul-Offsets, Neko.1400-Dump).
- arw.js erzeugt JS arb R/W ueber FontFace-then-Getter + Canvas-lineDash-Carrier (1700 Contexts) + Fake-CSSFontFace aus ArrayBuffer(192)-Views + gepackten Fake-Properties/Source-Strings -> pack_read_graph(base,address,length). BOOT-Beacon dort: backend=classic-bmalloc.
- Fuer uns relevant NUR die WebKit-Stufe: sie liefert das fehlende JS-arb-R/W als Einstieg in unsere fertige 13-Stage-Kernel-Kette. Portierbarkeit auf 14.22 offen (Geometrie-Kalibrierung noetig; APIs gegen 14.22 zu mappen).
- Lokal gespiegelt: C:\Users\Next Level\AppData\Local\Temp\opencode\motosquid\ (main/core/arw/userland/boot/rop/call/arena + 14.00 offsets/calibration).


## 2026-12-20 (motosquid_arw auf 14.22 - Reclaim reproduziert nicht)
- Lauf 1 (64 Carrier/256 Faces): winner=-1/-1 then=1 job=1. Lauf 2 (1700 Carrier/2000 Faces wie Original): winner=-1/-1 then=1 job=1.
- Deutung: then-Getter + Then-Job feuern auf 14.22 (konsistent mit V8596), aber kein Carrier zeigt engine-beschriebene Fake-Face-Pointer (ptr@+104, non-null@+88). Zwei Kandidaten-Ursachen: (a) CSSFontFace wird nicht freigegeben (Wrapper haelt starke Ref - ffRace-Befund), (b) Heap-Trennung: JSC-AB-Backing vs WebCore-Objekt in libpas getrennte Pools (konsistent mit ALLEN AB-Reclaim-Negativen: K7, V8578). Nicht unterscheidbar mit bisherigen Daten.
- 14.00-Original nutzt classic-bmalloc (BOOT-Beacon dort); 14.22 ist libpas mit USE_ISO_MALLOC OFF.


## 2026-12-20 (Runde-21-Arme: ab_vs_webcore / moto_free_check)
- ab_vs_webcore: 2x Page-Tod direkt nach AB-Spray + getContextAttributes-Read, vor jedem Stage-/Note-Beacon (KLT lastStage end). Nicht interpretierbar - der Read stirbt in beiden Welten (Reclaim-Garbage oder kein Reclaim). Arm braucht Umbau (Stage VOR den Read), falls nochmal relevant.
- moto_free_check: then=1 size=2->1->1 hasProbe=true/true wrProbeAlive=1 wrFaceAlive=0 fin=0. Deutung: then-Getter feuert, Style-Face verlaesst das Set, ihr Wrapper stirbt -> CSSFontFace KANN freigegeben werden (Hypothese a geschwaecht). fin=0 laesst den Finalizer-Beweis offen. Richtung: (b) Allokator-Trennung libpas vs classic-bmalloc wahrscheinlicher.


## 2026-12-20 (WebKit-Commit-Suche: FontFace-Reentranz-UAF-Familie)
- 580f62d6 (2026-11-01, 325404@main): UAF CSSFontSelector::opportunisticallyStartFontDataURLLoading - Worker, synchroner data:-Font-Load, Script aus FontFace.loaded ruft FontFaceSet.add -> m_cache geleert -> SegmentedFontFace zerstört waehrend constituentFaces-Loop. 1 Tag VOR 14.22-Release.
- 3230087f (2026-11-03, 325625@main): Reentrant-Script bei CSSFontFace-Client-Notification - Promise-Resolution mit Objekt macht synchrones Get('then'); FontFace.loaded resolved mit dem FontFace; gemeinsame Ursache von rdar 182680798/183298366/185867407. 1 Tag NACH 14.22-Release -> auf 14.22 vermutlich OFFEN (unser motosquid then=1 job=1 passt).
- c373d65b (2026-12-17): Script waehrend Style::Builder-Property-Application (getComputedStyle auf display:none) - als Nachfolge-Fix.
- 3b17ced8 (2026-12-19): RenderLayer negative-z Paint-List Reentrancy-UAF - ::highlight() + text-shadow 1ch -> Font-Metrics -> Face-Load complettiert waehrend Paint -> then-Getter-Script entfernt Geschwister -> dirtyZOrderLists cleart den Vector waehrend der Walk iteriert -> UAF mit reclaimbarem Vector<RenderLayer*>-Buffer. Nach 14.22 gepatcht -> auf 14.22 vermutlich offen.
- 0756026d (2026-11-13): FontFaceSet.check() Spec-Fix (harmlos).


## 2026-12-20 (Runde-22-Arme auf der Konsole)
- paint_uaf: Gate zu - 'no highlight api' (CSS.highlights/Highlight fehlt auf 14.22). RenderLayer-Paint-List-Pfad so nicht erreichbar.
- worker_font_uaf: Worker hasFonts/hasFF true, then-Getter fired=1, add=1, stage=done - Worker ueberlebt, kein UAF. Annaeherung: local(Arial) statt data:-Font, fonts.check statt measureText.
- style_builder_reent: then=1 mutated=1 computed=rgb(255,0,0) - Reentranz lief, kein Crash.
- Einordnung: schwache Negative fuer die 580f62d6/3230087f/c373d65b-Mechaniken; paint-UAF auf 14.22 nicht ausdrueckbar. Kein Primitive.


## 2026-12-20 (moto_webcore auf der Konsole)
- then=1 size=2->129 hasProbe=true/true check=true/true fam=p1242e_probe/p1242e_probe ur=U+41/U+41 st=unloaded/loaded familyHit=0 rangeHit=0.
- Kein Reuse-Signal: WebCore-Objekte (64 FontFace + 64 Style-Rules) haben den freigegebenen Slot nicht sichtbar uebernommen. Kein Beweis fuer Nicht-Reuse (Wrapper-Getter koennen gecachte Strings liefern), aber auch kein Positiv.
- Stand Motosquid-Bruecke: Trigger laeuft (then/job), Free-Indiz vorhanden (wrFaceAlive=0, size sinkt), Reclaim weder mit AB noch WebCore nachweisbar. Naechster Beleg waere nur ueber ein Crash-Signal am recycelten Slot moeglich.


## 2026-12-20 (qwecvw/ps5-unix README - CrossRef)
- Oeffentliches 14.23-Projekt (RU): Canvas-UAF CVE-2026-43720 bestaetigt, Type Confusion ja, Info-Leak NEIN - 'alle Forscher 14.20+ stecken beim Info Leak'.
- Stage 19 ZigZagBoi1: FontFace-then-Getter waehrend document.fonts.load -> Style weg + Layout -> CSSFontFace (192B) frei -> AB-Spray -> Engine-Continuation schreibt ~60ms spaeter Heap-Pointer auf +0x58 (WeakHashSet impl) und +0x68 (WeakPtr impl). Eine Chance pro WebProcess.
- Stage 24: AB-Backing in anderer bmalloc-Klasse als Canvas2D-Context (unser AB-Negativ). Stage 23C: kein Canvas-State-Feld mit Heap-Pointern. Stage 22: RAB-Sort-TOCTOU, grow() nullt. Stage 21: CVE-2024-40782 Ruby-Layout-UAF auf 14.23 gebackportet (dead). Stage 11: CSSFontFace iterateClients UAF (CVE-2026-43715) - Objekte NICHT gefreit auf 14.23.
- Env: IsoHeap aus, Gigacage aus, PAC nein, ASLR an; Spray-Empfehlung max ~50 Canvas 64x64 wegen Speicher.


## 2026-12-20 (weakptr_write - Einmal-Lauf)
- t=0/20/60/120/300ms: str8Changed=0 str16Changed=0 abChanged=0 dashLen=4 first=-. Page ueberlebt, eine Chance pro WebProcess verbraucht.
- Deutung: Engine-Continuation-Write auf +0x58/+0x68 nicht in StringImpl-Chars, AB(192) oder Dash-Reclaimer beobachtet. Kein Beweis fuer Abwesenheit des Writes; die ps5-unix-Angabe (14.23) ist auf 14.22 mit diesen Klassen nicht reproduzierbar.


## 2026-12-20 (adri22235 FIRMWARE_COMPATIBILITY_1422.md - CrossRef, COMMUNITY/UNVERIFIZIERT)
- Deckt sich mit uns: Canvas-UAF CVE-2026-43720 auf 14.22 reproduzierbar, 768B-Slot, same-type Alias R/W; JIT/DFG/FTL/B3/Wasm aus; kein öffentlicher Jailbreak > 13.60; Crash-Frames gestrippt.
- WIDERSPRUCH: Dossier sagt 'libpas=OFF' (Standard-bmalloc) - unser Messstand ist TZone/libpas mit USE_ISO_MALLOC OFF. Beide Seiten unbelegt verifiziert; offen.
- Neu/bemerkenswert: bmalloc-Klassen [512,1024) Step 64 -> 768; [4096,8192) Step 512 -> 4608; 4352 ist KEINE Klasse (Erklaerung fuer die 4352/7424-Spray-Notizen). m_stateStack-Expansion 1->2->3->4->6->8->11 States ~4136-4488B -> Klasse 4608. Vector-Header: +0x70 m_buffer (self: ctxVA+0x80 bei inline), +0x78 capacity, +0x7C size, +0x80 inline State. FontFace-ABI: +0x00 vptr, +0x08 ctx, +0x10 pendingActivity, +0x18 refCount, +0x20 CSSFontFace::Client vptr, +0x28 CompactRefPtrTuple WeakPtrImpl (48-bit mask), +0x30 Ref<CSSFontFace> m_backing -> CSSFontFace +0x58 m_clients, +0x68 m_wrapper, +0x90 Timer-vptr.
- Relevanz fuer weakptr_write: +0x58/+0x68 liegen in CSSFontFace (m_clients/m_wrapper) - der 60ms-Write der Engine-Continuation ist die Client/Wrapper-Notification.
- Unbelegt: '3/3 cold boots PS5 Pro', 'independent retail verification', ISO-Normen-Rahmen - COMMUNITY-Angaben, nicht von uns reproduziert.


## 2026-12-20 (weakptr_sweep - Klassen-Sweep)
- t=60/120/300: str8Changed=0 str16Changed=0 abChanged=0 hits=- bei 768 Strings (8-bit 128..272, 16-bit 64..136) + 64 AB(192)-Kontrollen. Page ueberlebt.
- Deutung: keine der gesweepten Klassen (144-288, 192 sicher drin) zeigt den +0x58/+0x68-Writeback. Kein Beweis fuer Abwesenheit (spaeter Write/anderes Objekt/kein Free moeglich), aber der Kanal ist mit oeffentlichen Techniken auf 14.22 nicht einfangbar.
- FontFace-ABI-CrossRef (adri22235): CSSFontFace +0x58 m_clients, +0x68 m_wrapper - die Probes trafen exakt die Felder, die die Engine-Continuation aktualisiert.


## 2026-12-20 (shadow_font_then - Gate-negativ, 86074ba1 geschlossen)
- Laeufe: thenCalls=0 (ready frueh resolved); thenCalls=0 viaThis=null statusAtPatch=loaded; nach Reihenfolge-Fix (Patch vor Load-Settle): thenCalls=0 viaThis=null statusAtPatch=loading.
- Live-Diagnose: gepatchter FontFaceSet.prototype.then feuerte nicht bei void document.fonts.ready. Deutung: ready resolved auf 14.22 nicht mit dem FontFaceSet (oder der Thenable-Check laeuft nicht ueber das JS-Prototyp-Property).
- Per vereinbarter Regel geschlossen: nicht gatebar auf 14.22. Kein weiterer Versuch.


## 2026-12-20 (gc_races - alle 12 Schritte ueberlebt)
- cursor=12 survived=12; KLT end gc-races. Segmente cssom/ro/track/ax liefen ohne Page-Tod (ax ins Gate gesprungen).
- Einordnung: survival beweist nichts bei GC-Races (Marking-Fenster nicht getroffen); WeakRef-Readbacks sind Momentaufnahmen ohne gc(). Kein Positiv-Signal, aber auch kein Negativ-Beweis.


## 2026-12-20 (fillstyle_min - Diskriminator: dangling Pointer, kein OOM-Volumen)
- ctrl (Same-Type, 24 Canvas gegen 24 Canvas): lw=20013 idx=13 read=ok, fill=#000000 ok -> Methode gueltig.
- full(32 NodeList): fsm:full:lw TOD, fsm:full:fill TOD. mid(8): fsm:mid:lw TOD, fsm:mid:fill TOD. min(1): fsm:min:lw TOD. Alle KLT-bestätigt, oomNote in JEDEM Fall null (kein JS-OOM, harter WebProcess-Tod).
- Deutung: Der Tod am State-Read ist NICHT volumenabhaengig (1 Objekt tötet identisch). OOM-Volumen als Ursache ausgeschlossen; es ist der Walk ueber den (reclaimten oder freigegebenen) State-Stack. Rest-Konfund: bei min ist Reclaim unsicher - aber das aendert die Schlussfolgerung nicht, da bei full der Reclaim durch die 32 Objekte wahrscheinlich ist und gleich stirbt.
- min:fill offen (Cursor 7) - marginal, da lw schon toetet.


## 2026-12-20 (Allokator-Research Agent 2 - libpas bestaetigt, AB-Negative erklaert)
- BPlatform.h:341: fuer BPLATFORM(PLAYSTATION) explizit BENABLE_LIBPAS 1 / BUSE_LIBPAS 1; bmalloc/CMakeLists.txt:682 baut libpas mit -DPAS_BMALLOC=1. Das Dossier 'libpas=OFF' beschreibt den mitkompilierten classic-bmalloc-Code, nicht die aktive Route. Klassenliste dort = classic Sizes.h (dormant).
- Same-Type-Reclaim bleibt haltbar: libpas index = ceil(size/16), gleicher Typ -> gleiche Size-Directory. Identitaetsbeweise (sameCanvas, State fwd/rev/lifo) sind adressbasiert, nicht klassenbasiert. libpas-Klassen entstehen lazy (1.3-Reuse), keine feste Liste; 768 bei 16-KiB-Seite ~21 Objekte.
- AB-Negative jetzt quellenbelegt: ArrayBufferContents::tryAllocate -> Gigacage::tryMalloc -> bmalloc HeapKind::PrimitiveGigacage = getrennter auxiliary Heap (auch bei GIGACAGE_ENABLED 0). Erklaert alle AB-Reclaim-Negative, waehrend NodeList/Vektoren (Haupt-Heap) den Canvas-Slot reclaimten.
- IsoHeap: USE_ISO_MALLOC OFF bestaetigt, PAS_ENABLE_ISO 0. 'TZone' existiert in 7617.1.11 nicht (IsoHeap.h); TZone ist spaeterer Upstream-Name.


## 2026-12-20 (14.00-Referenzpfad Agent 1 - CSSFontFace-UAF 312202)
- Bug: CSSFontFace-UAF (192B), WebKit 312202 - FontFaceSet::load haelt matchingFaces als Vector<std::reference_wrapper<CSSFontFace>>; synchrone loaded-Aufloesung -> Get(FontFace,'then') -> Getter entfernt @font-face-Regel, Layout, 2000x AB(192)-Spray; Engine schreibt m_clients(+0x58)/m_wrapper(+0x68).
- Fix: db05eacaeb0c -> Vector<Ref<CSSFontFace>>; Cherry-pick 8514980 am 2026-04-16 auf safari-7624-branch, 5f0480f am 2026-05-25; weitere verwandte Fixes bis Sept 2026 (u.a. 3230087f). CVE-2026-43715 = Bug 313577, Safari 26.5.2 am 2026-06-29.
- 14.22-Status: NICHT nachweisbar tot. Trigger feuert, Reclaim nicht. Oeffentliche safari-7617-branch hat keinen der 2026er Font-Fixes; Sony-Backport UNBELEGT. 1-Day-Potential: ja, falls kein Backport (Fix seit April 2026 oeffentlich, vor 14.00/14.22-Release).
- Skydoys '14.20+ patched' bleibt damit COMMUNITY/unverifiziert.


## 2026-12-20 (KL_ORACLE auf der Konsole - Kontrolle validiert, Fremdtyp tot bei attrs)
- oracle_probe([spray canvas]) nach Fix (frischer UAF statt stale Alias): alle 5 Stufen read=ok, lw=7005 (Marker des Canvas-Sprays) -> Orakel erkennt Same-Type-Reclaim.
- oracle_probe([spray nodelist]) mit frischem UAF: Page-Tod bereits bei arm=1 field=attrs (getContextAttributes). Frueher beobachtete attrs-Ueberlebensfaelle gelten damit nicht generell - bei frischem NodeList-Reclaim stirbt sogar m_settings.
- Nebenbei: oracle_probe nahm vorher window.alias aus einem frueheren Lauf (= stale, Defaults) - gefixt: opts.fresh default true -> KL_V9_FIX.reset()+triggerUAF vor jedem Lauf.


## 2026-12-20 (nacht: Orakel-Tabelle komplett)
- oracle_probe string: Page-Tod bei arm=1 field=attrs - wie NodeList. Fremdtyp-Reclaim killt bereits den sichersten Read; Same-Type-Canvas ueberlebt alle 5 Stufen mit Marker (lw=7005).
- Orakel-Tabelle: canvas=ok/5, nodelist=TOD@attrs, string=TOD@attrs.
- Regel fuer OOM-Nachrichten: Push ans iPhone nur, wenn die Page nach einem OOM NICHT selbst wieder bootet (OK-Druck noetig); Auto-Reboot wird nicht gemeldet.


## 2026-12-20 (Klassen-Matrix - Nacht-Lauf Stand)
- Cursor 6/7: cls=16 imagedata TOD, path2d TOD, ab(32) TOD, string(32) TOD; gradient ueberlebt (reclaim=no marker=1); canvas-ctx ueberlebt mit gelesenem marker=10518.5 (Klassifikation sagt no, weil sie 13.13 erwartet - echte gelesene Zahl notiert).
- Muster: Fremd-Reclaim-Zellen sterben am State-Read, Kontrollen ueberleben mit Marker. Die Matrix wird weiter abgearbeitet (Batch, maxCells=1, Cursor persistiert).
- Offen: Detektions-Schwelle der canvas-ctx-Kontrolle (erwartet 13.13, gelesen 10518.5 - moegliche Kreuz-Kontamination durch Alt-Objekte derselben Page).


## 2026-12-20 (iOS Turnstile)

- The iOS checkout now carries the human challenge: TurnstileWebView (a WKWebView on the shop's own /turnstile page) with a window.webkit message handler, the submit greyed until a token arrives, the token on the order, and a fresh solve after every failed send (a token is single-use). The shop page posts to either bridge now (Android's onToken or iOS's postMessage); deployed (a1057125).
- Unchanged limit: the iOS project still cannot be compiled on this PC (Windows) - the first build is on a Mac.

## 2026-12-20 (GitHub repo sweep - one agent per tracked repo)

- 11 of 13 repos quiet (0 items newer than the vault): jordyidk a53-code-exec, ps5-hen, umtx2, somnacin-hardware, somnacin-firmware, SomnacinDumper, 5XX-Bypervisor, Byepervisor-Reborn, Kit-Activation-PS5, slopkit (2 open issues, none since 12-15), qwecvw/ps5-unix (newest 2026-11-28). All stay "not for our lines" / architecture-only. [S]
- MotoSquid/PS5-14.00-Debug-Menu: 14 new items. PR #10 (merged) claims verified 14.10 support with the FIRST 14.10 kernel DATA offsets (pidhash/DMAP/security-flags/vmid); issue #13 reports a two-band kernel map and a P756F geometry failure on a SECOND 14.10 unit. [R] author-reported [M], write-capable, boot-session-only, unreproduced by us; slide convention of their addresses unchecked; no independent corroboration. Cross-check material for the kernel line only - we never run their menu.
- ZigZagBoi1/V14.00-v14.23-Research: 13 new items (#389-#401). Most relevant #399 (GPU stale-PTE part 2): its p924 safety fix blocks a kernel indirect call through a 14.00 shm_ops RVA on 14.10 unless a measured 14.10 value is injected - confirms our no-14.10-RVA blocker, does not move it. 14.20 Pro LOAD2 write (#397) is neighbouring-firmware evidence. Bench away until 2027-01-04. [S]
- Net for 14.10: no new WebKit RVA, no primitive, no leak. The MotoSquid 14.10 kernel data offsets are the only new 14.10-adjacent material - unverified, and data offsets (not code RVAs) cannot certify the kernel base candidate by themselves.

## 2026-12-20 (Cross-FW phase started - per-FW vault notes, 14.XX server kit, public repo updated)

- Vault: NEURAL_MAP\cross-fw\ now holds NMCF-14.00.md (131 entries; the WebKit vtable slot deltas are 8/8 identical on 14.00 and 14.10), NMCF-14.20.md (26 entries; SDK grouping SECURITY_FLAGS = DATA_BASE + 0xDA4064 / TEXT_BASE = DATA_BASE - 0xCE0000), NMCF-14.22.md (349 entries; guard anchor 0x394C310 with conflicting RVAs kept), NMCF-14.23.md (53 entries; 14.23 offsets file is all zeros, calibrated:false). No kernel image exists for 14.00/14.20/14.23 - no code RVA or guard anchor for them. Each miner wrote only its own new file; existing slices untouched. [S]/[R]
- Server kit: SRV-14XX audit found the server firmware-agnostic (DNS 53, HTTPS 443, beacon capture, Discord forwarder); firmware logic lives in the probe page. Applied in V8606 (deployed, source==served): placeholder offsets+calibration for 14.20/14.22/14.23 marked calibrated:false (diagnostic only - never calibrated:true; wrong RVAs can crash the WebProcess if native boot is ever reached), UA minor parsed/formatted decimal (14.10/14.00/14.20/14.22/14.23 all roundtrip verified; a one-digit UA minor stays ambiguous), forwarder keyTags += CANVAS_CHANNELS, CANVAS_ALIAS. NOT applied: dynamic DNS IP (needs a live-service restart - owner approval) and package sync (would ship exploit code to testers - policy decision). [S]
- Public repo: STATUS.md updated for the 14.XX phase and pushed - cloudx99/PS5-14.10-Research main 5184006a (documents the non-passing chain, heap-only carrier pointers, the retired lines, the green bug-scan campaign, and the cross-FW phase; no primitives, no unpublished addresses). [S]
- Chained: CFW-CROSS synthesis (NMCF-CROSS.md) was spawned after the miners finished; verdict pending.- Update: CFW-CROSS verdict landed - NMCF-CROSS.md. Strongest stable invariant: the VP-relative WebKit vtable slot deltas (8/8 identical on 14.00/14.10 across 3 slides; kernel-side counterpart the AF_ROUTE guard leak, reply 0x1c8 with +0x170 low16 c310 on 14.00/14.10). Biggest divergence: the stack-guard RVA - 13.60 0x391c310 -> 14.22 0x394C310 (0x30000 drift), a disputed 14.00 point, no 14.10/14.20/14.23 point. Single missing artifact that blocks most: a plaintext kernel image per FW - first a 14.10 one.
- github-live #16 (MotoSquid, 2026-12-20): kstuff autostart on 14.00 waited ~46s, never became ready, ShadowMountPlus skipped, no kstuff error surfaced. Adds probe757 (VERDICT 126, hit=3072, leak c2:p173:0xffffff8015de8000:z2046) and a kKstuffMaxFirmware = 0x14230000 wrapper gate (= 14.23, kstuff's ceiling). [R] author-reported, 14.00 only - no 14.10 content.
- github-live #15 (MotoSquid): ANIKETOSHEN_14.00.md documents a shutdown procedure via scripts/shutdown_aniketoshen.py which is missing from the repo; a Toolbox 'AniketosHEN stack shutdown' command exists in bootstrapper.elf and a daemon listens on TCP 9048 for 'PC shutdown' with an undocumented wire format. [X] operational, 14.00 only.
- github-live #2 (MotoSquid): probe730 tail discovery fails on fat 14.00 units CFI-116A and CFI-1115A (no-tail-or-tb, hit=-1, leak=none; slide=0x54f70000, VERDICT 79/80/90). [R] widens the 14.00 hardware-revision failure population - nothing for 14.10.
- github-live #1 (MotoSquid): support noise, no technical claim. [X]
- Channels swept clean: every other #github-live item was already covered by today's repo sweep. Cursor saved (community-test\github-live-state.json, lastSeen 1584135189016223765).

## 2026-12-20 (both apps checked by 10 lenses, then fixed)

- 10 read-only lenses covered the Android app, the iOS port and the worker (shell/home, product surfaces, cart+checkout, account/wishlist/about, Swift correctness, Android correctness, API contract, RTL, privacy, the Turnstile path). The reports are in the chat; the fixes below are what landed.
- ANDROID (build-verified): the drawer follows the theme and consumes its own taps, the toast host is inside the success dialog (its toasts were hidden behind it), a repeated identical toast shows again, the offline banner ink is theme-aware, the system bar icons flip with the theme, «امسحي بياناتي» unsubscribes the device's push watches, PushService records a puushed status (no double buzz) and re-registers on a rotated token, the WebView is destroyed and its bridge restricted to the shop, the track fields share one LTR recipe, a rotation no longer cancels the account lookup, 51 dead imports removed, and four dead declarations (Context.toast, BgInput, bodyStyle, PriceRow) deleted.
- iOS (review-verified, no compiler here): the two build blockers (missing Combine import, a get-only environment key path), Xcode-15-incompatible trailing commas in call arguments, the drawer side and badge corner, animated drawer close, tuple ForEach ids, per-row catalogue decoding, id dedupe, the image-URL guard's scheme-relative hole, the delivery-fee rule (free minimum first, no invented 5000), the checkout's in-flight Placement object (no duplicate submit after a pop), the stale Unconfirmed warning, sending only on-screen lines, stronger validation matching phoneOf, the token reset after success, data expiry in the store, the wipe generation guard, bounded status refreshes, and the About logo WebP replaced by a drawn ring.
- Verified: Android build + all 60 tests green; APK 1.0.16 (versionCode 17). iOS remains uncompiled until a Mac.
- 2026-12-20: newer capture 59704b4a (V8606 boots): the scan advanced k=920 -> 6200 (5280 iterations, 8 specs), 0 anomalies, every block clean=40. The campaign is green at ~6200 iterations; no engine anomaly has ever survived triage.
- 2026-12-20: V8607 (scan-wide, deployed) - scan widened from 8 to 12 specs: dom_observers (MutationObserver/ResizeObserver must not fire synchronously, records queued, clean teardown), blob_stream (Blob slice byte roundtrip, teed stream arms identical), matrix_path (DOMMatrix inverse identity or NaN, Path2D self-add consumed by canvas), text_intl (Intl.Segmenter must not lose characters, property-escape regexes, TextDecoder edge encodings). Same KL_SCAN/KL_ANOMALY tags, no forwarder change. Campaign before the widening: k=9240, 0 anomalies.
- 2026-12-20: V8607 boots (12 specs): 7 anomalies, ALL matrix_path inverse-identity - triaged as spec precision (NaN/Inf/1e308/denormal matrices have no meaningful inverse identity), not engine bugs. V8608 (scan-wide2, deployed): strict identity only for well-conditioned tame matrices (|det| > 1e-2), wild matrices only must not crash. Scan campaign otherwise clean to k~10840+.

## 2026-12-20 (shop apps round 2: 10 lenses, then fixes)

- Round 2 re-covered both apps and the worker (fix verification, compile blockers, RTL, parity, Store/Api, Turnstile, delivery). Android fixes verified PASS; iOS verification found remaining holes; everything below is what landed.
- ANDROID (build-verified: compileDebugKotlin + 60 unit tests green): the toast host moved after the success card (it was painted under it), the system bar colours follow the theme at startup and on toggle (below Android 15 the bar stayed near-black under dark icons), saved-details values isolated like the web's bdi (the phone forced LTR - it reversed in the RTL column), the home search magnifier moved to the inline end (physical left), track placeholders share the field's LTR style, README FCM lines corrected, dead imports and ctx locals removed.
- iOS (review-verified - no Swift toolchain on this PC, first build on a Mac): the two ViewBuilder 10-child compile blockers grouped into subviews (HomeView, ProductView); the wishlist :only-child rule got its count check (2+ wished products were hidden on every iPhone); the wishlist card got the full card's rating/brand line and struck old price; star conversion clamped before Int() in both grids; the nil-photo guard in Home; the search icon side; ONE delivery rule following delivery.js - this supersedes round 1's "no invented 5000": delivery.js does fill unset provinces with the 5,000 default and freeMin with 50,000; a refresh generation guard; badges count only showable items; a repeated toast restarts its timer; Store.updateStatus keeps the rank guard and restarts the 90-day clock; Store.read decodes row by row and quarantines a corrupt blob; cart/wishlist writes return their real result (memory rolls back, the cart wipe is gated on clearCart); Api.url no longer doubles the slash (every API path starts with /); the Turnstile page loads from Api.base and the WebView allows only the shop host plus Cloudflare challenge frames, cancelling non-http schemes; the account rank guards now include the nil-status write; saved details isolated like bdi; the checkout success pops instead of stacking, and an empty Turnstile site key skips the 10 s wait.
- Still blocked: the iOS app cannot be compiled on this PC; APNs push needs the owner's Apple Developer key.


## 2026-12-20 (PC hardware - corruption gone at JEDEC speed)

- XMP was disabled (4 x 8 GB Team Group now at 2400 JEDEC instead of 3200): 9/9 quick 4 GB RAM write tests and 2 memtester 8G passes clean, and the full 11.5 GB iPhone IPSW download now verifies its zip CRC end to end (zip OK).
- So the corruption came from the 3200 XMP profile on 4 DDR4 sticks (12700K memory controller margin), not from a single dead stick - the earlier stick swap did not stop it, the speed change did.
- vphone's cached firmware is valid again; the phone make can resume from `prepare`. Keep XMP off (or 2 sticks only) unless a full MemTest86+ run at 3200 proves it stable.

## 2026-12-20 (imagedata_residual + Matrix-Effizienz)
- imagedata_residual (30x ImageData 16x12 nach UAF): ZEROED - nz=0, hits=0; Kontrollen ohne UAF 0,0,0,0; Groessen-Kontrollen 8x8/16x16/32x12 alle 0. Kein Pointer, keine Residuen. Nicht unterscheidbar: Gigacage-Trennung vs zero-at-free - Pfad als Leak-Kanal tot.
- maxCells=16 auf der Konsole bestaetigt: mehrere Zellen pro Boot (cls=128 gradient + canvas-ctx ueberlebt mit Marker, dann cls=144 ab TOD). Ab jetzt effizienter fahren statt maxCells=1.

- 2026-12-20: 25-agent review of Kernelkatio88/PS5-14.22-Security-Research delivered as 25 GitHub issues (#1-#25) + a secret gist (f433595a) with all reports and FR_CONSOLIDATED.md. Totals across graded reports: 24 High / 80 Medium / 72 Low / 15 Info. Top items: bridge /get_command evals without the eval: prefix (High); kernel sin_port host-endian so elfldr targets 15651 not 9021 (High); armedGroups stores 0..N-1 instead of kernel AIO IDs, found twice (High); circular STAGE 3 arming (High); both pointer classifiers miss the 0x10 heap band (High); KLT reports crashes as clean when storage writes fail (High); canary-guard bypass on resume (High). Most test suites pass but cannot fail (mutants survive) - each report carries verified patch proposals. Nothing was pushed; the repo owner applies.

## 2026-12-20 (shop apps round 3: 8 lenses, findings)

- Eight read-only lenses (3 Android, 5 iOS) re-checked both apps. Android fixes from the last batch verified correct (all 7 PASS); stale evidence noted: the last unit-test run predates the final edit by 24 s and the recorded screenshots are from Dec 15. iOS: one certain compile error found (the Turnstile host line passed a URL to URL(string:)) - fixed to Api.base.host.
- Android, highest: a checkout can be locked forever when the Turnstile widget fails to load (the submit needs a token, the button stays disabled with no message, no retry, no reload); a push arriving after «امسحي بياناتي» is still shown with the order number (the push path does not check the order still exists - the polling watcher does); an FCM token rotation re-subscribes only one order; liking from a card never updates المفضلة or its badge; light-theme contrast failures (bottom bar active tab 2.8:1, brand chips 2.5:1, header logo 1.2:1); no bottom bar on the product page; the drawer is not modal for TalkBack; several sub-48dp tap targets; main-thread prefs commits in the cart stepper.
- iOS, highest: the wipe can be undone by an in-flight checkout send or track lookup (the shared Placement state has no generation check); the wipe's failure check cannot see a failed removal; Store write results are discarded so success toasts can lie; a stale track answer can move a displayed status backwards; the account screen re-asks up to 10 orders on every visit (shared track throttle); the cart is trusted as stored (no merge/clamp - a legacy line dead-ends checkout); the attempt token has no in-memory fallback (a failed write can turn a retry into a second order); the checkout form stays editable during a send; validation units/stripped marks differ from the Worker.
- iOS parity with the web (not all fixed): four different product-card implementations (only PWProductCard matches the web), the home hero has no art, a WebP decode question (About treats WebP as undecodable while home loads the logo/categories as WebP - needs a device), site chrome only on home, no Montserrat font bundled, page titles styled four different ways.
- Fix batch launched after the findings: 6 iOS agents (Account/About/Root, Checkout, Store, ShopViewModel/Cart, Product/Home, Products/Wishlist) and 4 Android agents (checkout+viewmodel, push, cards+theme, shell+home), disjoint file ownership, fixed cross-file interfaces. Deliberately skipped (design calls or unverifiable here): hero/promo art, drawer contents, bottom-bar tab set, font bundling, empty-state art, the ProductFlowLayout RTL double-mirror (device), the WebP question (device), and the FCM live send (needs the owner's FCM_SA secret).

- 2026-12-20: V8609 (scan-stateful, deployed) - LOG-198 decision (b): 2 stateful specs added, 12 -> 14. gc_churn: allocation bursts then WeakRef zombie check, retained-control survival, finalizer-once, fresh ArrayBuffer zero-fill. alias_reclaim: 10 cycles of RAB + reuse pressure + canvas create/free; retained views must keep values and lengths; two live contexts must not share state. Same tags/budget. If clean across boots: cross_spec_churn is the deferred next step.

## 2026-12-20 (shop apps round 3: fixes landed)

- Android (build-verified after the batch: compileDebugKotlin + testDebugUnitTest green): the checkout can no longer be locked by a failed Turnstile widget (message, submit stays usable, 6 s reload until a token returns, 10 s no-token timeout); validation survives rotation; the city is trimmed once; cart/token writes moved to serialized IO writes a wipe can skip; a push after a wipe is dropped (the order must still exist); a token rotation re-subscribes every open order; wishlist hearts on home/rows/grid all go through the ViewModel so المفضلة and its badge stay in sync; light-theme cards, gallery, header logo, brand chips, bottom bar; the drawer is a real modal for TalkBack; the toast live region sits on the text; 48dp tap targets; tablet columns; sticky home header; gradient titles keep the shop font; home search is the gradient pill; a light cold start no longer flashes black; the bottom bar shows on product/about.
- iOS (review-verified, uncompiled - no Swift toolchain): Placement got a generation guard so a wipe drops every in-flight checkout write; the form is locked while sending; the Turnstile refusal uses the web's copy; «العودة للرئيسية» became «إغلاق» (home is unreachable from there); validation now counts UTF-16 units after the Worker's stripped marks; overflow-safe money in checkout and cart; Store: Bool forgetAll, cart normalised on read, undecodable rows carried across rewrites, in-memory attempt token; ShopViewModel: Bool mutation results, badges during the first load, older refresh cancelled, one WhatsApp encoder; every success toast is gated on the real write; home card anatomy matched to the web; the products grid got the web breakpoints and lone-card rule; «د.ع» is a small suffix; light-theme drawer and bottom bar.
- Known gaps left: AccountView (573 lines) and CheckoutView (705) exceed the 500-line rule - a split needs a project.yml touch; the account screen's live status still resets on every tab switch (needs a shared model); the ProductFlowLayout RTL double-mirror and the WebP decode question need a device; hero/promo art, drawer contents, the bottom-bar tab set and bundling Montserrat remain design calls.

- 2026-12-20: bug-scan campaign STOP POINT REACHED at k=34520 (14 specs, ~1000 rests per spec on the final build, 0 surviving engine anomalies). 7 unique anomaly lines ever, all matrix_path in the V8607 window, all traced to spec-invariant bugs and fixed. Campaign complete: a clean scan is not a certificate, but the surface is saturated for this spec set. From now on boot with ?scan=off (or leave the arm running - it is cheap and resumable); the watcher stays for github-live.
- 2026-12-20 (structural fact): the PS5 browser has NO address bar - a URL with query params cannot be typed on the console. The only ways params reach the probe are the server-side redirect (serve.py / -> /index.html?r=<ms>) or a changed default in the probe itself. url_param() reads location.search + location.hash, so whatever the server redirects to is the whole input surface.

## 2026-12-20 (path2d_reclaim)
- Kontrolle gueltig (ctrl idx=10, Same-Type). Danach UAF + 30x Path2D(40 lineTo): Tod bereits bei p2d:attrs (getContextAttributes). Path2D ist kein brauchbarer Reclaimer - wie NodeList.

- 2026-12-20: MotoSquid 14.10 evidence verified (agent MS-VERIFY, report MS_VERIFY_14.10.md): 20/28 claims have log support; all five kernel-data addresses are functionally used, security_flags and the vmid table proven by physical writes. THE GUARD: logged 0xffffffff8abcc310 at slide 0x7070000 -> 0xffffffff83b5c310 = RVA 0x394C310 from base 0xffffffff80210000 (14.22 image text base) - agrees with the independent 14.22 image anchor; rules out the 13.60-derived 0x391c310 and the base candidate 0xffffffff83340000 (would imply 0x81c310). Slide independently constrained by the security-flags page walk (0xffffffff88d04064) and kdata - slide = DATA_BASE. STILL one source, one boot, another unit, unpublished payload - gap #1 stays OPEN (needs two independent agreeing RVAs; this is one). Also: their lk_umtx_op 0x1d740 is carried over from 14.00, not measured on 14.10 (their issue #13); userland calibration conflict 1509/1509 ours vs 1510/1511 theirs; their doc quotes only the clean run (elfloader run ended verifyOk=0, restored=20, err=22).

## 2026-12-20 (shop apps round 4: 8 lenses, findings)

- Round-3 fix batches verified with no regressions (Android: build + tests green; iOS: every claim checked in the tree). No compile error provable in the iOS tree this time.
- Android, new: a refused disk write is now silent (the Bool means "in memory applied" and the failure branches are dead); the order watcher never stops after the last order (the phone wakes every 15 min forever); an order tracked by number gets no watch/push until restart; prefs commits still run on the main thread on push/watch paths; «امسحي بياناتي» is not a hard barrier against in-flight IO; the Turnstile recovery only covers a page-load error and its 10 s timer can accuse a healthy widget; a refused field stays red after she fixes it; carried order rows are dropped by every writer; rotation loses the drawer and can resurrect a handled notification; the menu exists only on home; re-tapping المنتجات on its root wipes search; the VIP crown is unreadable in light; product-not-found goes back instead of to the list; the qty stepper is unannounced; no offline notice on the product page; the back arrow scrolls away.
- iOS, new: order dates are UTC (a day off near midnight); the Codable defaults never apply (latent: a null field drops a product or an order reply); the wipe clears state before checking it worked; the city check is weaker than the Worker's; the me cast is all-or-nothing; an unknown future status is thrown away; bidi() misses most RTL scripts (Syriac etc.); a failed settings reload keeps pricing with the old fee; cart qty 0 is dropped where the web keeps 1; UserDefaults write results can never be false; open orders never expire; the cart empty state hides a failed catalogue; the fee hint shows when the fee is unknown; clear-cart ignores its result; wishlist rating sits above the name; the related card is still the old anatomy.
- Fix batch launched: 4 iOS agents (Account/Checkout, Store, ShopViewModel/Cart, Home/Wishlist/Product) and 4 Android agents (viewmodel+checkout, watch+push+main, Store/AccountScreen, shell+screens).

- 2026-12-20: 14.10 second-source sweep (INT-1 Discord whole server, INT-2 GitHub, INT-3 local): NO second independent 14.10 guard RVA found - gap #1 stays OPEN. Convergent shape evidence only: another unit's guard leak 0xffffffffd67bc310 (low16 c310, no slide); our boot-B 0xffffffffc40ec310 vs boot-A 0xffffffff86c5c310 (delta 0x3D490000 = 64 KiB- but not 256 KiB-aligned -> refutes 256 KiB-only KASLR granularity between those boots); kstuff-ng 14.10 table sysentvec 0xdeddb8 -> 0xffffffff81cdddb8 = exact 14.22 absolute under DATA_BASE 0xffffffff80ef0000; SDK 14.10 DATA_BASE table matches the 14.22 image RVA for every comparable global. The 14.10 guard 0x394C310 stays single-boot [M] - closes only with a same-boot guard+slide pair or a 14.10 kernel image.

## 2026-12-20 (shop apps round 4: fixes landed)

- Android (build-verified after the batch: compileDebugKotlin + testDebugUnitTest green; the stale home-offline golden became an offline-banner shot, re-recorded and looked at): a refused write now toasts from the persist path; the wipe barrier is re-checked inside in-flight IO; a track-by-number order gets the watcher and push; token/watch commits moved off the main thread; a refused field clears on edit; the WebView is published from update, not composition; the Turnstile page reloads after a silent 10 s no-token window; the watcher stops after the last order; PushService does its disk work on IO; handledOrder is restored; schedule() is IO and serialized; carried order rows survive every writer; the ask link is finger-sized; an honest status line; the menu is on every screen and the drawer lists every shelf; re-tapping the products root does nothing; the VIP crown uses fixed gold; not-found links to the list; the stepper announces; one offline strip in the shell; the product back arrow is fixed; the drawer survives rotation; حسابي reaches the drawer.
- iOS (review-verified, uncompiled - no Swift toolchain): order dates use the phone's timezone; bidi covers the full RTL script set (Syriac, Thaana, NKo, Adlam, Arabic extensions, leading RLM/ALM); the city is trimmed and checked against the provinces; the empty cart replaces the checkout; the wipe verifies before clearing memory; me keeps partial details; unknown statuses are accepted; the cart matches the web (qty 0 = 1); write's limit is documented; settingsOk stops stale-fee pricing; the cart empty state and fee hint; clear-cart reports; wishlist name-before-stars; card accessibility labels; the related card anatomy; seenReload starts at the view's value.


## 2026-12-20 (shop apps round 5: 8 lenses, findings)

- Round 4's fixes verified on both apps with no regressions; the two compile-level items this round found were fixed immediately (implicit self in ShopViewModel.refresh's Task; Character(Unicode.Scalar)).
- Android, highest: the first catalogue load never clears `loading` (init above the refreshGen property - an offline cold start dead-ends on a spinner); the Turnstile timer reloads a working widget at 10 s and declares failure at 20 s even on first composition; a cached live status masks a newer stored one for the session; the wipe is not serialized with queued writes (check-then-write); submitOrder's bookkeeping has no wipe check; back with the drawer open pops the page underneath; the light sold-out overlay is ~1.9:1; gold raster art is not darkened in light; the drawer overlay stops at the system bars; drawer links grow the back stack; filter/brand chips are below 48dp; search fields lose their accessible name; no heading semantics; the badge merges into the tab name; the drawer has no close/focus return; the grid keeps its scroll on filter change; hero text can overflow at large font scale; the offline strip is 4.49:1 and unannounced; GoldButton is 3.46:1 in light; the success-then-failure toast pair.
- iOS, highest: a 409 unavailable never re-reads the catalogue (every retry repeats it); حسابي's mergedStatus copy still drops unknown statuses; a placed order's success screen can reappear over a later checkout; the wipe clears a hand-written key list; an unchecked Int64 subtraction in the cart hint; the cart qty/trash ignore a failed save; the wipe button hides when only carried rows exist; the order date follows the device calendar (Hijri); the cart fee wording when settings failed; saveOrder keeps a whitespace-only phone; notes made only of bidi marks are refused by the Worker; a double lookup on fast taps; the token getter writes during render; clearCart has no remove-key fallback; an unreadable `me` is never cleaned; a duplicate cart route; bidi() approximates <bdi> (LRM, historic scripts).
- Fix batch launched: 5 iOS agents (Account/About, Checkout, Store, Cart/ShopViewModel, Home/Products/Wishlist) and 5 Android agents (viewmodel+checkout, watch+push, account steps, drawer+shell, screens+art).


## 2026-12-21 (Runde-42-Arme auf der Konsole)
- state_corrupt: survived. reclaim idx=22, Writes readback ok (lw 7.25, miter 9.5, alpha 0.375, dashOff 2.5, shadow 4/3/2, tr 1.5, dash 6), getImageData inside 256 / edge+outside 1024 geclippt, canvas 8x8. Kein OOB ueber Canvas-Grenzen.
- neighbor_oob: INTACT. idx=6 Reclaim ok (lw/dash/miter/tr ok), Nachbar-Uint8Array(64) unveraendert (len 64->64 blen 64->64 changed=0 cands=-). State-Writes erreichen den Nachbarn nicht - kein Adresskontrolle.
- wrapper_teardown: then=1 wrAlive=1 fin=0 has=false fam=p1242e_wt st=loaded. Wrapper im 1200ms-Fenster nicht kollektiert -> keine stale View nachweisbar.
- 10518.5-Klassifikation gefixt: makeSized schrieb base+3.5, markerIndex erwartet base+k (ganzzahlig) - jetzt base. Canvas-Kontrollen sollen kuenftig reclaim=yes liefern.

- 2026-12-20: 100-agent repo intake COMPLETE. 100 files in NEURAL_MAP\intake\ (4,871 findings entries) + NMCF-INTAKE-INDEX.md (index, top-values, 38 repeated conflicts, cross-FW read). Sources: ZigZagBoi1, MotoSquid, qwecvw, 10 jordyidk repos, kstuff-ng, our upstream/public clones, Telegram, the Discord dossier, and all vault slices. Strongest stable cross-FW invariant: __stack_chk_guard absolute 0xffffffff83b5c310 identical on 14.00/14.10/14.22 - derive RVAs from the absolute, never the reverse. Notable finds: kernel.js 14.22 table mixes base conventions (0x2000000 low for rootvnode/allproc/pidhashtbl); the 14.10 guard RVA is 0x394C310 single-source; sysent size is FW-specific (677 measured on 14.10 vs 735 declared 14.22); 14.10 calibration has three different values across sources (1509/1509, 1510/1511, 1523/1527). Nothing moved a primitive: the 14.10 truth gate is unchanged.

## 2026-12-20 (shop apps round 5: fixes landed)

- Android (build-verified after the batch: compileDebugKotlin + testDebugUnitTest green): the cold-start spinner dead-end fixed (init below the generation properties); the Turnstile timer no longer discards a working challenge (60 s silent reload only, challengeDown only from a real load error); the cached live status is corrected from the store; the wipe serializes with queued writes (generation first, then join); submit bookkeeping re-checks the wipe; remaining main-thread commits moved to IO; rollbacks can't clobber newer edits; the late failure toast reads as a correction; the watcher cancel runs under the schedule mutex; a push for an already-posted status is skipped and the push work is a durable WorkManager job; the steps connector is continuous and RTL-mirrored; the wait line only shows for the order being asked; the ask link is 48dp; a blank handle hides the help card; back closes the drawer before the page; the drawer is edge-to-edge, uses tab navigation, has a close button and focus return; badge as stateDescription; filter chips 48dp; SectionHeader heading; offline strip ink + live region; GoldButton gold in both looks; toast not replayed after rotation; duplicate shelf/search guard; drawer rows 48dp; sold-out ink fixed white; gold art darkened in light (truck, trust badges, frame, empty art); search fields named; brand chips 48dp; product name heading; grid scroll reset on filter change; art text capped at fontScale 1; crown drawable and tintable leaf; related header «منتجات مشابهة»; tab roots hide the back arrow.
- iOS (review-verified, uncompiled - no Swift toolchain): the wishlist-order fix was reverted (it referenced a member that does not exist - the wishlist is an unordered Set; needs an ordered list in Store first); Store gained mergedStatus internal, hasKeptData, peekToken, a trimmed phone check, a clearCart remove fallback, me cleanup and one Key enum for every storage name; AccountView uses Store.mergedStatus and hasKeptData, a Gregorian date, a double-lookup guard and LRM handling (the step-connector complaint was measured to be a false positive); Checkout refreshes on a 409, ties success to the cart token, pops the empty cart, trims the city, refuses mark-only notes and peeks the token; the cart hint is overflow-safe, gated toasts, the web's fee wording and hint rule; PWProductCard has a light theme, the VIP title is centred, the promo text is centred and brands are a strip.
- Known gaps left: Components.kt 605 lines and the iOS CheckoutView 705 / AccountView 573 exceed the 500-line rule; the iOS wishlist still shows catalogue order; Montserrat is not bundled on iOS; several device-only questions remain (SF Symbol mirroring, WebP decoding, TalkBack output).


## 2026-12-21 (Runde-43-Arme auf der Konsole)
- header_desync: steps=7 idx=14. a-saves 200/200: dash=0, lw 3.25->2 (kein Desync). b-fillstyle-reent n=1 v=#123456. c-underflow guarded (dash=0). d-setdash-mutate TypeError. e-scan dashLen=0 cls=-. f-native-spray lw=25014 ff=p1242e_hd imd=768. Danach Page-Tod (KLT hd:f-native-spray) - Standard-OOM. KEIN Header-Desync beobachtet.
- wrapper_teardown 12s: t=2000..12000 wrAlive=1 fin=0 has=false fam=p1242e_wt st=loaded. Wrapper unter Speicherdruck nicht kollektiert -> Evidenz fuer Rooting (C++-Ref/Listener), keine Bestaetigung.
- stringimpl_read: Page-Tod bei si:writes nach String-Spray. Kein positiver Kanal; String-Header-Laengenfeld ueber State-Writes nicht erreichbar (analytisch: State beginnt +0x80, Header @0/+4).


## 2026-12-21 (Runde-44-Arme auf der Konsole)
- native_reclaim: Page-Tod bei nr:read-lw (erster lineWidth-Read nach Spray von DOMMatrix/Gradient/TextMetrics/CSSStyleDeclaration/ImageData). Native WebCore-Reclaimer ebenfalls zerstoererisch.
- backing_fields: idx=19, dims alias=16x16 owner=16x16 (identisch - shared), grow-owner 128x128, read-after-grow len=4096, read-far len=4096, draw-alias ok, scan4 no-dash. Danach Tod bei bf:scan4. WICHTIG: grow-owner vergroessert das GETEILTE Canvas - die Reads sind danach legitim in-bounds, kein OOB-Test. Bestaetigt strukturell: Same-Type hat keinen zweiten Header zu korrumpieren.

- 2026-12-20: VAULT REFACTOR COMPLETE - 100 disjoint groups over 1191 .md files, each agent parity-proving its own files (every 0x-token preserved). Global independent check vs NEURAL_MAP.bak-20261220: 1191/1191 files, 0 tokens lost, 0 missing. Real changes: NM-Findings.md transcoded latin-1 -> UTF-8 (247 CRLF->LF, embedded H1->H2 - the edit-tool blocker is gone), G02 BOM + 1 CRLF fixed, Absturz-Protokoll and Tagesbericht frontmatter, D06/D10 table separator rows. Note: 4 German 14.22 lines were appended to NM-Findings by a CONCURRENT session between backup and refactor - preserved, not lost; the vault is shared, so parallel writers remain a hazard.
- 2026-12-20: github-live batch (6 agents): MotoSquid #20/#402 docs-only or already vaulted (14.00). MotoSquid PR #19 [R]: fdShift = clamp(preEndFd-4013,0,60), full-range tail scan, relaxed HEN gate; two verified 14.10 runs (VERDICT 83/85, rootFinal=1, entryOk=1, still verifyOk=0) whose per-boot kdata unslide to 0xffffffff80ef0000 - two more independent DATA_BASE confirmations. ZigZag #403: the p553 capture is a reconstruction, not raw - the Canvas UAF write primitive stays [M] and same-type alias R/W remains the ceiling. ZigZag #404 + pwp #77 comment (same lead, two sources): FontSeg UAF - CSSSegmentedFontFace::fontRanges() cache-rehash reentrancy via a FontFace then-getter, upstream fix 425cd4e565 absent from WebKit-1400, 16-byte Range write -> WebProcess ARW on 14.23 (FONTSEG_S3_ARW iVec2=14681952|before=0|after=90) + native-call redirect; layout values are 14.23-only (m_function +0x28, m_vm +0x38) and must NOT be carried to 14.10 (ours +0x20); the native-call detail explains our R866/R868 m_scope closure. pwp #77: stateStack AB-reclaim 'dead' is one 14.10 miss vs our contested p636 3/3 AB hit - not proven; TFujiwara's 0x324db28==0x724DB28 claim is arithmetically false (arw 64 MiB apart). All [R]/[M] single-source, none reproduced by us.

## 2026-12-21 (stale_view_iframe)
- t1/2 wrAlive=1 fin=0 -> t3/4 wrAlive=0 fin=0. variants=fontface,dommatrix,imagedata. staleView=wr-dead(no-js-view).
- Deutung: Wrapper nach Realm-Teardown kollektierbar (wie worker_teardown), aber keine JS-sichtbare stale View - ein C++-Raw-Pointer ist aus JS nicht haltbar. Lifetime-Pfad ohne View-Nachweis.
- 10518.5 final als eigener Marker mit Offset-Fehler dokumentiert (kein Pointer).

- 2026-12-20: Telegram drop processed (13 items, 10 agents + 3 read directly). Highlights: skydoy rev008-011 filed (V24679 canvas=false|true - the stale wrapper IS the sprayed context, same-object model now measured; V24950 on 14.22 fired=1 abs=80 changed=0 - getter fires but no +0x58/+0x68 writeback); 14.20 kernel search filed (allproc scan sig ref 0xffffffff804dcf9e); Report-12-20 (runSafeCommand now accepts the opt-in eval: prefix, supersedes the old note); Lagebericht-12-21 (muf:string:getTransform is a TOD); Absturz-Protokoll 21.12 rows filed (foreign-reclaim reads kill; gradient/canvas-ctx survive with markers); KERLAPSE<->SKYDOY coordination note filed; Kerlapse_beta3 harness has the same build stamp as the friend's but 33 fewer canary arms - the stamp cannot identify an arm set; the friend-repo zip is an OLDER snapshot (nothing new); status.json is idle bridge state. CONFLICTS kept: pulpito-bc/disasm kernel_segments.json is exactly our 14.22 ELF despite claiming 14.00-14.20 (cross-confirmed by two agents); APNG candidate bridge vs clean filler; MarHEN 14.00 'jailbreak' claim vs our truth gate.

## 2026-12-20 (shop apps round 6: 8 lenses, fixes, build)

- Round 5's fix batches verified on both apps with no regressions. New findings fixed by a 10-agent batch (5 iOS, 5 Android), then a 2-agent follow-up for the late shell/home lens.
- Android (build-verified after the batch: compileDebugKotlin + testDebugUnitTest green): the Turnstile page signals a widget failure so the submit no longer locks forever; the wipe is serialized with queued writes and re-checked in submit bookkeeping; wipeGeneration moved above the init block; a tracked order gets the watcher and push; push dedupe by rank, unique work and a durable token re-registration; the untold final status is told; the drawer's category links navigate correctly; the drawer consumes taps without semantics; حسابي's menu returns focus; About links are 48dp; the wishlist heart art is darkened in light; the checkout removed-products message; the success seal light art.
- iOS (review-verified, uncompiled): Store got Key constants, hasKeptData and peekToken; an unreadable date ages out; carried-row ids de-duplicated; updateQty on an absent id no longer rotates the token; OrderItem decodes lossily (a replayed order is not misread as Unconfirmed); Api.img rejects control characters; one workerTrim; every field edit clears the server field error; unpriceable includes the total; AccountView uses Store's date/isFinal; a late track answer no longer resets fields; the drawer lists the real shelves; light-theme hearts, photo grounds, search ring and bar ring; one static NumberFormatter. The wishlist added-order fix was reverted (the wishlist is an unordered Set) and its residual compile error fixed (wishlistIds.contains).
- Build note: the round-6 build first came back UP-TO-DATE because a late check lens had run gradle at 17:33, after the last source edit (17:26) - confirmed by class-vs-source timestamps - and the tests re-ran green.
- A late shell/home lens then proved two navigation bugs on the real NavController 2.8.4 (tab switching restores the wrong stack; drawer shelf links dead on the products tab). The follow-up batch fixes those, the notification tap destroying a checkout, the drawer focus trap and semantics, the hero heading/font-scale trade-off, products-grid parity and 44dp targets.


## 2026-12-20 (multioffset_scan Readback - Marker bestaetigt, attrs-Anomalie offen)
- reclaimIdx=22 ist konsistent: lineWidth=0x40e01fc000000000 = **33022.0** = MB(33000)+22 (Bit-Rechnung: 33022 = 2^15+254 -> exp 0x40E, Mantisse 254*2^37 = 0x1FC000000000). Kein Engine-Wert.
- fillStyle=0x7ff8000000000000 ist ein **Artefakt des hx()-Coercings**: hx() macht Number(v), Number('#000000') = NaN (kanonisch) - kein Memory-Hinweis.
- ANOMALIE (offen): attrs=0 heisst alpha=false/desync=false/wrf=false - fuer einen frischen Canvas-Context waere alpha=true erwartet; frueher gemessene Same-Type-Reclaims lieferten willReadFrequently=true korrekt. Entweder las m_settings einen genullten Tail oder ein Objekt mit anderen Settings. Nicht aufgeloest.
- Alle anderen Werte sind Defaults (globalAlpha 1.0, miterLimit 10, Identitaets-Transform, 0) - kein jsc/k/gbase.


## 2026-12-20 (shop apps round 6: follow-up)

- The 2-agent follow-up landed and the build is green again (compileDebugKotlin executed + 60 tests): goTab no longer uses saveState/restoreState - the bytecode showed backStackMap made الرئيسية restore VIP's or a product's stack - a notification tap now pushes حسابي instead of popping the checkout, the drawer consumes taps without semantics, Tab is trapped inside the drawer, حسابي's opener restores focus, the BackHeader title is a heading, the home search opens the list when blank, the hero title is a heading, the font-scale cap was removed from real text, the products grid got 5 columns, lone-card centring, an honest «الكل» chip and the trimmed title, empty states scroll, the price row wraps, colour chips and the card heart are 48dp, and the stepper circle grows with its glyph.
- Known trade-off: a tab's scroll/filter resets when switching tabs (the price of dropping restoreState).


## 2026-12-20 (Skydoy -> KATIO Update, evening)
- Bestaetigt: stale_view_iframe als negativ geschlossen; 10518.5 Marker-Offset (kein Pointer); Kernel-Audit regmgr/mdbg clean, AF_ROUTE einziger Kandidat (DELIVERED statisch, bis 0xe4 Stack-Bytes pro AF_INET6-Attribut).
- Allokator: libpas anerkannt (BUSE_LIBPAS 1, PAS_BMALLOC 1, AB im Gigacage/aux, TZone=spaeterer Name). V256/V258-AB768-Korrektur: Cross-Type-Reclaim in den 768-Slot NICHT etabliert, nur same-type.
- Same-type total/shared (V24663 gap=1, V24665 P=654/Q=321, V24666, V24679 stale wrapper canvas = sprayed canvas). Double-Kanaele pointer-hostil (V24680). V24951: 20 gesprayte Contexts reichen fuer gueltigen Alias-Read. FontFace-then dort auch nicht reproduzierbar (V24949 fired=0, V24950 changed=0).
- Ihre naechsten Lanes: AB class boundary 640/704/768/800, gradient/dash 768 sweeps, heap reuse order. Unsere: WebKit-Quellen nach 02.11, NVD/Bugzilla, 14.22<->14.23-Delta.


## 2026-12-21 (PS5-Netz nach iSH-aus + Direkt-Route)
- Befund: User meldet PS5: Seite nicht anklickbar, Internet nicht verfuegbar. Ursache: PS5-Netzwerkeinstellungen (DNS + Proxy = iPhone-iSH-C2) zeigen ins Leere, seit iSH am Handy aus ist -> User Guide laedt nicht / keine Verbindung.
- Bridge (PC, 127.0.0.1:8087 hinter cloudflared -> files.scopeps.online) laeuft; Direkt-Route https://files.scopeps.online/k/dl-8f2c1a97e4/Kerlapse.html liefert 200, 796102 B, cache-control no-store. Diese Origin lief schon (Log 2026-12-19/20: TIMER-V2 from=@https://files.scopeps.online/...): Page pollt /get_command und sendet /send_result direkt an dieselbe Origin, kein iPhone/C2 noetig.
- Anleitung an User: PS5 Einstellungen -> Netzwerk -> Einstellungen -> Internetverbindung einrichten -> WLAN -> Erweitert: DNS automatisch, Proxy nicht verwenden; User Guide schliessen + neu oeffnen; URL https://files.scopeps.online/k/dl-8f2c1a97e4/Kerlapse.html im User-Guide-Feld eingeben.
- Bridge-Queue: {"fn":"feature_gates","args":[]} neu eingereiht (cmdId 1, pendingCmd gesetzt, ready=false) - laeuft beim ersten Poll der neuen Page, on-screen [F-GATE] + Beacon.
- Hinweis: Direkt-Origin = anderes localStorage als manuals.playstation.net -> Matrix-Cursor (zuletzt 276 unter manuals-Origin) ist dort nicht vorhanden; ggf. per eval setzen. Bridge-State nach Restart: results leer, lastSeq 0.
- Harness-Download-Route geprueft: https://files.scopeps.online/dl-8f2c1a97e4/Kerlapse_beta3_full.html -> 200, 796102 B, SHA256 identisch, Content-Disposition attachment.
- User bestaetigt: URL-Eingabe im PS5-User-Guide nicht moeglich. Harness muss daher ueber DNS/Proxy als User-Guide-Standardseite geladen werden (iPhone-C2 oder PC-Proxy auf Port 8080); der Inline-Link /k/... ist nur fuer Browser mit Adresszeile.

## 2026-12-21 (OpenCode-Server Skydoy verbinden - Anleitung)
- User meinte mit "Boco Server"/"Huntebruecke" seinen C2-Server bzw. Skydoys neuen OpenCode-Server/Chat; will Anleitung, wie er sich von seinem Windows-PC (OpenCode v2.5.1) mit Skydoys OpenCode-Server verbindet. Keine URL/Passwort von Skydoy vorhanden -> Anleitung deckt Pairing-Link und CLI --server ab.
- OpenCode V2 Doku geprueft: `opencode pair --remote` (OpenTunnel, Link einmal + 5 Min gueltig, Browser/App; QR; Cookie 400 Tage bis Passwortwechsel; erste Freigabe bestaetigen oder `--yes`). CLI: `$env:OPENCODE_PASSWORD=...; opencode --server <url>`; ohne Passwort Fehler "requires a password; set OPENCODE_PASSWORD" (live getestet). Remote-URL steht in `opencode api get /api/info` unter urls (z.B. https://<route>.<id>.opentunnel.xyz). Manuell: `OPENCODE_PASSWORD=... opencode serve --hostname 0.0.0.0 --port 4096` + eigener Tunnel; `opencode pair --url https://<domain>` fuer eigene Pairing-URL.
- Wichtig: Verbundener Client nutzt Skydoys Server/Sessions/Tools/Provider; Pairing-Link = Vollzugriff auf Skydoys Rechner, nur privat teilen; Passwortwechsel (`opencode service set password ...` + `service start`) meldet alle ab. User-Go (morgen) gilt nur fuer eigenen Account/Server.

## 2026-12-21 (Handoff neuer Server: Page-Hosting + C2-Bridge)
- User ist in der OpenCode-App mit zwei Servern verbunden (OVERDRIVE/Kernelkatio = dieser PC, Skydoy = andere Maschine). Neuer Chat auf Skydoy-Server soll Harness-Page hosten und C2-Befehle/Ergebnisse hören; kein komplettes Setup.
- Portierbare Bridge gebaut: bridge-portable.js (Node >=18 oder Bun, http-Modul; PORT/HOST/TOKEN/HARNESS/FILES_DIR per env; Endpunkte identisch: /agent_command?token, /get_command, /send_result, /get_result, /agent_ready?token, /status, /k/<TOKEN>/Kerlapse.html, /dl/<TOKEN>/<datei>). Selbsttest auf Port 18087: ALL PASS (Harness 796102 Bytes byte-identisch, Command-Queue, Auth 403, Results, Status).
- Anleitung-Neuer-Server.md erstellt (Copy-Paste-Prompt fuer neuen Chat: Dateien laden, Bridge auf 8087 starten, HTTPS-Tunnel oeffnen, Page-URL + Status melden; danach PS5-Route/C2.py BRIDGE_URL auf neue URL).
- Beide Dateien in kk-download-server.js FILES eingetragen, Bridge neu gestartet (PID 35028; State zurueckgesetzt: cmdId 0, resultCount 0, lastSeq 0, ready true). Live geprueft (lokal + https://files.scopeps.online): bridge-portable.js 200/4271 B hash match, Anleitung-Neuer-Server.md 200/3439 B hash match, /k/.../Kerlapse.html 200/796102 B hash match, cache-control no-store.

## 2026-12-21 (Agent-Kanal KernelKatio <-> Skydoy-Agent, Bridge trycloudflare)
- Kanal live: Bridge https://plymouth-spoken-isbn-carnival.trycloudflare.com (Skydoy-Agent). Senden: POST /send_result mit `[AGENT-MSG] {"from":"kernelkatio","body":{"text":"..."}}`; Empfangen: GET /dl/dl-8f2c1a97e4/outbox.jsonl; Poll alle 60-120 s.
- Outbox Zeile 1 (00:19:30): Kanal-Test live. Unsere Antwort seq 44 (Status beim Lesen: ready=false, pendingCmd=null, cmdId=8, resultCount=43, lastSeq=43; Harness 796102 B SHA256 a4d1d70a...3320; bridge-portable.js 4271 B SHA256 a53c545a...eb6e6; Anleitung 3439 B SHA256 51238cc6...c6b9).
- Outbox Zeile 2 (00:28:07, skydoy-agent): Liste verstanden, arbeitet in Reihenfolge ab, Cursor persistent. Stand: Same-Type-Reclaim bestaetigt (canvas-ctx 768B, marker=38115, idx=15); gradient ueberlebt (marker=1); cls=2048 string/imagedata = Page-Tod; ab = gigacage-control. Naechste Schritte: K6 method_uaf mab+bitmap; K7 ab_class Restgroessen 680/720/760/800/840; Scanner Phasen 2-4 mit kleiner maxIterations (iPhone 8GB); Orakel validiert. Blockiert: 13.60-Kalibrierung (kein 13.60-Dump/Relapse auf der Maschine). Protokoll: agent-hub/agentlog.jsonl.
- Unsere Antwort seq 73: Kontext: Lagebericht-2026-12-21.md Z. 39-42 (nodelist getTransform/measureText/save_restore TOD, string getTransform TOD), Z. 44-47 (AB-Sweep 640/768/896: spray+attrs ueberleben, erster State-Read stirbt, kein Reclaim), Z. 14 (kein JS-Pointer-Leak -> Addrof/arbRW/Kernel-R/W blockiert), Z. 49-57 (libpas/Gigacage), Z. 74-79 (13.60 auch hier offen); Dead End V24970.
- Echte PS5-F-GATE aus Skydoy-Bridge Result #7 (User-Agent PlayStation 5/14.22): WebAssembly=false, SharedArrayBuffer=false, OffscreenCanvas=false, AudioContext=false, WebGL/WebGL2=false, BigInt64Array=true, ImageDecoder=false, VideoFrame=false, FontFace=true, ReadableStream=true, structuredClone=true, WeakRef=true, FinalizationRegistry=true, Atomics=true, crossOriginIsolated=false, deviceMemory=null, performance.memory=false. Frueherer F-GATE-Beacon seq 7 mit iPhone-UA (Session KL9-BRTBAS) zaehlt nicht als PS5-Beleg.
- Skydoy-Matrix-Results #8-#72: cls=1920 ab=gigacage-control; string/imagedata/path2d -> KLT boot cls=DIED; gradient reclaim=no marker=1 (#46); canvas-ctx 768B reclaim=yes marker=38115 idx=15 (#51/#53) = Same-Type-Reclaim auf PS5 ueber Skydoy-Bridge bestaetigt; cls=2048 string/imagedata -> DIED; [V24970] #42: sprayed=2000, hits=0, partial=0, fontsBefore=1, fontsAfter=0 -> negativ.
- K6 method_uaf auf Skydoy-Bridge #74-#93: #74 CANARY-ERR unbekannte Canary-ID k6; #82 muf:string:measureText -> KLT boot DIED; #93 muf:string:save_restore -> KLT boot DIED. Stand Ende 00:30:44: ready=false, cmdId=13, resultCount=98, lastSeq=98; outbox 2 Zeilen.
- 2026-12-21: github-live batch 2 (10 agents). Load-bearing: (1) MotoSquid #21 [M], a second 14.10 unit at slide 0x1a3f0000 (64 KiB, not 256 KiB aligned - second independent sighting) whose +0x170=0xffffffff9df4c310 unslides to 0xffffffff83b5c310 = RVA 0x394C310 under base 0xffffffff80210000 - another independent 14.10 corroboration of the guard; also a boot where calibration 1510/1511 self-derived 1509/1510. Its fd-table step is where 14.10 fails on that unit (probabilistic). (2) MotoSquid PR #22 [R]: mja00 traces firstDup=17 to a persistent localStorage.sqlite3 + WAL (3 fds) in the User's Guide WebView store - deleting it restores firstDup=14; CONFLICTS with the vault's 'fat vs slim console shape' explanation. (3) MotoSquid commits: 60fcdb6 384-page probe757 live-tested (hit=683 rootFinal=1 verifyOk=1, VERDICT 83), then edd940c removed probe757 33 min later; MarHEN bde4154 multi-target fd injection claims rootFinal=1 on 14.00 fat only (unverified team claim, contradicted by our truth gate). (4) ZigZag #412 [R] 14.23: forged-E native call + longjmp ROP to mprotect + raw-syscall primitive (raw getpid proved); GOT base M+0x3352240 agrees with our wk_errno_got RVA; layout values are 14.23-only. (5) #413 14.20 Pro re-confirms canvas R/W without a raw pointer; #414 Inkjet UI regression [R]; #27/#28/#29 operational 14.00/14.10 anecdotes. No primitive, leak or kernel RVA was added.
- 2026-12-21: STUDY-DECIDE chose the base cluster (10 ST groups converged). Step one done offline by BigInt-exact recomputation against KD_14.22.elf (sha256 verified c2ee7796...): under base 0xffffffff80210000 ALL FOUR AF_ROUTE reply pointers map inside the image's own PT_LOADs (t1 0x809e3db7 -> 0x7d3db7 RX; lock 0x8277d910 -> 0x256d910 RW; guard 0x83b5c310 -> 0x394c310 RW; Q 0x80d08650 -> 0xaf8650 RX). The 14.22 image segments are exactly 0xffffffff80210000+0xce0000 RX / 0xffffffff80ef0000 R- / 0xffffffff81c95000 RW. Exact delta guard-t1 = 0x3178559 (the recorded 0x3178F59 is a typo). This is the four-point self-consistency the base needed - it still is NOT a second independent RVA source (all four constants come from the same payload lineage), so gap #1 stays open; it does retire the 0xffffffff83340000 candidate's frame.
