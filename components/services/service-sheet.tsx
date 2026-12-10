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
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  MenuRequestError,
  type MenuService,
  type ServiceInput,
  saveMenuService,
} from '@/lib/menu/menu-client';
import { newServiceStylists } from '@/lib/menu/menu-sections';
import type { MenuStylist } from '@/lib/services/service-menu';
import { type ReactNode, useState } from 'react';

export type ServiceOpening =
  { kind: 'new' } | { kind: 'edit'; service: MenuService };

/** The form's own state: numbers stay as typed until saved. */
interface Draft {
  name: string;
  category: string;
  description: string;
  duration: string;
  price: string;
  isOnline: boolean;
  isActive: boolean;
  staffIds: string[];
}

function draftOf(service: MenuService | null, starting: string[]): Draft {
  return service
    ? {
        name: service.name,
        category: service.category ?? '',
        description: service.description ?? '',
        duration: String(service.duration),
        price: String(service.price),
        isOnline: service.isOnline,
        isActive: service.isActive,
        staffIds: service.staffIds,
      }
    : {
        name: '',
        category: '',
        description: '',
        duration: '45',
        price: '',
        isOnline: true,
        isActive: true,
        staffIds: starting,
      };
}

function Field({
  id,
  label,
  hint,
  className,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="text-ink mb-1 block text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="text-ink-soft mt-1 text-xs">
          {hint}
        </p>
      )}
    </div>
  );
}

/**
 * One service, to add or change (#164): what it's called and where it sits
 * on the menu, how long it takes and what it costs, whether clients can book
 * it online, and who does it.
 */
