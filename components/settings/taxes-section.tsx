'use client';

import {
  BottomSheet,
  BottomSheetContent,
  BottomSheetDescription,
  BottomSheetTitle,
} from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { type TaxRule, isTaxed } from '@/lib/sales/taxes';
import { SettingsRequestError } from '@/lib/settings/settings-client';
import { deleteTax, saveTax } from '@/lib/settings/tax-client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Section } from './section';

export interface Taxables {
  services: { id: string; name: string }[];
  products: { id: string; name: string }[];
}

/** "All services, 3 of 5 products", as a line under the tax. */
function covers(tax: TaxRule, { services, products }: Taxables): string {
  const part = (
    kind: 'SERVICE' | 'PRODUCT',
    items: { id: string }[],
    name: string
  ) => {
    const taxed = items.filter(item => isTaxed(tax, kind, item.id)).length;
    const usually = kind === 'SERVICE' ? tax.onServices : tax.onProducts;
    if (taxed === items.length) return usually ? `all ${name}` : null;
    return taxed ? `${taxed} of ${items.length} ${name}` : null;
  };
  const parts = [
    part('SERVICE', services, 'services'),
    part('PRODUCT', products, 'products'),
  ].filter(Boolean);
  if (!parts.length) return 'On nothing yet';
  const text = parts.join(' and ');
  return `On ${text}`;
}

/**
 * The salon's sales taxes (#268), which are the owner's to set: the rate, and
 * what each is charged on. Lumina suggests none, since rates differ by
 * province and by what is sold, and change.
 */
