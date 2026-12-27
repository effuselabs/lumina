/**
 * `NextResponse` extends the Web `Response`, which jsdom does not provide.
 *
 * @jest-environment node
 */
import {
  POST,
  GET as list,
} from '@/app/api/businesses/[businessId]/clients/route';
import {
  PATCH,
  GET as card,
} from '@/app/api/businesses/[businessId]/clients/[clientId]/route';
import { prisma } from '@/lib/prisma';
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { NextRequest } from 'next/server';

/**
 * The client book (#164): only this salon's people reach its clients, a
 * shared front-desk device gets them by first name and initial and can't
 * save over them (#163), prices follow the takings rule, and a phone or
 * email already in the book is named rather than failing.
 */

jest.mock('@/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/prisma', () => ({
  prisma: {
    $queryRaw: jest.fn(),
    businessUser: { findUnique: jest.fn() },
    business: { findUnique: jest.fn() },
    client: {
      count: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    appointment: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { auth } = require('@/auth');

const SALON = 'clsalonaaaaaaaaaaaaaaaaaa';
const CLIENT = 'clclientaaaaaaaaaaaaaaaaa';
const base = `http://localhost/api/businesses/${SALON}/clients`;
const SHARED = { cookie: 'lumina-shared-device=1' };

const listParams = { params: Promise.resolve({ businessId: SALON }) };
const cardParams = {
  params: Promise.resolve({ businessId: SALON, clientId: CLIENT }),
};

function member(role: string | null) {
  asMock(auth).mockResolvedValue({ user: { id: 'person' } });
  asMock(prisma.businessUser.findUnique).mockResolvedValue(
    role ? { role } : null
  );
}

const amber = {
  id: CLIENT,
  firstName: 'Amber',
  lastName: 'Martinez',
  phone: '+15551234567',
  email: 'amber@example.com',
  notes: 'Likes it quiet',
  health: 'Allergic to ammonia',
  emailMarketing: true,
  smsMarketing: false,
  createdAt: new Date('2025-03-01T12:00:00Z'),
  _count: { appointments: 4 },
};

const visit = {
  id: 'v1',
  startTime: new Date('2026-11-20T16:00:00Z'),
  status: 'COMPLETED',
  totalPrice: 85,
  health: 'Allergic to latex',
  staff: { displayName: 'Emma' },
  services: [{ serviceName: 'Cut and blow-dry' }],
};

const details = {
  firstName: 'Ana',
  lastName: 'Lopez',
  phone: '(204) 555-0199',
  email: 'Ana@Example.com',
  notes: '',
  emailMarketing: false,
  smsMarketing: false,
};

const send = (
  handler: typeof POST | typeof PATCH,
  url: string,
  method: string,
  body: unknown,
  params: typeof listParams | typeof cardParams,
  headers: Record<string, string> = {}
) =>
  (handler as (r: NextRequest, p: unknown) => Promise<Response>)(
    new NextRequest(url, { method, body: JSON.stringify(body), headers }),
    params
  );

beforeEach(() => {
  jest.clearAllMocks();
  asMock(prisma.client.findFirst).mockResolvedValue(amber);
  asMock(prisma.$queryRaw).mockResolvedValue([]);
  asMock(prisma.client.findMany).mockResolvedValue([]);
  asMock(prisma.client.count).mockResolvedValue(0);
  asMock(prisma.appointment.count).mockResolvedValue(0);
  asMock(prisma.appointment.findMany).mockResolvedValue([]);
  asMock(prisma.business.findUnique).mockResolvedValue({
    showTakingsToStaff: false,
  });
});

describe('someone from another salon', () => {
  beforeEach(() => member(null));

  it('reaches none of it', async () => {
    const responses = await Promise.all([
      list(new NextRequest(base), listParams),
      send(POST, base, 'POST', details, listParams),
      card(new NextRequest(`${base}/${CLIENT}`), cardParams),
      send(PATCH, `${base}/${CLIENT}`, 'PATCH', details, cardParams),
    ]);
    expect(responses.map(response => response.status)).toEqual([
      403, 403, 403, 403,
    ]);
    expect(prisma.client.findMany).not.toHaveBeenCalled();
    expect(prisma.client.create).not.toHaveBeenCalled();
    expect(prisma.client.update).not.toHaveBeenCalled();
  });
});

describe('a client’s card', () => {
  it('is looked up inside the salon, so another salon’s client is not found', async () => {
    member('OWNER');
    asMock(prisma.client.findFirst).mockResolvedValue(null);
    const response = await card(
      new NextRequest(`${base}/${CLIENT}`),
      cardParams
    );
    expect(response.status).toBe(404);
    expect(prisma.client.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: CLIENT, businessId: SALON } })
    );
  });

  it('shows an owner the prices', async () => {
    member('OWNER');
    asMock(prisma.appointment.findMany)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([visit]);
    const body = await (
      await card(new NextRequest(`${base}/${CLIENT}`), cardParams)
    ).json();
    expect(body).toMatchObject({
      lastName: 'Martinez',
      notes: 'Likes it quiet',
      visits: 4,
      history: [{ stylist: 'Emma', services: ['Cut and blow-dry'], price: 85 }],
    });
  });

  it('shows a stylist no prices unless the owner shares takings', async () => {
    member('STAFF');
    asMock(prisma.appointment.findMany)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([visit]);
    const body = await (
      await card(new NextRequest(`${base}/${CLIENT}`), cardParams)
    ).json();
    expect(body.history[0].price).toBeNull();

    asMock(prisma.business.findUnique).mockResolvedValue({
      showTakingsToStaff: true,
    });
    asMock(prisma.appointment.findMany)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([visit]);
    const shared = await (
      await card(new NextRequest(`${base}/${CLIENT}`), cardParams)
    ).json();
    expect(shared.history[0].price).toBe(85);
  });

  it('reaches a shared device with an initial, and no notes or prices', async () => {
    member('OWNER');
    asMock(prisma.appointment.findMany)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          ...visit,
          clientName: 'Ben Martinez',
          client: { firstName: 'Amber', lastName: 'Martinez' },
        },
      ]);
    const body = await (
      await card(
        new NextRequest(`${base}/${CLIENT}`, { headers: SHARED }),
        cardParams
      )
    ).json();
    expect(body).toMatchObject({ firstName: 'Amber', lastName: 'M.' });
    expect(body.notes).toBeNull();
    expect(body.history[0].price).toBeNull();
    // Booked on their number for someone else (#273).
    expect(body.history[0].bookedFor).toBe('Ben M.');
    expect(JSON.stringify(body)).not.toContain('Martinez');
    expect(JSON.stringify(body)).not.toMatch(/quiet|ammonia|latex/);
  });

  describe('allergies and health (#283)', () => {
    const read = async () => {
      asMock(prisma.appointment.findMany)
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([visit]);
      const response = await card(
        new NextRequest(`${base}/${CLIENT}`),
        cardParams
      );
      return response.json();
    };
    const known = {
      health: 'Allergic to ammonia',
      seesHealth: true,
      history: [{ health: 'Allergic to latex' }],
    };

    it('are shown to the owner and managers', async () => {
      for (const role of ['OWNER', 'MANAGER']) {
        member(role);
        expect(await read()).toMatchObject(known);
      }
    });

    it('are shown to a stylist who has a visit with them', async () => {
      member('STAFF');
      asMock(prisma.appointment.count).mockResolvedValue(1);
      expect(await read()).toMatchObject(known);
      expect(prisma.appointment.count).toHaveBeenCalledWith({
        where: expect.objectContaining({
          businessId: SALON,
          clientId: CLIENT,
          status: { not: 'CANCELLED' },
          OR: [
            { staff: { userId: 'person' } },
            { parts: { some: { staff: { userId: 'person' } } } },
          ],
        }),
      });
    });

    it('are kept from everyone else on the team', async () => {
      member('STAFF');
      const body = await read();
      expect(body).toMatchObject({ health: null, seesHealth: false });
      expect(JSON.stringify(body)).not.toMatch(/ammonia|latex/);
    });

    it('can’t be written over by someone who isn’t shown them', async () => {
      member('STAFF');
      const change = (body: object) =>
        send(PATCH, `${base}/${CLIENT}`, 'PATCH', body, cardParams);
      expect((await change({ ...details, health: '' })).status).toBe(403);
      expect(prisma.client.update).not.toHaveBeenCalled();
      // Left out, the rest saves and they stay as they were.
      expect((await change(details)).status).toBe(200);
      expect(
        asMock(prisma.client.update).mock.calls[0][0].data.health
      ).toBeUndefined();
    });
  });
});

