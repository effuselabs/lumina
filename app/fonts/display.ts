import localFont from 'next/font/local';

/**
 * Fraunces, preloaded, for the dashboard's pages (#160), whose headings are
 * set in it. The root's Fraunces is never preloaded, so pages that don't use
 * it never download it; with `display: optional`, that also meant a first
 * visit to the calendar drew its heading in the fallback serif. The dashboard
 * layout sets this face's variable over the root's, so its pages ask for the
 * file early enough to use it, and /book still never does.
 */
const preloadedFraunces = localFont({
  src: './fraunces-latin-400.woff2',
  weight: '400',
  display: 'optional',
  variable: '--font-fraunces',
  preload: true,
  adjustFontFallback: 'Times New Roman',
});

export const dashboardFontVariable = preloadedFraunces.variable;
