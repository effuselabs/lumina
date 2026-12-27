'use client';

import { HealthNote } from '@/components/clients/health-note';
import { PrivateDetail } from '@/components/device/private-detail';
import { usePrivacy } from '@/components/device/use-privacy';
import {
  BottomSheet,
  BottomSheetContent,
  BottomSheetDescription,
  BottomSheetTitle,
} from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { fieldBase, fieldTone } from '@/components/ui/field-styles';
import { dayLabels } from '@/lib/booking/booking-days';
import { formatDuration, formatMoney } from '@/lib/booking/booking-format';
import { ROW_MINUTES, clockLabel } from '@/lib/calendar/day-layout';
import { clockTime } from '@/lib/calendar/working-hours';
import type { CalendarDay, CalendarVisit } from '@/lib/services/calendar-day';
import { cn } from '@/lib/utils';
import { Check, Mail, Phone, X } from 'lucide-react';
import { useState } from 'react';
import { ChangeForm, type ChangeTo } from './change-form';
import { hueFor } from './day-grid';
import { TextClient } from './text-client';

const STATUS: Record<CalendarVisit['status'], string> = {
  SCHEDULED: 'Booked',
  CONFIRMED: 'Confirmed',
  IN_PROGRESS: 'In the chair',
  COMPLETED: 'Done',
  CANCELLED: 'Cancelled',
  NO_SHOW: 'No-show',
};

const select = cn(fieldBase, fieldTone.default, 'h-10 px-3');

export interface MoveTo {
  staffId: string;
  date: string;
  start: number;
}

/**
 * One visit, opened from the calendar (#160): who, what, with whom, and the
 * things the desk does to it. The one gold action is what comes next: check
 * in, then done (#266), then payment (#267); rebook opens the booking sheet with the same client and services; move takes a
 * stylist, a day and a time (the keyboard's way to do what a drag does);
 * cancel happens at once, with Undo in the toast rather than "Are you
 * sure?". Docked on the right from 1024px, so the calendar stays in view.
 */
export function VisitPanel({
  day,
  visit,
  now,
  currency,
  canEmail,
  businessId,
  businessName,
  onClose,
  onCheckIn,
  onUndoCheckIn,
  onFinish,
  onReopen,
  onPay,
  onRebook,
  onMove,
  onChange,
  onCancel,
}: {
  day: CalendarDay;
  visit: CalendarVisit | null;
  /** Minutes past the salon's midnight, when the day is today. */
  now: number | null;
  currency: string;
  /** Email is set up here, so the client can be told of a change. */
  canEmail: boolean;
  businessId: string;
  businessName: string;
  onClose: () => void;
  onCheckIn: (visit: CalendarVisit) => void;
  onUndoCheckIn: (visit: CalendarVisit) => void;
  onFinish: (visit: CalendarVisit, status: 'COMPLETED' | 'NO_SHOW') => void;
  onReopen: (visit: CalendarVisit) => void;
  onPay: (visit: CalendarVisit) => void;
  onRebook: (visit: CalendarVisit) => void;
  onMove: (visit: CalendarVisit, to: MoveTo, tell: boolean) => void;
  onChange: (visit: CalendarVisit, to: ChangeTo) => Promise<boolean>;
  onCancel: (visit: CalendarVisit, tell: boolean) => void;
}) {
  return (
    <BottomSheet
      open={visit !== null}
      onOpenChange={open => !open && onClose()}
    >
      {visit && (
        <BottomSheetContent
          dock="right"
          onDragClose={onClose}
          aria-describedby="visit-panel-description"
          className="bg-surface-raised shadow-lit"
          data-visit-panel
        >
          <PanelBody
            // A fresh form for each visit opened.
            key={visit.id}
            day={day}
            visit={visit}
            now={now}
            currency={currency}
            canEmail={canEmail}
            businessId={businessId}
            businessName={businessName}
            onClose={onClose}
            onCheckIn={onCheckIn}
            onUndoCheckIn={onUndoCheckIn}
            onFinish={onFinish}
            onReopen={onReopen}
            onPay={onPay}
            onRebook={onRebook}
            onMove={onMove}
            onChange={onChange}
            onCancel={onCancel}
          />
        </BottomSheetContent>
      )}
    </BottomSheet>
  );
}

