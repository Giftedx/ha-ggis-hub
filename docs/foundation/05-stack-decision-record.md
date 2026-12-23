# 05 Stack Decision Record

Status: canonical decision
Scope: what the hub is built with
Related: [ADR-0010](../decisions/0010-3d-bothy.md), [ADR-0001](../decisions/0001-rust-wasm-core-typescript-host.md), [Quality gates](07-quality-gates.md)

## Decision

```text
TypeScript + Vite + three.js, as a static site on Cloudflare Pages
```

- Language: TypeScript, strict
- Drawing: three.js on WebGL2 ([ADR-0010](../decisions/0010-3d-bothy.md))
- Physics, input, sound, saves, shapes and textures: written here
- Package manager: pnpm
- Tests: Vitest, and Playwright driving the built page

## Why

The hub is a room you play in. It needs real light, depth and places behind the doors. three.js
does that and nothing else: it brings no scene format, no editor, no loop and no opinion about
where the rules live. A game engine would bring all of those for one room.

## Why not Rust any more

The first hub ran its rules in Rust, compiled to WebAssembly, to be sure they were exact and
repeatable. The new rules are too, in `src/bothy/sim.ts`, and are tested for it. Keeping them in
the same language as the drawing means one build and one thing to debug. The Rust code was
removed with the rest of the first hub.

## Why not WebGPU

Not every visitor has it, and nothing in the room needs it.

## Cost of changing our minds

The physics and the floor plan do not know what draws them. The drawing is most of the code and
would be rewritten.
