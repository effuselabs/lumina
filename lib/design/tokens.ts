/**
 * Lumina design tokens — the single source of truth.
 *
 * Every colour, spacing step, radius, shadow and font in the product is
 * declared here and nowhere else. Tailwind's theme (`tailwind-theme.ts`, which
 * generates app/theme.css) imports this file rather than restating values, and
 * the CSS custom properties consumed by the runtime theme switcher are
 * generated from `cssVariables` below.
 *
 * WHY THIS FILE EXISTS
 * Values were previously duplicated across four places: app/globals.css
 * (4,224 lines, 751 custom classes), app/design-tokens/*.css (475 custom
 * properties), tailwind.config.ts (575 lines plus a hand-maintained safelist),
 * and per-component variants. They had drifted: `--neutral-100` was defined
 * twice with different values (#f5f5f5 and #f8fafc), and brand hexes appeared
 * in both upper and lower case (#FFD25A vs #ffd25a). There was no single place
 * a design fix could land, which is why design fixes kept being redone.
 *
 * RULES
 * - No raw hex in .tsx files. Import from here, or use a Tailwind class.
 * - Adding a colour means adding it here first.
 * - The brand guide in docs/brand/ is generated from this file, so it cannot
 *   drift from the application.
 */

/**
 * Brand palette. These five are the identity — do not alter them without an
 * explicit brand decision.
 */
export const brand = {
  /** Primary. Start of the Lumina Radiant gradient. */
  gold: '#FFD25A',
  /** Primary. End of the Lumina Radiant gradient. */
  coral: '#FF7A5A',
  /** Warm tint used for soft fills and highlights. */
  peach: '#FFE5B4',
  /** Secondary. Deep, grounding background and heading colour. */
  deepTeal: '#0B2B33',
  /** Neutral warm base used for large calm surfaces. */
  cream: '#F7F5F0',
} as const;

/**
 * Neutral ramp. Canonical values — this ramp previously existed twice with
 * conflicting definitions.
 */
export const neutral = {
  50: '#FAFAFA',
  100: '#F5F5F5',
  200: '#E5E5E5',
  300: '#D4D4D4',
  400: '#A3A3A3',
  500: '#737373',
  600: '#525252',
  700: '#404040',
  800: '#262626',
  900: '#171717',
} as const;

/**
 * Semantic status colours. Each is used as text on white as well as a fill,
 * so each meets AA (4.5:1) against white both ways round — `contrastPairs`
 * below holds them to it.
 *
 * success and warning were #16A34A (3.30:1) and #D97706 (3.19:1), which
 * failed as text. info was #0284C7 (4.10:1, also failing) here while the CSS
 * rendered #2563EB (5.17:1): the two had drifted, and this file was the one
 * nobody saw. It now holds what renders. `app/globals.css` repeats these as
 * `--semantic-*`; __tests__/design/css-token-parity.test.ts fails if the two
 * disagree again.
 */
export const status = {
  success: '#15803D',
  warning: '#B45309',
  error: '#DC2626',
  info: '#2563EB',
} as const;

/**
 * Status colours for dark mode. `status` is tuned for white and falls to
 * 3.5–4.1:1 on the dark surfaces, so dark mode swaps these in: each clears
 * 5.3:1 as text on every dark surface, and fills carry dark text rather than
 * white — `contrastPairs` holds both.
 */
export const statusOnDark = {
  success: '#4ADE80',
  warning: '#FBBF24',
  error: '#F87171',
  info: '#60A5FA',
} as const;

/** Pure white and black, for the places a named neutral would be a lie. */
export const base = {
  white: '#FFFFFF',
  black: '#000000',
} as const;

/** Chart series beyond the brand colours. */
export const chart = {
  blue: '#3B82F6',
  amber: '#F59E0B',
  violet: '#8B5CF6',
  slate: '#6B7280',
  cyan: '#06B6D4',
} as const;

/**
 * Theme surfaces: the light and dark values `app/globals.css` maps its
 * `--color-*` properties onto, beyond the brand and neutral ramps.
 */
export const themeSurface = {
  lightForegroundSecondary: '#2D5A5F',
  lightBorder: '#E5E7EB',
  lightBorderMuted: '#F3F4F6',
  lightBackgroundMuted: '#F9FAFB',
  lightTextDisabled: '#D1D5DB',
  secondaryHover: '#0F3A44',
  darkBackground: '#0A0A0A',
  darkForegroundSecondary: '#A1A1AA',
  /** Was #71717A: 3.71:1 on a dark card. This clears 4.5:1 on all three. */
  darkForegroundMuted: '#94949C',
  darkBorder: '#27272A',
  darkBorderMuted: '#1F1F23',
  darkTextDisabled: '#3F3F46',
} as const;

/**
 * Gold on ink, the approved direction (P2, P3; docs/visual-language.md). Ink
 * neutrals at hue 220 with gold the only accent, measured in OKLCH and
 * written here as the sRGB they convert to, so the contrast checks can read
 * them. The OKLCH source of each is beside it. Steps the prototype did not
 * name (sunken, the soft and strong lines, soft and faint ink) sit on the
 * same ramp between the ones it did.
 */
export const palette = {
  dark: {
    canvas: '#090D0F', // oklch(0.155 0.008 220)
    sunken: '#0D1113', // oklch(0.175 0.008 220)
    surface: '#111618', // oklch(0.195 0.009 220)
    raised: '#191F21', // oklch(0.235 0.010 220)
    line: '#2B3234', // oklch(0.31 0.010 220)
    lineStrong: '#3D4446', // oklch(0.38 0.010 220)
    /** What outlines a control: 3:1 on every surface (#252). */
    lineControl: '#646C6E', // oklch(0.53 0.010 220)
    inkStrong: '#F0F4F6', // oklch(0.965 0.005 220)
    ink: '#D2D9DB', // oklch(0.88 0.008 220)
    inkSoft: '#B8BFC2', // oklch(0.80 0.009 220)
    inkMuted: '#9EA6A9', // oklch(0.72 0.010 220)
    inkFaint: '#6E7678', // oklch(0.56 0.010 220)
    /** Gold as text, and the now-line. */
    gold: '#F9CB52', // oklch(0.86 0.145 88)
  },
  light: {
    canvas: '#F8FBFB', // oklch(0.985 0.003 220)
    sunken: '#EDF1F2', // oklch(0.955 0.004 220)
    surface: '#FFFFFF', // oklch(1 0 0)
    raised: '#F2F6F7', // oklch(0.97 0.004 220)
    line: '#DBE1E2', // oklch(0.905 0.006 220)
    lineStrong: '#CCD2D4', // oklch(0.86 0.007 220)
    lineControl: '#848C8F', // oklch(0.64 0.010 220)
    inkStrong: '#111A1D', // oklch(0.21 0.015 220)
    ink: '#2D373B', // oklch(0.33 0.015 220)
    inkSoft: '#444F53', // oklch(0.42 0.015 220)
    inkMuted: '#5B6569', // oklch(0.50 0.014 220)
    inkFaint: '#929A9D', // oklch(0.68 0.010 220)
    /**
     * Gold as text: gold itself is 1.5:1 on white, so light takes bronze, a
     * step deeper than the prototype's .52 so it holds 4.5:1 on `line` too,
     * where hovered rows put it.
     */
    gold: '#875800', // oklch(0.50 0.11 75)
  },
  /** The gold fill, the same in both themes: the metallic button. */
  fill: {
    top: '#FDDB72', // oklch(0.90 0.13 92)
    bottom: '#F7C243', // oklch(0.84 0.15 85)
    hoverTop: '#FFE17C', // oklch(0.92 0.13 92)
    hoverBottom: '#FDCA4E', // oklch(0.86 0.15 85)
    pressed: '#ECBD4A', // oklch(0.82 0.14 86)
    border: '#C5953B', // oklch(0.70 0.12 80)
    /** Text on gold. */
    ink: '#111A1D', // oklch(0.21 0.015 220)
    /** The inset highlight along the button's top edge. */
    shine: '#FFFFFF73', // oklch(1 0 0 / 0.45)
    /** The inset shade along its lower edge. */
    shade: '#B07A2059', // oklch(0.62 0.12 75 / 0.35)
  },
  /** The focus ring: gold on dark, a deeper gold on light. */
  focus: { dark: '#F9CB52', light: '#996516' }, // oklch(0.55 0.11 72)
} as const;

