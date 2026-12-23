import assert from 'node:assert/strict';
import { test } from 'vitest';
import { Pacer, readPace, writePace } from './pace.ts';

/** Runs for `secs` on a machine that takes `cost(pace)` for a picture. */
const runs = (p: Pacer, secs: number, cost: (quality: number, scale: number) => number): number => {
  let drops = 0;
  for (let t = 0; t < secs;) {
    const took = cost(p.pace.quality, p.pace.scale);
    if (p.took(took)) drops++;
    t += took;
  }
  return drops;
};
const fresh = (): Pacer => new Pacer({ quality: 2, scale: 1 });

test('a quick machine is left alone', () => {
  const p = fresh();
  assert.equal(
    runs(p, 60, () => 1 / 60),
    0
  );
  assert.deepEqual(p.pace, { quality: 2, scale: 1 });
});

test('a slow one comes down until it is smooth, and stays there', () => {
  const p = fresh();
  assert.equal(
    runs(p, 60, (q) => (q > 0 ? 0.03 + q * 0.01 : 0.02)),
    2
  );
  assert.deepEqual(p.pace, { quality: 0, scale: 1 });
});

test('if that is not enough, fewer dots are drawn, but not without end', () => {
  const p = fresh();
  runs(p, 200, (q, s) => 0.06 * s * s + q * 0.02);
  assert.equal(p.pace.quality, 0);
  assert.ok(p.pace.scale < 0.7 && p.pace.scale > 0.5, `${p.pace.scale}`);
  const q = fresh();
  runs(q, 400, (_, s) => 0.38 * s * s * (q.pace.quality * 0.1 + 0.8));
  assert.ok(q.pace.scale > 0.5, `${q.pace.scale}`);
});

test('one held to 30 loses no more than it takes to find out', () => {
  const p = fresh();
  assert.equal(
    runs(p, 120, () => 1 / 30),
    1
  );
});

test('neither the first two seconds nor a long pause counts', () => {
  const p = fresh();
  assert.equal(
    runs(p, 1.9, () => 0.1),
    0
  );
  for (let i = 0; i < 200; i++) assert.equal(p.took(3), false);
});

test('one so slow that every picture looks like a pause comes down too, and soon', () => {
  for (const secs of [0.5, 1.4, 2.2]) {
    const p = fresh();
    runs(p, 45, (q, s) => secs * s * s * (0.4 + q * 0.3));
    assert.equal(p.pace.quality, 0, `${secs} s a picture`);
  }
});

test('where only fewer dots help, it gets as far as trying fewer dots', () => {
  for (const secs of [0.07, 0.3, 1.4]) {
    const p = fresh();
    runs(p, 60, (_, s) => secs * s * s);
    assert.ok(p.pace.scale < 0.9, `${secs} s a picture: ${writePace(p.pace)}`);
  }
});

test('where not even fewer dots help, it does not go on taking them away', () => {
  const p = fresh();
  runs(p, 120, () => 0.07);
  assert.deepEqual(p.pace, { quality: 0, scale: 0.8, stay: true });
});

test('one held to 30 does not lose a little more every time the page is opened', () => {
  let note: string | null = null;
  for (let visit = 0; visit < 6; visit++) {
    const p = new Pacer(readPace(note) ?? { quality: 2, scale: 1 });
    runs(p, 30, () => 1 / 30);
    note = writePace(p.pace);
  }
  assert.deepEqual(readPace(note), { quality: 1, scale: 1, stay: true });
});

test('a pause now and then on a quick machine is still only a pause', () => {
  const p = fresh();
  for (let i = 0; i < 2000; i++) assert.equal(p.took(i % 40 === 0 ? 1.2 : 1 / 60), false, `${i}`);
  assert.deepEqual(p.pace, { quality: 2, scale: 1 });
});

test('it can be told to leave things as they are', () => {
  const p = new Pacer({ quality: 1, scale: 1 }, false);
  assert.equal(
    runs(p, 30, () => 0.2),
    0
  );
});

test('what it came to can be written down and read back', () => {
  for (const pace of [
    { quality: 1, scale: 1 },
    { quality: 0, scale: 0.64 },
    { quality: 0, scale: 1, stay: true },
  ] as const)
    assert.deepEqual(readPace(writePace(pace)), pace);
  for (const bad of [null, '', '2 1', '0', '0 0.1', '1 2', '1 1 1', '1 1 stay stay', 'x y', '0 x'])
    assert.equal(readPace(bad), null, bad ?? 'nothing');
});
