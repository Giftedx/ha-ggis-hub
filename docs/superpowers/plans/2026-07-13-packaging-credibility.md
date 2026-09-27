# Packaging Credibility Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove known packaging and supply-chain warning noise without weakening security policy, allowing licence copies to drift, adding dependencies, or changing runtime output.

**Architecture:** Complete manifest metadata at the owning package, encode the existing pnpm lifecycle decision in the root manifest, and encode the intentionally broad licence policy in `deny.toml`. Keep wasm-pack's required crate-local licence byte-identical to the root source through a deterministic guard, then reconcile every current command truth surface.

**Tech Stack:** Cargo manifests, pnpm 10 package policy, Vitest, Go `haggis-eval`, wasm-pack 0.14, cargo-deny 0.19.

## Global Constraints

- Preserve all runtime behavior, routes, assets, data flows, and bundle budgets.
- Do not approve Sharp's lifecycle script; its prebuilt runtime must remain covered by real tests.
- Do not remove licences from the documented allowlist or suppress Cargo Deny diagnostics at the command line.
- Do not add dependencies; any packaging copy of the root `LICENSE` must be byte-identical and test-pinned.

---

### Task 1: Pin manifest policy

**Files:**
- Modify: `scripts/package-scripts.test.ts`
- Create: `scripts/package-metadata.test.ts`
- Modify: `package.json`
- Modify: `crates/hub-wasm/Cargo.toml`
- Create: `crates/hub-wasm/LICENSE`

**Interfaces:**
- Consumes: root `LICENSE`, pnpm's `ignoredBuiltDependencies`, Cargo package metadata
- Produces: an explicit blocked-build policy and publishable WASM metadata

- [x] **Step 1: Add failing manifest assertions**

Extend the existing package hygiene suite to require `pnpm.ignoredBuiltDependencies` to equal `['sharp']`. Add a focused package-metadata test that requires a non-empty description, inherited SPDX licence, `publish = false`, and a crate-local `LICENSE` byte-identical to the root file.

- [x] **Step 2: Verify RED**

Run `pnpm exec vitest run scripts/package-scripts.test.ts scripts/package-metadata.test.ts`. Expect failures because neither policy is recorded yet.

- [x] **Step 3: Add the minimal manifest configuration**

Add `pnpm.ignoredBuiltDependencies: ["sharp"]` to `package.json`. Add a specific `hub-wasm` description and `publish = false`, retain inherited licence/repository metadata, and add the test-pinned crate licence required by wasm-pack.

- [x] **Step 4: Verify GREEN and real tooling**

Run the focused tests, a fresh `pnpm install --frozen-lockfile`, `pnpm run build:wasm`, and inspect generated npm metadata. Expect no pnpm or wasm-pack metadata warnings, and generated metadata must resolve the description and SPDX licence.

### Task 2: Make the broad licence policy quiet but strict

**Files:**
- Modify: `tools/haggis-eval/internal/cmd/supply_chain.go`
- Create: `tools/haggis-eval/internal/cmd/supply_chain_test.go`
- Modify: `deny.toml`
- Modify: `tools/haggis-eval/README.md`
- Modify: `README.md`
- Modify: `docs/foundation/07-quality-gates.md`

**Interfaces:**
- Consumes: the intentional broad allowlist in `deny.toml`
- Produces: one canonical warning-free Cargo Deny invocation

- [x] **Step 1: Add a failing command-contract test**

Add a Go test that keeps the Cargo Deny command bare, requires the declarative unused-policy setting in `deny.toml`, and rejects a blanket private-workspace skip.

- [x] **Step 2: Verify RED**

Run `go test ./internal/cmd/...` from `tools/haggis-eval`. Expect the Cargo Deny policy-contract assertion to fail.

- [x] **Step 3: Implement the command contract**

Keep the Cargo Deny invocation bare. Set `unused-allowed-license = "allow"` in `deny.toml`, with comments documenting why; update the current evaluator description to match.

- [x] **Step 4: Verify GREEN and gate output**

Run the focused Go tests and `cargo deny check`. Expect `advisories ok, bans ok, licenses ok, sources ok` with no warning diagnostics.

### Task 3: Reconcile and close

**Files:**
- Modify: `CHANGELOG.md`
- Modify: `docs/superpowers/plans/2026-07-13-packaging-credibility.md`

**Interfaces:**
- Consumes: completed focused proof
- Produces: current change history and checked-off execution record

- [x] **Step 1: Record the warning cleanup and rejected minifier result**

Add a concise Unreleased changelog entry covering the three warning sources, the explicit no-script Sharp policy, and the rejected 59-byte Terser pass.

- [x] **Step 2: Run the full relevant verification**

Run `pnpm verify`, 100% coverage, all Go tests, the supply-chain gate, `git diff --check`, docs claims, and cleanup checks. Re-run any focused check invalidated by a later edit.

- [x] **Step 3: Self-review and mark this plan accurately**

Search for stale bare `cargo deny check` current commands, inspect the final diff, confirm no scratch output remains, and check only steps backed by fresh evidence.
