# Observability and Debugging

Status: implemented (dev-mode overlay shipped 2026-05-24; production posture always-on)
Scope: diagnostics needed to keep the hub debuggable without polluting production
Related: [Testing strategy](testing-strategy.md), [Runtime boundaries](runtime-boundaries.md)

## Principle

A premium interactive app needs observability even if it has no backend.

## Development diagnostics

Dev-mode overlay: append `?debug` (or `?debug=1`) to any URL. The overlay (`src/debug/overlay.ts`) attaches a `<pre class="debug-overlay">` panel fixed to the top-right of the viewport. Updated every RAF frame. Pointer-events off so it never blocks interaction or door-tap.

Fields:

| Field                          | Source                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------- |
| FPS (30-frame rolling average) | `createFpsTracker` from `src/debug/overlay.ts`                                  |
| Frame time (ms)                | Current `delta` in the RAF loop                                                 |
| Tick                           | `stepState.tick`                                                                |
| Player X, Y (world coords)     | `room.lastSnapshot().playerX/Y`                                                 |
| Active door interaction        | `snapshot.interactionKind` + `snapshot.doors[snapshot.interactionDoorIndex].id` |
| WASM init time (ms)            | `performance.now()` delta around `initializeHubBoundaryV2`                      |

The overlay is only activated when `?debug` is present in the URL. On ordinary production loads the conditional branch is never entered. Its statically imported implementation remains in the index bundle, where the two-pass Terser build minifier compresses it with the rest of the host. A measured dynamic-import experiment was rejected: it saved only 179 critical-path bytes after minification while increasing total JavaScript by 644 bytes and adding a debug-only request.

## Production diagnostics

Production avoids noisy logs. User-facing failures show a clean recovery card with registry-driven playable links and a reload action, so canonical destinations remain reachable even when the bothy fails to load.

Wired in `src/main.ts`:

- WASM initialization failure → the shell enters `data-state="error"`, exposes playable registry links, and offers `Reload the bothy`
- App-model failure before ordinary shell construction → `createStandaloneErrorShell()` mounts the same recovery actions instead of leaving a blank root
- Renderer failure (null Canvas2D context) → `createCanvasRoomRenderer` throws `'Canvas2D context is unavailable'`, caught by the same try/catch
- Console error output in development for the caught exception (the stack trace is present; the status fallback is what the visitor sees)

Optional later:

- Privacy-conscious error reporting
- Build version/hash display in diagnostics panel
- Local export of debug snapshot/replay

## Debug invariants

Debug tools must not become required for normal play. A real visitor should understand the first slice without opening devtools.