describe('the book', () => {
  it('reaches a shared device with initials', async () => {
    member('STAFF');
    asMock(prisma.client.count).mockResolvedValue(1);
    asMock(prisma.client.findMany).mockResolvedValue([amber]);
    const body = await (
      await list(new NextRequest(base, { headers: SHARED }), listParams)
    ).json();
    expect(body.total).toBe(1);
    expect(body.clients[0]).toMatchObject({
      firstName: 'Amber',
      lastName: 'M.',
    });
    expect(JSON.stringify(body)).not.toContain('Martinez');
  });

  it('searches inside the salon only', async () => {
    member('STAFF');
    await list(new NextRequest(`${base}?q=amb`), listParams);
    expect(prisma.client.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ businessId: SALON }),
      })
    );
  });
});

describe('adding a client', () => {
  it('saves what was typed, the phone in one form and the email lower case', async () => {
    member('STAFF');
    asMock(prisma.client.create).mockResolvedValue({ id: 'new' });
    const response = await send(POST, base, 'POST', details, listParams);
    expect(response.status).toBe(201);
    expect(prisma.client.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          businessId: SALON,
          firstName: 'Ana',
          phone: '+12045550199',
          email: 'ana@example.com',
          notes: null,
        }),
      })
    );
  });

  it('needs a first name', async () => {
    member('STAFF');
    const response = await send(
      POST,
      base,
      'POST',
      { ...details, firstName: ' ' },
      listParams
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ field: 'firstName' });
  });

  it('names the client who already has that phone number, however it was typed', async () => {
    member('STAFF');
    // Stored as "(204) 555-0199": matched by its digits.
    asMock(prisma.$queryRaw).mockResolvedValue([{ id: CLIENT }]);
    asMock(prisma.client.findMany).mockResolvedValue([{ id: CLIENT }]);
    const response = await send(POST, base, 'POST', details, listParams);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      field: 'phone',
      existingId: CLIENT,
    });
    expect(prisma.client.create).not.toHaveBeenCalled();
  });
});

