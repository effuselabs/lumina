/**
 * Tailwind's theme: every colour, font, size, radius, shadow and animation a
 * utility class can name, written into app/theme.css as Tailwind 4's
 * `@theme` block by `npm run tokens:css` (#179). This replaced
 * tailwind.config.ts, and holds what its `extend` held.
 *
 * Values come from tokens.ts wherever tokens.ts has them; the rest are the
 * legacy values the config carried, which move onto tokens as the screens are
 * rebuilt in stages 3–5. It is its own module, not part of tokens.ts, because
 * only the build reads it: tokens.ts is imported by components and reaches
 * the browser (#184).
 */
import { sun } from '../brand/first-light';
import {
  accent,
  brand,
  motion,
  radii,
  scales,
  status,
  tailwind3Palette,
  themedTailwindColours,
} from './tokens';

type Keyframes = Record<string, Record<string, string>>;
type FontSize = [string, { lineHeight: string; fontWeight: string }];

interface Theme {
  colors: Record<string, unknown>;
  backgroundImage: Record<string, string>;
  fontFamily: Record<string, string[]>;
  fontSize: Record<string, FontSize>;
  fontWeight: Record<string, string>;
  spacing: Record<string, string>;
  borderRadius: Record<string, string>;
  keyframes: Record<string, Keyframes>;
  animation: Record<string, string>;
  boxShadow: Record<string, string>;
  ease: Record<string, string>;
}

