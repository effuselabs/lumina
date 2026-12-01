/**
 * The two typefaces, committed rather than fetched (#155, P7).
 *
 * `next/font/google` downloaded Inter from Google at build time, so a build
 * needed the network and a self-hosted copy depended on Google's servers. The
 * files are in this folder now, with their licence (OFL.txt).
 *
 * Inter is split the way Google serves it: Latin is preloaded; Latin Extended
 * (Łukasz, Dvořák) and Vietnamese (Nguyễn) are separate faces that a
 * browser fetches only when a page holds one of their characters. Each is its
 * own `localFont` because next/font/local takes one unicode-range per call.
 * `font-sans` stacks the two extra faces first and Latin last
 * (lib/design/tailwind-theme.ts): the browser skips, without downloading, any
 * face whose range does not hold the character, so plain text comes from
 * Latin, and Latin's metric-matched Arial fallback, which covers everything,
 * comes after all three rather than catching Ł before Latin Extended can.
 *
 * Fraunces is one static weight, display only: dashboard h1s and the booking
 * confirmation's date (docs/visual-language.md). `optional`, so it never
 * shifts layout, and never preloaded, so pages that do not use it never
 * download it.
 */
import localFont from 'next/font/local';

// Unicode ranges are Fontsource 5.3.0's (wght.css), which match Google's.
// next/font reads these options at build time, so each must be a literal.
const inter = localFont({
  src: './inter-latin-wght.woff2',
  weight: '100 900',
  display: 'swap',
  variable: '--font-inter',
  preload: true,
  adjustFontFallback: 'Arial',
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
    },
  ],
});

const interExtended = localFont({
  src: './inter-latin-ext-wght.woff2',
  weight: '100 900',
  display: 'swap',
  variable: '--font-inter-extended',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF',
    },
  ],
});

const interVietnamese = localFont({
  src: './inter-vietnamese-wght.woff2',
  weight: '100 900',
  display: 'swap',
  variable: '--font-inter-vietnamese',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB',
    },
  ],
});

const fraunces = localFont({
  src: './fraunces-latin-400.woff2',
  weight: '400',
  display: 'optional',
  variable: '--font-fraunces',
  preload: false,
  adjustFontFallback: 'Times New Roman',
});

/** Every face's variable, for the class on <html>. */
export const fontVariables = [
  inter.variable,
  interExtended.variable,
  interVietnamese.variable,
  fraunces.variable,
].join(' ');
