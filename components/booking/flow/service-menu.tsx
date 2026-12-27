'use client';

import { formatDuration } from '@/lib/booking/booking-format';
import { priceRange } from '@/lib/booking/visit-price';
import type { BookableService } from '@/lib/services/public-booking-catalogue';
import { Check, Plus } from 'lucide-react';
import { StepHeading } from './step-heading';

interface ServiceMenuProps {
  services: BookableService[];
  basket: BookableService[];
  currency: string;
  maxServices: number;
  /** Book this one (with anything already added) and move on to a time. */
  onChoose: (service: BookableService) => void;
  /** Add it to the visit, or take it out, and stay. */
  onToggle: (service: BookableService) => void;
}

/**
 * Screen one: the salon's menu, read the way a price list on the wall is
 * read. One tap on a service books it and moves on; the round button beside
 * it adds it to the visit instead, for a colour and a cut together.
 */
export function ServiceMenu({
  services,
  basket,
  currency,
  maxServices,
  onChoose,
  onToggle,
}: ServiceMenuProps) {
  // Not Map.groupBy: Safari before 17.4 lacks it.
  const categories = new Map<string, BookableService[]>();
  for (const service of services) {
    categories.set(service.category, [
      ...(categories.get(service.category) ?? []),
      service,
    ]);
  }
  const full = basket.length >= maxServices;

  return (
    <section aria-labelledby="step-service">
      <StepHeading id="step-service">Choose a service</StepHeading>
      {services.length === 0 && (
        <p className="text-ink-soft mt-4">
          Nothing can be booked online right now. Call or email the salon to
          make an appointment.
        </p>
      )}
      {[...categories].map(([category, list]) => (
        <div key={category} className="mt-8 first-of-type:mt-6">
          <h3 className="text-ink-soft mb-1 text-sm font-medium">{category}</h3>
          <ul className="divide-line border-line divide-y border-y">
            {list.map(service => {
              const added = basket.some(item => item.id === service.id);
              const duration = formatDuration(service.duration);
              const price = priceRange(
                service.staff.map(person => person.price),
                currency
              );
              return (
                <li key={service.id} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onChoose(service)}
                    aria-label={`${service.name}, ${duration}, ${price}`}
                    className="hover:bg-surface-sunken focus-visible:outline-focus -mx-3 flex min-h-16 min-w-0 flex-1 items-baseline gap-4 rounded-lg px-3 py-3 text-left transition-colors duration-(--duration-fast) focus-visible:outline-2 focus-visible:-outline-offset-2"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="text-ink-strong block font-medium">
                        {service.name}
                      </span>
                      {service.description && (
                        <span className="text-ink-muted mt-0.5 line-clamp-2 block text-sm">
                          {service.description}
                        </span>
                      )}
                    </span>
                    <span className="text-ink-soft text-sm whitespace-nowrap tabular-nums">
                      {duration}
                    </span>
                    <span className="text-ink-strong min-w-14 text-right font-medium tabular-nums">
                      {price}
                    </span>
                  </button>
                  {maxServices > 1 && (
                    <button
                      type="button"
                      onClick={() => onToggle(service)}
                      aria-pressed={added}
                      disabled={!added && full}
                      aria-label={`Add ${service.name} to this visit`}
                      className={`focus-visible:outline-focus grid size-9 shrink-0 place-items-center rounded-full border transition-colors duration-(--duration-fast) focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-40 pointer-coarse:size-11 ${
                        added
                          ? 'border-ink-strong bg-ink-strong text-canvas'
                          : 'border-line-control text-ink hover:border-ink-strong hover:text-ink-strong'
                      }`}
                    >
                      {added ? (
                        <Check className="size-4" aria-hidden="true" />
                      ) : (
                        <Plus className="size-4" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {maxServices > 1 && full && (
        <p className="text-ink-soft mt-4 text-sm" role="status">
          A visit can hold {maxServices} services. Take one out to add another.
        </p>
      )}
    </section>
  );
}
