import assert from 'node:assert/strict';
import { test } from 'vitest';
import { DOORS } from './plan.ts';
import { Room } from './sim.ts';
import { after, leanOf, level, onward, steers, type Goal } from './steer.ts';

test('keys add up, and opposite ones cancel', () => {
  assert.deepEqual(leanOf(['ArrowUp', 'KeyD']), { x: 1, z: -1 });
  assert.deepEqual(leanOf(['KeyA', 'ArrowRight', 'KeyQ']), { x: 0, z: 0 });
  assert.ok(steers('KeyW') && !steers('Space'));
});

test('no faster on a slant', () => {
  const { x, z } = level({ x: 1, z: -1 });
  assert.ok(Math.abs(Math.hypot(x, z) - 1) < 1e-9);
  assert.deepEqual(level({ x: 0.3, z: 0 }), { x: 0.3, z: 0 });
});

test('a finger pulls harder from further off, and not at all from on top of him', () => {
  assert.equal(after(0.1, 0.2), null);
  const near = after(0.8, 0)!,
    far = after(5, 0)!;
  assert.ok(near.x > 0 && near.x < far.x && far.x === 1);
});

/** Sends him, and gives back where he was when he stopped being sent. */
const send = (goal: Goal, secs: number): Room => {
  const r = new Room();
  let left: Goal | null = goal;
  for (let t = 0; t < secs && left; t += 1 / 60) {
    const [lean, next] = onward(left, r.x, r.z, 1 / 60);
    left = next;
    r.step(1 / 60, { x: lean?.x ?? 0, z: lean?.z ?? 0, hop: false });
    if (r.passing) return r;
  }
  assert.equal(left, null, 'still on his way');
  return r;
};

test('sent somewhere, he gets there', () => {
  const r = send({ x: -3, z: 0.5, stage: 1, t: 0 }, 6);
  assert.ok(Math.hypot(r.x + 3, r.z - 0.5) < 0.5, `${r.x}, ${r.z}`);
});

test('sent to a door, he lines up in front of it and goes through', () => {
  for (const d of DOORS) {
    const r = send(
      { x: d.x + d.wall.nx * 1.9, z: d.z + d.wall.nz * 1.9, then: d, stage: 0, t: 0 },
      9
    );
    assert.ok(r.passing, d.id);
  }
});

test('sent somewhere he cannot get to, he gives up', () => {
  const r = send({ x: 0, z: -9, stage: 1, t: 0 }, 6);
  assert.ok(!r.passing);
});
