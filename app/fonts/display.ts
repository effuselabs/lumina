import localFont from 'next/font/local';

/**
 * Fraunces, preloaded, for the pages that show it from the first paint: the
 * dashboard's (#160), whose headings are set in it, and the home page's
 * example ticket (#210). The root's Fraunces is never preloaded, so pages
 * that don't use it never download it; with `display: optional`, that also
 * meant a first visit to the calendar drew its heading in the fallback
 * serif. These pages set this face's variable over the root's, so they ask
 * for the file early enough to use it, and /book still never does.
 */
const preloadedFraunces = localFont({
  src: './fraunces-latin-400.woff2',
  weight: '400',
  display: 'optional',
  variable: '--font-fraunces',
  preload: true,
  adjustFontFallback: 'Times New Roman',
});

export const displayFontVariable = preloadedFraunces.variable;
