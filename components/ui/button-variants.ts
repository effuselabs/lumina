import { cva } from 'class-variance-authority';

/*
 * Kept apart from button.tsx, which is a client component, so a server
 * component can style a link as a button without shipping the Button.
 */
/*
 * The button carries its quality in its states, not in decoration
 * (docs/visual-language.md, "Motion"):
 *
 * - hover lifts the fill over `fast`;
 * - press scales to .97 over `micro` and releases on the snappy spring;
 * - focus is a 2px ring with a halo, gold on the dashboard, ink on /book;
 * - loading cross-fades the label to a spinner after 150 ms, the label kept
 *   in place so the width holds;
 * - success draws a check over 200 ms, then the label returns.
 *
 * Nothing loops, nothing scales on hover, and only the properties that move
 * are transitioned. The primary is the metallic gold button: on /book every
 * gold role is ink (bookThemed in lib/design/tokens.ts), so the same button
 * is the ink button there.
 */
export const buttonVariants = cva(
  [
    'relative inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium select-none',
    'transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-(--duration-fast) ease-snappy',
    'active:scale-[.97] active:duration-(--duration-micro)',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus-halo',
    'disabled:pointer-events-none disabled:opacity-50 aria-busy:opacity-100',
    'motion-reduce:transition-[background-color,border-color,color,opacity] motion-reduce:active:scale-100',
  ],
  {
    variants: {
      variant: {
        // The metallic gold: two stops, a real border, light along the top
        // edge and shade along the bottom. Pressed goes flat.
        primary: [
          'border border-gold-border bg-linear-to-b/srgb from-gold-top to-gold text-gold-ink font-semibold shadow-gold-inset',
          'hover:from-gold-hover-top hover:to-gold-hover',
          'active:from-gold-pressed active:to-gold-pressed active:shadow-none',
        ],
        // Ink-strong with canvas text: the quiet strong action.
        secondary: [
          'border border-ink-strong bg-ink-strong text-canvas',
          'hover:bg-ink hover:border-ink',
        ],
        outline: [
          'border border-line-strong bg-transparent text-ink-strong',
          'hover:bg-surface-sunken hover:border-ink-muted',
        ],
        ghost: [
          'bg-transparent text-ink',
          'hover:bg-surface-sunken hover:text-ink-strong',
        ],
        // One red in both themes: the dark theme's lighter error red
        // carries white text at only 2.8:1 (contrastPairs holds this one).
        destructive: [
          'border border-transparent bg-brand-error text-white',
          'hover:bg-brand-error/90',
        ],
        link: [
          'h-auto p-0 text-ink-strong underline decoration-1 underline-offset-4',
          'hover:decoration-2 active:scale-100',
        ],
      },
      size: {
        sm: 'h-8 min-w-8 pointer-coarse:min-w-11 rounded-md px-3 text-xs',
        default:
          'h-10 min-w-10 pointer-coarse:min-w-11 rounded-md px-4 text-sm',
        lg: 'h-12 min-w-12 rounded-lg px-6 text-base',
        xl: 'h-14 min-w-14 rounded-lg px-8 text-lg',
        icon: 'h-10 w-10 min-w-10 pointer-coarse:min-w-11 rounded-md p-0',
      },
    },
    compoundVariants: [{ variant: 'link', className: 'h-auto px-0' }],
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  }
);
