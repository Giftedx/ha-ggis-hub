# Decisions

Each file here records one decision: what was chosen, what else was considered, and why. They are
history. They are not rewritten when things change, so they name code that is gone. What is true now
is in [the other documents](../README.md).

| ADR | Decision | Status |
|---|---|---|
| [0001](0001-rust-wasm-core-typescript-host.md) | A Rust core, a TypeScript page, a renderer that can be swapped | Superseded by 0010 |
| [0002](0002-renderer-evaluation-plan.md) | How to choose the renderer | Superseded by 0005 |
| [0003](0003-whs-integration-strategy.md) | The games are served from this site, at their own paths | Accepted |
| [0004](0004-language-and-craft-philosophy.md) | Which languages, and that harder technology must earn its keep | Languages superseded by 0010 |
| [0005](0005-canvas2d-first-room-renderer.md) | Canvas2D for the first room | Superseded by 0010 |
| [0006](0006-hub-visual-direction-highland-dawn-bothy.md) | A Highland bothy at dawn, with its own look | Accepted for the mood; details in `DESIGN.md` |
| [0007](0007-hub-settings-persistence.md) | Settings are kept in the browser, with a version and a checksum | Accepted |
| [0008](0008-hub-progress-save.md) | So are visits, knocks and doors, in the same envelope | Accepted |
| [0009](0009-chap-knock-sfx.md) | Music only when asked for; sounds on until turned off | Accepted |
| [0010](0010-3d-bothy.md) | The hub is a 3D room, in TypeScript and three.js | Accepted |
| [0011](0011-bothy-book.md) | A book in the room keeps what has been done there; a later version's save is never written over | Accepted |
| [0012](0012-software-display.md) | Show completed frames on SwiftShader | Accepted |

## Adding one

[The project](../project.md#decisions) says when one is needed. Copy [the template](adr-template.md)
to `NNNN-short-title.md` with the next number, and add a row above. If it replaces an older one, change
that one's status to `superseded` and add a `Superseded by:` line at its top.
