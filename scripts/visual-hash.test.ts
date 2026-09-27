import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { ahashFromPngBytes, hammingDistanceHex } from './visual-hash.mjs';

async function flatPng(red: number, green: number, blue: number): Promise<Buffer> {
  return sharp({
    create: {
      width: 540,
      height: 360,
      channels: 4,
      background: { r: red, g: green, b: blue, alpha: 1 },
    },
  })
    .png()
    .toBuffer();
}

describe('visual hash', () => {
  it('detects a small protagonist-region change that the whole-room hash tolerates', async () => {
    const baseline = await flatPng(80, 80, 80);
    const changed = await sharp(baseline)
      .composite([
        {
          input: await sharp({
            create: {
              width: 36,
              height: 36,
              channels: 4,
              background: { r: 240, g: 240, b: 240, alpha: 1 },
            },
          })
            .png()
            .toBuffer(),
          left: 165,
          top: 185,
        },
      ])
      .png()
      .toBuffer();

    const wholeDistance = hammingDistanceHex(
      await ahashFromPngBytes(baseline),
      await ahashFromPngBytes(changed)
    );
    const region = { left: 120, top: 155, width: 140, height: 115 };
    const detailDistance = hammingDistanceHex(
      await ahashFromPngBytes(baseline, { size: 32, region }),
      await ahashFromPngBytes(changed, { size: 32, region })
    );

    expect(wholeDistance).toBeLessThanOrEqual(8);
    expect(detailDistance).toBeGreaterThan(24);
  });

  it('rejects hash sizes that cannot form complete bytes', async () => {
    const image = await flatPng(0, 0, 0);
    await expect(ahashFromPngBytes(image, { size: 3 })).rejects.toThrow(
      'hash size must produce complete bytes'
    );
  });

  it('counts changed bits and rejects mismatched hash lengths', () => {
    expect(hammingDistanceHex('00', '03')).toBe(2);
    expect(hammingDistanceHex('ff', 'ff')).toBe(0);
    expect(() => hammingDistanceHex('00', '0000')).toThrow('hash length mismatch');
  });
});
