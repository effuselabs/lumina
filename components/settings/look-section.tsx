'use client';

import { RadioGroup } from '@/components/ui/radio-group';
import { type LogoPlate, logoPlateClass } from '@/lib/branding/logo-plate';
import {
  deleteLogo,
  saveSettings,
  uploadLogo,
} from '@/lib/settings/settings-client';
import type { BookingPresetId } from '@/lib/design/tokens';
import * as RadioGroupPrimitive from '@radix-ui/react-radio-group';
import { useId, useRef } from 'react';
import { SaveStatus, Section, useSave } from './section';

export interface PresetOption {
  id: BookingPresetId;
  name: string;
  light: string;
  dark: string;
}

type Logo = { url: string; plate: LogoPlate | null } | null;

const action =
  'has-focus-visible:outline-focus has-focus-visible:outline-2 has-focus-visible:outline-offset-2 border-line-strong text-ink-strong hover:bg-surface-sunken focus-visible:outline-focus inline-flex h-10 cursor-pointer items-center rounded-lg border px-4 text-sm font-medium transition-colors duration-(--duration-fast) focus-visible:outline-2 focus-visible:outline-offset-2';

/**
 * The booking page's colour and the salon's logo (P4). Each saves as it is
 * chosen; the try-on beside it shows the result on both kinds of phone.
 */
export function LookSection({
  businessId,
  businessName,
  presets,
  preset,
  onPreset,
  logo,
  onLogo,
  onSaved,
}: {
  businessId: string;
  businessName: string;
  presets: PresetOption[];
  preset: BookingPresetId;
  onPreset: (id: BookingPresetId) => void;
  logo: Logo;
  onLogo: (logo: Logo) => void;
  /** After any change here is stored. */
  onSaved: () => void;
}) {
  const { state, run } = useSave();
  const file = useRef<HTMLInputElement>(null);
  const colourLabel = useId();
  const logoNote = useId();

  const choose = async (value: string) => {
    const option = presets.find(candidate => candidate.id === value);
    if (!option) return;
    const before = preset;
    onPreset(option.id);
    const saved = await run(() =>
      saveSettings(businessId, { preset: option.id })
    );
    if (saved) onSaved();
    else onPreset(before);
  };

  const upload = async (chosen: File | undefined) => {
    if (!chosen) return;
    if (await run(async () => onLogo(await uploadLogo(businessId, chosen)))) {
      onSaved();
    }
    if (file.current) file.current.value = '';
  };

  const remove = async () => {
    const before = logo;
    onLogo(null);
    const saved = await run(() => deleteLogo(businessId));
    if (saved) onSaved();
    else onLogo(before);
  };

  return (
    <Section
      title="Your booking page"
      description="A colour for the band across the top, and your logo on it. Every word on the page stays in plain ink, so it reads in any colour."
      aside={<SaveStatus state={state} />}
    >
      <h3 id={colourLabel} className="text-ink-strong mb-3 text-sm font-medium">
        Colour
      </h3>
      <RadioGroup
        aria-labelledby={colourLabel}
        value={preset}
        onValueChange={choose}
        className="grid-cols-4 gap-x-3 gap-y-4 sm:grid-cols-8 lg:grid-cols-4 xl:grid-cols-8"
      >
        {presets.map(option => (
          <RadioGroupPrimitive.Item
            key={option.id}
            value={option.id}
            data-preset={option.id}
            className="group focus-visible:outline-focus flex flex-col items-center gap-1.5 rounded-lg p-1 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {/* The band as each theme draws it: light above, dark below. */}
            <span
              aria-hidden="true"
              className="ring-offset-canvas group-data-[state=checked]:ring-ink-strong flex h-10 w-full flex-col overflow-hidden rounded-md ring-offset-2 group-data-[state=checked]:ring-2"
            >
              <span className="flex-1" style={{ background: option.light }} />
              <span className="flex-1" style={{ background: option.dark }} />
            </span>
            <span className="text-ink-soft group-data-[state=checked]:text-ink-strong text-xs group-data-[state=checked]:font-semibold">
              {option.name}
            </span>
          </RadioGroupPrimitive.Item>
        ))}
      </RadioGroup>

      <h3 className="text-ink-strong mt-8 mb-3 text-sm font-medium">Logo</h3>
      <div className="flex flex-wrap items-center gap-4">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logo.url}
            alt={`${businessName} logo`}
            className={`${logoPlateClass(logo.plate)} border-line size-16 rounded-xl border object-contain p-1.5`}
          />
        ) : (
          <span
            aria-hidden="true"
            className="border-line-strong size-16 rounded-xl border border-dashed"
          />
        )}
        <div className="flex flex-wrap gap-2">
          <label className={action}>
            {logo ? 'Replace logo' : 'Upload a logo'}
            <input
              ref={file}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              aria-describedby={logoNote}
              onChange={event => upload(event.target.files?.[0])}
            />
          </label>
          {logo && (
            <button type="button" className={action} onClick={remove}>
              Remove
            </button>
          )}
        </div>
      </div>
      <p id={logoNote} className="text-ink-soft mt-3 max-w-prose text-sm">
        PNG, JPG or WebP, up to 5 MB. Lumina redraws it at up to 512 pixels and
        keeps nothing else from the file.
        {logo?.plate === 'light' &&
          ' Its dark marks sit on a light plate, so they show on dark phones too.'}
        {logo?.plate === 'dark' &&
          ' Its light marks sit on a dark plate, so they show on light phones too.'}
      </p>
    </Section>
  );
}
