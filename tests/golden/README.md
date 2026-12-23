# What the bothy should look like

Status: current
Scope: the reference pictures for `scripts/gate-visual.mjs`

| Picture | Shows |
|---|---|
| `room.webp` | The room, wide |
| `phone.webp` | The room on a phone |
| `winter.webp`, `spring.webp`, `autumn.webp` | The glen in the seasons. The others are in summer |
| `night.webp` | Hogmanay, with the Merry Dancers out |
| `behind-<game>.webp` | Arriving through each door |

The gate takes the same pictures with the clock stopped, shrinks both to a grid of a few hundred
cells, and compares colours. It fails if the whole picture is off by more than 1.5 out of 255 on
average, or any one cell by more than 14. Shrinking hides the differences between machines at
edges; it does not hide a missing lantern.

When it fails, the new picture is in `dist/<name>-now.webp`. Look at both.

- You meant it: run the command below, look at every picture it changed, and commit them.
- You did not: find out what did it.

```bash
pnpm run build && pnpm run visual:capture
```

Capturing says "I have looked, and this is right". Never do it in CI. The `visual-recapture`
workflow takes them on CI's own system if yours draws too differently, and leaves them for you to
look at.
