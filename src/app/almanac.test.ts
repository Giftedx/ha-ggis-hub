import assert from 'node:assert/strict';
import { test } from 'vitest';
import { OCCASIONS, greeting, occasionOn } from './almanac.ts';

test('each occasion has its days, and most days have none', () => {
  for (const [month, day, is] of [
    [11, 29, null],
    [11, 30, 'andrew'],
    [12, 1, null],
    [12, 17, null],
    [12, 18, 'yule'],
    [12, 30, 'yule'],
    [12, 31, 'hogmanay'],
    [1, 1, 'hogmanay'],
    [1, 2, 'hogmanay'],
    [1, 3, 'yule'],
    [1, 5, 'yule'],
    [1, 6, null],
    [1, 25, 'burns'],
    [1, 26, null],
    [7, 1, null],
  ] as const)
    assert.equal(occasionOn(month, day), is, `${month}/${day}`);
});

test('a first visit is not greeted, whatever day it is', () => {
  for (const o of [null, ...OCCASIONS]) assert.equal(greeting(1, o), null);
});

test('somebody who comes back is greeted, and not with the same words twice running', () => {
  for (let n = 2; n < 12; n++) assert.notEqual(greeting(n, null), greeting(n + 1, null));
  const said = OCCASIONS.map((o) => greeting(5, o));
  assert.equal(new Set(said).size, OCCASIONS.length);
  assert.ok(said.every((s) => s !== null && s.length > 0 && s.length < 80));
});
