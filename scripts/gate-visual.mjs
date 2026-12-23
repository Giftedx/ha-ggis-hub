// Looks at the bothy and says if it has changed: the room, a phone, and what is behind each door,
// against pictures in tests/golden/ that a person has looked at.
//
//   node scripts/gate-visual.mjs            compare
//   node scripts/gate-visual.mjs capture    keep what it looks like now as the reference
//
// Both pictures are shrunk to a grid of a few hundred cells before comparing. Edges and noise
// differ between machines; a missing lantern does not hide in one cell.
import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { report, stage } from './stage.mjs';

const CAPTURE = process.argv[2] === 'capture';
/** Out of 255: the most the whole picture may differ on average, and the most any one cell may. */
const MOST = { overall: 1.5, cell: 14 };
const WIDE = { width: 640, height: 400 };
const SCENES = {
  room: { view: WIDE },
  phone: { view: { width: 300, height: 650 } },
  winter: { view: WIDE, season: 'winter' },
  spring: { view: WIDE, season: 'spring' },
  night: { view: WIDE, season: 'winter', on: 'hogmanay' },
  autumn: { view: WIDE, season: 'autumn' },
  'behind-roll-n-haggis': { view: WIDE, door: 'roll-n-haggis' },
  'behind-wild-haggis-survivors': { view: WIDE, door: 'wild-haggis-survivors' },
  'behind-just-five-more-minutes': { view: WIDE, door: 'just-five-more-minutes' },
};

const set = await stage();
const grid = (picture, { width, height }) =>
  sharp(picture)
    .resize(Math.round(width / 25), Math.round(height / 25), { fit: 'fill' })
    .removeAlpha()
    .raw()
    .toBuffer();

const look = async ({ view, door, season = 'summer', on = '' }) => {
  const page = await set.open({
    at: 'https://elsewhere.example/', // Where the way through a door ends on a card, not in a game.
    search: `?still&q=1&season=${season}&on=${on}`,
    viewport: view,
  });
  await page.addStyleTag({ content: '#stage > :not(canvas) { display: none }' });
  await page.evaluate((id) => {
    const { bothy } = window;
    const pass = (n) => {
      for (let i = 0; i < n; i++) bothy.tick(0.05, false);
    };
    pass(24);
    if (id) {
      bothy.enter(id);
      pass(64);
    }
    bothy.tick(0.016);
    document.getElementById('view').getContext('webgl2').finish();
  }, door);
  const png = await page.locator('#view').screenshot({ timeout: 90000 });
  await page.context().close();
  return png;
};

await report(
  'visual',
  set,
  Object.fromEntries(
    Object.entries(SCENES).map(([name, scene]) => [
      name,
      async () => {
        const file = `tests/golden/${name}.webp`;
        const now = await sharp(await look(scene))
          .webp({ quality: 90 })
          .toBuffer();
        if (CAPTURE) {
          writeFileSync(file, now);
          return `kept as ${file}`;
        }
        assert.ok(existsSync(file), `no ${file}: look at the page, then run with capture`);
        const [a, b] = await Promise.all([grid(now, scene.view), grid(file, scene.view)]);
        let sum = 0,
          worst = 0;
        for (let i = 0; i < a.length; i += 3) {
          const off = [0, 1, 2].reduce((s, k) => s + Math.abs(a[i + k] - b[i + k]), 0) / 3;
          sum += off;
          worst = Math.max(worst, off);
        }
        const mean = sum / (a.length / 3),
          said = `overall ${mean.toFixed(2)}, worst cell ${worst.toFixed(1)}`;
        if (mean > MOST.overall || worst > MOST.cell) {
          writeFileSync(`dist/${name}-now.webp`, now);
          assert.fail(`${said}. See dist/${name}-now.webp`);
        }
        return said;
      },
    ])
  ),
  3
);
