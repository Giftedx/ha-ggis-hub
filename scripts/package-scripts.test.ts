import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const PACKAGE_JSON_PATH = resolve(__dirname, '..', 'package.json');
const PNPM_ORCHESTRATORS = [
  'run-a11y-gate.mjs',
  'run-browser-smokes.mjs',
  'run-determinism-smoke.mjs',
  'run-paint-gate.mjs',
  'run-soak-gate.mjs',
  'run-visual-gate.mjs',
];
const PLAYWRIGHT_BOOT_SMOKES = [
  'smoke-a11y.mjs',
  'smoke-debug-overlay.mjs',
  'smoke-determinism.mjs',
  'smoke-door-launch.mjs',
  'smoke-door-tap.mjs',
  'smoke-locked-door.mjs',
  'smoke-pointer-drive.mjs',
  'smoke-reduced-motion.mjs',
  'smoke-replay-log.mjs',
  'smoke-soak.mjs',
];
const manifest = JSON.parse(readFileSync(PACKAGE_JSON_PATH, 'utf8')) as {
  pnpm?: {
    ignoredBuiltDependencies?: string[];
  };
  scripts?: Record<string, string>;
};

describe('package manager script hygiene', () => {
  it('does not call bare nested pnpm run commands from package scripts', () => {
    const offenders = Object.entries(manifest.scripts ?? {})
      .filter(([, script]) => /\bpnpm\s+run\b/.test(script))
      .map(([name]) => name);

    expect(offenders).toEqual([]);
  });

  it('routes Node gate orchestrators through the pinned pnpm helper', () => {
    const offenders = PNPM_ORCHESTRATORS.filter((file) => {
      const source = readFileSync(resolve(__dirname, file), 'utf8');
      return (
        !source.includes("from './pinned-pnpm.mjs'") ||
        /\bPNPM\s*=\s*['"]pnpm['"]/.test(source) ||
        /shell:\s*true/.test(source)
      );
    });

    expect(offenders).toEqual([]);
  });

  it('routes every preview-backed gate through the shared readiness helper', () => {
    const offenders = PNPM_ORCHESTRATORS.filter((file) => {
      const source = readFileSync(resolve(__dirname, file), 'utf8');
      return (
        !source.includes("from './preview-readiness.mjs'") ||
        !source.includes("const HOST = '127.0.0.1';") ||
        !source.includes('await assertPreviewPortAvailable(portNumber, HOST)') ||
        !source.includes('`http://${HOST}:${PORT}/`') ||
        !source.includes("'--host', HOST") ||
        /function waitForPort\s*\(/.test(source) ||
        /waitForPort\(BASE,\s*8000\)/.test(source)
      );
    });

    expect(offenders).toEqual([]);
  });

  it('keeps the diagnostics state in the shared cross-browser suite', () => {
    const source = readFileSync(resolve(__dirname, 'run-browser-smokes.mjs'), 'utf8');

    expect(source).toContain("'scripts/smoke-debug-overlay.mjs'");
  });

  it('keeps diagnostics styles out of the normal entry', () => {
    const overlaySource = readFileSync(
      resolve(__dirname, '..', 'src', 'debug', 'overlay.ts'),
      'utf8'
    );
    const entryStyles = readFileSync(resolve(__dirname, '..', 'src', 'style.css'), 'utf8');

    expect(overlaySource).toContain("import './overlay.css';");
    expect(entryStyles).not.toContain('.debug-overlay');
  });

  it('gives every Playwright boot condition the shared cold-start budget', () => {
    const factory = readFileSync(resolve(__dirname, 'browser-factory.mjs'), 'utf8');
    expect(factory).toContain('export const SMOKE_BOOT_TIMEOUT_MS = 30_000;');

    const offenders = PLAYWRIGHT_BOOT_SMOKES.filter((file) => {
      const source = readFileSync(resolve(__dirname, file), 'utf8');
      return (
        !source.includes('SMOKE_BOOT_TIMEOUT_MS') || /timeout:\s*(?:15_000|15000)/.test(source)
      );
    });

    expect(offenders).toEqual([]);
  });

  it('records the intentional Sharp lifecycle-script block', () => {
    expect(manifest.pnpm?.ignoredBuiltDependencies).toEqual(['sharp']);
  });

  it('keeps mutable smoke counts out of workflow comments', () => {
    const workflow = readFileSync(
      resolve(__dirname, '..', '.github', 'workflows', 'ci.yml'),
      'utf8'
    );

    expect(workflow).not.toMatch(/chromium:\s*\d+\s+smokes/i);
    expect(workflow).not.toMatch(/\d+\s+core smokes/i);
    expect(workflow).not.toMatch(/\d+\s+WCAG 2\.2/i);
  });
});

describe('brand raster quality', () => {
  it('uses a painted-art resampler instead of nearest-neighbour scaling', () => {
    const rasterizerPaths = [
      'rasterize-og.mjs',
      'rasterize-favicon.mjs',
      'rasterize-banner.mjs',
    ].map((file) => resolve(__dirname, file));

    for (const path of rasterizerPaths) {
      expect(existsSync(path), `${path} should exist`).toBe(true);
      if (!existsSync(path)) continue;
      const source = readFileSync(path, 'utf8');
      expect(source).toContain('sharp.kernel.lanczos3');
      expect(source).not.toContain('sharp.kernel.nearest');
    }
  });

  it('regenerates every mascot-bearing brand raster from one command', () => {
    expect(manifest.scripts?.['rasterize:brand']).toContain('rasterize:og');
    expect(manifest.scripts?.['rasterize:brand']).toContain('rasterize:favicon');
    expect(manifest.scripts?.['rasterize:brand']).toContain('rasterize:banner');
  });
});
