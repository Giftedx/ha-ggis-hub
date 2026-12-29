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
/** Where something in the room is in the picture. */
const onScreen = (page, what) =>
  page.evaluate((what) => {
    const { camera } = window.bothy,
      p = window.bothy[what].face.clone().project(camera);
    return [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight];
  }, what);
const DOORS = [
  ["Roll 'n' Haggis", 'roll-n-haggis', '/roll/'],
  ['Wild Haggis', 'wild-haggis-survivors', '/wild/'],
  ['Five More Minutes', 'just-five-more-minutes', '/just-five-more-minutes/'],
];
const WIDE = { viewport: { width: 1000, height: 640 } };

/** Two seconds of nothing, that any browser can play. */
const silence = (() => {
  const rate = 8000,
    wav = Buffer.alloc(44 + rate * 2, 128);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // Plain samples,
  wav.writeUInt16LE(1, 22); // one channel of them,
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate, 28);
  wav.writeUInt16LE(1, 32); // a byte each.
  wav.writeUInt16LE(8, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(rate * 2, 40);
  return wav;
})();

/** Keeps count of what is drawn in each picture, in `window.pictures`. */
const count = () => {
  window.pictures = [];
  window.drawn = 0;
  const { prototype } = WebGL2RenderingContext;
  for (const what of [
    'drawElements',
    'drawArrays',
    'drawElementsInstanced',
    'drawArraysInstanced',
  ]) {
    const was = prototype[what];
    prototype[what] = function (...how) {
      window.drawn++;
      return was.apply(this, how);
    };
  }
  const size = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'width');
  Object.defineProperty(HTMLCanvasElement.prototype, 'width', {
    ...size,
    set(w) {
      if (this.id === 'view') window.drawn = 0; // This wipes it.
      size.set.call(this, w);
    },
  });
  const next = window.requestAnimationFrame.bind(window);
  let late = 0;
  // `window.slow` milliseconds longer over each, so that a slow machine can be played.
  window.requestAnimationFrame = (then) => next((t) => then(t + (late += window.slow ?? 0)));
  const turn = () => {
    window.pictures.push(window.drawn);
    window.drawn = 0;
    next(turn); // Asked for first, so it is always the first to go.
  };
  next(turn);
};
const firstPicture = (page) =>
  page.waitForFunction(() => performance.getEntriesByName('hubFirstFrame').length > 0, null, {
    timeout: 60000,
  });
const card = async (page, what) => {
  await page.evaluate((what) => {
    const canvas = document.getElementById('view');
    const gl = canvas.getContext('webgl2');
    window.card ??= gl.getExtension('WEBGL_lose_context');
    // The driver can still be finishing a frame when loseContext returns.
    // Restoring before the loss event has been delivered can leave it lost.
    window.cardReady = false;
    const event = what === 'loseContext' ? 'webglcontextlost' : 'webglcontextrestored';
    canvas.addEventListener(event, () => (window.cardReady = true), { once: true });
    window.card[what]();
  }, what);
  await page.waitForFunction(() => window.cardReady, null, { polling: 25 });
};

