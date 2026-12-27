/**
 * `NextResponse` extends the Web `Response`, which jsdom does not provide.
 *
 * @jest-environment node
 */
import {
  DELETE,
  PUT,
} from '@/app/api/businesses/[businessId]/staff/[staffId]/route';
import { prisma } from '@/lib/prisma';
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { NextRequest } from 'next/server';

/** A stylist's name, pay and role: who may change which, and what is saved. */

jest.mock('@/auth', () => ({
  auth: jest.fn(async () => ({ user: { id: 'caller' } })),
}));
jest.mock('@/lib/prisma', () => ({
  prisma: {
    $transaction: jest.fn((work: Promise<unknown>[]) => Promise.all(work)),
    businessUser: {
      findUnique: jest.fn(),
      update: jest.fn(),
      deleteMany: jest.fn(),
    },
    staff: { findFirst: jest.fn(), update: jest.fn() },
    staffInvitation: { deleteMany: jest.fn() },
  },
}));

const SALON = 'clsalonaaaaaaaaaaaaaaaaaa';
const STYLIST = 'clstylistaaaaaaaaaaaaaaaa';

const details = {
  displayName: 'Emma Rivera',
  title: 'Senior stylist',
  employmentType: 'COMMISSION',
  commissionRate: 45,
  isActive: true,
};

function between(caller: string | null, target: string) {
  asMock(prisma.businessUser.findUnique).mockImplementation(
    async ({ where }: { where: { businessId_userId: { userId: string } } }) => {
      const role =
        where.businessId_userId.userId === 'caller' ? caller : target;
      return role
        ? { id: `${where.businessId_userId.userId}-here`, role }
        : null;
    }
  );
}

const put = (body: unknown) =>
  PUT(
    new NextRequest(`http://localhost/api/businesses/${SALON}/staff/x`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ businessId: SALON, staffId: STYLIST }) }
  );

beforeEach(() => {
  jest.clearAllMocks();
  asMock(prisma.staff.findFirst).mockResolvedValue({ userId: 'target' });
});

it.each([
  ['OWNER', 'STAFF', undefined, 200],
  ['OWNER', 'STAFF', 'MANAGER', 200],
  ['OWNER', 'MANAGER', 'STAFF', 200],
  ['OWNER', 'OWNER', undefined, 200],
  ['OWNER', 'OWNER', 'STAFF', 403],
  ['MANAGER', 'STAFF', undefined, 200],
  ['MANAGER', 'STAFF', 'STAFF', 200],
  ['MANAGER', 'STAFF', 'MANAGER', 403],
  ['MANAGER', 'MANAGER', undefined, 403],
  ['MANAGER', 'OWNER', undefined, 403],
  ['STAFF', 'STAFF', undefined, 403],
  [null, 'STAFF', undefined, 403],
] as const)(
  '%s saving a %s with role %s answers %i',
  async (caller, target, role, status) => {
    between(caller, target);
    expect((await put({ ...details, role })).status).toBe(status);
    expect(prisma.staff.update).toHaveBeenCalledTimes(status === 200 ? 1 : 0);
    expect(prisma.businessUser.update).toHaveBeenCalledTimes(
      status === 200 && role && role !== target ? 1 : 0
    );
  }
);

it('saves the details as sent, and the role on the membership', async () => {
  between('OWNER', 'STAFF');
  await put({ ...details, role: 'MANAGER' });
  expect(prisma.staff.update).toHaveBeenCalledWith({
    where: { id: STYLIST },
    data: details,
  });
  expect(prisma.businessUser.update).toHaveBeenCalledWith({
    where: { id: 'target-here' },
    data: { role: 'MANAGER' },
  });
});

it.each([
  ['a salon to move them to', { businessId: 'another' }],
  ['another person’s account', { userId: 'someone' }],
  ['the owner’s role', { role: 'OWNER' }],
  ['a commission over 100%', { commissionRate: 101 }],
  ['a blank name', { displayName: '  ' }],
])('refuses %s', async (_what, extra) => {
  between('OWNER', 'STAFF');
  expect((await put({ ...details, ...extra })).status).toBe(400);
  expect(prisma.staff.update).not.toHaveBeenCalled();
});

it('answers 404 for a stylist of another salon', async () => {
  between('OWNER', 'STAFF');
  asMock(prisma.staff.findFirst).mockResolvedValue(null);
  expect((await put(details)).status).toBe(404);
  expect(prisma.staff.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({ where: { id: STYLIST, businessId: SALON } })
  );
});

describe('taking someone off the team', () => {
  const remove = () =>
    DELETE(new NextRequest('http://localhost/x', { method: 'DELETE' }), {
      params: Promise.resolve({ businessId: SALON, staffId: STYLIST }),
    });

  it.each([
    ['OWNER', 'STAFF', 200],
    ['OWNER', 'MANAGER', 200],
    ['OWNER', 'OWNER', 403],
    ['MANAGER', 'STAFF', 403],
    ['STAFF', 'STAFF', 403],
  ] as const)('%s removing a %s answers %i', async (caller, target, status) => {
    between(caller, target);
    expect((await remove()).status).toBe(status);
    const times = status === 200 ? 1 : 0;
    expect(prisma.businessUser.deleteMany).toHaveBeenCalledTimes(times);
    expect(prisma.staff.update).toHaveBeenCalledTimes(times);
  });

  it('takes off someone who never signed in, and their waiting invitation', async () => {
    between('OWNER', 'STAFF');
    asMock(prisma.staff.findFirst).mockResolvedValue({
      userId: null,
      isActive: true,
    });
    expect((await remove()).status).toBe(200);
    expect(prisma.businessUser.deleteMany).not.toHaveBeenCalled();
    expect(asMock(prisma.staff.update).mock.calls[0][0]).toMatchObject({
      where: { id: STYLIST },
      data: { isActive: false },
    });
    expect(prisma.staffInvitation.deleteMany).toHaveBeenCalledWith({
      where: {
        businessId: SALON,
        staffId: STYLIST,
        status: { not: 'ACCEPTED' },
      },
    });
  });

  it('answers 404 for another salon’s stylist', async () => {
    between('OWNER', 'STAFF');
    asMock(prisma.staff.findFirst).mockResolvedValue(null);
    expect((await remove()).status).toBe(404);
    expect(prisma.businessUser.deleteMany).not.toHaveBeenCalled();
  });
});
