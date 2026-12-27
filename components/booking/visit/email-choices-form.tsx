'use client';

import type { EmailChoices } from '@/lib/services/email-choices';
import { useState } from 'react';

const CHOICES: { key: keyof EmailChoices; label: string; note: string }[] = [
  {
    key: 'reminders',
    label: 'Reminders',
    note: 'The day before a visit.',
  },
  {
    key: 'offers',
    label: 'News and offers',
    note: 'Only if you say yes here or at the salon.',
  },
];

const FAILED = 'That didn’t save. Check your connection and try again.';

async function save(signed: string, patch: Partial<EmailChoices>) {
  const response = await fetch(`/api/public/emails/${signed}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error?.userMessage ?? FAILED);
  return body as EmailChoices;
}

/** Which emails a client gets from this salon (#282). Saved as it is ticked. */
export function EmailChoicesForm({
  signed,
  salonName,
  address,
  initial,
}: {
  signed: string;
  salonName: string;
  address: string | null;
  initial: EmailChoices;
}) {
  const [chosen, setChosen] = useState(initial);
  const [said, setSaid] = useState<{ text: string; failed: boolean } | null>(
    null
  );

  const choose = async (key: keyof EmailChoices, value: boolean) => {
    setChosen(now => ({ ...now, [key]: value }));
    setSaid({ text: 'Saving…', failed: false });
    try {
      setChosen(await save(signed, { [key]: value }));
      setSaid({ text: 'Saved', failed: false });
    } catch (error) {
      setChosen(now => ({ ...now, [key]: !value }));
      setSaid({
        text:
          error instanceof Error && !(error instanceof TypeError)
            ? error.message
            : FAILED,
        failed: true,
      });
    }
  };

  return (
    <section aria-labelledby="email-choices" className="max-w-md">
      <div className="flex items-baseline justify-between gap-4">
        <h2
          id="email-choices"
          className="text-ink-strong text-xl font-semibold tracking-tight"
        >
          Your emails from {salonName}
        </h2>
        <p
          role="status"
          className={`text-sm ${said?.failed ? 'text-ink-strong font-medium' : 'text-ink-muted'}`}
        >
          {said?.text}
        </p>
      </div>
      {address && <p className="text-ink-soft mt-1 text-sm">To {address}</p>}

      <ul className="border-line divide-line mt-6 divide-y border-y">
        {CHOICES.map(({ key, label, note }) => (
          <li key={key}>
            <label className="flex min-h-11 cursor-pointer items-start gap-3 py-4">
              <input
                type="checkbox"
                checked={chosen[key]}
                onChange={event => choose(key, event.target.checked)}
                className="accent-ink-strong focus-visible:outline-focus mt-0.5 size-5 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2"
              />
              <span>
                <span className="text-ink-strong block font-medium">
                  {label}
                </span>
                <span className="text-ink-soft block text-sm">{note}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>

      <p className="text-ink-soft mt-4 text-sm">
        You’ll still get an email when a visit is booked, moved or cancelled.
      </p>
    </section>
  );
}
