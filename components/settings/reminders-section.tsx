'use client';

import { Switch } from '@/components/ui/switch';
import { saveSettings } from '@/lib/settings/settings-client';
import { useId, useState } from 'react';
import { SaveStatus, Section, useSave } from './section';

/** Whether clients are emailed the day before a visit (#195). */
export function RemindersSection({
  businessId,
  initiallyOn,
}: {
  businessId: string;
  initiallyOn: boolean;
}) {
  const [on, setOn] = useState(initiallyOn);
  const { state, run } = useSave();
  const id = useId();

  const toggle = async (next: boolean) => {
    setOn(next);
    const saved = await run(() =>
      saveSettings(businessId, { sendReminderEmail: next })
    );
    if (!saved) setOn(!next);
  };

  return (
    <Section title="Reminders" aside={<SaveStatus state={state} />}>
      <div className="flex items-start gap-4">
        <Switch
          id={id}
          checked={on}
          onCheckedChange={toggle}
          aria-describedby={`${id}-note`}
        />
        <div>
          <label htmlFor={id} className="text-ink-strong text-sm font-medium">
            Email clients the day before
          </label>
          <p id={`${id}-note`} className="text-ink-soft max-w-prose text-sm">
            Sent between 8 AM and 9 PM, to anyone who booked more than a day
            ahead. Clients can turn their own off.
          </p>
        </div>
      </div>
    </Section>
  );
}
