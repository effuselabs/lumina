'use client';

import { Bell } from 'lucide-react';
import { Suspense, lazy, useState } from 'react';
import { useNotifications } from './notifications-context';

/* The list loads on first open, never with the page: the dashboard's
   JavaScript budget has no room for a popover nobody has opened yet. */
const NotificationsPopover = lazy(() => import('./notifications-popover'));

/** "Notifications, 3 unread". */
function bellLabel(unread: number): string {
  return unread === 0 ? 'Notifications' : `Notifications, ${unread} unread`;
}

/**
 * The bell itself: the same button before and after the popover loads, so
 * swapping one for the other doesn't move anything.
 */
export function BellButton({
  unread,
  className,
  ...props
}: React.ComponentProps<'button'> & { unread: number }) {
  // React 19 passes `ref` as a prop, so Radix's trigger reaches the button
  // without forwardRef.
  return (
    <button
      type="button"
      aria-label={bellLabel(unread)}
      className={`relative w-10 ${className ?? ''}`}
      {...props}
    >
      <Bell className="h-5 w-5" aria-hidden="true" />
      {unread > 0 && (
        <span
          aria-hidden="true"
          data-unread
          className="bg-gold text-gold-ink absolute top-1 right-0.5 min-w-4 rounded-full px-1 text-[0.6875rem] leading-4 font-semibold tabular-nums"
        >
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </button>
  );
}

/**
 * A stylist's notifications (#104) in the header: every booking made with
 * them, online or at the desk. Nothing for someone who isn't a stylist.
 */
export function NotificationBell({ className }: { className: string }) {
  const notifications = useNotifications();
  const [opened, setOpened] = useState(false);
  if (!notifications) return null;

  const button = (
    <BellButton
      unread={notifications.unread}
      className={className}
      onClick={() => setOpened(true)}
    />
  );
  if (!opened) return button;
  return (
    <Suspense fallback={button}>
      <NotificationsPopover
        notifications={notifications}
        className={className}
      />
    </Suspense>
  );
}
