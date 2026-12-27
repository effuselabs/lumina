import { randomBytes } from 'crypto';
import {
  type InvitationDelivery,
  sendStaffInvitation,
} from '@/lib/email/staff-invitation';
import { prisma } from '@/lib/prisma';
import { invitationUntil } from '@/lib/staff/invitation-date';
import { payTerms } from '@/lib/staff/pay-terms';
import { splitName } from '@/lib/staff/split-name';
import { Prisma, type StaffInvitation } from '@prisma/client';
import { compare, hash } from 'bcryptjs';
import { z } from 'zod';

/**
 * Inviting a stylist, and the stylist joining (#247).
 *
 * An invitation is a token: whoever holds it can join the salon in the role
 * it names. So it goes to two places only, the invited person's email and,
 * when no email went out, the owner or manager who asked. It is never
 * logged, and never listed with the pending invitations. The link carries it
 * after a `#`, which a browser keeps to itself, so it isn't in the request
 * log of this server or of anything in front of it either.
 */

const VALID_FOR_MS = 7 * 24 * 60 * 60 * 1000;
const MIN_PASSWORD = 8;

/** The pay terms and name the owner entered, kept until the stylist joins. */
const staffDataSchema = z.object({
  displayName: z.string().trim().min(1).max(100),
  title: z.string().trim().max(100).optional(),
  employmentType: z.enum(['COMMISSION', 'CHAIR_RENTAL', 'HYBRID']),
  commissionRate: z.number().min(0).max(100).optional(),
  chairRentalAmount: z.number().min(0).optional(),
  chairRentalPeriod: z.enum(['DAILY', 'WEEKLY', 'MONTHLY']).optional(),
  baseSalary: z.number().min(0).optional(),
});

export const invitationSchema = staffDataSchema.extend({
  // In lower case, the way they will most likely type it to sign in.
  email: z.string().trim().toLowerCase().email(),
  role: z.enum(['STAFF', 'MANAGER']).default('STAFF'),
  message: z.string().trim().max(1000).optional(),
});

/** Inviting someone already on the calendar, whose terms are on their row. */
export const stylistInvitationSchema = z.strictObject({
  staffId: z.string().cuid(),
  email: z.string().trim().toLowerCase().email(),
});

/** An invitation that can't be made or taken up, and what to say about it. */
export class InvitationError extends Error {
  constructor(
    readonly status: 400 | 404 | 409 | 410,
    readonly userMessage: string
  ) {
    super(userMessage);
    this.name = 'InvitationError';
  }
}

/** What the person who invited someone is told. */
export interface InvitationSent {
  id: string;
  email: string;
  delivery: InvitationDelivery;
  /** The last day it works, in the salon's time: "January 2". */
  until: string;
  /** Only when no email went out, for them to pass on themselves. */
  link: string | null;
}

const alreadyInvited = () =>
  new InvitationError(
    409,
    'They already have an invitation. You can send it again from the Staff page.'
  );

function invitationLink(token: string): string {
  const origin = (process.env.NEXT_PUBLIC_APP_URL ?? '').replace(/\/$/, '');
  return `${origin}/auth/staff-invite#token=${token}`;
}

/** Email it, record that it went, and say what happened. */
async function deliver(invitation: StaffInvitation): Promise<InvitationSent> {
  const [salon, inviter] = await Promise.all([
    prisma.business.findUniqueOrThrow({
      where: { id: invitation.businessId },
      select: { name: true, timezone: true },
    }),
    prisma.user.findUnique({
      where: { id: invitation.invitedBy },
      select: { name: true },
    }),
  ]);
  const link = invitationLink(invitation.token);
  const until = invitationUntil(invitation.expiresAt, salon.timezone);

  const delivery = await sendStaffInvitation(
    invitation.email,
    invitation.businessId,
    {
      stylistName: staffDataSchema.parse(invitation.staffData).displayName,
      inviterName: inviter?.name || salon.name,
      salonName: salon.name,
      message: invitation.message ?? undefined,
      link,
      until,
    }
  );
  if (delivery === 'emailed') {
    await prisma.staffInvitation.update({
      where: { id: invitation.id },
      data: { emailedAt: new Date() },
    });
  }

  return {
    id: invitation.id,
    email: invitation.email,
    delivery,
    until,
    link: delivery === 'emailed' ? null : link,
  };
}

/** Invite someone. The caller has proved they own or manage the salon. */
export async function inviteStylist(
  businessId: string,
  invitedBy: string,
  input: z.output<typeof invitationSchema>
): Promise<InvitationSent> {
  const { email, role, message, ...staffData } = input;
  return invite(businessId, invitedBy, { email, role, message, staffData });
}

/**
 * Give a stylist who was added by name their own sign-in (#276). They join
 * as the stylist they already are, with their hours, services and visits.
 */
