Copyright KernelKatio

# Kernel 14.22 - verifizierte Konstanten

Alles hier ist - wo nicht anders markiert - gegen die echten ELF-Dumps der PS5 14.22 geprueft
(`KD_14.22.elf` / `HV_14.22.elf`, lokal in `uploads/`). Die Dumps selbst sind
nicht im Repo (Firmware-Material).

## Basis und Segmente

| Konstante | Wert | Beleg |
|---|---|---|
| Kernel-Base | `0xffffffff80210000` | ELF-Program-Header |
| R-X Segment | +0xce0000 | ELF |
| R-- Segment | `0xffffffff80ef0000` +0xda5000 | ELF |
| RW- Segment | `0xffffffff81c95000` filesz 0x12dcc28, memsz 0x23dd040 | ELF |

## Verifizierte Anker

| Symbol | Adresse | Evidenz |
|---|---|---|
| sysent | `0xffffffff810aa950` | stride 48, 735 Eintraege; Skydoy-CrossRef exakt |
| allproc | `0xffffffff837c9ea0` | 70 Text-XRefs |
| zombproc | `0xffffffff837c9e28` | 10 XRefs |
| rootvnode | `0xffffffff8404b510` | 35 XRefs |
| prison0 | `0xffffffff82e36fe0` | SDK (mittel belegt) |
| allprison_lock | `0xffffffff83fd6b70` | 4 Daten-Pointer |
| security_flags | `0xffffffff81c94064` | R-- Segment, 224 Referenzen, **0 Writes** - als Patch-Ziel unbrauchbar |

## Strukturen (aus Disassembly)

- **proc:** p_pid 0xbc, p_ucred 0x40, p_fd 0x48, p_aioInfo 0xc48, p_dynlib 0x3e8
- **thread:** td_proc 8, td_ucred 0x140, retval 0x408
- **ucred (Groesse 0x168):** cr_ref 0, uid 4, ruid 8, svuid 0xc, ngroups 0x10, rgid 0x14,
  svgid 0x18, prison 0x30, authId 0x58, caps 0x60, groups 0x118, cap 0x120, inline 0x124
- **pipe:** count 0, in 4, out 8, size 0xc, buffer 0x10, pair 0xe8, Default 0x4000
- **kaioinfo:** Page-Array 0, Lock 0x218, pages 0x220; Slot-Stride 0x30; Waiter 0x38

## 13.60-Referenz

Delta 13.60 -> 14.22 = **0** in allen geprueften Strukturen (Symbol-Adressen driften: security_flags 0x01A5C064 -> 0x01A84064, +0x28000; oid-Koordinaten sind daher nur Hypothesen). 13.60 dient nie als
Beweis fuer 14.22, nur als Herkunfts-Referenz.

## Hypervisor 14.22

- VMMCALL-Dispatcher `0x45dd0`, Tabelle `0x4f20c`, Codes 0x04-0x2e
- Mapping-Handler `0xa050` mappt Gast-Adressen ungeprueft in NPT

## Kette

`kernel/relapse1422.js` - 13 Stages; Dry-Run (Mocks, nur mit extern angehaengtem R/W und passendem `offsets/1422.js`):
`done=true, 13 Stages, OK=10, DEGRADED=3, FAIL=0`. Ohne externen R/W-Primitiv endet die Kette an Stage 4. Oid-Koordinaten sind 14.22-unbestaetigt (13.60-Hypothesen).
Stage 10 ist ucred-only (security_flags ist read-only).
