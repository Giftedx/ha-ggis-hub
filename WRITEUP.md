# ha.ggis Hub — engineering writeup

> A ~104 KB hand-rolled Rust + WASM + TypeScript playable hub, with four implementations of FNV-1a — three (Rust/C/Go) in the differential trio plus a vector-checked TypeScript writer — a WAT-authored RNG, FNV-signed tamper-evident eval reports (not cryptographic signatures), and Mozilla Observatory A+. The visible product is the bothy; this writeup is for the layer underneath.

**Live:** <https://ha.ggis.xyz/>
**Repo:** private during development — public on first release.
**Sister project:** [Wild Haggis Survivors](https://wild-haggis-survivors.pages.dev/) (linked from the hub)

---

## The pitch in one paragraph

`ha + ggis = haggis`. The URL is the joke. The product is a wee front door — a playable bothy room at dawn where the visitor walks The Wee Chieftain, a living whole-haggis food mascot, up to a door and that door launches one of a planned family of haggis-themed Highland games. Wild Haggis Survivors is the first game in the family; more doors will open. The hub itself is intentionally small in scope, with the engineering bar set deliberately high underneath, to demonstrate that "small" and "perfect" can coexist without the project becoming either a generic landing page or a barely-working MVP.

## The architecture, in one diagram

```
┌─────────────────────────────────────────────────────────┐
│  TypeScript / Vite host  (64 KB JS, strict mode)        │
│  - Lifecycle, input sampling, fixed-step pump           │
│  - Pointer-drive + keyboard, single launch entry point  │
│  - Hand-rolled Canvas2D renderer (no engine, no library)│
│  - Generated WASM loader + decoded snapshot codec       │
└───────────────────────────┬─────────────────────────────┘
                            │ typed boundary
┌───────────────────────────┴─────────────────────────────┐
│  hub-wasm  (Rust → wasm32-unknown-unknown, 28 KB)       │
│  - Single seam for the host. wasm-bindgen-free.         │
└───────────────────────────┬─────────────────────────────┘
                            │ pure Rust API
┌───────────────────────────┴─────────────────────────────┐
│  hub-core  (Rust, deterministic)                        │
│  - Position, bounds, input vector, player state, doors  │
│  - Fixed-tick movement + door proximity                 │
│  - FNV-1a state hash (canonical reference impl)         │
└─────────────────────────────────────────────────────────┘

┌─── Separately exercised, not on runtime path ──────────┐
│  hub-hardlang  (Rust + C FFI + WAT)                    │
│  - C FNV-1a kernel (c/fnv1a.c) + Rust safe wrapper     │
│  - WAT xoshiro128** (asm/xoshiro128_starstar.wat)      │
│  - Diff-tested vs hub-core across 100 000+ cases       │
└────────────────────────────────────────────────────────┘

┌─── Orchestration ──────────────────────────────────────┐
│  haggis-eval  (Go, stdlib only)                        │
│  - Wraps every project gate behind one CLI             │
│  - Emits FNV-signed tamper-evident JSON reports       │
└────────────────────────────────────────────────────────┘
```

## What's interesting

### Four independent FNV-1a 64 implementations, byte-for-byte identical

The FNV-1a 64 hash has four implementations — three (Rust/C/Go) in the differential trio diff-tested against each other in CI, plus a vector-checked TypeScript writer — all agreeing on the four published canonical reference vectors.

| Language   | Path                                                                  | Used for                                                                                                                                           |
| ---------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rust       | `crates/hub-core/src/hash.rs`                                         | Runtime state hash on every snapshot, used by the determinism smoke test                                                                           |
| C          | `c/fnv1a.c` (linked into `crates/hub-hardlang` via `cc` build-script) | Differential test target; demonstrates the Rust FFI seam                                                                                           |
| Go         | `tools/haggis-eval/internal/fnv/`                                     | Computes the orchestrator's FNV report checksum                                                                                                    |
| TypeScript | `src/engine/fnv.ts`                                                   | The `.haggislog` digest and both stored-record envelopes (`ggis_hub_settings`, `ggis_hub_save`); vector-checked against the same reference vectors |

Reference vectors (agreed by all four impls):

```
""                  → 0xcbf29ce484222325
"a"                 → 0xaf63dc4c8601ec8c
"foobar"            → 0x85944171f73967e8
"chongo was here!\n"→ 0x46810940eff5f915
```

Reproduce: `cargo test --workspace` (Rust + C), `cd tools/haggis-eval && go test ./internal/fnv/` (Go).

The C kernel exists in a single Rust crate (`hub-hardlang`) which is also the _only_ crate in the workspace allowed to relax the `unsafe_code = "forbid"` lint, and only to `deny` with one scoped `#![allow(unsafe_code)]` block for the `extern "C"` declaration. Every other crate stays strictly safe.

### WAT xoshiro128\*\* compiled at test time

`asm/xoshiro128_starstar.wat` is hand-written WebAssembly Text implementing Blackman & Vigna's xoshiro128\*\* PRNG. The integration test at `crates/hub-hardlang/tests/differential_rng.rs` compiles it via the `wat` crate, instantiates under `wasmi`, and differentially exercises it against the Rust reference implementation in `hub-core::rng` across 100 000+ cases.

The WAT and `wasmi` are `[dev-dependencies]` — they never enter the production build graph. The runtime hub uses only the Rust implementation; the WAT lives to prove the bytecode-level kernel agrees.

### Property tests for deterministic core invariants

Six proptest scenarios cover invariants that are hard to exhaust with example-based tests:

- **Bounds invariant** (`sim.rs`): for any seed and any sequence of up to 50 ticks with arbitrary axis inputs, player position stays within `[PLAYER_HALF, WORLD_W - PLAYER_HALF] × [PLAYER_HALF, WORLD_H - PLAYER_HALF]`. Exercises the clamping arithmetic across the full i8 input space and across varied starting states.
- **Input signum** (`sim.rs`): `from_axes(x, y, interact).x() == x.signum()` for all 256 `i8` values. The explicit tests only checked {−127, 0, 127}; this one proves the match arms are exhaustive.
- **Interaction hitbox geometry** (`sim.rs`): for any valid in-bounds player position, the interaction kind reported by the snapshot matches what the `INTERACTION_CENTER_ABOVE_FEET` geometry predicts by computing the AABB intersection manually. Covers the full position space rather than hand-crafted examples, proving the hitbox shift constant is applied consistently.
- **Replay faithfulness** (`replay.rs`): for any seed and any `btree_map` of 0–10 input changes (sorted, deduplicated tick_indexes → valid log order), drives a `Sim` directly while writing to a `LogWriter`, then replays the log and asserts the final state hashes and tick counts match. Proves replay correctness across arbitrary sessions, not just the fixed 20-tick scripted test.
- **Log round-trip** (`log.rs`): any set of records encodes and decodes with seed, record count, tick_indexes, input axes, and final hash all preserved exactly. Exercises the FNV-1a body digest for arbitrary payloads.
- **Hash streaming** (`hash.rs`): `update()` in arbitrary chunk sizes produces the same digest as `update()` in one shot. The existing `rng.rs` scenarios add determinism and bounded-output coverage.

### FNV-signed tamper-evident gate reports

`haggis-eval all` runs every wired gate (`rust`, `rust-cov`, `ts`, `coverage`, `security`, `perf`, `browser`, `multi-browser`, `determinism`, `visual`, `a11y`, `soak`, `supply-chain`, `differential rng`, `differential hash`) and writes a single FNV-signed JSON report to `target/haggis-eval/all-<utc>.json`. The report has a `signature` field which is a keyless, non-cryptographic FNV-1a 64 checksum of the report's own payload (every other field). Re-hashing the payload reproduces the signature; accidental or post-hoc edits change the hash unless someone deliberately recomputes it.

This is not cryptographic signing — anyone can recompute the checksum on an edited report. It's a tamper-_evidence_ primitive: a deploy log can record signatures, and a divergent signature on re-verification proves the report bytes no longer match the digest captured at gate execution/deploy time.

### One envelope codec for every browser record

Both hub-owned localStorage records — visitor settings (`ggis_hub_settings`, schema 2) and the progress save (`ggis_hub_save`) — ride a single ~100-line hand-rolled codec (`src/app/versioned-record.ts`): `{ schema, ...payload, digest }`, keyless FNV-1a 64 tamper evidence, corrupt-record → defaults degradation, and a flat migration table that maps old stored records directly to the current value shape. Each record module owns only what its payload _means_; the envelope mechanics exist once.

The stored strings are treated as a compatibility surface with visitors' browsers: the exact serialized bytes are golden-pinned in tests, so a schema bump forces a deliberate pin move — the retired v1 settings string now lives on as a digest-verified migration fixture, proving the v1→v2 path against the literal bytes real browsers still hold. Progress is deliberately host-side only: none of it enters the Rust sim, so the deterministic state hash and `.haggislog` replay contract are provably unaffected by what the bothy remembers about you.

### ~102 KB total client bundle

| Asset                            | Size          | Gzip         |
| -------------------------------- | ------------- | ------------ |
| `dist/index.html`                | 4.20 kB       | 1.53 kB      |
| `dist/assets/index-*.js`         | 61.93 kB      | 21.07 kB     |
| `dist/assets/hub_wasm_bg-*.wasm` | 28.31 kB      | 12.86 kB     |
| `dist/assets/index-*.css`        | 8.31 kB       | 2.58 kB      |
| **Total**                        | **102.76 kB** | **38.04 kB** |

For comparison, the median JS bundle of the [HTTP Archive top-1M sites](https://httparchive.org/) is ~500 KB compressed. The hub ships under 40 KB compressed for a full Rust + WASM + TypeScript playable hub with a deterministic core, a fixed-step simulation, an input log writer, a procedural Canvas2D renderer with painted WebP backdrop, responsive framed chrome, a pointer-drive + keyboard input layer, a snapshot codec, a registry with launch planning, opt-in hub music, a synthesized WebAudio door knock, versioned settings + progress persistence, self-hosted Old Standard TT serif, and hand-rolled wall ornaments (two herb bundles + one unfinished painting) in the bothy scene.

There is no UI framework, no game engine, no Tailwind, no PostCSS, no Lodash, no animation library. Vite is the build tool; its supported Terser path performs two production compression passes, and Prettier enforces authored formatting. Terser is build-only and ships no runtime code. The ES2022 browser floor uses native module preloading, while Vite's dependency helper still loads the diagnostics, recovery, and mascot-fallback chunks on demand.

### Strict security posture

`public/_headers` ships:

- `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Cross-Origin-Opener-Policy: same-origin`
- `Cross-Origin-Resource-Policy: same-origin`
- `Origin-Agent-Cluster: ?1`
- `Content-Security-Policy: default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'none'; script-src 'self' 'wasm-unsafe-eval'; …` — no `unsafe-eval`, only the `wasm-unsafe-eval` token required for WebAssembly compilation.
- A `Permissions-Policy` line denying ~30 features explicitly, including `browsing-topics=()` and `interest-cohort=()` (no Topics API, no FLoC).

These are not "set it and forget it" — `scripts/deploy-config.test.ts` asserts that every required header is present, that the CSP locks the right directives, and that hashed assets get the immutable cache while HTML stays must-revalidate. CI catches any accidental relaxation before deploy.

### ADR discipline + autopilot rules

Every architectural decision is a numbered, dated, status-tracked record in `docs/decisions/` with supersession links. Six ADRs cover renderer choice, language and craft philosophy, WHS integration boundary, the Canvas2D first-room renderer, and the Highland-dawn-bothy visual direction.

The project is explicitly autopilot-friendly: `AGENTS.md` is the agent-side entry point, listing required reading order before any edit, the prime rule (do not implement from archived plans), and behavioural constraints (do not add dependencies without rationale, do not weaken gates, update docs when design changes). This is paired with a quality manifesto that states the bar: "perfect at the current stage, or actively being made perfect — doing nothing is not acceptable while the foundation is unfinished, cutting corners is not acceptable because the corner will become the architecture."

The autopilot rules also have known limits: agents handle the engineering layer well because gates are machine-checkable; aesthetic still requires human review. `scripts/smoke-visual-gate.mjs` makes accepted visual state enforceable after that review: it serializes the playfield backing bitmap at a deterministic seed and fixed phase, computes a 16×16 whole-room aHash for composition/palette plus a 32×32 protagonist-region aHash for character detail, and compares both against the golden by Hamming distance. The second signal was added after the new mascot changed only 2/256 coarse bits—inside tolerance—but 123/1024 detail bits, correctly proving that a character-sized replacement must not false-pass. See `tests/golden/README.md`.

## Reproduce locally

```bash
# Repo is private during development; replace with your fork / mirror.
cd ha-ggis-hub

# TypeScript + Vite host
pnpm install --frozen-lockfile
pnpm verify          # tsc --noEmit → eslint → prettier --check → vitest 391 cases → vite build → verify-dist
pnpm run coverage    # vitest v8 coverage (100% lines/stmts/fns/branches — enforced by threshold)

# Rust workspace
cargo fmt --all -- --check
cargo test --workspace
cargo clippy --workspace --all-targets -- -D warnings
RUSTFLAGS="-D warnings" cargo check --workspace --target wasm32-unknown-unknown
# Rust coverage (requires: rustup component add llvm-tools-preview; cargo install cargo-llvm-cov)
cargo llvm-cov --workspace --fail-under-lines 100 --fail-under-functions 100

# Single-binary orchestrator (runs everything above + writes an FNV-signed JSON report)
cd tools/haggis-eval && go build .
./haggis-eval all
cat target/haggis-eval/all-*.json | jq .
```

Browser smokes (each builds dist + spins up `vite preview` internally — no external server needed):

```bash
node scripts/run-browser-smokes.mjs    # 9 chromium smokes: 8 core + a11y
PLAYWRIGHT_BROWSER=firefox node scripts/run-browser-smokes.mjs  # 8 core smokes on Firefox
PLAYWRIGHT_BROWSER=webkit  node scripts/run-browser-smokes.mjs  # 8 core smokes on WebKit
node scripts/run-determinism-smoke.mjs # same-seed state-hash equality + browser .haggislog replay hash
node scripts/run-visual-gate.mjs verify # whole-room + protagonist-detail aHash diff
node scripts/run-a11y-gate.mjs          # 31 WCAG 2.2 AA spot-checks (hand-rolled)
node scripts/run-soak-gate.mjs          # memory-growth soak (15s; heap budget 5 MB)
cargo deny check                        # license compliance + RustSec advisories
cargo machete                           # unused Rust dependencies
gitleaks detect --source . --no-banner  # secret scan across git history
osv-scanner --recursive .               # cross-ecosystem CVE scan (Cargo + npm + Go)
```

## Where the art now stands

The scene composites a painted 1080×720 Highland Dawn Bothy backdrop (WebP at [`public/art/bothy-storybook-backdrop.webp`](public/art/bothy-storybook-backdrop.webp)) over a procedural Canvas2D diorama that acts as the fallback when the image has not loaded. The backdrop carries the main composition — stone inglenook hearth, panoramic dawn through the back window, shelf props, flagstone floor — while the procedural layer remains the interactive gameplay surface: door hit-tests, door grounding, the hearth lintel "BIDE A WHILE." motto, and the haggis walk cycle all run on Canvas2D regardless of backdrop state. Door fixtures are Canvas2D overlays on both paths: the launchable door gets a lit lantern and a full-brightness bone-coloured sign; the locked door gets a dimmed heather-purple sign at 0.65 opacity — same sprite, same pixel font, different colour and alpha so the distinction reads immediately without the locked door disappearing entirely.

The live Wee Chieftain is the transparent hand-painted sprite at [`public/art/wee-chieftain-idle.png`](public/art/wee-chieftain-idle.png), designed around the food joke that gives the creature its name: a squat matte cooked casing with restrained oat texture, tied ends, a heather tartan bonnet and brass pin, simple storybook eyes and smile, and four tiny asymmetric boots. Photoreal eyes, lips, skin pores, crown, and body-stamped logo are deliberately absent. At runtime a pure Canvas2D pose helper anchors the feet to one ground line, faces the text-free sprite toward travel, adds a restrained 0.045-radian lean and 2.5% stride squash while moving, and limits idle breath to 1.2% scale and 0.55 logical pixels. Reduced motion removes every channel except facing. The hub-original procedural drawer at [`src/render/bothy-haggis.ts`](src/render/bothy-haggis.ts) remains the no-image fallback, so a late or failed PNG cannot remove the playable character. The same canonical sprite feeds the room, [`public/og.svg`](public/og.svg), [`public/favicon.svg`](public/favicon.svg), and the README banner through `pnpm rasterize:brand`; all three rasterizers use Lanczos resampling so painted detail is not forced through a pixel-art kernel. A static asset test pins the 768×512 RGBA canvas, transparent padding, chroma cleanup, and 400KB source cap.

The wordmark and door titles render in self-hosted Old Standard TT (`public/fonts/`); compact controls, guidance, and live status use the platform UI sans stack for legibility. The semantic status is the only runtime prompt owner, while a registry-driven door ledger exposes every canonical destination on portrait and reveals on keyboard focus at desktop.

Opt-in hub music ships at [`public/music/`](public/music/) — two rendered MP3 tracks from the Wario Synth Game Boy-style output, started only from the music button, preloaded at `none`. The music smoke test asserts no MP3 fetch before opt-in, then asserts the audio element unpauses after the first click.

## Why MIT

[The license](LICENSE). The engineering primitives — the C FNV-1a, the WAT xoshiro128\*\*, the FNV-signed report orchestrator, the hand-rolled Canvas2D renderer scaffolding — are intended to be reused. If any of them helps you build your own thing, take them. The lobby brand belongs to ha.ggis.xyz; the techniques are yours.

---

_Code: [MIT](LICENSE). Brand and assets: © Michael McMillan 2026. Wild Haggis Survivors is a separate project, separately licensed, linked here as the first game in the haggis-themed family._
