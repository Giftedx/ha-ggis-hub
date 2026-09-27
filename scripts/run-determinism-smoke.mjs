// Build dist, start vite preview, run the determinism/replay smoke pair,
// then tear down. Mirrors run-browser-smokes.mjs but keeps haggis-eval
// `determinism` and `browser` separate.

import { spawnSync } from 'node:child_process';
import { spawnPnpm, spawnPnpmSync } from './pinned-pnpm.mjs';
import {
  assertPreviewPortAvailable,
  previewReadyTimeoutMs,
  waitForPreview,
} from './preview-readiness.mjs';

const NODE = process.execPath;

const PORT = process.env.HAGGIS_SMOKE_PORT ?? '43174';
const HOST = '127.0.0.1';
const portNumber = Number(PORT);
if (!/^(?:[1-9]\d{0,4})$/.test(PORT) || !Number.isInteger(portNumber) || portNumber > 65535) {
  throw new Error(`Invalid preview port: ${PORT}`);
}
const BASE = `http://${HOST}:${PORT}/`;
const PREVIEW_READY_TIMEOUT_MS = previewReadyTimeoutMs();
const SMOKES = ['scripts/smoke-determinism.mjs', 'scripts/smoke-replay-log.mjs'];

function log(...args) {
  console.log('[run-determinism-smoke]', ...args);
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
// See run-browser-smokes.mjs for why detached:true on POSIX — same
// process-group cleanup story.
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

  let failures = 0;
  for (const smoke of SMOKES) {
    log(`running ${smoke}…`);
    const r = spawnSync(NODE, [smoke], {
      stdio: 'inherit',
      env: { ...process.env, SCREENSHOT_URL: BASE },
    });
    if (r.status !== 0) {
      failures += 1;
      log(`FAIL ${smoke} (exit ${r.status})`);
    } else {
      log(`PASS ${smoke}`);
    }
  }
  failed = failures > 0;
} catch (err) {
  log('preview never became ready:', err.message);
  log('preview output:\n' + previewOut.join(''));
  failed = true;
} finally {
  log('killing preview');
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
  await new Promise((r) => setTimeout(r, 200));
}

process.exit(failed ? 1 : 0);
