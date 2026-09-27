// Shared browser launch helper for smoke scripts.
// Reads PLAYWRIGHT_BROWSER env var (default: chromium).
import { chromium, firefox, webkit } from 'playwright';

const BROWSERS = { chromium, firefox, webkit };

// The first fresh browser on a loaded CI/desktop host may pay cold Chromium,
// WASM, and asset decode costs. Keep this separate from short interaction
// assertions so cold boot gets resilience without making every smoke sluggish.
export const SMOKE_BOOT_TIMEOUT_MS = 30_000;

export function launchBrowser(options = {}) {
  const name = process.env.PLAYWRIGHT_BROWSER ?? 'chromium';
  const browserType = BROWSERS[name];
  if (!browserType) {
    throw new Error(`Unknown browser: ${name}. Valid: chromium, firefox, webkit`);
  }
  return browserType.launch(options);
}
