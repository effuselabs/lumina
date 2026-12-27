/**
 * `NextResponse` extends the Web `Response`, which jsdom does not provide.
 *
 * @jest-environment node
 */
import { readFileSync, readdirSync } from 'fs';
import { NextRequest } from 'next/server';
import { join, relative, sep } from 'path';

/**
 * Who may call each method of each API route, and proof that the ones for
 * managers and owners turn everyone else away.
 *
 * `tenant-isolation.test.ts` asks whether a route checks the caller belongs to
 * the salon. It can't see that a stylist belongs to the salon and still has no
 * business with its sales, and it reads a file as a whole, so a guard on GET
 * hid that POST beside it had none. Every method is declared here, and the
 * manager and owner ones are called as the role below.
 */

/**
 * - `public`   no session: open, or proved by a token, signature or secret
 * - `self`     signed in, about the caller's own account or a salon they start
 * - `member`   anyone who works at the salon
 * - `manager`  its managers and owners
 * - `owner`    its owners
 * - `platform` whoever runs this Lumina, across salons
 */
type Access = 'public' | 'self' | 'member' | 'manager' | 'owner' | 'platform';
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

const ROUTES: Record<string, Partial<Record<Method, Access>>> = {
  '/api/appointments': { GET: 'member', POST: 'member' },
  '/api/appointments/[id]': { GET: 'member', PUT: 'member', DELETE: 'member' },
  '/api/appointments/[id]/services': {
    GET: 'member',
    POST: 'member',
    DELETE: 'member',
  },
  '/api/appointments/[id]/status': { GET: 'member', PUT: 'member' },
  '/api/appointments/conflicts': { GET: 'member', POST: 'member' },
  '/api/appointments/validate': { POST: 'member' },
  '/api/auth/[...nextauth]': { GET: 'public', POST: 'public' },
  '/api/auth/register': { POST: 'public' },
  '/api/auth/reset-password': { POST: 'public', PUT: 'public' },
  '/api/auth/signout': { GET: 'public', POST: 'public' },
  '/api/booking/[id]': { GET: 'member', PUT: 'member', DELETE: 'member' },
  '/api/business': { GET: 'self', POST: 'self' },
  '/api/business/[businessId]': {
    GET: 'member',
    PUT: 'manager',
    DELETE: 'owner',
  },
  '/api/businesses/[businessId]/clients': { GET: 'member', POST: 'member' },
  '/api/businesses/[businessId]/clients/[clientId]': {
    GET: 'member',
    PATCH: 'member',
  },
  '/api/businesses/[businessId]/desk': { GET: 'member', POST: 'member' },
  '/api/businesses/[businessId]/desk/appointments/[appointmentId]': {
    PATCH: 'member',
  },
  '/api/businesses/[businessId]/desk/availability': { GET: 'member' },
  '/api/businesses/[businessId]/desk/clients': { GET: 'member' },
  '/api/businesses/[businessId]/desk/day': { GET: 'member' },
  '/api/businesses/[businessId]/invitations': { POST: 'manager' },
  '/api/businesses/[businessId]/invitations/[invitationId]': {
    POST: 'manager',
    DELETE: 'manager',
  },
  '/api/businesses/[businessId]/notifications': {
    GET: 'member',
    PATCH: 'member',
  },
  '/api/businesses/[businessId]/search': { GET: 'member' },
  '/api/businesses/[businessId]/services': { POST: 'manager' },
  '/api/businesses/[businessId]/services/[serviceId]': { PATCH: 'manager' },
  '/api/businesses/[businessId]/settings': { PATCH: 'manager' },
  '/api/businesses/[businessId]/settings/hours': { PUT: 'manager' },
  '/api/businesses/[businessId]/settings/logo': {
    POST: 'manager',
    DELETE: 'manager',
  },
  '/api/businesses/[businessId]/staff/[staffId]': {
    PUT: 'manager',
    DELETE: 'owner',
  },
  '/api/businesses/[businessId]/staff/[staffId]/hours': { PUT: 'manager' },
  '/api/clients/import': { POST: 'manager' },
  '/api/cron/reminders': { GET: 'public', POST: 'public' },
  '/api/gdpr/delete': { GET: 'owner', POST: 'owner' },
  '/api/gdpr/export': { POST: 'manager' },
  '/api/health': { GET: 'public' },
  '/api/monitoring/alerts': { GET: 'platform', PUT: 'platform' },
  '/api/monitoring/availability': { GET: 'member' },
  '/api/monitoring/performance': { GET: 'platform' },
  '/api/notifications/health': { GET: 'platform' },
  '/api/notifications/history': { GET: 'manager' },
  '/api/notifications/metrics': { GET: 'manager' },
  '/api/notifications/preferences': { GET: 'public', POST: 'public' },
  '/api/notifications/retry': { POST: 'manager' },
  '/api/notifications/test': { POST: 'owner' },
  '/api/payments': { GET: 'manager', POST: 'manager' },
  '/api/payments/cash': { POST: 'manager' },
  '/api/payments/refund': { POST: 'manager' },
  '/api/payments/webhook': { POST: 'public' },
  '/api/public/booking/[businessId]': { GET: 'public' },
  '/api/public/booking/[businessId]/availability': { GET: 'public' },
  '/api/public/booking/[businessId]/book': { POST: 'public' },
  '/api/public/booking/[businessId]/csrf-token': { GET: 'public' },
  '/api/public/booking/[businessId]/staff': { GET: 'public' },
  '/api/reminders/config': {
    GET: 'manager',
    PUT: 'manager',
    DELETE: 'manager',
  },
  '/api/reports/financial': { GET: 'manager' },
  '/api/staff/invite/accept': { POST: 'public' },
  '/api/staff/invite/verify': { POST: 'public' },
  '/api/transactions': { GET: 'manager' },
  '/api/user/businesses': { GET: 'self' },
  '/api/websocket': { GET: 'member' },
};

