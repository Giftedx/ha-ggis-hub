// Holds public/_headers and public/_redirects to what the site needs from Cloudflare Pages, so
// that a lost or loosened header is seen before a deploy. docs/architecture.md says what each is for.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DOORS } from '../src/bothy/plan.js';
// @ts-expect-error: implicit any for JS module
import { GAME_MOUNTS } from './game-mounts.mjs';

const ROUTES = (GAME_MOUNTS as { route: string }[]).map((mount) => mount.route);
const HEADERS_PATH = resolve(__dirname, '..', 'public', '_headers');
const REDIRECTS_PATH = resolve(__dirname, '..', 'public', '_redirects');
const INDEX_PATH = resolve(__dirname, '..', 'index.html');

describe('index.html fallback paths', () => {
  const html = readFileSync(INDEX_PATH, 'utf8');

  it('links every open door for visitors without JavaScript', () => {
    const noscript = html.match(/<noscript>[\s\S]*?<\/noscript>/i)?.[0] ?? '';
    for (const door of DOORS)
      if (door.route) expect(noscript, door.title).toContain(`href="${door.route}"`);
  });
});

describe('public/_headers', () => {
  const headers = readFileSync(HEADERS_PATH, 'utf8');

  it('applies all required security headers to /*', () => {
    const required = [
      'Strict-Transport-Security: max-age=31536000; includeSubDomains; preload',
      'X-Content-Type-Options: nosniff',
      'Referrer-Policy: strict-origin-when-cross-origin',
      'X-Frame-Options: DENY',
      'Cross-Origin-Opener-Policy: same-origin',
      'Cross-Origin-Resource-Policy: same-origin',
      'Origin-Agent-Cluster: ?1',
    ];
    for (const line of required) {
      expect(headers).toContain(line);
    }
  });

  it('CSP whitelists wasm-unsafe-eval (required for WebAssembly init)', () => {
    expect(headers).toMatch(/Content-Security-Policy:.*'wasm-unsafe-eval'/);
  });

  it('CSP locks default-src, base-uri, object-src, frame-ancestors, form-action', () => {
    expect(headers).toMatch(/default-src 'self'/);
    expect(headers).toMatch(/base-uri 'none'/);
    expect(headers).toMatch(/object-src 'none'/);
    expect(headers).toMatch(/frame-ancestors 'none'/);
    expect(headers).toMatch(/form-action 'none'/);
  });

  it('hashed assets get immutable cache, html does not', () => {
    expect(headers).toMatch(
      /\/assets\/\*[\s\S]*?Cache-Control: public, max-age=31536000, immutable/
    );
    expect(headers).toMatch(/\/\*\.html[\s\S]*?Cache-Control: public, max-age=0, must-revalidate/);
  });

  it.each(ROUTES)('keeps the hashed files of %s for good', (route) => {
    expect(headers).toContain(
      `\n${route}assets/*\n  Cache-Control: public, max-age=31536000, immutable\n`
    );
  });

  it('has the service worker of /wild/ asked for every time, so a deploy is not hidden', () => {
    expect(headers).toContain(
      '\n/wild/sw.js\n  Cache-Control: no-cache, no-store, must-revalidate\n'
    );
  });

  it('/__version is JSON and revalidates on every production check', () => {
    expect(headers).toMatch(/\/__version[\s\S]*?Content-Type: application\/json; charset=utf-8/);
    expect(headers).toMatch(/\/__version[\s\S]*?Cache-Control: public, max-age=0, must-revalidate/);
  });

  it('Permissions-Policy locks dangerous APIs to ()', () => {
    expect(headers).toMatch(/Permissions-Policy:.*camera=\(\)/);
    expect(headers).toMatch(/Permissions-Policy:.*microphone=\(\)/);
    expect(headers).toMatch(/Permissions-Policy:.*geolocation=\(\)/);
    expect(headers).toMatch(/Permissions-Policy:.*payment=\(\)/);
  });
});

describe('public/_redirects', () => {
  const redirects = readFileSync(REDIRECTS_PATH, 'utf8');

  it('has SPA fallback so deep links resolve to index.html', () => {
    expect(redirects).toMatch(/^\/\*\s+\/index\.html\s+200/m);
  });

  it.each(ROUTES)('sends deep links under %s to that game, before the hub takes them', (route) => {
    // The first rule that matches is the one used.
    const lines = redirects.split('\n').map((line) => line.replace(/\s+/g, ' '));
    const its = lines.indexOf(`${route}* ${route}index.html 200`);
    expect(its).toBeGreaterThanOrEqual(0);
    expect(its).toBeLessThan(lines.indexOf('/* /index.html 200'));
  });
});
