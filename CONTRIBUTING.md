# Contributing

Status: canonical contributor guide

The hub is a 3D bothy with a game behind every door. Keep the code, the documents and the gates in step. The bar is "perfect at the current stage, or actively being made perfect."

## Before starting

Read:

- `README.md`
- `docs/README.md`
- `docs/foundation/11-quality-manifesto.md` (covers engineering principles and autopilot rules)
- `docs/foundation/00-project-charter.md` (covers product vision)
- `docs/foundation/05-stack-decision-record.md`
- `docs/foundation/07-quality-gates.md` (covers technical bar and release definition)
- `docs/foundation/12-craft-commitments.md` (covers dependency policy)

If you are an autonomous agent, also read [`AGENTS.md`](AGENTS.md).

## Current contribution types

Allowed with a written plan and matching verification:

- documentation corrections
- architecture research
- ADR drafts
- implementation plans
- quality-gate design and new gate subcommands in `tools/haggis-eval`
- changes to the page and the room, against `DESIGN.md`
- opening, shutting or adding a door in `src/games/registry.ts`
- Rust core and WASM boundary changes
- dependency additions that satisfy the dependency policy and are documented

Not allowed without a specific plan/ADR where appropriate:

- alternate app scaffold or scaffold reset
- dependency installation outside the policy
- renderer replacement (would supersede ADR-0010)
- deployment-pipeline change (would supersede the Cloudflare Pages spec)
- weakening any CI gate
- public route changes

## Documentation standard

Every new Markdown doc should state:

- status
- scope
- related docs
- whether examples are current or planned

## Decision standard

Use an ADR for decisions that affect:

- runtime architecture
- renderer choice
- deployment pipeline
- dependency strategy
- public route shape
- testing/security gates

## Verification for docs-only changes

Minimum:

- local Markdown links resolve
- docs do not claim missing files exist
- archived material is clearly marked superseded

The gates are listed in `docs/foundation/07-quality-gates.md`. Before opening a pull request run `pnpm verify` and `pnpm gates`, and look at the page. `./tools/haggis-eval/haggis-eval all` runs everything.
