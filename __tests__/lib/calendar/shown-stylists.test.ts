import {
  hiddenStylists,
  hiddenStylistsCookie,
  shownStylists,
} from '@/lib/calendar/shown-stylists';

const EMMA = 'cmy5mzunl0004k2xpftzbq6ea';
const MIKE = 'cmy5mzunl0004k2xpftzbq6em';
const team = [{ id: EMMA }, { id: MIKE }];

it('keeps who is hidden for this salon’s calendar only', () => {
  const cookie = hiddenStylistsCookie('studio', [EMMA, MIKE]);
  expect(cookie).toContain('Path=/dashboard/studio/appointments/calendar;');
  const value = cookie.slice(cookie.indexOf('=') + 1, cookie.indexOf(';'));
  expect(hiddenStylists(value)).toEqual([EMMA, MIKE]);
  expect(hiddenStylistsCookie('studio', [])).toContain('Max-Age=0');
});

it('reads nothing out of a cookie that isn’t ids', () => {
  expect(hiddenStylists(undefined)).toEqual([]);
  expect(hiddenStylists('<script>.x..1')).toEqual([]);
});

it('hides them, but never everyone', () => {
  expect(shownStylists(team, [EMMA])).toEqual([{ id: MIKE }]);
  expect(shownStylists(team, [EMMA, MIKE])).toEqual(team);
  // Someone new shows without being found.
  expect(shownStylists([...team, { id: 'new' }], [EMMA])).toHaveLength(2);
});