export async function inviteExistingStylist(
  businessId: string,
  invitedBy: string,
  { staffId, email }: z.output<typeof stylistInvitationSchema>
): Promise<InvitationSent> {
  const stylist = await prisma.staff.findFirst({
    where: { id: staffId, businessId, isActive: true },
    select: {
      userId: true,
      displayName: true,
      title: true,
      employmentType: true,
      commissionRate: true,
      chairRentalAmount: true,
      chairRentalPeriod: true,
      baseSalary: true,
    },
  });
  if (!stylist) {
    throw new InvitationError(404, 'They’re no longer on the team.');
  }
  if (stylist.userId) {
    throw new InvitationError(409, 'They already sign in to Lumina.');
  }
  // One invitation each: a second address replaces the first, and one that
  // was cancelled can't be put back beside it.
  await prisma.staffInvitation.deleteMany({
    where: { businessId, staffId, status: { not: 'ACCEPTED' } },
  });
  return invite(businessId, invitedBy, {
    email,
    role: 'STAFF',
    staffId,
    staffData: staffDataSchema.parse({
      displayName: stylist.displayName,
      title: stylist.title ?? undefined,
      employmentType: stylist.employmentType,
      commissionRate: stylist.commissionRate?.toNumber(),
      chairRentalAmount: stylist.chairRentalAmount?.toNumber(),
      chairRentalPeriod: stylist.chairRentalPeriod ?? undefined,
      baseSalary: stylist.baseSalary?.toNumber(),
    }),
  });
}

async function invite(
  businessId: string,
  invitedBy: string,
  {
    email,
    role,
    message,
    staffId = null,
    staffData,
  }: {
    email: string;
    role: 'STAFF' | 'MANAGER';
    message?: string;
    staffId?: string | null;
    staffData: z.output<typeof staffDataSchema>;
  }
): Promise<InvitationSent> {
  const member = await prisma.businessUser.findFirst({
    where: {
      businessId,
      user: { email: { equals: email, mode: 'insensitive' } },
    },
    select: { id: true },
  });
  if (member) {
    throw new InvitationError(409, 'They’re already on the team.');
  }

  const earlier = await prisma.staffInvitation.findUnique({
    where: { businessId_email: { businessId, email } },
    select: { status: true, expiresAt: true },
  });
  if (earlier?.status === 'PENDING' && earlier.expiresAt > new Date()) {
    throw alreadyInvited();
  }

  // One row per person and salon, so an invitation that ran out, or was
  // taken up by someone who has since left, is made afresh in place.
  const fresh = {
    role,
    message: message || null,
    staffData,
    staffId,
    invitedBy,
    token: randomBytes(32).toString('hex'),
    expiresAt: new Date(Date.now() + VALID_FOR_MS),
    status: 'PENDING' as const,
    acceptedAt: null,
    emailedAt: null,
  };
  const invitation = await prisma.staffInvitation
    .upsert({
      where: { businessId_email: { businessId, email } },
      create: { businessId, email, ...fresh },
      update: fresh,
    })
    .catch(error => {
      // Invited twice at the same moment, from two devices.
      if (isTaken(error)) throw alreadyInvited();
      throw error;
    });

  return deliver(invitation);
}

/**
 * Send one again, good for another week. The link stays the same, so an
 * email that turns up late still works.
 */
export async function sendInvitationAgain(
  businessId: string,
  invitationId: string
): Promise<InvitationSent> {
  const { count } = await prisma.staffInvitation.updateMany({
    where: { id: invitationId, businessId, status: 'PENDING' },
    data: { expiresAt: new Date(Date.now() + VALID_FOR_MS) },
  });
  if (count === 0) {
    throw new InvitationError(
      404,
      'That invitation is gone. They may have joined already.'
    );
  }
  return deliver(
    await prisma.staffInvitation.findUniqueOrThrow({
      where: { id: invitationId },
    })
  );
}

/** Take an invitation back. Its link stops working at once. */
export async function cancelInvitation(
  businessId: string,
  invitationId: string
): Promise<void> {
  await prisma.staffInvitation.updateMany({
    where: { id: invitationId, businessId, status: 'PENDING' },
    data: { status: 'CANCELLED' },
  });
}

/** Undo a cancel: the same link works again, until the day it already had. */
export async function restoreInvitation(
  businessId: string,
  invitationId: string
): Promise<void> {
  const { count } = await prisma.staffInvitation.updateMany({
    where: { id: invitationId, businessId, status: 'CANCELLED' },
    data: { status: 'PENDING' },
  });
  if (count === 0) {
    throw new InvitationError(
      404,
      'That invitation is gone. Invite them again instead.'
    );
  }
}

/** What the invited person sees before they join. */
export interface InvitationOffer {
  salonName: string;
  inviterName: string | null;
  email: string;
  displayName: string;
  title: string | null;
  pay: string;
  message: string | null;
  until: string;
  /** They sign in to Lumina already, so they join with that password. */
  hasAccount: boolean;
}

