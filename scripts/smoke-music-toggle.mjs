// Browser smoke for the opt-in hub music control. The page must not
// fetch MP3 assets before the visitor asks for sound, and the first
// click must start the local rendered track through HTMLAudioElement.

import { launchBrowser } from './browser-factory.mjs';

const URL_BASE = process.env.SCREENSHOT_URL ?? 'http://localhost:4173/';

const browser = await launchBrowser();
try {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('requestfailed', (request) => {
    if (request.url().includes('/music/')) {
      errors.push(`music request failed: ${request.url()} ${request.failure()?.errorText ?? ''}`);
    }
  });

  let holdFirstMusicRequest = true;
  let releaseMusicResponse;
  let markMusicRequested;
  const musicRequested = new Promise((resolve) => {
    markMusicRequested = resolve;
  });
  await page.route('**/music/flower-of-scotland.mp3', async (route) => {
    if (holdFirstMusicRequest) {
      holdFirstMusicRequest = false;
      await new Promise((resolve) => {
        releaseMusicResponse = resolve;
        markMusicRequested();
      });
    }
    await route.continue();
  });

  await page.goto(URL_BASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);

  const before = await page.evaluate(() => ({
    buttonText: document.querySelector('.scene-music')?.textContent?.trim() ?? null,
    buttonLabel: document.querySelector('.scene-music')?.getAttribute('aria-label') ?? null,
    buttonPressed: document.querySelector('.scene-music')?.getAttribute('aria-pressed') ?? null,
    audioSrc: document.querySelector('.scene-music-audio')?.getAttribute('src') ?? null,
    audioPreload: document.querySelector('.scene-music-audio')?.preload ?? null,
    musicResources: performance
      .getEntriesByType('resource')
      .map((entry) => entry.name)
      .filter((name) => name.includes('/music/') && name.endsWith('.mp3')),
  }));

  if (before.buttonText !== 'music off') {
    throw new Error(
      `expected initial music button text "music off", got ${JSON.stringify(before.buttonText)}`
    );
  }
  if (before.buttonLabel !== 'Music off — play Flower of Scotland') {
    throw new Error(
      `expected initial music aria-label for Flower of Scotland, got ${JSON.stringify(before.buttonLabel)}`
    );
  }
  if (before.buttonPressed !== 'false') {
    throw new Error(
      `expected aria-pressed=false before opt-in, got ${JSON.stringify(before.buttonPressed)}`
    );
  }
  if (before.audioSrc !== '/music/flower-of-scotland.mp3') {
    throw new Error(
      `expected first audio src /music/flower-of-scotland.mp3, got ${JSON.stringify(before.audioSrc)}`
    );
  }
  if (before.audioPreload !== 'none') {
    throw new Error(`expected preload=none, got ${JSON.stringify(before.audioPreload)}`);
  }
  if (before.musicResources.length > 0) {
    throw new Error(`music fetched before opt-in: ${before.musicResources.join(', ')}`);
  }

  await page.click('.scene-music');
  await musicRequested;
  const pending = await page.evaluate(() => ({
    buttonText: document.querySelector('.scene-music')?.textContent?.trim() ?? null,
    buttonLabel: document.querySelector('.scene-music')?.getAttribute('aria-label') ?? null,
    buttonBusy: document.querySelector('.scene-music')?.getAttribute('aria-busy') ?? null,
  }));
  if (
    pending.buttonText !== 'music…' ||
    pending.buttonLabel !== 'Music… loading Flower of Scotland' ||
    pending.buttonBusy !== 'true'
  ) {
    throw new Error(`missing pending music state: ${JSON.stringify(pending)}`);
  }
  releaseMusicResponse();
  try {
    await page.waitForFunction(
      () => {
        const button = document.querySelector('.scene-music');
        const audio = document.querySelector('.scene-music-audio');
        return (
          button?.textContent?.trim() === 'music on' &&
          button.getAttribute('aria-label') === 'Music on — press to pause' &&
          button.getAttribute('aria-pressed') === 'true' &&
          audio !== null &&
          audio.paused === false &&
          audio.currentSrc.endsWith('/music/flower-of-scotland.mp3')
        );
      },
      null,
      { timeout: 15_000 }
    );
  } catch (error) {
    const state = await page.evaluate(() => {
      const button = document.querySelector('.scene-music');
      const audio = document.querySelector('.scene-music-audio');
      return {
        buttonText: button?.textContent?.trim() ?? null,
        buttonPressed: button?.getAttribute('aria-pressed') ?? null,
        currentSrc: audio?.currentSrc ?? null,
        paused: audio?.paused ?? null,
        readyState: audio?.readyState ?? null,
        networkState: audio?.networkState ?? null,
      };
    });
    throw new Error(`music did not start within 15s: ${JSON.stringify({ state, errors })}`, {
      cause: error,
    });
  }

  if (errors.length > 0) {
    throw new Error(errors.join('\n'));
  }
  const after = await page.evaluate(() => {
    const audio = document.querySelector('.scene-music-audio');
    return {
      buttonText: document.querySelector('.scene-music')?.textContent?.trim() ?? null,
      buttonPressed: document.querySelector('.scene-music')?.getAttribute('aria-pressed') ?? null,
      currentSrc: audio?.currentSrc ?? null,
      paused: audio?.paused ?? null,
    };
  });
  console.log('music-toggle:', after);
  console.log('smoke OK — music starts after explicit opt-in');
} finally {
  await browser.close();
}
