# Agent instructions for ha.ggis Hub

The short way in. It points at the documents; it does not replace them.

## Read first

1. [`README.md`](README.md): what it is, a map of the code, how to run and check it
2. [`docs/project.md`](docs/project.md): the rules, and what a new dependency has to answer
3. [`docs/architecture.md`](docs/architecture.md): how the parts fit, saves, doors, debugging
4. For how it looks or sounds, [`DESIGN.md`](DESIGN.md). For checks, [`docs/testing.md`](docs/testing.md).
   For a deploy, [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)

The [decisions](docs/decisions/README.md) say why. The older ones describe code that is gone, so do
not build from them. What changed and when is in [`CHANGELOG.md`](CHANGELOG.md).

## Easy to get wrong

- `src/games/registry.ts` decides which doors are open. The floor plan, the links and the drawing
  follow it.
- `src/bothy/sim.ts`, `plan.ts`, `view.ts`, `steer.ts`, `dog.ts` and `bursts.ts` hold the rules,
  are fully unit-tested, and must not import three.js or read a clock.
- The other files in `src/bothy/` only draw or play. Only the timing of `night.ts` has a unit test, so
  look: `node scripts/shots.mjs <folder>` takes stills, `pnpm gates` plays the page.
- `ggis_hub_settings`, `ggis_hub_save` and `ggis_hub_book` are in visitors' browsers. Change their shape only with a
  migration.
- The games are separate repositories. Never read or write their storage.
- Saves and reports carry a keyless FNV-1a checksum. It is not a cryptographic signature, and
  `docs:claims` rejects wording that says it is.
- `docs:claims` also rejects a link, a heading or a path in the documents that leads nowhere.

## How to work

- Fix wrong documents, dead links and small drift without asking.
- Do not add a dependency without answering the questions in
  [`docs/project.md`](docs/project.md#dependencies).
- Do not weaken a gate to pass it.
- Change the documents in the same commit as the thing they describe. Write an ADR when
  [`docs/project.md`](docs/project.md#decisions) asks for one.
- Never say a check passed unless you ran it.
