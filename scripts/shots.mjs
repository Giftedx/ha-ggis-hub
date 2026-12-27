// Pictures of the bothy, for people to look at.
//
//   node scripts/shots.mjs docs [name]       the ones in docs/images/, src/doors/ and public/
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
/** What is worth seeing at the size of a thumbnail: 11 wide by 14 high. */
const crop = (left, top, width) => ({ left, top, width, height: Math.round((width * 14) / 11) });
const CROPS = { roll: crop(225, 170, 330), wild: crop(590, 724, 194), five: crop(150, 215, 380) };
const BARE = '#stage > :not(canvas) { display: none }';
const CARD = `#stage > :not(canvas, header), .tools { display: none } header { inset: 0; padding: 34px 48px; align-items: start } h1 { font-size: 92px }`;
const SHOTS = DOCS
  ? {
      room: { view: D, up: true, to: 'docs/images/room.jpg' },
      phone: { view: P, to: 'docs/images/phone.jpg' },
      night: {
        view: D,
        up: true,
        css: '#say { visibility: hidden }',
        more: '&on=hogmanay&season=winter',
        to: 'docs/images/night.jpg',
      },
      ...Object.fromEntries(
        Object.entries(doors([1], H)).map(([k, s]) => [
          k,
          { ...s, css: BARE, to: `docs/images/behind-${k}.jpg` },
        ])
      ),
      card: { view: [1200, 630], up: true, css: CARD, to: 'public/og.jpg' },
      // The looks through the doors that the buttons have on them.
      ...Object.fromEntries(
        Object.entries(IDS).map(([k, door]) => [
          `look-${k}`,
          {
            // Photograph the wild haggis while he is still looking through the arch.
            ...(k === 'wild' ? { view: [2560, 1600] } : { view: [660, 840], door }),
            css: BARE,
            crop: CROPS[k],
            to: `src/doors/${door}.webp`,
          },
        ])
      ),
      // Him on a home screen.
      icon: { view: [512, 512], at: stand(0, 2.6), css: BARE, near: [0.5, 0.692, 3.9] },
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
const take = async (name, { view, at, up, door, t = 1, css, crop, near, more = '', to }) => {
  const page = await set.open({
    at: 'https://elsewhere.example/',
    search: `?still&q=2${more}`,
    viewport: { width: view[0], height: view[1] },
    hasTouch: view[0] < 600,
  });
  await page.addStyleTag({ content: `* { transition: none !important } ${css ?? ''}` });
  await page.evaluate(
    ({ at, up, door, steps, near }) => {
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
      if (near) {
        // As if through a long lens: the middle of it, and how many times closer.
        const [x, y, times] = near,
          [w, h] = [innerWidth, innerHeight];
        const corner = [w * (x - 0.5 / times), h * (y - 0.5 / times)];
        bothy.camera.setViewOffset(w, h, ...corner, w / times, h / times);
      }
      bothy.tick(0.016);
      document.getElementById('view').getContext('webgl2').finish();
    },
    { at, up, door, steps: Math.round(t * 64), near }
  );
  const png = await page.screenshot({ timeout: 90000 });
  await page.context().close();
  if (name === 'icon') {
    for (const [file, size] of [
      ['icon-512', 512],
      ['icon-192', 192],
      ['apple-touch-icon', 180],
    ])
      await sharp(png)
        .resize(size)
        .png({ palette: true, quality: 88 })
        .toFile(`public/${file}.png`);
    await sharp('public/favicon.svg', { density: 288 })
      .resize(32)
      .png()
      .toFile('public/favicon.png');
    console.log('icons');
    return;
  }
  const file = to ?? `${where}/${name}.jpg`;
  await (
    file.endsWith('.webp')
      ? sharp(png).extract(crop).resize(132, 168).webp({ quality: 82 })
      : sharp(png).jpeg({ quality: 86, mozjpeg: true })
  ).toFile(file);
  console.log(to ?? name);
};
const queue = Object.entries(SHOTS).filter(
  ([name]) => only.length === 0 || only.some((o) => name.startsWith(o))
);
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) await take(...next);
  })
);
if (set.problems.length > 0) console.log('The page complained:', set.problems);
await set.close();
process.exit(0);
