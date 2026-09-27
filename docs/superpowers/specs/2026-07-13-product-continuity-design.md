# Hub Product Continuity Design

**Status:** Approved for inline implementation by the user's “ok go” on 2026-07-13, following the ranked product audit.

## Goal

Close the hub's remaining discover-enter-recover gap without adding routes, dependencies, a generic catalogue screen, or visual clutter.

## Evidence

- The canonical direct-play ledger exists, but wide layouts position it offscreen until a link receives keyboard focus. A mouse visitor has no visible way to discover it.
- Runtime failure copy says “try the corner link,” although that link was removed.
- The visible error card contains instructions but no destination or retry action, contradicting the runtime-boundary contract that direct links survive WASM or renderer failure.
- A failure while constructing the app model returns before any shell is mounted, leaving the root blank.
- CI uses Node 22 while the repository has no local Node-version file; ambient Node versions have already drifted outside the declared engine range.
- The architecture index and workflow comments contain stale shipped-state and smoke-count claims that the current docs-claim gate does not catch.

## Considered approaches

### A. Repair only the failure card

Smallest patch, but it leaves normal desktop discovery hidden and preserves the mismatch between the charter's direct path and the visible product.

### B. Reuse the registry for discovery and recovery — selected

Add one restrained native “Doors” control that reveals the existing canonical ledger on wide layouts. Keep the portrait ledger permanently visible. Build recovery links from the same registry and add a native reload action. This closes both paths without changing the room, routes, or information architecture.

### C. Add a catalogue modal or landing-page card grid

Most discoverable, but it competes with the playable bothy, duplicates the room's purpose, adds focus-trap complexity, and reads like a generic portal. Rejected.

## Interaction design

- A 44px native `button` labelled “Doors” sits in the lower-right utility rail on wide and compact-landscape layouts.
- The button exposes `aria-controls` and truthful `aria-expanded` state.
- Activating it reveals or closes the existing registry-driven ledger. Keyboard focus entering the ledger also keeps it visible.
- `Escape` from the open ledger closes it and returns focus to the Doors control.
- Portrait layouts retain the always-visible ledger and omit the redundant disclosure button.
- No door card, route, registry entry, status copy, or Canvas2D composition changes.

## Recovery design

- The hidden help remains the canvas description during normal operation.
- In the error state it becomes a recovery card titled “The bothy wouldnae light.”
- The card explains that the visitor can still choose a playable door, renders only playable registry destinations as links, and provides “Reload the bothy.”
- Recovery markup and its stylesheet live in a failure-only module so the normal scene does not pay their parse or style cost. Reload is injected into its action binder for deterministic unit testing; production defaults to `window.location.reload()`.
- The semantic status says “the bothy wouldnae load — choose a door below or reload,” with no reference to deleted UI.
- If app-model construction fails before the normal shell exists, a standalone error shell reuses the same recovery card rather than leaving a blank document.

## Toolchain and truth surfaces

- Add `.node-version` containing major version `22`, matching CI's `actions/setup-node` value while leaving `package.json`'s supported engine range unchanged.
- Extend package-metadata tests to pin `.node-version`, CI, and the package-manager contract together.
- Mark progress persistence as shipped in the architecture index.
- Remove duplicated numeric browser/a11y counts from workflow comments; executable runners and canonical quality docs remain the count sources.
- Add the architecture index to docs-claim inputs and pin its current progress-save wording with a regression test.

## Performance architecture

- Keep the existing byte ceilings unchanged.
- Load debug-overlay code only for the existing `?debug` mode.
- Keep the painted Wee Chieftain sprite as the primary path. If that image is unavailable, paint a tiny immediate silhouette and asynchronously load the full procedural mascot drawer; subsequent animation frames use the complete fallback.
- Treat these splits as honest capability boundaries, not accounting tricks: normal rendering, failure recovery, debug diagnostics, and art failure each retain their behavior while no longer sharing one eager entry chunk.

## Testing

- Unit tests first for disclosure state, Escape/focus recovery, registry-derived recovery links, reload injection, truthful error copy, and standalone bootstrap fallback.
- Browser accessibility smoke verifies the visible Doors control, expanded ledger geometry, focus order, Escape behavior, and recovery actions under a forced startup failure.
- Package/docs tests verify Node pin and shipped-state wording.
- Close with focused tests, typecheck, formatting, `pnpm verify` or equivalent direct component gates if the ambient pnpm shim remains unusable, Chromium/Firefox/WebKit smokes, accessibility, visual, performance, production probe, and `git diff --check`.

## Non-goals

- No modal, router, telemetry, intent prefetch, service worker, account, achievement, simulation refactor, or game-repository navigation change in this slice.
- No dependency, save schema, WASM, simulation, mounted-route, or game-art change.
