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
  brand,
  motion,
  radii,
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
    // The destructive button's red, one value in both themes.
    brand: { error: status.error },
    // The old accents, kept only while the screens that use them stand: the
    // legacy inventory (#212) names the stage that retires each.
    'lumina-gold': 'var(--lumina-gold)',
    'lumina-coral': 'var(--lumina-coral)',
    'lumina-orange': 'var(--lumina-coral)',
    'lumina-peach': brand.peach,
    // Theme-aware: light and dark values from `themed` in tokens.ts.
    // `bg-surface-muted`, `text-ink-strong`, `border-line`, …
    ...themedTailwindColours(),
    'lumina-radiant': 'var(--lumina-radiant-gradient)',
    // The home page's deep teal band, until stage 5h (#210).
    'deep-teal': 'var(--deep-teal)',
    // The focus halo: the ring's colour at --focus-halo-share (focusHalo in
    // tokens.ts), so it follows the ring to ink on /book.
    'focus-halo':
      'color-mix(in oklab, var(--ui-focus) var(--focus-halo-share), transparent)',
    success: 'var(--color-success)',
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
    destructive: {
      DEFAULT: 'var(--color-error)',
      foreground: 'var(--color-error-foreground)',
    },
    muted: {
      DEFAULT: 'var(--color-background-muted)',
      foreground: 'var(--color-foreground-muted)',
    },
    card: {
      DEFAULT: 'var(--color-surface)',
      foreground: 'var(--color-foreground)',
    },
    // Text color variants for proper inheritance
    'text-secondary': 'var(--color-text-secondary)',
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
    // Checked in (signature moment 3): the success tint sweeping across the
    // visit's block from its leading edge.
    sweep: { from: { transform: 'scaleX(0)' } },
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
    sweep: 'sweep var(--duration-slow) var(--ease-smooth) backwards',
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
