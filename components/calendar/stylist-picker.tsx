'use client';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { ChevronDown } from 'lucide-react';

/**
 * Whose day is on the calendar (#275). Ticks for a few people at once, and
 * one press for a single stylist's day, which is what a phone wants. At
 * least one stays: a calendar of nobody is a mistake, not a choice.
 */
export function StylistPicker({
  stylists,
  shown,
  own,
  onShow,
}: {
  stylists: { id: string; displayName: string }[];
  shown: { id: string; displayName: string }[];
  /** The viewer's own column, when they have one. */
  own: string | null;
  onShow: (ids: string[]) => void;
}) {
  const ids = shown.map(stylist => stylist.id);
  const everyone = shown.length === stylists.length;
  const words = everyone
    ? 'Everyone'
    : shown.length === 1
      ? shown[0].displayName
      : `${shown.length} of ${stylists.length} stylists`;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" data-stylist-picker>
          <span className="sr-only">Showing </span>
          <span className="max-w-40 truncate">{words}</span>
          <ChevronDown className="ml-2 size-4" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label="Whose day to show"
        className="max-h-[min(28rem,70dvh)] overflow-y-auto p-2"
      >
        <ul>
          {stylists.map(stylist => {
            const on = ids.includes(stylist.id);
            const box = `show-${stylist.id}`;
            return (
              <li
                key={stylist.id}
                className="hover:bg-surface-sunken flex min-h-11 items-center gap-3 rounded-md px-2"
              >
                <Checkbox
                  id={box}
                  checked={on}
                  disabled={on && shown.length === 1}
                  onCheckedChange={next =>
                    onShow(
                      next
                        ? [...ids, stylist.id]
                        : ids.filter(id => id !== stylist.id)
                    )
                  }
                />
                <label
                  htmlFor={box}
                  className="min-w-0 flex-1 cursor-pointer truncate py-2.5"
                >
                  {stylist.displayName}
                  {stylist.id === own && (
                    <span className="text-ink-muted"> (you)</span>
                  )}
                </label>
                <button
                  type="button"
                  onClick={() => onShow([stylist.id])}
                  className="text-ink-soft hover:text-ink-strong focus-visible:outline-focus decoration-line-strong min-h-11 rounded-sm px-1 underline underline-offset-4 focus-visible:outline-2"
                >
                  Only<span className="sr-only"> {stylist.displayName}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="border-line mt-1 border-t pt-2">
          <Button
            variant="ghost"
            className="w-full"
            disabled={everyone}
            onClick={() => onShow(stylists.map(stylist => stylist.id))}
          >
            Show everyone
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