/** An invitation that can still be taken up. */
async function openInvitation(token: string) {
  const invitation = await prisma.staffInvitation.findUnique({
    where: { token },
    include: {
      business: { select: { name: true, currency: true, timezone: true } },
      inviter: { select: { name: true } },
    },
  });
  if (!invitation || invitation.status !== 'PENDING') {
    throw new InvitationError(
      404,
      'This invitation has been used or cancelled. Ask the salon to send you a new one.'
    );
  }
  if (invitation.expiresAt < new Date()) {
    throw new InvitationError(
      410,
      'This invitation has run out. Ask the salon to send you a new one.'
    );
  }
  return invitation;
}

const accountFor = (email: string) =>
  prisma.user.findFirst({
    where: { email: { equals: email, mode: 'insensitive' } },
    select: { id: true, name: true, password: true },
  });

export async function readInvitation(token: string): Promise<InvitationOffer> {
  const invitation = await openInvitation(token);
  const terms = staffDataSchema.parse(invitation.staffData);
  return {
    salonName: invitation.business.name,
    inviterName: invitation.inviter.name,
    email: invitation.email,
    displayName: terms.displayName,
    title: terms.title || null,
    pay: payTerms(
      {
        employmentType: terms.employmentType,
        commissionRate: terms.commissionRate ?? null,
        chairRentalAmount: terms.chairRentalAmount ?? null,
        chairRentalPeriod: terms.chairRentalPeriod ?? null,
        baseSalary: terms.baseSalary ?? null,
      },
      invitation.business.currency
    ),
    message: invitation.message,
    until: invitationUntil(invitation.expiresAt, invitation.business.timezone),
    hasAccount: (await accountFor(invitation.email)) !== null,
  };
}

/**
 * Join the salon: an account if they have none, a place on the team, and a
 * stylist's row for the calendar.
 */
export async function acceptInvitation(
  token: string,
  person: { name?: string; password: string }
): Promise<void> {
  const invitation = await openInvitation(token);
  const terms = staffDataSchema.parse(invitation.staffData);
  const account = await accountFor(invitation.email);

  // The link proves someone was sent it, which since #247 can be the owner.
  // Adding an existing account to a salon takes that account's password.
  if (
    account &&
    !(account.password && (await compare(person.password, account.password)))
  ) {
    throw new InvitationError(
      400,
      'That isn’t the password for this account. Use the one you sign in to Lumina with.'
    );
  }

  if (!account && person.password.length < MIN_PASSWORD) {
    throw new InvitationError(
      400,
      `Choose a password of at least ${MIN_PASSWORD} characters.`
    );
  }

  const name = account?.name || person.name?.trim() || terms.displayName;
  const password = account ? null : await hash(person.password, 12);

  try {
    await prisma.$transaction(async tx => {
      // Claimed first, so one invitation can't be taken up twice at once.
      const { count } = await tx.staffInvitation.updateMany({
        where: { id: invitation.id, status: 'PENDING' },
        data: { status: 'ACCEPTED', acceptedAt: new Date() },
      });
      if (count === 0) {
        throw new InvitationError(
          404,
          'This invitation has been used or cancelled. Ask the salon to send you a new one.'
        );
      }

      const userId =
        account?.id ??
        (
          await tx.user.create({
            data: { email: invitation.email, name, password, role: 'STAFF' },
            select: { id: true },
          })
        ).id;

      await tx.businessUser.create({
        data: {
          businessId: invitation.businessId,
          userId,
          role: invitation.role,
        },
      });
      // Already on the calendar without an account: this gives them one, and
      // leaves their row as the salon has it.
      if (invitation.staffId) {
        const { count: linked } = await tx.staff.updateMany({
          where: {
            id: invitation.staffId,
            businessId: invitation.businessId,
            userId: null,
          },
          data: { userId, isActive: true, endDate: null },
        });
        if (linked === 1) return;
      }
      const details = {
        ...splitName(name),
        displayName: terms.displayName,
        title: terms.title || null,
        employmentType: terms.employmentType,
        commissionRate: terms.commissionRate ?? null,
        chairRentalAmount: terms.chairRentalAmount ?? null,
        chairRentalPeriod: terms.chairRentalPeriod ?? null,
        baseSalary: terms.baseSalary ?? null,
      };
      // Someone coming back picks up where they left off: their past visits
      // are on the row they had.
      const { count: returned } = await tx.staff.updateMany({
        where: { userId, businessId: invitation.businessId },
        data: { ...details, isActive: true, endDate: null },
      });
      if (returned === 0) {
        await tx.staff.create({
          data: { businessId: invitation.businessId, userId, ...details },
        });
      }
    });
  } catch (error) {
    // One membership and one stylist's row each, in any one salon.
    if (isTaken(error)) {
      throw new InvitationError(
        409,
        'This account is on the team already. Sign in to open the salon.'
      );
    }
    throw error;
  }
}

function isTaken(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}
