'use client';

import { useDevicePreferences } from '@/components/device/device-context';
import { Switch } from '@/components/ui/switch';
import {
  GLASS_COOKIE,
  MOTION_COOKIE,
  SHARED_DEVICE_COOKIE,
  deviceCookie,
} from '@/lib/device/shared-device';
import { useRouter } from 'next/navigation';
import { useId } from 'react';
import { Section } from './section';

/**
 * This device's own settings (#163), kept on the device, not the salon:
 * whether it is shared, its glass, its motion. A change reloads the page's
 * data, since the server reads them to decide what to send.
 */
export function DeviceSection() {
  const preferences = useDevicePreferences();
  const router = useRouter();

  const set = (name: string, value: string | null) => {
    document.cookie = deviceCookie(name, value);
    router.refresh();
  };

  return (
    <Section
      title="This device"
      description="Only this browser on this device. Everyone else’s stays as it is."
    >
      <div className="space-y-5">
        <Toggle
          label="Shared device"
          note="For the front desk: clients by first name and initial, phone numbers masked until tapped, no sales figures, a privacy screen after 2 minutes and sign-out after 30."
          checked={preferences.shared}
          onChange={on => set(SHARED_DEVICE_COOKIE, on ? '1' : null)}
        />
        <Toggle
          label="Glass effects"
          note="The see-through header. Off by default on a shared device, and on older tablets that draw it slowly."
          checked={preferences.glass}
          onChange={on => set(GLASS_COOKIE, on ? 'on' : 'off')}
        />
        <Toggle
          label="Reduce motion"
          note="Stops the interface’s own animation here, as the system setting does."
          checked={preferences.reduceMotion}
          onChange={on => set(MOTION_COOKIE, on ? 'reduce' : null)}
        />
      </div>
    </Section>
  );
}

function Toggle({
  label,
  note,
  checked,
  onChange,
}: {
  label: string;
  note: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-start gap-4">
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        aria-describedby={`${id}-note`}
      />
      <div>
        <label htmlFor={id} className="text-ink-strong text-sm font-medium">
          {label}
        </label>
        <p id={`${id}-note`} className="text-ink-soft max-w-prose text-sm">
          {note}
        </p>
      </div>
    </div>
  );
}
