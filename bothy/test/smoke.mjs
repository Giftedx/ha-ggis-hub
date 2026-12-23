// Drives the built page in a real browser. Physics runs at full length; only a few frames are drawn.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { preview } from 'vite';
const { chromium } = createRequire(import.meta.url)('playwright');
const server = await preview({ preview: { port: 0 }, logLevel: 'error' });
const url = server.resolvedUrls.local[0];
const chrome = existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {};
const browser = await chromium.launch({ ...chrome, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
// The hub's own policy, minus what only makes sense on its host.
const CSP = "default-src 'self'; base-uri 'none'; object-src 'none'; form-action 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; media-src 'self' blob: data:";
const problems = [];
const open = async (opts = {}, search = '?still&q=0', hook = true) => {
  const ctx = await browser.newContext({ viewport: { width: 400, height: 640 }, ...opts });
  const page = await ctx.newPage();
  await page.route('**/*', async (r) => {
    if (r.request().resourceType() !== 'document') return r.continue();
    const res = await r.fetch();
    return r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } });
  });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader|GL Driver/i.test(m.text())) problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto(url + search);
  if (hook) await page.waitForFunction(() => window.bothy, null, { timeout: 60000 });
  return page;
};
const run = (page, secs) => page.evaluate((s) => { for (let i = 0; i < s * 40; i++) window.bothy.tick(1 / 40, false); }, secs);
const at = (page) => page.evaluate(() => { const { x, y, z, speed } = window.bothy.room; return { x, y, z, speed }; });
const said = (page) => page.locator('#say').textContent();

const tests = {
  async 'keys roll him and let go when the window loses focus'() {
    const page = await open();
    const a = await at(page);
    await page.keyboard.down('ArrowRight');
    await run(page, 0.6);
    const b = await at(page);
    assert.ok(b.x > a.x + 1.2, `moved ${b.x - a.x}`);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await run(page, 8);
    assert.ok((await at(page)).speed < 0.2, 'still rolling after blur');
    await page.keyboard.press('Space');
    await run(page, 0.15);
    assert.ok((await at(page)).y > 0.3, 'hop');
  },
  async 'a tap on the floor sends him there'() {
    const page = await open({ hasTouch: true });
    await run(page, 0.1);
    await page.touchscreen.tap(330, 520);
    await run(page, 3);
    const p = await at(page);
    assert.ok(p.x > 0.8 && p.x < 3 && p.z > 2, JSON.stringify(p));
  },
  async 'shut doors answer, and are remembered'() {
    const page = await open();
    await page.getByRole('button', { name: /Five More Minutes/ }).click();
    await run(page, 5);
    assert.match(await said(page), /FIVE more minutes/);
    await page.getByRole('button', { name: /Roll/ }).click();
    await run(page, 6);
    assert.doesNotMatch(await said(page), /FIVE more minutes/);
    const save = await page.evaluate(() => JSON.parse(localStorage.getItem('ggis_hub_save')));
    assert.equal(save.visits, 1);
    assert.ok(save.lockedChaps >= 2);
  },
  async 'the open door goes to the moor and back'() {
    const page = await open();
    await page.getByRole('link', { name: 'Wild Haggis' }).click();
    await run(page, 7.5);
    const play = page.getByRole('link', { name: /Play it/ });
    await play.waitFor();
    assert.equal(await play.getAttribute('href'), 'https://ha.ggis.xyz/wild/');
    await page.evaluate(() => window.bothy.tick(0.016)); // draw the far side once
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('ggis_hub_save')).doorEntries['wild-haggis-survivors']), 1);
    await page.getByRole('button', { name: /Back/ }).click();
    await run(page, 3);
    const p = await at(page);
    assert.ok(Math.abs(p.y) < 0.01 && p.z > -3.4 && !(await play.isVisible()), JSON.stringify(p));
    await page.getByRole('link', { name: 'Wild Haggis' }).click();
    await run(page, 7.5);
    await play.waitFor();
  },
  async 'it runs by itself, with nothing held for the test'() {
    const page = await open({ viewport: { width: 200, height: 160 } }, '?q=0', false);
    await page.locator('#say.on').waitFor({ timeout: 40000 });
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'sound');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), 'false');
  },
  async 'no WebGL: the way in still works'() {
    const ctx = await browser.newContext();
    await ctx.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
    const page = await ctx.newPage();
    await page.goto(url);
    await page.waitForSelector('body.flat');
    assert.equal(await page.getByRole('link', { name: 'Wild Haggis' }).getAttribute('href'), 'https://ha.ggis.xyz/wild/');
  },
};
let failed = 0;
await Promise.all(Object.entries(tests).map(async ([name, fn]) => {
  try { await fn(); console.log('ok  ', name); } catch (e) { failed++; console.log('FAIL', name, '\n    ', e.message.split('\n').slice(0, 4).join('\n     ')); }
}));
if (problems.length) { failed++; console.log('Page complained:', [...new Set(problems)].slice(0, 8)); }
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