/**
 * Status messages in both themes (#68): a tint to sit on, its border, and
 * the text that reads on it and on every surface. Text has its own value
 * because `status` is tuned for white: on the gold-on-ink surfaces its
 * success, warning and error fall to 4.3–4.4:1 in light.
 *
 * Light tints are Tailwind 3's 50 steps, the pale boxes in use today, with
 * its 200 steps as borders. Dark tints are `statusOnDark` at 12% over the
 * dark surface, borders at 30%, so a notice no longer glares on a dark page.
 * Dark text is `statusOnDark`, written out rather than referenced: see "No
 * work at load" at the end of this file.
 */
export const statusTheme = {
  light: {
    success: { tint: '#F0FDF4', line: '#BBF7D0', ink: '#166534' },
    warning: { tint: '#FFFBEB', line: '#FDE68A', ink: '#92400E' },
    error: { tint: '#FEF2F2', line: '#FECACA', ink: '#B91C1C' },
    info: { tint: '#EFF6FF', line: '#BFDBFE', ink: '#1D4ED8' },
  },
  dark: {
    success: { tint: '#182E24', line: '#225237', ink: '#4ADE80' },
    warning: { tint: '#2D2A19', line: '#57491C', ink: '#FBBF24' },
    error: { tint: '#2D2123', line: '#563133', ink: '#F87171' },
    info: { tint: '#1A2733', line: '#29415C', ink: '#60A5FA' },
  },
} as const;

/**
 * The calendar's category hues (docs/visual-language.md, "Category and staff
 * hues"): a service's menu category picks one, in the salon's category order.
 * Each is a 3px bar in the hue on a tint of it, 14% in dark and 10% in light,
 * which the calendar takes with an opacity modifier (`bg-hue-rose/14`). The
 * bar is a mark, never text: the block's words are ink. "No purple" is for
 * Lumina's own brand surfaces only, so Iris and Orchid are allowed here.
 */
export const categoryHues = {
  rose: { dark: '#F09DA3', light: '#A85F65' }, // oklch(0.78 0.10 15) / oklch(0.57 0.095 15)
  clay: { dark: '#EDA382', light: '#A66446' }, // oklch(0.78 0.10 45) / oklch(0.57 0.095 45)
  sage: { dark: '#9CC685', light: '#5F8449' }, // oklch(0.78 0.10 135) / oklch(0.57 0.095 135)
  jade: { dark: '#70CCAE', light: '#2F896F' }, // oklch(0.78 0.10 170) / oklch(0.57 0.095 170)
  lagoon: { dark: '#5DCBD1', light: '#0B888D' }, // oklch(0.78 0.10 200) / oklch(0.57 0.095 200)
  sky: { dark: '#74C2EE', light: '#3580A7' }, // oklch(0.78 0.10 235) / oklch(0.57 0.095 235)
  iris: { dark: '#AAB1F7', light: '#6C71AE' }, // oklch(0.78 0.10 280) / oklch(0.57 0.095 280)
  orchid: { dark: '#DCA0D6', light: '#976292' }, // oklch(0.78 0.10 330) / oklch(0.57 0.095 330)
} as const;

/**
 * Theme-aware surfaces, text and lines: one name, a light and a dark value.
 * Generated into `app/tokens.css` as `--ui-*` under `:root` and `.dark`, and
 * exposed to Tailwind as `bg-surface-*`, `text-ink-*` and `border-line-*`, so
 * a component writes `text-ink-strong` once instead of
 * `text-gray-900 dark:text-…`.
 *
 * Since stage 2 (#155) every value comes from `palette`, gold on ink;
 * `semantic-colours.test.ts` holds them to it. Before, each light value was
 * the Tailwind gray it replaced, so moving components onto these names
 * changed nothing; this is where the look changes.
 */
