import assert from 'node:assert/strict';
import { test } from 'vitest';
import { DOOR, DOORS } from './plan.ts';
import { HAGGIS } from './sim.ts';
import { viewOf, type View } from './view.ts';

/** Where a point is in the picture: -1 to 1 across, and -1 to 1 up. */
function seen(v: View, aspect: number, p: [number, number, number]): [number, number] {
  const sub = (a: number[], b: number[]): number[] => a.map((q, i) => q - b[i]!),
    dot = (a: number[], b: number[]): number => a.reduce((s, q, i) => s + q * b[i]!, 0),
    unit = (a: number[]): number[] => a.map((q) => q / Math.hypot(...a));
  const ahead = unit(sub(v.gaze, v.eye)),
    right = unit([-ahead[2]!, 0, ahead[0]!]),
    up = [
      right[1]! * ahead[2]! - right[2]! * ahead[1]!,
      right[2]! * ahead[0]! - right[0]! * ahead[2]!,
      right[0]! * ahead[1]! - right[1]! * ahead[0]!,
    ];
  const d = sub(p, v.eye),
    k = Math.tan((v.fov * Math.PI) / 360) * dot(d, ahead);
  return [dot(d, right) / (k * aspect), dot(d, up) / k];
}
const SCREENS = [0.46, 0.56, 0.75, 1, 1.33, 1.6, 1.78, 2.16, 3.2];

test('he is in the picture wherever he goes, on a screen of any shape', () => {
  for (const aspect of SCREENS)
    for (let x = -7.6; x <= 7.6; x += 0.4)
      for (let z = -3; z <= 3.7; z += 0.4)
        for (const y of [0, 1.1]) {
          const v = viewOf(x, y, z, aspect);
          for (const side of [-1, 1])
            for (const top of [0, 1]) {
              const at = seen(v, aspect, [x + side * HAGGIS.long, y + top, z]);
              assert.ok(
                Math.abs(at[0]) < 1 && Math.abs(at[1]) < 0.95,
                `${aspect}: ${x}, ${y}, ${z} is at ${at.join()}`
              );
            }
        }
});

test('a screen wider than it is high shows every door whole from the middle of the room', () => {
  for (const aspect of SCREENS.filter((a) => a > 1.3))
    for (const d of DOORS)
      for (const side of [-1, 1]) {
        const p: [number, number, number] = [
          d.x + side * d.wall.dx * DOOR.half,
          1,
          d.z + side * d.wall.dz * DOOR.half,
        ];
        const [across] = seen(viewOf(0, 0, 1.5, aspect), aspect, p);
        assert.ok(Math.abs(across) < 1, `${d.id} at ${across} on ${aspect}`);
      }
});

test('the picture moves smoothly as he does', () => {
  for (const aspect of SCREENS)
    for (let x = -7.6; x < 7.6; x += 0.05) {
      const a = viewOf(x, 0, 3.4, aspect),
        b = viewOf(x + 0.05, 0, 3.4, aspect);
      assert.ok(Math.abs(b.eye[0] - a.eye[0]) < 0.06, `a jump at ${x} on ${aspect}`);
    }
});
