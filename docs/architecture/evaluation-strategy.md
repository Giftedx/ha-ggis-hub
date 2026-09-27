# Evaluation Strategy

Status: current architecture (all layers shipped as of 2026-05-24; soak/memory-growth shipped 2026-05-24)
Scope: evals that let humans and agents judge whether the project is improving
Related: [Testing strategy](testing-strategy.md), [Autopilot rules](../foundation/11-quality-manifesto.md#autopilot-rules), [Quality manifesto](../foundation/11-quality-manifesto.md)

## Implementation status

The "should eventually cover" lists below are fully realised as of 2026-05-24. `tools/haggis-eval` orchestrates a 16-gate-subcommand (25 individual checks) FNV-signed tamper-evident report matrix that covers correctness (cargo + vitest), docs/report claim drift (`node scripts/check-doc-claims.mjs`), browser UX (9 chromium smokes — 8 core + a11y), determinism (same-seed state-hash equality across browser runs plus browser `.haggislog` capture replayed through WASM `replay_run` to the same live hash), visual drift (whole-room 256-bit plus protagonist-detail 1024-bit aHashes with independent per-scene tolerances), perf budgets (a 71,000-byte index JS+CSS cap after two-pass Terser compression, per-asset byte caps, and W3C Paint Timing API medians for FCP/LCP/DCL/load + a `hub:firstFrame` user-mark for the canvas-aware paint moment), a memory-growth soak (15-second RAF loop; CDP-forced GC before/after; 5 MB heap-growth budget), and the hard-language differential showcase (C-vs-Rust hash + WAT-vs-Rust RNG fuzz). Each `haggis-eval all` run writes an FNV-signed tamper-evident JSON report to `target/haggis-eval/all-<utc>.json`; the `signature` field is a keyless non-cryptographic FNV-1a 64 checksum of the report payload, so accidental or post-hoc edits are detectable when the checksum is not recomputed. The `haggis-eval verify-report <path>` command recomputes that checksum for an existing report and fails if the payload and signature no longer match. The lab-perf eval is hand-rolled — no Lighthouse npm dep, the W3C primitives directly via chromium-headless. The a11y eval is also hand-rolled — no axe-core / pa11y dep, 38 WCAG 2.2 AA spot-checks driven through Playwright (page language, viewport zoom, page title, canvas accessible name, persistent fallback help, single-owner live door status, interactive names and truthful `aria-pressed` / `aria-expanded` state, label-in-name, visible native door disclosure, keyboard order, Escape focus restoration, real aborted-WASM boot recovery plus a contained post-boot exception with room teardown, 390×844 and 320×568 portrait reflow including at least 24px ledger breathing room at the compact floor, 844×390 status composition, 44px persistent target sizes, computed contrast ratio on every declared text pair, self-hosted font load verification, and runtime page-error containment). The soak eval is hand-rolled — no leak-detection library dep; CDP's `HeapProfiler.collectGarbage` + `Performance.getMetrics` directly. All six Vite-preview orchestrators share a process-aware readiness contract: Vite and the socket preflight bind explicit `127.0.0.1` loopback ports (`43173` through `43178` by default), then Vite gets 20 seconds by default with a validated 1,000–120,000ms `HAGGIS_PREVIEW_READY_TIMEOUT_MS` override, retry on HTTP 5xx/connection failure, and immediate failure when the preview process exits. In-page smoke boot conditions separately share a 30-second cold-start ceiling; shorter post-interaction conditions keep their purpose-built limits. These contracts protect gate startup on loaded hosts; they do not relax smoke or performance budgets.

## Purpose

Tests prove known behavior. Evals answer a broader question: is the project becoming more playable, polished, understandable, robust, and technically impressive?

## Eval layers

### Human playability eval

For every public-facing slice, a human should be able to answer:

- What is this?
- How do I interact?
- How do I play Wild Haggis Survivors?
- What does `ha.ggis` mean?
- What is locked or coming later?

### Agent-readable acceptance eval

Each implementation slice should have a checklist an agent can verify without taste-guessing:

- files changed match plan
- tests added for behavior
- docs updated for decisions
- no new dependency without rationale
- quality gate run and reported honestly

### Core simulation eval

Headless Rust evals should eventually cover:

- deterministic replay from input sequence
- movement invariants across random inputs
- door interaction correctness
- save/load round trips
- invalid input robustness

### Browser UX eval

Playwright evals should eventually cover:

- load with no console errors
- canonical door-link and in-room launch paths
- portrait room/status/door-ledger composition
- keyboard path
- reduced-motion path
- fallback after WASM/renderer failure
- visual snapshot of stable first room state

### Performance eval

Measure:

- initial JS/CSS/WASM gzip size
- first contentful/app render
- WASM initialization time
- frame-time p95 for normal and stress scenes
- memory growth over a short soak

## Eval artifact policy

When an eval fails, preserve the failure as either:

- a regression test
- a benchmark threshold update with rationale
- an issue/plan item if not immediately fixable

Do not let failed eval knowledge disappear into chat history.
