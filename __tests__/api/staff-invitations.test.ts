/**
 * `NextResponse` extends the Web `Response`, which jsdom does not provide.
 *
 * @jest-environment node
 */
import { POST as sendAgain } from '@/app/api/businesses/[businessId]/invitations/[invitationId]/route';
import {
  DELETE as cancel,
  PATCH as restore,
} from '@/app/api/businesses/[businessId]/invitations/[invitationId]/route';
import { POST as invite } from '@/app/api/businesses/[businessId]/invitations/route';
import { POST as accept } from '@/app/api/staff/invite/accept/route';
import { POST as verify } from '@/app/api/staff/invite/verify/route';
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { readOutbox } from '@/lib/email/outbox';
import { prisma } from '@/lib/prisma';
import { staffRoster } from '@/lib/services/staff-roster';
import { hash } from 'bcryptjs';
import { mkdtemp, rm } from 'fs/promises';
import { NextRequest } from 'next/server';
import { tmpdir } from 'os';
import path from 'path';
import { inspect } from 'util';

/**
 * Inviting a stylist (#247): the answer says what happened to the email, the
 * token goes to the invited person or to whoever invited them and to no log,
 * and the stylist can join with it.
 */

jest.mock('@/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/prisma', () => {
  const client = {
    $transaction: jest.fn(),
    business: { findUniqueOrThrow: jest.fn() },
    businessUser: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
    },
    user: { findUnique: jest.fn(), findFirst: jest.fn(), create: jest.fn() },
    staff: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      updateMany: jest.fn(),
    },
    appointment: { groupBy: jest.fn(async () => []) },
    $queryRaw: jest.fn(),
    attemptCount: { deleteMany: jest.fn() },
    staffInvitation: {
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      findMany: jest.fn(),
      upsert: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
    },
  };
  return { prisma: client };
});
// The real one loads react-dom through a dynamic import that Jest cannot run.
jest.mock('@react-email/render', () => ({
  render: async (email: React.ReactElement) =>
    jest.requireActual('react-dom/server').renderToStaticMarkup(email),
}));
const mockSend = jest.fn();
jest.mock('resend', () => ({
  Resend: jest.fn(() => ({ emails: { send: mockSend } })),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { auth } = require('@/auth');

const SALON = 'clsalonaaaaaaaaaaaaaaaaaa';
const MIA = 'mia@example.com';
const terms = {
  displayName: 'Mia',
  title: 'Senior stylist',
  employmentType: 'COMMISSION',
  commissionRate: 45,
};

/** Everything written to the console, objects opened up. */
const logged: string[] = [];
const env = process.env;
let outbox: string;

function signedInAs(role: string | null) {
  asMock(auth).mockResolvedValue({ user: { id: 'owner' } });
  asMock(prisma.businessUser.findUnique).mockResolvedValue(
    role ? { role } : null
  );
}

const post = (url: string, body: unknown = {}) =>
  new NextRequest(`http://localhost${url}`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
const inviteMia = (body: object = {}) =>
  invite(post('/invitations', { ...terms, email: MIA, ...body }), {
    params: Promise.resolve({ businessId: SALON }),
  });
const one = {
  params: Promise.resolve({ businessId: SALON, invitationId: 'inv' }),
};

/** The token the last invitation was saved with. */
const savedToken = (): string =>
  asMock(prisma.staffInvitation.upsert).mock.calls.at(-1)[0].create.token;

const waiting = (over: object = {}) => ({
  id: 'inv',
  businessId: SALON,
  invitedBy: 'owner',
  email: MIA,
  role: 'STAFF',
  status: 'PENDING',
  token: 'the-secret-token',
  message: null,
  staffData: terms,
  expiresAt: new Date('2099-01-02T18:00:00Z'),
  business: { name: 'Studio', currency: 'CAD', timezone: 'America/Winnipeg' },
  inviter: { name: 'Avery' },
  ...over,
});

beforeEach(async () => {
  jest.clearAllMocks();
  logged.length = 0;
  for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    jest
      .spyOn(console, level)
      .mockImplementation(
        (...args) => void logged.push(inspect(args, { depth: 9 }))
      );
  }
  outbox = await mkdtemp(path.join(tmpdir(), 'invitations-'));
  process.env = {
    ...env,
    NEXT_PUBLIC_APP_URL: 'https://salon.test',
    EMAIL_FROM: 'noreply@salon.test',
    EMAIL_OUTBOX_DIR: outbox,
    EMAIL_TRANSPORT: 'outbox',
    RESEND_API_KEY: '',
    EMAIL_RECIPIENTS: 'anyone',
  };
  asMock(prisma.$transaction).mockImplementation(work => work(prisma));
  asMock(prisma.business.findUniqueOrThrow).mockResolvedValue({
    name: 'Studio',
    timezone: 'America/Winnipeg',
  });
  asMock(prisma.user.findUnique).mockResolvedValue({ name: 'Avery' });
  asMock(prisma.user.findFirst).mockResolvedValue(null);
  asMock(prisma.user.create).mockResolvedValue({ id: 'mia' });
  asMock(prisma.businessUser.findFirst).mockResolvedValue(null);
  asMock(prisma.staffInvitation.findUnique).mockResolvedValue(null);
  asMock(prisma.staffInvitation.updateMany).mockResolvedValue({ count: 1 });
  asMock(prisma.staff.updateMany).mockResolvedValue({ count: 0 });
  asMock(prisma.$queryRaw).mockResolvedValue([{ count: 1 }]);
  asMock(prisma.staffInvitation.upsert).mockImplementation(({ create }) =>
    Promise.resolve({ id: 'inv', ...create })
  );
});

afterEach(async () => {
  jest.restoreAllMocks();
  process.env = env;
  await rm(outbox, { recursive: true, force: true });
});

describe('what the owner is told, and who gets the link', () => {
  beforeEach(() => signedInAs('OWNER'));

  it('emails the stylist, and keeps the link to that email', async () => {
    const response = await inviteMia({
      email: ' Mia@Example.com ',
      message: 'See you <b>Tuesday</b>',
    });
    const answer = await response.json();
    const token = savedToken();

    expect(response.status).toBe(201);
    expect(answer).toMatchObject({
      delivery: 'emailed',
      email: MIA,
      link: null,
    });
    expect(JSON.stringify(answer)).not.toContain(token);
    expect(asMock(prisma.staffInvitation.update)).toHaveBeenCalledWith({
      where: { id: 'inv' },
      data: { emailedAt: expect.any(Date) },
    });

    const [email, ...others] = await readOutbox(outbox);
    expect(others).toEqual([]);
    expect(email).toMatchObject({
      to: MIA,
      subject: 'Join Studio on Lumina',
      templateType: 'staff_invitation',
    });
    const link = `https://salon.test/auth/staff-invite#token=${token}`;
    expect(email.text).toContain(link);
    expect(email.html).toContain(link);
    expect(email.html).toContain('&lt;b&gt;Tuesday');
    expect(email.text).toContain(`works until ${answer.until}`);

    expect(logged.join()).toContain('staff_invitation');
    expect(logged.join()).not.toContain(token);
  });

  it('says email isn’t set up, and hands over the link', async () => {
    process.env.EMAIL_TRANSPORT = '';
    const answer = await (await inviteMia()).json();
    expect(answer).toMatchObject({
      delivery: 'not_set_up',
      link: `https://salon.test/auth/staff-invite#token=${savedToken()}`,
    });
    expect(prisma.staffInvitation.update).not.toHaveBeenCalled();
    expect(logged.join()).not.toContain(savedToken());
  });

  it.each([
    [
      'refuses it',
      () =>
        mockSend.mockResolvedValue({
          error: { message: 'domain not verified' },
        }),
    ],
    [
      'can’t be reached',
      () => mockSend.mockRejectedValue(new Error('ECONNRESET')),
    ],
  ])('hands over the link when the email provider %s', async (_how, fail) => {
    process.env.EMAIL_TRANSPORT = '';
    process.env.RESEND_API_KEY = 're_test';
    fail();
    const answer = await (await inviteMia()).json();
    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(answer.delivery).toBe('failed');
    expect(answer.link).toContain(savedToken());
    expect(prisma.staffInvitation.update).not.toHaveBeenCalled();
    expect(logged.join()).toContain('Email send error');
    expect(logged.join()).not.toContain(savedToken());
  });

  it('sends one again with the same link, for another week', async () => {
    asMock(prisma.staffInvitation.findUniqueOrThrow).mockResolvedValue(
      waiting()
    );
    const answer = await (await sendAgain(post('/inv'), one)).json();
    expect(answer.delivery).toBe('emailed');
    expect(prisma.staffInvitation.updateMany).toHaveBeenCalledWith({
      where: { id: 'inv', businessId: SALON, status: 'PENDING' },
      data: { expiresAt: expect.any(Date) },
    });
    expect((await readOutbox(outbox))[0].text).toContain('the-secret-token');
    expect(logged.join()).not.toContain('the-secret-token');
  });

  it('refuses a second invitation while the first is waiting', async () => {
    asMock(prisma.staffInvitation.findUnique).mockResolvedValue(waiting());
    expect((await inviteMia()).status).toBe(409);
    expect(await readOutbox(outbox)).toEqual([]);
  });

  it('invites again once the first has run out', async () => {
    asMock(prisma.staffInvitation.findUnique).mockResolvedValue(
      waiting({ expiresAt: new Date('2020-01-01') })
    );
    expect((await inviteMia()).status).toBe(201);
  });

  it('refuses someone already on the team', async () => {
    asMock(prisma.businessUser.findFirst).mockResolvedValue({ id: 'member' });
    expect((await inviteMia()).status).toBe(409);
    expect(prisma.staffInvitation.upsert).not.toHaveBeenCalled();
  });

  it('can’t be used to make another owner', async () => {
    expect((await inviteMia({ role: 'OWNER' })).status).toBe(400);
  });
});

describe('a stylist already on the calendar, with no account (#276)', () => {
  const STYLIST = 'clstylistaaaaaaaaaaaaaaaa';
  const inviteStylist = () =>
    invite(post('/invitations', { staffId: STYLIST, email: MIA }), {
      params: Promise.resolve({ businessId: SALON }),
    });
  const row = (over: object = {}) => ({
    userId: null,
    displayName: 'Mia',
    title: null,
    employmentType: 'COMMISSION',
    commissionRate: null,
    chairRentalAmount: null,
    chairRentalPeriod: null,
    baseSalary: null,
    ...over,
  });

  beforeEach(() => signedInAs('MANAGER'));

  it('needs only their email, and keeps whose invitation it is', async () => {
    asMock(prisma.staff.findFirst).mockResolvedValue(row());
    expect((await inviteStylist()).status).toBe(201);
    expect(asMock(prisma.staff.findFirst).mock.calls[0][0].where).toEqual({
      id: STYLIST,
      businessId: SALON,
      isActive: true,
    });
    expect(
      asMock(prisma.staffInvitation.upsert).mock.calls[0][0].create
    ).toMatchObject({ email: MIA, role: 'STAFF', staffId: STYLIST });
  });

  it.each([
    ['another salon’s stylist', null, 404],
    ['someone with an account', row({ userId: 'mia' }), 409],
  ])('refuses %s', async (_who, found, status) => {
    asMock(prisma.staff.findFirst).mockResolvedValue(found);
    expect((await inviteStylist()).status).toBe(status);
    expect(prisma.staffInvitation.upsert).not.toHaveBeenCalled();
  });

  it('gives that stylist the account, rather than making a second one', async () => {
    asMock(prisma.staffInvitation.findUnique).mockResolvedValue(
      waiting({ staffId: STYLIST })
    );
    asMock(prisma.staff.updateMany).mockResolvedValue({ count: 1 });
    const joined = await accept(
      post('/accept', { token: 'the-secret-token', password: 'long enough' })
    );
    expect(joined.status).toBe(201);
    expect(asMock(prisma.staff.updateMany).mock.calls).toEqual([
      [
        {
          where: { id: STYLIST, businessId: SALON, userId: null },
          data: { userId: 'mia', isActive: true, endDate: null },
        },
      ],
    ]);
    expect(prisma.staff.create).not.toHaveBeenCalled();
  });
});

describe('who may invite, resend and cancel', () => {
  it.each([
    ['a stylist', 'STAFF'],
    ['the front desk', 'RECEPTIONIST'],
    ['someone from another salon', null],
  ])('not %s', async (_who, role) => {
    signedInAs(role);
    expect((await inviteMia()).status).toBe(403);
    expect((await sendAgain(post('/inv'), one)).status).toBe(403);
    expect((await cancel(post('/inv'), one)).status).toBe(403);
    expect((await restore(post('/inv'), one)).status).toBe(403);
    expect(prisma.staffInvitation.upsert).not.toHaveBeenCalled();
    expect(prisma.staffInvitation.updateMany).not.toHaveBeenCalled();
    expect(prisma.staffInvitation.deleteMany).not.toHaveBeenCalled();
  });

  it('cancels only this salon’s invitation', async () => {
    signedInAs('MANAGER');
    expect((await cancel(post('/inv'), one)).status).toBe(200);
    expect(prisma.staffInvitation.updateMany).toHaveBeenCalledWith({
      where: { id: 'inv', businessId: SALON, status: 'PENDING' },
      data: { status: 'CANCELLED' },
    });
  });

  it('puts back only what this salon cancelled', async () => {
    signedInAs('MANAGER');
    asMock(prisma.staffInvitation.updateMany).mockResolvedValueOnce({
      count: 1,
    });
    expect((await restore(post('/inv'), one)).status).toBe(200);
    expect(prisma.staffInvitation.updateMany).toHaveBeenCalledWith({
      where: { id: 'inv', businessId: SALON, status: 'CANCELLED' },
      data: { status: 'PENDING' },
    });

    asMock(prisma.staffInvitation.updateMany).mockResolvedValueOnce({
      count: 0,
    });
    expect((await restore(post('/inv'), one)).status).toBe(404);
  });

  it('never reads the token for the Staff page', async () => {
    asMock(prisma.staff.findMany).mockResolvedValue([]);
    asMock(prisma.businessUser.findMany).mockResolvedValue([]);
    asMock(prisma.staffInvitation.findMany).mockResolvedValue([
      waiting({ emailedAt: null }),
    ]);
    const roster = await staffRoster(SALON, {
      currency: 'CAD',
      timezone: 'America/Winnipeg',
    });
    expect(roster.invitations).toEqual([
      { id: 'inv', email: MIA, emailed: false, until: 'January 2' },
    ]);
    expect(
      asMock(prisma.staffInvitation.findMany).mock.calls[0][0].select
    ).not.toHaveProperty('token');
  });
});

describe('joining', () => {
  const token = 'the-secret-token';
  const join = (body: object = {}) =>
    accept(
      post('/accept', {
        token,
        name: 'Mia Chen',
        password: 'long enough',
        ...body,
      })
    );

  it('shows what was offered, without the token', async () => {
    asMock(prisma.staffInvitation.findUnique).mockResolvedValue(waiting());
    const offer = await (await verify(post('/verify', { token }))).json();
    expect(offer).toEqual({
      salonName: 'Studio',
      inviterName: 'Avery',
      email: MIA,
      displayName: 'Mia',
      title: 'Senior stylist',
      pay: '45% commission',
      message: null,
      until: 'January 2',
      hasAccount: false,
    });
  });

  it('makes the account, the membership and the stylist', async () => {
    asMock(prisma.staffInvitation.findUnique).mockResolvedValue(waiting());
    expect((await join()).status).toBe(201);
    expect(asMock(prisma.user.create).mock.calls[0][0].data).toMatchObject({
      email: MIA,
      name: 'Mia Chen',
      role: 'STAFF',
    });
    expect(prisma.businessUser.create).toHaveBeenCalledWith({
      data: { businessId: SALON, userId: 'mia', role: 'STAFF' },
    });
    // First and last name are required, and leaving them out behind an
    // `as any` is why nobody had ever been able to join.
    expect(asMock(prisma.staff.create).mock.calls[0][0].data).toMatchObject({
      firstName: 'Mia',
      lastName: 'Chen',
      displayName: 'Mia',
      commissionRate: 45,
    });
  });

  it('asks an existing account for its own password', async () => {
    asMock(prisma.staffInvitation.findUnique).mockResolvedValue(waiting());
    asMock(prisma.user.findFirst).mockResolvedValue({
      id: 'mia',
      name: 'Mia Chen',
      password: await hash('hers', 4),
    });
    expect((await join({ password: 'a guess' })).status).toBe(400);
    expect(prisma.businessUser.create).not.toHaveBeenCalled();
    expect((await join({ password: 'hers' })).status).toBe(201);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it.each([
    ['used', { status: 'ACCEPTED' }, 404],
    ['run out', { expiresAt: new Date('2020-01-01') }, 410],
  ])('refuses one that has been %s', async (_what, over, status) => {
    asMock(prisma.staffInvitation.findUnique).mockResolvedValue(waiting(over));
    expect((await verify(post('/verify', { token }))).status).toBe(status);
    expect((await join()).status).toBe(status);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('stops after ten tries in 15 minutes, before looking at the password', async () => {
    asMock(prisma.$queryRaw).mockResolvedValue([{ count: 11 }]);
    const response = await accept(
      post('/accept', { token: 'the-secret-token', password: 'a-guess' })
    );
    expect(response.status).toBe(429);
    expect(prisma.staffInvitation.findUnique).not.toHaveBeenCalled();
  });

  it('lets one person through when it is used twice at once', async () => {
    asMock(prisma.staffInvitation.findUnique).mockResolvedValue(waiting());
    asMock(prisma.staffInvitation.updateMany).mockResolvedValue({ count: 0 });
    expect((await join()).status).toBe(404);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('keeps the token out of the log and the answer when the database fails', async () => {
    asMock(prisma.staffInvitation.findUnique).mockRejectedValue(
      new Error(`Invalid invocation: { where: { token: "${token}" } }`)
    );
    for (const response of [
      await verify(post('/verify', { token })),
      await join(),
    ]) {
      expect(response.status).toBe(500);
      expect(await response.text()).not.toContain(token);
    }
    expect(logged.join()).toContain('Unexpected failure');
    expect(logged.join()).not.toContain(token);
  });
});
