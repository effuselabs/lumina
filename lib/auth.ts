import { auth } from '@/auth';
import type { UserWithRelations } from '@/types/database';
import type { BusinessRole } from '@prisma/client';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { prisma } from './prisma';

// Re-export auth for use in other modules
export { auth };

// Get the current session
async function getSession() {
  return await auth();
}

// Get the current user with full relations
export async function getCurrentUser(): Promise<UserWithRelations | null> {
  const session = await getSession();

  if (!session?.user?.id) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    include: {
      businesses: {
        include: {
          business: true,
        },
      },
      staffProfile: {
        include: {
          business: true,
          services: {
            include: {
              service: true,
            },
          },
        },
      },
    },
  });

  return user;
}

/**
 * The signed-in person and the salon at a slug, with their membership of it.
 * Read once per request, however many of the layout, the page and the page's
 * title ask. It decides nothing: `requireBusinessAccess` does.
 */
const readMembership = cache(async (businessSlug: string) => {
  const session = await auth();
  if (!session?.user?.id) return { user: null, found: null };
  const found = await prisma.business.findUnique({
    where: { slug: businessSlug },
    include: {
      users: {
        where: { userId: session.user.id },
        select: { role: true },
      },
    },
  });
  return { user: session.user, found };
});

/**
 * The tenant check for a `/dashboard/[businessSlug]` page. Resolves the slug,
 * proves the signed-in user belongs to that business, and returns the
 * business with the user's role — or redirects:
 *
 * - no session → `/auth/signin`
 * - no such business, or not a member → `/onboarding`. The two are the same
 *   redirect on purpose, so a URL does not reveal whether a business exists.
 * - a role outside `allowedRoles` → back to `/dashboard/<slug>`
 *
 * For pages only. It calls `redirect()`, which throws; in an API route use
 * `authorizeBusinessAccess` from `lib/auth/business-access.ts`, and never call
 * this inside a `try` whose `catch` would swallow the redirect.
 * `__tests__/security/dashboard-page-access.test.ts` holds every dashboard
 * page to it.
 */
export async function requireBusinessAccess(
  businessSlug: string,
  allowedRoles?: BusinessRole[]
) {
  const { user, found } = await readMembership(businessSlug);
  if (!user) {
    redirect('/auth/signin');
  }

  const membership = found?.users[0];
  if (!found || !membership) {
    redirect('/onboarding');
  }

  if (allowedRoles && !allowedRoles.includes(membership.role)) {
    redirect(`/dashboard/${businessSlug}`);
  }

  const { users: _users, ...business } = found;
  return { user, business, role: membership.role };
}
