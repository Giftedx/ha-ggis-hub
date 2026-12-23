// Weighs what a visitor downloads, and times how soon there is something to see.
// Limits are in perf-budgets.json.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { report, stage } from './stage.mjs';

const { gzip_bytes: weights, median_ms: times } = JSON.parse(
  readFileSync('perf-budgets.json', 'utf8')
);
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
