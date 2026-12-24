import assert from 'node:assert/strict';
import { test } from 'vitest';
import { BOUNDS, DOORS, HEARTH, HOUSE, NOOK, SOLIDS, type Shape } from './plan.ts';
import { HAGGIS, Room, push, type Loose } from './sim.ts';
import { onward, type Goal } from './steer.ts';

const still = { x: 0, z: 0, hop: false };
const go = (r: Room, x: number, z: number, secs: number): void => {
  for (let t = 0; t < secs; t += 1 / 60) r.step(1 / 60, { x, z, hop: false });
};
const inside = (r: Room): void => {
  for (const w of BOUNDS) {
    const out = (r.x - w.ax) * w.nx + (r.z - w.az) * w.nz;
    assert.ok(out > HAGGIS.hit - 0.02, `outside a wall by ${out}`);
  }
  for (const s of SOLIDS) {
    const hit = push(s, r.x, r.z, HAGGIS.hit - 0.03);
    assert.equal(hit, null, `inside something solid at ${r.x}, ${r.z}`);
  }
};

test('every wall faces the middle of the room', () => {
  for (const w of BOUNDS) assert.ok((0 - w.ax) * w.nx + (1 - w.az) * w.nz > 2);
});

test('the haggis cannot leave the room, whichever way it is pushed', () => {
  for (let i = 0; i < 48; i++) {
    const r = new Room();
    r.open.clear();
    const a = (i / 48) * Math.PI * 2;
    for (let t = 0; t < 4; t += 1 / 60) {
      r.step(1 / 60, { x: Math.sin(a), z: Math.cos(a), hop: i % 3 === 0 });
    }
    go(r, 0, 0, 0.5);
    inside(r);
  }
});

test('a very slow frame does not tunnel through a wall', () => {
  const r = new Room();
  r.open.clear();
  r.vx = 30;
  r.step(0.5, still);
  inside(r);
});

test('it rolls without slipping', () => {
  const r = new Room();
  go(r, 0, -1, 0.3);
  const z = r.z,
    roll = r.roll;
  go(r, 0, -1, 0.25);
  assert.ok(Math.abs(r.z - z - (r.roll - roll) * HAGGIS.short) < 0.02);
});

test('left alone it comes to rest right way up, facing out', () => {
  for (const [x, z] of [
    [1, 0],
    [-1, 0.4],
    [0.3, 1],
    [-0.7, -0.7],
  ] as const) {
    const r = new Room();
    r.open.clear();
    go(r, x, z, 0.7);
    go(r, 0, 0, 14);
    assert.ok(r.speed < 0.05, `still moving at ${r.speed}`);
    assert.ok(Math.cos(r.roll) > 0.98, `rolled to ${r.roll}`);
    assert.ok(Math.cos(r.yaw) > 0.98, `turned to ${r.yaw}`);
  }
});

test('left alone for long he fidgets, and does not wander off', () => {
  const r = new Room();
  go(r, 0, 0, 16);
  const { x, z } = r;
  assert.ok(r.speed < 0.02);
  go(r, 0, 0, 1.3);
  assert.ok(Math.abs(Math.sin(r.roll)) > 0.05, `rolled to ${r.roll}`);
  go(r, 0, 0, 180);
  assert.ok(Math.hypot(r.x - x, r.z - z) < 0.5, `ended at ${r.x}, ${r.z}`);
  inside(r);
});

test('an open door lets you in once; a shut one gets chapped', () => {
  for (const d of DOORS)
    for (const shut of [false, true]) {
      const r = new Room();
      if (shut) r.open.delete(d.id);
      r.loose = [];
      r.x = d.x + d.wall.nx * 2;
      r.z = d.z + d.wall.nz * 2;
      go(r, -d.wall.nx, -d.wall.nz, 2);
      const kinds = r.happenings.map((h) => h.kind);
      if (shut) assert.ok(kinds.includes('chap') && !kinds.includes('enter'), d.id);
      else assert.equal(kinds.filter((k) => k === 'enter').length, 1, d.id);
    }
});

