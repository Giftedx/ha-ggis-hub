import assert from 'node:assert/strict';
import { Scene } from 'three';
import { test } from 'vitest';
import { Night } from './night.ts';
import { time } from './outside.ts';

/** A night with nothing to draw, and what it told the glen and the room. */
function night(always: boolean, calm: boolean) {
  const seen = { sky: -1, lit: 0 },
    beams = { value: -1 };
  time.value = 0;
  const it = new Night(
    new Scene(),
    { nightfall: (to) => (seen.sky = to) },
    beams,
    { nightfall: (_, c) => (seen.lit = c.r + c.g + c.b) },
    always,
    calm
  );
  let bangs = 0,
    lit = 0;
  const pass = (secs: number): void => {
    for (let i = 0; i < secs * 20; i++) {
      const then = time.value;
      time.value += 0.05;
      if (it.update(0.05, then)) bangs++;
      lit = Math.max(lit, seen.lit);
    }
  };
  return { it, seen, beams, pass, heard: () => bangs, brightest: () => lit };
}

test('it is dawn until it is asked for, and dawn again a minute after', () => {
  const n = night(false, false);
  n.pass(30);
  assert.equal(n.it.dark, 0);
  assert.equal(n.heard(), 0);
  n.it.begin();
  n.pass(3);
  assert.ok(Math.abs(n.it.dark - 0.5) < 0.01, 'half way down');
  n.pass(10);
  assert.deepEqual([n.it.dark, n.seen.sky, n.beams.value], [1, 1, 1]);
  n.pass(50);
  assert.ok(n.heard() > 10);
  assert.ok(n.brightest() > 1);
  assert.deepEqual([n.it.dark, n.seen.sky, n.beams.value, n.it.on], [0, 0, 0, false]);
});

test('at Hogmanay it stays, and asking for it changes nothing', () => {
  const n = night(true, false);
  assert.equal(n.it.dark, 1);
  n.it.begin();
  n.pass(120);
  assert.equal(n.it.dark, 1);
});

test('for anyone who would rather things kept still, it gets dark and nothing goes off', () => {
  const n = night(false, true);
  n.it.begin();
  n.pass(20);
  assert.equal(n.it.dark, 1);
  assert.deepEqual([n.heard(), n.brightest()], [0, 0]);
});
