# Bothy Jeweller's Pass Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan inline. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove the last measurable optical, responsive-rhythm, and toggle-state seams from the approved bothy composition.

**Architecture:** Keep the existing semantic shell, controller ownership, and responsive CSS. Add state at the controllers that own it, strengthen the existing real-browser geometry gate, and adjust only the shared chrome variables and compact portrait offsets.

**Tech Stack:** TypeScript, handwritten CSS, Vitest, Playwright CLI, existing browser gates.

## Global Constraints

- Preserve every route, registry entry, persistence schema, audio flow, simulation rule, Canvas2D contract, and user-facing string.
- Add no dependency and weaken no accessibility, performance, coverage, browser, or visual budget.
- Use only the existing peat, timber, cream, brass, cairn, and whisky tokens.
- Keep the 3:2 room complete and every persistent action at least 44×44px.

---

### Task 1: Pin toggle semantics

**Files:**
- Modify: `src/app/sfx.test.ts`
- Modify: `src/app/music.test.ts`
- Modify: `src/app/sfx.ts`
- Modify: `src/app/music.ts`

**Interfaces:**
- Consumes: existing `HTMLButtonElement` controller surfaces.
- Produces: truthful `aria-pressed="true|false"` state without changing visible or accessible labels.

- [x] Add failing expectations that sound-on/music-on report `true` and off/unavailable states report `false`.
- [x] Run `pnpm vitest run src/app/sfx.test.ts src/app/music.test.ts`; expect failures where `aria-pressed` is `null`.
- [x] Set `aria-pressed` inside the existing render/state functions that already own each label.
- [x] Rerun the focused tests; expect every assertion to pass.

### Task 2: Pin compact portrait breathing room

**Files:**
- Modify: `scripts/smoke-a11y.mjs`
- Modify: `src/style.css`

**Interfaces:**
- Consumes: existing 320×568 geometry probe and portrait CSS stack.
- Produces: at least 24px beneath the ledger, 44px playable targets, and preserved inter-surface separation.

- [x] Extend the compact portrait geometry result with `bottomBreathing` and require it to be at least 24px.
- [x] Run `node scripts/run-a11y-gate.mjs`; expect the compact composition check to fail with approximately 9px breathing room.
- [x] Shift the max-600px frame/status/ledger stack upward through its shared header-clearance variable.
- [x] Rerun the accessibility gate; expect all checks to pass with at least 24px bottom breathing.

### Task 3: Finish chrome joins and interaction states

**Files:**
- Modify: `src/style.css`
- Modify: `DESIGN.md`
- Modify: `CHANGELOG.md`

**Interfaces:**
- Consumes: existing chrome selectors and locked palette.
- Produces: 12px desktop docking and token-based active/disabled states without adding motion.

- [x] Set the landscape top/bottom dock to `0.75rem` so measured frame and chrome hairlines meet.
- [x] Keep hover/focus immediate; the index byte budget cannot justify cosmetic interpolation.
- [x] Add non-translating active inset states and ensure disabled controls cannot inherit them.
- [x] Confirm reduced-motion behavior remains unchanged because no new animation or transition ships.
- [x] Update the current design system and changelog with the exact state and geometry contracts.

### Task 4: Visual acceptance and release closeout

**Files:**
- Regenerate if accepted: `tests/golden/bothy-idle-seed-42.png`
- Regenerate: `assets/screens/bothy-idle.png`
- Regenerate: `assets/screens/door-launch.png`

**Interfaces:**
- Consumes: the production build at representative viewports and interaction states.
- Produces: accepted current screenshots, visual golden, and fresh verification evidence.

- [x] Inspect idle, focus, and active-door states at 320×568, 375×667, 768×1024, 960×540, and 1366×768.
- [x] Red-team for clipping, overlap, focus loss, touch-target regression, over-decoration, and false semantic state.
- [x] Verify the accepted visual golden after confirming this chrome-only pass leaves the room render unchanged.
- [x] Run `pnpm verify`, coverage, Chromium/Firefox/WebKit smokes, accessibility, visual, performance, paint, and determinism gates.
- [x] Run `git diff --check`, remove temporary browser artifacts, append the required JSONL reflection, and preserve the existing dirty worktree without committing or deploying.
