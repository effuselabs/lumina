'use client';

import {
  type ClientDetails,
  type DetailsErrors,
  checkDetails,
  forgetDetails,
  rememberDetails,
  rememberedDetails,
} from '@/lib/booking/client-details';
import {
  type Booked,
  BookingRequestError,
  type Slot,
  bookAppointment,
  fetchAvailability,
} from '@/lib/booking/public-booking-client';
import { priceRange, priceWith } from '@/lib/booking/visit-price';
import type { BookableService } from '@/lib/services/public-booking-catalogue';
import { useViewTransition } from '@/hooks/use-view-transition';
import type { LogoPlate } from '@/lib/branding/logo-plate';
import { useCallback, useEffect, useState } from 'react';
import { BookingTicket } from './booking-ticket';
import { DETAILS_FORM, type DetailsDraft, DetailsForm } from './details-form';
import { ServiceMenu } from './service-menu';
import { SummaryBar } from './summary-bar';
import { TimePicker } from './time-picker';

/** What the flow needs to know about the salon, from the server. */
export interface Salon {
  id: string;
  name: string;
  timezone: string;
  currency: string;
  address?: string;
  city?: string;
  phone?: string;
  logo?: string;
  logoPlate?: LogoPlate;
  preset: string;
  band: { light: string; dark: string };
  maxServices: number;
}

interface BookingFlowProps {
  salon: Salon;
  services: BookableService[];
  days: string[];
  closedDays: string[];
}

type Step = 'service' | 'time' | 'details' | 'booked';

const EMPTY: DetailsDraft = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  notes: '',
  remember: false,
  marketingOptIn: false,
};

/**
 * Booking in three screens (P5, #158): a service, a time, who is coming.
 * The separate review step is gone; the summary bar holds the visit as it
 * grows, and its button books it. A new client books in five taps and a
 * returning one in three (e2e/book-taps.spec.ts holds both).
 *
 * The services arrive rendered from the server; only the times are fetched
 * here, a day at a time.
 */
