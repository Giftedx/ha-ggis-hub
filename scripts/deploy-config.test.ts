// Holds public/_headers and public/_redirects to what the site needs from Cloudflare Pages, so
// that a lost or loosened header is seen before a deploy. docs/architecture.md says what each is for.

import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
// @ts-expect-error: implicit any for JS module
import { GAME_MOUNTS } from './game-mounts.mjs';

const ROUTES = (GAME_MOUNTS as { route: string }[]).map((mount) => mount.route);
const PUBLIC = resolve(__dirname, '..', 'public');
const HEADERS_PATH = join(PUBLIC, '_headers');
const REDIRECTS_PATH = join(PUBLIC, '_redirects');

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

  it.each(['/wild/', '/wild-survivors/', '/roll/'])(
    'has the service worker of %s asked for every time, so a deploy is not hidden',
    (route) => {
      expect(headers).toContain(
        `\n${route}sw.js\n  Cache-Control: no-cache, no-store, must-revalidate\n`
      );
    }
  );

  it('every game page is asked for again, once per path', () => {
    for (const route of ROUTES) {
      const rule = headers.split('\n\n').filter((r) => r.split('\n').includes(route));
      expect(rule, route).toHaveLength(1);
      expect(rule[0], route).toContain('Cache-Control: public, max-age=0, must-revalidate');
    }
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

  it('Permissions-Policy lets a game be steered by tilting the phone', () => {
    // Roll 'n' Haggis asks which way the phone leans, and a browser needs both of these to say.
    for (const sensor of ['accelerometer', 'gyroscope'])
      expect(headers).toMatch(new RegExp(`Permissions-Policy:.*\\b${sensor}=\\(self\\)`));
  });
});

describe('public/_redirects', () => {
  const rules = readFileSync(REDIRECTS_PATH, 'utf8')
    .split('\n')
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => line.split(/\s+/) as [from: string, to: string, status: string]);

  it('answers no address with a page that is not there', () => {
    // A catch-all with a 200 gave the bothy's own page for a script that had gone, and the rules for
    // /assets/ had the browser keep it for a year. 404.html says the same thing with a 404.
    for (const [from, , status] of rules) {
      expect(from).not.toContain('*');
      expect(status).toBe('301');
    }
  });

  it('sends the old names to files that are there', () => {
    expect(rules.map(([from]) => from)).toEqual(['/og.png', '/favicon-192.png']);
    for (const [from, to] of rules) {
      expect(existsSync(join(PUBLIC, to)), to).toBe(true);
      expect(existsSync(join(PUBLIC, from)), from).toBe(false);
    }
  });
});
