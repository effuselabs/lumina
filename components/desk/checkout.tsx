import { Button } from '@/components/ui/button';
import { fieldBase, fieldTone } from '@/components/ui/field-styles';
import { Input } from '@/components/ui/input';
import { DeskRequestError } from '@/lib/desk/desk-client';
import { type VisitMoney, takePayment } from '@/lib/desk/sale-client';
import {
  PAY_METHODS,
  type PayMethod,
  cashRounding,
  formatCents,
  methodName,
  parseMoney,
  restFor,
  settle,
  smallestCoin,
} from '@/lib/sales/settle';
import { ratesOn } from '@/lib/sales/taxes';
import { saleTotals } from '@/lib/sales/totals';
import { cn } from '@/lib/utils';
import { useState } from 'react';

const select = cn(fieldBase, fieldTone.default, 'h-10 px-3');
const amountField = 'w-28 shrink-0 text-right tabular-nums';
const textButton =
  'text-ink-soft hover:text-ink-strong decoration-line-strong focus-visible:outline-focus min-h-6 text-sm underline underline-offset-4 focus-visible:outline-2';

/** `6500` as "65.00", for a field to start with. */
const typed = (cents: number) => (cents / 100).toFixed(2);

interface TipRow {
  staffId: string;
  amount: string;
  /** Null follows the payment: a tip on the card is the usual one. */
  method: PayMethod | null;
}

/** Something off the shelf, sold with the visit; fields stay as typed. */
interface ProductRow {
  id: string;
  name: string;
  price: string;
  quantity: string;
}

/**
 * Taking payment: the prices, the tip, and how it was paid, read down like
 * the receipt it becomes. The last payment always takes whatever is left, so
 * a split is one figure to type and nothing to work out, and the foot of it
 * says what to put on the terminal and what to take in cash.
 */
