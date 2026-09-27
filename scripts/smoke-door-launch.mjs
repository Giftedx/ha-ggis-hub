// Smoke test: load the hub, walk the haggis to a door, press Enter,
// verify navigation fires (LaunchNavigator.navigate called with the
// expected WHS URL). Uses Playwright against `pnpm dev`.
//
// Run with: pnpm dev in one terminal, then `node scripts/smoke-door-launch.mjs`
// (or via the inspect-shots playwright pattern).

import { launchBrowser, SMOKE_BOOT_TIMEOUT_MS } from './browser-factory.mjs';

const URL_BASE = process.env.SCREENSHOT_URL ?? 'http://localhost:5173/';

const browser = await launchBrowser();
try {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  const page = await ctx.newPage();
  const consoleLog = [];
  const errors = [];
  const responses = [];
  page.on('console', (m) => consoleLog.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`[ERROR] ${e.message}`));
  page.on('response', (response) => {
    const url = response.url();
    if (url === URL_BASE || /\.(?:html|js|css|wasm)(?:$|\?)/.test(url)) {
      responses.push(`${response.status()} ${url}`);
    }
  });

  // Block actual game-route navigation; record where we'd have gone.
  const navigations = [];
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) {
      const u = frame.url();
      if (u !== URL_BASE && !u.startsWith(URL_BASE)) {
        navigations.push(u);
      }
    }
  });
  await page.route('**/*', async (route) => {
    const reqUrl = route.request().url();
    // WHS launches on-origin to /wild/ since v0.2.1 (ADR-0003 Option B). Record
    // + fulfill it with an empty response (the WHS build is absent from the
    // hub-only preview). Aborting a document request navigates Chromium to a
    // chrome-error page, which is just output noise for this smoke.
    if (reqUrl.includes('/wild/')) {
      navigations.push(reqUrl);
      await route.fulfill({ status: 204, body: '' });
    } else {
      await route.continue();
    }
  });

  await page.goto(URL_BASE, { waitUntil: 'networkidle' });
  try {
    await page.waitForFunction(() => typeof window.__advance === 'function', null, {
      timeout: SMOKE_BOOT_TIMEOUT_MS,
    });
  } catch (error) {
    const bootState = await page.evaluate(() => {
      const scene = document.querySelector('.scene');
      const status = document.querySelector('.scene-status');
      const fallback = document.querySelector('.scene-fallback');
      return {
        href: location.href,
        readyState: document.readyState,
        sceneState: scene?.getAttribute('data-state') ?? null,
        statusText: status?.textContent ?? null,
        fallbackText: fallback?.textContent ?? null,
        hasAdvance: typeof window.__advance === 'function',
        hasRoomSnapshot: typeof window.__roomSnapshot === 'function',
        scripts: [...document.scripts].map((script) => script.src || '[inline]'),
        bodySnippet: document.body.textContent?.slice(0, 500) ?? '',
      };
    });
    console.error('door-launch boot diagnostics:', {
      bootState,
      responses,
      consoleLog,
      errors,
    });
    throw error;
  }

  // Spawn at world (340, 540). The LAUNCHABLE WHS door is on the right
  // wall; the locked future-bothy door is on the left (skip it). Pause the
  // clock and step the existing smoke hook one real sampled-input tick at a
  // time. A wall-clock key hold remained flaky in Firefox under load even
  // with arrival polling; deterministic stepping proves the keyboard sampler
  // and the real room boundary without coupling success to RAF throughput.
  await page.evaluate(() => window.__setPaused?.(true));
  await page.keyboard.down('ArrowRight');
  let arrival;
  try {
    arrival = await page.evaluate(() => {
      let packed = 0;
      for (let tick = 1; tick <= 100; tick += 1) {
        packed = window.__advance?.(1) ?? 0;
        const snapshot = window.__roomSnapshot?.();
        if (snapshot?.interactionKind === 'launchable') {
          return { reached: true, tick, packed, playerX: snapshot.playerX };
        }
      }
      const snapshot = window.__roomSnapshot?.();
      return { reached: false, tick: 100, packed, playerX: snapshot?.playerX ?? null };
    });
  } finally {
    await page.keyboard.up('ArrowRight');
    await page.evaluate(() => window.__setPaused?.(false));
  }
  if (!arrival.reached) {
    throw new Error(`keyboard drive did not reach launchable door: ${JSON.stringify(arrival)}`);
  }
  await page.waitForTimeout(120);

  // Fire Enter — should launch.
  await page.keyboard.down('Enter');
  await page.waitForTimeout(120);
  await page.keyboard.up('Enter');
  await page.waitForTimeout(300);

  console.log('navigations:', navigations);
  console.log('errors:', errors);
  void consoleLog;
  if (errors.length > 0) {
    process.exitCode = 1;
    console.error('page errors during smoke');
  }
  const wildNavigations = navigations.filter((url) => url.includes('/wild/'));
  if (wildNavigations.length === 0) {
    process.exitCode = 1;
    console.error('door-launch did NOT navigate to /wild/');
  } else {
    console.log('smoke OK — door-launch fired /wild/ navigation');
  }
} finally {
  await browser.close();
}
