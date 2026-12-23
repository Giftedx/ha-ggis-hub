# Evaluation Strategy

Status: current
Scope: how people and agents judge whether a change made the hub better
Related: [Testing strategy](testing-strategy.md), [Quality manifesto](../foundation/11-quality-manifesto.md), [DESIGN.md](../../DESIGN.md)

Tests say that it works. They cannot say that it is good. For a change a visitor can see:

1. Take pictures: `node scripts/shots.mjs <folder>` for working stills, wide, on a phone, and
   on the way through each door.
2. Look at them. Can you tell what it is, how to play, and which doors are open? Does anything
   look unfinished next to the games?
3. Play it, on a phone if the change touches input or drawing.
4. If the change is meant, run `pnpm run visual:capture`, look at each picture, and commit them.

`tools/haggis-eval all` runs every gate and writes an FNV-signed tamper-evident JSON report to
`target/haggis-eval/`. Its `signature` is a keyless FNV-1a checksum of the report, not a
cryptographic signature; `haggis-eval verify-report <path>` recomputes it.

When something slips through, keep it as a test, a limit or an issue, not only in a chat.
