/**
 * Writes the images other software asks Lumina for, all drawn from First
 * Light (lib/brand/first-light.ts) in the token colours:
 *
 * - app/icon.svg — the browser-tab icon, its horizon following the tab
 *   strip's theme;
 * - app/favicon.ico — the same at 16, 32 and 48px on an ink tile, for
 *   browsers that do not take an SVG icon;
 * - app/apple-icon.png — the 180px home-screen icon;
 * - app/opengraph-image.png — the 1200 × 630 social preview.
 *
 * Next serves each from the file's name and links it from every page.
 * Run `npm run brand:assets` after changing the mark or its colours;
 * __tests__/brand/brand-assets.test.ts fails until you do.
 *
 *   npx tsx scripts/generate-brand-assets.ts
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { ICO_SIZES, brandIconSvg, onInk } from '../lib/brand/brand-assets';
import { socialPreviewSvg, tileSvg } from '../lib/brand/first-light';
import { previewLines } from '../lib/brand/preview-lines';
import { wordmark } from '../lib/brand/wordmark';

const app = join(__dirname, '..', 'app');

/** An .ico holding each image as PNG, which every current browser reads. */
function ico(pngs: ReadonlyArray<{ px: number; data: Buffer }>): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // icon
  header.writeUInt16LE(pngs.length, 4);
  let offset = 6 + 16 * pngs.length;
  const entries = pngs.map(({ px, data }) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(px >= 256 ? 0 : px, 0);
    entry.writeUInt8(px >= 256 ? 0 : px, 1);
    entry.writeUInt16LE(1, 4); // colour planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...pngs.map(({ data }) => data)]);
}

const png = (svg: string) => sharp(Buffer.from(svg)).png().toBuffer();

async function main() {
  const ink = onInk();

  writeFileSync(join(app, 'icon.svg'), brandIconSvg());

  const frames = await Promise.all(
    ICO_SIZES.map(async px => ({
      px,
      data: await png(tileSvg(ink, { px, inset: 0, radius: 6, compact: true })),
    }))
  );
  writeFileSync(join(app, 'favicon.ico'), ico(frames));

  writeFileSync(
    join(app, 'apple-icon.png'),
    await png(tileSvg(ink, { px: 180, inset: 0.14, radius: 0, compact: false }))
  );

  writeFileSync(
    join(app, 'opengraph-image.png'),
    await png(socialPreviewSvg(ink, wordmark, previewLines))
  );
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
