# Compact Landscape Status Design

**Status:** Approved for inline implementation under the user's standing authorization on 2026-07-13.

## Goal

Repair the compact-landscape status composition so runtime guidance remains readable and visually attached to the bothy without changing content, behavior, routes, simulation, or the approved room artwork.

## Evidence and root cause

At 844×390, the room and top utility plaques remain balanced, but the live status becomes a 124px-wide, three-line label in the lower-left viewport gutter. Its 0.63rem type and left alignment make a primary runtime message resemble detached debug chrome.

The root cause is isolated to the `max-height: 480px` landscape media query in `src/style.css`. It overrides the successful shared status treatment with `width: 7.75rem`, `left: var(--left)`, `text-align: left`, `transform: none`, and `min-height: 0`. The semantic live region, runtime copy, state ownership, and other responsive layouts are already correct.

## Chosen direction

Return the compact-landscape guide and status to the visual language used elsewhere: a centered caption plaque attached to the room composition.

- Centre the plaque on the viewport and therefore on the centred scene frame.
- Limit it to 22rem and to the available framed-room width minus a 1rem inset.
- Keep a 44px minimum height and centred utility copy.
- Use 0.68rem type: compact but no longer microcopy-sized.
- Keep it at the bottom viewport inset, over the low-information floor band rather than in either narrow side rail.
- Preserve the existing peat panel, cairn hairline, cream text, radius, elevation, and immediate state behavior.

The scene remains the visual thesis. The plaque is intentionally subordinate and does not introduce motion, ornament, blur, gradient, or another surface family.

## Rejected alternatives

- **Widen the left rail:** still leaves long status copy cramped and makes the brand/status rail visually heavier than the controls rail.
- **Hide status in compact landscape:** removes live guidance and weakens keyboard and assistive behavior.
- **Move status under the right controls:** conflicts with debug diagnostics and keeps the same narrow-column problem.
- **Add a full-width footer:** steals scarce landscape height and separates the message from the interaction it describes.

## Responsive and state contract

- At 844×390, the guide/status centre must align with the scene-frame centre within 1px.
- Its width must be at least 280px, height at least 44px, and horizontal edges contained by the scene frame.
- Brand and audio controls remain in their existing top side rails.
- The portrait stack, desktop docking, loading spinner, error panel, focus states, door ledger, and reduced-motion behavior remain unchanged.
- No DOM, copy, token, dependency, route, persistence, audio, simulation, or Canvas2D change.

## Verification

- Add the 844×390 geometry assertion to the existing real-browser accessibility smoke and observe it fail against the 124px gutter status.
- Change only the compact-landscape guide/status CSS and rerun the focused gate to green.
- Visually inspect 844×390 idle and debug modes plus 320×568, 390×844, 768×1024, 960×540, and 1440×900 regression sizes.
- Run the repository verification and relevant browser, accessibility, visual, performance, and determinism gates without weakening budgets.
