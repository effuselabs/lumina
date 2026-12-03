'use client';

import {
  BottomSheet,
  BottomSheetContent,
  BottomSheetHeader,
  BottomSheetTitle,
} from '@/components/ui/bottom-sheet';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import type { RefObject } from 'react';
import { shellFocus } from './dashboard-header';
import { type NavigationItem, isCurrent } from './navigation';

interface MoreSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: NavigationItem[];
  overviewHref: string;
  pathname: string;
  /** The More tab, which gets focus back when the sheet closes. */
  returnFocusTo: RefObject<HTMLButtonElement | null>;
}

/**
 * The places that don't fit on the phone's tab bar. Loaded the first time
 * it is wanted, so the dialog behind it is not in every dashboard page's
 * first download.
 */
export function MoreSheet({
  open,
  onOpenChange,
  items,
  overviewHref,
  pathname,
  returnFocusTo,
}: MoreSheetProps) {
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange}>
      <BottomSheetContent
        onDragClose={() => onOpenChange(false)}
        aria-describedby={undefined}
        onCloseAutoFocus={event => {
          event.preventDefault();
          returnFocusTo.current?.focus();
        }}
      >
        <BottomSheetHeader>
          <BottomSheetTitle>More</BottomSheetTitle>
        </BottomSheetHeader>
        <ul className="-mx-2 pb-2">
          {items.map(item => {
            const Icon = item.icon;
            return (
              <li key={item.id}>
                <Link
                  href={item.href}
                  aria-current={
                    isCurrent(item, pathname, overviewHref) ? 'page' : undefined
                  }
                  onClick={() => onOpenChange(false)}
                  className={cn(
                    'text-ink-strong hover:bg-surface-raised aria-[current=page]:bg-surface-raised flex h-12 items-center gap-3 rounded-lg px-2 text-base font-medium',
                    shellFocus
                  )}
                >
                  <Icon className="text-ink h-5 w-5" aria-hidden="true" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </BottomSheetContent>
    </BottomSheet>
  );
}
