# Packaging Credibility Design

## Problem

The production build and supply-chain gates pass, but their output still looks unfinished:

- `wasm-pack` reports that `hub-wasm` has no package description and cannot find its MIT licence file;
- `pnpm install --frozen-lockfile` reports that Sharp's lifecycle script was blocked without recording whether that was intentional; and
- `cargo deny check` warns that several licences allowed by the project's broad policy are not present in the current Rust graph.

These are not runtime failures, but warning fatigue is a real defect. A clean release log should make a new warning actionable instead of teaching maintainers to ignore the terminal.

## Structural scan

| Claim | Existing path | Classification | Action |
| --- | --- | --- | --- |
| WASM package metadata is incomplete | Root MIT `LICENSE`, workspace repository/licence metadata, npm package description | Missing metadata | Add a crate description and a guarded byte-identical crate licence where wasm-pack expects it |
| Sharp's blocked install script is ambiguous | Sharp is already exercised by raster and visual-hash tests; pnpm 10 supports explicit ignored-build policy | Missing guard | Record Sharp in `pnpm.ignoredBuiltDependencies`; do not approve lifecycle execution |
| Cargo's allowlist warnings indicate failed licence checks | `deny.toml` intentionally mirrors the broader policy in `docs/foundation/12-craft-commitments.md` | Already satisfied; configuration noise | Declare unused approved licences acceptable; retain all workspace and third-party licence, advisory, source, and duplicate checks |
| A third minifier pass would create useful budget room | Two conservative Terser passes already ship | Already satisfied | Reject: measured saving is 59 bytes (70,248 to 70,189 index bytes) |

## Chosen design

Keep this as a configuration and truth-surface pass. `hub-wasm` will use a specific `description`, inherit the workspace SPDX `MIT` expression, and set `publish = false`. Because wasm-pack 0.14 only recognises licence text beside the crate, `crates/hub-wasm/LICENSE` will carry the MIT text with a byte-for-byte regression guard against the root `LICENSE`; the duplicate is package material, not an independent truth surface. `package.json` will explicitly deny Sharp's build script through pnpm's supported `ignoredBuiltDependencies` field. Cargo Deny will keep its plain `cargo deny check` invocation: `deny.toml` will declare `unused-allowed-license = "allow"` because the allowlist intentionally describes policy beyond the current graph. Workspace and third-party crates remain checked.

No runtime, route, data-flow, renderer, dependency version, asset, or budget changes are in scope.

## Failure handling and proof

Manifest tests will fail first unless the pnpm lifecycle policy, WASM description, and canonical licence path are present. Focused command proof must then show:

- frozen pnpm install completes without the ignored-build warning;
- `wasm-pack` completes without optional-field or missing-licence warnings;
- generated npm metadata resolves the description and SPDX `MIT` expression;
- Cargo Deny completes without warnings while still running its full workspace and third-party checks; and
- Sharp-backed raster tests continue to pass with lifecycle execution blocked.

The closeout remains the existing `pnpm verify`, Go tests for `haggis-eval`, supply-chain gate, formatting/drift checks, and repository hygiene checks. Budgets are not loosened.

## Rejected approaches

- Removing unused licences from `deny.toml` would make the Rust graph and the documented project policy disagree.
- Approving Sharp's lifecycle script would execute more third-party code without a functional need.
- An unguarded crate-local `LICENSE` copy would create a second truth surface; exact-content testing makes the package copy fail on drift.
- Suppressing Cargo Deny lints on the command line would hide policy intent from the owning configuration.
- Adopting Terser pass 3 would add build work for a measured 59-byte saving.