export function Checkout({
  businessId,
  appointmentId,
  money,
  onStale,
  onPaid,
}: {
  businessId: string;
  appointmentId: string;
  money: VisitMoney;
  /** The server knows something this doesn't: read the visit again. */
  onStale: () => void;
  onPaid: (number: number, collected: number) => void;
}) {
  const { currency } = money;
  const show = (cents: number) => formatCents(cents, currency);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [tips, setTips] = useState<TipRow[]>([
    { staffId: money.staffId, amount: '', method: null },
  ]);
  const [split, setSplit] = useState<{ method: PayMethod; amount: string }[]>(
    []
  );
  const [method, setMethod] = useState<PayMethod>('CARD');
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const [basket, setBasket] = useState<ProductRow[]>([]);

  const priceOf = (line: VisitMoney['lines'][number]) => {
    const text = prices[line.serviceId];
    return text === undefined ? line.price : parseMoney(text);
  };
  const lines = money.lines.map(line => ({ line, price: priceOf(line) }));
  const products = basket.map(row => ({
    ...row,
    unit: parseMoney(row.price),
    count: /^[1-9]\d?$/.test(row.quantity) ? Number(row.quantity) : null,
  }));
  const totals = saleTotals(
    [
      ...lines.map(({ line, price }) => ({
        amount: price ?? 0,
        taxRateIds: ratesOn(money.taxes, 'SERVICE', line.serviceId),
      })),
      ...products.map(row => ({
        amount: (row.unit ?? 0) * (row.count ?? 0),
        taxRateIds: ratesOn(money.taxes, 'PRODUCT', row.id),
      })),
    ],
    money.taxes
  );

  // Cash comes in coins, so what was typed for it is taken to the nearest.
  const before = split.map(row => {
    const cents = parseMoney(row.amount) ?? 0;
    return {
      method: row.method,
      amount:
        row.method === 'CASH' ? cents + cashRounding(cents, currency) : cents,
    };
  });
  const last = {
    method,
    amount: restFor(method, totals.total, before, currency),
  };
  const payments = [...before, last];
  const { rounding } = settle(totals.total, payments, currency);
  const given = tips
    .map(tip => ({
      staffId: tip.staffId,
      method: tip.method ?? method,
      amount: parseMoney(tip.amount || '0'),
    }))
    .filter(tip => tip.amount !== 0);

  const collect = PAY_METHODS.map(each => ({
    method: each,
    amount: [...payments, ...given]
      .filter(row => row.method === each)
      .reduce((sum, row) => sum + (row.amount ?? 0), 0),
  })).filter(row => row.amount > 0);
  const collected = collect.reduce((sum, row) => sum + row.amount, 0);

  const wrong = [...lines.map(({ price }) => price)]
    .concat(products.map(row => row.unit))
    .includes(null)
    ? 'Check the prices: one isn’t an amount.'
    : products.some(row => row.count === null)
      ? 'Check how many: use a whole number up to 99.'
      : given.some(tip => tip.amount === null)
        ? 'Check the tip: it isn’t an amount.'
        : split.some(row => parseMoney(row.amount) === null)
          ? 'Enter an amount for each payment.'
          : last.amount < 0
            ? 'The payments come to more than the total.'
            : null;

  const submit = async () => {
    if (wrong) {
      setProblem(wrong);
      return;
    }
    setSending(true);
    setProblem(null);
    try {
      const { number } = await takePayment(businessId, appointmentId, {
        lines: lines.map(({ line, price }) => ({
          serviceId: line.serviceId,
          price: price ?? 0,
        })),
        products: products.map(row => ({
          productId: row.id,
          quantity: row.count ?? 0,
          price: row.unit ?? 0,
        })),
        payments: payments.filter(payment => payment.amount > 0),
        tips: given.map(tip => ({ ...tip, amount: tip.amount ?? 0 })),
        total: totals.total,
      });
      onPaid(number, collected);
    } catch (error) {
      setSending(false);
      if (error instanceof DeskRequestError) {
        setProblem(error.userMessage);
        if (error.type === 'ALREADY_PAID' || error.type === 'TOTAL_CHANGED') {
          onStale();
        }
      } else {
        setProblem('That didn’t save. Check the connection and try again.');
      }
    }
  };

  const change = <T,>(rows: T[], index: number, next: Partial<T>): T[] =>
    rows.map((row, at) => (at === index ? { ...row, ...next } : row));
  const methods = PAY_METHODS.map(each => (
    <option key={each} value={each}>
      {methodName(each, currency)}
    </option>
  ));

  return (
    <form
      className="mt-4"
      onSubmit={event => {
        event.preventDefault();
        submit();
      }}
    >
      <ul className="border-line divide-line divide-y border-y">
        {lines.map(({ line, price }) => (
          <li
            key={line.serviceId}
            className="flex items-center justify-between gap-4 py-3"
          >
            <label
              htmlFor={`price-${line.serviceId}`}
              className="min-w-0 text-sm"
            >
              <span className="text-ink-strong block font-medium">
                {line.name}
              </span>
              <span className="text-ink-muted">
                {line.stylist}
                {price !== null &&
                  price !== line.price &&
                  ` · was ${show(line.price)}`}
              </span>
            </label>
            <Input
              id={`price-${line.serviceId}`}
              inputMode="decimal"
              autoComplete="off"
              className={amountField}
              value={prices[line.serviceId] ?? typed(line.price)}
              error={price === null}
              onChange={event =>
                setPrices(current => ({
                  ...current,
                  [line.serviceId]: event.target.value,
                }))
              }
            />
          </li>
        ))}
        {basket.map((row, index) => (
          <li key={row.id} className="flex items-center gap-2 py-3">
            <span className="text-ink-strong mr-auto min-w-0 text-sm font-medium">
              {row.name}
              <button
                type="button"
                className={cn(textButton, 'block font-normal')}
                onClick={() =>
                  setBasket(rows => rows.filter(each => each.id !== row.id))
                }
                aria-label={`Remove ${row.name}`}
              >
                Remove
              </button>
            </span>
            <Input
              aria-label={`How many: ${row.name}`}
              inputMode="numeric"
              autoComplete="off"
              className="w-14 shrink-0 text-center tabular-nums"
              value={row.quantity}
              error={products[index].count === null}
              onChange={event =>
                setBasket(rows =>
                  change(rows, index, { quantity: event.target.value })
                )
              }
            />
            <Input
              aria-label={`Price of one: ${row.name}`}
              inputMode="decimal"
              autoComplete="off"
              className={amountField}
              value={row.price}
              error={products[index].unit === null}
              onChange={event =>
                setBasket(rows =>
                  change(rows, index, { price: event.target.value })
                )
              }
            />
          </li>
        ))}
      </ul>
      {basket.length < money.products.length && (
        <select
          aria-label="Add a product"
          className={cn(select, 'mt-3')}
          value=""
          onChange={event => {
            const product = money.products.find(
              each => each.id === event.target.value
            );
            if (!product) return;
            setBasket(rows => [
              ...rows,
              {
                id: product.id,
                name: product.name,
                price: typed(product.price),
                quantity: '1',
              },
            ]);
          }}
        >
          <option value="">Add a product…</option>
          {money.products
            .filter(product => !basket.some(row => row.id === product.id))
            .map(product => (
              <option key={product.id} value={product.id}>
                {product.name}, {show(product.price)}
              </option>
            ))}
        </select>
      )}
      {totals.taxes.length > 0 && (
        <dl className="text-ink mt-4 space-y-1 text-sm" data-taxes>
          <div className="flex justify-between">
            <dt>Before tax</dt>
            <dd className="tabular-nums">{show(totals.subtotal)}</dd>
          </div>
          {totals.taxes.map(tax => (
            <div key={tax.id} className="flex justify-between">
              <dt>
                {tax.name} {tax.rate}%
                {tax.taxable !== totals.subtotal && ` on ${show(tax.taxable)}`}
              </dt>
              <dd className="tabular-nums">{show(tax.amount)}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="flex items-baseline justify-between py-4">
        <span className="text-ink-strong font-semibold">Total</span>
        <span
          className="text-ink-strong text-2xl leading-none font-semibold tabular-nums"
          data-total
        >
          {show(totals.total)}
        </span>
      </p>

      <fieldset className="border-line border-t py-4">
        <legend className="sr-only">Tip</legend>
        <div className="space-y-3">
          {tips.map((tip, index) => (
            <div key={index} className="flex flex-wrap items-center gap-2">
              <label
                htmlFor={`tip-${index}`}
                className="text-ink-strong mr-auto text-sm font-medium"
              >
                {index === 0 ? 'Tip' : `Tip ${index + 1}`}
              </label>
              <Input
                id={`tip-${index}`}
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                className={amountField}
                value={tip.amount}
                error={tip.amount !== '' && parseMoney(tip.amount) === null}
                onChange={event =>
                  setTips(rows =>
                    change(rows, index, { amount: event.target.value })
                  )
                }
              />
              {(tip.amount !== '' || index > 0) && (
                <div className="grid w-full grid-cols-2 gap-2">
                  <select
                    aria-label={`Who tip ${index + 1} is for`}
                    className={select}
                    value={tip.staffId}
                    onChange={event =>
                      setTips(rows =>
                        change(rows, index, { staffId: event.target.value })
                      )
                    }
                  >
                    {money.team.map(person => (
                      <option key={person.id} value={person.id}>
                        For {person.name}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={`How tip ${index + 1} was paid`}
                    className={select}
                    value={tip.method ?? method}
                    onChange={event =>
                      setTips(rows =>
                        change(rows, index, {
                          method: event.target.value as PayMethod,
                        })
                      )
                    }
                  >
                    {methods}
                  </select>
                </div>
              )}
            </div>
          ))}
        </div>
        {tips.at(-1)?.amount !== '' && money.team.length > 1 && (
          <button
            type="button"
            className={cn(textButton, 'mt-3')}
            onClick={() =>
              setTips(rows => [
                ...rows,
                {
                  staffId:
                    money.team.find(
                      person => !rows.some(row => row.staffId === person.id)
                    )?.id ?? money.staffId,
                  amount: '',
                  method: null,
                },
              ])
            }
          >
            Tip someone else too
          </button>
        )}
      </fieldset>

      <fieldset className="border-line border-t py-4">
        <legend className="text-ink-strong float-left mb-3 w-full text-sm font-medium">
          Paid with
        </legend>
        <div className="clear-both space-y-3">
          {split.map((row, index) => (
            <div key={index} className="flex items-center gap-2">
              <select
                aria-label={`Payment ${index + 1} method`}
                className={select}
                value={row.method}
                onChange={event =>
                  setSplit(rows =>
                    change(rows, index, {
                      method: event.target.value as PayMethod,
                    })
                  )
                }
              >
                {methods}
              </select>
              <Input
                aria-label={`Payment ${index + 1} amount`}
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                className={amountField}
                value={row.amount}
                error={row.amount !== '' && parseMoney(row.amount) === null}
                onChange={event =>
                  setSplit(rows =>
                    change(rows, index, { amount: event.target.value })
                  )
                }
              />
              <button
                type="button"
                className={textButton}
                onClick={() =>
                  setSplit(rows => rows.filter((_, at) => at !== index))
                }
                aria-label={`Remove payment ${index + 1}`}
              >
                Remove
              </button>
            </div>
          ))}
          {split.length > 0 && (
            <p className="text-ink-soft text-sm tabular-nums">
              The rest, {show(Math.max(0, last.amount))}, with
            </p>
          )}
          <div className="grid grid-cols-[1fr_1fr_1.3fr_1fr] gap-2">
            {PAY_METHODS.map(each => (
              <label
                key={each}
                className="border-line-strong text-ink has-checked:bg-ink-strong has-checked:border-ink-strong has-checked:text-canvas has-focus-visible:outline-focus hover:border-ink-strong flex h-11 cursor-pointer items-center justify-center rounded-lg border text-sm font-medium transition-colors duration-(--duration-fast) has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
              >
                <input
                  type="radio"
                  name="method"
                  value={each}
                  className="sr-only"
                  checked={method === each}
                  onChange={() => setMethod(each)}
                />
                {methodName(each, currency)}
              </label>
            ))}
          </div>
          {split.length < 4 && (
            <button
              type="button"
              className={textButton}
              onClick={() =>
                setSplit(rows => [
                  ...rows,
                  { method: method === 'CASH' ? 'CARD' : 'CASH', amount: '' },
                ])
              }
            >
              {split.length ? 'Add another payment' : 'Split the payment'}
            </button>
          )}
        </div>
      </fieldset>

      <div className="border-line bg-surface-raised sticky bottom-0 border-t pt-4 pb-1">
        <dl className="mb-4 space-y-1" aria-live="polite" data-collect>
          {collect.map(row => (
            <div
              key={row.method}
              className="text-ink flex justify-between text-sm"
            >
              <dt>
                {row.method === 'CARD'
                  ? 'On the card terminal'
                  : methodName(row.method, currency)}
              </dt>
              <dd className="text-ink-strong font-semibold tabular-nums">
                {show(row.amount)}
              </dd>
            </div>
          ))}
          {rounding !== 0 && (
            <p className="text-ink-muted text-xs">
              Cash is rounded to the nearest {smallestCoin(currency)} cents.
            </p>
          )}
        </dl>
        {problem && (
          <p role="alert" className="text-ink-error mb-3 text-sm">
            {problem}
          </p>
        )}
        <Button type="submit" size="lg" className="w-full" loading={sending}>
          {collected > 0 ? `Record ${show(collected)}` : 'Record, nothing owed'}
        </Button>
      </div>
    </form>
  );
}