export const theme: Theme = {
  // Lumina Brand Colors using CSS Custom Properties
  colors: {
    // Tailwind 3's values for the default-palette shades still in use,
    // so the upgrade to Tailwind 4 changes no colour (#154).
    ...tailwind3Palette,
    // Canonical brand values, imported from lib/design/tokens.ts.
    // Use these (`bg-brand-gold`, `text-brand-deepTeal`) in new work.
    brand: {
      // Through the property, not the hex, so /book can take gold off the
      // page (bookThemed in tokens.ts); elsewhere --lumina-gold is brand.gold.
      gold: 'var(--lumina-gold)',
      coral: brand.coral,
      peach: brand.peach,
      deepTeal: brand.deepTeal,
      cream: brand.cream,
      clarityBlue: accent.clarityBlue,
      sageGreen: accent.sageGreen,
      lavenderMist: accent.lavenderMist,
      warmGray: accent.warmGray,
      success: status.success,
      warning: status.warning,
      error: status.error,
      info: status.info,
    },
    // Primary Lumina Colors - Using CSS Variables
    lumina: {
      gold: 'var(--lumina-gold)',
      coral: 'var(--lumina-coral)',
      orange: 'var(--lumina-coral)', // Alias for coral
      peach: brand.peach,
      dark: 'var(--neutral-900)',
      gray: 'var(--neutral-600)',
    },
    // Direct color mappings for easier usage
    'lumina-gold': 'var(--lumina-gold)',
    'lumina-coral': 'var(--lumina-coral)',
    'lumina-peach': brand.peach,
    // Theme-aware: light and dark values from `themed` in tokens.ts.
    // `bg-surface-muted`, `text-ink-strong`, `border-line`, …
    ...themedTailwindColours(),
    'lumina-radiant': 'var(--lumina-radiant-gradient)',
    // The focus halo: the ring's colour at --focus-halo-share (focusHalo in
    // tokens.ts), so it follows the ring to ink on /book.
    'focus-halo':
      'color-mix(in oklab, var(--ui-focus) var(--focus-halo-share), transparent)',
    // Secondary Brand Color using CSS Variables
    'deep-teal': {
      DEFAULT: 'var(--deep-teal)',
      50: scales.deepTeal[50],
      100: scales.deepTeal[100],
      200: scales.deepTeal[200],
      300: scales.deepTeal[300],
      400: scales.deepTeal[400],
      500: scales.deepTeal[500],
      600: scales.deepTeal[600],
      700: scales.deepTeal[700],
      800: 'var(--deep-teal)',
      900: scales.deepTeal[900],
    },
    // Tertiary Colors using CSS Variables
    'clarity-blue': {
      DEFAULT: 'var(--clarity-blue)',
      50: scales.clarityBlue[50],
      100: scales.clarityBlue[100],
      200: scales.clarityBlue[200],
      300: scales.clarityBlue[300],
      400: scales.clarityBlue[400],
      500: 'var(--clarity-blue)',
      600: scales.clarityBlue[600],
      700: scales.clarityBlue[700],
    },
    'soft-peach': {
      DEFAULT: brand.peach,
      50: scales.softPeach[50],
      100: scales.softPeach[100],
      200: scales.softPeach[200],
      300: scales.softPeach[300],
      400: scales.softPeach[400],
      500: brand.peach,
      600: scales.softPeach[600],
      700: scales.softPeach[700],
    },
    // Complementary Colors using CSS Variables
    'sage-green': {
      DEFAULT: 'var(--sage-green)',
      50: scales.sageGreen[50],
      100: scales.sageGreen[100],
      200: scales.sageGreen[200],
      300: scales.sageGreen[300],
      400: scales.sageGreen[400],
      500: 'var(--sage-green)',
      600: scales.sageGreen[600],
      700: scales.sageGreen[700],
      800: scales.sageGreen[800],
      900: scales.sageGreen[900],
    },
    'warm-gray': {
      DEFAULT: 'var(--warm-gray)',
      50: scales.warmGray[50],
      100: scales.warmGray[100],
      200: scales.warmGray[200],
      300: scales.warmGray[300],
      400: scales.warmGray[400],
      500: 'var(--warm-gray)',
      600: scales.warmGray[600],
      700: scales.warmGray[700],
      800: scales.warmGray[800],
      900: scales.warmGray[900],
    },
    'lavender-mist': {
      DEFAULT: 'var(--lavender-mist)',
      50: scales.lavenderMist[50],
      100: scales.lavenderMist[100],
      200: scales.lavenderMist[200],
      300: scales.lavenderMist[300],
      400: scales.lavenderMist[400],
      500: 'var(--lavender-mist)',
      600: scales.lavenderMist[600],
      700: scales.lavenderMist[700],
      800: scales.lavenderMist[800],
      900: scales.lavenderMist[900],
    },
    cream: {
      DEFAULT: 'var(--cream)',
      50: scales.cream[50],
      100: scales.cream[100],
      200: 'var(--cream)',
      300: scales.cream[300],
      400: scales.cream[400],
      500: scales.cream[500],
      600: scales.cream[600],
      700: scales.cream[700],
      800: scales.cream[800],
      900: scales.cream[900],
    },
    // Enhanced Semantic Colors using CSS Variables
    success: {
      DEFAULT: 'var(--color-success)',
      50: 'var(--color-success-background)',
      100: 'var(--color-success-background)',
      500: 'var(--color-success)',
      600: 'var(--semantic-success)',
      700: scales.success[700],
      800: scales.success[800],
      foreground: 'var(--color-success-foreground)',
    },
    warning: {
      DEFAULT: 'var(--color-warning)',
      50: 'var(--color-warning-background)',
      100: 'var(--color-warning-background)',
      500: 'var(--color-warning)',
      600: 'var(--semantic-warning)',
      700: scales.warning[700],
      800: scales.warning[800],
      foreground: 'var(--color-warning-foreground)',
    },
    error: {
      DEFAULT: 'var(--color-error)',
      50: 'var(--color-error-background)',
      100: 'var(--color-error-background)',
      500: 'var(--color-error)',
      600: 'var(--semantic-error)',
      700: scales.error[700],
      800: scales.error[800],
      foreground: 'var(--color-error-foreground)',
    },
    info: {
      DEFAULT: 'var(--color-info)',
      50: 'var(--color-info-background)',
      100: 'var(--color-info-background)',
      500: 'var(--color-info)',
      600: 'var(--semantic-info)',
      700: scales.info[700],
      800: scales.info[800],
      foreground: 'var(--color-info-foreground)',
    },
    // Neutral Colors using CSS Variables
    neutral: {
      50: 'var(--neutral-50)',
      100: 'var(--neutral-100)',
      200: 'var(--neutral-200)',
      300: 'var(--neutral-300)',
      400: 'var(--neutral-400)',
      500: 'var(--neutral-500)',
      600: 'var(--neutral-600)',
      700: 'var(--neutral-700)',
      800: 'var(--neutral-800)',
      900: 'var(--neutral-900)',
      950: 'var(--neutral-950)',
    },
    // Semantic Color Mapping using CSS Variables
    border: 'var(--color-border)',
    input: 'var(--color-border)',
    ring: 'var(--color-interactive-focus)',
    background: 'var(--color-background)',
    foreground: 'var(--color-foreground)',
    primary: {
      DEFAULT: 'var(--color-primary)',
      foreground: 'var(--color-primary-foreground)',
    },
    secondary: {
      DEFAULT: 'var(--color-secondary)',
      foreground: 'var(--color-secondary-foreground)',
    },
    destructive: {
      DEFAULT: 'var(--color-error)',
      foreground: 'var(--color-error-foreground)',
    },
    muted: {
      DEFAULT: 'var(--color-background-muted)',
      foreground: 'var(--color-foreground-muted)',
    },
    accent: {
      DEFAULT: 'var(--color-primary)',
      foreground: 'var(--color-primary-foreground)',
    },
    popover: {
      DEFAULT: 'var(--color-surface)',
      foreground: 'var(--color-foreground)',
    },
    card: {
      DEFAULT: 'var(--color-surface)',
      foreground: 'var(--color-foreground)',
    },
    // Text color variants for proper inheritance
    'text-primary': 'var(--color-text-primary)',
    'text-secondary': 'var(--color-text-secondary)',
    'text-muted': 'var(--color-text-muted)',
    'text-disabled': 'var(--color-text-disabled)',
    'text-inverse': 'var(--color-text-inverse)',
  },
  // Lumina Radiant Gradient using CSS Variables
  backgroundImage: {
    'lumina-gradient': 'var(--lumina-radiant-gradient)',
    'lumina-gradient-hover': 'var(--lumina-radiant-gradient-reverse)',
    'lumina-radiant': 'var(--lumina-radiant-gradient)',
    'lumina-radiant-hover': 'var(--lumina-radiant-gradient-reverse)',
  },
  // Typography - Inter Font System with CSS Variables
  fontFamily: {
    // Vietnamese and Latin Extended first: see app/fonts/index.ts.
    sans: [
      'var(--font-inter-vietnamese)',
      'var(--font-inter-extended)',
      'var(--font-inter)',
      'Inter',
      '-apple-system',
      'BlinkMacSystemFont',
      'Segoe UI',
      'Roboto',
      'Helvetica Neue',
      'Arial',
      'sans-serif',
    ],
    mono: [
      'SF Mono',
      'Monaco',
      'Cascadia Code',
      'Roboto Mono',
      'Consolas',
      'Courier New',
      'monospace',
    ],
    // Fraunces, for dashboard h1s and the booking confirmation's date only
    // (docs/visual-language.md). Never tables, buttons, labels or stats.
    display: ['var(--font-fraunces)', 'Georgia', 'serif'],
    inter: [
      'var(--font-inter-vietnamese)',
      'var(--font-inter-extended)',
      'var(--font-inter)',
      'Inter',
      '-apple-system',
      'BlinkMacSystemFont',
      'Segoe UI',
      'Roboto',
      'Helvetica Neue',
      'Arial',
      'sans-serif',
    ],
  },
  // Typography Scale (per Lumina Design System v2.0)
  fontSize: {
    // Standard Tailwind sizes - updated to match Lumina specs
    xs: ['0.75rem', { lineHeight: '1rem', fontWeight: '500' }], // 12px - Caption (Medium)
    sm: ['0.875rem', { lineHeight: '1.25rem', fontWeight: '400' }], // 14px - Body Small (Regular)
    base: ['1rem', { lineHeight: '1.5rem', fontWeight: '400' }], // 16px - Body Large (Regular)
    lg: ['1.125rem', { lineHeight: '1.75rem', fontWeight: '400' }], // 18px
    xl: ['1.25rem', { lineHeight: '1.75rem', fontWeight: '600' }], // 20px - Heading 3 (SemiBold)
    '2xl': ['1.5rem', { lineHeight: '2rem', fontWeight: '600' }], // 24px - Heading 2 (SemiBold)
    '3xl': ['1.875rem', { lineHeight: '2.25rem', fontWeight: '700' }], // 30px
    '4xl': ['2rem', { lineHeight: '2.5rem', fontWeight: '700' }], // 32px - Heading 1 (Bold)
    '5xl': ['3rem', { lineHeight: '1', fontWeight: '700' }],
    '6xl': ['3.75rem', { lineHeight: '1', fontWeight: '700' }],
    '7xl': ['4.5rem', { lineHeight: '1', fontWeight: '700' }],
    '8xl': ['6rem', { lineHeight: '1', fontWeight: '700' }],
    '9xl': ['8rem', { lineHeight: '1', fontWeight: '700' }],
    // Lumina Design System Typography Scale - Exact Specifications
    'lumina-h1': ['2rem', { lineHeight: '2.5rem', fontWeight: '700' }], // 32px, Bold, 40px line height
    'lumina-h2': ['1.5rem', { lineHeight: '2rem', fontWeight: '600' }], // 24px, SemiBold, 32px line height
    'lumina-h3': ['1.25rem', { lineHeight: '1.75rem', fontWeight: '600' }], // 20px, SemiBold, 28px line height
    'lumina-body-lg': ['1rem', { lineHeight: '1.5rem', fontWeight: '400' }], // 16px, Regular, 24px line height
    'lumina-body-sm': [
      '0.875rem',
      { lineHeight: '1.25rem', fontWeight: '400' },
    ], // 14px, Regular, 20px line height
    'lumina-caption': ['0.75rem', { lineHeight: '1rem', fontWeight: '500' }], // 12px, Medium, 16px line height
  },
  // Font Weights
  fontWeight: {
    thin: '100',
    extralight: '200',
    light: '300',
    normal: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
    extrabold: '800',
    black: '900',
  },
  // Lumina Spacing Scale - 8px base unit
  spacing: {
    // Additional spacing values following 8px base unit
    '18': '4.5rem', // 72px
    '22': '5.5rem', // 88px
    '26': '6.5rem', // 104px
    '30': '7.5rem', // 120px
    '34': '8.5rem', // 136px
    '38': '9.5rem', // 152px
    '42': '10.5rem', // 168px
    '46': '11.5rem', // 184px
    '50': '12.5rem', // 200px
    '54': '13.5rem', // 216px
    '58': '14.5rem', // 232px
    '62': '15.5rem', // 248px
    '66': '16.5rem', // 264px
    '70': '17.5rem', // 280px - Dashboard sidebar width
    '74': '18.5rem', // 296px
    '78': '19.5rem', // 312px
    '82': '20.5rem', // 328px
    '86': '21.5rem', // 344px
    '88': '22rem', // 352px
    '92': '23rem', // 368px
    '128': '32rem', // 512px
    '144': '36rem', // 576px
  },
  // Custom border radius
  // From tokens. These were `var(--radius)` and its offsets, and
  // --radius was never defined, so every rounded-sm/md/lg corner
  // rendered square (#153).
  borderRadius: {
    sm: radii.sm,
    md: radii.md,
    lg: radii.lg,
  },
  // Animation extensions
  keyframes: {
    // Stage 3's button: the spinner arriving, and the success check drawing.
    appear: { from: { opacity: '0' } },
    draw: { from: { 'stroke-dashoffset': '1' } },
    // The undo toast's countdown line; its length is the toast's duration.
    drain: { to: { transform: 'scaleX(0)' } },
    // The sign-in sunrise (motion.sunrise): the horizon drawing out from its
    // centre, and the sun rising the height of its radius into view.
    'horizon-draw': { from: { transform: 'scaleX(0)' } },
    'sun-rise': { from: { transform: `translateY(${sun.r}px)` } },
    'fade-in': {
      '0%': {
        opacity: '0',
        transform: 'translateY(10px)',
      },
      '100%': {
        opacity: '1',
        transform: 'translateY(0)',
      },
    },
    'slide-in': {
      '0%': {
        transform: 'translateX(-100%)',
      },
      '100%': {
        transform: 'translateX(0)',
      },
    },
    'pulse-glow': {
      '0%, 100%': {
        boxShadow: '0 0 0 0 rgba(255, 210, 90, 0.4)',
      },
      '50%': {
        boxShadow: '0 0 0 10px rgba(255, 210, 90, 0)',
      },
    },
    'lumina-spin': {
      '0%': { transform: 'rotate(0deg)' },
      '100%': { transform: 'rotate(360deg)' },
    },
    'lumina-spin-slow': {
      '0%': { transform: 'rotate(0deg)' },
      '100%': { transform: 'rotate(360deg)' },
    },
    'lumina-pulse-subtle': {
      '0%, 100%': { opacity: '1' },
      '50%': { opacity: '0.7' },
    },
    'lumina-typing': {
      '0%, 60%, 100%': { transform: 'translateY(0)' },
      '30%': { transform: 'translateY(-10px)' },
    },
  },
  animation: {
    // After 150 ms, so a quick action never flashes a spinner.
    appear: 'appear var(--duration-fast) ease-out 150ms backwards',
    draw: 'draw 200ms var(--ease-snappy) backwards',
    drain: 'drain 6s linear forwards',
    'horizon-draw': `horizon-draw ${motion.sunrise.horizonMs}ms var(--ease-smooth) backwards`,
    'sun-rise': `sun-rise ${motion.sunrise.sunMs}ms var(--ease-smooth) ${motion.sunrise.horizonMs}ms backwards`,
    // The form arriving under it; each piece sets its own delay.
    reveal: 'appear var(--duration-fast) ease-out backwards',
    'fade-in': 'fade-in 0.3s ease-out',
    'slide-in': 'slide-in 0.3s ease-out',
    'pulse-glow': 'pulse-glow 2s infinite',
    'lumina-spin': 'lumina-spin 1s linear infinite',
    'lumina-spin-slow': 'lumina-spin-slow 2s linear infinite',
    'lumina-pulse-subtle': 'lumina-pulse-subtle 2s ease-in-out infinite',
    'lumina-typing': 'lumina-typing 1.4s ease-in-out infinite',
  },
  // Custom shadows
  boxShadow: {
    lumina: '0 4px 14px 0 rgba(255, 210, 90, 0.15)',
    'lumina-lg': '0 10px 25px 0 rgba(255, 210, 90, 0.2)',
    // Stage 3 (#156): the gold button's metal edges and the Lit material.
    // Their colours are --ui-* properties, so /book's
    // remap (bookThemed) reaches them too.
    'gold-inset':
      'inset 0 1px 0 var(--ui-gold-shine), inset 0 -1px 0 var(--ui-gold-shade)',
    lit: 'var(--lit-shadow)',
  },
  // The springs, from motionVariablesBlock in tokens.ts: `ease-snappy`.
  ease: {
    snappy: 'var(--ease-snappy)',
    smooth: 'var(--ease-smooth)',
    bounce: 'var(--ease-bounce)',
  },
};

