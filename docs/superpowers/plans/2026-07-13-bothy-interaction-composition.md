# Bothy Interaction Composition Implementation Plan

> **For agentic workers:** Execute inline in this session. Use test-driven development for every behavior change; do not add dependencies or alter simulation, route, persistence, or registry contracts.

**Goal:** Deliver one responsive, accessible, visually coherent interaction system for the bothy.

**Architecture:** Keep the Rust/WASM simulation and 540×360 Canvas2D room. Move runtime prompt ownership to semantic HTML, remove the canvas prompt from the production render graph, and add pure presentation helpers for interaction state and mascot depth layout.

**Tech Stack:** TypeScript, Canvas2D, CSS, Vitest, Playwright, Vite.

## Global Constraints

- Preserve every route, persistence schema, game registry entry, input path, and navigation flow.
- Add no dependencies and weaken no quality gate.
- Keep the complete room visible at every supported viewport.
- Respect keyboard navigation, 44px targets, safe areas, and reduced motion.

---

### Task 1: Make interaction presentation single-owner

**Files:** `src/app/shell.ts`, `src/app/shell.test.ts`, `src/app/door-status.ts`, `src/app/door-status.test.ts`, `src/hub/bothy-module.ts`, `src/render/canvas-room.ts`, `src/render/canvas-room.test.ts`

- [x] Add failing tests for a host-disabled canvas prompt, structured interaction state, input guide markup, logical DOM order, and an unclipped focus fallback.
- [x] Verify the focused tests fail for the expected missing contracts.
- [x] Implement the minimum shell/presenter/renderer changes.
- [x] Run the focused tests to green.

### Task 2: Ground the mascot in room perspective

**Files:** `src/render/canvas-room.ts`, `src/render/canvas-room.test.ts`

- [x] Add failing tests for back/middle/front depth scale and interior-edge clamping.
- [x] Verify the tests fail for the expected missing layout helper.
- [x] Implement the pure depth layout and use it for sprite size, X clamp, shadow, and draw transform.
- [x] Run the renderer tests to green.

### Task 3: Recompose the responsive shell

**Files:** `src/style.css`, `scripts/smoke-a11y.mjs`, `scripts/run-browser-smokes.mjs`

- [x] Add deterministic smoke assertions for visible keyboard focus, one prompt owner, and portrait scene/guide geometry.
- [x] Verify the smoke exposes the stale CTA selectors, label-in-name failures, and scripted-focus false negative.
- [x] Implement the atmospheric frame, portrait positioning, single guide/status dock, utility typography, consistent control states, and short-landscape rules.
- [x] Run focused browser and accessibility smokes.

### Task 4: Reconcile visual truth surfaces

**Files:** `README.md`, `DESIGN.md`, `WRITEUP.md`, `CHANGELOG.md`, `src/render/rules.md`, `tests/golden/*`, `assets/screens/*`

- [x] Inspect idle and active-door states at desktop, tablet, phone portrait, and short landscape.
- [x] Correct collisions, illegibility, or hierarchy regressions found during critique.
- [x] Capture the intentional golden and documentation screenshots.
- [x] Update current documentation and measured claims.

### Task 5: Close release evidence

- [x] Run focused tests, the full unit suite, and 100% coverage.
- [x] Run `pnpm verify` through the repository wrapper.
- [x] Run Chromium, Firefox, and WebKit browser smokes plus accessibility.
- [x] Run paint, performance, determinism, and visual gates.
- [x] Run asset checks and `git diff --check`.
- [x] Append and validate the required reflection.
