import { type VariantProps, cva } from 'class-variance-authority';
import * as React from 'react';

import { cn } from '@/lib/utils';

/*
 * A label, not a control: no hover, no glow. Gold is not a badge colour
 * (at most one gold fill per view, and that is the primary button); the
 * feature badge carries gold as text instead.
 */
const badgeVariants = cva(
  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold',
  {
    variants: {
      variant: {
        default: 'border-line bg-surface-sunken text-ink-strong',
        secondary: 'border-transparent bg-ink-strong text-canvas',
        destructive: 'border-line-error bg-tint-error text-ink-error',
        outline: 'border-line-strong bg-transparent text-ink-strong',
        success: 'border-line-success bg-tint-success text-ink-success',
        warning: 'border-line-warning bg-tint-warning text-ink-warning',
        info: 'border-line-info bg-tint-info text-ink-info',
        feature: 'border-line bg-surface-sunken text-ink-gold',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

interface BadgeProps
  extends
    React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge };
