// When the fireworks go off, for everything but the picture of them: what is heard, and the light they
// throw into the room. The shader in festive.ts does the same sums.

/** Four kinds, each going off over and over in its own time. */
export const ALL = [0, 1, 2, 3] as const;
/** Seconds on the way up. */
export const CLIMB = 1.1;

/** How long one takes. */
const span = (b: number): number => 5.2 + b * 1.3;

/** Whether one was heard between two moments. Sound takes its time over the hill. */
export function bangs(from: number, to: number): boolean {
  const n = (t: number, b: number): number => Math.floor((t - CLIMB - 0.45) / span(b) + b * 0.37);
  return ALL.some((b) => n(to, b) > n(from, b));
}

/** The shader's own way of choosing. */
const pick = (n: number): number => {
  const v = Math.sin(n * 91.7) * 4375.5;
  return v - Math.floor(v);
};

/** The light in the room from them: red, green and blue. It comes up and dies away, and never flickers. */
export function burstLight(t: number): [number, number, number] {
  const out: [number, number, number] = [0, 0, 0];
  for (const b of ALL) {
    const k = t / span(b) + b * 0.37,
      n = (Math.floor(k) % 64) * 7 + b,
      since = (k % 1) * span(b) - CLIMB;
    if (since < 0) continue;
    const bright = 2.2 * Math.min(1, since * 6) * Math.exp(-since * 2);
    [0, 0.33, 0.67].forEach((off, i) => {
      const hue = 0.5 + 0.5 * Math.cos(6.283 * (pick(n + 5) + off));
      out[i]! += (0.08 + 0.88 * hue) * bright;
    });
  }
  return out;
}
