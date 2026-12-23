# Architecture Overview

Status: implemented
Scope: top-level system model
Related: [ADR-0010](../decisions/0010-3d-bothy.md), [Stack decision record](../foundation/05-stack-decision-record.md), [Runtime boundaries](runtime-boundaries.md)

## System shape

```mermaid
flowchart LR
  registry["Game registry<br/>src/games/registry.ts"] --> plan["Floor plan<br/>src/bothy/plan.ts"]
  plan --> sim["Physics<br/>src/bothy/sim.ts"]
  input["Keys, taps, links"] --> main["The page<br/>src/main.ts"]
  main -->|where he wants to go| sim
  sim -->|where everything is| main
  main --> draw["Room, cast and doors<br/>src/bothy/ with three.js"]
  main --> store["Saves and settings<br/>src/app/"]
  main -->|through a door| games["/wild/<br/>/just-five-more-minutes/<br/>/roll/"]
```

It is a static site. There is no server, and nothing is sent anywhere.

## Who owns what

- The registry says which games there are, where they live and what they need.
- The plan says where walls, doors and solid things are. The drawing and the physics both
  read it, so what looks solid is solid.
- The physics say where everything is. They do no drawing and read no clock.
- The drawing shows what the physics decided, and decides nothing.
- `src/app/` reads and writes the visitor's browser storage. Nothing else does.
- `public/` holds headers, caching and routes for the host.

## Layout

```text
src/
  main.ts          the page
  bothy/           the room, the cast, the doors and the places behind them
  app/             settings and visit history
  games/           the game registry
  engine/fnv.ts    the checksum on saved records
scripts/           gates, pictures, build and deploy checks
tests/golden/      what the bothy should look like
public/            headers, routes, icons, music
crates/ asm/ c/    the first hub's Rust core and its C and WAT companions: tested, not shipped
tools/haggis-eval/ one command that runs every check
```
