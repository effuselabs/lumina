import {
  COMPACT_BELOW_PX,
  GRID,
  horizon,
  horizonBar,
  horizonFadeStops,
  sun,
  sunPath,
} from '@/lib/brand/first-light';
import { cn } from '@/lib/utils';
import { useId } from 'react';

interface FirstLightProps {
  /** Width and height, in CSS pixels. Below 24 the horizon is a solid bar. */
  size: number;
  /**
   * Plays the sign-in sunrise once as the page loads: the horizon draws out
   * from its centre, then the sun rises through it (motion.sunrise). Under
   * reduced motion the mark is simply there.
   */
  rising?: boolean;
  /** The mark's accessible name. Without one it is decorative. */
  label?: string;
  className?: string;
}

/**
 * First Light, Lumina's mark: a gold half-sun rising over a horizon
 * (docs/visual-language.md, "The mark"). The sun is gold in both themes; the
 * horizon is the text colour, `ink-strong` unless `className` says otherwise.
 * The same geometry draws the favicon and the social preview
 * (lib/brand/first-light.ts).
 */
export function FirstLight({
  size,
  rising = false,
  label,
  className,
}: FirstLightProps) {
  const id = useId();
  const compact = size < COMPACT_BELOW_PX;
  const line = compact ? horizonBar : horizon;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${GRID} ${GRID}`}
      className={cn('text-ink-strong shrink-0', className)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <defs>
        <linearGradient
          id={`${id}sun`}
          x1="0"
          y1={sun.cy - sun.r}
          x2="0"
          y2={sun.cy}
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" style={{ stopColor: 'var(--mark-sun-top)' }} />
          <stop offset="1" style={{ stopColor: 'var(--mark-sun-bottom)' }} />
        </linearGradient>
        {!compact && (
          <linearGradient
            id={`${id}horizon`}
            x1={horizon.x}
            y1="0"
            x2={horizon.x + horizon.width}
            y2="0"
            gradientUnits="userSpaceOnUse"
          >
            {horizonFadeStops().map(([offset, opacity]) => (
              <stop
                key={offset}
                offset={offset}
                stopColor="currentColor"
                stopOpacity={opacity}
              />
            ))}
          </linearGradient>
        )}
        {rising && (
          // The sky: the sun rises into it from behind the horizon.
          <clipPath id={`${id}sky`}>
            <rect width={GRID} height={sun.cy} />
          </clipPath>
        )}
      </defs>
      <g clipPath={rising ? `url(#${id}sky)` : undefined}>
        <path
          d={sunPath()}
          fill={`url(#${id}sun)`}
          className={rising ? 'motion-safe:animate-sun-rise' : undefined}
        />
      </g>
      <rect
        x={line.x}
        y={line.y}
        width={line.width}
        height={line.height}
        fill={compact ? 'currentColor' : `url(#${id}horizon)`}
        className={
          rising
            ? 'motion-safe:animate-horizon-draw origin-center [transform-box:fill-box]'
            : undefined
        }
      />
    </svg>
  );
}
