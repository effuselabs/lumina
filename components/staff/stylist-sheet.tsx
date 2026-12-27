'use client';

import { DAY_KEYS, WeekRows, weekBody } from '@/components/schedule/week-rows';
import { SaveStatus, useSave } from '@/components/settings/section';
import {
  BottomSheet,
  BottomSheetContent,
  BottomSheetDescription,
  BottomSheetTitle,
} from '@/components/ui/bottom-sheet';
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
  InvitationRequestError,
  removeStylist,
} from '@/lib/staff/invitations-client';
import { saveStylistHours } from '@/lib/settings/settings-client';
import type { EditableDay } from '@/lib/staff/week-summary';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { StaffRow } from './staff-view';

const HEADING = 'text-ink-strong text-sm font-semibold';

/**
 * One stylist, opened from the Staff list (#164): their own week to change
 * (#232), what they do, and how they're paid. Loaded only when a stylist is
 * first opened.
 */
export default function StylistSheet({
  businessId,
  stylist,
  onClose,
  onEditDetails,
}: {
  businessId: string;
  stylist: StaffRow | null;
  onClose: () => void;
  onEditDetails: (stylist: StaffRow) => void;
}) {
  return (
    <BottomSheet
      open={stylist !== null}
      onOpenChange={open => !open && onClose()}
    >
      {stylist && (
        <BottomSheetContent
          dock="right"
          onDragClose={onClose}
          aria-describedby="stylist-sheet-description"
          className="bg-surface-raised shadow-lit"
          data-stylist-sheet
        >
          <SheetBody
            // A fresh form for each stylist opened.
            key={stylist.id}
            businessId={businessId}
            stylist={stylist}
            onEditDetails={onEditDetails}
            onRemoved={onClose}
          />
        </BottomSheetContent>
      )}
    </BottomSheet>
  );
}

function SheetBody({
  businessId,
  stylist,
  onEditDetails,
  onRemoved,
}: {
  businessId: string;
  stylist: StaffRow;
  onEditDetails: (stylist: StaffRow) => void;
  onRemoved: () => void;
}) {
  return (
    <div className="flex flex-col gap-8 pb-2">
      <header>
        <BottomSheetTitle className="text-xl">{stylist.name}</BottomSheetTitle>
        <BottomSheetDescription id="stylist-sheet-description">
          {[stylist.title, stylist.active ? null : 'No longer active']
            .filter(Boolean)
            .join('. ') || 'Stylist'}
        </BottomSheetDescription>
        {stylist.email && (
          <a
            href={`mailto:${stylist.email}`}
            className="text-ink-strong mt-1 inline-block text-sm break-all underline-offset-4 hover:underline"
          >
            {stylist.email}
          </a>
        )}
      </header>

      {stylist.week && (
        <HoursForm
          businessId={businessId}
          staffId={stylist.id}
          initial={stylist.week}
        />
      )}

      <section aria-labelledby="stylist-services">
        <h3 id="stylist-services" className={`${HEADING} mb-1`}>
          Services
        </h3>
        {stylist.services.length > 0 ? (
          <p className="text-ink text-sm">{stylist.services.join(', ')}</p>
        ) : (
          <p className="text-ink-soft text-sm">
            None yet, so clients can’t book them.
          </p>
        )}
      </section>

      {stylist.pay && (
        <section aria-labelledby="stylist-pay">
          <h3 id="stylist-pay" className={`${HEADING} mb-1`}>
            Pay
          </h3>
          <p className="text-ink text-sm">{stylist.pay}</p>
        </section>
      )}

      {stylist.details && (
        <div>
          <Button variant="outline" onClick={() => onEditDetails(stylist)}>
            Edit details and pay
          </Button>
        </div>
      )}

      {stylist.leaving && (
        <LeaveTeam
          businessId={businessId}
          stylist={stylist}
          upcoming={stylist.leaving.upcoming}
          onRemoved={onRemoved}
        />
      )}
    </div>
  );
}

/** Taking someone off the team: what it does, then the question. */
function LeaveTeam({
  businessId,
  stylist,
  upcoming,
  onRemoved,
}: {
  businessId: string;
  stylist: StaffRow;
  upcoming: number;
  onRemoved: () => void;
}) {
  const router = useRouter();
  const [removing, setRemoving] = useState(false);

  const remove = async () => {
    setRemoving(true);
    try {
      await removeStylist(businessId, stylist.id);
      toast.success(`${stylist.name} is off the team`);
      onRemoved();
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof InvitationRequestError
          ? error.message
          : 'That didn’t work. Try again in a minute.'
      );
      setRemoving(false);
    }
  };

  return (
    <section aria-labelledby="stylist-leaving">
      <h3 id="stylist-leaving" className={`${HEADING} mb-1`}>
        Leaving the salon
      </h3>
      <p className="text-ink-soft mb-3 text-sm">
        Ends their access at once. Their past visits stay.
      </p>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="outline" disabled={removing}>
            Remove from the team
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove {stylist.name} from the team?
            </AlertDialogTitle>
            <AlertDialogDescription>
              They can’t open the salon any more, and clients can’t book them.
              {upcoming > 0 &&
                ` ${
                  upcoming === 1
                    ? 'One visit is still booked with them. It stays'
                    : `${upcoming} visits are still booked with them. They stay`
                } on the calendar for you to move.`}{' '}
              You can invite them back later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep them</AlertDialogCancel>
            <AlertDialogAction onClick={remove}>
              Remove from the team
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

/** The stylist's own week, saved all seven days at once. */
function HoursForm({
  businessId,
  staffId,
  initial,
}: {
  businessId: string;
  staffId: string;
  initial: EditableDay[];
}) {
  const router = useRouter();
  const [week, setWeek] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const { state, run } = useSave();
  const changed = JSON.stringify(week) !== JSON.stringify(saved);

  const update = (dayOfWeek: number, change: Partial<EditableDay>) =>
    setWeek(current =>
      current.map(day =>
        day.dayOfWeek === dayOfWeek ? { ...day, ...change } : day
      )
    );

  const save = async () => {
    const snapshot = week;
    if (
      await run(() => saveStylistHours(businessId, staffId, weekBody(week)))
    ) {
      setSaved(snapshot);
      // The list's week strip and hours line follow.
      router.refresh();
    }
  };

  const problemDay =
    state.kind === 'failed' && state.day
      ? DAY_KEYS.indexOf(state.day as never)
      : -1;

  return (
    <section aria-labelledby="stylist-hours">
      <div className="mb-2 flex items-baseline justify-between gap-4">
        <h3 id="stylist-hours" className={HEADING}>
          Working hours
        </h3>
        <SaveStatus state={state} />
      </div>
      <p className="text-ink-soft mb-3 text-sm">
        Clients can book them inside these hours, when the salon is open.
      </p>
      <WeekRows
        week={week}
        onChange={update}
        problemDay={problemDay}
        words={{
          on: 'Works on',
          off: 'Off',
          start: 'starts',
          end: 'finishes',
        }}
      />
      <div className="mt-4 flex items-center gap-3">
        <Button onClick={save} disabled={!changed || state.kind === 'saving'}>
          Save hours
        </Button>
        {changed && (
          <button
            type="button"
            className="text-ink-soft hover:text-ink-strong text-sm underline underline-offset-4"
            onClick={() => setWeek(saved)}
          >
            Undo changes
          </button>
        )}
      </div>
    </section>
  );
}
