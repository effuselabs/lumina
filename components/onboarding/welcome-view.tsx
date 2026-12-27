'use client';

import { DashboardLayout } from '@/components/dashboard/dashboard-layout';
import {
  BrandSections,
  type BrandSectionsProps,
} from '@/components/settings/brand-sections';
import { Section } from '@/components/settings/section';
import { buttonVariants } from '@/components/ui/button-variants';
import Link from 'next/link';

interface WelcomeViewProps extends BrandSectionsProps {
  role: string;
  userName: string;
  /** Services clients can book. With none, the menu comes first. */
  bookable: number;
}

/**
 * The end of onboarding: the link clients book the salon at, and how its
 * booking page looks, tried on both kinds of phone. A salon with nothing on
 * its menu can't be booked yet, so that is said first, with the way there.
 */
export function WelcomeView({
  role,
  userName,
  bookable,
  ...brand
}: WelcomeViewProps) {
  const { businessSlug, businessName } = brand;
  return (
    <DashboardLayout
      businessSlug={businessSlug}
      userRole={role}
      userName={userName}
      businessName={businessName}
    >
      <div className="mx-auto max-w-6xl">
        <header className="mb-10 max-w-2xl">
          <h1 className="font-display text-ink-strong text-3xl leading-tight font-normal text-balance sm:text-4xl">
            {businessName} is set up
          </h1>
          <p className="text-ink-soft mt-3">
            This is the link clients book you at, and how your booking page
            looks. Both stay in Settings for whenever you want to change them.
          </p>
        </header>

        <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_23rem]">
          {bookable === 0 && (
            <Section
              title="Add your services"
              description="Clients can book once there’s something to book. Add the services you offer, with how long each takes and what it costs."
            >
              <Link
                href={`/dashboard/${businessSlug}/services`}
                className={buttonVariants({ size: 'lg' })}
              >
                Add services
              </Link>
            </Section>
          )}
          <BrandSections {...brand} />
          <section className="border-line border-t pt-6 lg:col-start-1">
            <Link
              href={`/dashboard/${businessSlug}`}
              className={buttonVariants({ variant: 'outline' })}
            >
              Go to your overview
            </Link>
          </section>
        </div>
      </div>
    </DashboardLayout>
  );
}
