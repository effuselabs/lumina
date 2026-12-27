'use client';

import {
  BottomSheet,
  BottomSheetContent,
  BottomSheetDescription,
  BottomSheetTitle,
} from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { formatMoney } from '@/lib/booking/booking-format';
import { MenuRequestError, saveProduct } from '@/lib/menu/menu-client';
import type { ShelfProduct } from '@/lib/services/product-list';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

/**
 * What the salon sells off the shelf (#268), under the menu it belongs with:
 * a name and a price, ready to add to a sale when taking payment. Clients
 * don't see these on the booking page.
 */
export function ProductSection({
  businessId,
  currency,
  managing,
  products,
}: {
  businessId: string;
  currency: string;
  managing: boolean;
  products: ShelfProduct[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState<{ product: ShelfProduct | null } | null>(
    null
  );
  if (!managing && products.length === 0) return null;
  const listed = [...products].sort(
    (a, b) => Number(b.isActive) - Number(a.isActive)
  );

  return (
    <section
      aria-labelledby="products"
      className="border-line mb-12 border-t pt-8"
      data-products
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 id="products" className="text-ink-strong text-lg font-semibold">
            Products
          </h2>
          <p className="text-ink-soft text-sm">
            Sold at the desk, added when you take payment.
          </p>
        </div>
        {managing && (
          <Button variant="outline" onClick={() => setOpen({ product: null })}>
            Add a product
          </Button>
        )}
      </div>
      <ul>
        {listed.map(product => {
          const body = (
            <span className="flex items-baseline gap-3">
              <span className="text-ink-strong font-medium">
                {product.name}
              </span>
              {!product.isActive && (
                <span className="text-ink-soft text-sm">Not sold now</span>
              )}
              <span
                aria-hidden="true"
                className="border-line min-w-6 flex-1 translate-y-[-0.25em] border-b border-dotted"
              />
              <span className="text-ink-strong w-16 shrink-0 text-right tabular-nums">
                {formatMoney(product.price, currency)}
              </span>
            </span>
          );
          return (
            <li key={product.id} data-product={product.name}>
              {managing ? (
                <button
                  type="button"
                  onClick={() => setOpen({ product })}
                  className="hover:bg-surface-sunken focus-visible:outline-focus block w-full px-1 py-3 text-left transition-colors duration-(--duration-fast) focus-visible:outline-2"
                >
                  {body}
                </button>
              ) : (
                <div className="px-1 py-3">{body}</div>
              )}
            </li>
          );
        })}
      </ul>

      <BottomSheet
        open={open !== null}
        onOpenChange={next => !next && setOpen(null)}
      >
        {open && (
          <BottomSheetContent
            dock="right"
            onDragClose={() => setOpen(null)}
            className="bg-surface-raised shadow-lit"
            data-product-sheet
          >
            <ProductForm
              businessId={businessId}
              product={open.product}
              onCancel={() => setOpen(null)}
              onSaved={() => {
                setOpen(null);
                router.refresh();
              }}
            />
          </BottomSheetContent>
        )}
      </BottomSheet>
    </section>
  );
}

function ProductForm({
  businessId,
  product,
  onCancel,
  onSaved,
}: {
  businessId: string;
  product: ShelfProduct | null;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(product?.name ?? '');
  const [price, setPrice] = useState(product ? String(product.price) : '');
  const [isActive, setIsActive] = useState(product?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setProblem(null);
    try {
      await saveProduct(
        businessId,
        {
          name,
          price: price.trim() === '' ? Number.NaN : Number(price),
          isActive,
        },
        product?.id
      );
      onSaved();
    } catch (error) {
      setSaving(false);
      setProblem(
        error instanceof MenuRequestError
          ? error.userMessage
          : 'That didn’t save. Try again.'
      );
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5 pb-2" noValidate>
      <header>
        <BottomSheetTitle className="text-xl">
          {product ? product.name : 'Add a product'}
        </BottomSheetTitle>
        <BottomSheetDescription>
          {product
            ? 'Past sales keep the name and price they had.'
            : 'You can add it to a sale as soon as it’s here.'}
        </BottomSheetDescription>
      </header>
      <div className="grid grid-cols-[2fr_1fr] gap-3">
        <label className="text-ink grid gap-1 text-sm font-medium">
          Name
          <Input
            value={name}
            onChange={event => setName(event.target.value)}
            autoComplete="off"
          />
        </label>
        <label className="text-ink grid gap-1 text-sm font-medium">
          Price
          <Input
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            value={price}
            onChange={event => setPrice(event.target.value)}
          />
        </label>
      </div>
      {product && (
        <div className="flex items-center gap-4">
          <Switch
            id="product-active"
            checked={isActive}
            onCheckedChange={setIsActive}
          />
          <label
            htmlFor="product-active"
            className="text-ink-strong text-sm font-medium"
          >
            Sold at the desk
          </label>
        </div>
      )}
      {problem && (
        <p role="alert" className="text-ink-error text-sm">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={saving}>
          {product ? 'Save changes' : 'Add product'}
        </Button>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
