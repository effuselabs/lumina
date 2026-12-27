'use client';

import {
  BottomSheet,
  BottomSheetContent,
  BottomSheetDescription,
  BottomSheetTitle,
} from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import {
  InvitationRequestError,
  addStylist,
} from '@/lib/staff/invitations-client';
import { useState } from 'react';

const LABEL = 'text-ink mb-1 block text-sm font-medium';

/**
 * A stylist with a name alone (#276): on the calendar at once, on the salon's
 * hours, with no account and nothing to accept.
 */
export default function AddStylistSheet({
  businessId,
  onClose,
  onAdded,
}: {
  businessId: string;
  onClose: () => void;
  onAdded: (stylist: { id: string; name: string }) => void;
}) {
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [everyService, setEveryService] = useState(true);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const refuse = (message: string) => {
    setProblem(message);
    document.getElementById('new-stylist-name')?.focus();
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return refuse('Enter a name.');
    setSaving(true);
    setProblem(null);
    try {
      const { id } = await addStylist(businessId, {
        displayName: name,
        title,
        everyService,
      });
      onAdded({ id, name: name.trim() });
    } catch (error) {
      refuse(
        error instanceof InvitationRequestError
          ? error.message
          : 'That didn’t save. Try again.'
      );
      setSaving(false);
    }
  };

  return (
    <BottomSheet open onOpenChange={open => !open && onClose()}>
      <BottomSheetContent
        dock="right"
        onDragClose={onClose}
        aria-describedby="add-stylist-description"
        className="bg-surface-raised shadow-lit"
      >
        <form onSubmit={submit} className="flex flex-col gap-6 pb-2" noValidate>
          <header>
            <BottomSheetTitle className="text-xl">
              Add a stylist
            </BottomSheetTitle>
            <BottomSheetDescription id="add-stylist-description">
              They go on the calendar with the salon’s opening hours, which you
              can change. They don’t need an account. You can invite them to
              sign in later.
            </BottomSheetDescription>
          </header>

          <div>
            <label htmlFor="new-stylist-name" className={LABEL}>
              Name
            </label>
            <Input
              id="new-stylist-name"
              value={name}
              onChange={event => setName(event.target.value)}
              error={problem !== null}
              aria-describedby={problem ? 'new-stylist-problem' : undefined}
              autoComplete="off"
              maxLength={100}
            />
          </div>
          <div>
            <label htmlFor="new-stylist-title" className={LABEL}>
              Title (optional)
            </label>
            <Input
              id="new-stylist-title"
              value={title}
              onChange={event => setTitle(event.target.value)}
              autoComplete="off"
              maxLength={100}
            />
          </div>
          <div className="flex items-start gap-3">
            <Checkbox
              id="new-stylist-services"
              checked={everyService}
              onCheckedChange={value => setEveryService(value === true)}
              aria-describedby="new-stylist-services-note"
            />
            <div>
              <label
                htmlFor="new-stylist-services"
                className="text-ink-strong text-sm font-medium"
              >
                Does every service on the menu
              </label>
              <p
                id="new-stylist-services-note"
                className="text-ink-soft text-sm"
              >
                If not, choose who does each one under Services.
              </p>
            </div>
          </div>

          {problem && (
            <p
              id="new-stylist-problem"
              role="alert"
              className="text-ink-error text-sm"
            >
              {problem}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={saving}>
              {saving ? 'Adding…' : 'Add stylist'}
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
