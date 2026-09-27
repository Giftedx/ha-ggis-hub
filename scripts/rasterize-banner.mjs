// Build the 1600×400 README banner from the same canonical Wee Chieftain
// sprite as the room, OG card, and favicons.

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SPRITE_PATH = resolve(REPO_ROOT, 'public', 'art', 'wee-chieftain-idle.png');
const FONT_REGULAR_PATH = resolve(REPO_ROOT, 'public', 'fonts', 'old-standard-tt-latin-400.woff2');
const FONT_ITALIC_PATH = resolve(REPO_ROOT, 'public', 'fonts', 'old-standard-tt-latin-400i.woff2');
const OUTPUT_PATH = resolve(REPO_ROOT, 'assets', 'banner.png');

const WIDTH = 1600;
const HEIGHT = 400;
const SPRITE_BOX = { x: 1015, y: 35, width: 500, height: 330 };

const [fontRegular, fontItalic] = await Promise.all([
  readFile(FONT_REGULAR_PATH),
  readFile(FONT_ITALIC_PATH),
]);
const fontFace = `
  @font-face {
    font-family: 'Old Standard TT';
    src: url(data:font/woff2;base64,${fontRegular.toString('base64')}) format('woff2');
    font-style: normal;
    font-weight: 400;
  }
  @font-face {
    font-family: 'Old Standard TT';
    src: url(data:font/woff2;base64,${fontItalic.toString('base64')}) format('woff2');
    font-style: italic;
    font-weight: 400;
  }
`;

const backgroundSvg = Buffer.from(`
  <svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
    <defs>
      <style>${fontFace}</style>
      <radialGradient id="dawn" cx="77%" cy="0%" r="76%">
        <stop offset="0%" stop-color="#f4c8b8" stop-opacity="0.16"/>
        <stop offset="34%" stop-color="#7a4a9c" stop-opacity="0.09"/>
        <stop offset="76%" stop-color="#1a0e08" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="1600" height="400" fill="#160b06"/>
    <rect width="1600" height="400" fill="url(#dawn)"/>
    <g font-family="Old Standard TT, Georgia, serif">
      <text x="78" y="137" font-size="132" letter-spacing="-2" fill="#f0e6c8">ha<tspan fill="#e4a020">.</tspan>ggis</text>
      <text x="80" y="207" font-size="48" font-style="italic" fill="#c4a878">ha + ggis = haggis</text>
      <text x="80" y="306" font-size="36" fill="#f0e6c8">A wee front door for</text>
      <text x="80" y="350" font-size="36" fill="#f0e6c8">a family of Highland games.</text>
    </g>
    <rect x="7" y="7" width="1586" height="386" fill="none" stroke="#5a3a20" stroke-width="2"/>
  </svg>
`);

const background = await sharp(backgroundSvg, { density: 144 })
  .resize(WIDTH, HEIGHT, { fit: 'fill' })
  .png()
  .toBuffer();
const sprite = await sharp(SPRITE_PATH)
  .resize(SPRITE_BOX.width, SPRITE_BOX.height, {
    fit: 'contain',
    background: { r: 0, g: 0, b: 0, alpha: 0 },
    kernel: sharp.kernel.lanczos3,
  })
  .png()
  .toBuffer();
const banner = await sharp(background)
  .composite([{ input: sprite, left: SPRITE_BOX.x, top: SPRITE_BOX.y }])
  .png({ compressionLevel: 9, adaptiveFiltering: true })
  .toBuffer();

await writeFile(OUTPUT_PATH, banner);
console.log(`[rasterize-banner] wrote ${OUTPUT_PATH} (${banner.length} bytes)`);
