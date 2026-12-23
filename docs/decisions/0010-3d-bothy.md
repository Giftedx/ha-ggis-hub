# ADR-0010: The hub is a 3D bothy

Status: accepted
Date: 2026-12-23
Supersedes: [ADR-0001](0001-rust-wasm-core-typescript-host.md), [ADR-0005](0005-canvas2d-first-room-renderer.md), and the C and WebAssembly Text commitments made under [ADR-0004](0004-language-and-craft-philosophy.md)
Related: [ADR-0003](0003-whs-integration-strategy.md), [ADR-0006](0006-hub-visual-direction-highland-dawn-bothy.md), [ADR-0008](0008-hub-progress-save.md), [DESIGN.md](../../DESIGN.md)

## Context

The first hub was one painting with a sprite moved over it. The game did not know
what was in the painting, so the haggis could stand in the sky, the painted padlock
was on a door that opened, and the locked door was an empty patch of sky. Those
could be patched one at a time, but the room would still be a picture.

The games behind the doors are being remade in 3D, and there is now a third. A flat
room would be the weakest-looking part of the site.

A 3D room was tried first as a separate slice, so it could be judged by playing it.

## Decision

The hub is a real 3D room, drawn with three.js: still the Highland-dawn bothy of
ADR-0006, still this repository, domain, hosting set-up and visitor saves. The haggis
rolls. Behind each open door is a place from that door's game, and going through the
door goes there.

The painting, the sprite, the Canvas2D renderer and the Rust simulation are removed.
Git keeps them.

### Dependencies

- **three** (runtime). Shadows, lights, glow and a second scene seen through a door
  are what the room is for. Hand-rolling them would mean writing a renderer instead
  of a room. It is most of the 193 KB of gzipped script. MIT.
- **@fontsource/young-serif, @fontsource/alegreya-sans** (runtime, font files only).
  Self-hosted, as the content policy requires. SIL Open Font License.
- **@types/three** (development).

### Where the rules live

`src/bothy/sim.ts` moves the haggis and everything he can bump, and
`src/bothy/plan.ts` says where the walls and doors are. Both are plain TypeScript with
no clock, no random numbers and no drawing. The old Rust simulation was a point walking
over a flat map; keeping it would have meant rewriting it as a rolling body and paying
for a second language's build on every visit, for a few hundred lines of arithmetic.

With nothing using it, the owner chose to remove the Rust code. The C hash and the
WebAssembly Text generator went too: they existed to be checked against the Rust ones.
Their gates (`rust`, `rust-cov`, `differential`, `cargo deny`, `cargo machete`) had
nothing left to check.

### What the 100% coverage rule covers now

Files that only draw, play sound or listen to the page are left out of the unit-test
coverage figure. `vite.config.ts` lists them. A Node test could only pretend to run
them. The browser, visual, soak and performance gates run them for real. Everything
that decides something (the physics, the floor plan, saves, settings, the game
registry) is still held to 100%.

### New limits

The page is heavier than the old one, on purpose: about 283 KB sent, against about
41 KB plus the painting before. `perf-budgets.json` holds the new limits. The words
and the links are readable before the room is built.

## Not proven yet

- Frame rate on a real phone and a real laptop. Every measurement so far is on a
  machine with no graphics card. The page lowers its own quality if it runs slowly.
- Firefox and Safari. The gate exists, and has only been run in Chromium.

## Reversal cost

Low until it is deployed: do not merge. After that, roll the deployment back; saves
are the same shape in both versions.
