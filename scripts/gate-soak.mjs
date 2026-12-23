// Goes in and out of every door again and again, and checks that nothing piles up,
// in memory or on the graphics card.
import assert from 'node:assert/strict';
import { report, run, stage } from './stage.mjs';

const ROUNDS = Number(process.env.HAGGIS_SOAK_ROUNDS ?? '6');
const MAX_MB = Number(process.env.HAGGIS_SOAK_MAX_MB ?? '3');
const set = await stage();
const page = await set.open({
  at: 'https://elsewhere.example/',
  viewport: { width: 240, height: 200 },
});
const cdp = await page.context().newCDPSession(page);
await cdp.send('Performance.enable');

const measure = async () => {
  await cdp.send('HeapProfiler.collectGarbage');
  const { metrics } = await cdp.send('Performance.getMetrics');
  const heap = metrics.find((m) => m.name === 'JSHeapUsedSize').value / 1048576;
  return { heap, card: await page.evaluate(() => window.bothy.state().held) };
};
const round = async () => {
  for (const id of ['roll-n-haggis', 'wild-haggis-survivors', 'just-five-more-minutes']) {
    await page.evaluate((d) => window.bothy.enter(d), id);
    await run(page, 2);
    await page.evaluate(() => window.bothy.tick(0.016)); // Draw it, on the way through.
    await run(page, 5.5);
    await page.getByRole('button', { name: /Back/ }).click();
    await run(page, 30); // Half a minute of the room by itself.
    await page.evaluate(() => window.bothy.tick(0.016)); // Draw it, with anything new in it.
  }
};

await report('soak', set, {
  async 'nothing piles up'() {
    await round(); // Everything is drawn for the first time here.
    // Except the dog's tongue and her shut eyes: she licks and blinks when she likes, so without
    // this the first blink to be drawn could come in a later round, and look like a leak.
    await page.evaluate(() => {
      window.bothy.tattie.lick();
      window.bothy.tattie.blink = 0.12;
      window.bothy.tick(0.1, false);
      window.bothy.tick(0.016);
    });
    const a = await measure();
    for (let i = 0; i < ROUNDS; i++) await round();
    const b = await measure();
    assert.deepEqual(b.card, a.card, 'left behind on the graphics card');
    const grew = b.heap - a.heap;
    assert.ok(grew < MAX_MB, `memory grew ${grew.toFixed(2)} MB, want under ${MAX_MB}`);
    return `${ROUNDS} rounds, ${grew.toFixed(2)} MB, ${JSON.stringify(b.card)}`;
  },
});
