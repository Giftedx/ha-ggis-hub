// Visual gate — perceptual screenshot diff. The eye-gate the project
// has been missing: every other gate (typecheck, test, build, perf,
// determinism, security) verifies mechanism; this one verifies what
// the visitor actually SEES.
//
// Approach: capture the playfield canvas at a deterministic seed plus
// fixed animation phase, then compute two grayscale average hashes:
// a 16x16 / 256-bit whole-room signal for layout + palette and a
// 32x32 / 1024-bit protagonist-region signal for character detail.
// Both compare against tests/golden/visual-budgets.json via Hamming
// distance. Per-signal thresholds are reserved for browser/OS noise,
// not animation timing or accepted art drift.
//
// Modes:
//   capture  — take screenshot, save golden PNG + hash. Use when
//              intentionally accepting a new visual state.
//   verify   — take screenshot, compute hash, fail if Hamming over
//              threshold. Default mode.
//
// Usage (requires `vite preview` running on the configured port):
//   node scripts/smoke-visual-gate.mjs verify
//   node scripts/smoke-visual-gate.mjs capture
//
// Or via the run-visual-gate.mjs harness which builds + previews +
// runs + tears down. Pair that into haggis-eval as a future `visual`
// subcommand.

import { chromium } from 'playwright';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ahashFromPngBytes, hammingDistanceHex } from './visual-hash.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');
const GOLDEN_DIR = resolve(REPO_ROOT, 'tests', 'golden');
const BUDGET_FILE = resolve(GOLDEN_DIR, 'visual-budgets.json');

const URL_BASE = process.env.SCREENSHOT_URL ?? 'http://localhost:4173/';
const MODE = (process.argv[2] ?? 'verify').toLowerCase();

// Scene specs — each describes a deterministic capture. Add scenes
// here as the surface grows. Seed is forwarded as ?seed=N which the
// host uses for the WASM boundary's PRNG so each visit reproduces.
const SCENES = [
  {
    name: 'bothy-idle-seed-42',
    seed: 42,
    viewport: { width: 960, height: 540 },
    // Freeze renderer animation for the visual gate. Without this,
    // frame timing can spend most of the 8-bit Hamming budget on
    // hearth/particle/breath phase rather than real art drift.
    phaseSeconds: 0,
    // Wait for boundary boot + a couple of render frames to settle.
    settleMs: 1200,
    // Hamming-distance tolerance against the golden hash, out of 256
    // bits. Used as the default at capture time; verify mode reads the
    // per-scene tolerance from visual-budgets.json. Bootstrap default
    // sits at 8 — see visual-budgets.json _comment for the 2026-05-24
    // calibration that sourced this from 4 consecutive Linux CI runs
    // (stable 3-bit drift against the Windows-captured golden).
    toleranceBits: 8,
    // Whole-room aHash can miss a character-sized replacement after the
    // 540×360 frame is reduced to 16×16. Pin the fixed-seed protagonist
    // region independently at 32×32 so mascot silhouette/detail drift has
    // its own 1024-bit signal rather than borrowing room-scale tolerance.
    detail: {
      region: { left: 120, top: 155, width: 140, height: 115 },
      size: 32,
      toleranceBits: 24,
    },
  },
];

function log(...args) {
  console.log('[smoke-visual-gate]', ...args);
}

if (MODE !== 'capture' && MODE !== 'verify') {
  console.error(`unknown mode '${MODE}'; use capture or verify`);
  process.exit(2);
}

mkdirSync(GOLDEN_DIR, { recursive: true });

// Load existing budgets or seed a fresh file.
let budgets = { schema: 2, scenes: {} };
if (existsSync(BUDGET_FILE)) {
  try {
    budgets = JSON.parse(readFileSync(BUDGET_FILE, 'utf8'));
  } catch (err) {
    log('failed to parse existing visual-budgets.json — rewriting fresh');
    budgets = { schema: 2, scenes: {} };
  }
}
budgets.schema = 2;

