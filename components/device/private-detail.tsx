'use client';

import { type ReactNode, useEffect, useState } from 'react';
import { usePrivacy } from './use-privacy';

/** How long a tapped number stays shown on a shared device. */
const SHOWN_FOR_MS = 30_000;

/**
 * A client's phone number or email (P6, #163). In full as a link everywhere
 * but a shared device, where it shows masked ("•••• 4567") until tapped, and
 * masks itself again half a minute later.
 */
export function PrivateDetail({
  kind,
  value,
  icon,
  className,
}: {
  kind: 'phone' | 'email';
  value: string;
  icon?: ReactNode;
  className?: string;
}) {
  const privacy = usePrivacy();
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (!shown) return;
    const timer = window.setTimeout(() => setShown(false), SHOWN_FOR_MS);
    return () => window.clearTimeout(timer);
  }, [shown]);

  if (privacy.shared && !shown) {
    return (
      <button
        type="button"
        className={className}
        onClick={() => setShown(true)}
        data-private={kind}
      >
        {icon}
        {/* Spoken, not an aria-label: the name has to contain the words shown. */}
        <span className="sr-only">
          Show {kind === 'phone' ? 'phone number' : 'email'},{' '}
        </span>
        {kind === 'phone' ? privacy.phone(value) : privacy.email(value)}
      </button>
    );
  }

  return (
    <a
      href={
        kind === 'phone'
          ? `tel:${value.replace(/[^\d+]/g, '')}`
          : `mailto:${value}`
      }
      className={className}
    >
      {icon}
      {value}
    </a>
  );
}
