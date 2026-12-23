# ADR-0004: Language and Craft Philosophy

Status: superseded in part
Superseded by: [ADR-0010](0010-3d-bothy.md), for the choice of languages. What stands is the guardrail at the end: harder technology must earn its keep
Date: 2026-05-22
Related: [Dependencies](../project.md#dependencies); the quality manifesto, stack decision record and craft commitments, in git history

## Context

The project is a professional portfolio artifact and labour of love. The user explicitly values hard, technically impressive languages and targets: Assembly, WebAssembly, C, Rust, and Go. They prefer premium optimized quality and are willing to work harder to avoid shallow, dependency-heavy output.

## Decision

Use systems-level language choices where they create real project value.

Default hierarchy for this project:

1. Rust for deterministic core logic, correctness, testability, and WASM delivery.
2. WebAssembly as the browser boundary for Rust core behavior.
3. TypeScript for browser orchestration because DOM, CSS, input, audio, and Vite are browser-native concerns.
4. Go only if future tooling, deployment orchestration, or local services need a simple durable binary.
5. C only for a specific low-level component with a clear reason.
6. Assembly only for deliberate measured showcases, not ordinary project glue.

## Rationale

This gives the project technical depth without fake difficulty. Rust/WASM demonstrates systems competence in the browser. TypeScript keeps the browser host practical. Go/C/Assembly remain available when they create value rather than complexity theater.

## Consequences

Positive:

- the project has a defensible premium technical identity
- deterministic logic is testable outside the browser
- future agent/eval loops can target headless core behavior
- language choices support portfolio storytelling

Negative:

- build complexity is higher than a pure TypeScript app
- agents must understand boundaries before editing
- some slices will move slower than framework-first development

## Guardrail

Harder technology must earn its keep. If a language choice does not improve quality, performance, correctness, control, or professional signal, it should not be used.

The specific artifacts this guardrail has approved — an FNV-1a hash in C, a xoshiro128\*\* kernel in WebAssembly Text, and a `haggis-eval` CLI in Go — are committed in the craft commitments, now in git history. Any future use of C, WAT, Assembly, or Go must be added to that doc (or rejected there) before any code is written.
