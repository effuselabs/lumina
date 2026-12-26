/**
 * @jest-environment node
 */
import { renderToStaticMarkup } from 'react-dom/server';
import BookingConfirmationEmail from '@/lib/email/templates/booking-confirmation-email';
import { appointmentText } from '@/lib/email/templates/appointment-words';
import { appointmentWhen } from '@/lib/email/appointment-time';

const base = {
  customerName: 'Ada Client',
  businessName: 'Sunset Salon',
  serviceName: 'Cut',
  staffName: 'Sam',
  appointmentDate: 'Wednesday, October 21, 2026',
  appointmentTime: '2:00 PM – 3:00 PM PDT',
  duration: 60,
  price: 45,
  currency: 'CAD',
  appointmentId: 'appointment-1',
};

const policies = {
  cancellationPolicy: 'Two days, or half the price.',
  noShowPolicy: null,
  preparationInstructions: 'Come with dry hair.',
};

/**
 * The email's words, as a reader sees them. `@react-email/render` loads
 * react-dom through a dynamic import that Jest cannot run, so render with
 * react-dom directly and drop the markup.
 */
const text = (props: Parameters<typeof BookingConfirmationEmail>[0]) =>
  renderToStaticMarkup(BookingConfirmationEmail(props))
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, ' ');

describe('appointment email', () => {
  it('says a moved appointment moved, and where from', async () => {
    const body = text({
      ...base,
      notice: {
        kind: 'moved',
        previous: {
          appointmentDate: 'Tuesday, October 20, 2026',
          appointmentTime: '10:00 AM – 11:00 AM PDT',
        },
      },
    });

    expect(body).toContain('Your appointment has moved');
    expect(body).not.toContain("You're booked");
    expect(body).toContain(
      'Tuesday, October 20, 2026, 10:00 AM – 11:00 AM PDT'
    );
    expect(body).toContain('2:00 PM – 3:00 PM PDT');
  });

  it("says a cancelled appointment is cancelled, without the salon's policies", async () => {
    const body = text({ ...base, policies, notice: { kind: 'cancelled' } });

    expect(body).toContain('Your appointment is cancelled');
    expect(body).not.toContain("You're booked");
    expect(body).not.toContain(policies.cancellationPolicy);
    expect(body).not.toContain(policies.preparationInstructions);
  });

  it('is a confirmation by default', async () => {
    expect(text(base)).toContain("You're booked");
  });
});

/**
 * Both told every client to bring "a valid ID and any relevant medical
 * information" and priced every salon in US dollars (#249).
 */
describe.each([
  ['HTML', (props: Parameters<typeof appointmentText>[0]) => text(props)],
  [
    'plain text',
    (props: Parameters<typeof appointmentText>[0]) =>
      appointmentText(props, { kind: 'confirmed' }),
  ],
])('the %s says only what the salon set', (_, read) => {
  it.each([
    ['CAD', 45, '$45'],
    ['CAD', 45.5, '$45.50'],
    ['GBP', 45, '£45'],
    ['EUR', 45, '€45'],
  ])('prices in %s', (currency, price, shown) => {
    const body = read({ ...base, currency, price });
    expect(body).toMatch(new RegExp(`Price:? \\${shown}(?![.\\d])`));
    if (currency !== 'CAD') expect(body).not.toContain('$');
  });

  it("gives the salon's own policies, and no others", () => {
    const body = read({ ...base, policies });
    expect(body).toContain('Cancellations');
    expect(body).toContain('Two days, or half the price.');
    expect(body).toContain('Before you come in');
    expect(body).toContain('Come with dry hair.');
    expect(body).not.toContain('Missed appointments');
  });

  it('asks for nothing when the salon has not', () => {
    const body = read(base);
    expect(body).not.toMatch(/\bID\b|medical|early|hours|notice|Good to know/i);
    expect(body).toContain('To change or cancel, contact Sunset Salon.');
  });

  it('says how to reach the salon with what it has given', () => {
    expect(
      read({
        ...base,
        businessPhone: '204-555-0100',
        businessEmail: 'hello@sunset.example',
      })
    ).toContain(
      'To change or cancel, call 204-555-0100 or email hello@sunset.example.'
    );
  });
});

describe('appointmentWhen', () => {
  const slot = {
    startTime: new Date('2026-10-21T21:00:00Z'),
    endTime: new Date('2026-10-21T22:00:00Z'),
  };

  it('formats in the salon zone, not the server zone', () => {
    expect(appointmentWhen(slot, 'America/Los_Angeles')).toEqual({
      appointmentDate: 'Wednesday, October 21, 2026',
      appointmentTime: '2:00 PM – 3:00 PM PDT',
    });
  });

  it('can land on a different calendar day from UTC', () => {
    expect(appointmentWhen(slot, 'Australia/Sydney').appointmentDate).toBe(
      'Thursday, October 22, 2026'
    );
  });
});
