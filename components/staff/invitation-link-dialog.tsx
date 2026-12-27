'use client';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import type { InvitationSent } from '@/lib/services/staff-invitations';
import { useEffect, useState } from 'react';

const WHY = {
  not_set_up:
    'The invitation is saved, but this copy of Lumina can’t send email yet.',
  failed:
    'The invitation is saved, but its email didn’t go out. You can also try again later, from Invited.',
};

/**
 * No email went out, so the link is the inviter's to pass on (#247). It is
 * shown here and nowhere else: anyone who has it can join the salon.
 */
export function InvitationLinkDialog({
  salonName,
  invitation,
  onClose,
}: {
  salonName: string;
  invitation: InvitationSent;
  onClose: () => void;
}) {
  const link = invitation.link ?? '';
  const [copied, setCopied] = useState(false);
  // Known only in the browser: read after hydration.
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare('share' in navigator), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // No clipboard (an insecure origin, a refused permission): the link is
      // on screen, selectable, which is the fallback.
    }
  };

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent data-invitation-link>
        <DialogTitle className="pr-6 text-lg">
          Not emailed: send the link yourself
        </DialogTitle>
        <DialogDescription>
          {WHY[invitation.delivery === 'failed' ? 'failed' : 'not_set_up']}
        </DialogDescription>
        <p className="border-line bg-surface-sunken text-ink-strong rounded-lg border px-4 py-3 text-sm break-all select-all">
          {link}
        </p>
        <p className="text-ink-soft text-sm">
          Anyone with this link can join {salonName} as{' '}
          <span className="break-words">{invitation.email}</span>, so send it
          only to them. It works until {invitation.until}.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={copy}>
            <span aria-live="polite">{copied ? 'Copied' : 'Copy link'}</span>
          </Button>
          {canShare && (
            <Button
              variant="outline"
              onClick={() =>
                navigator.share({ url: link }).catch(() => {
                  // Closing the share sheet rejects; nothing to say.
                })
              }
            >
              Share
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
