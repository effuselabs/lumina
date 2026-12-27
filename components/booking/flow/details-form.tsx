'use client';

import type {
  ClientDetails,
  DetailsErrors,
} from '@/lib/booking/client-details';
import { StepHeading } from './step-heading';

export interface DetailsDraft extends ClientDetails {
  notes: string;
  health: string;
  remember: boolean;
  marketingOptIn: boolean;
}

interface DetailsFormProps {
  salonName: string;
  draft: DetailsDraft;
  onChange: (draft: DetailsDraft) => void;
  /** Remembered on this device from a booking before: shown, not asked for. */
  returning: boolean;
  onNotYou: () => void;
  errors: DetailsErrors;
  onSubmit: () => void;
  disabled: boolean;
}

/** The form's id: the summary bar's Book button submits it from outside. */
export const DETAILS_FORM = 'booking-details';

const FIELDS: {
  name: keyof ClientDetails;
  label: string;
  type: string;
  autoComplete: string;
  wide?: boolean;
}[] = [
  {
    name: 'firstName',
    label: 'First name',
    type: 'text',
    autoComplete: 'given-name',
  },
  {
    name: 'lastName',
    label: 'Last name',
    type: 'text',
    autoComplete: 'family-name',
  },
  {
    name: 'email',
    label: 'Email',
    type: 'email',
    autoComplete: 'email',
    wide: true,
  },
  {
    name: 'phone',
    label: 'Phone',
    type: 'tel',
    autoComplete: 'tel',
    wide: true,
  },
];

/** Apart, because only the stylist and managers see the first (#283). */
const NOTES = [
  ['health', 'Allergies and health', 'Only your stylist and managers see it'],
  ['notes', 'Note for the salon', 'Anything they should know'],
] as const;

const field =
  'border-line-control bg-surface text-ink-strong focus:border-ink-strong focus:outline-focus mt-1.5 block h-11 w-full rounded-lg border px-3 text-base focus:outline-2 focus:outline-offset-1 aria-invalid:border-ink-error';

/**
 * Screen three: who is coming. No account, nothing to install; the salon
 * needs a name and a way to reach them. A client who ticked "Remember me"
 * last time sees their details instead of the form. Nothing here asks the
 * server who is already a client (#138).
 */
export function DetailsForm({
  salonName,
  draft,
  onChange,
  returning,
  onNotYou,
  errors,
  onSubmit,
  disabled,
}: DetailsFormProps) {
  const set = <K extends keyof DetailsDraft>(key: K, value: DetailsDraft[K]) =>
    onChange({ ...draft, [key]: value });

  return (
    <section aria-labelledby="step-details">
      <StepHeading id="step-details">Your details</StepHeading>
      <form
        id={DETAILS_FORM}
        noValidate
        onSubmit={event => {
          event.preventDefault();
          onSubmit();
        }}
        className="mt-6"
      >
        <fieldset disabled={disabled} className="space-y-5">
          {returning ? (
            <div className="border-line rounded-xl border p-4">
              <p className="text-ink-strong font-medium">
                {draft.firstName} {draft.lastName}
              </p>
              <p className="text-ink-soft mt-0.5 text-sm break-all">
                {draft.email}
              </p>
              <p className="text-ink-soft text-sm">{draft.phone}</p>
              <button
                type="button"
                onClick={onNotYou}
                className="text-ink-strong decoration-line-strong hover:decoration-ink-strong mt-3 text-sm underline underline-offset-4"
              >
                Not you? Use other details
              </button>
            </div>
          ) : (
            <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
              {FIELDS.map(({ name, label, type, autoComplete, wide }) => (
                <div key={name} className={wide ? 'sm:col-span-2' : ''}>
                  <label
                    htmlFor={`client-${name}`}
                    className="text-ink-strong text-sm font-medium"
                  >
                    {label}
                  </label>
                  <input
                    id={`client-${name}`}
                    name={name}
                    type={type}
                    autoComplete={autoComplete}
                    value={draft[name]}
                    onChange={event => set(name, event.target.value)}
                    aria-invalid={errors[name] ? true : undefined}
                    aria-describedby={
                      errors[name] ? `client-${name}-error` : undefined
                    }
                    className={field}
                  />
                  {errors[name] && (
                    <p
                      id={`client-${name}-error`}
                      className="text-ink-error mt-1.5 text-sm"
                    >
                      {errors[name]}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          <details className="group">
            <summary className="text-ink-strong decoration-line-strong hover:decoration-ink-strong w-fit cursor-pointer list-none text-sm underline underline-offset-4 pointer-coarse:py-3">
              Add allergies or a note
            </summary>
            {NOTES.map(([name, label, hint]) => (
              <div key={name} className="mt-4">
                <label
                  htmlFor={`client-${name}`}
                  className="text-ink-strong text-sm font-medium"
                >
                  {label}
                </label>
                <textarea
                  id={`client-${name}`}
                  maxLength={500}
                  rows={2}
                  value={draft[name]}
                  onChange={event => set(name, event.target.value)}
                  placeholder={hint}
                  className={`${field} h-auto py-2`}
                />
              </div>
            ))}
          </details>

          <div className="space-y-3">
            <Checkbox
              id="client-remember"
              checked={draft.remember}
              onChange={value => set('remember', value)}
            >
              Remember me on this device
            </Checkbox>
            <Checkbox
              id="client-marketing"
              checked={draft.marketingOptIn}
              onChange={value => set('marketingOptIn', value)}
            >
              Email me news and offers from {salonName}
            </Checkbox>
          </div>
        </fieldset>
      </form>
    </section>
  );
}

function Checkbox({
  id,
  checked,
  onChange,
  children,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 pointer-coarse:gap-0">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={event => onChange(event.target.checked)}
        className="accent-ink-strong focus-visible:outline-focus mt-0.5 size-5 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 pointer-coarse:mt-3"
      />
      <label
        htmlFor={id}
        className="text-ink text-sm leading-6 pointer-coarse:grow pointer-coarse:py-2.5 pointer-coarse:pl-3"
      >
        {children}
      </label>
    </div>
  );
}
