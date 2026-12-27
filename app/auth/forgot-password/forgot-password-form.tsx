'use client';

import { FieldError, errorProps } from '@/components/auth/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { postForm } from '@/lib/auth/post-form';
import Link from 'next/link';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

/** Asking for a link to choose a new password (#166). */
export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [problem, setProblem] = useState<string>();
  const [asking, setAsking] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const sent = useRef<HTMLHeadingElement>(null);
  useEffect(() => sent.current?.focus(), [sentTo]);

  const ask = async (event: FormEvent) => {
    event.preventDefault();
    setAsking(true);
    const failed = await postForm('/api/auth/forgot-password', { email });
    // On screen before focus arrives, so it is read out with the field.
    flushSync(() => {
      setAsking(false);
      setProblem(failed ?? undefined);
      if (!failed) setSentTo(email.trim());
    });
    if (failed) field.current?.focus();
  };

  return (
    <div className="space-y-6">
      {sentTo ? (
        <div className="text-center">
          <h1
            ref={sent}
            tabIndex={-1}
            className="text-ink-strong text-2xl font-bold outline-none"
          >
            Check your email
          </h1>
          <p className="text-ink-soft mt-2">
            If <span className="text-ink-strong break-all">{sentTo}</span> signs
            in to Lumina, a link to choose a new password is on its way. It
            works for an hour.
          </p>
          <p className="text-ink-soft mt-4 text-sm">
            Nothing after a few minutes? Look in junk, and check it’s the email
            the salon invited you with.
          </p>
        </div>
      ) : (
        <>
          <div className="text-center">
            <h1 className="text-ink-strong text-2xl font-bold">
              Forgotten your password?
            </h1>
            <p className="text-ink-soft mt-2">
              We’ll email you a link to choose a new one.
            </p>
          </div>
          <form onSubmit={ask} className="space-y-4" noValidate>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                ref={field}
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={event => setEmail(event.target.value)}
                {...errorProps('email', problem)}
              />
              <FieldError id="email">{problem}</FieldError>
            </div>
            <Button type="submit" className="w-full" disabled={asking}>
              {asking ? 'Sending…' : 'Email me a link'}
            </Button>
          </form>
        </>
      )}
      <p className="text-center text-sm">
        <Link
          href="/auth/signin"
          className="text-ink-strong font-medium underline decoration-1 underline-offset-4 hover:decoration-2"
        >
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
