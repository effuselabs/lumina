'use client';

import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { PasswordInput } from '@/components/auth/password-input';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { InvitationOffer } from '@/lib/services/staff-invitations';
import {
  InvitationRequestError,
  joinSalon,
  readInvitation,
} from '@/lib/staff/invitations-client';
import Link from 'next/link';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';

type Stage =
  | { at: 'reading' }
  | { at: 'closed'; why: string }
  | { at: 'open'; token: string; offer: InvitationOffer }
  | { at: 'joined'; offer: InvitationOffer };

const said = (error: unknown) =>
  error instanceof InvitationRequestError
    ? error.message
    : 'That didn’t work. Try again in a minute.';

/**
 * A stylist taking up an invitation (#247): who asked them, what they were
 * offered, and a password to join with.
 */
export function StaffInviteForm() {
  const [stage, setStage] = useState<Stage>({ at: 'reading' });

  useEffect(() => {
    // After the `#`, which the browser never sends anywhere, so the token is
    // in no request log.
    const token = new URLSearchParams(window.location.hash.slice(1)).get(
      'token'
    );
    if (!token) {
      setStage({
        at: 'closed',
        why: 'This link is missing part of its address. Open it again from the invitation, or ask the salon to send you a new one.',
      });
      return;
    }
    readInvitation(token).then(
      offer => setStage({ at: 'open', token, offer }),
      error => setStage({ at: 'closed', why: said(error) })
    );
  }, []);

  switch (stage.at) {
    case 'reading':
      return (
        <Notice title="Your invitation">
          <p role="status">Opening it…</p>
        </Notice>
      );
    case 'closed':
      return (
        <Notice title="This invitation can’t be used">
          <p role="alert">{stage.why}</p>
        </Notice>
      );
    case 'joined':
      return (
        <Notice title={`You’ve joined ${stage.offer.salonName}`}>
          <p role="status">
            Sign in with{' '}
            <span className="text-ink-strong break-all">
              {stage.offer.email}
            </span>{' '}
            and your password to see your day.
          </p>
          <Link
            href="/auth/signin"
            className={buttonVariants({ className: 'mt-6 w-full' })}
          >
            Sign in
          </Link>
        </Notice>
      );
    case 'open':
      return (
        <JoinForm
          token={stage.token}
          offer={stage.offer}
          onJoined={() => setStage({ at: 'joined', offer: stage.offer })}
        />
      );
  }
}

function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="text-ink-soft text-center">
      <h1 className="text-ink-strong mb-2 text-2xl font-bold">{title}</h1>
      {children}
    </div>
  );
}

function JoinForm({
  token,
  offer,
  onJoined,
}: {
  token: string;
  offer: InvitationOffer;
  onJoined: () => void;
}) {
  const [name, setName] = useState(offer.displayName);
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  const join = async (event: FormEvent) => {
    event.preventDefault();
    setJoining(true);
    setProblem(null);
    try {
      await joinSalon(
        offer.hasAccount ? { token, password } : { token, password, name }
      );
      onJoined();
    } catch (error) {
      setProblem(said(error));
      setJoining(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h1 className="text-ink-strong text-2xl font-bold">
          Join {offer.salonName}
        </h1>
        <p className="text-ink-soft mt-2">
          {offer.inviterName ?? offer.salonName} has invited you to the team.
        </p>
      </div>

      {offer.message && (
        <blockquote className="border-line-strong text-ink border-l-2 pl-4 whitespace-pre-line">
          {offer.message}
        </blockquote>
      )}

      <dl className="border-line divide-line divide-y border-y text-sm">
        {offer.title && <Term name="Job title">{offer.title}</Term>}
        <Term name="Pay">{offer.pay}</Term>
        <Term name="You sign in with">{offer.email}</Term>
      </dl>

      <form onSubmit={join} className="space-y-4">
        {/* For password managers, which save a password against a username. */}
        <input
          type="email"
          name="email"
          autoComplete="username"
          value={offer.email}
          readOnly
          hidden
        />
        {!offer.hasAccount && (
          <div className="space-y-2">
            <Label htmlFor="name">Your full name</Label>
            <Input
              id="name"
              name="name"
              autoComplete="name"
              value={name}
              onChange={event => setName(event.target.value)}
              required
              maxLength={100}
            />
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor="password">
            {offer.hasAccount ? 'Your Lumina password' : 'Choose a password'}
          </Label>
          <PasswordInput
            id="password"
            name="password"
            autoComplete={
              offer.hasAccount ? 'current-password' : 'new-password'
            }
            value={password}
            onChange={event => setPassword(event.target.value)}
            required
            minLength={offer.hasAccount ? undefined : 8}
            maxLength={200}
            aria-describedby="password-note"
          />
          <p id="password-note" className="text-ink-soft text-sm">
            {offer.hasAccount
              ? 'You already have an account with this email, so join with its password.'
              : 'At least 8 characters.'}
          </p>
        </div>

        {problem && (
          <p role="alert" className="text-ink-error text-sm">
            {problem}
          </p>
        )}

        <Button type="submit" className="w-full" disabled={joining}>
          {joining ? 'Joining…' : `Join ${offer.salonName}`}
        </Button>
      </form>

      <p className="text-ink-muted text-center text-sm">
        This invitation works until {offer.until}.
      </p>
    </div>
  );
}

function Term({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2.5">
      <dt className="text-ink-soft shrink-0">{name}</dt>
      <dd className="text-ink-strong text-right break-words">{children}</dd>
    </div>
  );
}
