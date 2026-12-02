'use client';

import { Slot, Slottable } from '@radix-ui/react-slot';
import { type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '../../lib/utils';
import { buttonVariants } from './button-variants';
import { Spinner } from './spinner';

/** How long the drawn check stays before the label returns. */
export const SUCCESS_HOLD_MS = 1200;

interface ButtonProps
  extends
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  /** Render as the single child element, through Radix Slot. */
  asChild?: boolean;
  /** Working: the label gives way to a spinner after 150 ms. */
  loading?: boolean;
  /**
   * Done: a check draws over the label each time this turns true, and the
   * label returns after SUCCESS_HOLD_MS.
   */
  success?: boolean;
  /** An icon before the label. */
  icon?: React.ReactNode;
}

const SPINNER_SIZE = {
  sm: 'sm',
  default: 'default',
  lg: 'lg',
  xl: 'xl',
  icon: 'default',
} as const;

/** True for SUCCESS_HOLD_MS after `success` turns true. */
function useSuccessHold(success: boolean): boolean {
  const [showing, setShowing] = React.useState(false);
  React.useEffect(() => {
    if (!success) return undefined;
    setShowing(true);
    const timer = window.setTimeout(() => setShowing(false), SUCCESS_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [success]);
  return showing;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      asChild = false,
      loading = false,
      success = false,
      icon,
      children,
      disabled,
      type,
      ...props
    },
    ref
  ) => {
    const showingSuccess = useSuccessHold(success);
    const className_ = cn(buttonVariants({ variant, size }), className);

    if (asChild) {
      // Slot merges these props into its one child; Slottable marks it, so
      // the icon renders inside the child rather than replacing it (#97).
      return (
        <Slot
          ref={ref}
          className={className_}
          data-variant={variant ?? 'primary'}
          data-size={size ?? 'default'}
          {...props}
        >
          {icon && (
            <span className="shrink-0" aria-hidden="true">
              {icon}
            </span>
          )}
          <Slottable>{children}</Slottable>
        </Slot>
      );
    }

    const busy = loading || showingSuccess;

    return (
      <button
        ref={ref}
        type={type ?? 'button'}
        className={className_}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        data-variant={variant ?? 'primary'}
        data-size={size ?? 'default'}
        data-state={
          loading ? 'loading' : showingSuccess ? 'success' : undefined
        }
        {...props}
      >
        {/* The label stays in the layout while it is hidden, so the width
            holds through loading and success. It takes the button's own
            layout, so a className like flex-col or justify-between still
            arranges the children as it did before the wrapper existed. */}
        <span
          className={cn(
            'flex min-w-0 flex-1 [flex-direction:inherit] [flex-wrap:inherit] [align-items:inherit] [justify-content:inherit] gap-[inherit] self-stretch transition-opacity duration-(--duration-fast)',
            busy && 'opacity-0 delay-150',
            showingSuccess && 'delay-0'
          )}
        >
          {icon && (
            <span className="shrink-0" aria-hidden="true">
              {icon}
            </span>
          )}
          {children}
        </span>
        {loading && (
          <span
            className="animate-appear absolute inset-0 flex items-center justify-center"
            aria-hidden="true"
          >
            <Spinner size={SPINNER_SIZE[size ?? 'default']} />
          </span>
        )}
        {showingSuccess && !loading && (
          <span
            className="absolute inset-0 flex items-center justify-center"
            aria-hidden="true"
          >
            <svg
              viewBox="0 0 24 24"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path
                d="M5 12.5l4.5 4.5L19 7.5"
                pathLength={1}
                className="animate-draw [stroke-dasharray:1] motion-reduce:animate-none"
              />
            </svg>
          </span>
        )}
        {loading && <span className="sr-only">Loading</span>}
        {showingSuccess && !loading && (
          <span className="sr-only" role="status">
            Done
          </span>
        )}
      </button>
    );
  }
);

Button.displayName = 'Button';

export { Button, buttonVariants };