export function themed() {
  return {
    canvas: { light: palette.light.canvas, dark: palette.dark.canvas },
    surface: { light: palette.light.surface, dark: palette.dark.surface },
    'surface-muted': { light: palette.light.canvas, dark: palette.dark.canvas },
    'surface-sunken': {
      light: palette.light.sunken,
      dark: palette.dark.sunken,
    },
    'surface-raised': {
      light: palette.light.raised,
      dark: palette.dark.raised,
    },
    'surface-strong': { light: palette.light.line, dark: palette.dark.line },
    /** Skeleton bars and inactive dots. */
    'surface-dim': {
      light: palette.light.lineStrong,
      dark: palette.dark.lineStrong,
    },
    'ink-strong': {
      light: palette.light.inkStrong,
      dark: palette.dark.inkStrong,
    },
    'ink-deep': {
      light: palette.light.inkStrong,
      dark: palette.dark.inkStrong,
    },
    /**
     * The old brand text (deep teal) is ink now: headings read in ink-strong,
     * and gold text is kept for accents (P2, and no gold at all on /book).
     */
    'ink-brand': {
      light: palette.light.inkStrong,
      dark: palette.dark.inkStrong,
    },
    'ink-gold': { light: palette.light.gold, dark: palette.dark.gold },
    ink: { light: palette.light.ink, dark: palette.dark.ink },
    'ink-soft': { light: palette.light.inkSoft, dark: palette.dark.inkSoft },
    'ink-muted': { light: palette.light.inkMuted, dark: palette.dark.inkMuted },
    /** Placeholders and decoration only, as gray-400 was. */
    'ink-faint': { light: palette.light.inkFaint, dark: palette.dark.inkFaint },
    line: { light: palette.light.line, dark: palette.dark.line },
    'line-strong': {
      light: palette.light.lineStrong,
      dark: palette.dark.lineStrong,
    },
    /** The edge of a field, a checkbox or a switch: held to 3:1 (#252). */
    'line-control': {
      light: palette.light.lineControl,
      dark: palette.dark.lineControl,
    },
    'line-soft': { light: palette.light.sunken, dark: palette.dark.raised },
    gold: { light: palette.fill.bottom, dark: palette.fill.bottom },
    'gold-top': { light: palette.fill.top, dark: palette.fill.top },
    'gold-hover': {
      light: palette.fill.hoverBottom,
      dark: palette.fill.hoverBottom,
    },
    'gold-hover-top': {
      light: palette.fill.hoverTop,
      dark: palette.fill.hoverTop,
    },
    'gold-pressed': { light: palette.fill.pressed, dark: palette.fill.pressed },
    'gold-border': { light: palette.fill.border, dark: palette.fill.border },
    'gold-ink': { light: palette.fill.ink, dark: palette.fill.ink },
    'gold-shine': { light: palette.fill.shine, dark: palette.fill.shine },
    'gold-shade': { light: palette.fill.shade, dark: palette.fill.shade },
    focus: { light: palette.focus.light, dark: palette.focus.dark },
    // Status messages (#68): `bg-tint-error`, `border-line-error`,
    // `text-ink-error`.
    'tint-success': {
      light: statusTheme.light.success.tint,
      dark: statusTheme.dark.success.tint,
    },
    'tint-warning': {
      light: statusTheme.light.warning.tint,
      dark: statusTheme.dark.warning.tint,
    },
    'tint-error': {
      light: statusTheme.light.error.tint,
      dark: statusTheme.dark.error.tint,
    },
    'tint-info': {
      light: statusTheme.light.info.tint,
      dark: statusTheme.dark.info.tint,
    },
    'line-success': {
      light: statusTheme.light.success.line,
      dark: statusTheme.dark.success.line,
    },
    'line-warning': {
      light: statusTheme.light.warning.line,
      dark: statusTheme.dark.warning.line,
    },
    'line-error': {
      light: statusTheme.light.error.line,
      dark: statusTheme.dark.error.line,
    },
    'line-info': {
      light: statusTheme.light.info.line,
      dark: statusTheme.dark.info.line,
    },
    'ink-success': {
      light: statusTheme.light.success.ink,
      dark: statusTheme.dark.success.ink,
    },
    'ink-warning': {
      light: statusTheme.light.warning.ink,
      dark: statusTheme.dark.warning.ink,
    },
    'ink-error': {
      light: statusTheme.light.error.ink,
      dark: statusTheme.dark.error.ink,
    },
    'ink-info': {
      light: statusTheme.light.info.ink,
      dark: statusTheme.dark.info.ink,
    },
    // The calendar's category hues, bars only: `bg-hue-sage`, `bg-hue-sage/14`.
    'hue-rose': {
      light: categoryHues.rose.light,
      dark: categoryHues.rose.dark,
    },
    'hue-clay': {
      light: categoryHues.clay.light,
      dark: categoryHues.clay.dark,
    },
    'hue-sage': {
      light: categoryHues.sage.light,
      dark: categoryHues.sage.dark,
    },
    'hue-jade': {
      light: categoryHues.jade.light,
      dark: categoryHues.jade.dark,
    },
    'hue-lagoon': {
      light: categoryHues.lagoon.light,
      dark: categoryHues.lagoon.dark,
    },
    'hue-sky': { light: categoryHues.sky.light, dark: categoryHues.sky.dark },
    'hue-iris': {
      light: categoryHues.iris.light,
      dark: categoryHues.iris.dark,
    },
    'hue-orchid': {
      light: categoryHues.orchid.light,
      dark: categoryHues.orchid.dark,
    },
  } as const;
}

type Themed = keyof ReturnType<typeof themed>;

/**
 * `themed` as Tailwind colours: `surface-muted` becomes `surface.muted`, and
 * a bare `ink` becomes `ink.DEFAULT`, each pointing at its `--ui-*` property.
 */
export function themedTailwindColours(): Record<
  string,
  Record<string, string>
> {
  const colours: Record<string, Record<string, string>> = {};
  for (const name of Object.keys(themed())) {
    // Split at the first hyphen only: `gold-hover-top` is gold's
    // `hover-top`, not a second `hover` that overwrites `gold-hover`.
    const [group, ...rest] = name.split('-');
    const step = rest.length ? rest.join('-') : 'DEFAULT';
    colours[group] = { ...colours[group], [step]: `var(--ui-${name})` };
  }
  return colours;
}

/**
 * Email templates. Mail clients ignore CSS variables and most stylesheets, so
 * templates inline literal colours — taken from here, so they still have one
 * source.
 */
export const email = {
  canvas: '#F6F9FC',
  divider: '#E6EBF1',
  text: '#111827',
  textMuted: '#6B7280',
  /**
   * The HTML-string templates in lib/email/templates/*.ts, which carry their
   * own greys and callout tints. Recorded at their exact values so moving them
   * here changed no email; aligning them with the React template above is a
   * design change, not a refactor.
   */
  html: {
    page: '#F5F5F5',
    body: '#333333',
    bodyMuted: '#666666',
    panel: '#F9F9F9',
    rule: '#E0E0E0',
    reminderSurface: '#FFF8E1',
    cancellationSurface: '#FFF3F3',
    cancellationAccent: '#D32F2F',
    bookingSurface: '#F0F8FF',
  },
} as const;

/** Gradients. The radiant gradient is the single strongest brand signal. */
/**
 * Tailwind 3's default palette, frozen at the shades the app still uses (#154).
 *
 * Tailwind 4 redrew its default palette in OKLCH: `red-500`, `green-600` and
 * the rest became new, more saturated colours, and `purple-600` falls outside
 * sRGB altogether. Left alone, the upgrade would have shifted every status
 * badge, avatar and alert that uses them. These are the 3.4 values, so the
 * upgrade changes nothing visible. They are not tokens to design with: new work
 * uses the semantic colours above, and each shade goes when its last class
 * does. `__tests__/design/tailwind-3-compat.test.ts` keeps this list equal to
 * the shades in use, so it can only shrink.
 */
export const tailwind3Palette = {
  blue: {
    50: '#eff6ff',
    100: '#dbeafe',
    200: '#bfdbfe',
    300: '#93c5fd',
    500: '#3b82f6',
    600: '#2563eb',
    800: '#1e40af',
  },
  gray: {
    50: '#f9fafb',
    100: '#f3f4f6',
    // Also the default border colour: see the compatibility block in globals.css.
    200: '#e5e7eb',
    400: '#9ca3af',
    500: '#6b7280',
    700: '#374151',
    900: '#111827',
  },
  green: {
    50: '#f0fdf4',
    100: '#dcfce7',
    200: '#bbf7d0',
    300: '#86efac',
    500: '#22c55e',
    600: '#16a34a',
    800: '#166534',
  },
  orange: {
    200: '#fed7aa',
    400: '#fb923c',
    500: '#f97316',
    600: '#ea580c',
  },
  purple: {
    50: '#faf5ff',
    200: '#e9d5ff',
    300: '#d8b4fe',
    600: '#9333ea',
  },
  red: {
    100: '#fee2e2',
    500: '#ef4444',
    600: '#dc2626',
    700: '#b91c1c',
    800: '#991b1b',
  },
} as const;

