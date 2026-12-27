import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatTime } from '@/lib/booking/booking-format';
import { expectedCash } from '@/lib/sales/day';
import { formatCents, parseMoney } from '@/lib/sales/settle';
import type { SalesDay } from '@/lib/services/till';
import { closeDay } from '@/lib/till/till-client';
import { useState } from 'react';
import { differenceLabel } from './difference';

/**
 * Counting the drawer (#269): the float it started with, what was taken out,
 * and what is there now, against what the day's cash says should be. A
 * difference is noted, never hidden, and a day counted again keeps the
 * earlier count on record.
 */
export function CloseDay({
  businessId,
  day,
  onClosed,
}: {
  businessId: string;
  day: SalesDay;
  onClosed: () => void;
}) {
  const { totals, currency, closes } = day;
  const last = closes[0];
  const show = (cents: number) => formatCents(cents, currency);
  const [counting, setCounting] = useState(!last || day.movedSince);
  const [float, setFloat] = useState((day.usualFloat / 100).toFixed(2));
  const [out, setOut] = useState(
    last?.paidOut ? (last.paidOut / 100).toFixed(2) : ''
  );
  const [counted, setCounted] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const at = (iso: string) => formatTime(new Date(iso), day.timezone);
  const floatCents = parseMoney(float || '0');
  const outCents = parseMoney(out || '0');
  const countedCents = parseMoney(counted);
  const expected =
    floatCents === null || outCents === null
      ? null
      : expectedCash(floatCents, totals, outCents);

  const submit = async () => {
    if (expected === null || floatCents === null || outCents === null) {
      setProblem('Check the amounts: one isn’t a number.');
      return;
    }
    if (countedCents === null) {
      setProblem('Count the cash in the till and enter it.');
      return;
    }
    setSaving(true);
    setProblem(null);
    const failure = await closeDay(businessId, {
      date: day.date,
      openingFloat: floatCents,
      paidOut: outCents,
      counted: countedCents,
      expected,
      note,
    });
    setSaving(false);
    setProblem(failure);
    onClosed();
  };

  const history = closes.length > 0 && (
    <ul className="space-y-2 text-sm" data-closes>
      {closes.map((close, index) => (
        <li key={close.id} className={index ? 'text-ink-muted' : 'text-ink'}>
          <span
            className={
              index ? '' : 'text-ink-strong block text-xl font-semibold'
            }
          >
            {differenceLabel(close.difference, show)}
          </span>
          {index > 0 && '. '}
          Counted {show(close.counted)}, expected {show(close.expected)}, from a
          float of {show(close.openingFloat)}
          {close.paidOut > 0 && ` with ${show(close.paidOut)} taken out`}.
          Closed at {at(close.closedAt)}
          {close.closedBy && ` by ${close.closedBy}`}.
          {close.note && <span className="block italic">{close.note}</span>}
        </li>
      ))}
    </ul>
  );

  if (!counting) {
    return (
      <div className="space-y-4">
        {history}
        <Button variant="outline" onClick={() => setCounting(true)}>
          Count it again
        </Button>
      </div>
    );
  }

  const field = (
    label: string,
    value: string,
    set: (text: string) => void,
    hint?: string
  ) => (
    <label className="flex items-center justify-between gap-4 text-sm">
      <span>
        <span className="text-ink-strong font-medium">{label}</span>
        {hint && <span className="text-ink-muted block">{hint}</span>}
      </span>
      <Input
        inputMode="decimal"
        autoComplete="off"
        placeholder="0.00"
        className="w-28 shrink-0 text-right tabular-nums"
        value={value}
        error={value !== '' && parseMoney(value) === null}
        onChange={event => {
          setProblem(null);
          set(event.target.value);
        }}
      />
    </label>
  );

  return (
    <div className="space-y-6">
      {day.movedSince && last && (
        <p className="text-ink text-sm">
          Money has moved since this day was closed at {at(last.closedAt)}.
          Count it again.
        </p>
      )}
      <form
        aria-label="Close the day"
        className="border-line bg-surface-raised space-y-4 rounded-xl border p-5"
        noValidate
        onSubmit={event => {
          event.preventDefault();
          submit();
        }}
      >
        {field('Float it started with', float, setFloat)}
        {field(
          'Taken out',
          out,
          setOut,
          'Card tips paid in cash, errands. Not refunds.'
        )}
        <dl className="border-line flex items-baseline justify-between border-t pt-4 text-sm">
          <dt className="text-ink">There should be</dt>
          <dd
            className="text-ink-strong font-semibold tabular-nums"
            data-expected
          >
            {expected === null ? '–' : show(expected)}
          </dd>
        </dl>
        {field('Counted', counted, setCounted)}
        <p
          className="text-ink-strong min-h-7 text-right text-xl font-semibold tabular-nums"
          aria-live="polite"
          data-difference
        >
          {expected !== null &&
            countedCents !== null &&
            differenceLabel(countedCents - expected, show)}
        </p>
        <label className="grid gap-1.5 text-sm">
          <span className="text-ink-strong font-medium">
            Note <span className="text-ink-muted font-normal">(optional)</span>
          </span>
          <Input
            autoComplete="off"
            maxLength={300}
            value={note}
            onChange={event => setNote(event.target.value)}
            placeholder="What explains a difference"
          />
        </label>
        {problem && (
          <p role="alert" className="text-ink-error text-sm">
            {problem}
          </p>
        )}
        <Button type="submit" className="w-full" loading={saving}>
          Close the day
        </Button>
      </form>
      {history}
    </div>
  );
}