export default function ServiceSheet({
  businessId,
  currency,
  categories,
  stylists,
  opening,
  onClose,
  onSaved,
}: {
  businessId: string;
  currency: string;
  categories: string[];
  stylists: MenuStylist[];
  opening: ServiceOpening | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  return (
    <BottomSheet
      open={opening !== null}
      onOpenChange={open => !open && onClose()}
    >
      {opening && (
        <BottomSheetContent
          dock="right"
          onDragClose={onClose}
          aria-describedby="service-sheet-description"
          className="bg-surface-raised shadow-lit"
          data-service-sheet
        >
          <ServiceForm
            key={opening.kind === 'edit' ? opening.service.id : 'new'}
            businessId={businessId}
            currency={currency}
            categories={categories}
            stylists={stylists}
            service={opening.kind === 'edit' ? opening.service : null}
            onCancel={onClose}
            onSaved={onSaved}
          />
        </BottomSheetContent>
      )}
    </BottomSheet>
  );
}

function ServiceForm({
  businessId,
  currency,
  categories,
  stylists,
  service,
  onCancel,
  onSaved,
}: {
  businessId: string;
  currency: string;
  categories: string[];
  stylists: MenuStylist[];
  service: MenuService | null;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState(() =>
    draftOf(service, newServiceStylists(stylists))
  );
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<MenuRequestError | null>(null);
  const set = (change: Partial<Draft>) =>
    setDraft(current => ({ ...current, ...change }));
  const wrong = (field: string) => problem?.field === field;
  const symbol =
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
    })
      .formatToParts(0)
      .find(part => part.type === 'currency')?.value ?? '$';

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setProblem(null);
    const input: ServiceInput = {
      name: draft.name,
      category: draft.category,
      description: draft.description,
      duration: Number(draft.duration),
      price: draft.price.trim() === '' ? Number.NaN : Number(draft.price),
      isOnline: draft.isOnline,
      isActive: draft.isActive,
      staffIds: draft.staffIds,
    };
    try {
      await saveMenuService(businessId, input, service?.id);
      onSaved();
    } catch (error) {
      const failure =
        error instanceof MenuRequestError
          ? error
          : new MenuRequestError('That didn’t save. Try again.');
      setProblem(failure);
      if (failure.field) {
        document.getElementById(`service-${failure.field}`)?.focus();
      }
    } finally {
      setSaving(false);
    }
  };

  const toggleStylist = (id: string, on: boolean) =>
    set({
      staffIds: on
        ? [...draft.staffIds, id]
        : draft.staffIds.filter(each => each !== id),
    });

  return (
    <form onSubmit={submit} className="flex flex-col gap-6 pb-2" noValidate>
      <header>
        <BottomSheetTitle className="text-xl">
          {service ? service.name : 'Add a service'}
        </BottomSheetTitle>
        <BottomSheetDescription id="service-sheet-description">
          {service
            ? 'Changes show on the booking page at once. Booked visits keep what they were booked at.'
            : 'It shows on the booking page as soon as it’s added, unless it’s for the desk only.'}
        </BottomSheetDescription>
      </header>

      <div className="grid grid-cols-2 gap-3">
        <Field id="service-name" label="Name" className="col-span-2">
          <Input
            id="service-name"
            value={draft.name}
            onChange={event => set({ name: event.target.value })}
            error={wrong('name')}
            aria-describedby={wrong('name') ? 'service-problem' : undefined}
            autoComplete="off"
          />
        </Field>
        <Field
          id="service-category"
          label="Category"
          hint="Services are listed under it, on the menu and the booking page."
          className="col-span-2"
        >
          <Input
            id="service-category"
            value={draft.category}
            onChange={event => set({ category: event.target.value })}
            list="service-categories"
            autoComplete="off"
            aria-describedby="service-category-hint"
          />
          <datalist id="service-categories">
            {categories.map(category => (
              <option key={category} value={category} />
            ))}
          </datalist>
        </Field>
        <Field id="service-duration" label="Length, in minutes">
          <Input
            id="service-duration"
            type="number"
            inputMode="numeric"
            min={5}
            max={600}
            step={5}
            value={draft.duration}
            onChange={event => set({ duration: event.target.value })}
            error={wrong('duration')}
            aria-describedby={wrong('duration') ? 'service-problem' : undefined}
          />
        </Field>
        <Field id="service-price" label={`Price, in ${symbol}`}>
          <Input
            id="service-price"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            value={draft.price}
            onChange={event => set({ price: event.target.value })}
            error={wrong('price')}
            aria-describedby={wrong('price') ? 'service-problem' : undefined}
          />
        </Field>
        <Field
          id="service-description"
          label="Description"
          className="col-span-2"
        >
          <Textarea
            id="service-description"
            rows={2}
            value={draft.description}
            onChange={event => set({ description: event.target.value })}
            placeholder="What’s included, in a line"
          />
        </Field>
      </div>

      <div className="flex flex-col gap-4">
        {(
          [
            [
              'isOnline',
              'Clients can book it online',
              'Off, and only the desk can book it.',
            ],
            [
              'isActive',
              'On the menu',
              'Off, and no one can book it. Past visits keep its name.',
            ],
          ] as const
        ).map(([key, label, note]) => (
          <div key={key} className="flex items-start gap-4">
            <Switch
              id={`service-${key}`}
              checked={draft[key]}
              onCheckedChange={value => set({ [key]: value })}
              aria-describedby={`service-${key}-note`}
            />
            <div>
              <label
                htmlFor={`service-${key}`}
                className="text-ink-strong text-sm font-medium"
              >
                {label}
              </label>
              <p id={`service-${key}-note`} className="text-ink-soft text-sm">
                {note}
              </p>
            </div>
          </div>
        ))}
      </div>

      <fieldset>
        <legend className="text-ink mb-2 text-sm font-medium">
          Who does it
        </legend>
        {stylists.length === 0 ? (
          <p className="text-ink-soft text-sm">
            No one on the team yet. Invite stylists from Staff.
          </p>
        ) : (
          <div
            id="service-staffIds"
            tabIndex={-1}
            className="grid grid-cols-1 gap-2 sm:grid-cols-2"
          >
            {stylists.map(stylist => (
              <div key={stylist.id} className="flex items-center gap-3">
                <Checkbox
                  id={`service-stylist-${stylist.id}`}
                  checked={draft.staffIds.includes(stylist.id)}
                  onCheckedChange={value =>
                    toggleStylist(stylist.id, value === true)
                  }
                />
                <label
                  htmlFor={`service-stylist-${stylist.id}`}
                  className="text-ink text-sm"
                >
                  {stylist.name}
                </label>
              </div>
            ))}
          </div>
        )}
      </fieldset>

      {problem && (
        <p id="service-problem" role="alert" className="text-ink-error text-sm">
          {problem.userMessage}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving}>
          {saving ? 'Saving…' : service ? 'Save changes' : 'Add service'}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