export const gradients = {
  /** brand.gold to brand.coral, written out (see "No work at load"). */
  radiant: 'linear-gradient(135deg, #FFD25A 0%, #FF7A5A 100%)',
  radiantReverse: 'linear-gradient(135deg, #FF7A5A 0%, #FFD25A 100%)',
  /** The radiant gradient a shade deeper, for a pressed or hovered control. */
  radiantPressed: 'linear-gradient(135deg, #FFCD47 0%, #FF6B47 100%)',
} as const;

/**
 * Typography. Inter for interface and data; Fraunces, one weight, for dashboard
 * h1s and the booking confirmation's date only; IBM Plex Mono for code. The
 * files are committed in app/fonts.
 */
export const typography = {
  fontFamily: {
    sans: ['Inter', 'system-ui', 'sans-serif'],
    display: ['Fraunces', 'Georgia', 'serif'],
    mono: ['IBM Plex Mono', 'ui-monospace', 'monospace'],
  },
  fontSize: {
    xs: '0.75rem',
    sm: '0.875rem',
    base: '1rem',
    lg: '1.125rem',
    xl: '1.25rem',
    '2xl': '1.5rem',
    '3xl': '1.875rem',
    '4xl': '2.25rem',
    '5xl': '3rem',
  },
  fontWeight: {
    normal: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
  },
} as const;

/** Spacing scale, in rem. Keyed by the Tailwind step name. */
export const spacing = {
  0: '0',
  1: '0.25rem',
  2: '0.5rem',
  3: '0.75rem',
  4: '1rem',
  5: '1.25rem',
  6: '1.5rem',
  8: '2rem',
  10: '2.5rem',
  12: '3rem',
  16: '4rem',
  20: '5rem',
  24: '6rem',
} as const;

export const radii = {
  none: '0',
  sm: '0.25rem',
  md: '0.5rem',
  lg: '0.75rem',
  xl: '1rem',
  full: '9999px',
} as const;

export const shadows = {
  sm: '0 1px 2px 0 rgb(11 43 51 / 0.05)',
  md: '0 4px 6px -1px rgb(11 43 51 / 0.10), 0 2px 4px -2px rgb(11 43 51 / 0.10)',
  lg: '0 10px 15px -3px rgb(11 43 51 / 0.10), 0 4px 6px -4px rgb(11 43 51 / 0.10)',
  xl: '0 20px 25px -5px rgb(11 43 51 / 0.10), 0 8px 10px -6px rgb(11 43 51 / 0.10)',
} as const;

/**
 * Materials by role (docs/visual-language.md, "Materials"). A surface is one
 * of four, never a mix:
 *
 * - **solid**: cards, tables, the calendar, forms, sheets. The approved
 *   surfaces, with a faint top edge in dark.
 * - **lit**: menus, popovers, dialogs, toasts, the appointment panel, ⌘K,
 *   the confirmation ticket. `raised`, a real border, a top highlight and a
 *   shadow.
 * - **glass**: the desktop header, the phone tab bar and `/book`'s summary
 *   bar, and nothing else. At most two on screen (one below 1024px), never
 *   nested, never animated. Text on it is `ink` or stronger.
 * - **fallback**: glass when transparency is reduced, contrast increased,
 *   colours forced, `backdrop-filter` missing, or glass is off on the device.
 *
 * Tints are the share of `canvas` in the blend: glass is `canvas` at 80% over
 * whatever scrolls beneath it. `contrastPairs` proves text on it at that
 * share over pure white and pure black, with no credit for the blur.
 */
export const material = {
  solid: {
    edge: { dark: 'inset 0 1px 0 oklch(1 0 0 / 0.04)', light: 'none' },
  },
  lit: {
    highlight: 'inset 0 1px 0 oklch(1 0 0 / 0.12)',
    shadow: {
      dark: '0 16px 40px -12px oklch(0 0 0 / 0.55)',
      /** The light theme keeps the overlay shadow it had: `shadows.xl`. */
      light:
        '0 20px 25px -5px rgb(11 43 51 / 0.10), 0 8px 10px -6px rgb(11 43 51 / 0.10)',
    },
  },
  glass: {
    tint: 0.8,
    blur: '16px',
    /** Below 1024px. */
    blurCompact: '12px',
    saturate: '140%',
    /** The 1px border, as the share of `ink-strong` in it. */
    border: 0.08,
    /** A teal rim along the top edge. */
    rim: 'inset 0 1px 0 oklch(0.95 0.02 200 / 0.1)',
  },
  fallback: { tint: 0.97 },
  /**
   * The one gold light: static, at the top of the dashboard, sign-in and
   * onboarding only. Never behind data, never animated.
   */
  ambient: {
    dark: 'radial-gradient(1200px 560px at 15% -10%, oklch(0.86 0.145 88 / 0.07), transparent 60%)',
    light:
      'radial-gradient(1200px 560px at 15% -10%, oklch(0.86 0.145 88 / 0.06), transparent 60%)',
  },
} as const;

/**
 * First Light, Lumina's mark (docs/visual-language.md, "The mark"): the sun's
 * vertical gold gradient, the same in both themes. Its horizon is
 * `inkStrong` in whichever theme it sits on. The geometry is in
 * lib/brand/first-light.ts.
 */
export const mark = {
  sunTop: '#F9CB52', // oklch(0.86 0.145 88)
  sunBottom: '#EDB333', // oklch(0.80 0.15 82)
} as const;

/**
 * Motion (docs/visual-language.md, "Motion"). Nothing runs longer than
 * `slow` except the undo countdown, the skeleton and the sign-in sunrise;
 * under reduced motion, only opacity and colour change, within
 * `reducedMaxMs`.
 *
 * The springs are mass-1 springs from rest to 1, written as CSS `linear()`
 * with 32 evenly spaced stops over the time each takes to settle within 1%,
 * the last stop snapped to 1. `fallback` is the closest `cubic-bezier` for
 * browsers without `linear()`, swapped in under `@supports`.
 * `__tests__/design/motion.test.ts` derives every stop from the stiffness
 * and damping, so neither can change without the other.
 */
