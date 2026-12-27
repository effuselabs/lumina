'use client';

import { Textarea } from '@/components/ui/textarea';
import type { PolicyField } from '@/lib/services/business-settings';
import { saveSettings } from '@/lib/settings/settings-client';
import { useId, useRef, useState } from 'react';
import { SaveStatus, Section, useSave } from './section';

/** In the order the booking page and the emails give them. */
const TEXTS: { field: PolicyField; label: string; example: string }[] = [
  {
    field: 'cancellationPolicy',
    label: 'Cancellations',
    example: 'How much notice you need, and what happens with less.',
  },
  {
    field: 'noShowPolicy',
    label: 'Missed appointments',
    example: 'What happens when someone doesn’t come in.',
  },
  {
    field: 'preparationInstructions',
    label: 'Before you come in',
    example: 'Arriving with dry hair, where to park, which door to use.',
  },
];

/**
 * The salon's own words for its clients (#254). Lumina never states a policy
 * for a salon, so an empty one is simply not there. Each saves as you leave
 * it, like the rest of Settings.
 */
export function PoliciesSection({
  businessId,
  initial,
}: {
  businessId: string;
  initial: Record<PolicyField, string>;
}) {
  const [texts, setTexts] = useState(initial);
  const saved = useRef(initial);
  const { state, run } = useSave();
  const id = useId();

  const save = async (field: PolicyField) => {
    const text = texts[field].trim();
    if (text === saved.current[field]) return;
    if (await run(() => saveSettings(businessId, { [field]: text }))) {
      saved.current = { ...saved.current, [field]: text };
    }
  };

  return (
    <Section
      title="What clients should know"
      description="In your own words, on your booking page and in every confirmation. Leave one empty and it isn’t mentioned."
      aside={<SaveStatus state={state} />}
    >
      <div className="max-w-prose space-y-5">
        {TEXTS.map(({ field, label, example }) => (
          <div key={field}>
            <label
              htmlFor={`${id}-${field}`}
              className="text-ink-strong mb-1 block text-sm font-medium"
            >
              {label}
            </label>
            <p
              id={`${id}-${field}-note`}
              className="text-ink-soft mb-1.5 text-sm"
            >
              {example}
            </p>
            <Textarea
              id={`${id}-${field}`}
              rows={3}
              maxLength={2000}
              value={texts[field]}
              aria-describedby={`${id}-${field}-note`}
              onChange={event =>
                setTexts(now => ({ ...now, [field]: event.target.value }))
              }
              onBlur={() => save(field)}
            />
          </div>
        ))}
      </div>
    </Section>
  );
}