test('the same pushes always end in the same place', () => {
  const play = (): string => {
    const r = new Room();
    r.open.clear();
    for (let i = 0; i < 60 * 12; i++) {
      const a = Math.floor(i / 37) * 1.9;
      r.step(1 / 60, { x: Math.sin(a), z: Math.cos(a), hop: i % 90 === 0 });
      r.happenings.length = 0;
    }
    return JSON.stringify(r);
  };
  assert.equal(play(), play());
});

test('the fire turns haggis away and eats neeps', () => {
  const r = new Room();
  r.x = 0;
  r.z = -1;
  go(r, 0, -1, 1);
  assert.ok(r.happenings.some((h) => h.kind === 'hot'));
  inside(r);

  const s = new Room();
  s.x = 5;
  s.z = 2;
  const neep = s.loose[0]!;
  Object.assign(neep, { x: 0, z: -1.5, vz: -5 });
  go(s, 0, 0, 2);
  assert.ok(s.happenings.some((h) => h.kind === 'burn'));
  go(s, 0, 0, 6);
  assert.ok(neep.away === 0 && Math.abs(neep.x - neep.homeX) < 0.5, 'a fresh neep turns up');
});

test('loose things stay in the room', () => {
  const r = new Room();
  r.open.clear();
  for (let i = 0; i < 60 * 40; i++) {
    const a = Math.floor(i / 45) * 2.4;
    r.step(1 / 60, { x: Math.sin(a), z: Math.cos(a), hop: i % 200 === 0 });
    for (const t of r.loose) {
      if (t.away > 0) continue;
      for (const w of BOUNDS)
        assert.ok((t.x - w.ax) * w.nx + (t.z - w.az) * w.nz > -0.9, `${t.kind} at ${t.x}, ${t.z}`);
    }
  }
});

test('drifting up to an open door is not going through it', () => {
  const r = new Room(),
    d = DOORS[1]!;
  r.loose = [];
  r.x = d.x + d.wall.nx * (HAGGIS.hit - 0.01);
  r.z = d.z + d.wall.nz * (HAGGIS.hit - 0.01);
  r.step(1 / 60, still);
  assert.equal(r.passing, false);
  assert.equal(r.happenings.length, 0);
});

test('a curling stone stops at the hearth, and lands with a clunk', () => {
  const r = new Room();
  const stone = r.loose.find((t) => t.kind === 'stone')!;
  r.x = 5;
  Object.assign(stone, { x: 0, z: -1.6, y: 0.8, vz: -6 });
  go(r, 0, 0, 3);
  assert.ok(stone.z > -3.2 && stone.away === 0, `the stone is at ${stone.z}`);
  assert.ok(r.happenings.some((h) => h.kind === 'knock' && h.what === 'stone'));
});

test('things in exactly the same place come apart', () => {
  const r = new Room();
  const [a, b] = r.loose as [(typeof r.loose)[0], (typeof r.loose)[0]];
  Object.assign(a, { x: 0, z: 1, vx: 0, vz: 0 });
  Object.assign(b, { x: 0, z: 1, vx: 0, vz: 0 });
  Object.assign(r, { x: 0, z: 1 });
  go(r, 0, 0, 1);
  for (const v of [r.x, r.z, a.x, a.z, b.x, b.z]) assert.ok(Number.isFinite(v));
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= a.r + b.r - 0.02);
});

test('whatever ends up inside furniture leaves by the nearest side', () => {
  const box = { kind: 'box', x: 0, z: 0, hx: 1, hz: 0.5, yaw: 0 } as const;
  const out = (x: number, z: number): number[] => {
    const p = push(box, x, z, 0.2)!;
    return [p.nx, p.nz, p.by].map((v) => Math.round(v * 100) / 100 + 0);
  };
  assert.deepEqual(out(0.9, 0), [1, 0, 0.3]);
  assert.deepEqual(out(-0.9, 0), [-1, 0, 0.3]);
  assert.deepEqual(out(0, 0.4), [0, 1, 0.3]);
  assert.deepEqual(out(0, -0.4), [0, -1, 0.3]);
  assert.deepEqual(out(0, 0), [0, 1, 0.7]);
  const thin = push({ ...box, hx: 0.5, hz: 1 }, 0, 0, 0.2)!;
  assert.deepEqual([thin.nx, thin.by], [1, 0.7]);
  const barrel = push({ kind: 'round', x: 0, z: 0, r: 0.5 }, 0, 0, 0.2)!;
  assert.ok(barrel.by > 0.69);
});

