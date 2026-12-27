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
} from '@/components/ui/alert-dialog';
import {
  DeskRequestError,
  type VisitAction,
  actOnVisit,
} from '@/lib/desk/desk-client';
import type { CalendarDay, CalendarVisit } from '@/lib/services/calendar-day';
import { useCallback, useState } from 'react';

interface Asking {
  /** What the server said: "Mike already has someone then." */
  taken: string;
  clientName: string;
  answer: (both: boolean) => void;
}

/** Whether the visit shares its stylist's time with another that day. */
export function overlaps(day: CalendarDay, visit: CalendarVisit): boolean {
  return day.visits.some(
    other =>
      other.id !== visit.id &&
      other.parts.some(theirs =>
        visit.parts.some(
          part =>
            part.staffId === theirs.staffId &&
            part.start < theirs.end &&
            part.end > theirs.start
        )
      )
  );
}

/**
 * Doing something to a visit that may land on another (#274). The server
 * refuses an overlap; an owner or manager is then asked, and it is sent again
 * as meant. Anyone else gets the refusal.
 */
export function useOver(businessId: string, manages: boolean) {
  const [asking, setAsking] = useState<Asking | null>(null);

  /** False when they were asked and thought better of it. */
  const act = useCallback(
    async (visit: CalendarVisit, action: VisitAction): Promise<boolean> => {
      try {
        await actOnVisit(businessId, visit.id, action);
        return true;
      } catch (error) {
        if (
          !manages ||
          !(error instanceof DeskRequestError) ||
          error.type !== 'SLOT_TAKEN'
        ) {
          throw error;
        }
        const both = await new Promise<boolean>(answer =>
          setAsking({
            taken: error.userMessage,
            clientName: visit.client.name,
            answer,
          })
        );
        if (!both) return false;
        await actOnVisit(businessId, visit.id, { ...action, over: true });
        return true;
      }
    },
    [businessId, manages]
  );

  const answer = (both: boolean) => {
    asking?.answer(both);
    setAsking(null);
  };

  return { asking, answer, act };
}

export function OverDialog({
  asking,
  onAnswer,
}: {
  asking: Asking | null;
  onAnswer: (both: boolean) => void;
}) {
  return (
    <AlertDialog
      open={asking !== null}
      onOpenChange={open => !open && onAnswer(false)}
    >
      <AlertDialogContent data-over-dialog>
        <AlertDialogHeader>
          <AlertDialogTitle>{asking?.taken}</AlertDialogTitle>
          <AlertDialogDescription>
            Book {asking?.clientName} in as well? The calendar shows both side
            by side.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Go back</AlertDialogCancel>
          <AlertDialogAction onClick={() => onAnswer(true)}>
            Book both
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
