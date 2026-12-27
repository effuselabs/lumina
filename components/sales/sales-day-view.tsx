'use client';

import { DashboardLayout } from '@/components/dashboard/dashboard-layout';
import { useDesk } from '@/components/desk/desk-context';
import { buttonVariants } from '@/components/ui/button-variants';
import { bookingDays, dayLabels } from '@/lib/booking/booking-days';
import { formatTime } from '@/lib/booking/booking-format';
import { formatCents, methodName } from '@/lib/sales/settle';
import type { SalesDay, TillRecord } from '@/lib/services/till';
import { cn } from '@/lib/utils';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { CloseDay } from './close-day';
import { differenceLabel } from './difference';

const heading = 'text-ink-strong mb-3 text-lg font-semibold';
const cell = 'py-2.5 pl-4 text-right tabular-nums first:pl-0 first:text-left';

function Line({
  label,
  amount,
  strong,
}: {
  label: ReactNode;
  amount: string;
  strong?: boolean;
}) {
  return (
    <div
      className={cn(
        'flex items-baseline justify-between gap-4 py-2',
        strong ? 'text-ink-strong font-semibold' : 'text-ink'
      )}
    >
      <dt>{label}</dt>
      <dd className="tabular-nums">{amount}</dd>
    </div>
  );
}

/**
 * The day sheet (#269): what came in and how, whose tips, and the drawer to
 * count. Any day can be opened, and a closed one reads as it did when it was
 * closed, since nothing sold is ever edited.
 */