async function captureScene(page, scene) {
  await page.setViewportSize(scene.viewport);
  const url = `${URL_BASE}?seed=${scene.seed}&visualGatePhase=${scene.phaseSeconds}`;
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForTimeout(scene.settleMs);
  // Serialize the backing bitmap rather than taking an element screenshot.
  // Playwright element screenshots include HTML chrome that overlaps the
  // element's rectangle; toDataURL keeps this gate about rendered room pixels.
  const canvas = await page.$('canvas.scene-canvas');
  if (!canvas) return page.screenshot({ type: 'png' });
  const dataUrl = await canvas.evaluate((element) => element.toDataURL('image/png'));
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

const browser = await chromium.launch();
let exitCode = 0;
const report = { mode: MODE, scenes: [] };

try {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`[ERROR] ${e.message}`));

  for (const scene of SCENES) {
    log(`scene: ${scene.name}`);
    const pngBytes = await captureScene(page, scene);
    const hash = await ahashFromPngBytes(pngBytes);
    const detailHash = await ahashFromPngBytes(pngBytes, {
      size: scene.detail.size,
      region: scene.detail.region,
    });

    if (MODE === 'capture') {
      const pngPath = resolve(GOLDEN_DIR, `${scene.name}.png`);
      writeFileSync(pngPath, pngBytes);
      budgets.scenes[scene.name] = {
        hash,
        toleranceBits: scene.toleranceBits,
        detail: {
          hash: detailHash,
          toleranceBits: scene.detail.toleranceBits,
          size: scene.detail.size,
          region: scene.detail.region,
        },
        capturedAt: new Date().toISOString(),
      };
      log(`  captured: ${pngPath}`);
      log(`  hash:     ${hash}`);
      log(`  detail:   ${detailHash}`);
      report.scenes.push({ name: scene.name, mode: 'capture', hash, detailHash });
      continue;
    }

    // verify mode
    const golden = budgets.scenes[scene.name];
    if (!golden) {
      log(`  no golden hash — run 'capture' first to bootstrap`);
      log(`  current hash: ${hash}`);
      exitCode = 1;
      report.scenes.push({ name: scene.name, mode: 'verify', status: 'no-golden', hash });
      continue;
    }
    if (!golden.detail) {
      log(`  no protagonist-detail golden — run 'capture' to accept the reviewed art`);
      log(`  current detail: ${detailHash}`);
      exitCode = 1;
      report.scenes.push({
        name: scene.name,
        mode: 'verify',
        status: 'no-detail-golden',
        hash,
        detailHash,
      });
      continue;
    }
    const distance = hammingDistanceHex(hash, golden.hash);
    const tolerance = golden.toleranceBits ?? scene.toleranceBits;
    const detailDistance = hammingDistanceHex(detailHash, golden.detail.hash);
    const detailTolerance = golden.detail.toleranceBits ?? scene.detail.toleranceBits;
    const detailBits = scene.detail.size * scene.detail.size;
    const wholeOk = distance <= tolerance;
    const detailOk = detailDistance <= detailTolerance;
    const ok = wholeOk && detailOk;
    log(`  golden:   ${golden.hash}`);
    log(`  current:  ${hash}`);
    log(`  hamming:  ${distance} / 256 (tolerance ${tolerance})  ${wholeOk ? 'OK' : 'DRIFT'}`);
    log(`  detail golden:  ${golden.detail.hash}`);
    log(`  detail current: ${detailHash}`);
    log(
      `  detail hamming: ${detailDistance} / ${detailBits} (tolerance ${detailTolerance})  ${detailOk ? 'OK' : 'DRIFT'}`
    );
    report.scenes.push({
      name: scene.name,
      mode: 'verify',
      status: ok ? 'ok' : 'drift',
      hash,
      golden: golden.hash,
      distance,
      tolerance,
      detailHash,
      detailGolden: golden.detail.hash,
      detailDistance,
      detailTolerance,
    });
    if (!ok) exitCode = 1;
  }

  if (errors.length > 0) {
    log('page errors during run:');
    for (const e of errors) log(`  ${e}`);
    exitCode = 1;
  }

  if (MODE === 'capture') {
    writeFileSync(BUDGET_FILE, JSON.stringify(budgets, null, 2) + '\n');
    log(`wrote ${BUDGET_FILE}`);
  }
} finally {
  await browser.close();
}

console.log(JSON.stringify(report, null, 2));
process.exit(exitCode);
