import assert from 'node:assert/strict';
import { test } from 'vitest';
import { BED, Dog, doorOf } from './dog.ts';
import { BOUNDS, DOORS, HEARTH, SOLIDS } from './plan.ts';
import { HAGGIS, Room, push } from './sim.ts';

const DT = 1 / 60;
const still = { x: 0, z: 0, hop: false };
/** A quiet room: him, and nothing to run after. */
const alone = (x = 0, z = 1): Room => {
  const r = new Room();
  r.loose.length = 0;
  r.open.clear();
  r.x = x;
  r.z = z;
  return r;
};
const live = (d: Dog, r: Room, secs: number, wish = still, each?: () => void): void => {
  for (let t = 0; t < secs; t += DT) {
    r.step(DT, wish);
    d.step(DT, r);
    each?.();
  }
};
const between = (d: { x: number; z: number }, r: { x: number; z: number }): number =>
  Math.hypot(d.x - r.x, d.z - r.z);
const allowed = (d: Dog): void => {
  for (const w of BOUNDS)
    assert.ok((d.x - w.ax) * w.nx + (d.z - w.az) * w.nz > 0.2, `in a wall at ${d.x}, ${d.z}`);
  for (const s of SOLIDS) assert.equal(push(s, d.x, d.z, 0.18), null, `in the ${s.is}`);
  if (Math.abs(d.x) < HEARTH.half) assert.ok(d.z > HEARTH.front + 0.4, 'in the fire');
};
const woken = (): Dog => {
  const d = new Dog();
  d.hear(d.x, d.z, 1);
  return d;
};

test('she sleeps through a quiet room', () => {
  const d = new Dog();
  live(d, alone(-4, 2), 30);
  assert.ok(d.sleeping && d.up < 0.01);
  assert.ok(between(d, BED) < 0.2);
  assert.deepEqual(d.news, []);
});

test('a small noise far off is not worth getting up for, and a big one is', () => {
  const d = new Dog();
  d.hear(-6, 3, 2);
  assert.ok(d.sleeping);
  d.hear(1, -1, 2);
  assert.ok(!d.sleeping);
});

test('asleep, her tail knows he is there', () => {
  const d = new Dog(),
    r = alone(BED.x - 1.5, BED.z + 0.7);
  live(d, r, 4);
  assert.ok(d.sleeping);
  assert.ok(d.news.includes('thump'));
});

test('he wakes her by rolling past', () => {
  const d = new Dog(),
    r = alone(BED.x - 1.9, BED.z + 1.1);
  live(d, r, 0.6, { x: 1, z: 0, hop: false });
  assert.ok(!d.sleeping);
});

test('she keeps up with him, then sits down beside him', () => {
  const d = woken(),
    r = alone();
  live(d, r, 1.6, { x: -1, z: 0.2, hop: false });
  assert.ok(d.news.includes('step'));
  live(d, r, 2.4);
  assert.ok(between(d, r) < 2.6, `${between(d, r)} away`);
  assert.ok(d.sit > 0.7, 'sitting');
  assert.ok(Math.abs(d.x - r.x) > 1.2, 'beside him and not behind him');
});

test('at the end of the room she finds the side of him that has space', () => {
  const d = woken(),
    r = alone(6, 2.5);
  d.x = 7;
  d.z = 1;
  live(d, r, 5);
  assert.ok(d.x < r.x);
  allowed(d);
});

test('she has a sniff at him once he stops, and a lick', () => {
  const d = woken(),
    r = alone();
  let sniffed = 0;
  live(d, r, 8, still, () => {
    if (d.sniffing) sniffed += DT;
  });
  assert.ok(sniffed > 2 && !d.sniffing);
  assert.equal(d.news.filter((n) => n === 'sniff').length, 1);
  assert.equal(d.news.filter((n) => n === 'lick').length, 1);
});

