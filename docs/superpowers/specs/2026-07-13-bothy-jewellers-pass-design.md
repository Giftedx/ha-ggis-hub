# Bothy Jeweller's Pass Design

**Status:** Approved for inline implementation under the user's standing authorization on 2026-07-13.

## Goal

Remove the remaining sub-pixel, responsive-rhythm, and control-state seams without changing the approved bothy composition, content, routes, simulation, or information architecture.

## Evidence and gap classification

| Claim | Analogous existing path | Classification | Real action |
| --- | --- | --- | --- |
| Desktop chrome is docked to the picture frame | `src/style.css` already derives both surfaces from fixed viewport insets | Missing guard | Align the top plaques and bottom guide/status with the frame hairlines |
| The 320×568 composition fits | `scripts/smoke-a11y.mjs` verifies the ledger is not clipped | Missing guard | Require deliberate bottom breathing rather than accepting a 9px near-miss |
| Sound and music communicate toggle state | `src/app/sfx.ts` and `src/app/music.ts` already change visible and accessible labels | Missing semantic state | Keep the labels and add `aria-pressed` |
| Controls cover hover and focus | `src/style.css` has shared hover and focus rules | Missing state | Add quiet active and disabled treatments |
| The room, mascot, copy, routes, and ledger need another redesign | Existing visual, browser, registry, and route gates cover them | Already satisfied | None |

## Chosen direction

Preserve the complete 3:2 Highland Dawn Bothy and its current HTML chrome. Refine the existing surfaces at their joins instead of adding ornament or rebuilding the layout.

The palette remains locked to the existing system:

- peat `#120905` — outer field;
- timber panel `#160b06ed` — semantic chrome;
- cream `#f0e6c8` — primary text;
- brass `#e4a020` — focus and active accent;
- cairn hairline `#c6ab6f70` — borders;
- whisky wash `#c8842a2e` — restrained interaction fill.

Old Standard TT remains the wordmark and door-title face. The system utility sans remains the control, guidance, state, and ledger-label face. No typography role changes.

## Optical alignment

- On landscape/wide screens, use a 12px top and bottom dock so the brand and sound plaques meet the frame's top hairline and the guide/status meets its bottom hairline. Current browser geometry is 2.39px low at the top and 6.39px high at the bottom.
- Keep the left/right plaque overlap and the complete framed room. It is the signature composition; only the vertical joins change.
- On screens up to 600px wide, shift the complete frame/status/ledger stack upward as one unit. Preserve the existing separation between surfaces and reduce the header-to-room gap to approximately 12px at 320×568.
- At 320×568, preserve 44px interactive rows and leave at least 24px below the complete door ledger. The current remainder is 8.97px.

## Control states

- `sound on` and `music on` expose `aria-pressed="true"`; the corresponding off/unavailable states expose `false`.
- Keep the visible labels and existing label-in-name accessible names unchanged.
- Hover and focus retain the existing whisky wash and brass outline.
- Active state deepens the wash and uses a quiet inset edge; it must not translate, scale, or compete with the room.
- Disabled music remains visibly unavailable and cannot inherit active styling.
- State feedback is immediate: the already-tight byte budget is better spent on truthful semantics and tactile active edges than cosmetic interpolation.

## Non-goals

- No new ornament, gradients, imagery, animation system, dependency, component layer, or design token family.
- No change to routes, registry entries, persistence, audio behavior, Canvas2D simulation/render ownership, mascot art, or copy.
- No quality-budget changes.

## Verification

- Add controller assertions before implementation and observe them fail because `aria-pressed` is absent.
- Strengthen the 320×568 browser geometry assertion before changing CSS and observe the existing 8.97px remainder fail the new 24px requirement.
- Run the focused controller tests and accessibility gate to green.
- Inspect idle, focused, active-door, and compact layouts at 320×568, 375×667, 768×1024, 960×540, and 1366×768.
- Run `pnpm verify`, coverage, Chromium/Firefox/WebKit smokes, visual, performance, paint, and determinism gates without weakening budgets.