/** `deep-teal: { DEFAULT, 50 }` → `--color-deep-teal`, `--color-deep-teal-50`. */
function flatten(name: string, value: unknown): Array<[string, string]> {
  if (typeof value === 'string') return [[name, value]];
  return Object.entries(value as Record<string, unknown>).flatMap(
    ([key, inner]) =>
      flatten(key === 'DEFAULT' ? name : `${name}-${key}`, inner)
  );
}

const kebab = (property: string) =>
  property.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);

function keyframesBlock(name: string, frames: Keyframes): string[] {
  return [
    `  @keyframes ${name} {`,
    ...Object.entries(frames).flatMap(([at, declarations]) => [
      `    ${at} {`,
      ...Object.entries(declarations).map(
        ([property, value]) => `      ${kebab(property)}: ${value};`
      ),
      '    }',
    ]),
    '  }',
  ];
}

/** Tailwind's custom properties for `theme`, by Tailwind 4's namespaces. */
function themeVariables(): Array<[string, string]> {
  return [
    ...flatten('--color', theme.colors),
    ...flatten('--background-image', theme.backgroundImage),
    ...Object.entries(theme.fontFamily).map(
      ([name, stack]): [string, string] => [`--font-${name}`, stack.join(', ')]
    ),
    ...Object.entries(theme.fontSize).flatMap(
      ([name, [size, { lineHeight, fontWeight }]]): Array<[string, string]> => [
        [`--text-${name}`, size],
        [`--text-${name}--line-height`, lineHeight],
        [`--text-${name}--font-weight`, fontWeight],
      ]
    ),
    ...flatten('--font-weight', theme.fontWeight),
    ...flatten('--spacing', theme.spacing),
    ...flatten('--radius', theme.borderRadius),
    ...flatten('--animate', theme.animation),
    ...flatten('--shadow', theme.boxShadow),
    ...flatten('--ease', theme.ease),
  ];
}

/**
 * The full contents of app/theme.css, which reproduces what
 * tailwind.config.ts compiled to.
 *
 * - `inline`: a utility carries the value itself, as the config's did, not a
 *   reference to the theme's own property.
 * - `reference`: the theme's properties are not written into :root, as the
 *   config's were not. Many values here point at properties globals.css
 *   defines under the same name (--color-background is var(--color-
 *   background)), and --font-inter is next/font's; written out, they would be
 *   properties defined as themselves.
 */
export function themeStylesheet(): string {
  return [
    '/* Generated from lib/design/tailwind-theme.ts by `npm run tokens:css`. Do not edit. */',
    '@theme inline reference {',
    ...themeVariables().map(([name, value]) => `  ${name}: ${value};`),
    ...Object.entries(theme.keyframes).flatMap(([name, frames]) => [
      '',
      ...keyframesBlock(name, frames),
    ]),
    '}',
    '',
  ].join('\n');
}
