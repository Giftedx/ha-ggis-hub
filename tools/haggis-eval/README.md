# haggis-eval

Go orchestrator CLI that wraps the existing project gates and produces an FNV-signed tamper-evident JSON report. Single binary, single source tree, standard library only.

See [kernel design spec §2.7](../../docs/superpowers/specs/2026-05-23-hub-determinism-kernel-design.md) for the design.

## Build

```
cd tools/haggis-eval
go build .
```

Produces `./haggis-eval` (or `./haggis-eval.exe` on Windows).

## Subcommands

| Subcommand            | What it runs                                                                |
|-----------------------|-----------------------------------------------------------------------------|
| `rust`                | `cargo fmt --check`, `cargo clippy -D warnings`, `cargo test --workspace`   |
| `rust-cov`            | `cargo llvm-cov --workspace --fail-under-lines 100 --fail-under-functions 100` (hub-wasm included). Requires `llvm-tools-preview` rustup component and `cargo-llvm-cov` binary. |
| `docs`                | `node scripts/check-doc-claims.mjs` — documentation/report claim drift scanner; rejects cryptographic-signing overclaims and generic signed-report wording unless it is FNV/tamper-evident qualified or explicitly negated. |
| `ts`                  | `pnpm tsc --noEmit`, `pnpm vitest run`, `pnpm run build`                    |
| `coverage`            | `pnpm run coverage`: vitest v8 coverage at 100% for everything that decides something. `vite.config.ts` lists the drawing, audio and page files left out, and why. |
| `security`            | `pnpm vitest run scripts/deploy-config.test.ts` — public/_headers + _redirects assertions |
| `browser`             | `node scripts/gate-browser.mjs`: plays the built page in chromium. Every door, keys, taps, the phone warning, coming back, sound and music, less motion, no WebGL, no console errors. |
| `multi-browser`       | The same with `PLAYWRIGHT_BROWSER=firefox`, then `webkit`. Requires `playwright install firefox webkit`. |
| `determinism`         | `vitest run src/bothy/sim.test.ts`: the same pushes always leave the room the same way. The Rust core's replay tests run under `rust`. |
| `perf`                | `node scripts/gate-perf.mjs`: weight of everything sent, time to words and time to first picture (medians of three), against `perf-budgets.json`. |
| `differential rng`    | `cargo test -p hub-hardlang --test differential_rng -- --include-ignored`   |
| `differential hash`   | `cargo test -p hub-hardlang --test differential_hash`                       |
| `visual [verify\|capture]` | `node scripts/gate-visual.mjs`: the room, the room on a phone and each place behind a door, against `tests/golden/`. `verify` is the default and is what `all` runs; `capture` replaces the pictures after a change that was meant. |
| `a11y`                | `node scripts/gate-a11y.mjs`: the WCAG 2.2 AA criteria this page could fail, by hand through Playwright. No axe-core or pa11y. |
| `soak`                | `node scripts/gate-soak.mjs`: through every door again and again; nothing may be left on the graphics card, and memory may grow by at most 3 MB. |
| `supply-chain`        | `cargo deny check` — license compliance (allow list: MIT/Apache-2.0/BSD/ISC/Zlib/Unicode-3.0), RustSec advisory DB, duplicate version detection, source policy. Config: `deny.toml`. `cargo machete` — unused dependency detection. `gitleaks detect` — git history scan for secrets. `osv-scanner --recursive .` — cross-ecosystem CVE scan across Cargo.lock + pnpm-lock.yaml + go.mod; exceptions documented in `osv-scanner.toml`. |
| `production`          | `node scripts/check-production.mjs` — opt-in live probe for `ha.ggis.xyz`, `ggis.xyz` redirect preserving path/query, required production headers/CSP, immutable hashed hub + `/wild/` + `/just-five-more-minutes/` assets, source-map absence, all three mounted game routes, and `/__version` build provenance. Not part of `all` because production can temporarily lag the branch under review. |
| `verify-report <path>` | Recomputes the FNV-1a signature for a `haggis-eval` JSON report payload and fails on tamper/mismatch. Reads the current numeric `signature` field shape. |
| `slice [name\|list]`  | Runs a named gate-set bundle from `tools/haggis-eval/slices.json`. Bundled bundles: `fast` (docs + ts + perf), `pre-merge` (docs + ts + security + perf + browser + determinism + visual + a11y), `release` (== `all` minus the FNV-signed report write), `production` (opt-in live deployment probe). With no name (or `list`), prints the available bundles. Override the config path via `HAGGIS_SLICES_PATH`. |
| `all`                 | Every release/CI gate above except the opt-in live `production` probe, plus an FNV-signed tamper-evident JSON report                           |

Every gate that opens the built page runs `pnpm run build` first, so it never passes on an old one.

## Invocation cwd

`haggis-eval` shells out to `pnpm run …`, `node scripts/…`, and `cargo …`, all of which expect the **repo root** as the working directory. Run it as `./tools/haggis-eval/haggis-eval all` from the repo root (the way CI does); running it from inside `tools/haggis-eval/` will fast-fail every script-path gate because `scripts/…` doesn't resolve there.

The runner also reads the root `package.json` `packageManager` field and
prefers that exact `pnpm` executable when it is present on `PATH`. Its directory
is prepended to child gate environments, so nested scripts inherit the same
pinned pnpm instead of accidentally using a newer global shim.

## Exit codes

- `0` — every gate passed.
- `1` — at least one gate failed.
- `2` — invocation error (unknown subcommand, missing argument).
- `78` (`EX_CONFIG`) — reserved for configuration errors; no current subcommand intentionally returns this for a stubbed gate.

## Reports

`haggis-eval all` writes `target/haggis-eval/all-<utc>.json` containing every gate's structured result plus a `signature` field. That field is a keyless, non-cryptographic FNV-1a 64-bit checksum of the report payload (every field except the signature itself), not a cryptographic signature. Re-hashing the same payload reproduces the checksum; a divergent checksum means the report bytes changed after writing unless someone deliberately recomputed it.

The Go FNV-1a implementation at `internal/fnv/` is one of four implementations — three (Rust `crates/hub-core/src/hash.rs`, C `c/fnv1a.c`, Go) in the differential trio diff-tested against each other, plus a vector-checked TypeScript writer (`src/engine/fnv.ts`). All four agree byte-for-byte on the same four published reference vectors:

| input                  | digest                  |
|------------------------|-------------------------|
| `""`                   | `0xcbf29ce484222325`    |
| `"a"`                  | `0xaf63dc4c8601ec8c`    |
| `"foobar"`             | `0x85944171f73967e8`    |
| `"chongo was here!\n"` | `0x46810940eff5f915`    |

## Tests

```
cd tools/haggis-eval
go test ./...
gofmt -l .
go vet ./...
go build .
./haggis-eval verify-report ../../target/haggis-eval/all-<utc>.json
```

Run the verifier from the repo root as `./tools/haggis-eval/haggis-eval verify-report target/haggis-eval/all-<utc>.json` (or `haggis-eval.exe` on Windows) when checking an emitted report.
