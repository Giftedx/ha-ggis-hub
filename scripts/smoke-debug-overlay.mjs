import { launchBrowser, SMOKE_BOOT_TIMEOUT_MS } from './browser-factory.mjs';

const URL_BASE = process.env.SCREENSHOT_URL ?? 'http://localhost:4173/';
const errors = [];
const browser = await launchBrowser();

try {
  // The compact floor is the hardest containment case; desktop receives a
  // separate headed visual review while this pins the responsive boundary.
  const page = await browser.newPage({ viewport: { width: 320, height: 568 } });
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`[console] ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`[page] ${error.message}`));

  await page.goto(new URL('?debug', URL_BASE).href, { waitUntil: 'networkidle' });
  await page.waitForFunction(
    () => document.querySelector('.debug-overlay')?.textContent?.includes('FPS'),
    null,
    { timeout: SMOKE_BOOT_TIMEOUT_MS }
  );

  const state = await page.evaluate(() => {
    const overlay = document.querySelector('.debug-overlay');
    const brand = document.querySelector('.scene-brand');
    const controls = document.querySelector('.scene-controls');
    if (!(overlay instanceof HTMLElement) || !(brand instanceof HTMLElement)) {
      return null;
    }
    const rect = overlay.getBoundingClientRect();
    const brandRect = brand.getBoundingClientRect();
    const controlsRect = controls?.getBoundingClientRect() ?? null;
    const style = getComputedStyle(overlay);
    const overlaps = (other) =>
      rect.left < other.right &&
      rect.right > other.left &&
      rect.top < other.bottom &&
      rect.bottom > other.top;
    return {
      position: style.position,
      pointerEvents: style.pointerEvents,
      backgroundColor: style.backgroundColor,
      borderStyle: style.borderStyle,
      insideViewport:
        rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight,
      overlapsBrand: overlaps(brandRect),
      overlapsControls: controlsRect === null ? false : overlaps(controlsRect),
    };
  });

  if (
    state === null ||
    state.position !== 'fixed' ||
    state.pointerEvents !== 'none' ||
    state.backgroundColor === 'rgba(0, 0, 0, 0)' ||
    state.borderStyle === 'none' ||
    !state.insideViewport ||
    state.overlapsBrand ||
    state.overlapsControls
  ) {
    throw new Error(`unfinished diagnostics overlay geometry: ${JSON.stringify(state)}`);
  }
  if (errors.length > 0) throw new Error(errors.join('\n'));

  console.log('smoke OK — diagnostics overlay is styled, contained, and clear of controls');
} finally {
  await browser.close();
}
