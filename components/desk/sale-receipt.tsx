import { Button } from '@/components/ui/button';
import { fieldBase, fieldTone } from '@/components/ui/field-styles';
import { Input } from '@/components/ui/input';
import { formatDay, formatTime } from '@/lib/booking/booking-format';
import { DeskRequestError } from '@/lib/desk/desk-client';
import {
  type CorrectSale,
  type SaleRecord,
  type VisitMoney,
  correctSale,
} from '@/lib/desk/sale-client';
import {
  PAY_METHODS,
  type PayMethod,
  formatCents,
  methodName,
  parseMoney,
} from '@/lib/sales/settle';
import { cn } from '@/lib/utils';
import { useState } from 'react';
import { EmailReceipt } from './email-receipt';

function Row({
  label,
  note,
  amount,
  strong,
}: {
  label: string;
  note?: string;
  amount: string;
  strong?: boolean;
}) {
  return (
    <li
      className={cn(
        'flex items-baseline justify-between gap-4 py-2 text-sm',
        strong ? 'text-ink-strong font-semibold' : 'text-ink'
      )}
    >
      <span className="min-w-0">
        {label}
        {note && <span className="text-ink-muted block">{note}</span>}
      </span>
      <span className="tabular-nums">{amount}</span>
    </li>
  );
}

/**
 * A sale as it was recorded, and the two ways to put it right: void it, the
 * same day, and take payment again; or refund some or all of it. Neither
 * rubs anything out, and both say who and why.
 */
export function SaleReceipt({
  businessId,
  sale,
  currency,
  timezone,
  receipt,
  onChanged,
}: {
  businessId: string;
  sale: SaleRecord;
  currency: string;
  timezone: string;
  receipt: VisitMoney['receipt'];
  onChanged: () => void;
}) {
  const [fixing, setFixing] = useState<'void' | 'refund' | null>(null);
  const show = (cents: number) => formatCents(cents, currency);
  const at = (iso: string) => {
    const instant = new Date(iso);
    return `${formatDay(instant, timezone)}, ${formatTime(instant, timezone)}`;
  };
  const tipped = sale.tips.reduce((sum, tip) => sum + tip.amount, 0);

  return (
    <div className="mt-1">
      <p className="text-ink-muted text-sm">
        {at(sale.takenAt)}
        {sale.takenBy && `, taken by ${sale.takenBy}`}
      </p>
      <ul className="border-line divide-line-soft mt-4 divide-y border-y">
        {sale.lines.map((line, index) => (
          <Row
            key={index}
            label={
              line.quantity > 1 ? `${line.name} × ${line.quantity}` : line.name
            }
            amount={show(line.amount)}
          />
        ))}
        {sale.taxes.map(tax => (
          <Row
            key={tax.name}
            label={`${tax.name} ${tax.rate}%`}
            amount={show(tax.amount)}
          />
        ))}
        <Row label="Total" amount={show(sale.total)} strong />
      </ul>
      <ul className="divide-line-soft border-line divide-y border-b">
        {sale.payments.map((payment, index) => (
          <Row
            key={index}
            label={`Paid with ${methodName(payment.method, currency).toLowerCase()}`}
            amount={show(payment.amount)}
          />
        ))}
        {sale.tips.map((tip, index) => (
          <Row
            key={index}
            label={tip.stylist ? `Tip for ${tip.stylist}` : 'Tip'}
            note={methodName(tip.method, currency)}
            amount={show(tip.amount)}
          />
        ))}
        {sale.refunds.map((refund, index) => (
          <Row
            key={index}
            label={`Refunded with ${methodName(refund.method, currency).toLowerCase()}`}
            note={[at(refund.at), refund.by, refund.reason]
              .filter(Boolean)
              .join(' · ')}
            amount={`−${show(refund.amount)}`}
          />
        ))}
      </ul>

      {receipt.canEmail && fixing === null && (
        <EmailReceipt
          businessId={businessId}
          saleId={sale.id}
          to={receipt.to}
        />
      )}

      {fixing === null ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {sale.may.void && (
            <Button variant="outline" onClick={() => setFixing('void')}>
              Void this sale
            </Button>
          )}
          {sale.may.refund && (
            <Button variant="outline" onClick={() => setFixing('refund')}>
              Refund
            </Button>
          )}
        </div>
      ) : (
        <CorrectionForm
          // A partly refunded sale starts its next refund afresh.
          key={fixing}
          kind={fixing}
          sale={sale}
          tipped={tipped}
          currency={currency}
          onCancel={() => setFixing(null)}
          onSave={async correction => {
            await correctSale(businessId, sale.id, correction);
            setFixing(null);
            onChanged();
          }}
        />
      )}
    </div>
  );
}