test('a bump says what was hit', () => {
  const bumped = (x: number, z: number, wx: number, wz: number): string[] => {
    const r = new Room();
    r.loose = [];
    Object.assign(r, { x, z });
    go(r, wx, wz, 1);
    return r.happenings.flatMap((h) => (h.kind === 'bump' ? [h.what] : []));
  };
  assert.ok(bumped(-5, 0.55, -1, 0).includes('barrel'));
  assert.ok(bumped(5.2, 0.4, 0.4, -1).includes('dresser'));
  assert.ok(bumped(0, 2, 0, 1).includes('wall'));
});

test('a stone he sends into the house is scored once, when it stops', () => {
  const send = (off: number): number[] => {
    const r = new Room(),
      stone = r.loose.find((t) => t.kind === 'stone')!;
    r.loose = [stone];
    // He knocks it, and it is put where it would have run to.
    Object.assign(r, { x: -4, z: 2.5 });
    Object.assign(stone, { x: -2.4, z: 2.5 });
    for (let i = 0; i < 300 && stone.vx === 0; i++) r.step(1 / 60, { x: 1, z: 0, hop: false });
    assert.ok(stone.vx > 0, 'he hit it');
    Object.assign(r, { x: -4, vx: 0, vz: 0 });
    Object.assign(stone, { x: HOUSE.x + off, z: HOUSE.z, vx: 0, vz: 0 });
    go(r, 0, 0, 2);
    return r.happenings.flatMap((h) => (h.kind === 'house' ? [h.ring] : []));
  };
  assert.deepEqual(send(0.05), [0]);
  assert.deepEqual(send(0.3), [1]);
  assert.deepEqual(send(0.6), [2]);
  assert.deepEqual(send(1), [3]);
  assert.deepEqual(send(1.3), [3], 'touching the edge');
  assert.deepEqual(send(1.6), []);
});

test('a gentle enough push does reach the house', () => {
  const reached = [0.1, 0.2, 0.25, 0.3, 0.4].some((secs) => {
    const r = new Room();
    Object.assign(r, { x: -3.8, z: 2.5 });
    go(r, 1, 0, secs);
    go(r, 0, 0, 14);
    return r.happenings.some((h) => h.kind === 'house');
  });
  assert.ok(reached);
});

test('loose things knock when they meet hard, and not when they barely touch', () => {
  const met = (v: number): boolean => {
    const r = new Room(),
      [a, b] = r.loose as [Loose, Loose];
    r.loose = [a, b];
    r.x = -5;
    Object.assign(a, { x: 0, z: 2, vx: v, vz: 0 });
    Object.assign(b, { x: a.r + b.r - 0.01, z: 2, vx: 0, vz: 0 });
    r.step(1 / 60, { x: 0, z: 0, hop: false });
    return r.happenings.some((h) => h.kind === 'knock' && h.what === 'both');
  };
  assert.equal(met(2), true);
  assert.equal(met(0.3), false);
});

test('a room is put back the way it was left', () => {
  const was = new Room();
  const [neep, , cooked, , stone] = was.loose as [Loose, Loose, Loose, Loose, Loose];
  Object.assign(neep, { x: 1.25, z: 2.75, q: [0.6, 0, 0, 0.8] });
  Object.assign(cooked, { x: 0, z: HEARTH.front - 1, away: 3 });
  Object.assign(stone, { x: HOUSE.x, z: HOUSE.z });
  const is = new Room();
  is.putBack(was.lying);
  const spots = is.loose.map((t) => [t.x, t.z]);
  assert.deepEqual(spots[0], [1.25, 2.75]);
  assert.deepEqual(is.loose[0]!.q, [0.6, 0, 0, 0.8]);
  assert.deepEqual(spots[2], [cooked.homeX, cooked.homeZ], 'there is always another neep');
  assert.deepEqual(spots[4], [HOUSE.x, HOUSE.z]);
  assert.equal(is.lying, was.lying);
  go(is, 0, 0, 1);
  assert.deepEqual(is.happenings, [], 'and none of it counts as having been done again');
});

