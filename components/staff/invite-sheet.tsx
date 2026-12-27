'use client';

import {
  BottomSheet,
  BottomSheetContent,
  BottomSheetDescription,
  BottomSheetTitle,
} from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { InvitationSent } from '@/lib/services/staff-invitations';
import {
  InvitationRequestError,
  inviteStylist,
} from '@/lib/staff/invitations-client';
import {
  type DraftProblem,
  newStylist,
  readStylist,
} from '@/lib/staff/stylist-draft';
import { useState } from 'react';
import { LABEL, StylistFields, fieldId } from './stylist-fields';

/** Ask someone to join the salon (#247): who they are, how they're paid. */
export default function InviteSheet({
  businessId,
  currency,
  onClose,
  onInvited,
}: {
  businessId: string;
  currency: string;
  onClose: () => void;
  /** Invited: whether the email went out, and the link if it didn't. */
  onInvited: (sent: InvitationSent) => void;
}) {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [draft, setDraft] = useState(newStylist);
  const [badEmail, setBadEmail] = useState(false);
  const [problem, setProblem] = useState<DraftProblem | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFailure(null);
    setProblem(null);
    const reachable = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
    setBadEmail(!reachable);
    if (!reachable) {
      document.getElementById('invite-email')?.focus();
      return;
    }
    const read = readStylist(draft);
    if ('field' in read) {
      setProblem(read);
      document.getElementById(fieldId(read.field))?.focus();
      return;
    }
    setSending(true);
    try {
      // What isn't part of their pay is left out, not sent as nothing.
      const details = Object.fromEntries(
        Object.entries(read).filter(([, value]) => value !== null)
      );
      const sent = await inviteStylist(businessId, {
        ...details,
        email: email.trim(),
        message,
      });
      onClose();
      onInvited(sent);
    } catch (error) {
      setFailure(
        error instanceof InvitationRequestError
          ? error.message
          : 'The invitation wasn’t sent. Try again.'
      );
      setSending(false);
    }
  };

  return (
    <BottomSheet open onOpenChange={open => !open && onClose()}>
      <BottomSheetContent
        dock="right"
        onDragClose={onClose}
        aria-describedby="invite-description"
        className="bg-surface-raised shadow-lit"
      >
        <form onSubmit={submit} className="flex flex-col gap-6 pb-2" noValidate>
          <header>
            <BottomSheetTitle className="text-xl">
              Invite a stylist
            </BottomSheetTitle>
            <BottomSheetDescription id="invite-description">
              They get a link to join and choose a password. They’re on the
              calendar once they do.
            </BottomSheetDescription>
          </header>

          <div>
            <label htmlFor="invite-email" className={LABEL}>
              Email
            </label>
            <Input
              id="invite-email"
              type="email"
              value={email}
              onChange={event => setEmail(event.target.value)}
              autoComplete="off"
              error={badEmail}
              aria-describedby={
                badEmail ? 'invite-email-problem' : 'invite-email-note'
              }
            />
            {badEmail ? (
              <p
                id="invite-email-problem"
                role="alert"
                className="text-ink-error mt-1 text-sm"
              >
                Enter their email, like name@example.com.
              </p>
            ) : (
              <p id="invite-email-note" className="text-ink-soft mt-1 text-sm">
                Where the invitation goes, and what they sign in with.
              </p>
            )}
          </div>

          <StylistFields
            draft={draft}
            problem={problem}
            currency={currency}
            withRole
            onChange={change => setDraft(before => ({ ...before, ...change }))}
          />

          <div>
            <label htmlFor="invite-message" className={LABEL}>
              A note to them (optional)
            </label>
            <Textarea
              id="invite-message"
              value={message}
              onChange={event => setMessage(event.target.value)}
              maxLength={1000}
              aria-describedby="invite-message-note"
            />
            <p id="invite-message-note" className="text-ink-soft mt-1 text-sm">
              Goes with the invitation, and is there when they join.
            </p>
          </div>

          {failure && (
            <p role="alert" className="text-ink-error text-sm">
              {failure}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={sending}>
              {sending ? 'Sending…' : 'Send invitation'}
            </Button>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
          </div>
        </form>
      </BottomSheetContent>
    </BottomSheet>
  );
}
