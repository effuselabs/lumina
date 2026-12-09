import { createContext, useContext } from 'react';

/**
 * The header's bell (#104): which business, and how many of the signed-in
 * stylist's notifications are unread. Null for someone who isn't a stylist
 * here, who has no bell.
 */
export interface Notifications {
  businessId: string;
  businessSlug: string;
  unread: number;
  setUnread: (unread: number) => void;
}

export const NotificationsContext = createContext<Notifications | null>(null);

export const useNotifications = () => useContext(NotificationsContext);