test('a room is not put back wrong', () => {
  const tidy = new Room().lying;
  const upTo = (spot: string): string => {
    const r = new Room();
    r.putBack([spot, ...tidy.split(' ').slice(1)].join(' '));
    return r.lying;
  };
  for (const spot of [
    '99,0,0,0,0,1', // Out on the hill.
    '0,-3.6,0,0,0,1', // In the fire.
    'NaN,1,0,0,0,1',
    '1,Infinity,0,0,0,1',
    '1,1,0,0,0,0', // Turned no way at all.
    '1,1,0,0,1',
    '1',
    '',
  ])
    assert.equal(upTo(spot), tidy, spot);
  const r = new Room();
  for (const nonsense of ['', 'neeps', '1,1,0,0,0,1']) r.putBack(nonsense);
  assert.equal(r.lying, tidy);
  // Fair enough on the hearthstone, though, as long as it is not cooking.
  assert.ok(upTo(`0,${HEARTH.front - 0.2},0,0,0,1`).startsWith('0.000,-3.180'));
});

test('nowhere a stone can lie is out of his reach', () => {
  const fits = (x: number, z: number, r: number, among: readonly Shape[] = SOLIDS): boolean =>
    BOUNDS.every((w) => (x - w.ax) * w.nx + (z - w.az) * w.nz >= r) &&
    among.every((s) => push(s, x, z, r) === null) &&
    !(z < HEARTH.front + r && Math.abs(x) < HEARTH.mouth);
  const stone = new Room().loose.find((t) => t.kind === 'stone')!,
    touching = HAGGIS.hit + stone.r;
  for (let x = -8; x <= 8; x += 0.05)
    for (let z = -4; z <= 4; z += 0.05) {
      // It can be squeezed a little further into a gap than it would lie.
      if (!fits(x, z, stone.r - 0.05, [...SOLIDS, NOOK])) continue;
      let reached = false;
      for (let a = 0; a < 48 && !reached; a++)
        reached = fits(
          x + Math.sin((a * Math.PI) / 24) * touching,
          z + Math.cos((a * Math.PI) / 24) * touching,
          HAGGIS.hit - 0.05
        );
      assert.ok(reached, `a stone at ${x.toFixed(2)}, ${z.toFixed(2)}`);
    }
});

test('sent home and stopped by the stone, he does not rock back in at the door', () => {
  for (const d of DOORS)
    for (let by = 1.2; by < 2.35; by += 0.1) {
      const r = new Room(),
        stone = r.loose.find((t) => t.kind === 'stone')!;
      r.loose = [stone];
      Object.assign(stone, { x: d.x + d.wall.nx * by, z: d.z + d.wall.nz * by });
      // As he is when he comes out of one: on the roll, and the wrong way up.
      Object.assign(r, { x: d.x + d.wall.nx * 1.1, z: d.z + d.wall.nz * 1.1 });
      Object.assign(r, { vx: d.wall.nx * 4.2, vz: d.wall.nz * 4.2, yaw: d.yaw, roll: -4.2 });
      go(r, 0, 0, 6);
      assert.equal(r.passing, false, `${d.id}, the stone ${by.toFixed(1)} away`);
    }
});

test('let go of on the way to a door, he still rolls in', () => {
  for (const d of DOORS) {
    const r = new Room();
    r.loose = [];
    Object.assign(r, { x: d.x + d.wall.nx * 3.2, z: d.z + d.wall.nz * 3.2, yaw: d.yaw });
    while (r.speed < 5.6) r.step(1 / 60, { x: -d.wall.nx, z: -d.wall.nz, hop: false });
    go(r, 0, 0, 3);
    assert.equal(r.passing, true, d.id);
  }
});

