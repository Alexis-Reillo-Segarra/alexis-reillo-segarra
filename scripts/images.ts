/*
 * The site's pictures:
 *
 * - the link preview (src/assets/og.png) and the README's banner (assets/banner.png): the name as the pen
 *   leaves it (src/data/signature.ts), on the site's black with its grain;
 * - with --avatar, the favicon and the touch icon (src/assets/favicon.png, apple-touch-icon.png): head and
 *   shoulders out of the 512px avatar, so the face still reads at 16px.
 *
 *   npm run images
 *   npm run images -- --avatar avatar.jpg
 *
 * Run it again when the name changes, after npm run signature.
 */
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import { signature } from '../src/data/signature.ts';

const BG = '#050505';
const INK = '#edece8';
const FACE = { left: 106, top: 0, width: 350, height: 350 } as const;

const { values } = parseArgs({ options: { avatar: { type: 'string' } } });

// The name across the middle of a dark picture this size, as wide as `across` of it
function picture(width: number, height: number, across: number): string {
  const [x = 0, y = 0, w = 1, h = 1] = signature.viewBox.split(' ').map(Number);
  const scale = Math.min((width * across) / w, (height * 0.6) / h);
  const left = (width - w * scale) / 2 - x * scale;
  const top = (height - h * scale) / 2 - y * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}">
  <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch"/>
    <feColorMatrix values="0 0 0 0 0.5 0 0 0 0 0.5 0 0 0 0 0.5 0 0 0 1 0"/></filter>
  <rect width="100%" height="100%" fill="${BG}"/>
  <rect width="100%" height="100%" filter="url(#grain)" opacity="0.07"/>
  <g transform="translate(${left.toFixed(2)} ${top.toFixed(2)}) scale(${scale.toFixed(4)})" fill="${INK}">
    ${signature.ink.map((d) => `<path d="${d}"/>`).join('\n    ')}
  </g>
</svg>`;
}

const draw = async (svg: string, path: string) => {
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(path);
  console.log(path);
};

await draw(picture(1200, 630, 0.62), 'src/assets/og.png');
await draw(picture(1600, 480, 0.5), 'assets/banner.png');

if (values.avatar !== undefined) {
  const face = sharp(values.avatar).extract(FACE);
  await face.clone().resize(96, 96).png().toFile('src/assets/favicon.png');
  await face.clone().resize(180, 180).png().toFile('src/assets/apple-touch-icon.png');
  console.log('src/assets/favicon.png\nsrc/assets/apple-touch-icon.png');
}
