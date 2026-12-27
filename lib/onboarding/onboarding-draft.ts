import {
  DAY_LABELS,
  type WeekDay,
  weekBody,
} from '@/components/schedule/week-rows';
import { z } from '@/lib/validations/browser-zod';
import { countryOf } from './places';

/**
 * A salon being set up: everything onboarding asks, in the order it asks,
 * held in the browser until the last step creates the salon in one request.
 */
export interface OnboardingDraft {
  name: string;
  phone: string;
  email: string;
  country: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
  timezone: string;
  week: WeekDay[];
  ownerTakesAppointments: boolean;
  onlineBooking: boolean;
  cancellationPolicy: string;
  financialModel: FinancialModel;
}

export const FINANCIAL_MODELS = [
  {
    id: 'COMMISSION',
    label: 'Commission',
    line: 'Stylists keep a share of what they take.',
  },
  {
    id: 'CHAIR_RENTAL',
    label: 'Chair rental',
    line: 'Stylists rent their chair and keep what they take.',
  },
  {
    id: 'HOURLY',
    label: 'Hourly',
    line: 'Stylists are paid for their hours.',
  },
  {
    id: 'HYBRID',
    label: 'Base pay and commission',
    line: 'A set wage, with a share of what they take on top.',
  },
] as const;

export type FinancialModel = (typeof FINANCIAL_MODELS)[number]['id'];

/** The four steps, in order: what each is called in the progress line. */
export const STEPS = ['The salon', 'Where', 'Hours', 'Bookings'] as const;

/** Monday to Friday 9 to 6, Saturday 9 to 5, Sunday closed. */
function defaultWeek(): WeekDay[] {
  return Array.from({ length: 7 }, (_, dayOfWeek) => ({
    dayOfWeek,
    isOpen: dayOfWeek !== 0,
    openTime: '09:00',
    closeTime: dayOfWeek === 6 ? '17:00' : '18:00',
  }));
}

export function startingDraft(
  name: string,
  place: { country: string; timezone: string }
): OnboardingDraft {
  return {
    name: name.trim().slice(0, 255),
    phone: '',
    email: '',
    country: place.country,
    address: '',
    city: '',
    state: '',
    zipCode: '',
    timezone: place.timezone,
    week: defaultWeek(),
    ownerTakesAppointments: true,
    onlineBooking: true,
    cancellationPolicy: '',
    financialModel: 'COMMISSION',
  };
}

const optionalEmail = z
  .string()
  .trim()
  .refine(
    value => value === '' || z.email().safeParse(value).success,
    'That email address is missing something'
  );

const stepSchemas = [
  z.object({
    name: z
      .string()
      .trim()
      .min(2, 'Add the salon’s name')
      .max(255, 'Shorten the name to 255 characters'),
    phone: z
      .string()
      .trim()
      .refine(
        value => value === '' || value.replace(/\D/g, '').length >= 7,
        'That phone number is too short'
      ),
    email: optionalEmail,
  }),
  z.object({
    address: z.string().trim().min(3, 'Add the street address'),
    city: z.string().trim().min(2, 'Add the city'),
    state: z.string().trim().min(1, 'Add this part of the address'),
    zipCode: z.string().trim().min(3, 'Add this part of the address'),
  }),
  z.object({
    week: z
      .array(z.object({ isOpen: z.boolean() }))
      .refine(
        week => week.some(day => day.isOpen),
        'Open at least one day, or no one can book'
      ),
  }),
  z.object({
    cancellationPolicy: z
      .string()
      .max(2000, 'Shorten the policy to 2,000 characters'),
  }),
];

export type StepErrors = Partial<Record<keyof OnboardingDraft, string>>;

/** What stops a step from moving on, by field; empty when it can. */
export function stepErrors(step: number, draft: OnboardingDraft): StepErrors {
  const schema = stepSchemas[step];
  if (!schema) return {};
  const errors: StepErrors = {};
  const result = schema.safeParse(draft);
  for (const issue of result.success ? [] : result.error.issues) {
    const field = issue.path[0] as keyof OnboardingDraft;
    errors[field] ??= issue.message;
  }
  const backwards = step === 2 ? backwardsDay(draft.week) : -1;
  if (backwards >= 0) {
    errors.week ??= `${DAY_LABELS[backwards]} closes before it opens`;
  }
  return errors;
}

/** A day whose close isn't after its open, which the API would refuse. */
export function backwardsDay(week: WeekDay[]): number {
  const day = week.find(
    candidate => candidate.isOpen && candidate.closeTime <= candidate.openTime
  );
  return day ? day.dayOfWeek : -1;
}

/** The draft as POST /api/business takes it. */
export function onboardingBody(draft: OnboardingDraft) {
  const trim = (value: string) => value.trim();
  return {
    name: trim(draft.name),
    phone: trim(draft.phone),
    email: trim(draft.email),
    country: draft.country,
    address: trim(draft.address),
    city: trim(draft.city),
    state: trim(draft.state),
    zipCode: trim(draft.zipCode),
    timezone: draft.timezone,
    currency: countryOf(draft.country).currency,
    operatingHours: weekBody(draft.week),
    ownerTakesAppointments: draft.ownerTakesAppointments,
    bookingEnabled: true,
    onlineBooking: draft.onlineBooking,
    cancellationPolicy: trim(draft.cancellationPolicy),
    financialModel: draft.financialModel,
  };
}
