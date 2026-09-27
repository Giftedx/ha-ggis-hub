# Compact Landscape Status Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan inline. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the cramped compact-landscape gutter status with a readable, centred plaque attached to the bothy composition.

**Architecture:** Preserve the semantic shell and all runtime ownership. Extend the existing Playwright accessibility smoke with an 844×390 geometry contract, then make one scoped change in the compact-landscape CSS media query.

**Tech Stack:** Handwritten CSS, TypeScript-hosted Vite application, Playwright browser smoke, existing pnpm gates.

## Global Constraints

- Preserve every route, registry entry, persistence schema, audio flow, simulation rule, Canvas2D contract, and user-facing string.
- Add no dependency, token family, DOM wrapper, ornament, gradient, blur, or motion.
- Keep the plaque inside the centred room width, at least 280px wide and 44px high at 844×390.
- Do not change portrait, loading, error, focus, door-ledger, or reduced-motion behavior.

---

### Task 1: Pin compact-landscape geometry

**Files:**
- Modify: `scripts/smoke-a11y.mjs`

**Interfaces:**
- Consumes: `.scene-frame` and `.scene-status` browser geometry at 844×390.
- Produces: a regression check for centre alignment, readable width, 44px height, and frame containment.

- [x] **Step 1: Write the failing browser assertion**

  After the compact portrait check, set the viewport to 844×390, reload, and measure frame/status rectangles. Require status width ≥280px, height ≥44px, centre delta ≤1px, and both horizontal edges to remain inside the frame.

- [x] **Step 2: Verify RED**

  Run `node scripts/run-a11y-gate.mjs`. Expect the new compact-landscape check to fail with status width approximately 124px and a large centre delta.

### Task 2: Repair the responsive variant

**Files:**
- Modify: `src/style.css`

**Interfaces:**
- Consumes: the existing `@media (max-height: 480px) and (orientation: landscape)` rule.
- Produces: a centred, restrained status/guide plaque without changing other states.

- [x] **Step 1: Implement the minimal CSS change**

  Set `left: 50%`, `width: min(22rem, calc(100vw - 15rem), calc(150vh - 1rem))`, `min-height: 44px`, `padding: 0.65rem 0.8rem`, `font-size: 0.68rem`, `text-align: center`, and `transform: translateX(-50%)` for `.scene-guide, .scene-status` inside the compact-landscape media query.

- [x] **Step 2: Verify GREEN**

  Run `node scripts/run-a11y-gate.mjs`. Expect every accessibility and geometry assertion to pass.

- [x] **Step 3: Visually inspect responsive and state boundaries**

  Inspect 844×390 idle and debug modes plus 320×568, 390×844, 768×1024, 960×540, and 1440×900. Reject clipping, unreadable wrapping, plaque/control overlap, or an over-dominant status surface.

### Task 3: Reconcile truth surfaces and close out

**Files:**
- Modify: `DESIGN.md`
- Modify: `CHANGELOG.md`
- Modify: `docs/superpowers/plans/2026-07-13-compact-landscape-status.md`

**Interfaces:**
- Consumes: the accepted browser result.
- Produces: synchronized design documentation, change ledger, and fresh verification evidence.

- [x] **Step 1: Document the exact compact-landscape contract**

  Record that compact landscape preserves the side-rail utilities while centring live guidance within the room width at a 44px minimum height.

- [x] **Step 2: Run repository verification**

  Run `pnpm verify`, the accessibility gate, Chromium/Firefox/WebKit browser smokes, visual, performance, paint, and determinism gates. Do not weaken any budget.

- [x] **Step 3: Adversarial closeout**

  Check loading, error, focus, debug, reduced-motion, and portrait regressions; run `git diff --check`; stop temporary servers; append and validate the required reflection; leave the dirty worktree uncommitted and undeployed.
