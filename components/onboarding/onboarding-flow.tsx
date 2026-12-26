'use client';

import { FirstLight } from '@/components/brand/first-light';
import { WeekRows } from '@/components/schedule/week-rows';
import { fieldBase, fieldTone } from '@/components/ui/field-styles';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  FINANCIAL_MODELS,
  type FinancialModel,
  type OnboardingDraft,
  STEPS,
  type StepErrors,
  backwardsDay,
  onboardingBody,
  startingDraft,
  stepErrors,
} from '@/lib/onboarding/onboarding-draft';
import { COUNTRIES, countryOf, placeFromZone } from '@/lib/onboarding/places';
import { cn } from '@/lib/utils';
import { Check } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';

const select = cn(fieldBase, fieldTone.default, 'h-10 px-3 py-2');

function Field({
  id,
  label,
  hint,
  error,
  className,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('min-w-0', className)}>
      <label
        htmlFor={id}
        className="text-ink-strong mb-1.5 block text-sm font-medium"
      >
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-ink-error mt-1.5 text-sm">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-ink-soft mt-1.5 text-sm">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

/** The describedby for a field: its error when it has one, else its hint. */
function describedBy(id: string, error?: string, hint?: string) {
  if (error) return `${id}-error`;
  return hint ? `${id}-hint` : undefined;
}

/** The question each step asks, with the salon's name once it has one. */
function question(step: number, name: string): string {
  const salon = name.trim() || 'the salon';
  return [
    'What’s the salon called?',
    `Where do clients find ${salon}?`,
    `When is ${salon} open?`,
    'How do clients book?',
  ][step];
}

/**
 * Setting up a salon (#164), four steps after sign-up: its name, where it
 * is, when it's open, and how clients book. Nothing is saved until the last
 * step, which creates the salon in one request and lands on its booking link.
 */
export function OnboardingFlow({ salonName }: { salonName: string }) {
  const [draft, setDraft] = useState<OnboardingDraft>(() =>
    startingDraft(salonName, { country: 'US', timezone: 'America/New_York' })
  );
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<StepErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  // Before hydration a press would submit the bare form and reload the page,
  // losing the name sign-up passed along, so Continue waits for it.
  const [ready, setReady] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  // Where the browser is, known only after hydration: a salon set up in
  // Winnipeg starts on Canada and Central time.
  useEffect(() => {
    const place = placeFromZone(
      Intl.DateTimeFormat().resolvedOptions().timeZone
    );
    setDraft(current => ({ ...current, ...place }));
    setReady(true);
  }, []);

  // A new step is announced by moving to its question.
  useEffect(() => {
    if (moved.current) heading.current?.focus();
    moved.current = true;
  }, [step]);

  const change = (fields: Partial<OnboardingDraft>) => {
    setDraft(current => ({ ...current, ...fields }));
    setErrors(current => {
      const next = { ...current };
      for (const key of Object.keys(fields)) {
        delete next[key as keyof OnboardingDraft];
      }
      return next;
    });
  };

  const country = countryOf(draft.country);
  const last = step === STEPS.length - 1;

  const submit = async () => {
    setSubmitting(true);
    setFailure(null);
    try {
      const response = await fetch('/api/business', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(onboardingBody(draft)),
      });
      const answer: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          answer && typeof answer === 'object' && 'error' in answer
            ? String(answer.error)
            : '';
        throw new Error(
          response.status === 409 && message
            ? message
            : 'The salon wasn’t created. Check your connection and try again.'
        );
      }
      const slug =
        answer &&
        typeof answer === 'object' &&
        'business' in answer &&
        answer.business &&
        typeof answer.business === 'object' &&
        'slug' in answer.business
          ? String(answer.business.slug)
          : null;
      // A full load, so the dashboard reads the new membership.
      window.location.assign(
        slug ? `/dashboard/${slug}/welcome` : '/dashboard'
      );
    } catch (error) {
      setFailure(error instanceof Error ? error.message : String(error));
      setSubmitting(false);
    }
  };

  const next = (event: React.FormEvent) => {
    event.preventDefault();
    const found = stepErrors(step, draft);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      const first = Object.keys(found)[0];
      document
        .getElementById(first === 'week' ? 'onboarding-week' : `salon-${first}`)
        ?.focus();
      return;
    }
    if (last) void submit();
    else setStep(step + 1);
  };

  return (
    <div className="bg-canvas min-h-screen">
      <div className="mx-auto grid max-w-5xl gap-x-16 px-5 pt-8 pb-16 sm:px-8 lg:grid-cols-[13rem_minmax(0,1fr)] lg:pt-16">
        <aside className="mb-8 lg:mb-0">
          <FirstLight size={40} className="mb-6 block lg:mb-10" />
          <p className="text-ink-soft text-sm lg:hidden">
            Step {step + 1} of {STEPS.length}: {STEPS[step]}
          </p>
          <nav aria-label="Setting up the salon" className="hidden lg:block">
            <ol className="border-line border-l">
              {STEPS.map((title, index) => {
                const done = index < step;
                const current = index === step;
                return (
                  <li key={title} className="-ml-px">
                    <button
                      type="button"
                      disabled={!done || submitting}
                      onClick={() => {
                        setErrors({});
                        setStep(index);
                      }}
                      aria-current={current ? 'step' : undefined}
                      className={cn(
                        'focus-visible:outline-focus flex w-full items-center gap-3 border-l-2 py-2.5 pl-4 text-left text-sm focus-visible:outline-2',
                        current
                          ? 'border-gold text-ink-strong font-semibold'
                          : 'border-transparent',
                        done && 'text-ink hover:text-ink-strong',
                        !done && !current && 'text-ink-muted'
                      )}
                    >
                      <span className="w-4 tabular-nums">
                        {done ? (
                          <Check
                            aria-label="Done:"
                            className="text-ink-success h-4 w-4"
                          />
                        ) : (
                          index + 1
                        )}
                      </span>
                      {title}
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
        </aside>

        <div className="max-w-xl min-w-0">
          <form noValidate onSubmit={next}>
            <h1
              ref={heading}
              tabIndex={-1}
              className="font-display text-ink-strong mb-8 text-3xl leading-tight font-normal text-balance outline-none sm:text-4xl"
            >
              {question(step, draft.name)}
            </h1>

            {step === 0 && (
              <div className="grid gap-6">
                <Field id="salon-name" label="Salon name" error={errors.name}>
                  <Input
                    id="salon-name"
                    value={draft.name}
                    autoComplete="organization"
                    error={Boolean(errors.name)}
                    aria-describedby={describedBy('salon-name', errors.name)}
                    onChange={event => change({ name: event.target.value })}
                  />
                </Field>
                <Field
                  id="salon-phone"
                  label="Phone"
                  hint="On your booking page and in clients’ emails. Optional."
                  error={errors.phone}
                >
                  <Input
                    id="salon-phone"
                    type="tel"
                    value={draft.phone}
                    autoComplete="tel"
                    error={Boolean(errors.phone)}
                    aria-describedby={describedBy(
                      'salon-phone',
                      errors.phone,
                      'hint'
                    )}
                    onChange={event => change({ phone: event.target.value })}
                  />
                </Field>
                <Field
                  id="salon-email"
                  label="Salon email"
                  hint="On your booking page, for clients’ questions. Optional."
                  error={errors.email}
                >
                  <Input
                    id="salon-email"
                    type="email"
                    value={draft.email}
                    autoComplete="email"
                    error={Boolean(errors.email)}
                    aria-describedby={describedBy(
                      'salon-email',
                      errors.email,
                      'hint'
                    )}
                    onChange={event => change({ email: event.target.value })}
                  />
                </Field>
              </div>
            )}

            {step === 1 && (
              <div className="grid grid-cols-6 gap-x-4 gap-y-6">
                <Field
                  id="salon-country"
                  label="Country"
                  className="col-span-6"
                >
                  <select
                    id="salon-country"
                    className={select}
                    value={draft.country}
                    onChange={event => {
                      const picked = countryOf(event.target.value);
                      change({
                        country: picked.code,
                        timezone: picked.zones.some(
                          zone => zone.id === draft.timezone
                        )
                          ? draft.timezone
                          : picked.zones[0].id,
                      });
                    }}
                  >
                    {COUNTRIES.map(option => (
                      <option key={option.code} value={option.code}>
                        {option.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field
                  id="salon-address"
                  label="Street address"
                  error={errors.address}
                  className="col-span-6"
                >
                  <Input
                    id="salon-address"
                    value={draft.address}
                    autoComplete="address-line1"
                    error={Boolean(errors.address)}
                    aria-describedby={describedBy(
                      'salon-address',
                      errors.address
                    )}
                    onChange={event => change({ address: event.target.value })}
                  />
                </Field>
                <Field
                  id="salon-city"
                  label="City"
                  error={errors.city}
                  className="col-span-6 sm:col-span-2"
                >
                  <Input
                    id="salon-city"
                    value={draft.city}
                    autoComplete="address-level2"
                    error={Boolean(errors.city)}
                    aria-describedby={describedBy('salon-city', errors.city)}
                    onChange={event => change({ city: event.target.value })}
                  />
                </Field>
                <Field
                  id="salon-state"
                  label={country.regionLabel}
                  error={errors.state}
                  className="col-span-3 sm:col-span-2"
                >
                  <Input
                    id="salon-state"
                    value={draft.state}
                    autoComplete="address-level1"
                    error={Boolean(errors.state)}
                    aria-describedby={describedBy('salon-state', errors.state)}
                    onChange={event => change({ state: event.target.value })}
                  />
                </Field>
                <Field
                  id="salon-zipCode"
                  label={country.postalLabel}
                  error={errors.zipCode}
                  className="col-span-3 sm:col-span-2"
                >
                  <Input
                    id="salon-zipCode"
                    value={draft.zipCode}
                    autoComplete="postal-code"
                    error={Boolean(errors.zipCode)}
                    aria-describedby={describedBy(
                      'salon-zipCode',
                      errors.zipCode
                    )}
                    onChange={event => change({ zipCode: event.target.value })}
                  />
                </Field>
                <Field
                  id="salon-timezone"
                  label="Time zone"
                  hint={`The calendar and booking page keep this time. Prices are in ${country.currency}.`}
                  className="col-span-6"
                >
                  <select
                    id="salon-timezone"
                    className={select}
                    value={draft.timezone}
                    aria-describedby="salon-timezone-hint"
                    onChange={event => change({ timezone: event.target.value })}
                  >
                    {country.zones.map(zone => (
                      <option key={zone.id} value={zone.id}>
                        {zone.label}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            )}

            {step === 2 && (
              <div className="grid gap-8">
                <div
                  id="onboarding-week"
                  tabIndex={-1}
                  aria-describedby={errors.week ? 'week-error' : undefined}
                  className="outline-none"
                >
                  <WeekRows
                    week={draft.week}
                    problemDay={errors.week ? backwardsDay(draft.week) : -1}
                    onChange={(dayOfWeek, day) =>
                      change({
                        week: draft.week.map(current =>
                          current.dayOfWeek === dayOfWeek
                            ? { ...current, ...day }
                            : current
                        ),
                      })
                    }
                    words={{
                      on: 'Open on',
                      off: 'Closed',
                      start: 'opens',
                      end: 'closes',
                    }}
                  />
                  {errors.week && (
                    <p id="week-error" className="text-ink-error mt-2 text-sm">
                      {errors.week}
                    </p>
                  )}
                </div>
                <Toggle
                  id="salon-owner-books"
                  label="I take appointments myself"
                  checked={draft.ownerTakesAppointments}
                  onChange={ownerTakesAppointments =>
                    change({ ownerTakesAppointments })
                  }
                  note={
                    draft.ownerTakesAppointments
                      ? 'Clients can book you during these hours. Your own hours can differ later, on the Staff page.'
                      : 'You run the salon without a chair. Add your team from the Staff page.'
                  }
                />
              </div>
            )}

            {step === 3 && (
              <div className="grid gap-8">
                <Toggle
                  id="salon-online"
                  label="Clients can book online"
                  checked={draft.onlineBooking}
                  onChange={onlineBooking => change({ onlineBooking })}
                  note={
                    draft.onlineBooking
                      ? 'You’ll get a booking link to share once the salon is set up.'
                      : 'Bookings are made at the desk. You can open the link later in Settings.'
                  }
                />
                <Field
                  id="salon-cancellationPolicy"
                  label="Cancellation policy"
                  hint="On your booking page and in clients’ emails. Optional."
                  error={errors.cancellationPolicy}
                >
                  <Textarea
                    id="salon-cancellationPolicy"
                    rows={3}
                    value={draft.cancellationPolicy}
                    error={Boolean(errors.cancellationPolicy)}
                    aria-describedby={describedBy(
                      'salon-cancellationPolicy',
                      errors.cancellationPolicy,
                      'hint'
                    )}
                    onChange={event =>
                      change({ cancellationPolicy: event.target.value })
                    }
                  />
                </Field>
                <fieldset>
                  <legend className="text-ink-strong mb-3 text-sm font-medium">
                    How is your team paid?
                  </legend>
                  <RadioGroup
                    value={draft.financialModel}
                    onValueChange={value =>
                      change({ financialModel: value as FinancialModel })
                    }
                    className="gap-0"
                  >
                    {FINANCIAL_MODELS.map(model => (
                      <label
                        key={model.id}
                        htmlFor={`pay-${model.id}`}
                        className="border-line flex cursor-pointer items-start gap-3 border-t py-3 last:border-b"
                      >
                        <RadioGroupItem
                          id={`pay-${model.id}`}
                          value={model.id}
                          aria-describedby={`pay-${model.id}-line`}
                          className="mt-0.5"
                        />
                        <span>
                          <span className="text-ink-strong block text-sm font-medium">
                            {model.label}
                          </span>
                          <span
                            id={`pay-${model.id}-line`}
                            className="text-ink-soft block text-sm"
                          >
                            {model.line}
                          </span>
                        </span>
                      </label>
                    ))}
                  </RadioGroup>
                </fieldset>
              </div>
            )}

            {failure && (
              <p
                role="alert"
                className="border-line-error bg-tint-error text-ink-error mt-8 rounded-md border px-4 py-3 text-sm"
              >
                {failure}
              </p>
            )}

            <div className="mt-10 flex items-center justify-between gap-4">
              {step > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={submitting}
                  onClick={() => {
                    setErrors({});
                    setStep(step - 1);
                  }}
                >
                  Back
                </Button>
              ) : (
                <span />
              )}
              <Button
                type="submit"
                size="lg"
                disabled={!ready}
                loading={submitting}
              >
                {last ? 'Create the salon' : 'Continue'}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

function Toggle({
  id,
  label,
  note,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  note: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-start gap-4">
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        aria-describedby={`${id}-note`}
      />
      <div>
        <label htmlFor={id} className="text-ink-strong text-sm font-medium">
          {label}
        </label>
        <p
          id={`${id}-note`}
          className="text-ink-soft text-sm"
          aria-live="polite"
        >
          {note}
        </p>
      </div>
    </div>
  );
}
