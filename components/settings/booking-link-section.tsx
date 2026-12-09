'use client';

import { Switch } from '@/components/ui/switch';
import { saveSettings } from '@/lib/settings/settings-client';
import { useEffect, useId, useState } from 'react';
import { SaveStatus, Section, useSave } from './section';

const action =
  'border-line-strong text-ink-strong hover:bg-surface-sunken focus-visible:outline-focus inline-flex h-10 items-center rounded-lg border px-4 text-sm font-medium transition-colors duration-(--duration-fast) focus-visible:outline-2 focus-visible:outline-offset-2';

/**
 * The salon's booking link, to copy, share or open, and the switch that
 * decides whether it takes bookings at all.
 */
export function BookingLinkSection({
  businessId,
  url,
  initiallyOnline,
}: {
  businessId: string;
  url: string;
  initiallyOnline: boolean;
}) {
  const [online, setOnline] = useState(initiallyOnline);
  const [copied, setCopied] = useState(false);
  const { state, run } = useSave();
  const switchId = useId();
  // Known only in the browser: read after hydration, so the server's HTML
  // and the first client render agree.
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare('share' in navigator), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // No clipboard (an insecure origin, a refused permission): the link is
      // on screen, selectable, which is the fallback.
    }
  };

  const toggle = async (next: boolean) => {
    setOnline(next);
    const saved = await run(() =>
      saveSettings(businessId, { onlineBooking: next })
    );
    if (!saved) setOnline(!next);
  };

  return (
    <Section
      title="Booking link"
      description="Where clients book you online. Put it in your bio, your website and your messages."
      aside={<SaveStatus state={state} />}
    >
      <p
        data-booking-link
        className="border-line bg-surface-sunken text-ink-strong rounded-lg border px-4 py-3 text-sm break-all select-all"
      >
        {url}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={action} onClick={copy}>
          <span aria-live="polite">{copied ? 'Copied' : 'Copy link'}</span>
        </button>
        {canShare && (
          <button
            type="button"
            className={action}
            onClick={() =>
              navigator.share({ url }).catch(() => {
                // Closing the share sheet rejects; nothing to say.
              })
            }
          >
            Share
          </button>
        )}
        <a href={url} target="_blank" rel="noreferrer" className={action}>
          Open booking page
        </a>
      </div>

      <div className="mt-6 flex items-start gap-4">
        <Switch
          id={switchId}
          checked={online}
          onCheckedChange={toggle}
          aria-describedby={`${switchId}-note`}
        />
        <div>
          <label
            htmlFor={switchId}
            className="text-ink-strong text-sm font-medium"
          >
            Take bookings online
          </label>
          <p id={`${switchId}-note`} className="text-ink-soft text-sm">
            {online
              ? 'Clients can book themselves at this link.'
              : 'The link is off. Bookings can still be made at the desk.'}
          </p>
        </div>
      </div>
    </Section>
  );
}