export const motion = {
  durationMs: { instant: 0, micro: 80, fast: 120, base: 180, slow: 240 },
  reducedMaxMs: 150,
  /**
   * The one brand moment, on sign-in: the horizon draws out from its centre,
   * then the sun rises through it on `smooth`, while the form fades in a
   * piece at a time. Once per page load, finished within `withinMs`; the
   * only motion allowed past `slow`. Under reduced motion none of it plays.
   */
  sunrise: {
    horizonMs: 240,
    sunMs: 520,
    revealFromMs: 160,
    revealStepMs: 35,
    withinMs: 800,
  },
  spring: {
    /** No overshoot. Presses releasing, panels arriving, calendar snaps. */
    snappy: {
      stiffness: 800,
      damping: 57,
      durationMs: 240,
      easing:
        'linear(0, 0.021, 0.072, 0.141, 0.218, 0.298, 0.377, 0.451, 0.52, 0.583, 0.64, 0.69, 0.735, 0.773, 0.807, 0.836, 0.861, 0.883, 0.901, 0.917, 0.93, 0.941, 0.951, 0.959, 0.965, 0.971, 0.976, 0.98, 0.983, 0.986, 0.988, 1)',
      fallback: 'cubic-bezier(0.2, 0.15, 0.2, 1)',
    },
    /** No overshoot, gentler. Sheets, the slot becoming the summary bar. */
    smooth: {
      stiffness: 600,
      damping: 46,
      durationMs: 234,
      easing:
        'linear(0, 0.015, 0.054, 0.109, 0.174, 0.243, 0.314, 0.384, 0.451, 0.514, 0.573, 0.626, 0.675, 0.719, 0.758, 0.793, 0.823, 0.85, 0.873, 0.893, 0.91, 0.925, 0.937, 0.948, 0.957, 0.965, 0.971, 0.976, 0.981, 0.985, 0.988, 1)',
      fallback: 'cubic-bezier(0.2, 0.1, 0.25, 1)',
    },
    /** 2.9% overshoot. Scale on small elements only: a calendar drop. */
    bounce: {
      stiffness: 750,
      damping: 41,
      durationMs: 240,
      easing:
        'linear(0, 0.02, 0.073, 0.146, 0.233, 0.325, 0.418, 0.508, 0.593, 0.67, 0.739, 0.799, 0.85, 0.894, 0.929, 0.958, 0.98, 0.997, 1.01, 1.019, 1.024, 1.027, 1.029, 1.029, 1.027, 1.025, 1.023, 1.02, 1.018, 1.015, 1.013, 1)',
      fallback: 'cubic-bezier(0.4, 0.55, 0.1, 1.1)',
    },
  },
} as const;

/** A foreground/background pair held to WCAG AA by the contrast test. */
export interface ContrastPair {
  name: string;
  foreground: string;
  background: string;
  /** Large text (>=18.66px bold or >=24px) only needs 3:1. */
  largeText?: boolean;
}

/**
 * Foreground/background pairs that must meet WCAG AA (4.5:1 for body text).
 * A contrast test asserts every entry, so a regression fails CI rather than
 * becoming a future accessibility audit. A function, not a constant: see
 * "No work at load" at the end of this file.
 */
export function contrastPairs(): ReadonlyArray<ContrastPair> {
  return [
    { name: 'body on white', foreground: neutral[900], background: '#FFFFFF' },
    {
      name: 'body on cream',
      foreground: neutral[900],
      background: brand.cream,
    },
    { name: 'muted on white', foreground: neutral[600], background: '#FFFFFF' },
    {
      name: 'white on deep teal',
      foreground: '#FFFFFF',
      background: brand.deepTeal,
    },
    {
      name: 'gold on deep teal',
      foreground: brand.gold,
      background: brand.deepTeal,
    },
    {
      name: 'deep teal on gold',
      foreground: brand.deepTeal,
      background: brand.gold,
    },
    {
      name: 'deep teal on peach',
      foreground: brand.deepTeal,
      background: brand.peach,
    },
    {
      name: 'deep teal on coral',
      foreground: brand.deepTeal,
      background: brand.coral,
    },
    {
      name: 'deep teal on white',
      foreground: brand.deepTeal,
      background: '#FFFFFF',
    },
    {
      name: 'deep teal on cream',
      foreground: brand.deepTeal,
      background: brand.cream,
    },
    // Status colours are text as often as they are fills: "Active", "+12%",
    // "Payment failed". Both directions are checked, since badges put white
    // text on the same colours.
    ...(Object.entries(status) as Array<[string, string]>).flatMap(
      ([name, value]) => [
        {
          name: `${name} text on white`,
          foreground: value,
          background: '#FFFFFF',
        },
        {
          name: `white on ${name} fill`,
          foreground: '#FFFFFF',
          background: value,
        },
      ]
    ),
    // Dark mode: text on the page background, on cards (neutral[900]), and on
    // borders-as-surfaces (darkBorder), where dark mode puts hover rows.
    ...[
      themeSurface.darkBackground,
      neutral[900],
      themeSurface.darkBorder,
    ].flatMap(surface => [
      {
        name: `light text on ${surface}`,
        foreground: neutral[50],
        background: surface,
      },
      {
        name: `secondary text on ${surface}`,
        foreground: themeSurface.darkForegroundSecondary,
        background: surface,
      },
      {
        name: `muted text on ${surface}`,
        foreground: themeSurface.darkForegroundMuted,
        background: surface,
      },
      {
        name: `gold text on ${surface}`,
        foreground: brand.gold,
        background: surface,
      },
      ...(Object.entries(statusOnDark) as Array<[string, string]>).map(
        ([name, value]) => ({
          name: `${name} text on ${surface}`,
          foreground: value,
          background: surface,
        })
      ),
    ]),
    // Themed text on themed surfaces, in both themes: every readable ink
    // name on every surface name, so a component pairing two of them is
    // covered whichever it picks. ink-faint is for placeholders and
    // decoration only, and is not held to body-text contrast.
    ...(['light', 'dark'] as const).flatMap(theme =>
      (
        (
          [
            'ink-strong',
            'ink-deep',
            'ink-brand',
            'ink',
            'ink-soft',
            'ink-muted',
            'ink-gold',
            'ink-success',
            'ink-warning',
            'ink-error',
            'ink-info',
          ] as const
        ).flatMap(ink =>
          (
            [
              'canvas',
              'surface',
              'surface-muted',
              'surface-sunken',
              'surface-raised',
              'surface-strong',
            ] as const
          ).map((surface): [Themed, Themed] => [ink, surface])
        ) as Array<[Themed, Themed]>
      ).map(([ink, surface]) => ({
        name: `${theme}: ${ink} on ${surface}`,
        foreground: themed()[ink][theme],
        background: themed()[surface][theme],
      }))
    ),
    ...(Object.entries(statusOnDark) as Array<[string, string]>).map(
      ([name, value]) => ({
        name: `dark text on dark-mode ${name} fill`,
        foreground: themeSurface.darkBackground,
        background: value,
      })
    ),
  ];
}

/**
 * `share` of `colour` composited over `under`, as a browser blends a
 * translucent surface: per sRGB channel, before any blur.
 */
