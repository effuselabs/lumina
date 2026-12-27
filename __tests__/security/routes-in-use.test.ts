import { existsSync, readFileSync, readdirSync } from 'fs';
import { dirname, join, normalize, relative, sep } from 'path';
import { preProcessFile } from 'typescript';

/**
 * Every API route has a screen that calls it.
 *
 * Twenty-eight of sixty-three had none (#265), and each had to be protected and
 * kept working for nobody. knip can't see them, because Next.js serves every
 * route file and so knip counts them all as used.
 *
 * A route that loses its last caller fails here. So does one whose caller is
 * itself drawn by no page, which is how the old payment routes lasted.
 */

/** Each route, and the file in the app that calls it. */
const CALLED_BY: Record<string, string> = {
  '/api/auth/forgot-password':
    'app/auth/forgot-password/forgot-password-form.tsx',
  '/api/auth/reset-password': 'app/auth/reset-password/reset-password-form.tsx',
  '/api/auth/register': 'components/auth/signup-form.tsx',
  '/api/business': 'components/onboarding/onboarding-flow.tsx',
  '/api/businesses/[businessId]/clients': 'lib/clients/clients-client.ts',
  '/api/businesses/[businessId]/clients/[clientId]':
    'lib/clients/clients-client.ts',
  '/api/businesses/[businessId]/closed-dates':
    'lib/schedule/schedule-client.ts',
  '/api/businesses/[businessId]/desk': 'lib/desk/desk-client.ts',
  '/api/businesses/[businessId]/desk/appointments/[appointmentId]':
    'lib/desk/desk-client.ts',
  '/api/businesses/[businessId]/desk/appointments/[appointmentId]/sale':
    'lib/desk/sale-client.ts',
  '/api/businesses/[businessId]/clients/import':
    'lib/clients/clients-client.ts',
  '/api/businesses/[businessId]/export': 'lib/settings/settings-client.ts',
  '/api/businesses/[businessId]/desk/availability': 'lib/desk/desk-client.ts',
  '/api/businesses/[businessId]/desk/clients': 'lib/desk/desk-client.ts',
  '/api/businesses/[businessId]/desk/day': 'lib/desk/desk-client.ts',
  '/api/businesses/[businessId]/invitations': 'lib/staff/invitations-client.ts',
  '/api/businesses/[businessId]/invitations/[invitationId]':
    'lib/staff/invitations-client.ts',
  '/api/businesses/[businessId]/notifications':
    'components/notifications/notifications-popover.tsx',
  '/api/businesses/[businessId]/products': 'lib/menu/menu-client.ts',
  '/api/businesses/[businessId]/products/[productId]':
    'lib/menu/menu-client.ts',
  '/api/businesses/[businessId]/sales/[saleId]': 'lib/desk/sale-client.ts',
  '/api/businesses/[businessId]/sales/[saleId]/receipt':
    'lib/desk/sale-client.ts',
  '/api/businesses/[businessId]/search': 'components/desk/command-menu.tsx',
  '/api/businesses/[businessId]/services': 'lib/menu/menu-client.ts',
  '/api/businesses/[businessId]/services/[serviceId]':
    'lib/menu/menu-client.ts',
  '/api/businesses/[businessId]/settings': 'lib/settings/settings-client.ts',
  '/api/businesses/[businessId]/settings/hours':
    'lib/settings/settings-client.ts',
  '/api/businesses/[businessId]/settings/logo':
    'lib/settings/settings-client.ts',
  '/api/businesses/[businessId]/staff': 'lib/staff/invitations-client.ts',
  '/api/businesses/[businessId]/staff/[staffId]':
    'lib/staff/invitations-client.ts',
  '/api/businesses/[businessId]/staff/[staffId]/hours':
    'lib/settings/settings-client.ts',
  '/api/businesses/[businessId]/staff/[staffId]/time-away':
    'lib/schedule/schedule-client.ts',
  '/api/businesses/[businessId]/staff/[staffId]/time-away/[awayId]':
    'lib/schedule/schedule-client.ts',
  '/api/businesses/[businessId]/taxes': 'lib/settings/tax-client.ts',
  '/api/businesses/[businessId]/taxes/[taxId]': 'lib/settings/tax-client.ts',
  '/api/businesses/[businessId]/till': 'lib/till/till-client.ts',
  '/api/public/booking/[businessId]/availability':
    'lib/booking/public-booking-client.ts',
  '/api/public/booking/[businessId]/book':
    'lib/booking/public-booking-client.ts',
  '/api/public/booking/[businessId]/csrf-token': 'lib/booking/csrf-token.ts',
  '/api/public/emails/[client]':
    'components/booking/visit/email-choices-form.tsx',
  '/api/public/visit/[visit]': 'lib/booking/visit-client.ts',
  '/api/public/visit/[visit]/times': 'lib/booking/visit-client.ts',
  '/api/staff/invite/accept': 'lib/staff/invitations-client.ts',
  '/api/staff/invite/verify': 'lib/staff/invitations-client.ts',
};

