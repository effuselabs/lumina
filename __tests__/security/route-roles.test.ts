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
 */
type Access = 'public' | 'self' | 'member' | 'manager' | 'owner';
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

const ROUTES: Record<string, Partial<Record<Method, Access>>> = {
  '/api/auth/[...nextauth]': { GET: 'public', POST: 'public' },
  '/api/auth/forgot-password': { POST: 'public' },
  '/api/auth/reset-password': { POST: 'public' },
  '/api/auth/register': { POST: 'public' },
  '/api/auth/signout': { POST: 'public' },
  '/api/business': { POST: 'self' },
  '/api/businesses/[businessId]/clients': { GET: 'member', POST: 'member' },
  '/api/businesses/[businessId]/clients/[clientId]': {
    GET: 'member',
    PATCH: 'member',
  },
  '/api/businesses/[businessId]/clients/import': { POST: 'manager' },
  '/api/businesses/[businessId]/closed-dates': {
    PUT: 'manager',
    DELETE: 'manager',
  },
  '/api/businesses/[businessId]/desk': { GET: 'member', POST: 'member' },
  '/api/businesses/[businessId]/desk/appointments/[appointmentId]': {
    PATCH: 'member',
  },
  '/api/businesses/[businessId]/desk/appointments/[appointmentId]/sale': {
    GET: 'member',
    POST: 'member',
  },
  '/api/businesses/[businessId]/desk/availability': { GET: 'member' },
  '/api/businesses/[businessId]/desk/clients': { GET: 'member' },
  '/api/businesses/[businessId]/desk/day': { GET: 'member' },
  '/api/businesses/[businessId]/export': { POST: 'owner' },
  '/api/businesses/[businessId]/invitations': { POST: 'manager' },
  '/api/businesses/[businessId]/invitations/[invitationId]': {
    POST: 'manager',
    PATCH: 'manager',
    DELETE: 'manager',
  },
  '/api/businesses/[businessId]/notifications': {
    GET: 'member',
    PATCH: 'member',
  },
  '/api/businesses/[businessId]/products': { POST: 'manager' },
  '/api/businesses/[businessId]/products/[productId]': { PATCH: 'manager' },
  '/api/businesses/[businessId]/sales/[saleId]': { PATCH: 'member' },
  '/api/businesses/[businessId]/sales/[saleId]/receipt': { POST: 'member' },
  '/api/businesses/[businessId]/search': { GET: 'member' },
  '/api/businesses/[businessId]/services': { POST: 'manager' },
  '/api/businesses/[businessId]/services/[serviceId]': { PATCH: 'manager' },
  '/api/businesses/[businessId]/settings': { PATCH: 'manager' },
  '/api/businesses/[businessId]/settings/hours': { PUT: 'manager' },
  '/api/businesses/[businessId]/settings/logo': {
    POST: 'manager',
    DELETE: 'manager',
  },
  '/api/businesses/[businessId]/staff': { POST: 'manager' },
  '/api/businesses/[businessId]/staff/[staffId]': {
    PUT: 'manager',
    DELETE: 'owner',
  },
  '/api/businesses/[businessId]/staff/[staffId]/hours': { PUT: 'manager' },
  // A stylist may block hours of their own day; the service holds that.
  '/api/businesses/[businessId]/staff/[staffId]/time-away': {
    GET: 'member',
    POST: 'member',
  },
  '/api/businesses/[businessId]/staff/[staffId]/time-away/[awayId]': {
    PUT: 'member',
    DELETE: 'member',
  },
  '/api/businesses/[businessId]/taxes': { POST: 'owner' },
  '/api/businesses/[businessId]/taxes/[taxId]': {
    PUT: 'owner',
    DELETE: 'owner',
  },
  '/api/businesses/[businessId]/till': { POST: 'manager' },
  '/api/cron/reminders': { POST: 'public' },
  '/api/gdpr/delete': { GET: 'owner', POST: 'owner' },
  '/api/gdpr/export': { POST: 'manager' },
  '/api/health': { GET: 'public' },
  '/api/public/booking/[businessId]/availability': { GET: 'public' },
  '/api/public/booking/[businessId]/book': { POST: 'public' },
  '/api/public/booking/[businessId]/csrf-token': { GET: 'public' },
  // The signed link from the client's email is the check (#84).
  '/api/public/emails/[client]': { PATCH: 'public', POST: 'public' },
  '/api/public/visit/[visit]': { PATCH: 'public' },
  '/api/public/visit/[visit]/times': { GET: 'public' },
  '/api/staff/invite/accept': { POST: 'public' },
  '/api/staff/invite/verify': { POST: 'public' },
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

/** What a well-meant request carries, for the routes that read it first. */
const QUERY = new URLSearchParams({
  businessId: SALON,
  clientId: RECORD,
  startDate: '2026-12-01',
  endDate: '2026-12-31',
});
const BODY = {
  businessId: SALON,
  clientId: RECORD,
  appointmentId: RECORD,
  reason: 'The client asked for it',
  confirmationCode: 'ABC123',
  acknowledgeIrreversible: true,
  format: 'json',
};

function request(pathname: string, method: Method): NextRequest {
  const url = `http://localhost${pathname}?${QUERY}`;
  if (method === 'GET') return new NextRequest(url);
  return new NextRequest(url, { method, body: JSON.stringify(BODY) });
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
  beforeAll(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterAll(() => {
    jest.restoreAllMocks();
  });

  it.each(entries(['manager', 'owner']))(
    '%s %s refuses a stylist',
    async (method, pathname) => {
      expect(await callAs('STAFF', pathname, method)).toEqual({
        status: 403,
        writes: [],
      });
    }
  );

  it.each(entries(['owner']))(
    '%s %s refuses a manager',
    async (method, pathname) => {
      expect(await callAs('MANAGER', pathname, method)).toEqual({
        status: 403,
        writes: [],
      });
    }
  );
});
