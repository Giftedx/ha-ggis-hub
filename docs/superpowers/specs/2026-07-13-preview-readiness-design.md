# Preview Readiness Design

**Status:** Approved for inline implementation under the user's standing authorization on 2026-07-13.

## Goal

Make every preview-backed quality gate distinguish a slow local Vite startup from a product failure, while retaining fast failure for invalid ports and preview processes that exit before becoming ready.

## Evidence and gap classification

| Claim | Analogous existing path | Classification | Real action |
| --- | --- | --- | --- |
| The product has regressed to a true 188–196ms paint baseline | `perf-budgets.json` records ~44ms Linux CI medians; the current Windows session is heavily loaded and individual samples range from 116–296ms | Not established | Do not change runtime code or budgets |
| Smaller runtime art materially improves first paint | The existing document preloads both painted assets; a controlled 350KB→147KB in-memory substitution improved median FCP only 8ms and made hub-first-frame noisier | Rejected hypothesis | Do not add derivative assets or alter the accepted artwork |
| Preview readiness is resilient under machine load | Six gate runners independently poll for only 8,000ms; paint and determinism each false-failed with empty preview output, then passed unchanged on immediate rerun | Missing shared guard | Add one tested readiness helper and route all six runners through it |

## Chosen direction

Add `scripts/preview-readiness.mjs` as a dependency-free Node helper with a matching declaration file and focused Vitest coverage.

The helper will:

- default to a 20,000ms readiness window;
- accept `HAGGIS_PREVIEW_READY_TIMEOUT_MS` as a bounded integer override from 1,000 through 120,000ms;
- send `HEAD` requests every 200ms and accept any HTTP status below 500 as ready, preserving current behavior;
- include elapsed/timeout and the last observed HTTP or connection failure in its error;
- reject immediately if the supplied Vite child process exits before readiness;
- detach timers, requests, and process listeners after either success or failure so the gate process does not leak handles.

Each existing runner keeps its port variable, build step, smoke command(s), logging prefix, result accounting, and teardown logic. It imports the helper, parses the shared timeout once, logs that window when starting Vite, and calls the helper with the spawned preview process.

## Consumers

The complete consumer set is:

- `scripts/run-a11y-gate.mjs`;
- `scripts/run-browser-smokes.mjs`;
- `scripts/run-determinism-smoke.mjs`;
- `scripts/run-paint-gate.mjs`;
- `scripts/run-soak-gate.mjs`;
- `scripts/run-visual-gate.mjs`.

No product module, browser smoke, haggis-eval command, package dependency, route, persisted record, generated artifact, or production bundle changes.

## Error behavior

- Invalid timeout input fails before the build with `Invalid preview readiness timeout: <value>`.
- A child exit reports its exit code or signal immediately instead of consuming the full readiness window.
- A live child that never serves a usable response reports the configured window and last observed failure.
- A 4xx response still counts as server readiness; the downstream smoke remains responsible for page correctness. A 5xx response is retried until the window expires.

## Verification

- Test valid/default/invalid timeout parsing.
- Test retry from 503 to 204 with a real ephemeral HTTP server.
- Test timeout against a closed ephemeral port.
- Test immediate rejection against a real child process that exits non-zero.
- Add a source-level fan-out assertion that every preview runner imports the shared helper and contains no local `waitForPort` implementation or `8000` readiness literal.
- Run the focused tests red before implementation and green afterward.
- Run `pnpm verify`, coverage, and representative preview-backed gates: accessibility, paint, determinism, visual, Chromium browser smokes, and the soak gate.

## Non-goals

- No retry of entire gates, automatic budget loosening, asset recompression, animation throttling, production timing claim, dependency addition, or visual change.
- No generic process supervisor or broad rewrite of the six orchestrators.
