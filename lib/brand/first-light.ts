/**
 * First Light, Lumina's mark: a gold half-sun rising over a horizon
 * (docs/visual-language.md, "The mark"; chosen by Jeremy on 2026-10-27, #144).
 *
 * One geometry, drawn two ways: `components/brand/first-light.tsx` renders it
 * in the app, and the functions here write it as SVG markup for the files a
 * browser or another site asks for — the favicon, the home-screen icon and
 * the social preview — which `scripts/generate-brand-assets.ts` turns into
 * images. Nothing here is drawn by hand twice.
 */

/** Everything is placed on a 32-unit square. */
export const GRID = 32;

/** A half-disc of radius 7.5, centred at (16, 21). */
export const sun = { cx: 16, cy: 21, r: 7.5 } as const;

/**
 * The horizon: a thin line, not a stroke, just under the sun, its ends fading
 * to nothing over the outer 22% of each side.
 */
export const horizon = { x: 1, y: 21.9, width: 30, height: 1.4, fade: 0.22 };

/**
 * Below about 24px the fading line goes too faint, so the horizon there is a
 * solid 26 × 2 bar. Its top sits on a whole unit, so at 16px it covers exactly
 * one row of pixels.
 */
export const horizonBar = { x: 3, y: 22, width: 26, height: 2 } as const;

/** Rendered smaller than this, the mark uses `horizonBar`. */
export const COMPACT_BELOW_PX = 24;

/** The sun's outline: the upper half of the disc, closed along its base. */
export function sunPath(): string {
  const { cx, cy, r } = sun;
  return `M${cx - r} ${cy}A${r} ${r} 0 0 1 ${cx + r} ${cy}Z`;
}

/** The stops of the horizon's fade, as offsets and opacities. */
export function horizonFadeStops(): ReadonlyArray<[number, number]> {
  return [
    [0, 0],
    [horizon.fade, 1],
    [1 - horizon.fade, 1],
    [1, 0],
  ];
}

export interface MarkColours {
  sunTop: string;
  sunBottom: string;
  horizon: string;
}

interface MarkMarkup {
  /** `<defs>` content. */
  defs: string;
  /** The drawing itself. */
  body: string;
}

/**
 * The mark's markup on its 32-unit grid. `id` prefixes the gradient ids, so
 * two marks in one document never share one.
 */
function markMarkup(
  colours: MarkColours,
  options: { compact: boolean; id?: string }
): MarkMarkup {
  const id = options.id ?? 'fl';
  const sunGradient =
    `<linearGradient id="${id}-sun" x1="0" y1="${sun.cy - sun.r}" x2="0" y2="${sun.cy}" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0" stop-color="${colours.sunTop}"/>` +
    `<stop offset="1" stop-color="${colours.sunBottom}"/>` +
    '</linearGradient>';
  const sunShape = `<path d="${sunPath()}" fill="url(#${id}-sun)"/>`;

  if (options.compact) {
    const { x, y, width, height } = horizonBar;
    return {
      defs: sunGradient,
      body: `${sunShape}<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${colours.horizon}"/>`,
    };
  }

  const { x, y, width, height } = horizon;
  const fade =
    `<linearGradient id="${id}-horizon" x1="${x}" y1="0" x2="${x + width}" y2="0" gradientUnits="userSpaceOnUse">` +
    horizonFadeStops()
      .map(
        ([offset, opacity]) =>
          `<stop offset="${offset}" stop-color="${colours.horizon}" stop-opacity="${opacity}"/>`
      )
      .join('') +
    '</linearGradient>';
  return {
    defs: sunGradient + fade,
    body: `${sunShape}<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="url(#${id}-horizon)"/>`,
  };
}

/**
 * The browser-tab icon: the compact mark with no background. Its horizon is
 * ink on a light tab strip and turns light on a dark one, which an SVG
 * favicon can do and an .ico cannot.
 */
export function faviconSvg(colours: {
  sunTop: string;
  sunBottom: string;
  horizonOnLight: string;
  horizonOnDark: string;
}): string {
  const { defs } = markMarkup(
    { ...colours, horizon: colours.horizonOnLight },
    { compact: true }
  );
  const { x, y, width, height } = horizonBar;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${GRID} ${GRID}">`,
    `<style>.horizon{fill:${colours.horizonOnLight}}@media (prefers-color-scheme:dark){.horizon{fill:${colours.horizonOnDark}}}</style>`,
    `<defs>${defs}</defs>`,
    `<path d="${sunPath()}" fill="url(#fl-sun)"/>`,
    `<rect class="horizon" x="${x}" y="${y}" width="${width}" height="${height}"/>`,
    '</svg>',
    '',
  ].join('\n');
}

