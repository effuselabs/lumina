'use client';

import { Button } from '@/components/ui/button';
import { toast, toastUndo } from '@/components/ui/toast';
import type { InvitationSent } from '@/lib/services/staff-invitations';
import type { RosterInvitation } from '@/lib/services/staff-roster';
import {
  InvitationRequestError,
  cancelInvitation,
  restoreInvitation,
  sendInvitationAgain,
} from '@/lib/staff/invitations-client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

const said = (error: unknown) =>
  error instanceof InvitationRequestError
    ? error.message
    : 'That didn’t work. Try again in a minute.';

/**
 * Who has been invited and hasn't joined (#247): whether their email went
 * out, sending it again, and taking it back.
 */
export function PendingInvitations({
  businessId,
  invitations,
  onSent,
}: {
  businessId: string;
  invitations: RosterInvitation[];
  onSent: (sent: InvitationSent) => void;
}) {
  const router = useRouter();
  const [sending, setSending] = useState<string | null>(null);
  /** Gone from the list as soon as it is asked for. */
  const [cancelled, setCancelled] = useState<string[]>([]);
  const waiting = invitations.filter(({ id }) => !cancelled.includes(id));

  const send = async (id: string) => {
    setSending(id);
    try {
      onSent(await sendInvitationAgain(businessId, id));
    } catch (error) {
      toast.error(said(error));
      router.refresh();
    } finally {
      setSending(null);
    }
  };

  const cancel = async ({ id, email }: RosterInvitation) => {
    const putBack = () =>
      setCancelled(ids => ids.filter(cancelledId => cancelledId !== id));
    setCancelled(ids => [...ids, id]);
    try {
      await cancelInvitation(businessId, id);
    } catch (error) {
      putBack();
      toast.error(said(error));
      return;
    }
    toastUndo({
      message: `Invitation to ${email} cancelled`,
      onUndo: async () => {
        try {
          await restoreInvitation(businessId, id);
          putBack();
        } catch (error) {
          toast.error(said(error));
        }
        router.refresh();
      },
    });
  };

  if (waiting.length === 0) return null;

  return (
    <section aria-labelledby="invited" className="mt-12">
      <h2 id="invited" className="text-ink-strong mb-3 text-lg font-semibold">
        Invited
      </h2>
      <ul className="border-line divide-line divide-y border-y">
        {waiting.map(invitation => (
          <li
            key={invitation.id}
            data-invitation={invitation.email}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3"
          >
            <div className="min-w-0">
              <p className="text-ink-strong break-all">{invitation.email}</p>
              <p className="text-ink-soft text-sm">
                {invitation.emailed
                  ? `Emailed. They have until ${invitation.until} to join.`
                  : `Not emailed. The link works until ${invitation.until}.`}
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                disabled={sending !== null}
                onClick={() => send(invitation.id)}
              >
                {invitation.emailed ? 'Send again' : 'Send'}
                <span className="sr-only"> to {invitation.email}</span>
              </Button>
              <Button variant="ghost" onClick={() => cancel(invitation)}>
                Cancel
                <span className="sr-only">
                  {' '}
                  the invitation to {invitation.email}
                </span>
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