function PanelBody({
  day,
  visit,
  now,
  currency,
  canEmail,
  businessId,
  businessName,
  onClose,
  onCheckIn,
  onUndoCheckIn,
  onFinish,
  onReopen,
  onPay,
  onRebook,
  onMove,
  onChange,
  onCancel,
}: {
  day: CalendarDay;
  visit: CalendarVisit;
  now: number | null;
  currency: string;
  /** Email is set up here, so the client can be told of a change. */
  canEmail: boolean;
  businessId: string;
  businessName: string;
  onClose: () => void;
  onCheckIn: (visit: CalendarVisit) => void;
  onUndoCheckIn: (visit: CalendarVisit) => void;
  onFinish: (visit: CalendarVisit, status: 'COMPLETED' | 'NO_SHOW') => void;
  onReopen: (visit: CalendarVisit) => void;
  onPay: (visit: CalendarVisit) => void;
  onRebook: (visit: CalendarVisit) => void;
  onMove: (visit: CalendarVisit, to: MoveTo, tell: boolean) => void;
  onChange: (visit: CalendarVisit, to: ChangeTo) => Promise<boolean>;
  onCancel: (visit: CalendarVisit, tell: boolean) => void;
}) {
  const privacy = usePrivacy();
  const stylist = day.stylists.find(person => person.id === visit.staffId);
  const hue = hueFor(day, visit);
  const open =
    visit.status === 'SCHEDULED' ||
    visit.status === 'CONFIRMED' ||
    visit.status === 'IN_PROGRESS';
  const past = day.date < day.today;
  const started =
    past || (day.date === day.today && now !== null && now >= visit.start);
  // Nobody checks in to yesterday: say how it went.
  const done = visit.checkedInAt || past;
  const [form, setForm] = useState<'move' | 'change' | null>(null);
  const [tell, setTell] = useState(true);
  const arrivedAt = visit.checkedInAt
    ? new Intl.DateTimeFormat('en-US', {
        timeZone: day.timezone,
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date(visit.checkedInAt))
    : null;

  return (
    <div className="flex flex-col gap-6 pb-2">
      <header className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={cn('mt-1 h-10 w-[3px] shrink-0 rounded-full', hue.bar)}
        />
        <div className="min-w-0 flex-1">
          <BottomSheetTitle className="text-xl">
            {visit.client.name}
          </BottomSheetTitle>
          <BottomSheetDescription
            id="visit-panel-description"
            className="tabular-nums"
          >
            {clockLabel(visit.start)} to {clockLabel(visit.end)} with{' '}
            {stylist?.displayName ?? 'a stylist'}
          </BottomSheetDescription>
          {visit.client.onFile && (
            <p className="text-ink-soft mt-1 text-sm">
              On {visit.client.onFile}’s client card
            </p>
          )}
          <p className="mt-2 flex items-center gap-1.5 text-sm" role="status">
            {arrivedAt && open ? (
              <>
                <span
                  aria-hidden="true"
                  className="bg-ink-success size-2 rounded-full"
                />
                <span className="text-ink-success font-medium">
                  Arrived {arrivedAt}
                </span>
              </>
            ) : (
              <span className="text-ink-muted">
                {STATUS[visit.status]}
                {visit.paid && ', paid'}
              </span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="text-ink-muted hover:text-ink-strong hover:bg-surface-sunken focus-visible:outline-focus -mt-1 -mr-2 rounded-md p-2 focus-visible:outline-2"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </header>

      {open && (
        <div className="flex flex-wrap gap-2">
          {!done && <Button onClick={() => onCheckIn(visit)}>Check in</Button>}
          {(done || started) && (
            <Button
              variant={done ? 'primary' : 'outline'}
              onClick={() => onFinish(visit, 'COMPLETED')}
            >
              Done
            </Button>
          )}
          {visit.checkedInAt ? (
            <Button
              variant="outline"
              onClick={() => onUndoCheckIn(visit)}
              icon={<Check className="size-4" aria-hidden="true" />}
            >
              Undo check-in
            </Button>
          ) : (
            started && (
              <Button
                variant="outline"
                onClick={() => onFinish(visit, 'NO_SHOW')}
              >
                No-show
              </Button>
            )
          )}
          <Button
            variant="outline"
            aria-expanded={form === 'move'}
            aria-controls="visit-move"
            onClick={() =>
              setForm(current => (current === 'move' ? null : 'move'))
            }
          >
            Move
          </Button>
          <Button
            variant="outline"
            aria-expanded={form === 'change'}
            aria-controls="visit-change"
            onClick={() =>
              setForm(current => (current === 'change' ? null : 'change'))
            }
          >
            Change
          </Button>
          <Button variant="outline" onClick={() => onRebook(visit)}>
            Rebook
          </Button>
          <Button variant="ghost" onClick={() => onCancel(visit, tell)}>
            Cancel visit
          </Button>
        </div>
      )}
      {open && !done && canEmail && visit.client.email && (
        <label
          htmlFor="visit-tell"
          className="text-ink-soft -mt-3 flex items-center gap-2.5 self-start text-sm pointer-coarse:min-h-11"
        >
          <Checkbox
            id="visit-tell"
            checked={tell}
            onCheckedChange={checked => setTell(checked === true)}
          />
          Email {visit.client.firstName} if you move or cancel this
        </label>
      )}
      {!open && (
        <div className="flex flex-wrap gap-2">
          {visit.status === 'COMPLETED' && (
            <Button
              variant={visit.paid ? 'outline' : 'primary'}
              onClick={() => onPay(visit)}
            >
              {visit.paid ? 'See the sale' : 'Take payment'}
            </Button>
          )}
          {!visit.paid && (
            <Button variant="outline" onClick={() => onReopen(visit)}>
              {visit.status === 'NO_SHOW' ? 'Undo no-show' : 'Undo done'}
            </Button>
          )}
          <Button variant="outline" onClick={() => onRebook(visit)}>
            Rebook
          </Button>
        </div>
      )}

      {form === 'move' && open && (
        <MoveForm
          day={day}
          visit={visit}
          onMove={to => {
            setForm(null);
            onMove(visit, to, tell);
          }}
        />
      )}

      {form === 'change' && open && (
        <ChangeForm
          businessId={businessId}
          visit={visit}
          currency={currency}
          onSave={async to => {
            const saved = await onChange(visit, to);
            if (saved) setForm(null);
            return saved;
          }}
          onClose={() => setForm(null)}
        />
      )}

      <HealthNote said={visit.health ? [visit.health] : []} />

      <section aria-labelledby="visit-services">
        <h3
          id="visit-services"
          className="text-ink-muted mb-2 text-xs font-medium tracking-wide uppercase"
        >
          Services
        </h3>
        <ul className="divide-line-soft divide-y text-sm">
          {visit.services.map(service => (
            <li
              key={service.id}
              className="flex items-baseline justify-between gap-4 py-2"
            >
              <span>
                <span className="text-ink-strong">{service.name}</span>
                <span className="text-ink-muted">
                  {' '}
                  · {formatDuration(service.duration)}
                </span>
              </span>
              <span className="text-ink tabular-nums">
                {formatMoney(service.price, currency)}
              </span>
            </li>
          ))}
          <li className="flex justify-between py-2 font-semibold">
            <span>Total</span>
            <span className="tabular-nums">
              {formatMoney(visit.totalPrice, currency)}
            </span>
          </li>
        </ul>
      </section>

      {(visit.client.phone || visit.client.email) && (
        <section aria-labelledby="visit-contact">
          <h3
            id="visit-contact"
            className="text-ink-muted mb-2 text-xs font-medium tracking-wide uppercase"
          >
            Contact
          </h3>
          <ul className="space-y-1.5 text-sm">
            {visit.client.phone && (
              <li>
                <PrivateDetail
                  kind="phone"
                  value={visit.client.phone}
                  className="text-ink-strong inline-flex items-center gap-2 tabular-nums underline-offset-4 hover:underline"
                  icon={
                    <Phone
                      className="text-ink-muted size-4"
                      aria-hidden="true"
                    />
                  }
                />
              </li>
            )}
            {visit.client.email && (
              <li>
                <PrivateDetail
                  kind="email"
                  value={visit.client.email}
                  className="text-ink-strong inline-flex items-center gap-2 break-all underline-offset-4 hover:underline"
                  icon={
                    <Mail
                      className="text-ink-muted size-4"
                      aria-hidden="true"
                    />
                  }
                />
              </li>
            )}
          </ul>
        </section>
      )}

      {open && !privacy.shared && visit.client.phone && (
        <TextClient
          phone={visit.client.phone}
          about={{
            firstName: visit.client.firstName,
            salon: businessName,
            stylist: stylist?.displayName ?? 'your stylist',
            day: dayLabels(day.date).full,
            time: clockLabel(visit.start),
          }}
          today={day.date === day.today}
          arrived={visit.checkedInAt !== null}
          past={past}
        />
      )}

      {visit.notes && (
        <section aria-labelledby="visit-notes">
          <h3
            id="visit-notes"
            className="text-ink-muted mb-2 text-xs font-medium tracking-wide uppercase"
          >
            Notes
          </h3>
          <p className="text-ink text-sm whitespace-pre-line">{visit.notes}</p>
        </section>
      )}
    </div>
  );
}

/**
 * Move by choosing: the stylists who do every service in the visit, a day,
 * and a quarter hour. The server holds it to their hours and the lock.
 */
function MoveForm({
  day,
  visit,
  onMove,
}: {
  day: CalendarDay;
  visit: CalendarVisit;
  onMove: (to: MoveTo) => void;
}) {
  const able = day.stylists.filter(person =>
    visit.services.every(service => person.serviceIds.includes(service.id))
  );
  const [staffId, setStaffId] = useState(visit.staffId);
  const [date, setDate] = useState(day.date);
  const [start, setStart] = useState(visit.start);
  const length = visit.end - visit.start;
  const times: number[] = [];
  for (let at = 6 * 60; at + length <= 23 * 60; at += ROW_MINUTES) {
    times.push(at);
  }

  return (
    <form
      id="visit-move"
      aria-label="Move this visit"
      className="border-line bg-surface grid gap-3 rounded-lg border p-4"
      onSubmit={event => {
        event.preventDefault();
        onMove({ staffId, date, start });
      }}
    >
      <label className="grid gap-1.5 text-sm">
        <span className="text-ink-strong font-medium">Stylist</span>
        <select
          className={select}
          value={staffId}
          onChange={event => setStaffId(event.target.value)}
        >
          {able.map(person => (
            <option key={person.id} value={person.id}>
              {person.displayName}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1.5 text-sm">
          <span className="text-ink-strong font-medium">Day</span>
          <input
            type="date"
            className={select}
            value={date}
            min={day.today}
            required
            onChange={event => setDate(event.target.value)}
          />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="text-ink-strong font-medium">Time</span>
          <select
            className={select}
            value={clockTime(start)}
            onChange={event => {
              const [hour, minute] = event.target.value.split(':').map(Number);
              setStart(hour * 60 + minute);
            }}
          >
            {times.map(at => (
              <option key={at} value={clockTime(at)}>
                {clockLabel(at)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div>
        <Button type="submit" variant="secondary">
          Move visit
        </Button>
      </div>
    </form>
  );
}
