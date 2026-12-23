# Observability and Debugging

Status: implemented
Scope: finding out what the bothy is doing
Related: [Testing strategy](testing-strategy.md), [Runtime boundaries](runtime-boundaries.md)

The hub sends nothing home. There is no analytics and no error reporting.

## In the address bar

| Add | Effect |
|---|---|
| `?q=0`, `?q=1`, `?q=2` | Fixes the starting quality: low, phone, full |
| `?still` | Stops the clock and exposes `window.bothy` |

With `?still`, in the console:

- `bothy.tick(0.05)` moves everything on by that many seconds
- `bothy.enter('roll-n-haggis')` starts the way through a door
- `bothy.room` is the physics, and can be written to
- `bothy.state()` says where he is, what quality is in use and what is held on the graphics card

## When it goes wrong

- If the room cannot be built, the reason is in the console and the visitor sees the links.
- `/__version` says which commit and which game builds are live.
- The `hubFirstFrame` performance mark says when the room was first drawn.
