/**
 * `NextResponse` extends the Web `Response`, which jsdom does not provide.
 *
 * @jest-environment node
 */
import { POST } from '@/app/api/businesses/[businessId]/services/route';
import { PATCH } from '@/app/api/businesses/[businessId]/services/[serviceId]/route';
import { prisma } from '@/lib/prisma';
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { NextRequest } from 'next/server';

/**
 * The menu (#164): only an owner or manager of this salon changes it, only
 * this salon's stylists can be given a service, and the price and length
 * are checked before anything is written.
 */

jest.mock('@/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/prisma', () => {
  const tx = {
    service: { create: jest.fn(), update: jest.fn() },
    staffService: { deleteMany: jest.fn(), createMany: jest.fn() },
  };
  return {
    prisma: {
      businessUser: { findUnique: jest.fn() },
      service: { findFirst: jest.fn() },
      staff: { count: jest.fn() },
      $transaction: jest.fn((work: (t: typeof tx) => unknown) => work(tx)),
      tx,
    },
  };
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { auth } = require('@/auth');
const tx = (
  prisma as unknown as { tx: Record<string, Record<string, jest.Mock>> }
).tx;

const SALON = 'clsalonaaaaaaaaaaaaaaaaaa';
const SERVICE = 'clserviceaaaaaaaaaaaaaaaa';
const STYLIST = 'clstylistaaaaaaaaaaaaaaaa';
const base = `http://localhost/api/businesses/${SALON}/services`;

function member(role: string | null) {
  asMock(auth).mockResolvedValue({ user: { id: 'person' } });
  asMock(prisma.businessUser.findUnique).mockResolvedValue(
    role ? { role } : null
  );
}

const cut = {
  name: 'Cut and blow-dry',
  category: 'Hair',
  description: '',
  duration: 45,
  price: 65,
  isOnline: true,
  isActive: true,
  staffIds: [STYLIST],
};

const post = (body: unknown) =>
  POST(new NextRequest(base, { method: 'POST', body: JSON.stringify(body) }), {
    params: Promise.resolve({ businessId: SALON }),
  });
const patch = (body: unknown) =>
  PATCH(
    new NextRequest(`${base}/${SERVICE}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ businessId: SALON, serviceId: SERVICE }) }
  );

beforeEach(() => {
  jest.clearAllMocks();
  asMock(prisma.service.findFirst).mockResolvedValue({ id: SERVICE });
  asMock(prisma.staff.count).mockResolvedValue(1);
  tx.service.create.mockResolvedValue({ id: 'new' });
  tx.service.update.mockResolvedValue({ id: SERVICE });
});

describe('who may change the menu', () => {
  it.each([null, 'STAFF', 'RECEPTIONIST'])('refuses %s', async role => {
    member(role);
    expect((await post(cut)).status).toBe(403);
    expect((await patch(cut)).status).toBe(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe('a manager', () => {
  beforeEach(() => member('MANAGER'));

  it('adds a service to their own salon, with who does it', async () => {
    const response = await post(cut);
    expect(response.status).toBe(201);
    expect(tx.service.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          businessId: SALON,
          name: 'Cut and blow-dry',
          description: null,
        }),
      })
    );
    expect(tx.staffService.createMany).toHaveBeenCalledWith({
      data: [{ staffId: STYLIST, serviceId: 'new' }],
      skipDuplicates: true,
    });
  });

  it('can’t give a service to someone from another salon', async () => {
    asMock(prisma.staff.count).mockResolvedValue(0);
    const response = await post(cut);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ field: 'staffIds' });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.staff.count).toHaveBeenCalledWith({
      where: { businessId: SALON, id: { in: [STYLIST] } },
    });
  });

  it('can’t reach another salon’s service', async () => {
    asMock(prisma.service.findFirst).mockResolvedValue(null);
    expect((await patch(cut)).status).toBe(404);
    expect(prisma.service.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: SERVICE, businessId: SALON } })
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('keeps who still does it, and lets go of who doesn’t', async () => {
    expect((await patch({ ...cut, staffIds: [] })).status).toBe(200);
    expect(tx.staffService.deleteMany).toHaveBeenCalledWith({
      where: { serviceId: SERVICE, staffId: { notIn: [] } },
    });
  });

  it.each([
    [{ ...cut, name: '  ' }, 'name'],
    [{ ...cut, duration: 42 }, 'duration'],
    [{ ...cut, duration: 0 }, 'duration'],
    [{ ...cut, price: -5 }, 'price'],
    [{ ...cut, price: 10.555 }, 'price'],
  ])('refuses what can’t be on a menu (%#)', async (body, field) => {
    const response = await post(body);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ field });
  });
});
