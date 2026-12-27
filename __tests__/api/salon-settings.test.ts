/**
 * `NextResponse` extends the Web `Response`, which jsdom does not provide.
 *
 * @jest-environment node
 */
import { PATCH } from '@/app/api/businesses/[businessId]/settings/route';
import { PUT } from '@/app/api/businesses/[businessId]/settings/hours/route';
import {
  DELETE,
  POST,
} from '@/app/api/businesses/[businessId]/settings/logo/route';
import { GET as getLogo } from '@/app/book/[businessId]/logo/route';
import { prisma } from '@/lib/prisma';
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { NextRequest } from 'next/server';
import sharp from 'sharp';

/**
 * Settings (#162): who may change what, what is refused, and that each
 * change lands where the rest of Lumina reads it.
 */

jest.mock('@/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/prisma', () => {
  const prisma = {
    $transaction: jest.fn((work: unknown) =>
      typeof work === 'function'
        ? (work as (tx: unknown) => unknown)(
            jest.requireMock('@/lib/prisma').prisma
          )
        : Promise.all(work as Promise<unknown>[])
    ),
    businessUser: { findUnique: jest.fn() },
    business: { update: jest.fn() },
    publicBookingConfig: { upsert: jest.fn() },
    businessHours: { upsert: jest.fn() },
    businessLogo: {
      upsert: jest.fn(),
      deleteMany: jest.fn(),
      findUnique: jest.fn(),
    },
  };
  return { prisma };
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { auth } = require('@/auth');

const SALON = 'clsalonaaaaaaaaaaaaaaaaaa';
const params = { params: Promise.resolve({ businessId: SALON }) };
const url = `http://localhost/api/businesses/${SALON}/settings`;

function signedInAs(role: string | null) {
  asMock(auth).mockResolvedValue({ user: { id: 'person' } });
  asMock(prisma.businessUser.findUnique).mockResolvedValue(
    role ? { role } : null
  );
}

const patch = (body: unknown) =>
  PATCH(
    new NextRequest(url, { method: 'PATCH', body: JSON.stringify(body) }),
    params
  );

const open = { isOpen: true, openTime: '09:00', closeTime: '17:00' };
const closed = { isOpen: false };
const week = {
  sunday: closed,
  monday: closed,
  tuesday: open,
  wednesday: open,
  thursday: { isOpen: true, openTime: '10:00', closeTime: '20:00' },
  friday: open,
  saturday: { isOpen: true, openTime: '09:00', closeTime: '15:30' },
};
const put = (body: unknown) =>
  PUT(
    new NextRequest(`${url}/hours`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
    params
  );

async function upload(file: File) {
  const form = new FormData();
  form.set('logo', file);
  return POST(
    new NextRequest(`${url}/logo`, { method: 'POST', body: form }),
    params
  );
}

const png = () =>
  sharp({
    create: {
      width: 120,
      height: 120,
      channels: 4,
      background: { r: 37, g: 138, b: 143, alpha: 1 },
    },
  })
    .png()
    .toBuffer();

beforeEach(() => {
  jest.clearAllMocks();
});

describe('who may change settings', () => {
  it.each(['STAFF', 'RECEPTIONIST'])('refuses a %s', async role => {
    signedInAs(role);
    expect((await patch({ preset: 'sage' })).status).toBe(403);
    expect((await put(week)).status).toBe(403);
    expect(prisma.publicBookingConfig.upsert).not.toHaveBeenCalled();
    expect(prisma.businessHours.upsert).not.toHaveBeenCalled();
  });

  it('refuses someone from another salon', async () => {
    signedInAs(null);
    expect((await patch({ preset: 'sage' })).status).toBe(403);
    expect(
      (await upload(new File([await png()], 'logo.png', { type: 'image/png' })))
        .status
    ).toBe(403);
  });

  it('lets a manager change the colour but not share the takings', async () => {
    signedInAs('MANAGER');
    expect((await patch({ preset: 'sage' })).status).toBe(200);
    expect((await patch({ showTakingsToStaff: true })).status).toBe(403);
    expect(prisma.business.update).not.toHaveBeenCalled();
  });

  it('lets the owner share the takings with stylists', async () => {
    signedInAs('OWNER');
    expect((await patch({ showTakingsToStaff: true })).status).toBe(200);
    expect(prisma.business.update).toHaveBeenCalledWith({
      where: { id: SALON },
      data: { showTakingsToStaff: true, onlineBooking: undefined },
    });
  });
});

describe('PATCH settings', () => {
  beforeEach(() => signedInAs('OWNER'));

  it('stores one of the eight colours where /book reads it', async () => {
    await patch({ preset: 'lagoon' });
    expect(prisma.publicBookingConfig.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { businessId: SALON },
        update: { isEnabled: undefined, brandPreset: 'lagoon' },
      })
    );
  });

  it.each([
    ['a colour that is not a preset', { preset: '#ff00ff' }],
    ['nothing at all', {}],
    ['a field it does not know', { primaryColor: '#ff00ff' }],
    ['a switch that is not a boolean', { onlineBooking: 'yes' }],
  ])('refuses %s', async (_, body) => {
    expect((await patch(body)).status).toBe(400);
    expect(prisma.publicBookingConfig.upsert).not.toHaveBeenCalled();
  });

  it('turns online booking off for the page and the booking engine together', async () => {
    await patch({ onlineBooking: false });
    expect(prisma.business.update).toHaveBeenCalledWith({
      where: { id: SALON },
      data: { showTakingsToStaff: undefined, onlineBooking: false },
    });
    expect(prisma.publicBookingConfig.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: { isEnabled: false, brandPreset: undefined },
      })
    );
  });

  it('turning it on also lifts the master switch', async () => {
    await patch({ onlineBooking: true });
    expect(prisma.business.update).toHaveBeenCalledWith({
      where: { id: SALON },
      data: {
        showTakingsToStaff: undefined,
        onlineBooking: true,
        bookingEnabled: true,
      },
    });
  });
});