/** On the hub itself, a door goes straight to its game. */
const goesTo = async (short, id, route, on = WIDE) => {
  const page = await open(on);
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
    await page.touchscreen.tap(322, 484);
    await run(page, 3);
    const p = await at(page);
    assert.ok(p.x > 0.8 && p.x < 3.4 && p.z > 1, JSON.stringify(p));
  },
  async 'a finger kept still keeps him going, as the picture follows him'() {
    const page = await open();
    await run(page, 0.1);
    await page.mouse.move(385, 420);
    const once = await at(page);
    await page.mouse.down();
    await page.waitForTimeout(200);
    await run(page, 1.2);
    const near = await at(page);
    assert.ok(near.x > once.x + 1.5, `got to ${near.x}`);
    await run(page, 2.5);
    const far = await at(page);
    assert.ok(far.x > near.x + 1.2, `from ${near.x} only to ${far.x}`);
    await page.mouse.up();
  },
  async 'a button lets go of the space bar once it is clicked, but not once it is pressed'() {
    const page = await open(WIDE);
    const sound = page.locator('#sound');
    await run(page, 0.5);
    await sound.click();
    assert.equal(await sound.getAttribute('aria-pressed'), 'false');
    await page.keyboard.press('Space');
    await run(page, 0.15);
    assert.ok((await at(page)).y > 0.3, 'it hops');
    assert.equal(await sound.getAttribute('aria-pressed'), 'false', 'and leaves the sound alone');
    await sound.focus();
    await page.keyboard.press('Space');
    assert.equal(await sound.getAttribute('aria-pressed'), 'true');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'sound');
  },
  async 'and so does the button for the book, once the book is shut'() {
    const page = await open(WIDE);
    const isOpen = () => page.evaluate(() => document.getElementById('ledger').open);
    await run(page, 0.5);
    await page.locator('#book').click();
    await page.locator('.shut-book').click();
    await page.keyboard.press('Space');
    await run(page, 0.15);
    assert.equal(await isOpen(), false, 'it stays shut');
    assert.ok((await at(page)).y > 0.3, 'he hops');
    // From the keyboard it is where they left off.
    await page.locator('#book').press('Enter');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'book');
  },
  async 'only the main button of a mouse does anything'() {
    const page = await open(WIDE);
    await run(page, 1);
    const dog = await onScreen(page, 'tattie');
    await page.mouse.click(...dog, { button: 'right' });
    assert.equal(await saved(page, 'ggis_hub_book').then((b) => b.deeds.tattie), undefined);
    await page.mouse.click(...dog);
    await page.getByText('Good dog, Tattie.').waitFor();
  },
  async 'he is not heard rolling while the book is open'() {
    const page = await open({
      viewport: { width: 320, height: 240 },
      search: '?q=0' + '&awake',
      ready: false,
      init: () => {
        const { connect } = AudioNode.prototype;
        AudioNode.prototype.connect = function (to, ...rest) {
          if (this instanceof BiquadFilterNode && Math.round(this.frequency.value) === 240)
            window.rumble = to.gain;
          return connect.call(this, to, ...rest);
        };
      },
    });
    await firstPicture(page);
    await page.keyboard.down('ArrowRight');
    await page.waitForFunction(() => window.rumble?.value > 0.03);
    await page.keyboard.press('b');
    await page.waitForFunction(() => window.rumble.value < 0.002, null, { timeout: 5000 });
    await page.context().close(); // It would go on drawing.
  },
  async 'words go up out of the way when he is standing where they would be'() {
    const page = await open(WIDE);
    const say = page.locator('#say');
    const chap = async (x, z) => {
      await page.evaluate(
        ([x, z]) => Object.assign(window.bothy.room, { x, z, vx: 0, vz: 0 }),
        [x, z]
      );
      await run(page, 1);
      await page.evaluate(() => window.bothy.room.happenings.push({ kind: 'house', ring: 0 }));
      await run(page, 0.1);
      return say.evaluate((p) => p.classList.contains('up'));
    };
    assert.equal(await chap(0, 3.3), true);
    assert.equal(await chap(0, -1), false);
  },
  ...Object.fromEntries(
    DOORS.map((d) => [`the ${d[0]} door opens on ${d[2]}`, () => goesTo(...d)])
  ),
  async 'anyone in a hurry can be: a second click goes straight there, and a tap speeds him in'() {
    const page = await open(WIDE);
    const roll = page.getByRole('link', { name: "Roll 'n' Haggis" });
    await roll.click();
    await run(page, 0.3);
    await roll.dblclick(); // And once more, for luck.
    await page.waitForURL('**/roll/', { timeout: 20000 });
    assert.equal((await saved(page, 'ggis_hub_save')).doorEntries['roll-n-haggis'], 1);
    const slow = await open({ at: 'https://elsewhere.example/' });
    await slow.evaluate(() => window.bothy.enter('wild-haggis-survivors'));
    await run(slow, 0.2);
    await slow.mouse.click(200, 200);
    await run(slow, 1.3);
    assert.equal(await slow.locator('#arrive').isVisible(), true);
  },
  async 'a page made four times bigger still fits, and says one thing at a time'() {
    const page = await open({
      viewport: { width: 320, height: 256 },
      search: '?still=opening&q=0',
    });
    // How to roll him, which is the longest thing it says.
    await run(page, 3);
    await page.waitForFunction(
      () =>
        !document.body.classList.contains('title') &&
        document.querySelector('#say.on') &&
        document.getAnimations().every((a) => a.playState !== 'running')
    );
    const outside = await page.evaluate(() =>
      [...document.querySelectorAll('h1, #doors > *, .tools button, #say')]
        .filter((e) => {
          const r = e.getBoundingClientRect();
          return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight;
        })
        .map((e) => e.textContent)
    );
    assert.deepEqual(outside, []);
    const say = await page.locator('#say').boundingBox();
    const name = await page.locator('h1').boundingBox();
    const board = await page.locator('#doors > *').first().boundingBox();
    assert.ok(
      say.y >= name.y + name.height && say.y + say.height <= board.y,
      `words over words: ${JSON.stringify([name, say, board])}`
    );
  },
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
  async 'a game that does not answer leaves a way back'() {
    const page = await open(WIDE);
    await page.route('**/wild/', (r) => r.fulfill({ status: 204 })); // It never comes.
    await page.evaluate(() => window.bothy.enter('wild-haggis-survivors'));
    await run(page, 4);
    await page.getByText('It’s taking its time to answer.').waitFor({ timeout: 20000 });
    assert.equal(
      await page.getByRole('link', { name: 'Try again' }).getAttribute('href'),
      '/wild/'
    );
    await page.getByRole('button', { name: /Back/ }).click();
    // He is back, so the next time the page opens he has not just come out of there.
    assert.ok(!(await page.evaluate(() => sessionStorage.getItem('ggis_hub_last_door'))), 'note');
    await run(page, 2);
    assert.equal(await page.locator('#arrive').isVisible(), false);
    await page.locator('#book').waitFor(); // It fades in.
    const p = await at(page);
    assert.ok(Math.abs(p.y) < 0.01 && p.z > -3, `he is back in the room: ${JSON.stringify(p)}`);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'view');
  },
  async 'keys pressed on the way through a door are not kept for when he is back'() {
    const page = await open({ ...WIDE, at: 'https://elsewhere.example/' });
    await page.evaluate(() => window.bothy.enter('wild-haggis-survivors'));
    await page.keyboard.press('Space'); // To hurry.
    // And again, until there is a button to press. Nothing in the room is to answer.
    while (!(await page.locator('#arrive').isVisible())) {
      await page.keyboard.press('Enter');
      await run(page, 0.1);
    }
    assert.deepEqual(Object.keys((await saved(page, 'ggis_hub_book')).deeds), [
      'wild-haggis-survivors',
    ]);
    await page.getByRole('button', { name: /Back/ }).click();
    await run(page, 0.05);
    assert.equal(await page.evaluate(() => window.bothy.room.grounded), true, 'he does not hop');
  },
  'a phone goes straight in too, and it is for the game to say if it wants turning': () =>
    goesTo(...DOORS[2], { hasTouch: true }),
  async 'shown on another site, it links home to the games'() {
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
    await play.waitFor();
    assert.equal(await play.getAttribute('href'), 'https://ha.ggis.xyz/roll/');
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
  async 'the first visit opens on the window, and draws back as the doors open'() {
    const look = (page) =>
      page.evaluate(() => ({ z: window.bothy.camera.position.z, ajar: window.bothy.state().ajar }));
    const page = await open({ ...WIDE, search: '?still=opening&q=0' });
    await run(page, 0.1);
    const first = await look(page);
    assert.ok(first.z < 2, `starts close to the window: ${first.z}`);
    assert.ok(Math.max(...first.ajar) < 0.1, `with the doors shut: ${first.ajar}`);
    await run(page, 6);
    const then = await look(page);
    assert.ok(then.z > 5, `ends well back: ${then.z}`);
    assert.ok(Math.min(...then.ajar) > 0.55, `with the doors open: ${then.ajar}`);
    // In a hurry: a door asked for during the opening is gone through all the same.
    const quick = await open({ ...WIDE, search: '?still=opening&q=0' });
    await quick.getByRole('link', { name: 'Wild Haggis' }).click();
    await run(quick, 8).catch(() => {});
    await quick.waitForURL('**/wild/', { timeout: 20000 });
    const calm = await open({ ...WIDE, search: '?still=opening&q=0', reducedMotion: 'reduce' });
    await run(calm, 0.1);
    assert.ok((await look(calm)).z > 5, 'not shown to anyone who asks for less motion');
  },
  async 'things answer when they are bumped, and a good stone is noticed'() {
    const page = await open();
    await page.evaluate(() => {
      const { room } = window.bothy;
      Object.assign(room, { x: 5.2, z: 0.4, vx: 1.5, vz: -5 });
      room.happenings.push({ kind: 'land', force: 6 });
    });
    await run(page, 1.5);
    await page.evaluate(() => {
      window.bothy.room.happenings.push({ kind: 'house', ring: 0 });
    });
    const heard = await page.evaluate(() => {
      window.bothy.tick(0.016); // Dust, plates, lanterns and all.
      return document.getElementById('say').textContent;
    });
    assert.match(heard, /On the button/);
  },
  async 'the first time back from a game, he puts something from it on the mantel'() {
    const page = await open({ ...WIDE, at: 'https://elsewhere.example/' });
    const kept = () => page.evaluate(() => window.bothy.state().kept);
    assert.deepEqual(await kept(), []);
    const there = async (name) => {
      await page.getByRole('link', { name }).click();
      await run(page, 7.5);
      await page.getByRole('button', { name: /Back/ }).click();
      await run(page, 3);
    };
    await there('Wild Haggis');
    assert.deepEqual(await kept(), ['wild-haggis-survivors']);
    await page.getByText('He’s brought back a clockwork cousin.').waitFor();
    await there(/Roll/);
    await there(/Five More/);
    assert.equal((await kept()).length, 3);
    // And they are still there the next day, with a word for whoever has come back.
    await page.evaluate(() => sessionStorage.clear());
    await page.goto('https://elsewhere.example/?still&q=0&on=burns');
    await page.waitForFunction(() => window.bothy);
    assert.equal((await kept()).length, 3);
    await page.getByText('sonsie face').waitFor();
    await run(page, 0.2);
    await page.evaluate(() => window.bothy.tick(0.016)); // Draw the lot.
  },
  async 'a game is sent for while he is still on his way to it'() {
    const page = await open(WIDE);
    const asked = [];
    page.on('request', (r) => asked.push(new URL(r.url()).pathname));
    await page.route('**/roll/', (r) =>
      r.fulfill({
        contentType: 'text/html',
        body: '<title>A game</title><script type="module" src="./assets/game.js"></script>',
      })
    );
    await page.route('**/roll/assets/game.js', (r) =>
      r.fulfill({ contentType: 'text/javascript', body: '' })
    );
    assert.ok(!asked.includes('/roll/'), 'not before it is wanted');
    const sent = page.waitForRequest('**/roll/assets/game.js', { timeout: 20000 });
    await page.getByRole('link', { name: /Roll/ }).click();
    await sent;
    assert.equal(new URL(page.url()).pathname, '/');
  },
  async 'it says what a game is on the way up to its door'() {
    const page = await open();
    await page.evaluate(() => Object.assign(window.bothy.room, { x: 4.2, z: -1.5 }));
    await page.keyboard.down('ArrowUp');
    await run(page, 0.1);
    assert.match(await page.locator('#say').textContent(), /Mudwick/);
  },
  async 'a door that is pointed at opens wider, and the pointer shows what will answer'() {
    const page = await open(WIDE);
    const five = () => page.evaluate(() => window.bothy.state().ajar.at(-1));
    const cursor = () => page.locator('#view').evaluate((v) => v.style.cursor);
    await run(page, 2);
    const before = await five();
    await page.getByRole('link', { name: 'Five More' }).focus();
    await run(page, 1);
    assert.ok((await five()) > before + 0.1, `focus: ${before} to ${await five()}`);
    await page.locator('#music').focus();
    await run(page, 2);
    assert.ok((await five()) < before + 0.03, 'it swings back');
    await page.mouse.move(742, 352);
    assert.equal(await cursor(), 'pointer');
    await run(page, 1);
    assert.ok((await five()) > before + 0.1, 'the door itself');
    await page.mouse.move(150, 530);
    assert.equal(await cursor(), '', 'but not the floor');
  },
  async 'Tattie sleeps until there is company, keeps him it, and waits at a door for him'() {
    const page = await open(WIDE);
    const dog = () =>
      page.evaluate(() => {
        const { dog, room } = window.bothy;
        const by = Math.hypot(dog.x - room.x, dog.z - room.z);
        return { asleep: dog.sleeping, sit: dog.sit, by, x: dog.x, z: dog.z };
      });
    await run(page, 1);
    assert.equal((await dog()).asleep, true);
    // A clap.
    const face = await onScreen(page, 'tattie');
    await page.mouse.move(...face);
    assert.equal(await page.locator('#view').evaluate((v) => v.style.cursor), 'pointer');
    await page.mouse.click(...face);
    await page.getByText('Good dog, Tattie.').waitFor();
    await page.keyboard.down('ArrowLeft');
    await run(page, 1.4);
    await page.keyboard.up('ArrowLeft');
    await run(page, 8);
    const near = await dog();
    assert.ok(!near.asleep && near.by < 2.4, JSON.stringify(near));
    await page.getByText('She thinks he smells delicious.').waitFor();
    await page.evaluate(() => window.bothy.tick(0.016)); // Draw her up and about.
    // And back from a game, she is where he left her.
    await page.evaluate(() =>
      sessionStorage.setItem('ggis_hub_last_door', 'just-five-more-minutes')
    );
    await page.reload();
    await page.waitForFunction(() => window.bothy);
    const back = await dog();
    assert.ok(back.x > 2.4 && back.sit === 1 && !back.asleep, JSON.stringify(back));
  },
  async 'the wireless on the dresser is a switch for the music'() {
    const page = await open({
      ...WIDE,
      init: () => {
        let still = true;
        Object.defineProperty(HTMLMediaElement.prototype, 'paused', { get: () => still });
        for (const what of ['play', 'pause'])
          HTMLMediaElement.prototype[what] = async function () {
            still = what === 'pause';
            this.dispatchEvent(new Event(what));
          };
      },
    });
    await run(page, 1);
    const knob = await onScreen(page, 'wireless');
    await page.mouse.click(...knob);
    await page.waitForSelector('#music[aria-pressed=true]');
    await run(page, 0.5);
    await page.evaluate(() => window.bothy.tick(0.016)); // The dial, lit.
    await page.mouse.click(...knob);
    await page.waitForSelector('#music[aria-pressed=false]');
  },
  async 'the tune stops while the page is put away, and carries on after'() {
    const page = await open({
      init: () => {
        window.heard = [];
        let still = true;
        Object.defineProperty(HTMLMediaElement.prototype, 'paused', { get: () => still });
        for (const what of ['play', 'pause'])
          HTMLMediaElement.prototype[what] = async function () {
            still = what === 'pause';
            window.tune = this;
            window.heard.push(what);
          };
      },
    });
    const turn = (hidden) =>
      page.evaluate((hidden) => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
        document.dispatchEvent(new Event('visibilitychange'));
      }, hidden);
    await turn(true);
    await turn(false);
    assert.ok(!(await page.evaluate(() => window.heard)).includes('play'), 'never unasked');
    await page.locator('#music').press('Enter');
    await page.waitForSelector('#music[aria-pressed=true]');
    await turn(true);
    await turn(false);
    assert.deepEqual((await page.evaluate(() => window.heard)).slice(-3), [
      'play',
      'pause',
      'play',
    ]);
    // One runs on into the next, and that is where it is taken up again.
    const kept = await page.evaluate(() => {
      window.tune.dispatchEvent(new Event('ended'));
      return JSON.parse(localStorage.getItem('ggis_hub_settings')).music;
    });
    assert.deepEqual(kept, { enabled: true, trackIndex: 1 });
    // Stopped from somewhere else: headphones, or a lock screen.
    await page.evaluate(() => window.tune.dispatchEvent(new Event('pause')));
    await page.waitForSelector('#music[aria-pressed=false]');
    // Started and stopped there while the page was away: the last word was to stop.
    await turn(true);
    await page.evaluate(() => {
      for (const what of ['play', 'pause']) {
        void window.tune[what]();
        window.tune.dispatchEvent(new Event(what));
      }
    });
    await turn(false);
    assert.equal((await page.evaluate(() => window.heard)).at(-1), 'pause');
  },
  async 'music that would not load can be asked for again'() {
    const page = await open(WIDE);
    const music = page.locator('#music');
    let there = false;
    await page.route('**/music/*', (route) =>
      there ? route.fulfill({ contentType: 'audio/wav', body: silence }) : route.abort()
    );
    await music.click();
    await page.getByText('The piper’s not in.').waitFor();
    assert.equal(await music.getAttribute('aria-pressed'), 'false');
    assert.equal((await saved(page, 'ggis_hub_settings')).music.enabled, false);
    there = true;
    await music.click();
    await page.waitForFunction(
      () => JSON.parse(localStorage.getItem('ggis_hub_book')).deeds.tune !== undefined
    );
    assert.equal(await music.getAttribute('aria-pressed'), 'true');
    // The browser says so in the console, as it should.
    const said = set.problems.findIndex((p) => p.includes('ERR_FAILED'));
    if (said >= 0) set.problems.splice(said, 1);
  },
  async 'a queued hop stays behind when the window loses focus'() {
    const page = await open();
    await page.keyboard.press('Space');
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await run(page, 0.15);
    assert.equal(await page.evaluate(() => window.bothy.room.grounded), true);
    await page.keyboard.press('Space');
    await run(page, 0.15);
    assert.ok((await at(page)).y > 0.3);
  },
  async 'the picture comes back if the card is taken away'() {
    const page = await open({ search: '?still', isolate: true });
    const lost = await page.evaluate(async () => {
      const view = document.getElementById('view'),
        card = view.getContext('webgl2').getExtension('WEBGL_lose_context'),
        next = (what) => new Promise((go) => view.addEventListener(what, go, { once: true }));
      window.bothy.tick(0.016);
      const gone = next('webglcontextlost');
      card.loseContext();
      await gone;
      window.bothy.tick(0.016);
      await new Promise((go) => setTimeout(go, 50));
      const back = next('webglcontextrestored');
      card.restoreContext();
      await back;
      window.bothy.tick(0.016);
      return view.getContext('webgl2').isContextLost();
    });
    assert.equal(lost, false);
    // A resize releases the old render targets and used to delete stale GL objects.
    await page.setViewportSize({ width: 720, height: 480 });
    await page.waitForFunction(() => window.innerWidth === 720);
    const error = await page.evaluate(() => {
      window.bothy.tick(0.016);
      return document.querySelector('#view').getContext('webgl2').getError();
    });
    assert.equal(error, 0);
    await page.waitForFunction(() => {
      const source = document.querySelector('#view');
      const gl = source.getContext('webgl2');
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      if (!info || !/SwiftShader/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))) return true;
      const screen = source.nextElementSibling;
      if (screen.width !== source.width || screen.height !== source.height) return false;
      const data = screen.getContext('2d').getImageData(0, 0, screen.width, screen.height).data;
      return data.some((v, i) => i % 4 !== 3 && v > 90);
    });
    await page.context().close(); // It would go on drawing.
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
  async 'the name is the whole page until there is a room to see, and then gets out of the way'() {
    const name = (page) => page.locator('h1').boundingBox();
    const titled = (page) => page.evaluate(() => document.body.classList.contains('title'));
    const page = await open({ ...WIDE, search: '?still=opening&q=0' });
    await run(page, 0.2);
    assert.equal(await titled(page), true);
    const big = await name(page);
    assert.ok(big.width > 300 && big.x > 200, JSON.stringify(big));
    await run(page, 2);
    assert.equal(await titled(page), false);
    await page.waitForFunction(() => document.querySelector('h1').getBoundingClientRect().x < 40);
    // Not for anyone on their way back from a game.
    await page.evaluate(() => sessionStorage.setItem('ggis_hub_last_door', 'roll-n-haggis'));
    await page.reload();
    await page.waitForFunction(() => window.bothy);
    assert.equal(await titled(page), false);
  },
  async 'a phone is shown every door before it is left with him'() {
    const page = await open({
      viewport: { width: 390, height: 844 },
      search: '?still=opening&q=0',
      hasTouch: true,
    });
    const seen = new Set();
    for (let i = 0; i < 40; i++) {
      await run(page, 0.2);
      for (const id of await page.evaluate(() => {
        const { camera, room, state } = window.bothy,
          { ajar } = state();
        camera.updateMatrixWorld();
        return [...room.open].filter((id, i) => {
          const p = window.bothy.doorAt(id).project(camera);
          return p.z < 1 && Math.abs(p.x) < 0.8 && ajar[i] > 0.1;
        });
      }))
        seen.add(id);
    }
    assert.equal(seen.size, 3, [...seen].join());
  },
  async 'the book keeps what was done, and starts clean when it is asked twice'() {
    const page = await open(WIDE);
    await run(page, 0.2);
    await page.evaluate(() => window.bothy.greet());
    await page.getByText('In the book: Had a word with the coo').waitFor();
    assert.match((await saved(page, 'ggis_hub_book')).deeds.coo, /^\d{4}-\d\d-\d\d$/);
    assert.match(await page.locator('#book').getAttribute('class'), /new/);

    // Open on the table, it can be read, and he does not go rolling about behind it.
    const was = await at(page);
    await page.keyboard.press('b');
    const pages = page.getByRole('dialog', { name: 'The Bothy Book' });
    await pages.getByText('1 of 12 written in').waitFor();
    assert.equal(await pages.locator('li').count(), 12);
    assert.equal(await pages.locator('li.done').count(), 1);
    await page.keyboard.down('ArrowRight');
    await run(page, 0.5);
    await page.keyboard.up('ArrowRight');
    assert.equal((await at(page)).x, was.x);
    await page.keyboard.press('Escape');
    await pages.waitFor({ state: 'hidden' });
    assert.doesNotMatch((await page.locator('#book').getAttribute('class')) ?? '', /new/);

    await page.reload();
    await page.waitForFunction(() => window.bothy);
    // From across the room, too.
    await run(page, 0.1);
    await page.mouse.click(...(await onScreen(page, 'ledger')));
    await pages.getByText('1 of 12 written in').waitFor();
    await pages.getByRole('button', { name: 'Start a clean book' }).click();
    assert.equal(await pages.locator('li.done').count(), 1);
    await pages.getByRole('button', { name: /can’t be undone/ }).click();
    await page.waitForFunction(() => window.bothy?.room && !document.querySelector('.done'));
    assert.deepEqual((await saved(page, 'ggis_hub_book')).deeds, {});
    assert.equal((await saved(page, 'ggis_hub_save')).visits, 1);
  },
  async 'the room is as he left it when he comes home, until the book is emptied'() {
    const page = await open(WIDE);
    const lying = () => page.evaluate(() => window.bothy.room.loose.map((t) => [t.x, t.z]));
    const tidy = await lying();
    await page.evaluate(() => {
      const [neep, , , , stone] = window.bothy.room.loose;
      Object.assign(neep, { x: 1.5, z: 3 });
      Object.assign(stone, { x: 3.2, z: 2.2 });
    });
    const left = await lying();
    const home = async () => {
      await page.goto(new URL('/wild/', page.url()).href).catch(() => undefined);
      await page.goto(new URL('/?still&q=0&season=winter', page.url()).href);
      await page.waitForFunction(() => window.bothy);
    };
    await home();
    assert.notDeepEqual(left, tidy);
    assert.deepEqual(await lying(), left);
    // Somebody who has been before hears what is out of the window.
    await home();
    await home();
    await home();
    await home();
    await page.getByText('Snow on the hills.').waitFor();
    await page.keyboard.press('b');
    await page.getByRole('button', { name: 'Start a clean book' }).click();
    await page.evaluate(() => (window.bothy = null));
    await page.getByRole('button', { name: /can’t be undone/ }).click();
    await page.waitForFunction(() => window.bothy);
    assert.deepEqual(await lying(), tidy);
  },
  async 'a postcard is painted, kept, and the room is as it was'() {
    const page = await open({ viewport: { width: 320, height: 568 } });
    // Enter should save the card even when the browser offers native sharing.
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'canShare', { value: () => true });
    });
    await page.evaluate(() => window.bothy.did('coo'));
    const size = () => page.evaluate(() => [window.view.width, window.view.height]);
    const was = await size();
    await page.keyboard.press('b');
    await page.getByRole('button', { name: 'Make a postcard' }).press('Enter');
    const card = page.getByRole('img', { name: /The bothy as it is now/ });
    await card.waitFor({ timeout: 60000 });
    const drawn = await card.evaluate(async (e) => {
      await e.decode();
      const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      Object.assign(c.canvas, { width: 1500, height: 1000 });
      c.drawImage(e, 0, 0);
      const at = (x, y) => [...c.getImageData(x, y, 1, 1).data];
      return { size: [e.naturalWidth, e.naturalHeight], edge: at(8, 8), sun: at(750, 300) };
    });
    assert.deepEqual(drawn.size, [1500, 1000]);
    assert.ok(drawn.edge[0] > 235, `the edge is paper: ${drawn.edge}`);
    assert.ok(drawn.sun[0] > 120, `the lights are up: ${drawn.sun}`);
    assert.deepEqual(await size(), was);
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Keep it');
    const [kept] = await Promise.all([
      page.waitForEvent('download'),
      page.keyboard.press('Enter'), // The way to keep it is in hand already.
    ]);
    assert.equal(kept.suggestedFilename(), 'frae-the-bothy.jpg');
    await page.getByRole('button', { name: 'Back to the book' }).click();
    await page.getByText('1 of 12 written in').waitFor();
  },
  async 'everything in the book can be done by rolling about'() {
    const page = await open(WIDE);
    // Each from where somebody could have rolled to, at a speed he can reach.
    const roll = (x, z, vx, vz, secs) =>
      page
        .evaluate(
          ([x, z, vx, vz]) => Object.assign(window.bothy.room, { x, z, vx, vz }),
          [x, z, vx, vz]
        )
        .then(() => run(page, secs));
    await roll(5.1, -0.2, 5.5, -5.5, 1); // the dresser
    await roll(-6, 0.55, -5, 0, 1); // the barrel
    await roll(0, -1.7, 0, -6, 1); // the fire
    const deeds = async () => Object.keys((await saved(page, 'ggis_hub_book')).deeds);
    for (const d of ['plates', 'barrel', 'hot']) assert.ok((await deeds()).includes(d), d);
    await page.evaluate(() => {
      const { room } = window.bothy,
        neep = room.loose.find((l) => l.kind === 'neep');
      Object.assign(neep, { x: 0, z: -2.5, vx: 0, vz: -4 });
    });
    await run(page, 2);
    assert.ok((await deeds()).includes('neep'), 'neep');
    // Sat on the rug, once he has been somewhere.
    await page.keyboard.down('ArrowLeft');
    await run(page, 0.2);
    await page.keyboard.up('ArrowLeft');
    await roll(-0.9, -1.4, 0, 0, 23);
    assert.ok((await deeds()).includes('rest'), 'rest');
  },
  async 'keys can use whatever he is beside'() {
    const page = await open(WIDE);
    const deeds = async () => Object.keys((await saved(page, 'ggis_hub_book'))?.deeds ?? {});
    const beside = async (x, z) => {
      await page.evaluate(
        ([x, z]) => Object.assign(window.bothy.room, { x, z, vx: 0, vz: 0 }),
        [x, z]
      );
      await run(page, 0.1);
      await page.keyboard.press('e');
    };
    await beside(1.4, -1.9);
    assert.deepEqual(await deeds(), ['coo']);
    await page.locator('#sound').press('Enter'); // A switch in hand does not get in the way.
    await beside(1.9, 0.3); // Nothing here but her.
    assert.ok((await deeds()).includes('tattie'), 'tattie');
    await beside(2.6, -1.9);
    await page.getByRole('dialog', { name: 'The Bothy Book' }).waitFor();
  },
  async 'a full book gets him the festival partyhat, for good'() {
    const page = await open({
      ...WIDE,
      init: () => {
        const ids = `roll-n-haggis wild-haggis-survivors just-five-more-minutes tattie neep hot plates barrel stone tune rest`;
        window.fill = ids.split(' ');
      },
    });
    await run(page, 0.1);
    const crown = () => page.evaluate(() => window.bothy.haggis.festive);
    assert.equal(await crown(), false);
    await page.evaluate(() => {
      for (const id of window.fill) window.bothy.did(id);
    });
    assert.equal(await crown(), false);
    await page.evaluate(() => window.bothy.greet());
    assert.equal(await crown(), true);
    await page.getByText('That’s the book full.').waitFor();
    // Night falls for him, and it is dawn again after.
    const dark = () => page.evaluate(() => window.bothy.state().dark);
    const pass = (secs) =>
      page.evaluate((n) => {
        for (let i = 0; i < n; i++) window.bothy.tick(0.05, false);
      }, secs * 20);
    await pass(15);
    assert.equal(await dark(), 1);
    await run(page, 0.1);
    await pass(60);
    assert.equal(await dark(), 0);
    await page.reload();
    await page.waitForFunction(() => window.bothy);
    assert.equal(await crown(), true);
    assert.equal(await dark(), 0);
    // It can be had again from the book.
    await page.locator('#book').click();
    await page.getByRole('button', { name: 'Bring on the night' }).click();
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await pass(15);
    assert.equal(await dark(), 1);
  },
  async 'if he reads the book just then, the fuss about filling it waits until it is shut'() {
    const page = await open({ ...WIDE, at: 'https://elsewhere.example/' });
    await page.evaluate(() => {
      const ids = `tattie neep hot plates barrel stone tune rest wild-haggis-survivors just-five-more-minutes`;
      for (const id of ids.split(' ')) window.bothy.did(id);
      window.bothy.greet();
    });
    // There is one thing left to do, and he goes and does it.
    await page.getByRole('link', { name: /Roll/ }).click();
    await run(page, 7.5);
    await page.getByRole('button', { name: /Back/ }).click();
    await page.locator('#book').click();
    await page.waitForTimeout(7500);
    const fuss = page.getByText('That’s the book full.');
    assert.equal(await fuss.count(), 0);
    await page.getByRole('button', { name: 'Close' }).click();
    await fuss.waitFor({ timeout: 5000 });
  },
  async 'a book from a later version is left as it is'() {
    const later = '{"schema":2,"deeds":["who knows"]}';
    const page = await open({
      ...WIDE,
      init: () => localStorage.setItem('ggis_hub_book', '{"schema":2,"deeds":["who knows"]}'),
    });
    await run(page, 0.1);
    await page.evaluate(() => window.bothy.greet());
    assert.equal(await page.evaluate(() => localStorage.getItem('ggis_hub_book')), later);
  },
  async 'no room left to keep things: it is written down once, until the page is shut'() {
    const page = await open({
      ...WIDE,
      init: () => {
        Storage.prototype.setItem = () => {
          throw new DOMException('full', 'QuotaExceededError');
        };
      },
    });
    await run(page, 0.1);
    await page.evaluate(() => window.bothy.greet());
    await page.getByText('In the book: Had a word with the coo').waitFor();
    await page.evaluate(() => {
      document.querySelector('#slip').textContent = '';
      window.bothy.greet();
    });
    assert.equal(await page.locator('#slip').textContent(), '');
    await page.locator('#book').click();
    await page.getByText('1 of 12 written in').waitFor();
  },
  async 'nowhere to keep things: it all works until the page is shut'() {
    const page = await open({
      ...WIDE,
      init: () => {
        for (const k of ['localStorage', 'sessionStorage'])
          Object.defineProperty(window, k, {
            get() {
              throw new DOMException('blocked', 'SecurityError');
            },
          });
      },
    });
    await run(page, 0.1);
    await page.evaluate(() => window.bothy.greet());
    await page.locator('#book').click();
    await page.getByText('1 of 12 written in').waitFor();
  },
  async 'a card that stays away leaves the plain page, and the room is back when it is'() {
    const page = await open({ ...WIDE, search: '?q=0' + '&awake', ready: false, isolate: true });
    await page.waitForFunction(
      () => performance.getEntriesByName('hubFirstFrame').length > 0,
      null,
      {
        timeout: 60000,
      }
    );
    const lose = (what) =>
      page.evaluate((what) => {
        const gl = document.getElementById('view').getContext('webgl2');
        window.card ??= gl.getExtension('WEBGL_lose_context');
        window.card[what]();
      }, what);
    const flat = () => page.evaluate(() => document.body.classList.contains('flat'));
    await lose('loseContext');
    await page.waitForSelector('body.flat', { timeout: 20000 });
    // The doors are plain links until then.
    const [name, , route] = DOORS[0];
    assert.equal(await page.getByRole('link', { name }).getAttribute('href'), route);
    await lose('restoreContext');
    await page.waitForFunction(() => !document.body.classList.contains('flat'));
    assert.equal(await flat(), false);
    set.problems.splice(0); // It says so in the console, as it should.
    await page.context().close(); // It would go on drawing.
  },
  async 'music does not start again on the plain page, where nothing can stop it'() {
    const page = await open({
      isolate: true,
      ...WIDE,
      search: '?q=0' + '&awake',
      ready: false,
      init: () => {
        const { play } = HTMLMediaElement.prototype;
        HTMLMediaElement.prototype.play = function () {
          window.tune = this;
          return play.call(this);
        };
      },
    });
    await page.route('**/music/*', (r) => r.fulfill({ contentType: 'audio/wav', body: silence }));
    await page.waitForFunction(
      () => performance.getEntriesByName('hubFirstFrame').length > 0,
      null,
      { timeout: 60000 }
    );
    const turn = (hidden) =>
      page.evaluate((hidden) => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
        document.dispatchEvent(new Event('visibilitychange'));
      }, hidden);
    await page.locator('#music').press('Enter');
    await page.waitForFunction(() => window.tune && !window.tune.paused);
    await turn(true);
    await page.evaluate(() =>
      document
        .getElementById('view')
        .getContext('webgl2')
        .getExtension('WEBGL_lose_context')
        .loseContext()
    );
    await page.waitForSelector('body.flat', { timeout: 20000 });
    await turn(false);
    assert.equal(await page.evaluate(() => window.tune.paused), true);
    set.problems.splice(0); // It says so in the console, as it should.
    await page.context().close(); // It would go on drawing.
  },
  async 'music and the dark behind the room come back with the graphics card'() {
    const page = await open({
      isolate: true,
      ...WIDE,
      search: '?q=0' + '&awake',
      ready: false,
      init: () => {
        const { play } = HTMLMediaElement.prototype,
          { clearColor } = WebGL2RenderingContext.prototype;
        HTMLMediaElement.prototype.play = function () {
          window.tune = this;
          return play.call(this);
        };
        window.colours = new Set();
        WebGL2RenderingContext.prototype.clearColor = function (...rgba) {
          window.colours.add(rgba.map((v) => v.toFixed(3)).join());
          return clearColor.apply(this, rgba);
        };
      },
    });
    await page.route('**/music/*', (r) => r.fulfill({ contentType: 'audio/wav', body: silence }));
    await firstPicture(page);
    const colours = () => page.evaluate(() => [...window.colours].sort());
    const before = await colours();
    await page.locator('#music').press('Enter');
    await page.waitForFunction(() => window.tune && !window.tune.paused);
    await card(page, 'loseContext');
    await page.waitForSelector('body.flat', { timeout: 20000 });
    assert.equal(await page.evaluate(() => window.tune.paused), true);
    await page.evaluate(() => window.colours.clear());
    await card(page, 'restoreContext');
    await page.waitForFunction(() => !window.tune.paused);
    assert.equal(await page.locator('#music').getAttribute('aria-pressed'), 'true');
    await page.waitForTimeout(500);
    const after = await colours();
    for (const c of before) assert.ok(after.includes(c), `${c} of ${before.join(' ')}`);
    // Stopped by hand, it stays stopped.
    await page.locator('#music').press('Enter');
    await page.waitForFunction(() => window.tune.paused);
    await card(page, 'loseContext');
    await page.waitForFunction(() => document.body.classList.contains('flat'), null, {
      timeout: 20000,
    });
    await card(page, 'restoreContext');
    await page.waitForFunction(() => !document.body.classList.contains('flat'));
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.tune.paused), true);
    set.problems.splice(0); // It says so in the console, as it should.
    await page.context().close(); // It would go on drawing.
  },
  async 'the room behind the book is drawn again if the window changes, or the card comes back'() {
    const page = await open({
      ...WIDE,
      search: '?q=0' + '&awake',
      ready: false,
      init: count,
      isolate: true,
    });
    await firstPicture(page);
    await page.keyboard.press('b');
    const settle = async () => {
      await page.waitForFunction(
        () => window.pictures.length > 3 && window.pictures.slice(-3).every((n) => n === 0)
      );
      await page.evaluate(() => (window.pictures.length = 0));
    };
    const again = () => page.waitForFunction(() => window.pictures.some((n) => n > 0));
    await settle();
    await page.setViewportSize({ width: 640, height: 900 });
    await again();
    await settle();
    await card(page, 'loseContext');
    await page.waitForTimeout(300);
    await card(page, 'restoreContext');
    await again();
    await page.context().close(); // It would go on drawing.
  },
  async 'a slow machine is given less to draw, without a blink'() {
    const page = await open({
      viewport: { width: 320, height: 240 },
      search: '?awake',
      ready: false,
      hasTouch: true,
      init: count,
    });
    await firstPicture(page);
    const buffered = await page.evaluate(() => {
      window.slow = 60;
      const source = document.querySelector('#view');
      const screen = document.querySelector('#view + canvas');
      if (!screen) return false;
      // The visible surface must never go blank, even on refreshes where
      // the hidden WebGL canvas is still working on its next picture.
      const ctx = screen.getContext('2d');
      window.visible = [];
      window.resized = 0;
      const { putImageData } = ctx;
      ctx.putImageData = function (...args) {
        putImageData.apply(this, args);
        if (screen.width < 320 && screen.width === source.width && screen.height === source.height)
          window.resized++;
      };
      const sample = () => {
        const rgba = ctx.getImageData(0, 0, screen.width, screen.height).data;
        const lit = rgba.some((v, i) => i % 4 !== 3 && v > 70);
        window.visible.push(lit);
        requestAnimationFrame(sample);
      };
      sample();
      return true;
    });
    await page.waitForFunction(() => sessionStorage.getItem('ggis_hub_pace'), null, {
      timeout: 60000,
    });
    const [seen, start] = await page.evaluate(() => [
      window.pictures.length,
      window.visible?.length,
    ]);
    await page.waitForFunction((n) => window.pictures.length > n + 2, seen);
    if (buffered) {
      await page.waitForFunction(
        (n) => window.resized >= 3 && window.visible.length > n + 2,
        start
      );
      assert.ok(
        await page.evaluate((n) => n >= 5 && window.visible.slice(n - 5).every(Boolean), start),
        'every displayed frame during the quality change has the room in it'
      );
    } else {
      const least = await page.evaluate((n) => Math.min(...window.pictures.slice(n - 5)), seen);
      assert.ok(least > 0, 'every one of them has the room in it');
    }
    await page.context().close(); // It would go on drawing.
  },
  async 'shadows are there in the first picture after the card comes back'() {
    const page = await open({ ...WIDE, init: count, isolate: true });
    await run(page, 3);
    const one = () =>
      page.evaluate(() => {
        window.drawn = 0;
        window.bothy.tick(0);
        return window.drawn;
      });
    const costs = [];
    for (let i = 0; i < 7; i++) costs.push(await one());
    const all = Math.max(...costs);
    while ((await one()) !== all); // The next one is without.
    await card(page, 'loseContext');
    await page.waitForTimeout(300);
    await page.evaluate(() => (window.pictures.length = 0));
    await card(page, 'restoreContext');
    // It gets itself ready between two pictures, so the first may be the second here.
    await page.waitForFunction(() => window.pictures.filter((n) => n > 0).length > 1);
    const first = await page.evaluate(() =>
      Math.max(...window.pictures.filter((n) => n > 0).slice(0, 2))
    );
    assert.ok(first >= all, `${first} of ${all}: ${costs}`);
    await page.context().close(); // It would go on drawing.
  },
  async 'a postcard that goes wrong leaves the room its own size'() {
    const page = await open({
      ...WIDE,
      init: () => {
        const { drawImage, putImageData } = CanvasRenderingContext2D.prototype;
        CanvasRenderingContext2D.prototype.putImageData = function (pixels, ...where) {
          if (this.canvas.height === 806 && !this.canvas.isConnected) throw new Error('no');
          return putImageData.call(this, pixels, ...where);
        };
        CanvasRenderingContext2D.prototype.drawImage = function (what, ...where) {
          if (what.id === 'view') throw new Error('no');
          return drawImage.call(this, what, ...where);
        };
      },
    });
    await page.evaluate(() => window.bothy.did('coo'));
    const size = () => page.evaluate(() => [window.view.width, window.view.height]);
    const was = await size();
    await page.keyboard.press('b');
    await page.getByRole('button', { name: 'Make a postcard' }).press('Enter');
    await page.getByRole('button', { name: 'It won’t come out. Try again?' }).waitFor();
    assert.deepEqual(await size(), was);
  },
  async 'sounds that nobody could hear are not kept for later'() {
    const page = await open({
      ...WIDE,
      init: () => {
        // As on a phone, where a finger that is still down is not yet leave to make a noise.
        const { resume } = AudioContext.prototype;
        window.leave = false;
        window.started = 0;
        AudioContext.prototype.resume = function () {
          return window.leave ? resume.call(this) : Promise.resolve();
        };
        window.AudioContext = class extends AudioContext {
          constructor() {
            super();
            void this.suspend();
            window.ctx = this;
          }
        };
        const { start } = AudioBufferSourceNode.prototype;
        AudioBufferSourceNode.prototype.start = function (...when) {
          window.started++;
          return start.apply(this, when);
        };
      },
    });
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(400);
    const started = () => page.evaluate(() => window.started);
    const was = await started();
    await run(page, 8);
    assert.ok((await started()) - was < 4, `${(await started()) - was} more`); // The wind in the doors.
    await page.evaluate(() => (window.leave = true));
    await page.keyboard.up('ArrowRight');
    await page.keyboard.press('Shift');
    await page.waitForFunction(() => window.ctx.state === 'running');
    const then = await started();
    await run(page, 3);
    assert.ok((await started()) > then, 'and now they are heard');
    // Out of sight and straight back.
    await page.evaluate(() => {
      for (const hidden of [true, false]) {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
        document.dispatchEvent(new Event('visibilitychange'));
      }
    });
    await page.waitForTimeout(500); // Long enough for the stop to have happened.
    await page.waitForFunction(() => window.ctx.state === 'running');
  },
  async 'if the drawing breaks half way, the doors are plain links'() {
    const page = await open({ ...WIDE, search: '?q=0', ready: false });
    await page.waitForFunction(
      () => performance.getEntriesByName('hubFirstFrame').length > 0,
      null,
      {
        timeout: 60000,
      }
    );
    await page.evaluate(() => {
      WebGL2RenderingContext.prototype.drawArrays = WebGL2RenderingContext.prototype.drawElements =
        () => {
          throw new Error('it broke');
        };
    });
    await page.waitForSelector('body.flat', { timeout: 20000 });
    await page.getByRole('link', { name: 'Wild Haggis' }).click();
    await page.waitForURL((u) => u.pathname === '/wild/');
    set.problems.splice(0); // It says so in the console, as it should.
  },
  async 'letters that never come do not keep anybody waiting'() {
    await open({
      init: () => {
        document.fonts.load = () => new Promise(() => undefined);
      },
    });
  },
  async 'an address that leads nowhere comes here, and is told so'() {
    const page = await open({ search: 'nae/such/place?q=0', ready: false });
    await page.getByText('There’s no door by that name.').waitFor({ timeout: 60000 });
    assert.equal(new URL(page.url()).pathname, '/');
    await page.context().close(); // It would go on drawing.
  },
  async 'no scripts: the names, the pictures and the ways in are there'() {
    const page = await open({ ready: false, javaScriptEnabled: false });
    for (const [name, , route] of DOORS)
      assert.equal(await page.getByRole('link', { name }).getAttribute('href'), route);
    await page.locator('.plain').waitFor();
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
