import { horizonFadeStops } from '@/lib/brand/first-light';
import { cn } from '@/lib/utils';
import { useId } from 'react';

interface HorizonProps {
  className?: string;
}

/**
 * The mark's horizon drawn wide: a 1px line that fades to nothing at both
 * ends, over the same share of its length as the mark's (visual language,
 * "The mark": large compositions fade at both ends, never stop on a cap).
 * Its colour is the text colour, so `className` sets it. Decorative.
 */
export function Horizon({ className }: HorizonProps) {
  const id = useId();
  return (
    <svg
      className={cn('text-line-strong block h-px w-full', className)}
      preserveAspectRatio="none"
      viewBox="0 0 100 1"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${id}fade`} x1="0" y1="0" x2="1" y2="0">
          {horizonFadeStops().map(([offset, opacity]) => (
            <stop
              key={offset}
              offset={offset}
              stopColor="currentColor"
              stopOpacity={opacity}
            />
          ))}
        </linearGradient>
      </defs>
      <rect width="100" height="1" fill={`url(#${id}fade)`} />
    </svg>
  );
}
