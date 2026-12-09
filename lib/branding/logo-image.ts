import type { LogoPlate } from '@/lib/branding/logo-plate';
import { contrastRatio } from '@/lib/design/contrast';
import { palette } from '@/lib/design/tokens';
import sharp, { type Metadata, type Sharp } from 'sharp';

/**
 * A salon's logo upload, made safe to serve (#162).
 *
 * Whatever arrives is decoded and drawn again as a fresh PNG: no metadata, no
 * embedded profile, nothing of the original file but its pixels, at most
 * 512px on its longer side. PNG because the link preview (`next/og`) draws
 * PNG and not WebP, and one stored copy serves the page, the emails and the
 * preview alike.
 *
 * SVG is refused rather than rasterised: an SVG can name other files to load,
 * and a salon's logo is not worth teaching the server to fetch.
 */

export const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
/** What an owner is told the upload takes. */
export const LOGO_TYPES_LABEL = 'PNG, JPG or WebP';
export const LOGO_MAX_BYTES = 5 * 1024 * 1024;
const LOGO_MAX_EDGE = 512;
/** A decompression bomb is refused before it is drawn: 40 megapixels. */
const MAX_INPUT_PIXELS = 40_000_000;
/** Smaller than this and it is a favicon, not a logo for a 80px plate. */
const MIN_EDGE = 32;

export interface ProcessedLogo {
  png: Buffer;
  width: number;
  height: number;
  plate: LogoPlate | null;
}

export class LogoImageError extends Error {
  constructor(readonly userMessage: string) {
    super(userMessage);
    this.name = 'LogoImageError';
  }
}

/** Re-encodes an upload and decides the plate it needs. */
export async function processLogo(input: Buffer): Promise<ProcessedLogo> {
  let image: Sharp;
  let meta: Metadata;
  try {
    image = sharp(input, {
      limitInputPixels: MAX_INPUT_PIXELS,
      failOn: 'error',
    });
    meta = await image.metadata();
  } catch {
    throw new LogoImageError(
      `That file isn’t an image we can read. Try a ${LOGO_TYPES_LABEL}.`
    );
  }
  if (!['png', 'jpeg', 'webp'].includes(meta.format ?? '')) {
    throw new LogoImageError(`Logos can be a ${LOGO_TYPES_LABEL}.`);
  }
  if ((meta.width ?? 0) < MIN_EDGE || (meta.height ?? 0) < MIN_EDGE) {
    throw new LogoImageError(
      `That image is too small. Use one at least ${MIN_EDGE * 4}px across.`
    );
  }

  try {
    const { data, info } = await image
      .rotate() // honour the camera's orientation, then forget it
      .resize(LOGO_MAX_EDGE, LOGO_MAX_EDGE, {
        fit: 'inside',
        withoutEnlargement: true,
      })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const png = await sharp(data, {
      raw: { width: info.width, height: info.height, channels: 4 },
    })
      .png({ compressionLevel: 9, adaptiveFiltering: true })
      .toBuffer();

    return {
      png,
      width: info.width,
      height: info.height,
      plate: plateFor(data),
    };
  } catch {
    throw new LogoImageError(
      `That image couldn’t be read to the end. Try saving it again as a ${LOGO_TYPES_LABEL}.`
    );
  }
}

/** Below this share of see-through pixels, the logo brings its own ground. */
const SEE_THROUGH_SHARE = 0.05;
/** The non-text contrast a mark needs against its plate (WCAG 1.4.11). */
const MARK_CONTRAST = 3;

/**
 * Which plate a logo needs, from its RGBA pixels.
 *
 * A logo with its own background is drawn on it, whatever the theme. One that
 * is see-through takes the plate behind it, which is the theme's surface: if
 * most of its marks fall below 3:1 against the dark surface, it needs the
 * light plate in both themes; against the light surface, the dark plate.
 */
export function plateFor(rgba: Uint8Array | Buffer): LogoPlate | null {
  let pixels = 0;
  let seeThrough = 0;
  let lostOnDark = 0;
  let lostOnLight = 0;
  /** Per colour: bit 1 lost on dark, bit 2 lost on light. Logos repeat colours. */
  const seen = new Map<number, number>();

  for (let i = 0; i < rgba.length; i += 4) {
    pixels++;
    if (rgba[i + 3] < 128) {
      seeThrough++;
      continue;
    }
    const key = (rgba[i] << 16) | (rgba[i + 1] << 8) | rgba[i + 2];
    let lost = seen.get(key);
    if (lost === undefined) {
      const hex = `#${key.toString(16).padStart(6, '0')}`;
      lost =
        (contrastRatio(hex, palette.dark.surface) < MARK_CONTRAST ? 1 : 0) |
        (contrastRatio(hex, palette.light.surface) < MARK_CONTRAST ? 2 : 0);
      seen.set(key, lost);
    }
    if (lost & 1) lostOnDark++;
    if (lost & 2) lostOnLight++;
  }

  const marks = pixels - seeThrough;
  if (marks === 0 || seeThrough / pixels < SEE_THROUGH_SHARE) return null;
  if (lostOnDark / marks > 0.5) return 'light';
  if (lostOnLight / marks > 0.5) return 'dark';
  return null;
}