function composite(colour: string, under: string, share: number): string {
  const channel = (hex: string, i: number) =>
    parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2]
    .map(i =>
      Math.round(channel(colour, i) * share + channel(under, i) * (1 - share))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')
    .toUpperCase()}`;
}

/**
 * Gold on ink's contrast pairs (#155): every text role on every surface in
 * both themes, status text on its tint, text on glass at its worst, text on
 * the gold button and the ink button, and the focus ring.
 *
 * `inkFaint` is left out on purpose: it is for placeholders and decoration,
 * never for text a person has to read. `inkMuted` is left off glass, which
 * the spec forbids it.
 */
export function paletteContrastPairs(): ReadonlyArray<ContrastPair> {
  const themes = ['dark', 'light'] as const;
  const surfaces = ['canvas', 'sunken', 'surface', 'raised'] as const;
  const statuses = ['success', 'warning', 'error', 'info'] as const;
  return [
    ...themes.flatMap(theme =>
      surfaces.flatMap(surface =>
        (['inkStrong', 'ink', 'inkSoft', 'inkMuted', 'gold'] as const).map(
          role => ({
            name: `${theme}: ${role} on ${surface}`,
            foreground: palette[theme][role],
            background: palette[theme][surface],
          })
        )
      )
    ),
    // Status text on every surface, and on its own tint, where the body of
    // the notice (ink and ink-strong) has to read too.
    ...themes.flatMap(theme =>
      statuses.flatMap(name => {
        const { tint, ink } = statusTheme[theme][name];
        return [
          ...surfaces.map(surface => ({
            name: `${theme}: ${name} text on ${surface}`,
            foreground: ink,
            background: palette[theme][surface],
          })),
          ...([ink, palette[theme].ink, palette[theme].inkStrong] as const).map(
            (foreground, i) => ({
              name: `${theme}: ${['status', 'ink', 'inkStrong'][i]} text on the ${name} tint`,
              foreground,
              background: tint,
            })
          ),
        ];
      })
    ),
    // A visit on the calendar: its words on every category's tint, at the
    // share the block takes (`components/calendar/day-grid.tsx`). Finished
    // ones sit on `surface`, above (#279).
    ...themes.flatMap(theme =>
      Object.entries(categoryHues).flatMap(([hue, colour]) =>
        (['inkStrong', 'inkSoft', 'inkMuted'] as const).map(role => ({
          name: `${theme}: ${role} on the ${hue} tint`,
          foreground: palette[theme][role],
          background: composite(
            colour[theme],
            palette[theme].surface,
            theme === 'dark' ? 0.14 : 0.1
          ),
        }))
      )
    ),
    // Glass, with no credit for the blur: the dark theme's canvas at its
    // tint over pure white, the light theme's over pure black, the worst a
    // page could scroll beneath it. And the fallback, at its own tint.
    ...themes.flatMap(theme =>
      (
        [
          ['glass', material.glass.tint],
          ['fallback glass', material.fallback.tint],
        ] as const
      ).flatMap(([surface, share]) =>
        (['inkStrong', 'ink'] as const).map(role => ({
          name: `${theme}: ${role} on ${surface} over ${theme === 'dark' ? 'white' : 'black'}`,
          foreground: palette[theme][role],
          background: composite(
            palette[theme].canvas,
            theme === 'dark' ? base.white : base.black,
            share
          ),
        }))
      )
    ),
    // Text on the gold button, at each of its stops and pressed.
    ...(['top', 'bottom', 'hoverTop', 'hoverBottom', 'pressed'] as const).map(
      stop => ({
        name: `ink on the gold fill, ${stop}`,
        foreground: palette.fill.ink,
        background: palette.fill[stop],
      })
    ),
    // /book's actions and its selected slot: ink-strong with canvas text.
    ...themes.map(theme => ({
      name: `${theme}: canvas text on the ink button`,
      foreground: palette[theme].canvas,
      background: palette[theme].inkStrong,
    })),
    // The destructive button, the same red in both themes: the dark
    // theme's lighter red holds white text to only 2.8:1 (#156).
    {
      name: 'white text on the destructive button',
      foreground: base.white,
      background: status.error,
    },
    // Lines that mean something are not text: 3:1 against what they sit on
    // (WCAG 1.4.11). The gold now-line cannot reach it on a light page, so it
    // always carries its time beside it (e2e/calendar.spec.ts, #252).
    ...themes.flatMap(theme =>
      surfaces.flatMap(surface => [
        {
          name: `${theme}: focus ring on ${surface}`,
          foreground: palette.focus[theme],
          background: palette[theme][surface],
          largeText: true,
        },
        {
          name: `${theme}: a control's edge on ${surface}`,
          foreground: palette[theme].lineControl,
          background: palette[theme][surface],
          largeText: true,
        },
      ])
    ),
    // A visit's category, as the bar down its side.
    ...themes.flatMap(theme =>
      Object.entries(categoryHues).map(([hue, colour]) => ({
        name: `${theme}: the ${hue} bar on a visit`,
        foreground: colour[theme],
        background: palette[theme].surface,
        largeText: true,
      }))
    ),
  ];
}

/**
 * Combinations that are visually tempting but fail WCAG AA. Listed so the
 * constraint is discoverable at the source of truth rather than rediscovered
 * in a future accessibility audit.
 *
 * - White on coral (#FF7A5A) is 2.57:1 — below even the 3:1 large-text
 *   threshold. Coral is a surface for DARK text: deep teal reaches 5.81:1 and
 *   neutral-900 reaches 6.99:1. Never place white text on coral.
 * - The same applies to the radiant gradient, whose coral end cannot carry
 *   white text. Use deep teal on gradient fills, or place white text only on
 *   deep teal (14.92:1).
 */
export const prohibitedPairs = [
  // brand.coral, written out (see "No work at load").
  { foreground: '#FFFFFF', background: '#FF7A5A', ratio: 2.57 },
] as const;

/**
 * CSS custom properties generated into `app/tokens.css`, which
 * `app/globals.css` imports. CSS cannot import this file, so this is the
 * bridge: globals.css refers to these names and holds no colour of its own.
 * Regenerate with `npm run tokens:css`; __tests__/design/tokens-css.test.ts
 * fails if the checked-in file is stale.
 *
 * The names are the ones globals.css already used, so nothing that reads
 * them changed.
 */
export function cssVariables(): Record<string, string> {
  return {
    '--lumina-gold': brand.gold,
    '--lumina-coral': brand.coral,
    '--deep-teal': brand.deepTeal,
    ...Object.fromEntries(
      Object.entries(status).map(([name, value]) => [
        `--semantic-${name}`,
        value,
      ])
    ),
    ...Object.fromEntries(
      Object.entries(statusOnDark).map(([name, value]) => [
        `--semantic-${name}-on-dark`,
        value,
      ])
    ),
    ...Object.fromEntries(
      Object.entries(neutral).map(([step, value]) => [
        `--neutral-${step}`,
        value,
      ])
    ),
    '--neutral-950': themeSurface.darkBackground,
    '--white': base.white,
    '--chart-blue': chart.blue,
    '--mark-sun-top': mark.sunTop,
    '--mark-sun-bottom': mark.sunBottom,
    ...Object.fromEntries(
      Object.entries(themeSurface).map(([name, value]) => [
        `--theme-${name.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}`,
        value,
      ])
    ),
  };
}

