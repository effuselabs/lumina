import { mark, palette } from '@/lib/design/tokens';
import { faviconSvg } from './first-light';

/**
 * The brand files' inputs, in one place for the generator
 * (scripts/generate-brand-assets.ts) and the test that holds the files to it.
 */

/** The sizes inside app/favicon.ico. */
export const ICO_SIZES = [16, 32, 48] as const;

/** The mark in its colours on Lumina's ink, for icons that cannot theme. */
export function onInk() {
  return {
    sunTop: mark.sunTop,
    sunBottom: mark.sunBottom,
    horizon: palette.dark.inkStrong,
    background: palette.dark.canvas,
  };
}

/** The contents of app/icon.svg. */
export function brandIconSvg(): string {
  return faviconSvg({
    sunTop: mark.sunTop,
    sunBottom: mark.sunBottom,
    horizonOnLight: palette.light.inkStrong,
    horizonOnDark: palette.dark.inkStrong,
  });
}
