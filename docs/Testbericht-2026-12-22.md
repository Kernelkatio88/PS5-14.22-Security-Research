# Testbericht 2026-12-22

Frischer Komplettlauf der Testsuite im Repo-Stand `1546dda` (`main`).

- **Umgebung:** Windows-PC, Node `v24.20.0`, PowerShell.
- **Harness:** `harness/Kerlapse.html`, 768755 B, sha256 `9e346bb9d143ead5e140b73e4f5305460e783f2179fd1fe9d1753305af1f86c0`.
  **Wichtig:** Das ist der Repo-Stand. Die live ausgelieferte V9 (855205 B) ist hier **nicht** getestet.
- **Ausführung:** `node tests/<name>-test.js harness/Kerlapse.html`, Logs unter `docs/test-runs/2026-12-22/`.
- **Ergebnis: 14/14 grün, 0 rot.**

| Test | Exit | Letzte Zeile |
|---|---|---|
| `apngv674-test.js` | 0 | `PASS-APNGV674-EXPORT` |
| `csc-test.js` | 0 | `PASS-ALL` |
| `kldiag-test.js` | 0 | `ALL: PASS` |
| `klf-test.js` | 0 | `KLF: 30 pass, 0 fail` |
| `klmem-test.js` | 0 | `ALL: PASS` |
| `klo-test.js` | 0 | `KLO: 20 pass, 0 fail` |
| `klt-test.js` | 0 | `ALL: PASS` |
| `kscan-test.js` | 0 | `ALL: PASS` |
| `oob-test.js` | 0 | `PASS-ALL` |
| `owr-test.js` | 0 | `PASS-ALL` |
| `pprobe-test.js` | 0 | `ALL: PASS` |
| `xmlgbase-test.js` | 0 | `PASS-XML-GBASE` |
| `check-scripts.js` | 0 | `59 inline script blocks checked, 0 with syntax errors` |
| `mrip-oracle-test.js` | 0 | `mrip-oracle: 10/10 ok` |

## Anmerkungen

- `pprobe-test.js` war seit `d46de0d` rot (Canary-Liste veraltet); seit `881232f` grün.
- `klt-test.js` enthält bewusst einen 30-Sekunden-Hang-Timer und dauert dadurch länger.
- Die Mutationsprüfung (`mutate-verify.js`, 26/26 gepflanzte Mutanten RED) lief am 21.12. und ist nicht Teil dieses Laufs; das Skript liegt nicht im Repo.
- `mrip-oracle-test.js` ist ein eigenständiger Test ohne Harness-Argument.

## Reproduktion

```powershell
Get-ChildItem tests\*-test.js | ForEach-Object { node $_.FullName harness/Kerlapse.html }
node tests\check-scripts.js harness/Kerlapse.html
node tools\mrip-oracle\mrip-oracle-test.js
```
