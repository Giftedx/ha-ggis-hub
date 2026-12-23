import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const PACKAGE_JSON_PATH = resolve(__dirname, '..', 'package.json');
describe('package manager script hygiene', () => {
  const manifest = JSON.parse(readFileSync(PACKAGE_JSON_PATH, 'utf8')) as {
    scripts?: Record<string, string>;
  };

  it('does not call bare nested pnpm run commands from package scripts', () => {
    const offenders = Object.entries(manifest.scripts ?? {})
      .filter(([, script]) => /\bpnpm\s+run\b/.test(script))
      .map(([name]) => name);

    expect(offenders).toEqual([]);
  });

  it('has every script it names', () => {
    const named = Object.values(manifest.scripts ?? {}).flatMap(
      (script) => script.match(/scripts\/[\w-]+\.mjs/g) ?? []
    );
    expect(named.length).toBeGreaterThan(5);
    for (const file of named) expect(existsSync(resolve(__dirname, '..', file)), file).toBe(true);
  });

  it('keeps the mounted-game build entry points and uses one copier', () => {
    expect(manifest.scripts).toMatchObject({
      'build:whs': 'npm --prefix ../wild-haggis-survivors run build',
      'copy:whs': 'node scripts/copy-game-build.mjs wild-haggis-survivors',
      'build:jfmm': 'npm --prefix ../../experiments/just-five-more-minutes run build:hub',
      'copy:jfmm': 'node scripts/copy-game-build.mjs just-five-more-minutes',
      'build:roll': 'npm --prefix ../roll-n-haggis/web run build',
      'copy:roll': 'node scripts/copy-game-build.mjs roll-n-haggis',
    });
  });
});
