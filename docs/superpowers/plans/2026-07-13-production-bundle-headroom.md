# Production Bundle Headroom Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan inline. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the index bundle's 134-byte margin with an enforced, behaviour-preserving production compression contract.

**Architecture:** Keep authored runtime code and the static diagnostics path unchanged. Use Vite's supported Terser integration with two conservative compression passes, then tighten the existing deterministic index byte gate.

**Tech Stack:** TypeScript, Vite, Terser 5.44.1, Vitest, Playwright, existing hand-rolled performance gates.

## Global Constraints

- Preserve all routes, visuals, interaction timing, simulation, persistence, audio, navigation, debug statistics, and teardown behaviour.
- Add no runtime dependency and change no framework, package-manager, WASM, total-asset, or visual budget.
- Add only the documented build-time `terser@5.44.1` dependency and tighten the index JavaScript-plus-CSS budget to 71,000 bytes.
- `?debug` must retain its existing behaviour in Chromium, Firefox, and WebKit.
- Preserve the existing dirty `main` worktree without committing, pushing, or deploying.

---

### Task 1: Establish the failing bundle guard

**Files:**
- Modify: `perf-budgets.json`

**Interfaces:**
- Consumes: Vite's hashed index filenames.
- Produces: a 71,000-byte combined index JavaScript-plus-CSS cap.

- [x] Lower `per_stem[index].max_bytes` from `72000` to `71000`.
- [x] Run `pnpm build && node scripts/perf-budgets.mjs`; expect failure because the current static build is 71,866 bytes.

### Task 2: Adopt measured build-time compression

**Files:**
- Modify: `package.json`
- Modify: `pnpm-lock.yaml`
- Modify: `vite.config.ts`

**Interfaces:**
- Consumes: Vite's supported Terser build option.
- Produces: the same ES2022 runtime graph compressed with two Terser passes.

- [x] Add direct development dependency `terser@5.44.1` through pnpm so package and lockfile remain synchronized.
- [x] Set Vite production minification to Terser with `compress.passes = 2`, `module = true`, and the existing ES2022 target.
- [x] Run `pnpm build` and `node scripts/perf-budgets.mjs`; expect the index below 71,000 bytes with the WASM and total caps unchanged.
- [x] Run `pnpm vitest run src/hub/bothy-module.test.ts`; expect all existing debug, non-debug, update, and destroy assertions to remain green because no runtime source changed.

### Task 3: Finish the diagnostics visual state

**Files:**
- Create: `scripts/smoke-debug-overlay.mjs`
- Modify: `scripts/run-browser-smokes.mjs`
- Modify: `scripts/package-scripts.test.ts`
- Modify: `src/style.css`

**Interfaces:**
- Consumes: the existing `.debug-overlay` element and shared bothy color/surface tokens.
- Produces: a fixed, contained, pointer-transparent diagnostics panel that clears the brand and controls in every browser engine.

- [x] Add the diagnostics geometry smoke to the shared cross-browser runner and pin its presence in the script-contract test.
- [x] Run it against the unstyled production build; expect failure for static positioning, transparent background, missing border, and brand overlap.
- [x] Style the existing class below the sound controls using the locked palette, restrained panel border/elevation, compact monospace type, and narrow-screen containment.
- [x] Rebuild and rerun the diagnostics smoke plus byte gate; expect the state check to pass without exceeding 71,000 bytes.

### Task 4: Reconcile performance and browser truth surfaces

**Files:**
- Modify: `docs/architecture/observability-debugging.md`
- Modify: `docs/architecture/testing-strategy.md`
- Modify: `docs/architecture/evaluation-strategy.md`
- Modify: `docs/foundation/07-quality-gates.md`
- Modify: `docs/plans/2026-05-22-implementation-sequence.md`
- Modify: `tools/haggis-eval/slices.json`
- Modify: `WRITEUP.md`
- Modify: `CHANGELOG.md`

**Interfaces:**
- Consumes: post-build byte measurements and the shared browser smoke list.
- Produces: consistent current claims for the static diagnostics path, styled debug panel, Terser rationale, tightened cap, measured bundle totals, and 9/8/8 browser smoke counts.

- [x] Fan out every current bundle-size, minifier, dependency-policy, and diagnostics-loading claim with `rg` before editing.
- [x] Replace the false no-bundle-impact description with the measured static-path behaviour, rejected split experiment, exact dependency rationale, and exact budgets.
- [x] Update every current bundle/minifier surface without rewriting archived provenance.
- [x] Run `node scripts/check-doc-claims.mjs` and the focused script-contract test; expect both to pass.

### Task 5: Adversarial and release closeout

**Files:**
- Verify: production artifacts under `dist/`
- Verify: accepted screenshots and visual golden
- Modify: this plan's checkboxes

**Interfaces:**
- Consumes: the complete changed tree and production build.
- Produces: current browser, visual, performance, coverage, documentation, and cleanup evidence.

- [x] Inspect ordinary and `?debug` production routes in a real browser; confirm identical ordinary visuals, a functioning debug overlay, and no console/page errors.
- [x] Red-team minifier semantic risk, debug lifecycle, cross-engine output, source-map leakage, asset hashing, dependency posture, and false budget accounting.
- [x] Run `pnpm verify`, `pnpm coverage`, Chromium/Firefox/WebKit browser smokes, accessibility, visual, determinism, paint, soak, and perf budgets.
- [x] Run `git diff --check`, remove generated source maps and temporary browser artifacts, validate all plan checkboxes, and append the required JSONL reflection.