describe('changing a client’s details', () => {
  it('is refused from a shared device, which only has their initial', async () => {
    member('OWNER');
    const response = await send(
      PATCH,
      `${base}/${CLIENT}`,
      'PATCH',
      details,
      cardParams,
      SHARED
    );
    expect(response.status).toBe(403);
    expect(prisma.client.update).not.toHaveBeenCalled();
  });

  it('can’t reach another salon’s client', async () => {
    member('OWNER');
    asMock(prisma.client.findFirst).mockResolvedValue(null);
    const response = await send(
      PATCH,
      `${base}/${CLIENT}`,
      'PATCH',
      details,
      cardParams
    );
    expect(response.status).toBe(404);
    expect(prisma.client.update).not.toHaveBeenCalled();
  });

  it('saves, ignoring the client’s own phone as a clash', async () => {
    member('STAFF');
    const response = await send(
      PATCH,
      `${base}/${CLIENT}`,
      'PATCH',
      details,
      cardParams
    );
    expect(response.status).toBe(200);
    expect(prisma.client.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: { not: CLIENT } }),
      })
    );
    expect(prisma.client.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: CLIENT } })
    );
    // The visits booked under the old name follow it, and no others (#273).
    expect(prisma.appointment.updateMany).toHaveBeenCalledWith({
      where: {
        businessId: SALON,
        clientId: CLIENT,
        clientName: { in: ['Amber Martinez', 'Amber Martinez'] },
      },
      data: {
        clientName: `${details.firstName} ${details.lastName}`.trim(),
      },
    });
  });
});
