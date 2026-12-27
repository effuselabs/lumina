'use client';

import { ClientRecords } from '@/components/clients/client-records';
import { HealthNote } from '@/components/clients/health-note';
import { CONSENT_WORDS } from '@/lib/clients/consent';
import { useOptionalDesk } from '@/components/desk/desk-context';
import { PrivateDetail } from '@/components/device/private-detail';
import { usePrivacy } from '@/components/device/use-privacy';
import {
  BottomSheet,
  BottomSheetContent,
  BottomSheetDescription,
  BottomSheetTitle,
} from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { formatMoney } from '@/lib/booking/booking-format';
import { displayPhone, visitWhen } from '@/lib/clients/client-lines';
import {
  type ClientCard,
  ClientRequestError,
  fetchClientCard,
} from '@/lib/clients/clients-client';
import type { ClientCardVisit } from '@/lib/services/client-book';
import { CalendarPlus, Mail, Phone } from 'lucide-react';
import { useEffect, useState } from 'react';
import ClientForm from './client-form';

/** What the sheet was opened for. */
export type SheetOpening =
  | { kind: 'card'; clientId: string }
  /** `typed`: what was in the search box, to start the form from. */
  | { kind: 'new'; typed: string }
  | { kind: 'edit'; card: ClientCard };

const HEADING = 'text-ink-strong text-sm font-semibold';

/**
 * One client, opened from the book (#164): how to reach them, what's booked,
 * what they've had and with whom, and the way to book them again. Adding and
 * editing happen in the same sheet. Loaded only when first wanted.
 */
