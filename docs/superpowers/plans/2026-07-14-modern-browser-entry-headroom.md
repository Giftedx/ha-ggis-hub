# Modern-Browser Entry Headroom Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Remove compatibility code outside the hub's declared browser contract and delete stale canvas-response data while preserving every product behavior.

**Architecture:** Keep Vite's native dynamic-import dependency helper and all three lazy capability chunks, but disable only the automatically injected module-preload polyfill. Narrow `ChapRetort` to the spoken status copy that production actually consumes.

**Tech Stack:** TypeScript, Vite 8, Vitest, Playwright, existing Terser and performance gates.

## Global Constraints

- Preserve the 71,000-byte combined index JavaScript-plus-CSS cap, 48,000-byte WASM cap, and 200,000-byte all-assets cap.
- Preserve diagnostics, recovery, and mascot-fallback dynamic imports and their emitted chunks.
- Preserve current Chromium, Firefox, and WebKit support and verify all three engines.
- Preserve every route, registry entry, simulation behavior, save format, sound gesture, renderer output, accessibility state, and user-facing string.
- Keep locked-door spoken retorts and deterministic rotation unchanged; remove only unused canvas-sign data.
- Add no dependency and emit no source maps.
- Preserve the user-owned dirty worktree; do not remove the pre-existing Git index lock.

---

### Task 1: Pin the modern-browser build contract

**Files:**
- Modify: `scripts/package-metadata.test.ts`
- Modify: `vite.config.ts`

**Interfaces:**
- Consumes: Vite's `UserConfig.build.modulePreload` option and existing ES2022 target.
- Produces: an explicit `{ polyfill: false }` compatibility contract without disabling dynamic-import dependency loading.

- [x] Add `import viteConfig from '../vite.config'` to `scripts/package-metadata.test.ts`, retain its inferred config-object type, and add this regression test:

```ts
it('keeps the production preload contract aligned with the modern browser floor', () => {
  expect(config.build?.target).toBe('es2022');
  expect(config.build?.modulePreload).toEqual({ polyfill: false });
});
```

- [x] Run `node_modules/.bin/vitest run scripts/package-metadata.test.ts`; expect failure because `modulePreload` is currently `undefined`.
- [x] Add `modulePreload: { polyfill: false }` inside `vite.config.ts`'s existing `build` block, without changing the target, minifier, Terser passes, source-map policy, or test config.
- [x] Rerun `node_modules/.bin/vitest run scripts/package-metadata.test.ts`; expect every package-metadata test to pass.

### Task 2: Remove the dead chap-sign contract

**Files:**
- Modify: `src/hub/chap.test.ts`
- Modify: `src/hub/chap.ts`

**Interfaces:**
- Consumes: `chapRetortAt(index): ChapRetort` and the existing deterministic spoken-retort table.
- Produces: `ChapRetort { readonly spoken: string }`, with the same four spoken strings and modulo rotation.

- [x] Replace the stale sign-format assertions with a failing runtime-shape guard:

```ts
it('ships only spoken copy because the semantic status owns chap responses', () => {
  for (const retort of CHAP_RETORTS) {
    expect(Object.keys(retort)).toEqual(['spoken']);
    expect(retort.spoken.length).toBeGreaterThan(0);
  }
});
```

- [x] Run `node_modules/.bin/vitest run src/hub/chap.test.ts`; expect failure showing both `sign` and `spoken` keys.
- [x] Remove `ChapRetort.sign`, the four unused `sign` values, and comments claiming locked-door responses paint transient canvas signs. Keep all spoken strings, array order, modulo behavior, and exports unchanged.
- [x] Rerun `node_modules/.bin/vitest run src/hub/chap.test.ts src/hub/bothy-module.test.ts`; expect all focused tests to pass.

### Task 3: Measure and reconcile the production contract

**Files:**
- Modify: `perf-budgets.json`
- Modify: `README.md`
- Modify: `CHANGELOG.md`
- Modify: current architecture/foundation/plan documents only where the final `rg` fan-out finds mutable preload, browser-floor, chap-sign, or exact-byte claims.

**Interfaces:**
- Consumes: final optimized asset sizes and the unchanged browser/budget contracts.
- Produces: current documentation that describes native module preloading, semantic-only chap responses, and measured output honestly.

- [x] Run `pnpm build` under the pinned pnpm runtime, then `node scripts/perf-budgets.mjs`; record exact index JavaScript, index CSS, combined entry, and all-assets totals from generated output.
- [x] Run `rg -n "module.?preload|polyfill|70,445|70445|canvas sign|canvas response|ChapRetort|chap sign|entry.*71,000" README.md CHANGELOG.md WRITEUP.md perf-budgets.json docs tools src scripts --glob '!docs/archive/**'` and classify every match before editing.
- [x] Update `perf-budgets.json`'s existing index note without changing any numeric cap. Update current README, changelog, quality-gate, architecture, and implementation-sequence claims only where the fan-out proves drift; preserve archived provenance and prior measured-decision documents.
- [x] Run `node scripts/check-doc-claims.mjs` and `git diff --check`; expect both to pass.

### Task 4: Adversarial and release closeout

**Files:**
- Verify: `dist/`
- Verify: `output/playwright/`
- Modify: this plan's checkboxes

**Interfaces:**
- Consumes: the complete changed tree and optimized production build.
- Produces: static, unit, browser, accessibility, visual, determinism, performance, soak, production, and rendered-state evidence.

- [x] Run `pnpm verify` and `pnpm coverage`; require 40 test files, the updated test count, and 100% statements, branches, functions, and lines.
- [x] Run Chromium, Firefox, and WebKit browser suites. Confirm ordinary launch, `?debug`, boot/runtime recovery, and all existing flows stay green.
- [x] Run accessibility, visual, determinism, paint, soak, optimized byte-budget, dist, docs-claim, and live production probes without raising any budget.
- [x] Inspect an ordinary production page and the post-boot recovery state in a real browser; compare against the accepted composition and confirm no console/page errors.
- [x] Red-team native module-preload support, lazy CSS loading, dynamic recovery, diagnostics, mascot fallback, sound gesture timing, source-map leakage, and documentation drift.
- [x] Remove only this pass's temporary probe/session artifacts, run `git diff --check`, mark every plan checkbox complete, and append one valid JSONL reflection.
