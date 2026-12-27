import { expect, test } from './test';
import { PrismaClient } from '@prisma/client';

let prisma: PrismaClient | undefined;

function client(): PrismaClient {
  prisma ??= new PrismaClient();
  return prisma;
}

/**
 * This browser project's place in the config, from 0. Specs that book use it
 * to keep each project to its own day or time, so projects running at once
 * never compete for one slot.
 */
export function projectIndex(): number {
  const info = test.info();
  const index = info.config.projects.findIndex(
    project => project.name === info.project.name
  );
  return index < 0 ? 0 : index;
}

/** The seeded salon. Looked up, not hardcoded, because each seed mints new IDs. */
export async function seededBusiness() {
  const business = await client().business.findFirst({
    // By name: specs sign up salons of their own beside it.
    where: { slug: 'lumina-demo-salon' },
    select: { id: true, name: true, slug: true, timezone: true, email: true },
  });

  if (!business) {
    throw new Error(
      'No active business found. Run `npm run db:seed` before the E2E suite.'
    );
  }

  return business;
}

/**
 * The first date at least a week out on which the business is open.
 *
 * This used to be a flat `date.getDate() + 7`, which always lands on the
 * same weekday as today. The demo salon is closed on Sundays, so the whole
 * suite failed every Sunday and passed the rest of the week — a scheduled
 * flake that looks exactly like a real availability regression. It cost a
 * red build on a PR that had nothing to do with it.
 *
 * Reading the seeded business hours instead means the spec keeps working if
 * those hours change, and cannot be broken again by the day it runs on.
 *
 * The date string is still derived in UTC, matching what the availability
 * API expects today. That is wrong for a business in another zone and is
 * tracked separately in docs/PLAN.md; fixing it here would hide the bug the
 * timezone gate is being written to catch.
 */
export async function nextOpenDate(
  businessId: string,
  skipOpenDays = 0
): Promise<string> {
  const openDays = await client().businessHours.findMany({
    where: { businessId, isClosed: false },
    select: { dayOfWeek: true },
  });

  const openDayNumbers = new Set(openDays.map(hours => hours.dayOfWeek));
  expect(
    openDayNumbers.size,
    'the seeded business is open on at least one day of the week'
  ).toBeGreaterThan(0);

  const candidate = new Date();
  candidate.setDate(candidate.getDate() + 7);

  // Enough steps to reach the (skipOpenDays + 1)-th open day even for a
  // business open on a single weekday, which is one week per day skipped.
  const horizon = 7 * (skipOpenDays + 1);
  let found = 0;

  for (let attempt = 0; attempt < horizon; attempt += 1) {
    if (openDayNumbers.has(candidate.getUTCDay())) {
      if (found === skipOpenDays) {
        return candidate.toISOString().split('T')[0];
      }
      found += 1;
    }
    candidate.setDate(candidate.getDate() + 1);
  }

  throw new Error(
    `No open day number ${skipOpenDays + 1} found within ${horizon} days of ` +
      `${candidate.toISOString()} — business hours seeded as open on days ` +
      `[${[...openDayNumbers].join(', ')}]`
  );
}

/**
 * The part of a Prisma `staff` filter that keeps stylists rostered on `date`
 * ("2026-12-21"). The seed gives each stylist their own weekdays, so a spec
 * that picks a fixed stylist and then a date fails every week on the day
 * that stylist has off. That happened three times before this existed: pick
 * the date first, then a stylist with this.
 */
export function rosteredOn(date: string) {
  return {
    staffAvailability: {
      some: { dayOfWeek: new Date(`${date}T12:00:00Z`).getUTCDay() },
    },
  };
}

/**
 * A service a client could actually book on the given weekday.
 *
 * Two filters, and the second is the one that was missing. The seed
 * assigns services to staff by specialty, so a service can end up with
 * nobody able to perform it. But staff are also seeded with their own
 * weekly availability, and not every one of them works every day: on one
 * seeded salon, six of the twenty-four had no StaffAvailability row for
 * Tuesday through Friday. So a service could pass "somebody can perform it"
 * and still have nobody rostered on the day being asked about, and the API
 * would correctly return no slots — about four services in a hundred.
 *
 * Which service `findFirst` or "the first card" picks is arbitrary but
 * stable for a given seed, so that failure was deterministic: it recurred
 * on every retry, on the days the calendar landed on the wrong weekday.
 *
 * The name has to be unique within the salon, because the booking test
 * finds the card by it. The seed is random, so that is checked here rather
 * than assumed.
 */
export async function bookableServiceOn(businessId: string, dayOfWeek: number) {
  const candidates = await client().service.findMany({
    where: {
      businessId,
      isActive: true,
      isOnline: true,
      staff: {
        some: {
          staff: {
            isActive: true,
            acceptsOnlineBookings: true,
            staffAvailability: { some: { dayOfWeek } },
          },
        },
      },
    },
    select: { id: true, name: true, duration: true },
    orderBy: { name: 'asc' },
  });

  const listed = await client().service.groupBy({
    by: ['name'],
    where: { businessId, isActive: true, isOnline: true },
    _count: { name: true },
  });
  const duplicated = new Set(
    listed.filter(row => row._count.name > 1).map(row => row.name)
  );
  const service = candidates.find(candidate => !duplicated.has(candidate.name));

  expect(
    service,
    `a service that is active and online, uniquely named, with staff who ` +
      `accept online bookings and are rostered on day ${dayOfWeek}`
  ).toBeTruthy();

  return service!;
}
