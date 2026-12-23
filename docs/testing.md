# Testing

| Command | What it answers | Takes |
|---|---|---|
| `pnpm verify` | Do the documents, types, lint, format, unit tests and build hold? | Seconds |
| `pnpm gates` | Can the built page be played, read, reached and trusted? | Minutes |
| `pnpm run coverage` | Is everything that decides something tested? | Seconds |
| `haggis-eval all` | All of it, with Firefox, WebKit and the security scans | Longest |
| `pnpm run production:check` | Is the live site all there? | Seconds |

CI runs the first and the fourth on every pull request and on `main`. To play only some of a gate's
checks, name them: `HAGGIS_ONLY=music node scripts/gate-browser.mjs`.

## Gates

[`tools/haggis-eval`](../tools/haggis-eval/README.md) lists them all. The browser ones are Playwright
scripts, `scripts/gate-*.mjs`, that build the page and serve it under the headers it ships with. The
limits on weight and time are in `perf-budgets.json`, and the approved pictures in `tests/golden/`.

The pre-merge slice runs `docs`, `ts`, `security`, `perf`, `browser`, `determinism`, `visual`, `a11y`.

## Where a test goes

- **A rule** (physics, floor plan, saves, settings, the registry, what day it is) gets a unit test
  beside it. These files are held to 100% coverage.
- **Drawing and sound** get none. A Node test could only pretend to run them. `vite.config.ts` lists
  these files, and the browser gates run them for real. A new file is held to 100% unless it is added
  to that list, so add it only if it decides nothing.
- **Something a visitor does** goes in `scripts/gate-browser.mjs`.
- **A script** gets a test beside it in `scripts/`.

A test that goes through samples says which one failed.

## Looking at a change

No test can say that the room looks right. After a change to how it looks or feels, open it and roll
about, on a phone-sized window too. `node scripts/shots.mjs <folder>` takes stills of the room and of
going through each door. If the pictures were meant to change, run `pnpm run visual:capture`, look at
each one, and commit them.

## What nothing here proves

- **How fast it is on your machine.** The gates draw in software. They notice a page that got much
  heavier, and say nothing about frame rate on a phone.
- **That it sounds right.** They check that sounds are made when they should be, and not when they
  should not.
- **That it is accessible.** The `a11y` gate checks the rules this page could break. It is not a
  person with a screen reader.
- **That the games work.** `node scripts/verify-dist.mjs --with-games` checks that each is there. Each
  has its own tests.

## When one fails

Fix the page. If the check itself is wrong, change it in its own commit and say why. Do not raise a
limit, retake a picture or skip a check to get a change through, and do not say one passed unless you
ran it.

A failing gate stops a release. So does a door that opens on nothing, a header lost from
`public/_headers`, a source map in `dist/`, a secret in the history, or a save that an older version
wrote and this one cannot read.
