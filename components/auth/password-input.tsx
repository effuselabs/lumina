'use client';

import { Input } from '@/components/ui/input';
import { Eye, EyeOff } from 'lucide-react';
import { type ComponentProps, useState } from 'react';

/** A password field with a button, big enough for a thumb, that shows it. */
export function PasswordInput({
  id,
  ...props
}: Omit<ComponentProps<typeof Input>, 'type' | 'className'> & {
  /** Required: its label points here. */
  id: string;
}) {
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <div className="relative">
      <Input
        id={id}
        {...props}
        type={shown ? 'text' : 'password'}
        className="pr-11"
      />
      <button
        type="button"
        onClick={() => setShown(!shown)}
        disabled={props.disabled}
        aria-label={shown ? 'Hide password' : 'Show password'}
        className="text-ink-muted hover:text-ink-strong focus-visible:outline-focus absolute top-1/2 -right-0.5 flex size-11 -translate-y-1/2 items-center justify-center rounded-md focus-visible:outline-2 focus-visible:-outline-offset-4"
      >
        <Icon size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
