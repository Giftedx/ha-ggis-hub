# Bothy Final-Mile Implementation Plan

> **For agentic workers:** Execute inline in this session. Use test-driven development for each behavior change; preserve every route, persistence, input, registry, and simulation contract.

**Goal:** Make the smallest supported phone composition complete, restore idle guidance after the returning greeting, and strengthen mascot readability.

**Architecture:** Extend the existing door-status fallback to accept a time-aware provider, use the RAF timestamp already owned by the bothy module, tighten the existing narrow-phone CSS, and adjust the pure mascot layout helper. No new component, timer, dependency, or asset is introduced.

**Tech Stack:** TypeScript, Canvas2D, CSS, Vitest, Playwright, Vite.

## Global Constraints

- Keep the complete 3:2 room visible.
- Keep playable targets at least 44×44px.
- Keep reduced-motion status persistent.
- Keep index JS+CSS at or below 72,000 bytes and total initial assets at or below 200,000 bytes.
- Add no dependency and change no route, persistence schema, registry entry, input path, or simulation contract.

---

### Task 1: Let the returning greeting yield to guidance

**Files:** `src/app/door-status.ts`, `src/app/door-status.test.ts`, `src/hub/bothy-module.ts`, `src/hub/bothy-module.test.ts`

- [x] Add a failing presenter test proving a fallback provider can change from the greeting to an empty string.
- [x] Add a failing module test proving the greeting is present before 4,000ms and the guide-owning empty state is restored after 4,000ms.
- [x] Implement the fallback provider and RAF-time greeting deadline without adding a timer.
- [x] Run the focused tests to green.

### Task 2: Complete the 320×568 composition

**Files:** `src/style.css`, `scripts/smoke-a11y.mjs`

- [x] Extend the portrait geometry smoke to assert full ledger containment at 320×568.
- [x] Verify the smoke fails against the clipped current layout.
- [x] Add the smallest narrow-phone CSS adjustment that preserves 44px playable links.
- [x] Run the accessibility gate to green.

### Task 3: Strengthen mascot readability

**Files:** `src/render/canvas-room.ts`, `src/render/canvas-room.test.ts`

- [x] Change layout expectations first so back/middle/front widths require the 104px base.
- [x] Verify the focused renderer test fails with the current 90px base.
- [x] Update the pure layout helper and keep its safety-margin assertions green.
- [x] Run renderer tests and coverage.

### Task 4: Visual and release closeout

**Files:** `CHANGELOG.md`, `DESIGN.md`, `README.md`, `WRITEUP.md`, `tests/golden/*`, `assets/screens/*`

- [x] Inspect idle and active-door states at 320×568, 375×667, 960×540, and 1366×768.
- [x] Re-capture the visual golden and documentation screenshots if the inspected result is accepted.
- [x] Update current design, changelog, and measured bundle claims.
- [x] Run `pnpm verify`, coverage, all browser engines, accessibility, visual, paint, performance, determinism, and `git diff --check`.
- [x] Append and validate the required reflection.
