# 07 Quality Gates

Status: canonical foundation policy
Scope: what must pass before a change is merged or released, and what a release is
Related: [Quality manifesto](11-quality-manifesto.md), [Craft commitments](12-craft-commitments.md), [Testing strategy](../architecture/testing-strategy.md), [Deployment runbook](../DEPLOYMENT.md)

## Before a pull request

```bash
pnpm install --frozen-lockfile
pnpm verify   # docs:claims → tsc → eslint → prettier --check → vitest → vite build → verify-dist
pnpm gates    # browser → a11y → visual → soak → perf, on the built page
```

`.github/workflows/ci.yml` runs `pnpm verify` on every pull request.

`docs:claims` rejects any wording that makes the FNV checksum on a report sound like
cryptographic signing. `verify-dist` rejects a build with source maps, missing parts or no
`/__version`.

The pre-merge slice runs `docs`, `ts`, `security`, `perf`, `browser`, `determinism`, `visual`, `a11y`.

## Before a release

`haggis-eval all` runs everything, and writes an FNV-signed tamper-evident JSON report. Its
[README](../../tools/haggis-eval/README.md) lists each gate and what it runs. On top of the
above it adds coverage, Firefox and WebKit, the soak, and the supply-chain scans.

After a deploy:

```bash
pnpm run production:check   # the live site: pages, games, headers, caching, /__version
```

It is not part of the others, because the live site can be behind the branch under review.

## The bar

- Rules are kept apart from drawing and are tested. Coverage of them is 100%, enforced.
- What can only run in a browser is run in a browser.
- What a visitor sees is looked at by a person. The visual gate only says that it has changed.
- Anything the room offers is also a plain link.
- The page works without WebGL, and its links work without JavaScript.
- No secrets, no third-party origins, no public source maps, a strict content policy.
- Dependencies are justified in writing.
- Documents match what is in the repository. A command that does not exist yet is marked as
  planned.
- Programmer art may be used while working. It may not be released.

## Limits

`perf-budgets.json` holds the numbers, enforced by `scripts/gate-perf.mjs`:

- sent for the first visit: 295 KB in all, of which script 215 KB (gzipped)
- one picture at the best quality: 580,000 triangles in 300 calls
- words readable within 1 second, on a machine with no graphics card

The second hub is heavier than the first, whose limit was 180 KB of script.
[ADR-0010](../decisions/0010-3d-bothy.md) says why.

Goals no gate can check, because the gates draw in software: 60 frames a second on a laptop,
at least 30 on a mid-range phone.

## What blocks a release

- a failing gate, a type error or a lint warning
- a high or critical vulnerability, or an unreviewed licence
- missing or weaker security headers
- an error in the browser console
- memory that keeps growing
- a door that opens on nothing
- documents that contradict what ships

## No weakening

A gate may not be loosened to make a change look finished. If a gate is wrong, change this policy
and say why, with evidence.

## First public release requirements

Met by the first hub, and still required:

- `ha.ggis.xyz` loads the hub, and `ggis.xyz` redirects to it
- the joke in the name can be seen
- the hub can be played, and every game can also be reached by a link
- there is a way in without motion and without the room
- headers, source-map policy, saves and routes are documented and tested

## Rolling back

Every deploy is kept by the host and can be put back in seconds. See
[the runbook](../DEPLOYMENT.md#rollback-procedure).