test('sent to a door from beside the stool, he goes round it', () => {
  for (const d of DOORS)
    for (const [x, z] of [
      [3.2, -3.3],
      [3.3, -3.4],
      [1.5, -2.4],
    ] as const) {
      const r = new Room();
      r.loose = [];
      Object.assign(r, { x, z });
      let goal: Goal | null = {
        x: d.x + d.wall.nx * 1.9,
        z: d.z + d.wall.nz * 1.9,
        then: d,
        stage: 0,
        t: 0,
      };
      let secs = 0;
      for (; goal && !r.passing; secs += 1 / 60) {
        const [lean, left] = onward(goal, r.x, r.z, 1 / 60);
        goal = left;
        r.step(1 / 60, { x: lean?.x ?? 0, z: lean?.z ?? 0, hop: false });
      }
      assert.ok(r.passing && secs < 5, `${d.id} from ${x}, ${z}: ${secs} s`);
    }
});

/** How far something is into a wall, or into something solid. */
const sunk = (t: Loose): number =>
  Math.max(
    ...BOUNDS.map((w) => t.r - (t.x - w.ax) * w.nx - (t.z - w.az) * w.nz),
    ...SOLIDS.map((s) => push(s, t.x, t.z, t.r)?.by ?? 0)
  );

test('he can lean on a thing all he likes, and it does not go into the wall', () => {
  for (const kind of ['neep', 'stone'] as const)
    for (const w of BOUNDS)
      for (let u = 0.9; u < w.len - 0.9; u += 0.3) {
        const r = new Room(),
          t = r.loose.find((q) => q.kind === kind)!,
          at = (out: number) => ({
            x: w.ax + w.dx * u + w.nx * out,
            z: w.az + w.dz * u + w.nz * out,
          });
        r.loose = [t];
        Object.assign(t, at(t.r + 0.01));
        // Not where something else is, and an open door is not a wall.
        if (sunk(t) > 0 || t.z < HEARTH.front + t.r || Room.doorAt(t.x, t.z, 2)) continue;
        Object.assign(r, at(t.r * 2 + HAGGIS.hit + 0.3));
        let most = 0;
        for (let i = 0; i < 180; i++) {
          r.step(1 / 60, { x: -w.nx, z: -w.nz, hop: false });
          if (!Room.doorAt(t.x, t.z, 2)) most = Math.max(most, sunk(t));
        }
        assert.ok(most < 0.02, `a ${kind} at ${t.x.toFixed(1)}, ${t.z.toFixed(1)}: ${most} m`);
        assert.ok(Math.hypot(r.x - t.x, r.z - t.z) > HAGGIS.hit + t.r - 0.02, 'nor into him');
      }
});

test('a stone before an open door does not keep him in', () => {
  for (const d of DOORS)
    for (const aside of [0, 0.1, 0.3]) {
      const r = new Room(),
        stone = r.loose.find((t) => t.kind === 'stone')!,
        at = (out: number, by = 0) => ({
          x: d.x + d.wall.nx * out + d.wall.dx * by,
          z: d.z + d.wall.nz * out + d.wall.dz * by,
        });
      r.loose = [stone];
      Object.assign(stone, at(0.7, aside));
      Object.assign(r, at(2.4), { yaw: d.yaw });
      go(r, -d.wall.nx, -d.wall.nz, 4);
      assert.equal(r.passing, true, `${d.id}, the stone ${aside} to one side`);
    }
});

test('he may land on a stone in a corner, and slips off it', () => {
  const r = new Room(),
    stone = r.loose.find((t) => t.kind === 'stone')!;
  r.loose = [stone];
  Object.assign(stone, { x: 7.85, z: 3.68 });
  Object.assign(r, { x: 7.7, z: 3.5, y: 0.7, grounded: false });
  go(r, 0.7, 0.7, 1);
  assert.ok(sunk(stone) < 0.02, 'the stone is in the wall');
  assert.ok(Math.hypot(r.x - stone.x, r.z - stone.z) > HAGGIS.hit + stone.r - 0.02, 'he is in it');
  inside(r);
});

