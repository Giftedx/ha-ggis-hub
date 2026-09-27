import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import viteConfig from '../vite.config';

const WASM_MANIFEST_PATH = resolve(__dirname, '..', 'crates', 'hub-wasm', 'Cargo.toml');
const ROOT_LICENSE_PATH = resolve(__dirname, '..', 'LICENSE');
const WASM_LICENSE_PATH = resolve(dirname(WASM_MANIFEST_PATH), 'LICENSE');
const ROOT_DIR = resolve(__dirname, '..');
const NODE_VERSION_PATH = resolve(ROOT_DIR, '.node-version');
const PACKAGE_JSON_PATH = resolve(ROOT_DIR, 'package.json');
const CI_WORKFLOW_PATH = resolve(ROOT_DIR, '.github', 'workflows', 'ci.yml');
const wasmManifest = readFileSync(WASM_MANIFEST_PATH, 'utf8');
const config = viteConfig;

function stringField(name: string): string | undefined {
  return new RegExp(`^${name}\\s*=\\s*"([^"]+)"`, 'm').exec(wasmManifest)?.[1];
}

describe('hub-wasm package metadata', () => {
  it('publishes a meaningful package description', () => {
    expect(stringField('description')).toMatch(/Rust\/WASM/i);
  });

  it('ships the canonical MIT licence where wasm-pack expects it', () => {
    expect(stringField('license-file')).toBeUndefined();
    expect(wasmManifest).toMatch(/^license\.workspace\s*=\s*true$/m);
    expect(wasmManifest).toMatch(/^publish\s*=\s*false$/m);
    expect(existsSync(WASM_LICENSE_PATH)).toBe(true);
    if (!existsSync(WASM_LICENSE_PATH)) return;
    expect(readFileSync(WASM_LICENSE_PATH, 'utf8')).toBe(readFileSync(ROOT_LICENSE_PATH, 'utf8'));
  });
});

describe('root runtime metadata', () => {
  it('pins the local Node major to the same version as CI', () => {
    expect(existsSync(NODE_VERSION_PATH)).toBe(true);
    if (!existsSync(NODE_VERSION_PATH)) return;

    const nodeVersion = readFileSync(NODE_VERSION_PATH, 'utf8').trim();
    const workflow = readFileSync(CI_WORKFLOW_PATH, 'utf8');
    const manifest = JSON.parse(readFileSync(PACKAGE_JSON_PATH, 'utf8')) as {
      engines?: { node?: string };
      packageManager?: string;
    };

    expect(nodeVersion).toBe('22');
    expect(workflow).toMatch(/node-version:\s*22/);
    expect(manifest.engines?.node).toMatch(/22/);
    expect(manifest.packageManager).toBe('pnpm@10.12.1');
  });

  it('keeps the production preload contract aligned with the modern browser floor', () => {
    expect(config.build?.target).toBe('es2022');
    expect(config.build?.modulePreload).toEqual({ polyfill: false });
  });
});
