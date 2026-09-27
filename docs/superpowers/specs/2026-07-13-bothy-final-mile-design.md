# Bothy Final-Mile Design

**Status:** Approved for inline implementation under the user's standing authorization on 2026-07-13.

## Goal

Remove the last proven usability and composition defects from the responsive bothy without adding dependencies, navigation chrome, routes, or asset churn.

## Evidence

- At 320×568, the final door-ledger row extends beyond the fixed viewport and is visually clipped.
- The returning-visitor greeting is used as the idle status fallback, so it permanently replaces the visible keyboard/touch guide.
- The painted mascot's 90-logical-pixel base width becomes too small to read as the protagonist on phone-sized canvases.

## Chosen direction

Use the existing CSS, semantic status presenter, Canvas2D layout helper, Vitest suite, and Playwright gates. This is a missing-guard plus small-layout-delta problem, not a case for a new component system or regenerated artwork.

## Responsive composition

- Preserve the complete 3:2 room and the fixed, non-scrolling scene.
- At portrait widths up to 360px, retain 44px playable targets while compressing non-interactive padding and locked-row height enough to keep the ledger inside 320×568.
- Add a browser assertion for 320×568 that proves the room, guide/status, and full ledger remain ordered, visible, and horizontally contained.

## Returning visit state

- Keep the existing greeting copy and polite status semantics.
- Show the greeting for four seconds, then clear the idle fallback so the device-appropriate guide becomes visible again.
- Door proximity always replaces the greeting immediately; reduced-motion status remains persistent.
- Drive the timeout from the existing animation-frame timestamp so no timer, listener, or lifecycle cleanup is added.

## Mascot presence

- Increase the painted mascot's base width from 90 to 104 logical pixels.
- Preserve the existing 0.82–1.02 depth range, foot anchoring, deterministic pose, and 24px interior safety margin.
- Do not alter simulation position, collision bounds, route behavior, the transparent source art, or the procedural fallback.

## Verification

- Test every presenter and layout behavior red-green before implementation.
- Inspect 320×568, 375×667, 960×540, and 1366×768 idle/door states.
- Re-capture the intentional visual golden only after human inspection.
- Keep the current 72,000-byte index budget and 200,000-byte total budget unchanged.
- Run `pnpm verify`, 100% coverage, Chromium/Firefox/WebKit smokes, accessibility, visual, paint, performance, and determinism gates.
