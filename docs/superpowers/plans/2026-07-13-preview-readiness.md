# Preview Readiness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan inline. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace six brittle 8-second preview polls with one tested, exit-aware readiness contract.

**Architecture:** A dependency-free `.mjs` helper owns timeout parsing and HTTP/process readiness. Six existing gate runners import it while retaining their current builds, smoke commands, accounting, and teardown; focused Vitest tests exercise real HTTP and child-process boundaries.

**Tech Stack:** Node.js 22–25, `node:http`, `node:child_process`, Vitest, existing Vite preview runners.

## Global Constraints

- No runtime bundle, artwork, route, persistence, dependency, quality budget, or production behavior change.
- Default readiness timeout is 20,000ms; `HAGGIS_PREVIEW_READY_TIMEOUT_MS` accepts only integer values from 1,000 through 120,000ms.
- HTTP status below 500 means ready; 5xx and connection errors retry every 200ms.
- A preview child that exits before readiness fails immediately with its exit code or signal.
- Preserve every runner's current build, smoke list, logging prefix, result accounting, and teardown.
- Preserve the existing user-owned dirty worktree; do not commit, stage, push, or deploy.

---

### Task 1: Pin the shared readiness contract

**Files:**
- Create: `scripts/preview-readiness.test.ts`
- Modify: `scripts/package-scripts.test.ts`

**Interfaces:**
- Consumes: the planned `previewReadyTimeoutMs(value?: string): number` and `waitForPreview(url, previewProcess, options?): Promise<void>` exports.
- Produces: behavioral coverage for parsing, HTTP retry/success, timeout diagnostics, child exit, and complete six-runner adoption.

- [x] **Step 1: Write timeout parsing tests**

  Import the planned helper from `./preview-readiness.mjs`. Assert `undefined` and `''` return `20_000`, `'45000'` returns `45_000`, and `'999'`, `'120001'`, `'8s'`, and `'-1'` throw `Invalid preview readiness timeout: <value>`.

- [x] **Step 2: Write the real HTTP boundary tests**

  Start an ephemeral `node:http` server that answers 503 to the first `HEAD` request and 204 to the second. Call `waitForPreview()` with a live EventEmitter-shaped process stub, `timeoutMs: 500`, and `pollIntervalMs: 5`; require resolution and exactly two requests. Acquire and close a second ephemeral port, then require `waitForPreview()` to reject within a 60ms window with `preview not ready after 60ms` and a last-failure detail.

- [x] **Step 3: Write the real child-exit test**

  Spawn `process.execPath -e "process.exit(7)"`, call `waitForPreview()` against the closed port with a 20,000ms helper timeout and 30,000ms outer test budget, and require rejection containing `preview exited before readiness (code 7)` within 500ms of the observed child exit. The outer budget permits real process startup on a loaded host; it does not weaken exit reaction time.

- [x] **Step 4: Pin the complete fan-out**

  Extend `PNPM_ORCHESTRATORS` coverage so each listed runner must import `./preview-readiness.mjs`, must not declare `function waitForPort`, and must not contain `waitForPort(BASE, 8000)`.

- [x] **Step 5: Verify RED**

  Run `pnpm vitest run scripts/preview-readiness.test.ts scripts/package-scripts.test.ts`. Expect failure because `preview-readiness.mjs` does not exist and all six runners still own `waitForPort`.

### Task 2: Implement readiness once

**Files:**
- Create: `scripts/preview-readiness.mjs`
- Create: `scripts/preview-readiness.d.mts`

**Interfaces:**
- Produces: `DEFAULT_PREVIEW_READY_TIMEOUT_MS`, `previewReadyTimeoutMs(value?)`, and `waitForPreview(url, previewProcess, options?)`.
- Consumes: only Node's built-in HTTP request API and an EventEmitter-compatible child-process surface.

- [x] **Step 1: Implement bounded timeout parsing**

  Export `DEFAULT_PREVIEW_READY_TIMEOUT_MS = 20_000`. Treat `undefined` and the empty string as default. Accept only decimal digits whose parsed safe integer is between 1,000 and 120,000 inclusive; otherwise throw the exact invalid-timeout error pinned in Task 1.

- [x] **Step 2: Implement exit-aware HTTP polling**

  `waitForPreview` must attach one `exit` listener, check an already-populated `exitCode`, issue `HEAD`, accept status `<500`, retry failures every configured interval, bound each request timeout by the remaining readiness window, and settle exactly once. On settlement, clear its retry timer, destroy any active request, and detach the process listener.

