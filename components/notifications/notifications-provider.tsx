'use client';

import { useEffect, useMemo, useState } from 'react';
import { NotificationsContext } from './notifications-context';

/**
 * Holds the bell's unread count, read by the dashboard layout on the server.
 * A refresh of the page (Today refreshes every minute) brings a new count,
 * which replaces what is held.
 */
export function NotificationsProvider({
  businessId,
  businessSlug,
  unread: initial,
  children,
}: {
  businessId: string;
  businessSlug: string;
  /** Null for someone who isn't a stylist here: no bell. */
  unread: number | null;
  children: React.ReactNode;
}) {
  const [unread, setUnread] = useState(initial ?? 0);
  useEffect(() => setUnread(initial ?? 0), [initial]);
  const value = useMemo(
    () =>
      initial === null ? null : { businessId, businessSlug, unread, setUnread },
    [initial, businessId, businessSlug, unread]
  );
  return (
    <NotificationsContext.Provider value={value}>
      {children}
    </NotificationsContext.Provider>
  );
}
