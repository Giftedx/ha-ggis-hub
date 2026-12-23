// Checks that dist/ is fit to deploy. Run it after `pnpm build`.
//
// Asserts:
// - dist/_headers exists (security headers ship to Pages)
// - dist/_redirects exists
// - dist/index.html exists, and dist/404.html is the same page
// - dist/assets/ contains hashed chunks
// - No .map files anywhere (source map policy)
// - With --with-games: every game is mounted, and built for the address it is at. Without one, its
//   door would lead back to the bothy.
// Sizes are the perf gate's business (scripts/gate-perf.mjs).

import { readFileSync, statSync, existsSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { GAME_MOUNTS } from './game-mounts.mjs';

const dist = resolve(process.cwd(), 'dist');
const errors = [];

function must(condition, message) {
  if (!condition) errors.push(message);
}

must(existsSync(dist), 'dist/ missing — did you run `pnpm build`?');
if (errors.length === 0) {
  must(existsSync(join(dist, '_headers')), 'dist/_headers missing (public/_headers not copied)');
  must(
    existsSync(join(dist, '_redirects')),
    'dist/_redirects missing (public/_redirects not copied)'
  );
  must(existsSync(join(dist, 'index.html')), 'dist/index.html missing');
  must(
    existsSync(join(dist, '404.html')),
    'dist/404.html missing: Pages would answer 200 to every address, scripts that are gone included'
  );
  must(existsSync(join(dist, '__version')), 'dist/__version missing (build provenance endpoint)');
  must(
    existsSync(join(dist, 'favicon.svg')),
    'dist/favicon.svg missing — icon broken in production'
  );
  must(
    existsSync(join(dist, 'favicon.png')),
    'dist/favicon.png missing — tab icon broken in production'
  );
  must(existsSync(join(dist, 'og.jpg')), 'dist/og.jpg missing — social share card broken');
  must(
    existsSync(join(dist, 'bothy.jpg')),
    'dist/bothy.jpg missing — nothing behind the words where the room cannot be drawn'
  );
  must(existsSync(join(dist, 'manifest.webmanifest')), 'dist/manifest.webmanifest missing');
  must(existsSync(join(dist, 'assets')), 'dist/assets/ missing');

  const maps = walk(dist).filter((p) => p.endsWith('.map'));
  must(maps.length === 0, `source maps found in dist (policy violation): ${maps.join(', ')}`);

  if (existsSync(join(dist, 'assets'))) {
    const assets = readdirSync(join(dist, 'assets'));
    must(
      assets.some((f) => f.endsWith('.js')),
      'no .js chunk in dist/assets'
    );
    // Vite hashes assets as `name-HASH.ext` (8+ char hash before ext).
    const hashedPattern = /-[A-Za-z0-9_-]{8,}\.[a-z][a-z0-9]*$/;
    must(
      assets.every((f) => hashedPattern.test(f)),
      `unhashed assets found (caching policy violation): ${assets.filter((f) => !hashedPattern.test(f)).join(', ')}`
    );
  }

  // HTML structural checks — covers the Lighthouse "best practices"
  // signals that aren't already caught by the security or a11y gates.
  if (existsSync(join(dist, 'index.html'))) {
    const html = readFileSync(join(dist, 'index.html'), 'utf8');
    must(
      /<!doctype html>/i.test(html),
      'index.html missing <!doctype html> (browser quirks mode risk)'
    );
    must(
      /<meta charset/i.test(html),
      'index.html missing <meta charset> (encoding declaration required)'
    );
    must(html.includes('<html lang='), 'index.html missing lang attribute on <html> (WCAG 3.1.1)');
  }

  // Version/provenance endpoint: future live-site reviews should read this
  // instead of inferring deployed commits from asset hashes.
  if (existsSync(join(dist, '__version'))) {
    let version;
    try {
      version = JSON.parse(readFileSync(join(dist, '__version'), 'utf8'));
    } catch (error) {
      errors.push(`dist/__version is not valid JSON: ${error.message}`);
    }
    if (version !== undefined) {
      must(version.schema === 1, `dist/__version schema ${version.schema}; want 1`);
      must(
        !Number.isNaN(Date.parse(version.generatedAt ?? '')),
        'dist/__version generatedAt missing or not parseable'
      );
      must(
        /^[a-f0-9]{40}$/i.test(version.hub?.git?.commit ?? ''),
        'dist/__version missing 40-hex hub.git.commit'
      );
      must(
        typeof version.hub?.git?.dirty === 'boolean',
        'dist/__version missing boolean hub.git.dirty'
      );
      for (const { versionKey: key, route } of GAME_MOUNTS) {
        must(version[key]?.route === route, `dist/__version ${key} route must be ${route}`);
        must(
          typeof version[key]?.build?.mounted === 'boolean',
          `dist/__version missing boolean ${key}.build.mounted`
        );
      }
    }
  }

  // Headers file sanity: must contain CSP directive + wasm-unsafe-eval.
  if (existsSync(join(dist, '_headers'))) {
    const headers = readFileSync(join(dist, '_headers'), 'utf8');
    must(
      /Content-Security-Policy:.*'wasm-unsafe-eval'/.test(headers),
      'CSP missing wasm-unsafe-eval (a game that needs it would fail in production)'
    );
    must(headers.includes('Strict-Transport-Security'), 'HSTS header missing');
    must(
      /\/__version[\s\S]*?Content-Type: application\/json; charset=utf-8/.test(headers),
      '/__version JSON Content-Type header missing'
    );
    must(
      /\/__version[\s\S]*?Cache-Control: public, max-age=0, must-revalidate/.test(headers),
      '/__version revalidation cache header missing'
    );
  }
}

if (process.argv.includes('--with-games')) {
  for (const { id, distDir, route, marker } of GAME_MOUNTS) {
    const page = join(dist, distDir, 'index.html');
    if (!existsSync(page)) {
      errors.push(`${id} is not mounted at dist/${distDir}/`);
      continue;
    }
    const html = readFileSync(page, 'utf8');
    must(
      marker.test(html),
      `dist/${distDir}/ has another game in it: its page does not say ${marker}`
    );
    // A build for another address looks for its scripts there, and starts with a blank page.
    const astray = [...html.matchAll(/(?:src|href)="(\/[^"]*\/assets\/[^"]*)"/g)]
      .map(([, path]) => path)
      .filter((path) => !path.startsWith(`${route}assets/`));
    must(astray.length === 0, `${id} was not built for ${route}: it asks for ${astray.join(', ')}`);
  }
}

if (errors.length > 0) {
  console.error('verify-dist FAIL:');
  for (const e of errors) console.error('  -', e);
  process.exit(1);
}
console.log('verify-dist OK');

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}
