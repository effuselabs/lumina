import { displayFont } from '@/app/fonts/display';
import { auth } from '@/auth';
import { FirstLight } from '@/components/brand/first-light';
import { prisma } from '@/lib/prisma';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';

export const metadata = { title: 'Your salons' };

const ROLE = { OWNER: 'Owner', MANAGER: 'Manager', STAFF: 'Stylist' } as const;

/**
 * Where signing in lands. With one salon it goes straight there, and with none
 * to setting one up. Someone who works at two is asked which (#276), and the
 * switch in the dashboard's header comes back here.
 */
export default async function SalonsPage() {
  const session = await auth();
  if (!session?.user?.id) redirect('/auth/signin');

  const memberships = await prisma.businessUser.findMany({
    where: { userId: session.user.id },
    select: {
      role: true,
      business: { select: { id: true, name: true, slug: true, city: true } },
    },
    orderBy: { createdAt: 'asc' },
  });

  if (memberships.length === 0) redirect('/onboarding');
  if (memberships.length === 1) {
    redirect(`/dashboard/${memberships[0].business.slug}`);
  }

  return (
    <main
      id="main-content"
      className={`bg-canvas flex min-h-dvh flex-col items-center px-4 pt-[18vh] pb-12 ${displayFont}`}
    >
      <div className="w-full max-w-md">
        <FirstLight size={32} />
        <h1 className="font-display text-ink-strong mt-6 mb-6 text-3xl leading-tight font-normal">
          Which salon?
        </h1>
        <ul className="border-line divide-line divide-y border-y">
          {memberships.map(({ role, business }) => (
            <li key={business.id}>
              <Link
                href={`/dashboard/${business.slug}`}
                className="hover:bg-surface-sunken focus-visible:outline-focus flex items-center gap-4 px-1 py-4 transition-colors duration-(--duration-fast) focus-visible:outline-2"
              >
                <span className="min-w-0 flex-1">
                  <span className="text-ink-strong block truncate font-medium">
                    {business.name}
                  </span>
                  <span className="text-ink-soft block truncate text-sm">
                    {[ROLE[role], business.city].filter(Boolean).join(', ')}
                  </span>
                </span>
                <ChevronRight
                  className="text-ink-muted size-4 shrink-0"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