function CorrectionForm({
  kind,
  sale,
  tipped,
  currency,
  onCancel,
  onSave,
}: {
  kind: 'void' | 'refund';
  sale: SaleRecord;
  tipped: number;
  currency: string;
  onCancel: () => void;
  onSave: (correction: CorrectSale) => Promise<void>;
}) {
  const [amount, setAmount] = useState((sale.refundable / 100).toFixed(2));
  const [method, setMethod] = useState<PayMethod>(
    PAY_METHODS.find(each => each === sale.payments[0]?.method) ?? 'CARD'
  );
  const [reason, setReason] = useState('');
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const refund = kind === 'refund';

  const submit = async () => {
    const cents = parseMoney(amount);
    if (refund && (!cents || cents > sale.refundable)) {
      setProblem(
        `Enter an amount up to ${formatCents(sale.refundable, currency)}.`
      );
      return;
    }
    if (!reason.trim()) {
      setProblem('Say why, in a few words.');
      return;
    }
    setSending(true);
    setProblem(null);
    try {
      await onSave(
        refund
          ? { action: 'refund', amount: cents ?? 0, method, reason }
          : { action: 'void', reason }
      );
    } catch (error) {
      setSending(false);
      setProblem(
        error instanceof DeskRequestError
          ? error.userMessage
          : 'That didn’t save. Check the connection and try again.'
      );
    }
  };

  return (
    <form
      aria-label={refund ? 'Refund' : 'Void this sale'}
      className="border-line bg-surface mt-4 grid gap-3 rounded-lg border p-4"
      onSubmit={event => {
        event.preventDefault();
        submit();
      }}
    >
      <p className="text-ink-soft text-sm">
        {refund
          ? `Give the money back first, on the terminal or from the till, then record it here.${tipped ? ' The tip stays with the stylist.' : ''}`
          : 'For a sale recorded by mistake. It stays on record as voided, and you can take payment again.'}
      </p>
      {refund && (
        <div className="grid grid-cols-2 gap-3">
          <label className="grid gap-1.5 text-sm">
            <span className="text-ink-strong font-medium">Amount</span>
            <Input
              inputMode="decimal"
              autoComplete="off"
              className="tabular-nums"
              value={amount}
              onChange={event => setAmount(event.target.value)}
            />
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="text-ink-strong font-medium">Given back with</span>
            <select
              className={cn(fieldBase, fieldTone.default, 'h-10 px-3')}
              value={method}
              onChange={event => setMethod(event.target.value as PayMethod)}
            >
              {PAY_METHODS.map(each => (
                <option key={each} value={each}>
                  {methodName(each, currency)}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <label className="grid gap-1.5 text-sm">
        <span className="text-ink-strong font-medium">Why</span>
        <Input
          autoComplete="off"
          autoFocus
          maxLength={200}
          value={reason}
          onChange={event => setReason(event.target.value)}
        />
      </label>
      {problem && (
        <p role="alert" className="text-ink-error text-sm">
          {problem}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" variant="secondary" loading={sending}>
          {refund ? 'Record refund' : 'Void sale'}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Keep as it is
        </Button>
      </div>
    </form>
  );
}
