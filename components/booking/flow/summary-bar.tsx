'use client';

import { Button } from '@/components/ui/button';
import {
  formatDay,
  formatDuration,
  formatMoney,
  formatTime,
} from '@/lib/booking/booking-format';
import type { Slot } from '@/lib/booking/public-booking-client';
import type { BookableService } from '@/lib/services/public-booking-catalogue';

interface SummaryBarProps {
  basket: BookableService[];
  currency: string;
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
  currency,
  timezone,
  slot,
  onChangeTime,
  action,
  note,
  error,
}: SummaryBarProps) {
  const minutes = basket.reduce((sum, service) => sum + service.duration, 0);
  const total = basket.reduce((sum, service) => sum + service.price, 0);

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
                with {slot.staffName}{' '}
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
                {formatDuration(minutes)}, {formatMoney(total, currency)}
              </>
            )}
          </p>
        </div>
        {action && (
          <div className="w-full sm:w-auto">
            <Button
              type={action.form ? 'submit' : 'button'}
              form={action.form}
              onClick={action.onClick}
              loading={action.loading}
              size="lg"
              className="w-full sm:w-auto"
            >
              {action.label}
            </Button>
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
