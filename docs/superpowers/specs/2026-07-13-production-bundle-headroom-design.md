# Production Bundle Headroom Design

## Problem

The accepted jeweller's-pass build ships 71,866 bytes of index JavaScript and CSS against a 72,000-byte cap. A 134-byte margin is operationally useless: a harmless label or accessibility fix can fail the performance gate. The current documentation also incorrectly says the statically imported diagnostics overlay does not affect the bundle.

## Decision

Use Vite's supported Terser minifier with two conservative compression passes. Keep the diagnostics overlay static: a measured native dynamic-import prototype emitted an 823-byte overlay chunk but added enough preload/import machinery that the main index shrank by only 179 bytes under Terser while total JavaScript grew by 644 bytes.

This is a build-time compression change, not a runtime feature change. The overlay API, `?debug` contract, displayed statistics, lifecycle, routes, simulation, rendering, persistence, audio, and ordinary visitor behaviour remain unchanged.

## Alternatives Rejected

### Native diagnostics code splitting

Rejected after measurement. With Vite's module-preload runtime disabled, the split build still reduced the Terser-compressed critical index by only 179 bytes and increased total JavaScript by 644 bytes. That is architectural ceremony, an extra request on `?debug`, and worse aggregate output for negligible visitor benefit.

### Minifier-oriented renderer refactoring

The Canvas2D renderer is the largest authored source surface, but rewriting stable drawing code for incidental byte wins would damage readability and expand the visual-regression surface. Terser achieves the required reduction without changing authored runtime code.

### Deferred audio or fallback rendering

Lazy-loading WebAudio code can lose browser gesture activation, especially on WebKit. Lazy-loading procedural room fallbacks can weaken first-frame and image-failure behaviour. Neither trade is justified for bundle accounting.

### Raising or merely retaining the existing cap

The current gate passes but no longer protects development flow. Keeping a 134-byte margin would preserve the symptom rather than correct the architecture.

## Bundle Contracts

- Tighten the combined `index` JavaScript-plus-CSS cap from 72,000 to 71,000 uncompressed bytes.
- Keep the WASM 48,000-byte and all-assets 200,000-byte limits unchanged.
- Continue forbidding production source maps.
- Record actual post-build measurements in current documentation.

The new 71,000-byte index cap is a test-first requirement: it must fail against the current 71,866-byte build before the minifier changes.

## Dependency Rationale

- **Name and version:** `terser` `5.44.1`, direct development dependency.
- **Purpose:** stronger deterministic production compression through Vite's supported `build.minify = 'terser'` path.
- **Why hand-rolling is worse:** a custom post-build compressor would duplicate Vite's asset hashing, error propagation, and source-map handling while still requiring a parser and optimiser.
- **Bundle/runtime impact:** build-time only; Vite's production output reduces the static-diagnostics JavaScript by 1,953 bytes, with no runtime package or API.
- **License:** BSD-2-Clause.
- **Maintenance signal:** the selected release was published through the active Terser project and exposes a current Vite-supported integration.
- **Security:** four small build-time transitive dependencies; the existing frozen-lockfile, OSV, and supply-chain gates remain mandatory.
- **Removal plan:** return to Vite's default minifier when it matches the 71,000-byte contract, or replace Terser if its maintenance or security posture deteriorates.

## Runtime Behaviour

Normal routes retain the existing dormant static diagnostics code. A `?debug` route must mount the overlay, update its statistics during animation frames, and remove it during teardown exactly as before. The documentation must describe this honestly rather than claiming tree-shaking removes a runtime-reachable branch.

Real-browser inspection exposed that the documented fixed top-right panel had no CSS implementation and rendered over the wordmark as a raw `<pre>`. The diagnostics state must use the existing panel tokens, remain inside the viewport, ignore pointer input, and clear both the brand and sound controls. This is a debug-state repair, not a public composition change.

## Verification

- Red/green byte gate around the 71,000-byte index cap.
- Existing bothy-module debug lifecycle unit tests.
- Production-build artifact inspection proving the tightened index cap and no source maps.
- Real Chromium inspection of both an ordinary route and `?debug`, including console/page errors.
- A shared Chromium/Firefox/WebKit smoke for diagnostics styling, containment, control clearance, and pointer transparency.
- `pnpm verify`, 100% coverage, Chromium/Firefox/WebKit browser smokes, accessibility, visual, determinism, paint timing, soak, and final byte budgets.

## Non-Goals

- No route, visual, copy, audio, simulation, persistence, or navigation changes.
- No runtime dependency, bundler, framework, or authored renderer change.
- No broad renderer compression.
- No budget increase, commit, push, or deployment.
