'use client';

import { fieldBase, fieldTone } from '@/components/ui/field-styles';
import { saveSettings } from '@/lib/settings/settings-client';
import { cn } from '@/lib/utils';
import { useId, useState } from 'react';
import { SaveStatus, Section, useSave } from './section';

const NEVER = 'never';
const CHOICES: { value: string; label: string }[] = [
  { value: '0', label: 'Until it starts' },
  { value: '2', label: 'Up to 2 hours before' },
  { value: '12', label: 'Up to 12 hours before' },
  { value: '24', label: 'Up to 24 hours before' },
  { value: '48', label: 'Up to 2 days before' },
  { value: '72', label: 'Up to 3 days before' },
  { value: NEVER, label: 'Never, they ask us' },
];

const valueOf = (hours: number | null) =>
  hours === null ? NEVER : String(hours);

/** How late a client can move or cancel from the link in their email (#84). */
export function ChangesSection({
  businessId,
  initial,
}: {
  businessId: string;
  initial: number | null;
}) {
  const [value, setValue] = useState(valueOf(initial));
  const { state, run } = useSave();
  const id = useId();

  const choose = async (next: string) => {
    const before = value;
    setValue(next);
    const saved = await run(() =>
      saveSettings(businessId, {
        changeNoticeHours: next === NEVER ? null : Number(next),
      })
    );
    if (!saved) setValue(before);
  };

  return (
    <Section
      title="Changes and cancellations"
      description="Clients can move or cancel their own visit from the link in their email. After this, they’re asked to call you."
      aside={<SaveStatus state={state} />}
    >
      <label
        htmlFor={id}
        className="text-ink-strong mb-1.5 block text-sm font-medium"
      >
        Clients can change a visit
      </label>
      <select
        id={id}
        className={cn(fieldBase, fieldTone.default, 'h-10 max-w-xs px-3')}
        value={value}
        onChange={event => choose(event.target.value)}
      >
        {CHOICES.map(choice => (
          <option key={choice.value} value={choice.value}>
            {choice.label}
          </option>
        ))}
      </select>
    </Section>
  );
}