/**
 * `cssVariables` as a stylesheet. Values are lower-cased to match the rest of
 * the CSS; colour hex is case-insensitive.
 */
export function cssVariablesBlock(selector = ':root'): string {
  const body = Object.entries(cssVariables())
    .map(([name, value]) => `  ${name}: ${value.toLowerCase()};`)
    .join('\n');
  return `${selector} {\n${body}\n}`;
}

/**
 * The `--ui-*` properties for one theme. The `.dark` block follows `:root`
 * in the same unlayered file, which is what lets it win.
 */
export function themedVariablesBlock(theme: 'light' | 'dark'): string {
  const body = Object.entries(themed())
    .map(([name, value]) => `  --ui-${name}: ${value[theme].toLowerCase()};`)
    .join('\n');
  return theme === 'light' ? `:root {\n${body}\n}` : onScreen(body);
}

/**
 * The dark theme is for screens: on paper it is pale grey ink on white, so a
 * page prints light whichever theme it is in (#252).
 */
function onScreen(body: string): string {
  return `@media not print {\n.dark {\n${body}\n}\n}`;
}

/**
 * The 4px focus halo around the 2px ring: the ring's colour at this share
 * (docs/visual-language.md, "Focus"). `ring-focus-halo` in Tailwind.
 */
export const focusHalo = { share: { light: 0.18, dark: 0.28 } };

/**
 * Motion, the focus halo and the Lit material as CSS custom properties, for the components
 * stage 3 rebuilds (#156): `duration-(--duration-fast)`, `ease-snappy`.
 * Browsers without `linear()` get each spring's `cubic-bezier` instead.
 */
export function motionVariablesBlock(): string {
  const durations = Object.entries(motion.durationMs).map(
    ([name, ms]) => `  --duration-${name}: ${ms}ms;`
  );
  const springs = Object.entries(motion.spring);
  // The halo's share, and the Lit material's shadow (menus, dialogs, toasts),
  // which differ by theme.
  const themed = (theme: 'light' | 'dark') =>
    [
      `  --focus-halo-share: ${Math.round(focusHalo.share[theme] * 100)}%;`,
      `  --lit-shadow: ${material.lit.highlight}, ${material.lit.shadow[theme]};`,
    ].join('\n');
  return [
    ':root {',
    `  --touch-target: ${touchTarget / 16}rem;`,
    ...durations,
    ...springs.map(([name, spring]) => `  --ease-${name}: ${spring.easing};`),
    themed('light'),
    '}',
    '',
    onScreen(themed('dark')),
    '',
    '@supports not (transition-timing-function: linear(0, 1)) {',
    '  :root {',
    ...springs.map(
      ([name, spring]) => `    --ease-${name}: ${spring.fallback};`
    ),
    '  }',
    '}',
  ].join('\n');
}

/**
 * The Glass material as one class, `material-glass`, for the two surfaces
 * allowed it here: the desktop header and the phone tab bar
 * (docs/visual-language.md, "Materials"). Solid first, so every browser that
 * cannot or should not blur gets the fallback tint: glass only where
 * `backdrop-filter` is supported unprefixed, which leaves out Safari before
 * 18 and so iPadOS 17, where the blur does not render. Reduced
 * transparency, increased contrast and forced colours fall back too, and
 * forced colours draw a real border on the system canvas. With
 * `data-glass="desktop"` a surface is Glass from 1024px and Solid below.
 *
 * __tests__/design/class-hygiene.test.ts lets only the shell use the class.
 */
export function materialGlassBlock(): string {
  const { glass, fallback } = material;
  const tint = (share: number) =>
    `color-mix(in oklab, var(--ui-canvas) ${Math.round(share * 100)}%, transparent)`;
  const blur = (radius: string) =>
    `blur(${radius}) saturate(${glass.saturate})`;
  return [
    '.material-glass {',
    `  background-color: ${tint(fallback.tint)};`,
    `  border-color: color-mix(in oklab, var(--ui-ink-strong) ${Math.round(glass.border * 100)}%, transparent);`,
    `  box-shadow: ${glass.rim};`,
    '}',
    '',
    '@supports (backdrop-filter: blur(1px)) {',
    '  .material-glass {',
    `    background-color: ${tint(glass.tint)};`,
    `    backdrop-filter: ${blur(glass.blurCompact)};`,
    '  }',
    '',
    '  @media (min-width: 1024px) {',
    '    .material-glass {',
    `      backdrop-filter: ${blur(glass.blur)};`,
    '    }',
    '  }',
    '}',
    '',
    // The header is Glass only where it carries the navigation; below 1024px
    // the tab bar is the one Glass surface, so the header turns Solid.
    '@media (max-width: 1023.98px) {',
    "  .material-glass[data-glass='desktop'] {",
    '    background-color: var(--ui-surface);',
    '    border-color: var(--ui-line);',
    '    box-shadow: none;',
    '    backdrop-filter: none;',
    '  }',
    '}',
    '',
    '@media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {',
    '  .material-glass {',
    `    background-color: ${tint(fallback.tint)};`,
    '    backdrop-filter: none;',
    '  }',
    '}',
    '',
    // The device's own setting, "Glass effects: Off", which a shared device
    // starts with (#163): set on <html> by the dashboard.
    "[data-surfaces='solid'] .material-glass {",
    `  background-color: ${tint(fallback.tint)};`,
    '  backdrop-filter: none;',
    '}',
    '',
    // Reduce motion on this device (#163), as the system setting would.
    // Scrolling is left to the page, which already checks the system setting.
    "[data-motion='reduce'] *, [data-motion='reduce'] ::before, [data-motion='reduce'] ::after {",
    '  animation-duration: 1ms !important;',
    '  animation-iteration-count: 1 !important;',
    '  transition-duration: 1ms !important;',
    '}',
    '',
    '@media (forced-colors: active) {',
    '  .material-glass {',
    '    background-color: Canvas;',
    '    border-color: CanvasText;',
    '    backdrop-filter: none;',
    '  }',
    '}',
  ].join('\n');
}

/**
 * The least a finger is asked to hit, in pixels (#252): WCAG 2.5.5 and both
 * phone makers' own guides. `--touch-target`, which globals.css gives every
 * control where the pointer is a finger; e2e/touch.spec.ts measures them.
 */
export const touchTarget = 44;

/**
 * Windows' high-contrast themes drop every fill, so what a fill alone said is
 * said again in a system colour (#252): the gold now-line and its dots, and
 * whatever is chosen, pressed or current, which gets an outline. Important,
 * because globals.css imports this file into the base layer.
 */