export default function ClientSheet({
  businessId,
  timezone,
  currency,
  role,
  opening,
  onOpen,
  onClose,
  onSaved,
}: {
  businessId: string;
  timezone: string;
  currency: string;
  role: string;
  opening: SheetOpening | null;
  onOpen: (opening: SheetOpening) => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const key =
    opening?.kind === 'card'
      ? opening.clientId
      : opening?.kind === 'edit'
        ? `edit-${opening.card.id}`
        : 'new';

  return (
    <BottomSheet
      open={opening !== null}
      onOpenChange={open => !open && onClose()}
    >
      {opening && (
        <BottomSheetContent
          dock="right"
          onDragClose={onClose}
          aria-describedby="client-sheet-description"
          className="bg-surface-raised shadow-lit"
          data-client-sheet
        >
          {opening.kind === 'card' ? (
            <CardBody
              key={key}
              businessId={businessId}
              clientId={opening.clientId}
              timezone={timezone}
              currency={currency}
              role={role}
              onEdit={card => onOpen({ kind: 'edit', card })}
              onClose={onClose}
              onDeleted={() => {
                onSaved();
                onClose();
              }}
            />
          ) : (
            <ClientForm
              key={key}
              businessId={businessId}
              card={opening.kind === 'edit' ? opening.card : null}
              typed={opening.kind === 'new' ? opening.typed : ''}
              onCancel={() =>
                opening.kind === 'edit'
                  ? onOpen({ kind: 'card', clientId: opening.card.id })
                  : onClose()
              }
              onSaved={clientId => {
                onSaved();
                onOpen({ kind: 'card', clientId });
              }}
              onOpenClient={clientId => onOpen({ kind: 'card', clientId })}
            />
          )}
        </BottomSheetContent>
      )}
    </BottomSheet>
  );
}

function SheetLoading() {
  return (
    <div className="pb-2" aria-busy="true">
      <BottomSheetTitle className="text-xl">Loading client</BottomSheetTitle>
      <BottomSheetDescription id="client-sheet-description">
        Just a moment.
      </BottomSheetDescription>
    </div>
  );
}

function CardBody({
  businessId,
  clientId,
  timezone,
  currency,
  role,
  onEdit,
  onClose,
  onDeleted,
}: {
  businessId: string;
  clientId: string;
  timezone: string;
  currency: string;
  role: string;
  onEdit: (card: ClientCard) => void;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const desk = useOptionalDesk();
  const privacy = usePrivacy();
  const [card, setCard] = useState<ClientCard | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    fetchClientCard(businessId, clientId)
      .then(loaded => current && setCard(loaded))
      .catch(
        error =>
          current &&
          setFailed(
            error instanceof ClientRequestError
              ? error.userMessage
              : 'This client didn’t load. Try again.'
          )
      );
    return () => {
      current = false;
    };
  }, [businessId, clientId]);

  if (failed) {
    return (
      <div className="pb-2">
        <BottomSheetTitle className="text-xl">Client</BottomSheetTitle>
        <BottomSheetDescription
          id="client-sheet-description"
          className="text-ink-error"
        >
          {failed}
        </BottomSheetDescription>
      </div>
    );
  }
  if (!card) return <SheetLoading />;

  const since = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: timezone,
  }).format(new Date(card.since));
  const onDay = (at: string) =>
    new Intl.DateTimeFormat('en-US', {
      dateStyle: 'medium',
      timeZone: timezone,
    }).format(new Date(at));
  // What their card says, then what they said for a visit that it doesn't,
  // dated: only the salon knows whether it still holds.
  const health = [
    ...(card.health ? [card.health] : []),
    ...[...card.upcoming, ...card.history]
      .filter(visit => visit.health && visit.health !== card.health)
      .slice(0, 3)
      .map(visit => `For ${onDay(visit.at)}: ${visit.health}`),
  ];
  const book = () => {
    onClose();
    desk?.book({
      client: {
        id: card.id,
        firstName: card.firstName,
        lastName: card.lastName,
        email: card.email,
        phone: card.phone,
        lastVisit: card.history[0]?.at ?? null,
      },
    });
  };
  const offers = [
    card.emailMarketing && 'email',
    card.smsMarketing && 'text',
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-8 pb-2">
      <header>
        <BottomSheetTitle className="text-xl">
          {card.firstName} {card.lastName}
        </BottomSheetTitle>
        <BottomSheetDescription id="client-sheet-description">
          {card.visits === 0
            ? `Added ${since}, no visits yet`
            : `${card.visits} ${card.visits === 1 ? 'visit' : 'visits'} since ${since}`}
        </BottomSheetDescription>
        <div className="mt-3 flex flex-col items-start gap-1 text-sm">
          {card.phone && (
            <PrivateDetail
              kind="phone"
              value={displayPhone(card.phone)}
              icon={
                <Phone className="text-ink-muted size-4" aria-hidden="true" />
              }
              className="text-ink-strong inline-flex items-center gap-2 underline-offset-4 hover:underline"
            />
          )}
          {card.email && (
            <PrivateDetail
              kind="email"
              value={card.email}
              icon={
                <Mail className="text-ink-muted size-4" aria-hidden="true" />
              }
              className="text-ink-strong inline-flex items-center gap-2 break-all underline-offset-4 hover:underline"
            />
          )}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {desk && (
            <Button onClick={book}>
              <CalendarPlus className="size-4" aria-hidden="true" />
              Book a visit
            </Button>
          )}
          {!privacy.shared && (
            <Button variant="outline" onClick={() => onEdit(card)}>
              Edit details
            </Button>
          )}
        </div>
      </header>

      <HealthNote said={health} />

      {card.notes && (
        <section aria-labelledby="client-notes">
          <h3 id="client-notes" className={`${HEADING} mb-1`}>
            Notes
          </h3>
          <p className="text-ink text-sm whitespace-pre-line">{card.notes}</p>
        </section>
      )}

      {card.upcoming.length > 0 && (
        <Visits
          id="client-upcoming"
          title="Booked"
          visits={card.upcoming}
          timezone={timezone}
          currency={currency}
        />
      )}

      <Visits
        id="client-history"
        title="Past visits"
        visits={card.history}
        timezone={timezone}
        currency={currency}
        empty="None yet."
      />

      {!privacy.shared && (
        <p className="text-ink-soft text-sm">
          {offers.length
            ? `Happy to hear about offers by ${offers.join(' and ')}.`
            : 'Hasn’t agreed to offers by email or text.'}
          {card.emailConsent &&
            ` Said yes to email ${CONSENT_WORDS[card.emailConsent.from]} on ${onDay(card.emailConsent.at)}.`}
          {!card.emailReminders && ' Turned off reminders.'}
        </p>
      )}

      {!privacy.shared && role !== 'STAFF' && (
        <ClientRecords
          businessId={businessId}
          card={card}
          canDelete={role === 'OWNER'}
          onDeleted={onDeleted}
        />
      )}
    </div>
  );
}

const STATUS_WORDS: Partial<Record<ClientCardVisit['status'], string>> = {
  CANCELLED: 'Cancelled',
  NO_SHOW: 'Didn’t come',
};

function Visits({
  id,
  title,
  visits,
  timezone,
  currency,
  empty,
}: {
  id: string;
  title: string;
  visits: ClientCardVisit[];
  timezone: string;
  currency: string;
  empty?: string;
}) {
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className={`${HEADING} mb-2`}>
        {title}
      </h3>
      {visits.length === 0 ? (
        <p className="text-ink-soft text-sm">{empty}</p>
      ) : (
        <ul className="border-line divide-line divide-y border-y">
          {visits.map(visit => {
            const status = STATUS_WORDS[visit.status];
            return (
              <li
                key={visit.id}
                className="flex items-baseline justify-between gap-4 py-2.5 text-sm"
              >
                <span className="min-w-0">
                  <span
                    className={
                      status ? 'text-ink-soft line-through' : 'text-ink-strong'
                    }
                  >
                    {visitWhen(visit.at, timezone)}
                  </span>
                  <span className="text-ink-soft block">
                    {[visit.services.join(', '), `with ${visit.stylist}`]
                      .filter(Boolean)
                      .join(' ')}
                    {visit.bookedFor ? `, for ${visit.bookedFor}` : ''}
                    {status ? `. ${status}` : ''}
                  </span>
                </span>
                {visit.price !== null && !status && (
                  <span className="text-ink shrink-0 tabular-nums">
                    {formatMoney(visit.price, currency)}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
