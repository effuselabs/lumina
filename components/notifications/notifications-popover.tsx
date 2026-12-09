'use client';

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import type { StaffNotice } from '@/lib/services/staff-notifications';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { BellButton } from './notification-bell';
import type { Notifications } from './notifications-context';

/** "5 min ago", "yesterday": when the booking came in. */
function ago(iso: string, now: number): string {
  const minutes = Math.round((new Date(iso).getTime() - now) / 60_000);
  const say = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  if (Math.abs(minutes) < 60) return say.format(minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return say.format(hours, 'hour');
  return say.format(Math.round(hours / 24), 'day');
}

async function send(
  businessId: string,
  body: { all: true } | { ids: string[] }
): Promise<number | null> {
  const response = await fetch(`/api/businesses/${businessId}/notifications`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) return null;
  return ((await response.json()) as { unread: number }).unread;
}

/**
 * The bell's list (#104), loaded on first open: the stylist's latest
 * notifications, each opening its day on the calendar, and Mark all read.
 */
export default function NotificationsPopover({
  notifications,
  className,
}: {
  notifications: Notifications;
  className: string;
}) {
  const { businessId, businessSlug, unread, setUnread } = notifications;
  const [open, setOpen] = useState(true);
  const [notices, setNotices] = useState<StaffNotice[] | null>(null);
  const [failed, setFailed] = useState(false);

  // Read afresh each time it opens.
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setFailed(false);
    fetch(`/api/businesses/${businessId}/notifications`, {
      signal: controller.signal,
    })
      .then(response => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json() as Promise<{
          unread: number;
          notices: StaffNotice[];
        }>;
      })
      .then(list => {
        setNotices(list.notices);
        setUnread(list.unread);
      })
      .catch(error => {
        if ((error as Error).name !== 'AbortError') setFailed(true);
      });
    return () => controller.abort();
  }, [open, businessId, setUnread]);

  const markRead = async (body: { all: true } | { ids: string[] }) => {
    const ids = 'all' in body ? null : new Set(body.ids);
    setNotices(
      current =>
        current?.map(notice =>
          !ids || ids.has(notice.id) ? { ...notice, isRead: true } : notice
        ) ?? null
    );
    const left = await send(businessId, body);
    if (left !== null) setUnread(left);
  };

  const now = Date.now();
  const calendar = `/dashboard/${businessSlug}/appointments/calendar`;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <BellButton unread={unread} className={className} />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-labelledby="notifications-title"
        className="w-[min(22rem,calc(100vw-2rem))] p-0"
        data-notifications
      >
        <div className="border-line flex items-center justify-between gap-2 border-b px-4 py-3">
          <h2 id="notifications-title" className="font-semibold">
            Notifications
          </h2>
          {unread > 0 && (
            <button
              type="button"
              className="text-ink-soft hover:text-ink-strong focus-visible:outline-focus text-sm underline-offset-4 hover:underline focus-visible:outline-2"
              onClick={() => markRead({ all: true })}
            >
              Mark all read
            </button>
          )}
        </div>
        {failed ? (
          <p role="alert" className="text-ink-error px-4 py-6 text-sm">
            Notifications didn’t load. Close this and try again.
          </p>
        ) : notices === null ? (
          <p className="text-ink-muted px-4 py-6 text-sm" aria-busy="true">
            Loading…
          </p>
        ) : notices.length === 0 ? (
          <p className="text-ink-muted px-4 py-6 text-sm">
            Nothing yet. When a client books with you, it shows here.
          </p>
        ) : (
          <ul className="divide-line max-h-96 divide-y overflow-y-auto">
            {notices.map(notice => (
              <li
                key={notice.id}
                data-notice={notice.isRead ? 'read' : 'unread'}
              >
                <Link
                  href={
                    notice.date ? `${calendar}?date=${notice.date}` : calendar
                  }
                  className="hover:bg-surface-sunken focus-visible:outline-focus flex gap-3 px-4 py-3 focus-visible:outline-2 focus-visible:-outline-offset-2"
                  onClick={() => {
                    if (!notice.isRead) markRead({ ids: [notice.id] });
                    setOpen(false);
                  }}
                >
                  <span
                    aria-hidden="true"
                    className={`mt-1.5 size-2 shrink-0 rounded-full ${notice.isRead ? '' : 'bg-gold'}`}
                  />
                  <span className="min-w-0">
                    <span className="text-ink-strong block font-medium">
                      {notice.headline}
                      {!notice.isRead && (
                        <span className="sr-only"> (unread)</span>
                      )}
                    </span>
                    {notice.detail && (
                      <span className="text-ink-soft block">
                        {notice.detail}
                      </span>
                    )}
                    <span className="text-ink-muted block text-xs">
                      {ago(notice.createdAt, now)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
