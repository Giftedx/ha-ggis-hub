# Runtime Error Boundary Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan inline. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Recover from post-boot JavaScript failures with complete resource teardown and the existing accessible direct-play fallback.

**Architecture:** A focused window-event normalizer delivers the first fatal `error` or `unhandledrejection` to one memoized application recovery operation. `main.ts` joins existing lifecycle/audio cleanup APIs before reusing the deferred recovery module.

**Tech Stack:** TypeScript DOM APIs, Vitest, Playwright, existing Vite/CSS stack.

## Global Constraints

- Preserve every route, registry entry, persistence key, save schema, simulation behavior, renderer composition, and mounted game.
- Add no dependency, telemetry, retry loop, modal, or new visual language.
- Keep the entry at or below 71,000 bytes and total assets at or below 200,000 bytes.
- Use test-driven development and retain 100% TypeScript coverage.
- Preserve the user-owned dirty tree and do not stage unrelated files.

---

### Task 1: Normalize fatal window events once

**Files:**
- Create: `src/app/runtime-error-boundary.test.ts`
- Create: `src/app/runtime-error-boundary.ts`

**Interfaces:**
- Consumes: browser `Window`, `ErrorEvent`, and `PromiseRejectionEvent` contracts.
- Produces: `installRuntimeErrorBoundary(target, onFailure): RuntimeErrorBoundary`.

- [x] Write tests that dispatch an `ErrorEvent`, require `preventDefault`, deliver `event.error`, ignore a later rejection, and remove both listeners on `destroy()`.
- [x] Write tests that cover message-only `ErrorEvent` normalization and a rejection-first path.
- [x] Run `node_modules/.bin/vitest run src/app/runtime-error-boundary.test.ts` and confirm failure because the module does not exist.
- [x] Implement the minimal two-listener, one-shot boundary with no DOM or logging responsibility.
- [x] Rerun the focused test and confirm it passes.

### Task 2: Make recovery alert semantics explicit

**Files:**
- Modify: `src/app/recovery.test.ts`
- Modify: `src/app/recovery.ts`

**Interfaces:**
- Consumes: the existing `attachRecoveryActions(fallback, options)` function.
- Produces: the same idempotent function, with `role="alert"` applied on first attachment.

- [x] Add a failing assertion that attached and standalone recovery containers expose `role="alert"`.
- [x] Run `node_modules/.bin/vitest run src/app/recovery.test.ts` and confirm the missing-role failure.
- [x] Set the role inside `attachRecoveryActions` before appending recovery copy.
- [x] Rerun the focused test and confirm it passes.

### Task 3: Join application teardown and recovery

**Files:**
- Modify: `src/main.ts`
- Test through: `scripts/smoke-a11y.mjs`

**Interfaces:**
- Consumes: `MusicController.destroy()`, `SfxController.destroy()`, `ChapKnockPlayer.destroy()`, `GameLifecycleHost.destroy()`, `installRuntimeErrorBoundary`, and deferred `attachRecoveryActions`.
- Produces: one memoized `recover(error): Promise<void>` operation shared by launch and runtime failures.

- [x] Extend the browser smoke first: boot a healthy room, schedule a real throw, and require an alert recovery panel, canonical links, reload, no `pageerror`, and removal of `window.__roomSnapshot`.
- [x] Run the focused accessibility smoke and confirm the post-boot recovery assertion fails.
- [x] Retain controller handles, install the boundary before module launch, and implement memoized cleanup-plus-recovery with `Promise.allSettled`.
- [x] Route the existing launch catch through the same recovery operation.
- [x] Rerun focused unit tests, typecheck, and the Chromium accessibility smoke to green.

### Task 4: Reconcile truth surfaces and close gates

**Files:**
- Modify: `README.md`
- Modify: `CHANGELOG.md`
- Modify: `docs/architecture/runtime-boundaries.md`
- Modify: `docs/architecture/testing-strategy.md`
- Modify: `docs/foundation/12-craft-commitments.md` only if its already-promised boundary wording needs current-status clarification.

**Interfaces:**
- Consumes: final observed bundle sizes and browser behavior.
- Produces: current documentation matching the shipped boundary.

- [x] Update runtime-boundary and testing docs from promised behavior to observed implementation; do not change the published accessibility check count.
- [x] Record the boundary, joined teardown, alert semantics, and real crash proof in the changelog.
- [x] Run `pnpm verify` under the pinned pnpm runtime.
- [x] Run full Vitest coverage and require 100% statements, branches, functions, and lines.
- [x] Run the optimized build and `node scripts/perf-budgets.mjs`; update exact README/changelog byte claims only from that output.
- [x] Run Chromium, Firefox, and WebKit browser smokes, the visual gate, production probe, docs claims, and `git diff --check`.
- [x] Visually inspect the real runtime-failure screenshot and log one process reflection.
