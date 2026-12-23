// Turns what somebody is doing into the way they want him to go. No page and no screen in here:
// `src/hands.ts` watches those.
import type { DoorPlan } from './plan.ts';

export interface Lean {
  x: number;
  z: number;
}
/** Somewhere he has been sent. With `then`, on through that door. */
export interface Goal {
  x: number;
  z: number;
  then?: DoorPlan;
  /** For a door: 0 while he lines up in front of it, 1 once he is going at it. */
  stage: number;
  /** Seconds on the way. He gives up in the end: something may be in the road. */
  t: number;
  /** The nearest he has been, and for how many seconds he has come no nearer. */
  best?: number;
  held?: number;
}
const GIVE_UP = 4.5;

const WAYS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};
export const steers = (key: string): boolean => key in WAYS;

/** No faster on a slant than straight ahead. */
export function level({ x, z }: Lean): Lean {
  const len = Math.hypot(x, z);
  return len > 1 ? { x: x / len, z: z / len } : { x, z };
}
export function leanOf(keys: Iterable<string>): Lean {
  const w = { x: 0, z: 0 };
  for (const k of keys) {
    const way = WAYS[k];
    if (!way) continue;
    w.x += way[0];
    w.z += way[1];
  }
  return w;
}
/** After a finger held `dx`, `dz` away. Null when it is as good as on him. */
export function after(dx: number, dz: number): Lean | null {
  const d = Math.hypot(dx, dz),
    k = Math.min(1, (d - 0.35) / 1.6);
  return k > 0 ? { x: (dx / d) * k, z: (dz / d) * k } : null;
}
/** One step on the way to `goal` from (x, z): which way, and what is left of the goal. */
export function onward(goal: Goal, x: number, z: number, dt: number): [Lean | null, Goal | null] {
  const { then, stage } = goal,
    t = goal.t + dt,
    dx = goal.x - x,
    dz = goal.z - z,
    d = Math.hypot(dx, dz);
  if (d < (then ? 0.55 : 0.3) || t > GIVE_UP)
    return [null, then && stage === 0 ? { x: then.x, z: then.z, then, stage: 1, t: 0 } : null];
  const k = then && stage === 1 ? 0.8 : Math.min(1, Math.max(0.25, d / 1.5)),
    { best = Infinity, held = 0 } = goal;
  // Up against something. Round it for half a second, by the side that has more room, and try again.
  if (held > 0.4) {
    const side = dz * x - dx * z > 0 ? k / d : -k / d;
    return [
      { x: -dz * side, z: dx * side },
      held < 0.9 ? { ...goal, t, held: held + dt } : { ...goal, t, best: d, held: 0 },
    ];
  }
  const nearer = d < best - 0.02;
  return [
    { x: (dx / d) * k, z: (dz / d) * k },
    { ...goal, t, best: nearer ? d : best, held: nearer ? 0 : held + dt },
  ];
}
