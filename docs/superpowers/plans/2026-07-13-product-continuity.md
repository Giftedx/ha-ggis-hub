# Hub Product Continuity Implementation Plan

> **For agentic workers:** Execute inline in this session. Use test-driven development for every behavior change and preserve all user-owned dirty-tree changes.

**Goal:** Make game discovery visible, make every hub startup failure recoverable, and align local runtime and documentation truth with CI.

**Architecture:** Extend the hand-rolled DOM shell with one native disclosure controller and a failure-only registry-driven recovery panel. Keep simulation, persistence, routes, and dependencies unchanged. Split failure/debug/procedural-fallback code from the eager entry rather than weakening its byte budget. Pin local Node selection and strengthen existing metadata/docs guards.

**Tech Stack:** TypeScript DOM APIs, CSS, Vitest, Playwright, Node.js 22 metadata, Vite.

## Global Constraints

- Preserve `/wild/`, `/just-five-more-minutes/`, all registry entries, persistence keys, input semantics, and Canvas2D output.
- Keep every persistent interactive target at least 44×44px with visible `:focus-visible` treatment.
- Keep the portrait ledger visible and the complete 3:2 room uncropped.
- Add no dependency and weaken no quality or performance budget.
- Derive every direct destination from `HUB_GAME_REGISTRY`; do not hard-code a second route list.

---

### Task 1: Specify recovery and discovery behavior

**Files:** `src/app/shell.test.ts`, `src/app/recovery.test.ts`

- [x] Add a shell test requiring a `scene-door-toggle` button with `aria-controls="scene-door-index"` and initial `aria-expanded="false"`.
- [x] Add a click test requiring the ledger's open class and `aria-expanded` to toggle together.
- [x] Add an Escape test requiring the ledger to close and focus to return to the disclosure button.
- [x] Require playable `/wild/` and `/just-five-more-minutes/` recovery links, no locked-door link, and a reload button.
- [x] Add a reload-injection test that proves activating the button invokes the supplied callback once.
- [x] Require truthful default error copy with no “corner link” reference.
- [x] Add a test requiring model-construction failure to produce a standalone error shell with recovery actions.
- [x] Run the focused tests red before implementation.

### Task 2: Implement the DOM behavior

**Files:** `src/app/shell.ts`, `src/app/recovery.ts`, `src/main.ts`

- [x] Keep recovery action binding injectable, defaulting reload to `window.location.reload()`.
- [x] Return `doorToggle` and `doorIndex` from `SceneElements` and give the ledger the stable id `scene-door-index`.
- [x] Implement the native disclosure controller with synchronized `aria-expanded`, ledger class, and Escape focus restoration.
- [x] Derive normal and recovery destinations from `HUB_GAME_REGISTRY`.
- [x] Add the recovery heading, explanatory copy, playable links, and reload action in a failure-only module.
- [x] Export a standalone error-shell factory and use it when app-model creation fails.
- [x] Replace stale runtime error copy and run focused tests to green.

### Task 3: Integrate the responsive presentation and browser proof

**Files:** `src/style.css`, `scripts/smoke-a11y.mjs`, `scripts/run-browser-smokes.mjs`

- [x] Extend the browser smoke first to require a visible 44px Doors control on desktop, a contained expanded ledger, correct focus transfer, and Escape close behavior.
- [x] Trigger a real WASM abort response in the smoke rather than adding a production-only test seam.
- [x] Require the error card's playable links and reload action to be visible and keyboard reachable.
- [x] Style the Doors control as existing bothy utility chrome; centre the open ledger above the status without covering persistent controls.
- [x] Preserve the portrait always-open ledger and hide only its redundant toggle.
- [x] Make compact-landscape disclosure usable instead of permanently suppressing the ledger.
- [x] Run the focused browser and accessibility gates to green.

### Task 4: Pin runtime metadata and remove truth drift

**Files:** `.node-version`, `scripts/package-metadata.test.ts`, `scripts/check-doc-claims.mjs`, `scripts/package-scripts.test.ts`, `docs/architecture/README.md`, `.github/workflows/ci.yml`

- [x] Add failing metadata assertions that `.node-version` is `22`, CI uses Node 22, and package metadata retains pinned pnpm 10.12.1.
- [x] Add the architecture index to claim inputs and a failing required-snippet test for shipped progress persistence.
- [x] Add `.node-version`, correct the architecture status, and remove stale numeric workflow-comment claims.
- [x] Run metadata/docs tests and docs claims to green.

### Task 5: Preserve the performance contract

**Files:** `src/app/recovery.css`, `src/render/canvas-room.ts`, `src/render/canvas-room.test.ts`, `src/hub/bothy-module.ts`

- [x] Keep recovery CSS and behavior out of the normal entry chunk.
- [x] Lazy-load the debug overlay only for the existing `?debug` mode.
- [x] Lazy-load the elaborate procedural mascot only when the primary sprite is not ready, with an immediate lightweight silhouette and a tested full-fallback handoff.
- [x] Prove the unchanged entry, WASM, and total byte ceilings pass.

### Task 6: Reconcile and verify

**Files:** `CHANGELOG.md`, `README.md`, `docs/foundation/07-quality-gates.md`, `docs/architecture/runtime-boundaries.md`

- [x] Record visible discovery, truthful recovery, standalone bootstrap fallback, Node pinning, and strengthened truth guards in current docs/changelog.
- [x] Run focused Vitest, full typecheck/lint/format, the fast verification chain, 100% coverage, Chromium/Firefox/WebKit browser smokes, accessibility, visual, paint/performance, and production checks.
- [x] Inspect representative desktop, compact-landscape, portrait, open-ledger, and real boot-failure states in a real browser.
- [x] Run `git diff --check`, review only the files changed by this slice against the captured dirty baseline, and report any remote-CI or deployment step that remains external.
