# Runtime Error Boundary Design

**Status:** Approved under the owner's standing instruction to continue autonomously after the 2026-07-13 product-continuity pass.

## Goal

Turn unexpected post-boot JavaScript exceptions and unhandled promise rejections into the same truthful, navigable recovery state already used for bootstrap failures, while releasing every live room and audio resource.

## Evidence

- `docs/architecture/runtime-boundaries.md` promises an error boundary for unexpected runtime exceptions.
- `docs/foundation/12-craft-commitments.md` names window-level `error` and `unhandledrejection` handling as part of the hand-rolled fallback primitive.
- `src/main.ts` catches model construction and module launch failures, but no listener covers errors after `host.launch()` resolves.
- The bothy instance, music controller, SFX controller, and knock player already expose cleanup methods; `main.ts` currently discards three of those controller handles.
- The browser accessibility smoke aborts WASM during boot but never proves recovery after a successful first frame.

## Considered approaches

### A. Catch only the animation-frame callback

Small, but incomplete. It misses event-handler exceptions, audio failures, dynamically imported module failures, and unhandled promises.

### B. Add global listeners that only reveal the recovery card

Visually correct but operationally false. The RAF loop, WASM handle, pointer listeners, keyboard listeners, audio listeners, and an open AudioContext could remain alive behind the card.

### C. One-shot application boundary with joined teardown — selected

Install dependency-free window listeners for `error` and `unhandledrejection`. The first fatal signal prevents the browser's default duplicate reporting, hands the original reason to one idempotent recovery function, and ignores later cascade noise. Recovery logs the initiating reason, removes the boundary, settles every existing cleanup path, and then mounts the existing recovery actions.

## Boundary contract

`src/app/runtime-error-boundary.ts` exports:

```ts
export interface RuntimeErrorBoundary {
  destroy(): void;
}

export function installRuntimeErrorBoundary(
  target: Window,
  onFailure: (reason: unknown) => void
): RuntimeErrorBoundary;
```

Behavior:

- Listen for `error` and `unhandledrejection` without a framework or dependency.
- The first event wins. Call `preventDefault()`, derive its reason, and invoke `onFailure` once.
- Use `ErrorEvent.error` when present; otherwise construct an `Error` from the event message.
- Forward `PromiseRejectionEvent.reason` unchanged.
- `destroy()` removes both listeners. It is safe before or after a failure.
- The boundary owns event normalization and once-only delivery. It does not own DOM, lifecycle, logging, retry, or telemetry.

## Application recovery

`src/main.ts` retains the music, SFX, knock-player, and lifecycle-host handles. One memoized `recover(error)` promise serves both the existing launch catch and the runtime boundary.

Recovery order:

1. Log the initiating error.
2. Remove the window boundary so recovery failures cannot recurse.
3. Settle all four cleanup paths, continuing even if one cleanup rejects.
4. Dynamically load the existing recovery module, attach registry-derived links and reload, then set the shell to `error`.
5. If recovery UI loading itself fails, replace the root with the existing plain-language reload fallback and log that secondary error.

Model-construction failure remains on the standalone shell path because no controllers or host exist yet.

## Accessibility

When recovery actions attach, the fallback container gains `role="alert"`. This announces a failure that occurs after the visitor is already interacting without stealing keyboard focus or introducing a modal/focus trap. The card keeps its labelled heading, canonical links, native reload button, contrast, and 44px targets.

## Browser proof

Extend the existing recovery accessibility check without changing its published count:

- Open a healthy page and wait for the real room hook.
- Schedule a real post-boot exception in the page.
- Require the recovery card, `role="alert"`, both playable routes, reload, no uncaught Playwright `pageerror`, and removal of the room hook proving lifecycle teardown.
- Keep the existing aborted-WASM boot-failure case.
- Report one combined check: boot-time and post-boot failures both recover truthfully.

## Performance and scope constraints

- Keep the 71,000-byte entry budget, 48,000-byte WASM budget, and 200,000-byte total budget unchanged.
- Add no dependency, route, save field, telemetry, retry loop, modal, toast, or visual treatment.
- Do not change simulation, renderer composition, mounted games, registry data, or persistence semantics.
- If the boundary exceeds the remaining entry headroom, simplify the implementation or move unrelated mode-only code out of the entry; do not raise a budget.

## Verification

- Unit tests for error normalization, rejection forwarding, once-only delivery, prevent-default behavior, listener removal, and alert semantics.
- Focused Vitest red/green cycle, then typecheck, lint, format, full 100% coverage, optimized build, and byte budgets.
- Chromium recovery smoke plus the existing cross-browser core suite if shared startup code changes behavior outside Chromium.
- Visual inspection of the runtime-failure state, docs claims, and `git diff --check`.

## Non-goals

- No automatic retry or page reload.
- No error serialization, remote reporting, analytics, or user-visible stack trace.
- No attempt to recover simulation state in place.
- No interception of ordinary failed resource loads that do not produce a runtime exception.
