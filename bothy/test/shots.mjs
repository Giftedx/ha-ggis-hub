// Stills for looking at: node test/shots.mjs <outDir> [name...]
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { preview } from 'vite';
const { chromium } = createRequire(import.meta.url)('playwright');
const [out = 'shots', ...only] = process.argv.slice(2);
const server = await preview({ preview: { port: 0 }, logLevel: 'error' });
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ ...(existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {}), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const run = async (name, view, act, q = 2) => {
  if (only.length && !only.includes(name)) return;
  const page = await browser.newPage({ viewport: { width: view[0], height: view[1] }, deviceScaleFactor: Number(process.env.DPR ?? 1), hasTouch: view[0] < 600 });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader/i.test(m.text())) console.log(name, m.type(), m.text().slice(0, 400)); });
  page.on('pageerror', (e) => console.log(name, 'pageerror', e.message));
  await page.goto(`${url}?still&q=${q}`);
  await page.waitForFunction(() => window.bothy, null, { timeout: 60000 });
  const t0 = Date.now();
  await page.evaluate(act);
  await page.evaluate(() => document.getElementById('view').getContext('webgl2').finish());
  await page.screenshot({ path: `${out}/${name}.png`, timeout: 90000 });
  console.log(name, Date.now() - t0, 'ms', JSON.stringify(await page.evaluate(() => window.bothy.state())));
  await page.close();
};
const wait = (n) => `for (let i = 0; i < ${n}; i++) window.bothy.tick(0.05, false); window.bothy.tick(0.016);`;
const D = [1280, 800], P = [390, 844];
await Promise.all([
  run('land', [844, 390], wait(24)),
  run('wide', D, wait(24)),
  run('phone', P, wait(24)),
  run('door', D, `Object.assign(window.bothy.room, { x: -4.9, z: 0.6 }); ${wait(30)}`),
  run('phone-door', P, `Object.assign(window.bothy.room, { x: -4.9, z: 0.6 }); ${wait(40)}`),
]);
await Promise.all([0.35, 0.55, 0.75, 1].map((k) => run(`in${Math.round(k * 100)}`, [720, 450], `Object.assign(window.bothy.room, { x: -5.2, z: -0.4 }); ${wait(20)} window.bothy.enter(); ${wait(Math.round(k * 64))}`)));
await browser.close();
await server.close();
