# haggis-eval

Runs the project's gates, one or all, and writes a JSON report of them with an FNV-1a checksum. One Go program, standard library only. [`docs/testing.md`](../../docs/testing.md) says what the gates are for and what they do not cover.

## Build

```
cd tools/haggis-eval
go build .
```

Produces `./haggis-eval` (or `./haggis-eval.exe` on Windows).

## Subcommands

| Subcommand            | What it runs                                                                |
|-----------------------|-----------------------------------------------------------------------------|
| `docs`                | `node scripts/check-doc-claims.mjs`: every relative link, picture and `#heading` in a Markdown file leads somewhere, every path named in the current docs exists, the gate lists match `slices.json`, and nothing calls a checksum a cryptographic signature. |
| `ts`                  | `pnpm exec tsc --noEmit`, `pnpm exec vitest run`, `pnpm run build` |
| `coverage`            | `pnpm run coverage`: vitest v8 coverage at 100% for everything that decides something. `vite.config.ts` lists the drawing, audio and page files left out, and why. |
| `security`            | `pnpm exec vitest run scripts/deploy-config.test.ts`: what `public/_headers` and `public/_redirects` must say. |
| `browser`             | `node scripts/gate-browser.mjs`: plays the built page in chromium. Every door, keys, taps, the phone warning, coming back, sound and music, less motion, no WebGL, no console errors. |
| `multi-browser`       | The same with `PLAYWRIGHT_BROWSER=firefox`, then `webkit`. Requires `playwright install firefox webkit`. |
| `determinism`         | `pnpm exec vitest run src/bothy/sim.test.ts`: the tests of the room's physics. One plays the same pushes twice and wants everything in the same place. `ts` runs them too; this names them in a report. |
| `perf`                | `node scripts/gate-perf.mjs`: weight of everything sent, time to words and time to first picture (medians of three), against `perf-budgets.json`. |
| `visual [verify\|capture]` | `node scripts/gate-visual.mjs`: the room, the room on a phone and each place behind a door, against `tests/golden/`. `verify` is the default and is what `all` runs; `capture` replaces the pictures after a change that was meant. |
| `a11y`                | `node scripts/gate-a11y.mjs`: the WCAG 2.2 AA criteria this page could fail, by hand through Playwright. No axe-core or pa11y. |
| `soak`                | `node scripts/gate-soak.mjs`: through every door again and again; nothing may be left on the graphics card, and memory may grow by at most 3 MB. |
| `supply-chain`        | `gitleaks detect`: secrets anywhere in the git history. `osv-scanner --recursive .`: known vulnerabilities in `pnpm-lock.yaml` and `go.mod`. |
| `production`          | `node scripts/check-production.mjs`: asks the live site. `ha.ggis.xyz` and its headers, the redirect from `ggis.xyz` with its path and query, all three games' pages and hashed files, no source maps, and `/__version`. Not part of `all`, because the live site can lag behind the branch under review. |
| `verify-report <path>` | Works out a report's checksum again and fails if it differs, or if `overall_status` does not follow from the gates in it. |
| `slice [name\|list]`  | Runs a bundle of gates from `slices.json`: `fast` (docs + ts + perf), `pre-merge` (docs + ts + security + perf + browser + determinism + visual + a11y), `release` (all of them, without the report) or `production`. With no name, or `list`, prints them. `HAGGIS_SLICES_PATH` names another file. |
| `all`                 | Every gate above except `production`, and writes the report. |

Every gate that opens the built page runs `pnpm run build` first, so it never passes on an old one.

## Invocation cwd

`haggis-eval` shells out to `pnpm run …` and `node scripts/…`, which expect the **repo root** as the working directory. Run it as `./tools/haggis-eval/haggis-eval all` from the repo root (the way CI does); running it from inside `tools/haggis-eval/` will fast-fail every script-path gate because `scripts/…` doesn't resolve there.

The runner also reads the root `package.json` `packageManager` field and
prefers that exact `pnpm` executable when it is present on `PATH`. Its directory
is prepended to child gate environments, so nested scripts inherit the same
pinned pnpm instead of accidentally using a newer global shim.

## Exit codes

- `0` — every gate passed.
- `1` — at least one gate failed.
- `2` — invocation error (unknown subcommand, missing argument).

## Reports

`haggis-eval all` writes `target/haggis-eval/all-<utc>.json` containing every gate's structured result plus a `signature` field. Despite its name it is a keyless FNV-1a 64-bit checksum of every other field, not a cryptographic signature. It shows that a report was damaged or edited, unless whoever did it worked the checksum out again.

The Go version is at `internal/fnv/`. The page has its own in `src/engine/fnv.ts`, for saves. Both are tested against the same published reference vectors:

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
