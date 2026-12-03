/**
 * @jest-environment node
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { isPublicRoute } from '@/lib/auth/public-routes';
import { ICO_SIZES, brandIconSvg } from '@/lib/brand/brand-assets';
import { mark } from '@/lib/design/tokens';

/**
 * The favicon, home-screen icon and social preview are generated from First
 * Light (scripts/generate-brand-assets.ts, #157), so the mark is drawn once.
 * These hold the committed files to the generator, and keep them reachable by
 * the browsers and sites that ask for them without a session.
 */

const file = (path: string) => readFileSync(join(process.cwd(), path));

describe('app/icon.svg', () => {
  it('is what `npm run brand:assets` generates', () => {
    expect(file('app/icon.svg').toString('utf8')).toBe(brandIconSvg());
  });

  it('draws the sun in the token gold', () => {
    const svg = file('app/icon.svg').toString('utf8');
    expect(svg).toContain(mark.sunTop);
    expect(svg).toContain(mark.sunBottom);
  });
});

describe('app/favicon.ico', () => {
  const ico = file('app/favicon.ico');
  const count = ico.readUInt16LE(4);
  const frames = Array.from({ length: count }, (_, i) => {
    const at = 6 + i * 16;
    const size = ico.readUInt32LE(at + 8);
    const offset = ico.readUInt32LE(at + 12);
    return { px: ico.readUInt8(at), data: ico.subarray(offset, offset + size) };
  });

  it(`holds the mark at ${ICO_SIZES.join(', ')}px`, async () => {
    expect(ico.readUInt16LE(2)).toBe(1);
    expect(frames.map(frame => frame.px)).toEqual([...ICO_SIZES]);
    for (const frame of frames) {
      const meta = await sharp(frame.data).metadata();
      expect([meta.format, meta.width, meta.height]).toEqual([
        'png',
        frame.px,
        frame.px,
      ]);
    }
  });

  it('is gold at the sun, not the retired gold-to-coral tile', async () => {
    const frame = frames.find(f => f.px === 32)!;
    const { data, info } = await sharp(frame.data)
      .raw()
      .toBuffer({ resolveWithObject: true });
    // Just inside the top of the half-disc, on the centre line.
    const at = (17 * info.width + 16) * info.channels;
    const [r, g, b] = data.subarray(at, at + 3);
    expect(r).toBeGreaterThan(220);
    expect(g).toBeGreaterThan(160);
    expect(b).toBeLessThan(120);
  });
});

describe.each([
  ['app/apple-icon.png', 180, 180],
  ['app/opengraph-image.png', 1200, 630],
])('%s', (path, width, height) => {
  it(`is ${width} × ${height}`, async () => {
    const meta = await sharp(file(path)).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual([
      'png',
      width,
      height,
    ]);
  });
});

describe('the brand files', () => {
  it.each(['/icon.svg', '/apple-icon.png', '/opengraph-image.png'])(
    '%s is reachable without a session',
    path => {
      expect(isPublicRoute(path)).toBe(true);
    }
  );
});

describe('the retired marks', () => {
  it('leave no gradient logo tile in the style sheet', () => {
    expect(file('app/globals.css').toString('utf8')).not.toMatch(
      /nav-logo-enhanced/
    );
  });

  it("leave no letter tile in place of a salon's missing logo on /book", () => {
    const layout = file('components/booking/public-booking-layout.tsx');
    expect(layout.toString('utf8')).not.toMatch(/name\.charAt\(0\)/);
  });
});