/* ------------------------------------------------------------- the callers */

const SALON = 'clsalonaaaaaaaaaaaaaaaaaa';
const RECORD = 'clrecordaaaaaaaaaaaaaaaaa';

// Read by the hoisted mocks below, so named `mock…`.
const mockCaller = { role: 'STAFF', userId: 'person' };
const mockCalls: string[] = [];

jest.mock('@/auth', () => ({
  auth: jest.fn(async () => ({
    user: { id: mockCaller.userId, role: 'user' },
  })),
}));

jest.mock('next/headers', () => ({
  cookies: jest.fn(async () => ({ get: () => undefined })),
  headers: jest.fn(async () => new Headers()),
}));

/**
 * A database holding one salon, one record of whatever is asked for in it,
 * and the caller's membership, which a query for other roles doesn't find.
 */
jest.mock('@/lib/prisma', () => {
  const salonId = 'clsalonaaaaaaaaaaaaaaaaaa';
  const membership = (args?: { where?: { role?: unknown } }) => {
    const wanted = args?.where?.role as string | { in: string[] } | undefined;
    const roles = typeof wanted === 'string' ? [wanted] : wanted?.in;
    return !roles || roles.includes(mockCaller.role)
      ? {
          id: 'membership',
          businessId: salonId,
          userId: mockCaller.userId,
          role: mockCaller.role,
        }
      : null;
  };
  const answer = (
    model: string,
    method: string,
    args?: { where?: { role?: unknown } }
  ) => {
    if (model === 'businessUser') {
      const found = membership(args);
      return method === 'findMany' ? (found ? [found] : []) : found;
    }
    if (model === 'user') {
      return {
        id: mockCaller.userId,
        role: 'user',
        businesses: [{ ...membership(), business: { id: salonId } }],
      };
    }
    if (method === 'findMany') return [];
    return {
      id: 'clrecordaaaaaaaaaaaaaaaaa',
      businessId: salonId,
      amount: { toNumber: () => 10 },
    };
  };
  const model = (name: string) =>
    new Proxy(
      {},
      {
        get: (_target, method: string) => async (args?: never) => {
          mockCalls.push(`${name}.${method}`);
          return answer(name, method, args);
        },
      }
    );
  return {
    prisma: new Proxy(
      {},
      {
        get: (_target, name: string) =>
          name === '$transaction'
            ? async () => mockCalls.push('$transaction')
            : model(name),
      }
    ),
  };
});

const mockStripe = jest.fn();
jest.mock('@/lib/stripe', () => ({
  createPaymentIntent: (...args: unknown[]) => mockStripe(...args),
  getPaymentIntent: (...args: unknown[]) => mockStripe(...args),
  createRefund: (...args: unknown[]) => mockStripe(...args),
}));

/** What a well-meant request carries, for the routes that read it first. */
const QUERY = new URLSearchParams({
  businessId: SALON,
  clientId: RECORD,
  startDate: '2026-12-01',
  endDate: '2026-12-31',
  paymentIntentId: 'pi_1',
});
const QUERIES: Record<string, URLSearchParams> = {
  '/api/notifications/history': new URLSearchParams({ businessId: SALON }),
};
const BODY = {
  businessId: SALON,
  clientId: RECORD,
  appointmentId: RECORD,
  notificationId: RECORD,
  paymentIntentId: 'pi_1',
  amount: 10,
  recipientEmail: 'someone@example.com',
  templateType: 'booking_confirmation',
  reason: 'The client asked for it',
  confirmationCode: 'ABC123',
  acknowledgeIrreversible: true,
  format: 'json',
};

