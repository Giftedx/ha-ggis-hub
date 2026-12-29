// Everything the browser gates share: the built page on a local server, a browser that can
// draw it without a graphics card, and a page that reports what went wrong.
import { AsyncLocalStorage } from 'node:async_hooks';
import { existsSync, readFileSync } from 'node:fs';
import * as browsers from 'playwright';
import { preview } from 'vite';
import { GAME_MOUNTS } from './game-mounts.mjs';

export const BROWSER = process.env.PLAYWRIGHT_BROWSER ?? 'chromium';
if (!['chromium', 'firefox', 'webkit'].includes(BROWSER))
  throw new Error(`Unknown browser: ${BROWSER}. Valid: chromium, firefox, webkit`);

// Software drawing, so a gate gives the same answer with or without a graphics card.
const LAUNCH = {
  chromium: {
    ...(existsSync('/opt/pw-browsers/chromium')
      ? { executablePath: '/opt/pw-browsers/chromium' }
      : {}),
    args: [
      '--no-proxy-server',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
    ],
  },
  firefox: { firefoxUserPrefs: { 'webgl.force-enabled': true } },
  webkit: {},
};
/** Said by drivers and test setups, not by the page. */
const NOISE = /GPU stall|swiftshader|GL Driver|WEBGL_debug_renderer_info/i;

// Each concurrent check owns its contexts and its expected console messages.
const current = new AsyncLocalStorage();

/** The policy the page really ships with, so a gate fails if the page would be blocked. */
export const CSP = /Content-Security-Policy: (.+)/.exec(readFileSync('public/_headers', 'utf8'))[1];

/** The games are not built here. Something stands in for each. */
const GAMES = GAME_MOUNTS.map((m) => m.route);

export async function stage() {
  if (!existsSync('dist/index.html')) throw new Error('No dist/. Run `pnpm build` first.');
  const server = await preview({ preview: { port: 0 }, logLevel: 'error' });
  const url = server.resolvedUrls.local[0];
  const browser = await browsers[BROWSER].launch(LAUNCH[BROWSER]);
  const shared = [];
  return {
    url,
    browser,
    get problems() {
      return current.getStore()?.problems ?? shared;
    },
    /** Opens the page. `at` pretends it is being served from another site. */
    async open({
      search = '?still&q=0',
      at = url,
      ready = true,
      init,
      isolate = false,
      ...context
    } = {}) {
      const check = current.getStore();
      // A forced WebGL loss can affect a subsequent page even after the
      // restored context is closed. Give these checks a separate process.
      const owner = isolate && check ? await browsers[BROWSER].launch(LAUNCH[BROWSER]) : browser;
      if (owner !== browser) check.browsers.push(owner);
      const ctx = await owner.newContext({ viewport: { width: 400, height: 640 }, ...context });
      check?.contexts.push(ctx);
      const problems = check?.problems ?? shared;
      const page = await ctx.newPage();
      page.setDefaultTimeout(60_000); // Without a graphics card, a room can take 30 s to draw again.
      if (init) await page.addInitScript(init);
      await page.route('**/*', async (route) => {
        const asked = new URL(route.request().url());
        if (!['http:', 'https:'].includes(asked.protocol)) return route.continue();
        if (GAMES.includes(asked.pathname))
          return route.fulfill({ contentType: 'text/html', body: '<title>A game</title>' });
        // The page needs the production CSP. Its local assets can go straight
        // to the preview, including favicon requests racing context teardown.
        if (!route.request().isNavigationRequest() && asked.origin === new URL(url).origin)
          return route.continue();
        // On a busy computer the preview server can drop a connection, or be slow to answer.
        const from = new URL(asked.pathname + asked.search, url).href;
        const res = await route.fetch({ url: from, maxRetries: 3, timeout: 60_000 });
        const headers = { ...res.headers(), 'content-security-policy': CSP };
        return route.fulfill({ response: res, headers });
      });
      page.on('console', (m) => {
        if (['error', 'warning'].includes(m.type()) && !NOISE.test(m.text()))
          problems.push(m.text());
      });
      page.on('pageerror', (e) => problems.push(e.message));
      await page.goto(new URL(search, at).href);
      if (ready) {
        await page.waitForFunction(() => window.bothy, null, { timeout: 60000 });
        await page.locator('.tools').waitFor(); // They fade in, and cannot be focused before.
      }
      return page;
    },
    async close() {
      await browser.close();
      await server.close();
    },
  };
}

/** Moves the bothy on by some seconds of its own time, drawing nothing. */
export const run = (page, secs) =>
  page.evaluate((s) => {
    for (let i = 0; i < s * 40; i++) window.bothy.tick(1 / 40, false);
  }, secs);

/** Runs named checks, a few at once, says how each went, and exits. */
export async function report(name, set, checks, atOnce = 4) {
  // Parallel graphics resets can take down a shared software renderer.
  if (process.env.HAGGIS_SERIAL === '1') atOnce = 1;
  const only = new RegExp(process.env.HAGGIS_ONLY ?? '', 'i'); // To run a few by name.
  const queue = Object.entries(checks).filter(([k]) => only.test(k));
  let failed = 0;
  await Promise.all(
    Array.from({ length: atOnce }, async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        try {
          const check = { contexts: [], problems: [], browsers: [] };
          let note;
          try {
            note = await current.run(check, next[1]);
          } finally {
            await Promise.all(
              check.contexts.map(async (ctx) => {
                await Promise.all(ctx.pages().map((page) => page.unrouteAll({ behavior: 'wait' })));
                await ctx.close();
              })
            );
            await Promise.all(check.browsers.map((b) => b.close()));
            set.problems.push(...check.problems);
          }
          console.log('ok  ', next[0], note ?? '');
        } catch (e) {
          failed++;
          console.log(
            'FAIL',
            next[0],
            `\n     ${e.message.split('\n').slice(0, 6).join('\n     ')}`
          );
        }
      }
    })
  );
  if (set.problems.length > 0) {
    failed++;
    console.log('FAIL the page complained:', [...new Set(set.problems)].slice(0, 8));
  }
  await set.close();
  console.log(`[${name}] ${BROWSER}: ${failed === 0 ? 'passed' : `${failed} failed`}`);
  process.exit(failed === 0 ? 0 : 1);
}
