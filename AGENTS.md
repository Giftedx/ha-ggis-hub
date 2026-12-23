# Agent Instructions for ha.ggis Hub

This file is the fast path for autonomous agents entering the repository. It summarizes the canonical docs; it does not replace them.

## Required reading before edits

1. `README.md`
2. `docs/README.md`
3. `docs/foundation/11-quality-manifesto.md` (covers engineering principles and autopilot rules)
4. `docs/foundation/00-project-charter.md` (covers product vision)
5. `docs/foundation/05-stack-decision-record.md`
6. `docs/foundation/07-quality-gates.md` (covers technical bar and release definition)
7. `docs/foundation/12-craft-commitments.md` (covers dependency policy)
8. Any ADR related to the files you will touch ([ADR index](docs/decisions/README.md))

## Current phase

The hub is a 3D bothy ([ADR-0010](docs/decisions/0010-3d-bothy.md)). `README.md` has the map of the code. Things that are easy to get wrong:

- `src/games/registry.ts` decides which doors are open. The floor plan, the links and the drawing follow it.
- `src/bothy/sim.ts` and `plan.ts` hold the rules, are fully unit-tested, and must not import three.js or read a clock.
- The other files in `src/bothy/` only draw or play. No unit test covers them, so look: `node scripts/shots.mjs <folder>` takes stills, `pnpm gates` plays the page.
- `ggis_hub_settings` and `ggis_hub_save` are in visitors' browsers. Change their shape only with a migration.
- The games are separate repositories. Never read or write their storage.
- `crates/`, `asm/` and `c/` are the first hub's core: tested, not shipped.
- Reports carry a keyless FNV-1a checksum. It is not a cryptographic signature, and `docs:claims` rejects wording that suggests it is.

What changed and when is in [`CHANGELOG.md`](CHANGELOG.md).

## Prime rule

Do not implement from archived plans. `docs/archive/` is provenance only. The historical [foundation plan](docs/plans/2026-05-22-ha-ggis-hub-foundation.md) is also provenance — its actions are done.

`.hermes/` contains external tooling state, not canonical content.

## Architecture default

The accepted direction is:

```text
game registry -> floor plan -> physics -> page -> three.js
```

The physics decide, the drawing shows ([overview](docs/architecture/overview.md)). The mood is set by [ADR-0006](docs/decisions/0006-hub-visual-direction-highland-dawn-bothy.md) and the look by [DESIGN.md](DESIGN.md).

## Agent behavior

- Make routine doc/link/drift fixes autonomously.
- Do not add dependencies without dependency rationale or ADR.
- Do not weaken quality gates to pass.
- Update docs and ADRs when design changes.
- Label planned commands as planned until they actually run.
- Never claim a check passed unless you ran it.