describe('PATCH what clients should know', () => {
  it('stores a text as written, and nothing where it is emptied (#254)', async () => {
    signedInAs('MANAGER');
    const answer = await patch({
      noShowPolicy: ' Call us and we’ll find another time. ',
      cancellationPolicy: '  ',
    });
    expect(answer.status).toBe(200);
    expect(asMock(prisma.business.update).mock.calls[0][0]).toEqual({
      where: { id: SALON },
      data: {
        noShowPolicy: 'Call us and we’ll find another time.',
        cancellationPolicy: null,
      },
    });
  });

  it('refuses more than 2,000 characters', async () => {
    signedInAs('OWNER');
    expect((await patch({ noShowPolicy: 'a'.repeat(2001) })).status).toBe(400);
  });
});

describe('PATCH how late a client can change a visit (#84)', () => {
  beforeEach(() => signedInAs('MANAGER'));

  it.each([24, 0, null])(
    'stores %s where the client’s page reads it',
    async hours => {
      expect((await patch({ changeNoticeHours: hours })).status).toBe(200);
      const { create, update } = asMock(prisma.publicBookingConfig.upsert).mock
        .calls[0][0];
      expect(update).toEqual({ changeNoticeHours: hours });
      // A salon that never opened online booking stays closed to it.
      expect(create).toMatchObject({
        isEnabled: false,
        changeNoticeHours: hours,
      });
      expect(prisma.business.update).not.toHaveBeenCalled();
    }
  );

  it.each([-1, 1.5, 169, '24'])('refuses %s', async hours => {
    expect((await patch({ changeNoticeHours: hours })).status).toBe(400);
    expect(prisma.publicBookingConfig.upsert).not.toHaveBeenCalled();
  });
});

describe('PUT hours', () => {
  beforeEach(() => signedInAs('OWNER'));

  it('writes all seven BusinessHours rows', async () => {
    expect((await put(week)).status).toBe(200);
    const rows = asMock(prisma.businessHours.upsert).mock.calls.map(
      ([call]) => call.create
    );
    expect(rows).toHaveLength(7);
    expect(rows.find(row => row.dayOfWeek === 4)).toEqual({
      businessId: SALON,
      dayOfWeek: 4,
      openTime: '10:00',
      closeTime: '20:00',
      isClosed: false,
    });
    expect(rows.find(row => row.dayOfWeek === 1)).toMatchObject({
      isClosed: true,
      openTime: null,
    });
  });

  it('refuses a week with a day missing', async () => {
    const { sunday: _, ...six } = week;
    expect((await put(six)).status).toBe(400);
  });

  it('refuses a day that closes before it opens, and names the day', async () => {
    const response = await put({
      ...week,
      friday: { isOpen: true, openTime: '17:00', closeTime: '09:00' },
    });
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.day).toBe('friday');
    expect(body.error.userMessage).toMatch(/after the opening time/);
    expect(prisma.businessHours.upsert).not.toHaveBeenCalled();
  });
});

describe('logo', () => {
  beforeEach(() => signedInAs('OWNER'));

  it('stores the re-encoded image and points the salon at it', async () => {
    const response = await upload(
      new File([await png()], 'logo.png', { type: 'image/png' })
    );
    expect(response.status).toBe(200);
    const { logo } = await response.json();
    expect(logo.url).toMatch(
      new RegExp(`^/book/${SALON}/logo\\?v=[0-9a-f]{12}$`)
    );
    expect(prisma.business.update).toHaveBeenCalledWith({
      where: { id: SALON },
      data: { logo: logo.url },
    });
    const stored = asMock(prisma.businessLogo.upsert).mock.calls[0][0].create;
    expect(stored).toMatchObject({
      businessId: SALON,
      width: 120,
      height: 120,
    });
  });

  it('refuses a file of the wrong type before reading it', async () => {
    const response = await upload(
      new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' })
    );
    expect(response.status).toBe(400);
    expect((await response.json()).error.userMessage).toMatch(
      /PNG, JPG or WebP/
    );
  });

  it('refuses a file that claims to be a PNG and is not one', async () => {
    const response = await upload(
      new File(['not really'], 'logo.png', { type: 'image/png' })
    );
    expect(response.status).toBe(400);
    expect(prisma.businessLogo.upsert).not.toHaveBeenCalled();
  });

  it('removes it', async () => {
    const response = await DELETE(
      new NextRequest(`${url}/logo`, { method: 'DELETE' }),
      params
    );
    expect(response.status).toBe(200);
    expect(prisma.businessLogo.deleteMany).toHaveBeenCalledWith({
      where: { businessId: SALON },
    });
    expect(prisma.business.update).toHaveBeenCalledWith({
      where: { id: SALON },
      data: { logo: null },
    });
  });
});

describe('GET /book/[businessId]/logo', () => {
  const get = () =>
    getLogo(new NextRequest(`http://localhost/book/${SALON}/logo`), params);

  it('is 404 for a salon with no logo', async () => {
    asMock(prisma.businessLogo.findUnique).mockResolvedValue(null);
    expect((await get()).status).toBe(404);
  });

  it('serves the stored PNG as an image and nothing else', async () => {
    const bytes = await png();
    asMock(prisma.businessLogo.findUnique).mockResolvedValue({
      png: bytes,
      updatedAt: new Date('2026-12-09T12:00:00Z'),
    });
    const response = await get();
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('content-security-policy')).toContain(
      "default-src 'none'"
    );
    expect(Buffer.from(await response.arrayBuffer()).equals(bytes)).toBe(true);
  });
});
