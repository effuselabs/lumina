'use client';

import { buttonVariants } from '@/components/ui/button-variants';
import { Spinner } from '@/components/ui/spinner';
import {
  formatDay,
  formatDuration,
  formatTime,
} from '@/lib/booking/booking-format';
import type { Slot } from '@/lib/booking/public-booking-client';
import type { BookableService } from '@/lib/services/public-booking-catalogue';

interface SummaryBarProps {
  basket: BookableService[];
  /** What it costs, or from what, until it is known who does it. */
  price: string;
  timezone: string;
  slot: Slot | null;
  onChangeTime: () => void;
  action?: {
    label: string;
    /** Submits this form, when the action is one. */
    form?: string;
    onClick?: () => void;
    loading?: boolean;
  };
  /** A line under the action, or a failure to read. */
  note?: string;
  error?: string | null;
}

/**
 * The visit so far, pinned to the foot of the screen: the page's only Glass
 * (docs/visual-language.md, "Materials"). The time a client taps travels
 * into it (`booking-time`), and once the server confirms the bar becomes the
 * ticket (`booking-summary`): hooks/use-view-transition.ts.
 */
export function SummaryBar({
  basket,
  price,
  timezone,
  slot,
  onChangeTime,
  action,
  note,
  error,
}: SummaryBarProps) {
  const minutes = basket.reduce((sum, service) => sum + service.duration, 0);

  return (
    <div
      data-summary-bar
      className="material-glass sticky bottom-0 z-20 -mx-4 mt-10 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] [view-transition-name:booking-summary] sm:mx-0 sm:mb-4 sm:rounded-2xl sm:border sm:px-5 sm:pb-4"
    >
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-56">
          <p className="text-ink-strong truncate font-medium">
            {basket.map(service => service.name).join(' and ')}
          </p>
          <p className="text-ink text-sm tabular-nums">
            {slot ? (
              <>
                <span className="[view-transition-name:booking-time]">
                  {formatDay(slot.startTime, timezone)},{' '}
                  {formatTime(slot.startTime, timezone)}
                </span>{' '}
                with {slot.staffName}, {price}{' '}
                <button
                  type="button"
                  onClick={onChangeTime}
                  className="text-ink-strong decoration-ink-muted hover:decoration-ink-strong underline underline-offset-4"
                >
                  Change
                </button>
              </>
            ) : (
              <>
                {formatDuration(minutes)}, {price}
              </>
            )}
          </p>
        </div>
        {action && (
          <div className="w-full sm:w-auto">
            {/* Not Button: its class merging is 8 KB this page would load. */}
            <button
              type={action.form ? 'submit' : 'button'}
              form={action.form}
              onClick={action.onClick}
              disabled={action.loading}
              aria-busy={action.loading}
              className={`${buttonVariants({ size: 'lg' })} w-full sm:w-auto`}
            >
              <span className={action.loading ? 'opacity-0' : undefined}>
                {action.label}
              </span>
              {action.loading && (
                <span
                  aria-hidden="true"
                  className="animate-appear absolute inset-0 flex items-center justify-center"
                >
                  <Spinner />
                </span>
              )}
            </button>
          </div>
        )}
      </div>
      {error && (
        <p role="alert" className="text-ink-strong mt-2 text-sm font-medium">
          {error}
        </p>
      )}
      {note && !error && (
        <p className="text-ink mt-2 text-xs sm:text-right">{note}</p>
      )}
    </div>
  );
}
