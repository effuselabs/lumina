import { prisma } from '@/lib/prisma';
import type { WeeklyHours } from '@/lib/services/business-hours';
import { staffWeek } from '@/lib/services/staff-hours';
import { invitationUntil } from '@/lib/staff/invitation-date';
import { type PayTerms, payTerms } from '@/lib/staff/pay-terms';

/**
 * The Staff screen's list (#164): each stylist with the week they work, what
 * they do and how they're paid, and the invitations not yet taken up. Read
 * on the server for a business the caller has proved they belong to.
 */

interface RosterStylist {
  id: string;
  name: string;
  firstName: string;
  title: string | null;
  email: string;
  role: string;
  active: boolean;
  /** Still a member, so still able to sign in. */
  member: boolean;
  /** Visits booked with them from now on. */
  upcoming: number;
  week: WeeklyHours;
  services: { id: string; name: string }[];
  pay: string;
  /** What the details form starts from (the legacy edit dialog). */
  details: PayTerms & {
    displayName: string;
    title: string | null;
    role: string;
    isActive: boolean;
  };
}

export interface RosterInvitation {
  id: string;
  email: string;
  /** Whether its email has gone out. If not, the link is still to be sent. */
  emailed: boolean;
  /** The last day it works, in the salon's time: "January 2". */
  until: string;
}

export interface StaffRoster {
  stylists: RosterStylist[];
  invitations: RosterInvitation[];
}

const amount = (value: { toNumber(): number } | null) =>
  value === null ? null : value.toNumber();

export async function staffRoster(
  businessId: string,
  { currency, timezone }: { currency: string; timezone: string },
  now: Date = new Date()
): Promise<StaffRoster> {
  const [staff, members, invitations, booked] = await Promise.all([
    prisma.staff.findMany({
      where: { businessId },
      orderBy: [{ isActive: 'desc' }, { displayName: 'asc' }],
      select: {
        id: true,
        userId: true,
        firstName: true,
        displayName: true,
        title: true,
        isActive: true,
        employmentType: true,
        commissionRate: true,
        chairRentalAmount: true,
        chairRentalPeriod: true,
        baseSalary: true,
        user: { select: { email: true } },
        services: {
          where: { service: { isActive: true } },
          select: { service: { select: { id: true, name: true } } },
          orderBy: { service: { name: 'asc' } },
        },
      },
    }),
    prisma.businessUser.findMany({
      where: { businessId },
      select: { userId: true, role: true },
    }),
    prisma.staffInvitation.findMany({
      where: { businessId, status: 'PENDING', expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
      // Never the token: whoever holds it can join the salon (#247).
      select: { id: true, email: true, emailedAt: true, expiresAt: true },
    }),
    prisma.appointment.groupBy({
      by: ['staffId'],
      where: {
        businessId,
        startTime: { gte: now },
        status: { notIn: ['CANCELLED', 'COMPLETED', 'NO_SHOW'] },
      },
      _count: true,
    }),
  ]);

  const roleOf = new Map(members.map(member => [member.userId, member.role]));
  const upcoming = new Map(booked.map(row => [row.staffId, row._count]));
  const weeks = await Promise.all(
    staff.map(person => staffWeek(businessId, person.id))
  );

  return {
    stylists: staff.map((person, index) => {
      const terms: PayTerms = {
        employmentType: person.employmentType,
        commissionRate: amount(person.commissionRate),
        chairRentalAmount: amount(person.chairRentalAmount),
        chairRentalPeriod: person.chairRentalPeriod,
        baseSalary: amount(person.baseSalary),
      };
      const role = roleOf.get(person.userId) ?? 'STAFF';
      return {
        id: person.id,
        name: person.displayName,
        firstName: person.firstName,
        title: person.title,
        email: person.user.email,
        role,
        active: person.isActive,
        member: roleOf.has(person.userId),
        upcoming: upcoming.get(person.id) ?? 0,
        week: weeks[index],
        services: person.services.map(link => link.service),
        pay: payTerms(terms, currency),
        details: {
          ...terms,
          displayName: person.displayName,
          title: person.title,
          role,
          isActive: person.isActive,
        },
      };
    }),
    invitations: invitations.map(invitation => ({
      id: invitation.id,
      email: invitation.email,
      emailed: invitation.emailedAt !== null,
      until: invitationUntil(invitation.expiresAt, timezone),
    })),
  };
}