export function SalesDayView({
  businessId,
  businessSlug,
  businessName,
  role,
  userName,
  day,
}: {
  businessId: string;
  businessSlug: string;
  businessName: string;
  role: string;
  userName: string;
  day: SalesDay;
}) {
  const router = useRouter();
  const desk = useDesk();
  const { totals, currency } = day;
  const show = (cents: number) => formatCents(cents, currency);
  const base = `/dashboard/${businessSlug}/sales`;
  const hrefFor = (date: string) =>
    date === day.today ? base : `${base}?date=${date}`;
  const step = (days: number) => hrefFor(shift(day.date, days));
  const arrow = buttonVariants({ variant: 'outline', size: 'icon' });
  const isToday = day.date === day.today;
  const nothing = day.sales.length === 0 && totals.methods.length === 0;

  return (
    <DashboardLayout
      businessSlug={businessSlug}
      userRole={role}
      userName={userName}
      businessName={businessName}
    >
      <div className="mx-auto max-w-5xl" data-sales-day={day.date}>
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-ink-muted text-sm">
              {isToday ? 'Today’s sales' : 'Sales'}
              {day.closes.length > 0 && !day.movedSince && ' · Closed'}
            </p>
            <h1 className="font-display text-ink-strong text-3xl leading-tight font-normal">
              {dayLabels(day.date).full}
            </h1>
          </div>
          <nav aria-label="Days" className="flex items-center gap-1">
            <Link href={step(-1)} className={arrow} aria-label="Previous day">
              <ChevronLeft className="size-4" aria-hidden="true" />
            </Link>
            {!isToday && (
              <>
                <Link
                  href={base}
                  className={buttonVariants({ variant: 'outline' })}
                >
                  Today
                </Link>
                <Link href={step(1)} className={arrow} aria-label="Next day">
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Link>
              </>
            )}
            <label className="sr-only" htmlFor="sales-date">
              Go to a day
            </label>
            <input
              id="sales-date"
              type="date"
              value={day.date}
              max={day.today}
              onChange={event =>
                event.target.value && router.push(hrefFor(event.target.value))
              }
              className="border-line-control bg-surface text-ink-strong focus-visible:outline-focus h-10 rounded-md border px-3 text-sm focus-visible:outline-2"
            />
          </nav>
        </header>

        {(day.unpaid.length > 0 || day.unfinished > 0) && (
          <section
            aria-labelledby="loose-ends"
            className="border-line-strong mb-10 border-l-2 pl-4"
            data-loose-ends
          >
            <h2
              id="loose-ends"
              className="text-ink-strong text-sm font-semibold"
            >
              Before you close
            </h2>
            <ul className="mt-1 text-sm">
              {day.unpaid.map(visit => (
                <li
                  key={visit.id}
                  className="flex flex-wrap items-center gap-x-3 py-1"
                >
                  <span className="text-ink">
                    {visit.clientName} is done but not paid.
                  </span>
                  <button
                    type="button"
                    className="text-ink-strong focus-visible:outline-focus min-h-6 underline underline-offset-4 focus-visible:outline-2"
                    onClick={() => desk.pay(visit)}
                    aria-label={`Take payment from ${visit.clientName}`}
                  >
                    Take payment
                  </button>
                </li>
              ))}
              {day.unfinished > 0 && (
                <li className="text-ink py-1">
                  {day.unfinished === 1
                    ? '1 visit is over but not marked done or a no-show.'
                    : `${day.unfinished} visits are over but not marked done or a no-show.`}{' '}
                  <Link
                    href={`/dashboard/${businessSlug}/appointments/calendar?date=${day.date}`}
                    className="text-ink-strong underline underline-offset-4"
                  >
                    Open the calendar
                  </Link>
                </li>
              )}
            </ul>
          </section>
        )}

        <div className="grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="flex min-w-0 flex-col gap-10">
            <section aria-labelledby="by-method" data-by-method>
              <h2 id="by-method" className={heading}>
                What came in
              </h2>
              {nothing ? (
                <p className="border-line text-ink-muted rounded-lg border border-dashed p-6 text-sm">
                  {isToday
                    ? 'No sales yet today. Each payment you take adds up here.'
                    : 'No sales that day.'}
                </p>
              ) : (
                <div
                  className="overflow-x-auto"
                  tabIndex={0}
                  role="region"
                  aria-label="Sales by how they were paid"
                >
                  <table
                    className={cn(
                      'w-full text-sm',
                      totals.refunds > 0 && 'min-w-[24rem]'
                    )}
                  >
                    <thead>
                      <tr className="text-ink-muted border-line border-b text-xs font-medium">
                        <th scope="col" className={cn(cell, 'font-medium')}>
                          Paid with
                        </th>
                        {[
                          'Sales',
                          'Tips',
                          ...(totals.refunds ? ['Refunds'] : []),
                          'In all',
                        ].map(title => (
                          <th
                            key={title}
                            scope="col"
                            className={cn(cell, 'font-medium')}
                          >
                            {title}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {totals.methods.map(row => (
                        <tr
                          key={row.method}
                          className="border-line text-ink border-b"
                        >
                          <th
                            scope="row"
                            className={cn(cell, 'text-ink-strong font-medium')}
                          >
                            {methodName(row.method, currency)}
                          </th>
                          <td className={cell}>{show(row.sales)}</td>
                          <td className={cell}>
                            {row.tips ? show(row.tips) : '–'}
                          </td>
                          {totals.refunds > 0 && (
                            <td className={cell}>
                              {row.refunds ? `−${show(row.refunds)}` : '–'}
                            </td>
                          )}
                          <td
                            className={cn(cell, 'text-ink-strong font-medium')}
                          >
                            {show(row.total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="text-ink-strong font-semibold">
                        <th scope="row" className={cell}>
                          In all
                        </th>
                        <td className={cell}>
                          {show(totals.total - totals.tips + totals.refunds)}
                        </td>
                        <td className={cell}>{show(totals.tips)}</td>
                        {totals.refunds > 0 && (
                          <td className={cell}>{`−${show(totals.refunds)}`}</td>
                        )}
                        <td className={cell} data-day-total>
                          {show(totals.total)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </section>

            {day.sales.length > 0 && (
              <section aria-labelledby="each-sale">
                <h2 id="each-sale" className={heading}>
                  Each sale
                </h2>
                <ul className="border-line divide-line divide-y border-y">
                  {day.sales.map(sale => {
                    const body = (
                      <>
                        <span className="text-ink-muted w-16 shrink-0 text-sm tabular-nums">
                          {formatTime(new Date(sale.takenAt), day.timezone)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="text-ink-strong block truncate font-medium">
                            {sale.clientName}
                          </span>
                          <span className="text-ink-soft block truncate text-sm">
                            Sale {sale.number} · {sale.what}
                          </span>
                        </span>
                        <span
                          className={cn(
                            'shrink-0 text-sm tabular-nums',
                            sale.voided
                              ? 'text-ink-muted'
                              : 'text-ink-strong font-medium'
                          )}
                        >
                          {sale.voided ? 'Voided' : show(sale.total)}
                        </span>
                      </>
                    );
                    const { appointmentId } = sale;
                    const row = 'flex w-full items-center gap-4 py-3 text-left';
                    return (
                      <li key={sale.id} data-sale={sale.number}>
                        {appointmentId ? (
                          <button
                            type="button"
                            className={cn(
                              row,
                              'hover:bg-surface-sunken focus-visible:outline-focus transition-colors duration-(--duration-fast) focus-visible:outline-2'
                            )}
                            onClick={() =>
                              desk.pay({
                                id: appointmentId,
                                clientName: sale.clientName,
                              })
                            }
                          >
                            {body}
                          </button>
                        ) : (
                          <div className={row}>{body}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-10">
            {!nothing && (
              <section aria-labelledby="made-of" className="text-sm">
                <h2 id="made-of" className={heading}>
                  What it’s made of
                </h2>
                <dl
                  className="border-line divide-line-soft divide-y border-y"
                  data-made-of
                >
                  <Line
                    label="Services and products"
                    amount={show(totals.beforeTax)}
                  />
                  {totals.taxes.map(tax => (
                    <Line
                      key={`${tax.name} ${tax.rate}`}
                      label={`${tax.name} ${tax.rate}%`}
                      amount={show(tax.amount)}
                    />
                  ))}
                  {totals.cashRounding !== 0 && (
                    <Line
                      label="Cash rounding"
                      amount={show(totals.cashRounding)}
                    />
                  )}
                  {totals.refunds > 0 && (
                    <Line label="Refunds" amount={`−${show(totals.refunds)}`} />
                  )}
                  {totals.tips > 0 && (
                    <Line label="Tips" amount={show(totals.tips)} />
                  )}
                  <Line label="In all" amount={show(totals.total)} strong />
                </dl>
              </section>
            )}

            {totals.tipsByStylist.length > 0 && (
              <section aria-labelledby="tips" className="text-sm" data-tips>
                <h2 id="tips" className={heading}>
                  Tips
                </h2>
                <dl className="border-line divide-line-soft divide-y border-y">
                  {totals.tipsByStylist.map(row => (
                    <Line
                      key={row.stylist}
                      label={
                        <>
                          <span className="text-ink-strong font-medium">
                            {row.stylist}
                          </span>
                          {row.cash > 0 && row.other > 0 && (
                            <span className="text-ink-muted block">
                              {show(row.cash)} of it in cash
                            </span>
                          )}
                          {row.other === 0 && (
                            <span className="text-ink-muted block">
                              All in cash
                            </span>
                          )}
                        </>
                      }
                      amount={show(row.total)}
                    />
                  ))}
                </dl>
              </section>
            )}

            <section aria-labelledby="till" data-till>
              <h2 id="till" className={heading}>
                The till
              </h2>
              <CloseDay
                // Another day, or another count, starts the form afresh.
                key={`${day.date} ${day.closes.length}`}
                businessId={businessId}
                day={day}
                onClosed={() => router.refresh()}
              />
            </section>

            {day.recent.length > 0 && (
              <section aria-labelledby="closed-days">
                <h2 id="closed-days" className={heading}>
                  Days closed before
                </h2>
                <ul className="border-line divide-line divide-y border-y text-sm">
                  {day.recent.map((close: TillRecord) => (
                    <li key={close.id}>
                      <Link
                        href={hrefFor(close.date)}
                        className="hover:bg-surface-sunken focus-visible:outline-focus flex justify-between gap-4 py-2.5 focus-visible:outline-2"
                      >
                        <span className="text-ink-strong">
                          {dayLabels(close.date).full}
                        </span>
                        <span className="text-ink tabular-nums">
                          {differenceLabel(close.difference, show)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

/** `days` on from a date, or back. */
function shift(date: string, days: number): string {
  if (days >= 0) return bookingDays(date, days + 1)[days].date;
  const noon = new Date(`${date}T12:00:00.000Z`);
  noon.setUTCDate(noon.getUTCDate() + days);
  return noon.toISOString().slice(0, 10);
}