/** Called by something other than this app's own screens. */
const CALLED_FROM_OUTSIDE: Record<string, string> = {
  '/api/auth/[...nextauth]': 'NextAuth’s own browser code',
  '/api/auth/signout': 'NextAuth’s signOut(), which this route stands in for',
  '/api/cron/reminders': 'a scheduler, with CRON_SECRET (#195)',
  '/api/health': 'Railway, before it switches to a new release',
};

/**
 * No screen yet, and kept because the issue beside each finishes it. This list
 * only shrinks: don't add a route here, add it with the screen that needs it.
 */
const WAITING_FOR_A_SCREEN: Record<string, string> = {
  '/api/gdpr/delete': 'the only way to delete one client’s records (#71)',
  '/api/gdpr/export': 'the only way to hand one client their records (#71)',
};

const ROOT = process.cwd();
const toPosix = (file: string) => relative(ROOT, file).split(sep).join('/');

function filesIn(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory()
      ? filesIn(join(dir, entry.name))
      : [join(dir, entry.name)]
  );
}

const pathnameOf = (file: string) =>
  `/${file.replace(/^app\//, '').replace(/\/route\.ts$/, '')}`;

/** The file an import names, or nothing for a package. */
function resolve(from: string, name: string): string | undefined {
  const base = name.startsWith('@/')
    ? name.slice(2)
    : name.startsWith('.')
      ? normalize(join(dirname(from), name))
          .split(sep)
          .join('/')
      : undefined;
  if (!base) return undefined;
  return ['.ts', '.tsx', '/index.ts', '/index.tsx']
    .map(end => base + end)
    .find(file => existsSync(join(ROOT, file)));
}

/** Everything the pages and layouts pull in, however indirectly. */
function drawnByPages(): Set<string> {
  const waiting = filesIn('app')
    .map(file => toPosix(join(ROOT, file)))
    .filter(file => /\.tsx$/.test(file));
  const seen = new Set<string>();
  while (waiting.length) {
    const file = waiting.pop() as string;
    if (seen.has(file)) continue;
    seen.add(file);
    const source = readFileSync(join(ROOT, file), 'utf8');
    for (const { fileName } of preProcessFile(source).importedFiles) {
      const found = resolve(file, fileName);
      if (found) waiting.push(found);
    }
  }
  return seen;
}

describe('API routes', () => {
  const routes = filesIn(join('app', 'api'))
    .map(file => toPosix(join(ROOT, file)))
    .filter(file => file.endsWith('/route.ts'))
    .map(pathnameOf);
  const drawn = drawnByPages();

  it('each have a caller, or a reason to be there without one', () => {
    expect(
      [CALLED_BY, CALLED_FROM_OUTSIDE, WAITING_FOR_A_SCREEN]
        .flatMap(list => Object.keys(list))
        .sort()
    ).toEqual([...routes].sort());
  });

  it.each(Object.entries(CALLED_BY))(
    '%s is called by %s, on a page',
    (pathname, caller) => {
      // The route's own last word: clients build the rest from a shared base.
      const word = pathname
        .split('/')
        .filter(part => !part.startsWith('['))
        .pop();
      expect(readFileSync(join(ROOT, caller), 'utf8')).toContain(`/${word}`);
      expect(drawn).toContain(caller);
    }
  );
});
