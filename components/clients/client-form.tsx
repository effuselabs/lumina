'use client';

import {
  BottomSheetDescription,
  BottomSheetTitle,
} from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { HEALTH_MAX } from '@/lib/clients/health';
import { displayPhone } from '@/lib/clients/client-lines';
import {
  type ClientCard,
  type ClientDetailsInput,
  ClientRequestError,
  saveClient,
} from '@/lib/clients/clients-client';
import { type ReactNode, useState } from 'react';

function Field({
  id,
  label,
  wide = false,
  children,
}: {
  id: string;
  label: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={wide ? 'col-span-2' : 'col-span-2 sm:col-span-1'}>
      <label htmlFor={id} className="text-ink mb-1 block text-sm font-medium">
        {label}
      </label>
      {children}
    </div>
  );
}

type Field = 'firstName' | 'lastName' | 'phone' | 'email' | 'notes' | 'health';

/** What was in the search box, as a start: digits are a phone, words a name. */
function fromTyped(typed: string): ClientDetailsInput {
  const text = typed.trim();
  const blank: ClientDetailsInput = {
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    notes: '',
    health: '',
    emailMarketing: false,
    smsMarketing: false,
  };
  if (!text) return blank;
  if (/^[\d\s()+.-]+$/.test(text)) return { ...blank, phone: text };
  if (text.includes('@')) return { ...blank, email: text };
  const [first, ...rest] = text.split(/\s+/);
  return { ...blank, firstName: first ?? '', lastName: rest.join(' ') };
}

function fromCard(card: ClientCard): ClientDetailsInput {
  return {
    firstName: card.firstName,
    lastName: card.lastName,
    phone: card.phone ? displayPhone(card.phone) : '',
    email: card.email ?? '',
    notes: card.notes ?? '',
    // Not sent back by someone who wasn't shown it.
    health: card.seesHealth ? (card.health ?? '') : undefined,
    emailMarketing: card.emailMarketing,
    smsMarketing: card.smsMarketing,
  };
}

/**
 * Adding a client to the book, or changing one's details (#164). Marketing
 * starts unticked: consent is asked for, never assumed.
 */
export default function ClientForm({
  businessId,
  card,
  typed,
  onCancel,
  onSaved,
  onOpenClient,
}: {
  businessId: string;
  /** The client being changed; null to add one. */
  card: ClientCard | null;
  typed: string;
  onCancel: () => void;
  onSaved: (clientId: string) => void;
  onOpenClient: (clientId: string) => void;
}) {
  const [details, setDetails] = useState(() =>
    card ? fromCard(card) : fromTyped(typed)
  );
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<ClientRequestError | null>(null);

  const set = (change: Partial<ClientDetailsInput>) =>
    setDetails(current => ({ ...current, ...change }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setProblem(null);
    try {
      onSaved(await saveClient(businessId, details, card?.id));
    } catch (error) {
      const failure =
        error instanceof ClientRequestError
          ? error
          : new ClientRequestError('That didn’t save. Try again.');
      setProblem(failure);
      if (failure.field)
        document.getElementById(`client-${failure.field}`)?.focus();
    } finally {
      setSaving(false);
    }
  };

  const a11y = (key: Field) => ({
    id: `client-${key}`,
    'aria-invalid': problem?.field === key,
    'aria-describedby': problem?.field === key ? 'client-problem' : undefined,
  });
  const text = (key: Exclude<Field, 'notes' | 'health'>) => ({
    value: details[key] ?? '',
    onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
      set({ [key]: event.target.value }),
    error: problem?.field === key,
    autoComplete: 'off',
  });

  return (
    <form onSubmit={submit} className="flex flex-col gap-6 pb-2" noValidate>
      <header>
        <BottomSheetTitle className="text-xl">
          {card ? `Edit ${card.firstName}’s details` : 'Add a client'}
        </BottomSheetTitle>
        <BottomSheetDescription id="client-sheet-description">
          {card
            ? 'Changes show everywhere they’re booked.'
            : 'A first name is enough to start. A phone or email lets you reach them.'}
        </BottomSheetDescription>
      </header>

      <div className="grid grid-cols-2 gap-3">
        <Field id="client-firstName" label="First name">
          <Input
            {...a11y('firstName')}
            id="client-firstName"
            {...text('firstName')}
          />
        </Field>
        <Field id="client-lastName" label="Last name">
          <Input
            {...a11y('lastName')}
            id="client-lastName"
            {...text('lastName')}
          />
        </Field>
        <Field id="client-phone" label="Phone" wide>
          <Input
            {...a11y('phone')}
            id="client-phone"
            type="tel"
            {...text('phone')}
          />
        </Field>
        <Field id="client-email" label="Email" wide>
          <Input
            {...a11y('email')}
            id="client-email"
            type="email"
            {...text('email')}
          />
        </Field>
        <Field id="client-notes" label="Notes" wide>
          <Textarea
            {...a11y('notes')}
            id="client-notes"
            rows={3}
            value={details.notes ?? ''}
            onChange={event => set({ notes: event.target.value })}
            placeholder="Colour formula, how they like it"
          />
        </Field>
        {details.health !== undefined && (
          <Field id="client-health" label="Allergies and health" wide>
            <Textarea
              {...a11y('health')}
              id="client-health"
              rows={2}
              maxLength={HEALTH_MAX}
              value={details.health}
              onChange={event => set({ health: event.target.value })}
              placeholder="Only their stylist, the owner and managers see this"
            />
          </Field>
        )}
      </div>

      <fieldset>
        <legend className="text-ink mb-2 text-sm font-medium">
          Offers and news
        </legend>
        <p className="text-ink-soft mb-2 text-sm">
          Only if they told you yes. Lumina keeps the date.
        </p>
        <div className="flex flex-col gap-2">
          {(
            [
              ['emailMarketing', 'They’re happy to get them by email'],
              ['smsMarketing', 'They’re happy to get them by text'],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="flex items-center gap-3">
              <Checkbox
                id={`client-${key}`}
                checked={details[key]}
                onCheckedChange={value => set({ [key]: value === true })}
              />
              <label htmlFor={`client-${key}`} className="text-ink text-sm">
                {label}
              </label>
            </div>
          ))}
        </div>
      </fieldset>

      {problem && (
        <div id="client-problem" role="alert" className="text-sm">
          <p className="text-ink-error">{problem.userMessage}</p>
          {problem.existingId && (
            <button
              type="button"
              className="text-ink-strong mt-1 underline underline-offset-4"
              onClick={() =>
                problem.existingId && onOpenClient(problem.existingId)
              }
            >
              Open that client
            </button>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving}>
          {saving ? 'Saving…' : card ? 'Save changes' : 'Add client'}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
