// Weighs what a visitor downloads, counts what one picture takes to draw, and times how soon there is something to see.
// Limits are in perf-budgets.json.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { report, stage } from './stage.mjs';

const {
  gzip_bytes: weights,
  one_picture: work,
  median_ms: times,
} = JSON.parse(readFileSync('perf-budgets.json', 'utf8'));
const files = readdirSync('dist/assets').map((name) => {
  const body = readFileSync(`dist/assets/${name}`);
  return {
    kind: name.split('.').pop(),
    size: /js|css/.test(name) ? gzipSync(body).length : body.length,
  };
});
const set = await stage();

await report(
  'perf',
  set,
  {
    ...Object.fromEntries(
      Object.entries(weights).map(([kind, most]) => [
        `weight of ${kind}`,
        () => {
          const of = files.filter((f) => kind === 'total' || f.kind === kind),
            size = of.reduce((s, f) => s + f.size, 0);
          assert.ok(of.length > 0, `no ${kind} in dist/assets`);
          assert.ok(size <= most, `${size} bytes, want at most ${most}`);
          return `${size} / ${most}`;
        },
      ])
    ),
    async 'nothing in dist/assets goes unweighed'() {
      for (const f of files) assert.ok(f.kind in weights, `no limit for .${f.kind}`);
    },
    async 'work in one picture, with every shadow drawn afresh'() {
      const page = await set.open({
        search: '?still&q=2',
        viewport: { width: 960, height: 600 },
        ready: false,
      });
      await page.waitForFunction(() => window.bothy, null, { timeout: 60000 });
      const did = await page.evaluate(() => {
        const { bothy } = window;
        for (let i = 0; i < 24; i++) bothy.tick(0.05, false);
        bothy.tick(0.016);
        // While he is on the move the sun's shadows are drawn afresh every time and the fire's
        // every other time, so the heavier of two pictures is the most that one takes.
        const most = { triangles: 0, calls: 0 };
        for (let i = 0; i < 2; i++) {
          bothy.room.vx = 3;
          const was = bothy.state();
          bothy.tick(0.016);
          const now = bothy.state();
          most.triangles = Math.max(most.triangles, now.tris - was.tris);
          most.calls = Math.max(most.calls, now.calls - was.calls);
        }
        return most;
      });
      await page.context().close();
      for (const [k, most] of Object.entries(work)) {
        assert.ok(did[k] > 0, `no ${k} counted`);
        assert.ok(did[k] <= most, `${did[k]} ${k}, want at most ${most}`);
      }
      return JSON.stringify(did);
    },
    async 'time to words, and to the first picture'() {
      const runs = [];
      for (let i = 0; i < 3; i++) {
        const page = await set.open({ search: '?q=0', ready: false });
        await page.waitForFunction(
          () => performance.getEntriesByName('hubFirstFrame').length,
          null,
          {
            timeout: 60000,
          }
        );
        runs.push(
          await page.evaluate(() => ({
            words: performance.getEntriesByName('first-contentful-paint')[0].startTime,
            picture: performance.getEntriesByName('hubFirstFrame')[0].startTime,
          }))
        );
        await page.context().close();
      }
      const out = {};
      for (const [k, most] of Object.entries(times)) {
        out[k] = Math.round(runs.map((r) => r[k]).sort((a, b) => a - b)[1]);
        assert.ok(out[k] <= most, `${k}: ${out[k]} ms, want at most ${most}`);
      }
      return JSON.stringify(out);
    },
  },
  1
);