export function TaxesSection({
  businessId,
  taxes,
  taxables,
}: {
  businessId: string;
  taxes: TaxRule[];
  taxables: Taxables;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<{ tax: TaxRule | null } | null>(null);
  const done = () => {
    setOpen(null);
    router.refresh();
  };

  return (
    <Section
      title="Taxes"
      description="Added to the price when you take payment, each on its own line. Check with your accountant which apply to what you do and sell."
    >
      {taxes.length > 0 && (
        <ul className="border-line divide-line mb-4 divide-y border-y">
          {taxes.map(tax => (
            <li
              key={tax.id}
              className="flex items-center justify-between gap-4 py-3"
              data-tax={tax.name}
            >
              <div className="min-w-0">
                <p className="text-ink-strong font-medium tabular-nums">
                  {tax.name} {tax.rate}%
                </p>
                <p className="text-ink-soft text-sm">{covers(tax, taxables)}</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setOpen({ tax })}
                aria-label={`Change ${tax.name}`}
              >
                Change
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Button variant="outline" onClick={() => setOpen({ tax: null })}>
        Add a tax
      </Button>

      <BottomSheet
        open={open !== null}
        onOpenChange={next => !next && setOpen(null)}
      >
        {open && (
          <BottomSheetContent
            dock="right"
            onDragClose={() => setOpen(null)}
            className="bg-surface-raised shadow-lit"
            data-tax-sheet
          >
            <TaxForm
              businessId={businessId}
              tax={open.tax}
              taxables={taxables}
              onDone={done}
              onCancel={() => setOpen(null)}
            />
          </BottomSheetContent>
        )}
      </BottomSheet>
    </Section>
  );
}

function TaxForm({
  businessId,
  tax,
  taxables,
  onDone,
  onCancel,
}: {
  businessId: string;
  tax: TaxRule | null;
  taxables: Taxables;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(tax?.name ?? '');
  const [rate, setRate] = useState(tax ? String(tax.rate) : '');
  const [on, setOn] = useState({
    onServices: tax?.onServices ?? true,
    onProducts: tax?.onProducts ?? true,
    except: tax?.except ?? [],
  });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    try {
      await work();
      onDone();
    } catch (error) {
      setBusy(false);
      setProblem(
        error instanceof SettingsRequestError
          ? error.userMessage
          : 'That didn’t save. Try again.'
      );
    }
  };

  const group = (
    kind: 'SERVICE' | 'PRODUCT',
    title: string,
    items: { id: string; name: string }[]
  ) => {
    const key = kind === 'SERVICE' ? 'onServices' : 'onProducts';
    const ids = new Set(items.map(item => item.id));
    const exceptions = items.filter(item => on.except.includes(item.id));
    return (
      <fieldset className="border-line border-t pt-4">
        <legend className="sr-only">{title}</legend>
        <div className="flex items-center gap-3">
          <Checkbox
            id={`tax-${key}`}
            checked={exceptions.length ? 'indeterminate' : on[key]}
            onCheckedChange={value =>
              setOn(current => ({
                ...current,
                [key]: value === true,
                except: current.except.filter(id => !ids.has(id)),
              }))
            }
          />
          <label
            htmlFor={`tax-${key}`}
            className="text-ink-strong text-sm font-medium"
          >
            All {title.toLowerCase()}, and any you add later
          </label>
        </div>
        {items.length > 0 && (
          <details className="mt-2 ml-7" open={exceptions.length > 0}>
            <summary className="text-ink-soft hover:text-ink-strong focus-visible:outline-focus min-h-6 cursor-pointer text-sm focus-visible:outline-2">
              Choose one by one
            </summary>
            <ul className="mt-2 space-y-2">
              {items.map(item => (
                <li key={item.id} className="flex items-center gap-3">
                  <Checkbox
                    id={`tax-${item.id}`}
                    checked={isTaxed(on, kind, item.id)}
                    onCheckedChange={() =>
                      setOn(current => ({
                        ...current,
                        except: current.except.includes(item.id)
                          ? current.except.filter(id => id !== item.id)
                          : [...current.except, item.id],
                      }))
                    }
                  />
                  <label
                    htmlFor={`tax-${item.id}`}
                    className="text-ink text-sm"
                  >
                    {item.name}
                  </label>
                </li>
              ))}
            </ul>
          </details>
        )}
      </fieldset>
    );
  };

  return (
    <form
      className="flex flex-col gap-5 pb-2"
      noValidate
      onSubmit={event => {
        event.preventDefault();
        run(() =>
          saveTax(
            businessId,
            {
              name,
              rate: rate.trim() === '' ? Number.NaN : Number(rate),
              ...on,
            },
            tax?.id
          )
        );
      }}
    >
      <header>
        <BottomSheetTitle className="text-xl">
          {tax ? tax.name : 'Add a tax'}
        </BottomSheetTitle>
        <BottomSheetDescription>
          {tax
            ? 'This changes sales from now on. Past sales keep what they were charged.'
            : 'It’s added from your next sale on.'}
        </BottomSheetDescription>
      </header>
      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1 text-sm">
          <span className="text-ink font-medium">Name</span>
          <Input
            value={name}
            onChange={event => setName(event.target.value)}
            autoComplete="off"
            aria-describedby="tax-name-hint"
          />
          <span id="tax-name-hint" className="text-ink-soft text-xs">
            As it shows on a sale, such as GST
          </span>
        </label>
        <label className="grid content-start gap-1 text-sm">
          <span className="text-ink font-medium">Rate, in %</span>
          <Input
            type="number"
            inputMode="decimal"
            min={0}
            max={100}
            step="0.001"
            value={rate}
            onChange={event => setRate(event.target.value)}
          />
        </label>
      </div>
      {group('SERVICE', 'Services', taxables.services)}
      {group('PRODUCT', 'Products', taxables.products)}
      {problem && (
        <p role="alert" className="text-ink-error text-sm">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={busy}>
          {tax ? 'Save changes' : 'Add tax'}
        </Button>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        {tax && (
          <Button
            variant="ghost"
            className="ml-auto"
            disabled={busy}
            onClick={() => run(() => deleteTax(businessId, tax.id))}
          >
            Stop charging it
          </Button>
        )}
      </div>
    </form>
  );
}
