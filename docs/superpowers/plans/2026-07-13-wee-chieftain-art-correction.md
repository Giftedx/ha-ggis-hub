# Wee Chieftain Art Correction Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan inline. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the uncanny photoreal mascot with a readable storybook haggis that belongs in the painted bothy.

**Architecture:** Keep the canonical sprite URL and every runtime contract unchanged. Add one deterministic asset-integrity test, replace the raster through the built-in image-edit plus chroma-removal pipeline, regenerate existing brand derivatives, and accept a new visual golden only after multi-viewport inspection.

**Tech Stack:** Built-in image editor, PNG alpha, Sharp, TypeScript, Vitest, Canvas2D, Playwright, Vite.

## Global Constraints

- Preserve every route, registry entry, persistence schema, input path, simulation behavior, and navigation flow.
- Add no dependency and weaken no size, coverage, visual, accessibility, or browser gate.
- Keep `public/art/wee-chieftain-idle.png` as the only canonical mascot source.
- Final mascot must be exactly 768×512 RGBA PNG, below 400,000 bytes, with transparent corners and at least 24px subject padding.
- Keep the renderer's scale, 24px room margin, contact shadow, motion, and reduced-motion behavior unchanged.

---

### Task 1: Pin the canonical asset contract

**Files:**
- Create: `scripts/mascot-asset.test.ts`
- Consume: `public/art/wee-chieftain-idle.png`

**Interfaces:**
- Consume: Sharp metadata and raw RGBA pixel access.
- Produce: a regression guard for dimensions, alpha corners, subject padding, chroma residue, and file size.

- [x] Write a failing test requiring 768×512 RGBA output, transparent corner pixels, opaque bounds inside a 24px inset, no saturated green residue, and size below 400,000 bytes.
- [x] Run `pnpm vitest run scripts/mascot-asset.test.ts` and confirm the current 548×377 asset fails the dimension contract.
- [x] Keep the test focused on deterministic image properties; visual taste remains a real-browser review.

### Task 2: Generate and normalize the corrected mascot

**Files:**
- Replace: `public/art/wee-chieftain-idle.png`
- Temporary: `output/imagegen/wee-chieftain-chroma.png`

**Interfaces:**
- Consume: current mascot as subject reference and `public/art/bothy-storybook-backdrop.webp` as style reference.
- Produce: exact 768×512 transparent canonical PNG.

- [x] Generate a matte storybook haggis on uniform `#00ff00`, explicitly rejecting human lips, realistic sclera, glossy eyes, pores, hands, text, crown, scenery, and shadow.
- [x] Remove the key with the installed `remove_chroma_key.py` helper using soft matte and despill.
- [x] Normalize the accepted alpha cutout to 768×512 with at least 24px transparent padding and Lanczos downsampling.
- [x] Inspect the source at full size and at 85px and 106px widths; reject on any face, limb-count, silhouette, matte, or edge failure.
- [x] Run `pnpm vitest run scripts/mascot-asset.test.ts` to green.

### Task 3: Regenerate the single-source brand family

**Files:**
- Create: `scripts/rasterize-banner.mjs`
- Modify: `scripts/package-scripts.test.ts`
- Modify: `package.json`
- Regenerate: `public/og.png`
- Regenerate: `public/favicon.png`
- Regenerate: `public/favicon-192.png`
- Regenerate: `public/favicon.svg`
- Regenerate: `assets/banner.png`
- Regenerate: `assets/screens/bothy-idle.png`
- Regenerate: `assets/screens/door-launch.png`

**Interfaces:**
- Consume: the corrected canonical PNG through existing scripts.
- Produce: `rasterize:banner` and a synchronized `rasterize:brand` pipeline for social, favicon, README, and screenshot assets.

- [x] Add a failing package-script test requiring the banner rasterizer to use Lanczos and `rasterize:brand` to invoke `rasterize:banner`.
- [x] Implement `scripts/rasterize-banner.mjs`, add `rasterize:banner`, and include it in `rasterize:brand`.
- [x] Run `pnpm rasterize:brand` so the OG card, favicon family, and README banner derive from the canonical sprite.
- [x] Inspect the 32px favicon, 192px manifest icon, 1200×630 OG card, and README banner at actual display size.
- [x] Capture idle and active-door documentation screenshots from the production build.

### Task 4: Visual acceptance and truth surfaces

**Files:**
- Modify: `DESIGN.md`
- Modify: `CHANGELOG.md`
- Modify: `src/render/rules.md`
- Regenerate: `tests/golden/bothy-idle-seed-42.png`
- Modify: `tests/golden/visual-budgets.json`

**Interfaces:**
- Consume: final room render at 320×568, 375×667, 960×540, and 1366×768.
- Produce: accepted current design documentation and deterministic visual baseline.

- [x] Inspect idle and active-door states at every target viewport, including 85px and 106px character reads.
- [x] Confirm the old protagonist-detail golden fails without changing tolerance.
- [x] Recapture only after accepting the final art, then verify both visual hashes at distance zero.
- [x] Update current design and changelog wording with exact asset dimensions and art-direction decisions.

### Task 5: Release closeout

- [x] Run focused asset tests, `pnpm verify`, and 100% coverage.
- [x] Run Chromium accessibility and browser smokes plus Firefox and WebKit core smokes.
- [x] Run visual, performance, paint, and determinism gates without weakening budgets.
- [x] Run `git diff --check`, docs claims, inspect the complete diff, and remove temporary browser/image artifacts.
- [x] Append and validate the required JSONL reflection.
