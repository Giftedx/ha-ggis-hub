// Pictures of the bothy, for people to look at.
//
//   node scripts/shots.mjs docs [name]       the ones in docs/images/, and the two in public/
//   node scripts/shots.mjs <folder> [name]   working stills, all of them or by name
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { stage } from './stage.mjs';

const [where = 'docs', ...only] = process.argv.slice(2);
const DOCS = where === 'docs';
const IDS = {
  roll: 'roll-n-haggis',
  wild: 'wild-haggis-survivors',
  five: 'just-five-more-minutes',
};
const D = [1280, 800],
  P = [390, 844],
  H = [960, 600];
const stand = (x, z) => ({ x, z });
const doors = (times, view) =>
  Object.fromEntries(
    Object.entries(IDS).flatMap(([name, door]) =>
      times.map((t) => [t === 1 ? name : `${name}${Math.round(t * 100)}`, { view, door, t }])
    )
  );
const BARE = '#stage > :not(canvas) { display: none }';
const CARD = `#stage > :not(canvas, header), .tools { display: none } header { inset: 0; padding: 34px 48px; align-items: start } h1 { font-size: 92px }`;
const SHOTS = DOCS
  ? {
      room: { view: D, up: true, to: 'docs/images/room.jpg' },
      phone: { view: P, to: 'docs/images/phone.jpg' },
      ...Object.fromEntries(
        Object.entries(doors([1], H)).map(([k, s]) => [
          k,
          { ...s, css: BARE, to: `docs/images/behind-${k}.jpg` },
        ])
      ),
      card: { view: [1200, 630], up: true, css: CARD, to: 'public/og.jpg' },
      // Shown to anyone whose machine cannot draw the room.
      bare: { view: [1280, 800], css: BARE, to: 'public/bothy.jpg' },
    }
  : {
      wide: { view: D },
      land: { view: [844, 390] },
      phone: { view: P },
      door: { view: D, at: stand(-4.9, 0.6) },
      'phone-door': { view: P, at: stand(-4.9, 0.6) },
      ...doors([0.35, 0.55, 0.75, 1], [720, 450]),
    };

const set = await stage();
mkdirSync(DOCS ? 'docs/images' : where, { recursive: true });
const take = async (name, { view, at, up, door, t = 1, css, to }) => {
  const page = await set.open({
    at: 'https://elsewhere.example/',
    search: '?still&q=2',
    viewport: { width: view[0], height: view[1] },
    hasTouch: view[0] < 600,
  });
  await page.addStyleTag({ content: `* { transition: none !important } ${css ?? ''}` });
  await page.evaluate(
    ({ at, up, door, steps }) => {
      const { bothy } = window;
      const pass = (n) => {
        for (let i = 0; i < n; i++) bothy.tick(0.05, false);
      };
      if (at) Object.assign(bothy.room, at);
      // Tattie, sitting beside him instead of asleep.
      if (up) bothy.dog.hear(bothy.dog.x, bothy.dog.z, 1);
      pass(up ? 50 : 24);
      if (door) {
        bothy.enter(door);
        pass(steps);
      }
      bothy.tick(0.016);
      document.getElementById('view').getContext('webgl2').finish();
    },
    { at, up, door, steps: Math.round(t * 64) }
  );
  const png = await page.screenshot({ timeout: 90000 });
  await page.context().close();
  await sharp(png)
    .jpeg({ quality: 86, mozjpeg: true })
    .toFile(to ?? `${where}/${name}.jpg`);
  console.log(to ?? name);
};
const queue = Object.entries(SHOTS).filter(([name]) => only.length === 0 || only.includes(name));
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) await take(...next);
  })
);
if (set.problems.length > 0) console.log('The page complained:', set.problems);
await set.close();
process.exit(0);
