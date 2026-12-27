/**
 * @jest-environment jsdom
 */
import { sanitizeClientBookingData } from '@/lib/security/public-booking-sanitizer';

/** A name in any alphabet books (#315); something that isn't one doesn't. */

const problems = (firstName: string) =>
  sanitizeClientBookingData({ firstName }).violations;

it.each([
  'Оксана',
  '美玲',
  'ਹਰਪ੍ਰੀਤ',
  'José',
  'Zoë',
  'O’Neil',
  'Anne-Marie',
  'J.',
])('takes %s as it is', name => {
  expect(problems(name)).toEqual([]);
  expect(sanitizeClientBookingData({ firstName: name }).sanitized).toEqual({
    firstName: name,
  });
});

it.each(['12345', '<script>alert(1)</script>', '***'])('refuses %s', name => {
  expect(problems(name)).not.toEqual([]);
});
