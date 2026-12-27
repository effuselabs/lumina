import { clientTexts, textLink } from '@/lib/calendar/client-texts';

const about = {
  firstName: 'Ada',
  salon: 'Sunset',
  stylist: 'Mike',
  day: 'Tuesday, December 29',
  time: '2:30 PM',
};
const labels = (visit: Parameters<typeof clientTexts>[1]) =>
  clientTexts(about, visit).map(({ label }) => label);

it('offers what fits where the visit has got to', () => {
  const coming = { today: false, past: false, arrived: false };
  expect(labels(coming)).toEqual(['Ask if they’re coming', 'Ask to move it']);
  expect(labels({ ...coming, today: true })).toContain(
    'Say you’re running late'
  );
  expect(labels({ ...coming, today: true, arrived: true })).toEqual([]);
  expect(labels({ ...coming, past: true })).toEqual([]);
});

it('says who it is from and which visit', () => {
  const [{ body }] = clientTexts(about, {
    today: false,
    past: false,
    arrived: false,
  });
  expect(body).toBe(
    'Hi Ada, it’s Sunset. You’re booked with Mike on Tuesday, December 29 at 2:30 PM. Does that still work for you?'
  );
});

it('opens the phone’s messages, addressed and written', () => {
  expect(textLink('+1 (204) 555-0100', 'Hi & bye')).toBe(
    'sms:+12045550100?&body=Hi%20%26%20bye'
  );
});
