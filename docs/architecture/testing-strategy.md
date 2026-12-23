# Testing Strategy

Status: current
Scope: what is tested where, and what is not
Related: [Quality gates](../foundation/07-quality-gates.md), [Evaluation strategy](evaluation-strategy.md)

## Unit tests (Vitest, `pnpm test`)

Everything that decides something, at 100% coverage:

- physics: he turns before he goes, stops at walls, comes to rest upright, bumps things, and
  the same input always gives the same room
- floor plan: every door can be reached, and nothing solid blocks one
- game registry, saves and settings, with records written by older versions
- headers, routes, build and deploy scripts

Files that only draw, play sound or listen to the page are left out of the figure and listed in
`vite.config.ts` with the reason.

## Browser gates (Playwright, `pnpm gates`)

These open the built page, under the content policy it ships with.

| Script                     | Checks                                                                                                                                                                        |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/gate-browser.mjs` | Every door, keys, taps, pointing at things, the opening, the phone warning, coming back, music and sound, putting the page away, less motion, no WebGL, the graphics card being taken away, and no errors in the console |
| `scripts/gate-a11y.mjs`    | The WCAG 2.2 AA criteria this page could fail                                                                                                                                 |
| `scripts/gate-visual.mjs`  | The room, the room on a phone and each place, against `tests/golden/`                                                                                                         |
| `scripts/gate-soak.mjs`    | Nothing is left in memory or on the graphics card after many trips                                                                                                            |
| `scripts/gate-perf.mjs`    | Weight, triangles and draw calls in one picture, time to words, time to first picture                                                                                         |

They draw in software, so they give the same answer on any machine. `HAGGIS_ONLY=<words>` runs
only the checks whose names match. `window.bothy` exists for them when the address has `?still`,
and `?still=opening` keeps the opening shot that `?still` leaves out.

The games are not built here. A stand-in page answers at each game's address.

## Not tested by anything

- Frame rate on real phones and laptops. Someone has to hold one.
- Whether it is any fun, or any good to look at.
