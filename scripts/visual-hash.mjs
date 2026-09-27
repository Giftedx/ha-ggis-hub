import sharp from 'sharp';

export async function ahashFromPngBytes(pngBytes, options = {}) {
  const size = options.size ?? 16;
  if ((size * size) % 8 !== 0) {
    throw new Error('hash size must produce complete bytes');
  }

  let image = sharp(pngBytes);
  if (options.region !== undefined) {
    image = image.extract(options.region);
  }
  const { data } = await image
    .resize(size, size, { fit: 'fill', kernel: 'lanczos3' })
    .grayscale()
    .raw()
    .toBuffer({ resolveWithObject: true });

  let sum = 0;
  for (const value of data) sum += value;
  const mean = sum / data.length;
  const hashBytes = Buffer.alloc(data.length / 8, 0);
  for (let index = 0; index < data.length; index += 1) {
    if (data[index] > mean) {
      hashBytes[index >> 3] |= 1 << (index & 7);
    }
  }
  return hashBytes.toString('hex');
}

export function hammingDistanceHex(aHex, bHex) {
  if (aHex.length !== bHex.length) {
    throw new Error(`hash length mismatch: ${aHex.length} vs ${bHex.length}`);
  }
  const a = Buffer.from(aHex, 'hex');
  const b = Buffer.from(bHex, 'hex');
  let distance = 0;
  for (let index = 0; index < a.length; index += 1) {
    let difference = a[index] ^ b[index];
    while (difference !== 0) {
      distance += difference & 1;
      difference >>>= 1;
    }
  }
  return distance;
}
