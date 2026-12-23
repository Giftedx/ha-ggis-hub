import assert from 'node:assert/strict';
import { test } from 'vitest';
import { OCCASIONS, SEASONS, greeting, occasionOn, seasonOn, yearOf } from './almanac.ts';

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

test('the days either side of the bells are the same year’s', () => {
  for (const [day, year] of [
    ['2026-12-31', 2026],
    ['2027-01-01', 2026],
    ['2027-01-05', 2026],
    ['2027-01-25', 2027],
    ['2027-12-18', 2027],
  ] as const)
    assert.equal(yearOf(new Date(`${day}T12:00`)), year, day);
});

test('a first visit is not greeted, whatever day it is', () => {
  for (const o of [null, ...OCCASIONS]) assert.equal(greeting(1, o, 'spring'), null);
});

test('somebody who comes back is greeted, and not with the same words twice running', () => {
  for (const s of SEASONS)
    for (let n = 2; n < 14; n++)
      assert.notEqual(greeting(n, null, s), greeting(n + 1, null, s), `${s} ${n}`);
  const said = OCCASIONS.map((o) => greeting(5, o, 'spring'));
  assert.equal(new Set(said).size, OCCASIONS.length);
  assert.ok(said.every((s) => s !== null && s.length > 0 && s.length < 80));
});

test('every month has its season, and winter runs over the bells', () => {
  const year = Array.from({ length: 12 }, (_, i) => seasonOn(i + 1)[0]);
  assert.equal(year.join(''), 'ww' + 'sss' + 'sss' + 'aaa' + 'w');
  assert.deepEqual([3, 6].map(seasonOn), ['spring', 'summer']);
});

test('what is out of the window is mentioned, each season in its own words', () => {
  const said = SEASONS.map((s) => greeting(6, null, s));
  assert.equal(new Set(said).size, SEASONS.length);
});
