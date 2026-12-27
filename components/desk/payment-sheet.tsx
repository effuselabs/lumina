'use client';

import {
  BottomSheet,
  BottomSheetContent,
  BottomSheetDescription,
  BottomSheetTitle,
} from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { announceBooked } from '@/lib/desk/booked';
import { DeskRequestError } from '@/lib/desk/desk-client';
import { type VisitMoney, fetchVisitMoney } from '@/lib/desk/sale-client';
import { formatCents } from '@/lib/sales/settle';
import { X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Checkout } from './checkout';
import type { VisitToPay } from './desk-context';
import { SaleReceipt } from './sale-receipt';

/**
 * A visit's money (#267): what is owed until it is paid, and after that the
 * sale, with the ways to put it right. Lumina keeps the record; the card
 * goes through the salon's own terminal and the cash into its own till.
 */
export default function PaymentSheet({
  businessId,
  open,
  visit,
  onOpenChange,
}: {
  businessId: string;
  open: boolean;
  visit: VisitToPay;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [money, setMoney] = useState<VisitMoney | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setFailure(null);
    fetchVisitMoney(businessId, visit.id, controller.signal)
      .then(setMoney)
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setFailure(
          error instanceof DeskRequestError
            ? error.userMessage
            : 'This visit couldn’t be loaded. Check the connection and try again.'
        );
      });
    return () => controller.abort();
  }, [businessId, visit.id, revision]);

  /** The money changed: read it again here, and on the page behind. */
  const changed = () => {
    setRevision(value => value + 1);
    announceBooked();
    router.refresh();
  };

  const sale = money?.sales.find(each => !each.voided);
  const voided = money?.sales.filter(each => each.voided) ?? [];

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange}>
      <BottomSheetContent
        dock="right"
        onDragClose={() => onOpenChange(false)}
        className="bg-surface-raised shadow-lit"
        data-payment-sheet
      >
        <header className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <BottomSheetTitle className="text-xl">
              {sale ? `Sale ${sale.number}` : 'Take payment'}
            </BottomSheetTitle>
            <BottomSheetDescription>{visit.clientName}</BottomSheetDescription>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close"
            className="text-ink-muted hover:text-ink-strong hover:bg-surface-sunken focus-visible:outline-focus -mt-1 -mr-2 rounded-md p-2 focus-visible:outline-2"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>

        {failure ? (
          <div role="alert" className="text-ink-soft py-6 text-sm">
            <p>{failure}</p>
            <Button
              variant="outline"
              className="mt-3"
              onClick={() => setRevision(value => value + 1)}
            >
              Try again
            </Button>
          </div>
        ) : !money ? (
          <div aria-busy="true" className="space-y-4 py-6">
            <Skeleton className="h-10 w-full rounded-lg" />
            <Skeleton className="h-24 w-full rounded-lg" />
            <span className="sr-only">Loading what is owed</span>
          </div>
        ) : sale ? (
          <SaleReceipt
            businessId={businessId}
            sale={sale}
            currency={money.currency}
            timezone={money.timezone}
            receipt={money.receipt}
            onChanged={changed}
          />
        ) : (
          <Checkout
            businessId={businessId}
            appointmentId={visit.id}
            money={money}
            onStale={() => setRevision(value => value + 1)}
            onPaid={(number, collected) => {
              toast.success(
                `Sale ${number} recorded: ${formatCents(collected, money.currency)}`
              );
              onOpenChange(false);
              announceBooked();
              router.refresh();
            }}
          />
        )}

        {voided.length > 0 && (
          <ul className="border-line text-ink-muted mt-6 space-y-1 border-t pt-4 text-sm">
            {voided.map(each => (
              <li key={each.id}>
                Sale {each.number} for{' '}
                {formatCents(each.total, money?.currency ?? 'CAD')} was voided
                {each.voided?.by && ` by ${each.voided.by}`}:{' '}
                {each.voided?.reason}
              </li>
            ))}
          </ul>
        )}
      </BottomSheetContent>
    </BottomSheet>
  );
}
