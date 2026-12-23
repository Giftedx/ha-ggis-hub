import assert from 'node:assert/strict';
import { test } from 'vitest';
import { bangs, burstLight } from './bursts.ts';

test('the fireworks light the room without flashing it', () => {
  // WCAG 2.3.1: no more than three flashes in any second, where a flash is a rise and a fall again.
  const step = 1 / 60,
    ups: number[] = [];
  let was = 0,
    rising = false,
    brightest = 0;
  for (let t = 0; t < 600; t += step) {
    const [r, g, b] = burstLight(t);
    const now = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (now > was + 1e-6 && !rising) ups.push(t);
    rising = now > was + 1e-6;
    was = now;
    brightest = Math.max(brightest, now);
  }
  assert.ok(ups.length > 200, `${ups.length} went off in ten minutes`);
  assert.ok(brightest < 5.2, `none is brighter than the sun: ${brightest}`);
  for (const [i, t] of ups.entries())
    assert.ok((ups[i + 3] ?? Infinity) - t > 1, `three and a bit in a second, at ${t}`);
});

test('each is heard once, a moment after it is seen', () => {
  let heard = 0;
  for (let t = 0; t < 52; t += 0.1) if (bangs(t, t + 0.1)) heard++;
  assert.ok(heard > 20 && heard < 34, String(heard));
});
