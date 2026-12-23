# ADR-0010: A 3D bothy, tried as a separate slice first

Status: proposed (decision-pending)
Date: 2026-12-23
Related: [ADR-0003](0003-whs-integration-strategy.md), [ADR-0005](0005-canvas2d-first-room-renderer.md), [ADR-0006](0006-hub-visual-direction-highland-dawn-bothy.md), [ADR-0008](0008-hub-progress-save.md), [the slice](../../bothy/README.md)

## Context

The shipped room is one painting with a sprite moved over it. The game does not
know what is in the painting, so the haggis can stand in the sky, the painted
padlock is on a door that opens, and the locked door is an empty patch of sky.
Those can be patched one at a time, but the room would still be a picture.

The games behind the doors are being remade in 3D. A flat room would be the
weakest-looking part of the site.

## What is proposed

Replace the Canvas2D room with a real 3D one, still the Highland-dawn bothy of
ADR-0006, still this repository, domain, hosting set-up and saves.

It is built first as a self-contained slice in `bothy/`, with its own
`package.json`. The root build, gates, size budgets and deployment are untouched.

## Dependency rationale

- **three** (runtime, `bothy/` only): shadows, lights, glow and a second scene
  seen through a door are what the slice is for. Hand-rolling them would mean
  writing a renderer instead of a room.
- **@fontsource/young-serif, @fontsource/alegreya-sans** (`bothy/` only):
  self-hosted fonts, as the content policy requires.
- **typescript, vite, @types/\*** (development, `bothy/` only).

## Evidence needed to accept

- The owner plays it beside the current hub and prefers it.
- It holds a steady frame rate on a real mid-range phone and a laptop.

## If accepted

This would supersede ADR-0005. Follow-up work: open the other two doors, move
the build to the root, set new size budgets, decide what the Rust core is for,
and retire the painting, the sprite and the documents that describe them.

## If rejected

Delete `bothy/` and this record's index row. Nothing else depends on it.
