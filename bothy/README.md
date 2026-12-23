# The bothy, in 3D (first slice)

A playable first slice of a new hub: one room, one haggis, one open door. It is **not deployed**.
The live hub at `ha.ggis.xyz` is still built from the repository root and nothing here changes it.
The decision it is meant to inform is [ADR-0010](../docs/decisions/0010-3d-bothy-first-slice.md).

![The bothy](docs/room.jpg)

## Run it

```bash
npm ci && npm run dev
```

| Command | What it does |
|---|---|
| `npm run build` | Type-check, then build to `dist/` with relative paths, so it runs from any folder |
| `npm test` | The physics: walls, rolling, coming to rest, doors, neeps and the fire |
| `npm run smoke` | Drives the built page in Chromium under the hub's script and style policy (needs Playwright from the root install) |
| `node test/shots.mjs shots wide phone` | Stills of the room; `DPR=2` for sharp ones |

## Where things are

| File | What it owns |
|---|---|
| `src/plan.ts` | The floor plan: walls, doors, furniture. Stonework, physics and tests all read it |
| `src/sim.ts` | Physics, with no rendering in it |
| `src/room.ts`, `outside.ts`, `fire.ts`, `coo.ts` | The set, all built in code when the page opens |
| `src/haggis.ts` | Him, and the crown that is only balanced there |
| `src/doors.ts`, `moor.ts` | The doors, and the real place on the other side of the open one |
| `src/main.ts` | Input, camera, going through the door and coming back |

## How it fits the hub

- **Saves:** it uses the hub's own `ggis_hub_save` and `ggis_hub_settings` through `../src/app`, unchanged.
- **Doors:** on the hub a door is a path (`/wild/`). Anywhere else it is a link to `ha.ggis.xyz`.
- **Coming back:** the door he left by is kept in `sessionStorage` (`ggis_hub_last_door`), so returning to `/` in the same tab puts him back beside it. Only `/wild/` is open, so only that door does this today.
- **No WebGL:** the door buttons still work as plain links.
- **Slow machines:** it lowers its own resolution and drops the firelight shadows if it cannot keep up.

`?q=0`, `?q=1` or `?q=2` fixes the quality level. `?still` stops the clock and hands it to the tests.

## Not done

- Frame rate has not been measured on a real phone or a real graphics card.
- Two doors are shut: Just Five More Minutes and Roll 'n' Haggis.
- Not wired into the root build, CI or deployment.