test('when nothing happens she goes back to bed', () => {
  const d = woken(),
    r = alone(-1, 1);
  live(d, r, 35);
  assert.ok(d.sleeping);
  assert.ok(between(d, BED) < 0.2);
  assert.ok(d.up < 0.05);
  assert.ok(Math.abs(d.yaw - BED.yaw) < 0.1, 'the way she lay before');
});

test('she is after a neep before it stops', () => {
  const r = new Room(),
    neep = r.loose.find((t) => t.kind === 'neep')!,
    d = woken();
  r.loose.splice(0, r.loose.length, neep);
  Object.assign(neep, { x: 0, y: neep.r, z: 1, vx: 4, vy: 0, vz: 0 });
  Object.assign(r, { x: -5, z: 2.5 });
  live(d, r, 0.8);
  assert.ok(d.news.includes('wuff'), 'says so');
  assert.ok(Math.abs(d.look.x - neep.x) < 0.6, 'watches it');
  // It has slowed down by now, so whatever sets it off again is her.
  let was = Math.hypot(neep.vx, neep.vz),
    shoved = false;
  live(d, r, 5, still, () => {
    const v = Math.hypot(neep.vx, neep.vz);
    shoved ||= v > was + 0.2 && between(d, neep) < 1;
    was = v;
  });
  assert.ok(shoved, 'and gives it a shove');
  live(d, r, 4);
  assert.ok(between(d, r) < 3, 'then comes back to him');
});

test('a neep on the fire is no longer hers', () => {
  const r = new Room(),
    neep = r.loose.find((t) => t.kind === 'neep')!,
    d = woken();
  r.loose.splice(0, r.loose.length, neep);
  Object.assign(neep, { x: 0, y: neep.r, z: 1, vx: 4, vy: 0, vz: 0 });
  d.step(DT, r);
  neep.away = 3;
  d.step(DT, r);
  Object.assign(r, { x: -5, z: 2.5 });
  live(d, r, 0.5);
  assert.ok(d.look.x < 0, 'looks at him instead');
});

test('she gets out of his way, and has something to say about it', () => {
  const d = woken(),
    r = alone(-1, 1);
  Object.assign(d, { x: 0.4, z: 1 });
  live(d, r, 1, { x: 1, z: 0, hop: false }, () => {
    assert.ok(between(d, r) > HAGGIS.hit + 0.2);
  });
  assert.ok(d.news.includes('wuff'));
  // In the very same place, somebody still has to give way.
  Object.assign(d, { x: r.x, z: r.z });
  d.step(DT, r);
  assert.ok(between(d, r) > HAGGIS.hit);
});

test('wherever he goes, she never ends up in a wall, the furniture or the fire', () => {
  for (let k = 0; k < 12; k++) {
    const d = woken(),
      r = new Room();
    r.open.clear();
    for (let i = 0; i < 9; i++) {
      const a = k * 1.7 + i * 2.4;
      live(d, r, 1, { x: Math.sin(a), z: Math.cos(a), hop: i % 3 === 0 }, () => {
        allowed(d);
      });
    }
  }
});

test('with the kist in the way she gives up instead of running on the spot', () => {
  const d = woken(),
    r = alone(4.9, 1.4);
  Object.assign(d, { x: 6.2, z: 3.4 });
  live(d, r, 6);
  assert.ok(d.speed < 0.1, `still going at ${d.speed}`);
  allowed(d);
  // And is off again as soon as there is a way.
  Object.assign(r, { x: 0, z: 1.4 });
  live(d, r, 5);
  assert.ok(between(d, r) < 2.4, `left behind, ${between(d, r)} away`);
});

test('pushed into the gap behind the barrel, she stays where there was room', () => {
  const d = woken(),
    r = alone(-7.1, 1.7);
  Object.assign(d, { x: -7.35, z: 1.4 });
  d.step(DT, r);
  allowed(d);
  assert.ok(Math.hypot(d.x + 7.35, d.z - 1.4) < 0.1);
});

