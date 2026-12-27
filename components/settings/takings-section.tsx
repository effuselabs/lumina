'use client';

import { Switch } from '@/components/ui/switch';
import { saveSettings } from '@/lib/settings/settings-client';
import { useId, useState } from 'react';
import { SaveStatus, Section, useSave } from './section';

/**
 * Whether stylists see the salon's takings on My day (P8, #161). Off until
 * the owner turns it on; the server never sends the figure otherwise.
 */
export function TakingsSection({
  businessId,
  initiallyShown,
}: {
  businessId: string;
  initiallyShown: boolean;
}) {
  const [shown, setShown] = useState(initiallyShown);
  const { state, run } = useSave();
  const id = useId();

  const toggle = async (next: boolean) => {
    setShown(next);
    const saved = await run(() =>
      saveSettings(businessId, { showTakingsToStaff: next })
    );
    if (!saved) setShown(!next);
  };

  return (
    <Section title="Stylists" aside={<SaveStatus state={state} />}>
      <div className="flex items-start gap-4">
        <Switch
          id={id}
          checked={shown}
          onCheckedChange={toggle}
          aria-describedby={`${id}-note`}
        />
        <div>
          <label htmlFor={id} className="text-ink-strong text-sm font-medium">
            Show stylists the day’s takings
          </label>
          <p id={`${id}-note`} className="text-ink-soft max-w-prose text-sm">
            The day’s sales less refunds, before tax and tips, on each stylist’s
            My day. Only you can change this.
          </p>
        </div>
      </div>
    </Section>
  );
}
