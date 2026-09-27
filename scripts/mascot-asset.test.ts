import { stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MASCOT_PATH = resolve(REPO_ROOT, 'public', 'art', 'wee-chieftain-idle.png');
const EXPECTED_WIDTH = 768;
const EXPECTED_HEIGHT = 512;
const MINIMUM_PADDING = 24;

describe('canonical Wee Chieftain asset', () => {
  it('uses the fixed renderer-safe 768x512 RGBA canvas', async () => {
    const metadata = await sharp(MASCOT_PATH).metadata();

    expect(metadata.width).toBe(EXPECTED_WIDTH);
    expect(metadata.height).toBe(EXPECTED_HEIGHT);
    expect(metadata.channels).toBe(4);
    expect(metadata.hasAlpha).toBe(true);
  });

  it('keeps transparent corners and at least 24px of subject padding', async () => {
    const { data, info } = await sharp(MASCOT_PATH).ensureAlpha().raw().toBuffer({
      resolveWithObject: true,
    });
    const alphaAt = (x: number, y: number): number =>
      data[(y * info.width + x) * info.channels + 3] ?? 255;

    expect(alphaAt(0, 0)).toBe(0);
    expect(alphaAt(info.width - 1, 0)).toBe(0);
    expect(alphaAt(0, info.height - 1)).toBe(0);
    expect(alphaAt(info.width - 1, info.height - 1)).toBe(0);

    let minX = info.width;
    let minY = info.height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < info.height; y += 1) {
      for (let x = 0; x < info.width; x += 1) {
        if (alphaAt(x, y) <= 16) continue;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }

    expect(minX).toBeGreaterThanOrEqual(MINIMUM_PADDING);
    expect(minY).toBeGreaterThanOrEqual(MINIMUM_PADDING);
    expect(info.width - 1 - maxX).toBeGreaterThanOrEqual(MINIMUM_PADDING);
    expect(info.height - 1 - maxY).toBeGreaterThanOrEqual(MINIMUM_PADDING);
  });

  it('contains no opaque chroma-key residue', async () => {
    const { data, info } = await sharp(MASCOT_PATH).ensureAlpha().raw().toBuffer({
      resolveWithObject: true,
    });
    let greenResiduePixels = 0;
    for (let offset = 0; offset < data.length; offset += info.channels) {
      const red = data[offset] ?? 0;
      const green = data[offset + 1] ?? 0;
      const blue = data[offset + 2] ?? 0;
      const alpha = data[offset + 3] ?? 0;
      if (alpha > 16 && green > 180 && green > red * 1.5 && green > blue * 1.5) {
        greenResiduePixels += 1;
      }
    }

    expect(greenResiduePixels).toBe(0);
  });

  it('stays below the 400KB canonical-source cap', async () => {
    const file = await stat(MASCOT_PATH);
    expect(file.size).toBeLessThan(400_000);
  });
});
