# AGENTS.md

Instructions for AI agents (GitHub Copilot cloud agent and others) working in this repository.

## Project

PS5 firmware 14.22 (WebKit 616.1.27.211.1) security research on our own console:
a browser harness, canary arms, kernel analysis and documentation. Own console,
own research - nothing here targets other consoles or online services.

## Layout

- `harness/Kerlapse.html` - the console harness: canary arms (`NAMES`/`ARMS`), Registry commands, KLT tracing, debug terminal.
- `canaries/` - standalone canary pages and probes.
- `tests/` - Node smoke tests and the harness syntax checker.
- `tools/mrip-oracle/`, `tools/pointer-hunter/` - reusable tooling (MRIP oracle, WebKit smart-pointer rules).
- `research/` - Hypothesis & Revalidation Engine (H&RE): `hypotheses.jsonl`, `knowledge-base.jsonl`, `hre.js`.
- `docs/` - reports, handovers, WebKit header findings.
- `kernel/` - kernel analysis notes and offsets.

## Rules

- Evidence grades: `[M]` measured, `[R]` reported, `[I]` inferred. Never upgrade a claim without a measurement.
- H&RE entries are append-only; `refuted`/`inconclusive` are terminal. `node research/hre.js` must stay green.
- No secrets, tokens, bridge URLs or personal paths in files, commits or PRs.
- Harness changes: keep `NAMES` and `ARMS` in sync, add a comment explaining why the arm exists, and run the syntax checker.
- One risky arm per page load; report before/after states, never assume beacon delivery order.

## Verify before claiming done

- Harness syntax: `node tests/check-scripts.js harness/Kerlapse.html`
- Smoke tests: `node tests/klt-test.js`, `node tests/klf-test.js`, `node tests/klo-test.js` (one file per tool by name in `tests/`)
- Hypotheses: `node research/hre.js`

Report exactly what was run and what was not.