test('a kick takes from him only what it gives the neep', () => {
  for (let way = 0; way < 6.28; way += 0.1) {
    const r = new Room(),
      neep = r.loose.find((t) => t.kind === 'neep')!,
      [x, z] = [Math.cos(way), Math.sin(way)];
    r.loose = [neep];
    Object.assign(neep, { x: x * 0.9, z: 1 + z * 0.9 });
    Object.assign(r, { x: -x * 0.4, z: 1 - z * 0.4 });
    let was = 0;
    while (neep.vx === 0 && neep.vz === 0) {
      was = r.speed;
      r.step(1 / 60, { x, z, hop: false });
    }
    const now = r.vx * x + r.vz * z + neep.mass * (neep.vx * x + neep.vz * z);
    assert.ok(now > was * 0.95, `going ${way.toFixed(1)}: ${was} before, ${now} after`);
  }
});

/** How far towards the middle of the room he can push it in one go, from wherever he fits beside it. */
const shove = (t: Loose): number => {
  let far = 0;
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) {
    const r = new Room(),
      it = r.loose.find(({ kind }) => kind === t.kind)!,
      [wx, wz] = [Math.cos(a), Math.sin(a)],
      gap = HAGGIS.hit + t.r + 0.02;
    r.loose = [Object.assign(it, { x: t.x, z: t.z })];
    r.open.clear();
    Object.assign(r, { x: t.x - wx * gap, z: t.z - wz * gap });
    if (
      BOUNDS.some((w) => (r.x - w.ax) * w.nx + (r.z - w.az) * w.nz < HAGGIS.hit) ||
      SOLIDS.some((s) => push(s, r.x, r.z, HAGGIS.hit) !== null)
    )
      continue;
    go(r, wx, wz, 0.5);
    far = Math.max(far, Math.hypot(t.x, t.z - 1) - Math.hypot(it.x, it.z - 1));
  }
  return far;
};
test('what lies in a corner, where he cannot get behind it, rolls out to where he can', () => {
  for (const kind of ['neep', 'stone'] as const)
    for (const [x, z] of [
      [-8, 3.7],
      [8, 3.7],
      [-7.3, -0.85],
      [7.3, -0.85],
      [-3.1, -3.55],
      [3, -3.6],
      [7.8, 2.95],
    ] as const) {
      const r = new Room(),
        t = r.loose.find((t) => t.kind === kind)!,
        where = `${kind} at ${x}, ${z}`;
      r.loose = [t];
      r.putBack([x, z, 0, 0, 0, 1].join());
      const before = shove(t);
      assert.ok(before < 0.3, `${where} is stuck: ${before}`);
      go(r, 0, 0, 12);
      assert.equal(Math.hypot(t.vx, t.vz), 0, `${where} comes to rest`);
      const after = shove(t);
      assert.ok(after > 0.5, `${where} is not stuck: ${after}`);
      assert.ok(!r.happenings.some((h) => h.kind === 'house'), 'nobody sent it');
    }
});
test('what he can get behind stays where it is, and so does what he is standing at', () => {
  const r = new Room(),
    t = r.loose[0]!;
  r.loose = [t];
  for (const [x, z] of [
    [-3.3, -1.7],
    [0, 3.87],
    [-8, 2.4],
  ] as const) {
    r.putBack([x, z, 0, 0, 0, 1].join());
    const was = { x: t.x, z: t.z };
    go(r, 0, 0, 5);
    assert.deepEqual({ x: t.x, z: t.z }, was, `at ${x}, ${z}`);
  }
  r.putBack([8.1, 3.8, 0, 0, 0, 1].join());
  [r.x, r.z] = [7.4, 3.5];
  const { x, z } = t;
  go(r, 0, 0, 5);
  assert.ok(Math.hypot(t.x - x, t.z - z) < 0.1);
});
test('two in one corner do not hold each other there', () => {
  const r = new Room(),
    [a, b] = r.loose as [Loose, Loose];
  r.loose = [a, b];
  [a.x, a.z, b.x, b.z] = [-8, 3.87, -8.11, 3.51];
  go(r, 0, 0, 8);
  assert.ok(a.x > -7.2 && b.z < 2.8, `${a.x}, ${a.z} and ${b.x}, ${b.z}`);
});