export function BookingFlow({
  salon,
  services,
  days,
  closedDays,
}: BookingFlowProps) {
  const transition = useViewTransition();
  const [step, setStep] = useState<Step>('service');
  const [basket, setBasket] = useState<BookableService[]>([]);
  const [stylist, setStylist] = useState<string | null>(null);
  const [day, setDay] = useState(days[0]);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [draft, setDraft] = useState<DetailsDraft>(EMPTY);
  const [returning, setReturning] = useState(false);
  const [errors, setErrors] = useState<DetailsErrors>({});
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [booked, setBooked] = useState<Booked | null>(null);

  // Read after hydration: the server cannot see this device's storage.
  useEffect(() => {
    const remembered = rememberedDetails(salon.id);
    if (remembered) {
      setDraft(current => ({ ...current, ...remembered, remember: true }));
      setReturning(true);
    }
  }, [salon.id]);

  // Each screen starts at its heading, which a screen reader announces.
  useEffect(() => {
    if (step === 'booked') return; // The ticket focuses its own heading.
    if (step === 'service' && !booked && basket.length === 0) return;
    document
      .querySelector<HTMLElement>('[data-step-heading]')
      ?.focus({ preventScroll: false });
    // Only when the screen changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  // Who can do every service in the visit.
  const stylists = basket.length
    ? basket
        .map(service => service.staff)
        .reduce((common, staff) =>
          common.filter(person => staff.some(other => other.id === person.id))
        )
        .map(({ id, displayName }) => ({
          id,
          displayName,
          price: priceWith(basket, id),
        }))
    : [];

  const go = (next: Step, change?: () => void) =>
    transition(() => {
      change?.();
      setStep(next);
    });

  const choose = (service: BookableService) =>
    go('time', () => {
      setBasket(current =>
        current.some(item => item.id === service.id)
          ? current
          : [...current, service].slice(0, salon.maxServices)
      );
      setSlot(null);
      setStylist(null);
    });

  const toggle = (service: BookableService) =>
    setBasket(current =>
      current.some(item => item.id === service.id)
        ? current.filter(item => item.id !== service.id)
        : [...current, service]
    );

  const pick = (chosen: Slot, from: HTMLElement) => {
    preloadDisplayFont();
    // The tapped time and the bar's time share a name, so one becomes the
    // other. Named only now: two elements may not share one at rest.
    from.style.setProperty('view-transition-name', 'booking-time');
    go('details', () => {
      setSlot(chosen);
      setNotice(null);
      setFailure(null);
    });
  };

  const changeDay = useCallback((next: string) => setDay(next), []);

  const minutes = basket.reduce((sum, service) => sum + service.duration, 0);
  const serviceKey = basket.map(service => service.id).join(',');
  const findTimes = useCallback(
    (date: string, staffId: string | null, signal: AbortSignal) =>
      fetchAvailability(
        salon.id,
        {
          serviceIds: serviceKey.split(','),
          duration: minutes,
          date,
          staffId,
        },
        signal
      ),
    [salon.id, serviceKey, minutes]
  );

  const book = async () => {
    if (!slot) return;
    const found = returning ? {} : checkDetails(draft);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      const first = Object.keys(found)[0];
      document.getElementById(`client-${first}`)?.focus();
      return;
    }
    setSending(true);
    setFailure(null);
    try {
      const details: ClientDetails = {
        firstName: draft.firstName.trim(),
        lastName: draft.lastName.trim(),
        email: draft.email.trim(),
        phone: draft.phone.trim(),
      };
      const result = await bookAppointment(salon.id, {
        serviceIds: basket.map(service => service.id),
        slot,
        client: {
          ...details,
          notes: draft.notes.trim() || undefined,
          marketingOptIn: draft.marketingOptIn,
        },
      });
      if (draft.remember) rememberDetails(salon.id, details);
      else forgetDetails(salon.id);
      go('booked', () => setBooked(result));
    } catch (error) {
      if (error instanceof BookingRequestError && error.timeTaken) {
        go('time', () => {
          setSlot(null);
          setNotice(
            'Someone booked that time a moment ago. Choose another; your details are kept.'
          );
        });
      } else {
        if (error instanceof BookingRequestError && error.price !== undefined) {
          setSlot({ ...slot, totalPrice: error.price });
        }
        setFailure(
          error instanceof BookingRequestError
            ? error.userMessage
            : 'Your booking did not go through. Check your connection and try again.'
        );
      }
    } finally {
      setSending(false);
    }
  };

  const startOver = () =>
    go('service', () => {
      setBasket([]);
      setSlot(null);
      setBooked(null);
      setStylist(null);
      setDay(days[0]);
    });

  if (step === 'booked' && booked) {
    return (
      <BookingTicket booked={booked} salon={salon} onBookAnother={startOver} />
    );
  }

  const chosen = stylists.filter(({ id }) => !stylist || id === stylist);

  return (
    <div>
      {step === 'service' && (
        <ServiceMenu
          services={services}
          basket={basket}
          currency={salon.currency}
          maxServices={salon.maxServices}
          onChoose={choose}
          onToggle={toggle}
        />
      )}
      {step === 'time' && (
        <TimePicker
          find={findTimes}
          currency={salon.currency}
          timezone={salon.timezone}
          stylists={stylists}
          stylist={stylist}
          onStylist={setStylist}
          days={days}
          closedDays={closedDays}
          day={day}
          onDay={changeDay}
          onPick={pick}
          back={{ label: 'Change service', onClick: () => go('service') }}
          notice={notice}
        />
      )}
      {step === 'details' && (
        <DetailsForm
          salonName={salon.name}
          draft={draft}
          onChange={setDraft}
          returning={returning}
          onNotYou={() => {
            forgetDetails(salon.id);
            setReturning(false);
            setDraft(EMPTY);
          }}
          errors={errors}
          onSubmit={book}
          disabled={sending}
        />
      )}

      {basket.length > 0 && (
        <SummaryBar
          basket={basket}
          price={priceRange(
            step === 'details' && slot
              ? [slot.totalPrice]
              : chosen.length
                ? chosen.map(({ price }) => price)
                : [priceWith(basket, '')],
            salon.currency
          )}
          timezone={salon.timezone}
          slot={step === 'details' ? slot : null}
          onChangeTime={() => go('time', () => setSlot(null))}
          action={
            step === 'service'
              ? { label: 'Choose a time', onClick: () => go('time') }
              : step === 'details'
                ? {
                    label: 'Book appointment',
                    form: DETAILS_FORM,
                    loading: sending,
                  }
                : undefined
          }
          note={step === 'details' ? 'No account or app needed' : undefined}
          error={failure}
        />
      )}
    </div>
  );
}

/**
 * Fraunces draws the ticket's date, and is never preloaded on /book. Fetched
 * once a time is chosen, so it is ready by the time the ticket shows; with
 * `font-display: optional`, a late font is simply not used, so it can never
 * shift the layout.
 */
function preloadDisplayFont() {
  const family = getComputedStyle(document.documentElement)
    .getPropertyValue('--font-fraunces')
    .trim();
  if (family) document.fonts?.load(`40px ${family}`).catch(() => {});
}
