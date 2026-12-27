'use client';

import { FieldError, errorProps } from '@/components/auth/form-field';
import { PasswordInput } from '@/components/auth/password-input';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Label } from '@/components/ui/label';
import { postForm } from '@/lib/auth/post-form';
import Link from 'next/link';
import { type FormEvent, useEffect, useRef, useState } from 'react';

/** Choosing a new password, from the link in the email (#166). */
export function ResetPasswordForm() {
  const [password, setPassword] = useState('');
  const [changed, setChanged] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [saving, setSaving] = useState(false);
  const done = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (changed) done.current?.focus();
  }, [changed]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    // After the `#`, which the browser never sends anywhere, so the token is
    // in no request log.
    const token = new URLSearchParams(window.location.hash.slice(1)).get(
      'token'
    );
    const failed = token
      ? await postForm('/api/auth/reset-password', { token, password })
      : 'This link is missing part of its address. Open it again from the email, or ask for a new one.';
    setSaving(false);
    setProblem(failed ?? undefined);
    setChanged(!failed);
  };

  if (changed) {
    return (
      <div className="text-center">
        <h1
          ref={done}
          tabIndex={-1}
          className="text-ink-strong text-2xl font-bold outline-none"
        >
          Your password is changed
        </h1>
        <p className="text-ink-soft mt-2">
          Anywhere you were signed in with the old one is signed out.
        </p>
        <a
          href="/auth/signin"
          className={buttonVariants({ className: 'mt-6 w-full' })}
        >
          Sign in
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-ink-strong text-center text-2xl font-bold">
        Choose a new password
      </h1>
      <form onSubmit={save} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="password">New password</Label>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="new-password"
            value={password}
            onChange={event => setPassword(event.target.value)}
            required
            minLength={8}
            maxLength={200}
            {...errorProps('password', problem)}
            aria-describedby={
              problem ? 'password-note password-error' : 'password-note'
            }
          />
          <p id="password-note" className="text-ink-soft text-sm">
            At least 8 characters.
          </p>
          <div role="alert">
            <FieldError id="password">{problem}</FieldError>
          </div>
        </div>
        <Button type="submit" className="w-full" disabled={saving}>
          {saving ? 'Saving…' : 'Save password'}
        </Button>
      </form>
      <p className="text-center text-sm">
        <Link
          href="/auth/forgot-password"
          className="text-ink-strong font-medium underline decoration-1 underline-offset-4 hover:decoration-2"
        >
          Ask for a new link
        </Link>
      </p>
    </div>
  );
}
