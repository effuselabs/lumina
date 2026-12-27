import { Prisma } from '@prisma/client';
import { readFileSync, readdirSync, statSync } from 'fs';
import { join, relative, sep } from 'path';
import { z } from 'zod';
import {
  PublicAvailabilityResponse,
  PublicBookingCreatedResponse,
  PublicEmailChoicesResponse,
  PublicVisitChangedResponse,
  PublicVisitTimesResponse,
} from '@/lib/booking/public-responses';

/**
 * The public booking API answers anonymous visitors, so what it returns is an
 * allow-list (#151). These tests pin every field each response may carry: a
 * new one fails here until someone adds it on purpose, in a diff a reviewer
 * sees. They also check every public route sends its success through a
 * schema, and that a schema strips what it does not name.
 */

/** Every field path a schema allows, e.g. `availableSlots[].staffName`. */
function fieldsOf(schema: z.ZodType, prefix = ''): string[] {
  if (schema instanceof z.ZodOptional || schema instanceof z.ZodNullable) {
    return fieldsOf(schema.unwrap() as z.ZodType, prefix);
  }
  if (schema instanceof z.ZodArray) {
    return fieldsOf(schema.element as z.ZodType, `${prefix}[]`);
  }
  if (schema instanceof z.ZodRecord) {
    return fieldsOf(schema.valueType as z.ZodType, `${prefix}{}`);
  }
  if (schema instanceof z.ZodObject) {
    return Object.entries(schema.shape as Record<string, z.ZodType>).flatMap(
      ([key, value]) => {
        const path = prefix ? `${prefix}.${key}` : key;
        const nested = fieldsOf(value, path);
        return nested.length > 0 ? nested : [path];
      }
    );
  }
  return [];
}

const SLOT = [
  'startTime',
  'endTime',
  'staffId',
  'staffName',
  'isAvailable',
  'totalDuration',
  'totalPrice',
  'services[].id',
  'services[].name',
  'services[].duration',
  'services[].price',
];

describe('public booking responses carry only allow-listed fields', () => {
  it('availability: times, without diagnostics', () => {
    expect(fieldsOf(PublicAvailabilityResponse)).toEqual([
      ...SLOT.map(field => `availableSlots[].${field}`),
      ...SLOT.map(field => `alternatives[].${field}`),
      'nextAvailableDate',
      'requestedDate',
      'timezone',
      'totalSlotsFound',
    ]);
  });

  it('a new booking', () => {
    expect(fieldsOf(PublicBookingCreatedResponse)).toEqual([
      'appointment.id',
      'appointment.confirmationNumber',
      'appointment.dateTime',
      'appointment.services[].id',
      'appointment.services[].name',
      'appointment.services[].duration',
      'appointment.services[].price',
      'appointment.staff.id',
      'appointment.staff.displayName',
      'appointment.staff.title',
      'appointment.client.firstName',
      'appointment.client.lastName',
      'appointment.client.email',
      'appointment.client.phone',
      'appointment.totalDuration',
      'appointment.totalPrice',
      'appointment.notes',
      'appointment.business.name',
      'appointment.business.address',
      'appointment.business.phone',
      'appointment.business.email',
      'confirmationSent',
      'managePath',
      'message',
    ]);
  });
});

describe('a client’s own visit', () => {
  it('sends times and whether an email went, and nothing about anyone', () => {
    expect(fieldsOf(PublicVisitTimesResponse)).toEqual([
      'times[].startTime',
      'times[].endTime',
      'nextDate',
    ]);
    expect(fieldsOf(PublicVisitChangedResponse)).toEqual(['emailed']);
  });

  it('answers a change to their emails with the choices alone', () => {
    expect(fieldsOf(PublicEmailChoicesResponse)).toEqual([
      'reminders',
      'offers',
    ]);
  });
});

describe('a schema', () => {
  it('strips a field it does not name', () => {
    const slot = {
      startTime: '2026-10-29T17:30:00Z',
      endTime: '2026-10-29T18:30:00Z',
      staffId: 's1',
      staffName: 'Sam',
      isAvailable: true,
      totalDuration: 60,
      totalPrice: 85,
    };
    const answer = {
      availableSlots: [slot],
      alternatives: [],
      requestedDate: '2026-10-29',
      timezone: 'America/Los_Angeles',
      totalSlotsFound: 1,
    };
    expect(
      PublicAvailabilityResponse.parse({
        ...answer,
        availableSlots: [
          { ...slot, lastName: 'Okafor', email: 'sam@salon.test' },
        ],
        metadata: { businessId: 'b1' },
      })
    ).toEqual(answer);
  });

  it('sends a Prisma Decimal as the string JSON would', () => {
    const sent = PublicAvailabilityResponse.parse({
      availableSlots: [
        {
          startTime: new Date('2026-10-29T17:30:00Z'),
          endTime: new Date('2026-10-29T18:30:00Z'),
          staffId: 's1',
          staffName: 'Sam',
          isAvailable: true,
          totalDuration: 60,
          totalPrice: new Prisma.Decimal('85.5'),
        },
      ],
      alternatives: [],
      requestedDate: '2026-10-29',
      timezone: 'America/Los_Angeles',
      totalSlotsFound: 1,
    });

    expect(JSON.parse(JSON.stringify(sent)).availableSlots[0].totalPrice).toBe(
      '85.5'
    );
  });
});

describe('every public booking route', () => {
  const root = join(process.cwd(), 'app/api/public');
  const routes = (function walk(dir: string): string[] {
    return readdirSync(dir).flatMap(name => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return walk(path);
      return name === 'route.ts' ? [path] : [];
    });
  })(root);

  // Answers `{ issued: true }` and sets a cookie; it carries no data to list.
  const NO_DATA = [`booking${sep}[businessId]${sep}csrf-token${sep}route.ts`];

  it('is found (so the next test cannot pass vacuously)', () => {
    expect(routes.length).toBeGreaterThanOrEqual(3);
  });

  it.each(
    routes
      .map(path => relative(root, path))
      .filter(path => !NO_DATA.includes(path))
  )('%s sends its success through a response schema', path => {
    const source = readFileSync(join(root, path), 'utf8');
    expect(source).toMatch(/Public\w+Response\.parse\(/);
  });
});
