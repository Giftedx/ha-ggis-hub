// Build dist, start vite preview, run smoke-visual-gate.mjs, tear
// down. Mirrors run-determinism-smoke.mjs so the haggis-eval `visual`
// gate stays a thin shell-out wrapper.
//
// Default mode is verify; pass `capture` to bootstrap or re-baseline.
//
// Exit 0: gate passed (or capture wrote new goldens).
// Exit 1: drift detected, page errored, or build failed.

import { spawnSync } from 'node:child_process';
import { spawnPnpm, spawnPnpmSync } from './pinned-pnpm.mjs';
import {
  assertPreviewPortAvailable,
  previewReadyTimeoutMs,
  waitForPreview,
} from './preview-readiness.mjs';

const NODE = process.execPath;

const PORT = process.env.HAGGIS_SMOKE_PORT ?? '43175';
const HOST = '127.0.0.1';
const portNumber = Number(PORT);
if (!/^(?:[1-9]\d{0,4})$/.test(PORT) || !Number.isInteger(portNumber) || portNumber > 65535) {
  throw new Error(`Invalid preview port: ${PORT}`);
}
const BASE = `http://${HOST}:${PORT}/`;
const PREVIEW_READY_TIMEOUT_MS = previewReadyTimeoutMs();
const SMOKE = 'scripts/smoke-visual-gate.mjs';
const MODE = (process.argv[2] ?? 'verify').toLowerCase();

function log(...args) {
  console.log('[run-visual-gate]', ...args);
}

function buildDist() {
  log('building dist…');
  const r = spawnPnpmSync(['run', 'build'], { stdio: 'inherit' });
  if (r.status !== 0) {
    log('build failed; aborting');
    process.exit(1);
  }
}

buildDist();
await assertPreviewPortAvailable(portNumber, HOST);

log(`starting preview on ${HOST}:${PORT} (ready timeout ${PREVIEW_READY_TIMEOUT_MS}ms)…`);
// See run-browser-smokes.mjs for why detached:true on POSIX.
const isPosix = process.platform !== 'win32';
const preview = spawnPnpm(
  ['exec', 'vite', 'preview', '--host', HOST, '--port', PORT, '--strictPort'],
  {
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: isPosix,
  }
);

const previewOut = [];
preview.stdout.on('data', (b) => previewOut.push(b.toString()));
preview.stderr.on('data', (b) => previewOut.push(b.toString()));

let failed = false;
try {
  await waitForPreview(BASE, preview, { timeoutMs: PREVIEW_READY_TIMEOUT_MS });
  log(`preview ready at ${BASE}`);

  const result = spawnSync(NODE, [SMOKE, MODE], {
    stdio: 'inherit',
    env: { ...process.env, SCREENSHOT_URL: BASE },
  });
  if (result.status !== 0) {
    failed = true;
  }
} catch (err) {
  log('preview never came up:', err.message);
  log('preview output:');
  console.log(previewOut.join(''));
  failed = true;
} finally {
  if (preview.pid && !preview.killed) {
    try {
      if (isPosix) process.kill(-preview.pid, 'SIGTERM');
      else {
        spawnSync('taskkill', ['/pid', String(preview.pid), '/T', '/F'], { stdio: 'ignore' });
      }
    } catch {
      // Already dead.
    }
  }
}

process.exit(failed ? 1 : 0);
