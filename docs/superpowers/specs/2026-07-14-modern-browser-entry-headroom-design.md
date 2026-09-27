# Modern-Browser Entry Headroom Design

## Problem

The normal production entry is 70,445 bytes against a 71,000-byte JavaScript-plus-CSS cap, leaving only 555 bytes of development margin. The application intentionally creates three lazy capability boundaries—diagnostics, recovery, and the full procedural mascot fallback—but Vite still injects its module-preload compatibility polyfill into the ordinary entry.

That compatibility code is outside the hub's real browser contract. The build targets ES2022, the release suite continuously exercises current Chromium, Firefox, and WebKit, and Vite 8's production contract already assumes modern Baseline Widely Available browsers. Vite officially supports disabling the injected polyfill through `build.modulePreload.polyfill`.

The same audit found stale runtime data from the earlier canvas-prompt removal: every locked-door chap retort still carries a terse `sign` string even though the semantic HTML status is now the sole interaction-copy owner. No production consumer reads `ChapRetort.sign`.

## Decision

Make the existing modern-browser contract explicit by setting `build.modulePreload.polyfill` to `false`, while retaining Vite's native dynamic-import dependency helper and every lazy chunk. Remove the dead `ChapRetort.sign` field, its four unused strings, and the tests/comments that still describe a canvas response.

This is a compatibility-contract and dead-data cleanup, not a visual redesign or renderer compression pass. The pixel font remains intact because it still paints permanent door labels and procedural-fallback hearth inscriptions.

## Evidence

An isolated production build with only the polyfill disabled measured:

| Build | Index JavaScript | Index CSS | Combined | Headroom under 71,000 |
|---|---:|---:|---:|---:|
| Current | 61,943 | 8,502 | 70,445 | 555 |
| Polyfill disabled | 61,393 | 8,502 | 69,895 | 1,105 |

The probe preserved all emitted lazy chunks and their CSS. Against that exact output, the canonical door-launch and diagnostics smokes passed in Chromium, Firefox, and WebKit, and the Chromium accessibility suite passed 38/38 checks including both boot-time and post-boot recovery.

## Alternatives Rejected

### Disable only the polyfill

This captures the measured 550-byte saving but knowingly leaves dead `sign` data and a false canvas-copy contract in hot-path code. Removing both in one bounded pass makes the code and the product's single-prompt ownership agree.

### Re-encode or subset the pixel font

The pixel-font module is a visible hot-path contributor, but it remains active product code. Bit-packing glyphs or limiting the charset would trade authored readability and future door-label resilience for incidental bundle wins, contradicting the prior decision not to refactor stable renderer code for minifier output.

### Split audio or procedural room fallbacks

The prior headroom design rejected these paths because deferred audio can lose browser gesture activation and deferred room fallback code can weaken first-frame and image-failure behavior. This pass does not reopen those decisions.

### Raise the performance budget

The existing cap still passes and removable compatibility code exists. Raising it would erase the signal rather than improve the architecture.

## Contracts

- Preserve the 71,000-byte combined index JavaScript-plus-CSS cap.
- Preserve the 48,000-byte WASM and 200,000-byte total-asset caps.
- Preserve diagnostics, recovery, and mascot-fallback dynamic imports and their emitted chunks.
- Preserve current Chromium, Firefox, and WebKit support and verify all three engines.
- Preserve every route, registry entry, simulation behavior, save format, sound gesture, renderer output, accessibility state, and user-facing string.
- Keep locked-door spoken retorts and deterministic rotation unchanged; remove only unused canvas-sign data.
- Add no dependency and emit no source maps.

## Regression Guards

- Add a build-configuration test that requires `modulePreload.polyfill` to remain explicitly `false` beside the ES2022 target.
- Change the chap-retort contract test first so it requires runtime retorts to contain only `spoken`; this must fail against the stale `sign` fields before implementation.
- Retain full TypeScript coverage.
- Measure final bytes only from the optimized production build.

## Verification

- Focused red/green tests for the build contract and chap-retort shape.
- `pnpm verify` and 100% TypeScript coverage.
- Optimized build plus byte budgets and dist verification.
- Chromium, Firefox, and WebKit browser suites, including diagnostics and recovery.
- Accessibility, visual, determinism, paint, soak, and live production probes.
- Current documentation claims, `git diff --check`, and real-browser visual inspection.

## Non-Goals

- No pixel-font or Canvas2D refactor.
- No budget increase or new compatibility dependency.
- No copy, interaction, layout, art, motion, audio, route, persistence, or simulation change.
- No deployment, branch rewrite, or destructive cleanup of the shared dirty worktree.

## References

- Vite build options: <https://vite.dev/config/build-options.html#build-modulepreload>
- Vite production browser compatibility: <https://vite.dev/guide/build.html#browser-compatibility>
