# Visual gate goldens

This directory holds the project's **visual gate** — the missing eye-gate that catches aesthetic drift the other gates can't see.

Every other gate verifies mechanism (typecheck, vitest, build, perf budgets, determinism, security headers). This one verifies what the visitor actually SEES.

## Files

| File | Purpose |
|---|---|
| `visual-budgets.json` | Per-scene whole-room + protagonist-detail aHashes and tolerances. The source of truth for "what the bothy should look like." |
| `<scene-name>.png` | The captured golden screenshot. Human-reviewable. The hash above is computed from this. |

## How the gate works

1. The gate script (`scripts/smoke-visual-gate.mjs`) opens the deployed hub at a deterministic seed and animation phase (`?seed=42&visualGatePhase=0`).
2. Serializes the canvas backing bitmap as PNG bytes via `toDataURL` so overlapping HTML chrome and CSS framing cannot pollute the room-art golden.
3. Computes a 16×16 grayscale **whole-room aHash** (256 bits) for composition and palette.
4. Crops the fixed-seed protagonist region and computes a 32×32 grayscale **detail aHash** (1024 bits) for mascot silhouette and surface changes.
5. Compares both hashes against the recorded goldens via **Hamming distance**.
6. Passes only when both distances are within tolerance: 8/256 for the room and 24/1024 for the protagonist.

The fixed animation phase keeps particles, hearth flicker, dust motes, dawn pulse, and haggis breath from spending the Hamming budget on timing noise. The tolerance is reserved for browser/OS antialiasing noise and real layout or palette drift.

## Why aHash

We're catching **perceptual** drift, not pixel-exact diffs. The two scales keep large composition and small character detail independently observable:

- Different palette → mean shifts → every bit flips → big Hamming distance
- Different layout → bright clusters move between cells → bits flip in that region
- Different mascot art → the 32×32 detail hash changes even when the 16×16 room hash barely moves
- Same scene, sub-pixel browser/OS antialiasing noise → stays within each signal's tolerance

After the 2026-05-25 determinism pass, `bothy-idle-seed-42` is captured with `visualGatePhase=0`. The 2026-07-13 mascot replacement exposed the coarse hash's limit: it moved only **2/256** bits and falsely passed the 8-bit room tolerance, while the added protagonist signal moved **123/1024** bits and correctly exceeded its 24-bit tolerance. A stable accepted renderer verifies at 0 on both signals.

The gate remains intentionally simple and dependency-light; region signals can be added for future stable focal areas without making the entire canvas pixel-exact.

## When to capture vs verify

```bash
# Bootstrap or re-baseline a scene (e.g. after intentional art changes):
node scripts/run-visual-gate.mjs capture

# CI / pre-merge check:
node scripts/run-visual-gate.mjs verify
```

`capture` overwrites the PNG and the hash entry. `verify` reads them and reports drift.

**Capture is a deliberate act.** It says: "I have looked at the new screenshot and confirm it is now the correct reference." Do not bake `capture` into CI; bake `verify` only.

## Scenes covered

The current scene list is defined in `scripts/smoke-visual-gate.mjs` under `SCENES`. Add new scenes there as the surface grows (e.g., title card, locked-door close-up, mobile-portrait viewport, reduced-motion variant).

## How to interpret a DRIFT report

The script prints:

```
[smoke-visual-gate]   golden:   <64 hex chars>
[smoke-visual-gate]   current:  <64 hex chars>
[smoke-visual-gate]   hamming:         N / 256  (tolerance 8)  DRIFT
[smoke-visual-gate]   detail hamming:  M / 1024 (tolerance 24) DRIFT
```

Open the current screenshot side-by-side with the golden PNG in this directory. Decide:

- **Drift was intentional** (you changed the haggis sprite / palette / layout on purpose) → re-capture.
- **Drift is regression** (you didn't mean to change anything visible) → investigate the code change that caused it.

The FNV-signed JSON report from `haggis-eval all` surfaces every visual-gate result (the `visual` subcommand is wired into `all` as of 2026-05-24); look in `target/haggis-eval/all-*.json` for the `visual` category entry.
