// Plays the built page in a real browser. The physics runs in full; only a few frames are drawn.
import assert from 'node:assert/strict';
import { report, run, stage } from './stage.mjs';

const set = await stage();
const { open } = set;
const at = (page) =>
  page.evaluate(() => {
    const { x, y, z, speed } = window.bothy.room;
    return { x, y, z, speed };
  });
const saved = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const DOORS = [
  ["Roll 'n' Haggis", 'roll-n-haggis', '/roll/'],
  ['Wild Haggis', 'wild-haggis-survivors', '/wild/'],
  ['Five More Minutes', 'just-five-more-minutes', '/just-five-more-minutes/'],
];
const WIDE = { viewport: { width: 1000, height: 640 } };

/** On the hub itself, a door goes straight to its game. */
const goesTo = async (short, id, route) => {
  const page = await open(WIDE);
  await page.getByRole('link', { name: short }).click();
  const left = page.waitForURL((u) => u.pathname === route, { timeout: 60000 });
  await run(page, 7.5).catch(() => undefined); // The page may go before this returns.
  await left;
  assert.equal((await saved(page, 'ggis_hub_save')).doorEntries[id], 1);
};

await report('browser', set, {
  async 'keys roll him, and let go when the window loses focus'() {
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
  ...Object.fromEntries(
    DOORS.map((d) => [`the ${d[0]} door opens on ${d[2]}`, () => goesTo(...d)])
  ),
  async 'a shut door answers, and is remembered'() {
    const page = await open();
    const says = page.locator('#say');
    await page.evaluate(() => window.bothy.room.open.delete('just-five-more-minutes'));
    await page.getByRole('link', { name: /Five More/ }).click();
    await run(page, 5);
    assert.match(await says.textContent(), /FIVE more minutes/);
    const save = await saved(page, 'ggis_hub_save');
    assert.equal(save.visits, 1);
    assert.ok(save.lockedChaps >= 1);
  },
  async 'a phone is warned about a game it cannot play, and can come back'() {
    const page = await open({ hasTouch: true });
    await page.getByRole('link', { name: /Five More/ }).click();
    await run(page, 7.5);
    await page.getByText('It needs a mouse, a keyboard and a wide screen.').waitFor();
    assert.equal(
      await page.getByRole('link', { name: 'Go anyway' }).getAttribute('href'),
      '/just-five-more-minutes/'
    );
    await page.getByRole('button', { name: /Back/ }).click();
    await run(page, 3);
    const p = await at(page);
    assert.ok(Math.abs(p.y) < 0.01 && p.z > -3.4, JSON.stringify(p));
    assert.equal(await page.locator('#arrive').isVisible(), false);
  },
  async 'shown on another site, it links home, and not to a game that is not there yet'() {
    const page = await open({ at: 'https://elsewhere.example/' });
    await page.getByRole('link', { name: 'Wild Haggis' }).click();
    await run(page, 7.5);
    const play = page.getByRole('link', { name: /Play it/ });
    await play.waitFor();
    assert.equal(await play.getAttribute('href'), 'https://ha.ggis.xyz/wild/');
    await page.evaluate(() => window.bothy.tick(0.016)); // Draw a far side once.
    await page.getByRole('button', { name: /Back/ }).click();
    await run(page, 3);
    await page.getByRole('link', { name: /Roll/ }).click();
    await run(page, 7.5);
    await page.getByText('This one opens when the new bothy goes live.').waitFor();
    assert.equal(await play.isVisible(), false);
  },
  async 'it runs by itself, and music and sound stay as they were left'() {
    const page = await open({
      viewport: { width: 200, height: 160 },
      search: '?q=0',
      ready: false,
    });
    const asked = [];
    page.on('request', (r) => {
      if (r.url().includes('/music/')) asked.push(r.url());
    });
    await page.waitForFunction(
      () =>
        performance.getEntriesByName('hubFirstFrame').length > 0 &&
        document.getElementById('say').textContent !== '',
      null,
      { timeout: 60000 }
    );
    await page.locator('#sound').press('Enter');
    assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), 'false');
    assert.deepEqual(asked, [], 'music is not fetched until it is asked for');
    await page.locator('#music').press('Enter');
    await page.waitForFunction(
      () => JSON.parse(localStorage.getItem('ggis_hub_settings'))?.music.enabled
    );
    const kept = await saved(page, 'ggis_hub_settings');
    assert.equal(kept.sfx.enabled, false);
    assert.ok(asked.length > 0);
  },
  async 'less motion: the camera stays put on the way through a door'() {
    const page = await open({ ...WIDE, reducedMotion: 'reduce' });
    await run(page, 1);
    const where = () => page.evaluate(() => window.bothy.camera.position.toArray());
    await page.evaluate(() => window.bothy.enter('wild-haggis-survivors'));
    await run(page, 0.1);
    const a = await where();
    await run(page, 0.5);
    assert.deepEqual(await where(), a);
  },
  async 'no WebGL: the ways in still work'() {
    const page = await open({
      ready: false,
      init: () => {
        HTMLCanvasElement.prototype.getContext = () => null;
      },
    });
    await page.waitForSelector('body.flat');
    for (const [name, , route] of DOORS)
      assert.equal(await page.getByRole('link', { name }).getAttribute('href'), route);
    set.problems.length = 0; // It says why in the console, as it should.
  },
});
