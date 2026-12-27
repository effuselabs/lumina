'use client';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import {
  type ClientCard,
  ClientRequestError,
  deleteClient,
  downloadClient,
} from '@/lib/clients/clients-client';
import { fileDay, saveFile } from '@/lib/download';
import { useState } from 'react';

/**
 * What a client may ask of the salon (#71): to have what it knows about them,
 * and to have it deleted.
 */
export function ClientRecords({
  businessId,
  card,
  canDelete,
  onDeleted,
}: {
  businessId: string;
  card: ClientCard;
  canDelete: boolean;
  onDeleted: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const name = `${card.firstName} ${card.lastName}`.trim();

  const attempt = async (work: () => Promise<void>) => {
    setBusy(true);
    setFailure(null);
    try {
      await work();
    } catch (error) {
      setFailure(
        error instanceof ClientRequestError
          ? error.userMessage
          : 'That didn’t work. Try again in a moment.'
      );
    } finally {
      setBusy(false);
    }
  };

  const download = () =>
    attempt(async () =>
      saveFile(
        await downloadClient(businessId, card.id),
        `${name.replace(/[^\p{L}\p{N}]+/gu, '-')}-${fileDay()}.zip`
      )
    );
  const remove = () =>
    attempt(async () => {
      await deleteClient(businessId, card.id);
      toast.success(`${name} is deleted`);
      onDeleted();
    });

  return (
    <section aria-labelledby="client-records">
      <h3
        id="client-records"
        className="text-ink-strong mb-1 text-sm font-semibold"
      >
        Their records
      </h3>
      <p className="text-ink-soft text-sm">
        A client can ask for a copy of what you have on them, or for it to be
        deleted.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={busy} onClick={download}>
          Download a copy
        </Button>
        {canDelete && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" size="sm" disabled={busy}>
                Delete them
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete {name}?</AlertDialogTitle>
                <AlertDialogDescription>
                  Their contact details, notes and allergies go, and their name
                  comes off past visits. The visits and sales themselves stay
                  for your books. This can’t be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep them</AlertDialogCancel>
                <AlertDialogAction onClick={remove}>
                  Delete {card.firstName}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
      {failure && (
        <p role="alert" className="text-ink-error mt-2 text-sm">
          {failure}
        </p>
      )}
    </section>
  );
}
