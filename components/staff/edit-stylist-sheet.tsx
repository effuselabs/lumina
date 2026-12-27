'use client';

import {
  BottomSheet,
  BottomSheetContent,
  BottomSheetDescription,
  BottomSheetTitle,
} from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  InvitationRequestError,
  saveStylist,
} from '@/lib/staff/invitations-client';
import {
  type DraftProblem,
  draftOf,
  readStylist,
} from '@/lib/staff/stylist-draft';
import { useState } from 'react';
import type { StaffRow } from './staff-view';
import { StylistFields, fieldId } from './stylist-fields';

/** A stylist's name, title, role and pay, and the way back onto the calendar. */
export default function EditStylistSheet({
  businessId,
  currency,
  canChangeRole,
  stylist,
  onClose,
  onSaved,
}: {
  businessId: string;
  currency: string;
  /** Whether the person saving may make someone a manager: owners only. */
  canChangeRole: boolean;
  stylist: NonNullable<StaffRow['details']>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState(() => draftOf(stylist));
  const [active, setActive] = useState(stylist.isActive);
  const [problem, setProblem] = useState<DraftProblem | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // An owner stays an owner; the form has no way to say otherwise.
  const withRole = canChangeRole && stylist.role !== 'OWNER';

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFailure(null);
    setProblem(null);
    const read = readStylist(draft);
    if ('field' in read) {
      setProblem(read);
      document.getElementById(fieldId(read.field))?.focus();
      return;
    }
    const { role, ...details } = read;
    setSaving(true);
    try {
      await saveStylist(businessId, stylist.id, {
        ...details,
        ...(withRole ? { role } : {}),
        isActive: active,
      });
      onSaved();
    } catch (error) {
      setFailure(
        error instanceof InvitationRequestError
          ? error.message
          : 'Those details weren’t saved. Try again.'
      );
      setSaving(false);
    }
  };

  return (
    <BottomSheet open onOpenChange={open => !open && onClose()}>
      <BottomSheetContent
        dock="right"
        onDragClose={onClose}
        aria-describedby="edit-stylist-description"
        className="bg-surface-raised shadow-lit"
      >
        <form onSubmit={submit} className="flex flex-col gap-6 pb-2" noValidate>
          <header>
            <BottomSheetTitle className="text-xl">
              Edit {stylist.displayName}’s details
            </BottomSheetTitle>
            <BottomSheetDescription id="edit-stylist-description">
              Clients see the name and title. Pay is for owners and managers.
            </BottomSheetDescription>
          </header>

          {!stylist.isActive && (
            <div className="flex items-start gap-3">
              <Checkbox
                id="stylist-active"
                checked={active}
                onCheckedChange={value => setActive(value === true)}
                aria-describedby="stylist-active-note"
              />
              <div>
                <label
                  htmlFor="stylist-active"
                  className="text-ink-strong text-sm font-medium"
                >
                  Back on the calendar
                </label>
                <p id="stylist-active-note" className="text-ink-soft text-sm">
                  Clients can book them again in their working hours.
                </p>
              </div>
            </div>
          )}

          <StylistFields
            draft={draft}
            problem={problem}
            currency={currency}
            withRole={withRole}
            onChange={change => setDraft(before => ({ ...before, ...change }))}
          />

          {failure && (
            <p role="alert" className="text-ink-error text-sm">
              {failure}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save details'}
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
