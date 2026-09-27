# Wee Chieftain AAA Mascot Implementation Plan

**Status:** Completed 2026-07-13. All implementation, coverage, browser, accessibility, performance, visual, asset-integrity, and diff-hygiene checks passed.

> **For agentic workers:** Execute inline in this session. Each runtime behavior follows a red-green-refactor cycle; no dependency or architecture change is permitted.

**Goal:** Replace the low-poly text-stamped mascot with a premium hand-painted Wee Chieftain and give the loaded sprite restrained, deterministic character motion that belongs in the Highland Dawn Bothy.

**Architecture:** Keep the existing canonical PNG load path, Canvas2D renderer, world coordinates, collision model, and procedural fallback. The sprite remains one transparent raster asset; Canvas2D supplies contact shadow, facing, travel lean, breath, and reduced-motion behavior through a small pure transform helper.

**Tech Stack:** TypeScript, Canvas2D, Vitest, Playwright, Sharp, Vite, existing Rust/WASM simulation.

## Global Constraints

- Preserve every route, persistence schema, game registry entry, input path, and navigation flow.
- Do not add dependencies or weaken any size, coverage, visual, accessibility, or browser gate.
- Keep the painted bothy as the visual hero and the mascot below the door-scale hierarchy.
- Keep the procedural haggis as the no-image fallback.
- Motion must be deterministic under `fixedPhaseSeconds` and quiet under reduced motion.

---

### Task 1: Pin the loaded-sprite motion contract

**Files:**

- Modify: `src/render/canvas-room.test.ts`
- Modify: `src/render/canvas-room.ts`

**Interfaces:**

- Produce: `computeHaggisSpritePose(phase, facingLeft, isMoving, reducedMotion)` returning `{ scaleX, scaleY, angle, bob }`.
- Consume: existing `phase`, `haggisFacingLeft`, `haggisIsMoving`, and `reducedMotion` renderer state.

- [x] Add failing tests proving right/left facing, idle breath, moving travel lean, and reduced-motion stillness.
- [x] Run the focused test and confirm the expected missing-export failure.
- [x] Implement the pure pose helper and Canvas2D translate/rotate/scale draw path.
- [x] Run the focused test and full unit suite to green.

### Task 2: Replace the canonical character art

**Files:**

- Replace: `public/art/wee-chieftain-idle.png`
- Regenerate: `public/og.png`
- Regenerate: `public/favicon.png`
- Regenerate: `public/favicon-192.png`
- Modify: `public/og.svg`
- Modify: `public/favicon.svg`

**Interfaces:**

- Consume: unchanged `/art/wee-chieftain-idle.png` URL so the runtime and rasterizers keep one source of truth.

- [x] Validate alpha corners, subject bounds, chroma spill, dimensions, and compressed size.
- [x] Replace the canonical asset without changing its public URL.
- [x] Update descriptive SVG comments and regenerate all flattened brand rasters.
- [x] Inspect the room, OG card, and favicon outputs at their actual display sizes.

### Task 3: Reconcile visual and product truth surfaces

**Files:**

- Modify: `DESIGN.md`
- Modify: `README.md`
- Modify: `WRITEUP.md`
- Modify: `CHANGELOG.md`
- Modify: `src/render/rules.md`
- Re-capture: `tests/golden/bothy-idle-seed-42.png`
- Modify: `tests/golden/visual-budgets.json`

- [x] Render desktop, tablet, portrait, and short-landscape captures at idle and in motion.
- [x] Remove any pasted-on edge, scale mismatch, floor float, clipping, or over-animation found in critique.
- [x] Re-capture the deterministic golden only after the final visual is accepted.
- [x] Update current docs so they describe the new mascot rather than the retired crowned text badge.

### Task 4: Close the complete release evidence matrix

- [x] Run focused tests, full unit tests, and 100% coverage.
- [x] Run `pnpm verify` through the repository wrapper.
- [x] Run asset and paint performance gates.
- [x] Run Chromium accessibility and interaction smokes plus Firefox and WebKit core smokes.
- [x] Run the visual gate against the new intentional golden.
- [x] Run `git diff --check`, inspect the complete diff, and confirm no generated or unrelated files escaped scope.
- [x] Append and validate the required JSONL reflection.