export function forcedColoursBlock(): string {
  return [
    '@media (forced-colors: active) {',
    '  .bg-gold:empty {',
    '    background-color: Highlight !important;',
    '  }',
    '',
    "  :is([aria-pressed='true'], [aria-selected='true'], [aria-current='page'], [data-state='on'], :has(> input:checked)):not(:focus-visible, :has(:focus-visible)) {",
    '    outline: 2px solid Highlight !important;',
    '    outline-offset: -2px;',
    '  }',
    '}',
  ].join('\n');
}

/** ThemeProvider sets the scheme on <html> itself; paper is always light. */
export function printBlock(): string {
  return '@media print {\n  :root {\n    color-scheme: light !important;\n  }\n}';
}

/**
 * The booking page's signature moment (docs/visual-language.md, "Signature
 * moments", 2): the time a client taps travels into the summary bar, and once
 * the server confirms, the bar becomes the ticket. Two named elements, on
 * `smooth` over `slow`. The page itself cross-fades on `fast` around them,
 * inside the 240 ms ceiling, where the browser's default is 250 ms.
 * hooks/use-view-transition.ts skips all of it under reduced motion.
 */
export function viewTransitionBlock(): string {
  return [
    '::view-transition-group(booking-time),',
    '::view-transition-group(booking-summary) {',
    `  animation-duration: ${motion.durationMs.slow}ms;`,
    '  animation-timing-function: var(--ease-smooth);',
    '}',
    '',
    '::view-transition-old(root),',
    '::view-transition-new(root) {',
    `  animation-duration: ${motion.durationMs.fast}ms;`,
    '}',
  ].join('\n');
}

/**
 * Gold never appears on /book (docs/visual-language.md): the booking page is
 * the salon's, so its actions are ink-strong with canvas text, its selected
 * slot is ink-strong, and its focus ring is ink. Each `--ui-*` property gold
 * reaches the page through, and the brand gold itself, is pointed at the ink
 * it becomes there, in whichever theme the client's phone is in.
 *
 * Applied on `:root` rather than the page's own wrapper because the
 * properties derived from these in globals.css (`--color-primary`,
 * `--color-interactive-focus`, the button gradient) are resolved where they
 * are declared, on `:root`, and a redefinition lower down would not reach
 * them. `e2e/book-no-gold.spec.ts` reads every painted colour to hold it.
 */
export function bookThemed() {
  return {
    '--ui-gold': '--ui-ink-strong',
    '--ui-gold-top': '--ui-ink-strong',
    '--ui-gold-hover': '--ui-ink',
    '--ui-gold-hover-top': '--ui-ink',
    '--ui-gold-pressed': '--ui-ink-strong',
    '--ui-gold-border': '--ui-ink-strong',
    '--ui-gold-ink': '--ui-canvas',
    '--ui-gold-shine': '--ui-ink-strong',
    '--ui-gold-shade': '--ui-ink-strong',
    '--ui-ink-gold': '--ui-ink-strong',
    '--ui-focus': '--ui-ink-strong',
    '--lumina-gold': '--ui-ink-strong',
  } as const;
}

/**
 * The salon's colour on its booking page: one of eight tested presets (P4,
 * docs/visual-language.md, "Booking presets"), never a free hex. It paints
 * the band at the top of `/book` and nothing else on the page, and never
 * text, so a salon cannot make its own name or phone number unreadable (#67,
 * #186). The email header takes it later (#120).
 *
 * Each is one hue at a lightness chosen for its name (Champagne the lightest,
 * Midnight the deepest), within 90% of the sRGB gamut at that lightness, with
 * chroma at most .14 on dark and .09 on light. Every one holds 3:1, the
 * WCAG non-text floor, against the page's canvas and against the logo plate
 * that overlaps it, in both themes: booking-presets.test.ts measures them.
 * The OKLCH source of each is beside it.
 */
export const bookingPresets = {
  champagne: {
    name: 'Champagne',
    dark: '#AB8A41', // oklch(0.65 0.100 85)
    light: '#A88B4B', // oklch(0.65 0.090 85)
  },
  rosewood: {
    name: 'Rosewood',
    dark: '#B3505B', // oklch(0.56 0.130 15)
    light: '#A25E63', // oklch(0.56 0.090 15)
  },
  terracotta: {
    name: 'Terracotta',
    dark: '#B85E31', // oklch(0.58 0.130 45)
    light: '#A7694C', // oklch(0.58 0.090 45)
  },
  sage: {
    name: 'Sage',
    dark: '#64855D', // oklch(0.58 0.070 140)
    light: '#64855D', // oklch(0.58 0.070 140)
  },
  lagoon: {
    name: 'Lagoon',
    dark: '#258A8F', // oklch(0.58 0.089 200)
    light: '#258A8F', // oklch(0.58 0.089 200)
  },
  midnight: {
    name: 'Midnight',
    dark: '#3B65AA', // oklch(0.51 0.120 260)
    light: '#476699', // oklch(0.51 0.090 260)
  },
  amethyst: {
    name: 'Amethyst',
    dark: '#8058AB', // oklch(0.54 0.130 305)
    light: '#7B6199', // oklch(0.54 0.090 305)
  },
  graphite: {
    name: 'Graphite',
    dark: '#606B6F', // oklch(0.52 0.015 220)
    light: '#606B6F', // oklch(0.52 0.015 220)
  },
} as const;

export type BookingPresetId = keyof typeof bookingPresets;

/** A salon that has not chosen one gets the quiet one. */
export const defaultBookingPreset: BookingPresetId = 'graphite';

export function bookVariablesBlock(): string {
  const body = Object.entries(bookThemed())
    .map(([name, to]) => `  ${name}: var(${to});`)
    .join('\n');
  // `data-book` is the marker PublicBookingLayout puts on the page.
  return `:root:has([data-book]) {\n${body}\n}`;
}

/*
 * No work at load. Client components import single values from this file
 * (`brand`, `status`), and the bundler can drop every other export only if
 * declaring it does nothing: a literal, or a function. One computed constant
 * (a `.map`, an `Object.fromEntries`, a spread) keeps itself and everything
 * it reads in every page that imports anything from here, which is how this
 * whole file once reached /book (#184). Derive values inside a function.
 * __tests__/design/tokens-tree-shaking.test.ts holds the file to it.
 *
 * A property read counts too: it could be a getter, so the minifier keeps
 * it. Where one value has to repeat another at the top level (a gradient's
 * stops, the dark status text), it is written out, and
 * tokens-tree-shaking.test.ts checks each copy against its source.
 */
export const tokens = {
  brand,
  neutral,
  status,
  base,
  statusOnDark,
  statusTheme,
  chart,
  themeSurface,
  themed,
  email,
  gradients,
  typography,
  spacing,
  radii,
  shadows,
  material,
  mark,
  motion,
  contrastPairs,
  cssVariables,
} as const;