- [x] **Step 3: Publish exact TypeScript declarations**

  Declare a minimal `PreviewProcess` surface (`exitCode`, `signalCode`, `once`, `off`), optional `timeoutMs`, `pollIntervalMs`, and `requestTimeoutMs`, plus the three exports. Use `NodeJS.Signals` for signal values.

- [x] **Step 4: Verify the helper tests independently**

  Run `pnpm vitest run scripts/preview-readiness.test.ts`. Expect every parsing, real-HTTP, timeout, and real-child test to pass.

### Task 3: Migrate every preview-backed runner

**Files:**
- Modify: `scripts/run-a11y-gate.mjs`
- Modify: `scripts/run-browser-smokes.mjs`
- Modify: `scripts/run-determinism-smoke.mjs`
- Modify: `scripts/run-paint-gate.mjs`
- Modify: `scripts/run-soak-gate.mjs`
- Modify: `scripts/run-visual-gate.mjs`

**Interfaces:**
- Consumes: `previewReadyTimeoutMs()` and `waitForPreview()` from Task 2.
- Produces: identical gate behavior with resilient readiness and immediate child-exit diagnostics.

- [x] **Step 1: Replace the six local pollers mechanically**

  In every runner, remove the `node:http` import and local `waitForPort` function. Import the two helper functions, compute `PREVIEW_READY_TIMEOUT_MS` at module initialization, include the value in the `starting preview` log line, and replace `waitForPort(BASE, 8000)` with `waitForPreview(BASE, preview, { timeoutMs: PREVIEW_READY_TIMEOUT_MS })`.

- [x] **Step 2: Verify the focused fan-out**

  Run `pnpm vitest run scripts/preview-readiness.test.ts scripts/package-scripts.test.ts`. Expect all tests to pass with no remaining local wait implementation.

- [x] **Step 3: Re-scan for stragglers**

  Run `rg -n "function waitForPort|waitForPort\(BASE, 8000\)|from 'node:http'" scripts/run-*-gate.mjs scripts/run-browser-smokes.mjs scripts/run-determinism-smoke.mjs`. Expect no matches.

### Task 4: Reconcile documentation and prove the gates

**Files:**
- Modify: `CHANGELOG.md`
- Modify: `docs/architecture/evaluation-strategy.md`
- Modify: `tools/haggis-eval/README.md`
- Modify: `docs/superpowers/plans/2026-07-13-preview-readiness.md`

**Interfaces:**
- Consumes: the verified readiness contract.
- Produces: truthful operator documentation and fresh release-gate evidence.

- [x] **Step 1: Document the readiness contract**

  Record the 20-second default, bounded `HAGGIS_PREVIEW_READY_TIMEOUT_MS` override, early child-exit failure, and unchanged smoke/budget semantics. State that the change fixes false preview-startup negatives; do not claim faster product paint.

- [x] **Step 2: Run static and coverage verification**

  Run `pnpm verify` and `pnpm coverage`. Expect every check to pass and all four TypeScript coverage dimensions to remain 100%.

- [x] **Step 3: Run representative preview-backed gates**

  Run `node scripts/run-a11y-gate.mjs`, `node scripts/run-paint-gate.mjs`, `node scripts/run-determinism-smoke.mjs`, `node scripts/run-visual-gate.mjs verify`, `node scripts/run-browser-smokes.mjs`, and `node scripts/run-soak-gate.mjs`. Expect each production-preview harness and its downstream smoke(s) to pass.

- [x] **Step 4: Adversarial closeout**

  Confirm invalid timeout, already-exited child, 5xx retry, closed-port timeout, port collision, cleanup, and default behavior. Run `git diff --check`, remove profiling logs, append and validate the required reflection, and leave the dirty worktree uncommitted and undeployed.

### Verified follow-up discovered during Task 4

- [x] Two complete Chromium runs reproduced a separate cold-browser failure: the first smoke reached
  preview readiness but exceeded its copied 15-second in-page host-hook wait; the identical narrow
  flow passed warm and all eight subsequent smokes passed.
- [x] Added the shared `SMOKE_BOOT_TIMEOUT_MS = 30_000` contract in `browser-factory.mjs`, migrated
  all ten boot-condition consumers, preserved shorter post-interaction limits, and pinned the full
  fan-out in `package-scripts.test.ts`.
- [x] Adversarial port-collision review found that HTTP-only readiness could accept an unrelated
  server while the strict-port Vite child was still exiting. Added and fan-out-pinned a real
  bind-and-release socket preflight, with real free-port and occupied-port tests.