test('she goes to the door he left by, and waits there', () => {
  for (const door of DOORS) {
    const d = new Dog(),
      r = alone(door.x, door.z);
    r.passing = true;
    d.wait(door, false);
    for (let t = 0; t < 9; t += DT) d.step(DT, r);
    assert.ok(between(d, door) < 2.2, `${door.id}: ${between(d, door)} away`);
    assert.ok(d.sit > 0.9 && d.up > 0.9);
    // Off to one side of it.
    const along = (d.x - door.x) * door.wall.dx + (d.z - door.z) * door.wall.dz;
    assert.ok(Math.abs(along) > 0.9);
    allowed(d);
  }
});

test('she was there the whole time, and is glad', () => {
  const door = DOORS[0]!,
    d = new Dog();
  d.wait(door, true);
  assert.ok(between(d, door) < 2.2 && d.sit === 1);
  d.welcome();
  assert.equal(d.wag, 1);
  assert.deepEqual(d.news, ['wuff']);
  // Once is enough.
  d.pat();
  assert.deepEqual(d.news, ['wuff']);
  // Off the floor, and back on it.
  const r = alone(door.x + door.wall.nx * 2, door.z + door.wall.nz * 2);
  let high = 0;
  live(d, r, 1, still, () => {
    high = Math.max(high, d.y);
  });
  assert.ok(high > 0.05 && d.y === 0);
});

test('a door is found by its name', () => {
  assert.equal(doorOf(DOORS[1]!.id), DOORS[1]);
  assert.equal(doorOf('nowhere'), null);
  assert.equal(doorOf(null), null);
});

test('where she cannot get beside him, she does not run at it for ever', () => {
  const places = [
    { him: [-4.21, -2.2], her: [-5.7, -1.98], stone: null },
    { him: [-6.96, 3.34], her: [-2.83, 3.78], stone: [-3.4, 3.6] },
  ] as const;
  for (const { him, her, stone } of places) {
    const r = alone(...him),
      d = woken();
    if (stone) {
      r.loose.push(new Room().loose.find((t) => t.kind === 'stone')!);
      Object.assign(r.loose[0]!, { x: stone[0], z: stone[1] });
    }
    Object.assign(d, { x: her[0], z: her[1] });
    live(d, r, 45);
    d.news = [];
    live(d, r, 60);
    assert.deepEqual(
      d.news.filter((n) => n === 'step'),
      [],
      `with him at ${him.join()}`
    );
    assert.ok(d.sleeping && d.up < 0.05, 'and has a sleep where she is');
    // Once he has gone, the bed is hers.
    Object.assign(r, { x: -3, z: 2 });
    live(d, r, 12);
    assert.ok(between(d, BED) < 0.2, `${between(d, BED)} from her bed`);
  }
});

test('his fidgeting does not wake her', () => {
  const d = new Dog(),
    r = alone(BED.x - 1.4, BED.z + 0.6);
  live(d, r, 60);
  assert.ok(d.sleeping);
  assert.ok(!d.news.includes('step'));
});

test('with him on top of her bed she finds another place to be', () => {
  const r = alone(BED.x, BED.z - 0.08),
    d = new Dog();
  d.pat();
  live(d, r, 20);
  d.news = [];
  live(d, r, 60);
  // One walk to see if he has gone.
  const steps = d.news.filter((n) => n === 'step').length;
  assert.ok(steps < 12, `${steps} steps`);
  assert.ok(d.sleeping && d.up < 0.05);
});

test('a neep she cannot get to does not put her off him', () => {
  const r = alone(-2, 1.75),
    d = woken(),
    neep = new Room().loose.find((t) => t.kind === 'neep')!;
  // On the go, with the kist between them.
  Object.assign(neep, { x: 7.35, z: 1.75, vx: 3, vz: 0 });
  r.loose.push(neep);
  Object.assign(d, { x: 6.2, z: 1.75 });
  for (let i = 0; i < 90; i++) d.step(1 / 60, r);
  assert.ok(d.x > 5.8, 'she tries');
  r.loose.pop();
  live(d, r, 6);
  assert.ok(between(d, r) < 2, `${between(d, r)} from him`);
});