function request(pathname: string, method: Method): NextRequest {
  const url = `http://localhost${pathname}?${QUERIES[pathname] ?? QUERY}`;
  if (method === 'GET') return new NextRequest(url);
  if (pathname === '/api/clients/import') {
    const form = new FormData();
    form.set('businessId', SALON);
    form.set('file', new File(['firstName,lastName\nA,B'], 'clients.csv'));
    return new NextRequest(url, { method, body: form });
  }
  const body =
    pathname === '/api/payments/refund'
      ? { paymentIntentId: 'pi_1', amount: 10 }
      : BODY;
  return new NextRequest(url, { method, body: JSON.stringify(body) });
}

const params = Promise.resolve({
  businessId: SALON,
  staffId: RECORD,
  serviceId: RECORD,
  invitationId: RECORD,
});

// Some modules start a housekeeping timer as they load. Every route is loaded
// here, and one live timer keeps Jest from exiting.
const startInterval = global.setInterval;
global.setInterval = ((...args: Parameters<typeof setInterval>) =>
  startInterval(...args).unref()) as typeof setInterval;

async function callAs(role: string, pathname: string, method: Method) {
  mockCaller.role = role;
  mockCalls.length = 0;
  mockStripe.mockClear();
  const route = await import(`@/app${pathname}/route`);
  const response: Response = await route[method](request(pathname, method), {
    params,
  });
  return {
    status: response.status,
    // A refusal may be written to the security log, and nothing else.
    writes: mockCalls.filter(
      call =>
        /\.(create|update|delete|upsert)|\$transaction/.test(call) &&
        call !== 'securityLog.create'
    ),
  };
}

/* --------------------------------------------------------------- the tests */

const API_ROOT = join(process.cwd(), 'app', 'api');

function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return routeFiles(full);
    return entry.name === 'route.ts' ? [full] : [];
  });
}

/** The methods a route file exports, however it exports them. */
function methodsOf(source: string): string[] {
  const exported = [
    ...source.matchAll(/export (?:async )?function (\w+)/g),
    ...source.matchAll(/export const (\w+)\s*[=:]/g),
    ...source.matchAll(/export const \{([^}]*)\}/g),
    ...source.matchAll(/export \{([^}]*)\}/g),
  ].flatMap(match => match[1].split(',').map(name => name.trim()));
  return exported
    .map(name => name.split(/\s+as\s+|:\s*/).pop() ?? '')
    .filter(name => /^(GET|POST|PUT|PATCH|DELETE)$/.test(name))
    .sort();
}

const entries = (wanted: Access[]) =>
  Object.entries(ROUTES).flatMap(([pathname, methods]) =>
    Object.entries(methods)
      .filter(([, access]) => wanted.includes(access))
      .map(([method]) => [method as Method, pathname] as const)
  );

describe('who may call each route', () => {
  it('is declared for every method there is, and none that is gone', () => {
    const actual = Object.fromEntries(
      routeFiles(API_ROOT).map(file => [
        '/' +
          relative(process.cwd(), file)
            .split(sep)
            .join('/')
            .replace(/^app\//, '')
            .replace(/\/route\.ts$/, ''),
        methodsOf(readFileSync(file, 'utf8')),
      ])
    );
    const declared = Object.fromEntries(
      Object.entries(ROUTES).map(([pathname, methods]) => [
        pathname,
        Object.keys(methods).sort(),
      ])
    );
    expect(declared).toEqual(actual);
  });
});

describe('turning people away', () => {
  const cardPayments = process.env.CARD_PAYMENTS;
  beforeAll(() => {
    // On, so that the role check answers and not the switch.
    process.env.CARD_PAYMENTS = 'true';
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterAll(() => {
    if (cardPayments === undefined) delete process.env.CARD_PAYMENTS;
    else process.env.CARD_PAYMENTS = cardPayments;
    jest.restoreAllMocks();
  });

  it.each(entries(['manager', 'owner', 'platform']))(
    '%s %s refuses a stylist',
    async (method, pathname) => {
      expect(await callAs('STAFF', pathname, method)).toEqual({
        status: 403,
        writes: [],
      });
      expect(mockStripe).not.toHaveBeenCalled();
    }
  );

  it.each(entries(['owner', 'platform']))(
    '%s %s refuses a manager',
    async (method, pathname) => {
      expect(await callAs('MANAGER', pathname, method)).toEqual({
        status: 403,
        writes: [],
      });
    }
  );

  it.each(entries(['platform']))(
    '%s %s refuses a salon’s owner',
    async (method, pathname) => {
      expect((await callAs('OWNER', pathname, method)).status).toBe(403);
    }
  );

  it.each([
    ['POST', '/api/payments'],
    ['GET', '/api/payments'],
    ['POST', '/api/payments/refund'],
    ['POST', '/api/payments/webhook'],
  ] as const)('%s %s is off unless switched on', async (method, pathname) => {
    delete process.env.CARD_PAYMENTS;
    try {
      expect((await callAs('OWNER', pathname, method)).status).toBe(404);
      expect(mockStripe).not.toHaveBeenCalled();
    } finally {
      process.env.CARD_PAYMENTS = 'true';
    }
  });
});