/**
 * The mark on a square tile of `background`, for icons that cannot follow the
 * theme: the .ico favicon and the home-screen icon. `inset` is the share of
 * the tile left empty on each side; `compact` picks the solid horizon, for
 * icons shown at tab size whatever their pixel count.
 */
export function tileSvg(
  colours: MarkColours & { background: string },
  options: { px: number; inset: number; radius: number; compact: boolean }
): string {
  const { compact } = options;
  const { defs, body } = markMarkup(colours, { compact });
  // The drawing spans y 13.5 to 24 on its grid. Centre that band rather than
  // the grid, so the mark sits in the middle of the tile, not low in it, and
  // move it by whole pixels so the solid horizon stays one crisp row.
  const inkTop = sun.cy - sun.r;
  const inkBottom = compact
    ? horizonBar.y + horizonBar.height
    : horizon.y + horizon.height;
  const scale = 1 - options.inset * 2;
  const unitPx = (options.px / GRID) * scale;
  const shiftPx = Math.round((GRID / 2 - (inkTop + inkBottom) / 2) * unitPx);
  const offset = (GRID * (1 - scale)) / 2;
  const dy = offset + (shiftPx / options.px) * GRID;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${options.px}" height="${options.px}" viewBox="0 0 ${GRID} ${GRID}">`,
    `<defs>${defs}</defs>`,
    `<rect width="${GRID}" height="${GRID}" rx="${options.radius}" fill="${colours.background}"/>`,
    `<g transform="translate(${offset} ${dy}) scale(${scale})">${body}</g>`,
    '</svg>',
  ].join('');
}

/**
 * The social preview, 1200 × 630: the same idea drawn wider. The horizon runs
 * the width of the frame and fades at both ends, the sun rises at its centre
 * in a faint glow of its own light, and the wordmark sits beneath.
 */
export function socialPreviewSvg(
  colours: MarkColours & { background: string },
  word: { path: string; width: number; capHeight: number },
  lines: ReadonlyArray<{ path: string; width: number }>
): string {
  const W = 1200;
  const H = 630;
  // One grid unit, in pixels.
  const k = 11;
  const cx = W / 2;
  const base = 212;
  const r = sun.r * k;
  // Thinner than the grid's line, which at this width would read as a bar,
  // and fading over more of each side.
  const lineY = base + 8;
  const lineH = 4;
  const capPx = 64;
  const wordScale = capPx / word.capHeight;
  const wordX = cx - (word.width * wordScale) / 2;
  const wordBaseline = lineY + lineH + 92 + capPx;
  // 40px type, the smallest that reads at the size a chat shows a preview.
  const lineScale = 40 / 2048;
  const stops = (
    [
      [0, 0],
      [0.36, 1],
      [0.64, 1],
      [1, 0],
    ] as const
  )
    .map(
      ([offset, opacity]) =>
        `<stop offset="${offset}" stop-color="${colours.horizon}" stop-opacity="${opacity}"/>`
    )
    .join('');
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`,
    '<defs>',
    `<linearGradient id="sun" x1="0" y1="${base - r}" x2="0" y2="${base}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${colours.sunTop}"/><stop offset="1" stop-color="${colours.sunBottom}"/></linearGradient>`,
    `<linearGradient id="horizon" x1="0" y1="0" x2="${W}" y2="0" gradientUnits="userSpaceOnUse">${stops}</linearGradient>`,
    `<radialGradient id="glow" cx="${cx}" cy="${base}" r="${r * 4}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${colours.sunTop}" stop-opacity="0.12"/><stop offset="1" stop-color="${colours.sunTop}" stop-opacity="0"/></radialGradient>`,
    `<clipPath id="sky"><rect width="${W}" height="${base}"/></clipPath>`,
    '</defs>',
    `<rect width="${W}" height="${H}" fill="${colours.background}"/>`,
    `<rect width="${W}" height="${base}" fill="url(#glow)" clip-path="url(#sky)"/>`,
    `<path d="M${cx - r} ${base}A${r} ${r} 0 0 1 ${cx + r} ${base}Z" fill="url(#sun)"/>`,
    `<rect x="0" y="${lineY}" width="${W}" height="${lineH}" fill="url(#horizon)"/>`,
    `<path transform="translate(${wordX} ${wordBaseline}) scale(${wordScale})" fill="${colours.horizon}" d="${word.path}"/>`,
    // What it is, for someone who only ever sees the link.
    ...lines.map(
      ({ path, width }, i) =>
        `<path transform="translate(${cx - (width * lineScale) / 2} ${wordBaseline + 92 + i * 54}) scale(${lineScale})" fill="${colours.horizon}" fill-opacity="0.78" d="${path}"/>`
    ),
    '</svg>',
  ].join('');
}
