/**
 * sharp is native and reads Buffers, which jsdom's realm confuses.
 *
 * @jest-environment node
 */
import { plateFor, processLogo } from '@/lib/branding/logo-image';
import { logoPlateClass } from '@/lib/branding/logo-plate';
import sharp from 'sharp';

/** A square of one colour on a transparent ground, or on its own. */
async function logo(
  colour: { r: number; g: number; b: number },
  {
    size = 200,
    ground,
    format = 'png',
  }: {
    size?: number;
    ground?: { r: number; g: number; b: number };
    format?: 'png' | 'jpeg' | 'webp';
  } = {}
): Promise<Buffer> {
  const mark = await sharp({
    create: {
      width: size / 2,
      height: size / 2,
      channels: 4,
      background: { ...colour, alpha: 1 },
    },
  })
    .png()
    .toBuffer();
  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: ground
        ? { ...ground, alpha: 1 }
        : { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: mark, gravity: 'centre' }])
    .toFormat(format)
    .toBuffer();
}

const BLACK = { r: 20, g: 20, b: 20 };
const WHITE = { r: 250, g: 250, b: 250 };
const GOLD = { r: 200, g: 150, b: 40 };
/** 4:1 on white, 4.5:1 on the dark surface. */
const TEAL = { r: 37, g: 138, b: 143 };

describe('processLogo', () => {
  it('re-encodes whatever arrives as a PNG of its own pixels', async () => {
    const jpeg = await sharp({
      create: { width: 300, height: 120, channels: 3, background: GOLD },
    })
      .jpeg()
      .withMetadata({ exif: { IFD0: { Copyright: 'Somebody' } } })
      .toBuffer();

    const result = await processLogo(jpeg);
    const meta = await sharp(result.png).metadata();

    expect(meta.format).toBe('png');
    expect(meta.exif).toBeUndefined();
    expect([result.width, result.height]).toEqual([300, 120]);
  });

  it('keeps the longer side to 512px and never enlarges', async () => {
    const big = await sharp({
      create: { width: 2000, height: 1000, channels: 3, background: GOLD },
    })
      .png()
      .toBuffer();

    const result = await processLogo(big);

    expect([result.width, result.height]).toEqual([512, 256]);
  });

  it('refuses a file that is not an image', async () => {
    await expect(
      processLogo(Buffer.from('<html>hello</html>'))
    ).rejects.toThrow(/isn’t an image we can read/);
  });

  it('refuses SVG rather than drawing it', async () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200"/></svg>'
    );
    await expect(processLogo(svg)).rejects.toThrow(/PNG, JPG or WebP/);
  });

  it('refuses an image too small to be a logo', async () => {
    const tiny = await sharp({
      create: { width: 16, height: 16, channels: 3, background: GOLD },
    })
      .png()
      .toBuffer();
    await expect(processLogo(tiny)).rejects.toThrow(/too small/);
  });

  it('reads WebP', async () => {
    const result = await processLogo(await logo(GOLD, { format: 'webp' }));
    expect(result.width).toBe(200);
  });
});

describe('the plate a logo needs', () => {
  it('gives dark marks on a see-through ground a light plate', async () => {
    expect((await processLogo(await logo(BLACK))).plate).toBe('light');
  });

  it('gives light marks on a see-through ground a dark plate', async () => {
    expect((await processLogo(await logo(WHITE))).plate).toBe('dark');
  });

  it('leaves marks that read on both themes on the theme’s own plate', async () => {
    expect((await processLogo(await logo(TEAL))).plate).toBeNull();
  });

  it('leaves a logo with its own ground alone, however dark', async () => {
    expect(
      (await processLogo(await logo(BLACK, { ground: BLACK }))).plate
    ).toBeNull();
  });

  it('has no plate for an image with nothing drawn on it', () => {
    expect(plateFor(new Uint8Array(4 * 16))).toBeNull();
  });

  it('draws each plate the same in both themes', () => {
    expect(logoPlateClass('light')).toBe('bg-surface dark:bg-ink-strong');
    expect(logoPlateClass('dark')).toBe('bg-ink-strong dark:bg-surface');
    expect(logoPlateClass(null)).toBe('bg-surface');
  });
});
