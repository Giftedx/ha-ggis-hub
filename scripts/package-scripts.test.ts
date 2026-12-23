import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const PACKAGE_JSON_PATH = resolve(__dirname, '..', 'package.json');
describe('package manager script hygiene', () => {
  const manifest = JSON.parse(readFileSync(PACKAGE_JSON_PATH, 'utf8')) as {
    scripts?: Record<string, string>;
    packageManager?: string;
  };

  it('names one pnpm, down to its hash', () => {
    expect(manifest.packageManager).toMatch(/^pnpm@\d+\.\d+\.\d+\+sha512\.[0-9a-f]{128}$/);
  });

  it('has every script it names', () => {
    const named = Object.values(manifest.scripts ?? {}).flatMap(
      (script) => script.match(/scripts\/[\w-]+\.mjs/g) ?? []
    );
    expect(named.length).toBeGreaterThan(5);
    for (const file of named) expect(existsSync(resolve(__dirname, '..', file)), file).toBe(true);
  });
});
