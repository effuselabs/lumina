/**
 * What works in Lumina, what has to be finished before a salon can rely on
 * it, and what is planned after that: the home page draws this as a day on
 * the calendar.
 *
 * Every line is a claim made in public, so it follows the code. Something
 * moves to `works` in the pull request that makes it work, and anything that
 * doesn't work yet names the issue it is tracked in. `npm run
 * check:progress` asks GitHub whether one of those issues has since closed;
 * a daily workflow runs it, because the page once went on saying settings
 * were being rebuilt for two weeks after they were done.
 */

/** Who a piece of work is for: the sheet's three columns, in order. */
export const LANES = [
  { id: 'clients', name: 'For clients' },
  { id: 'desk', name: 'At the desk' },
  { id: 'owner', name: 'For the owner' },
] as const;

type Lane = (typeof LANES)[number]['id'];

export interface ProgressItem {
  lane: Lane;
  title: string;
  detail: string;
  /** Where it is tracked. Left out only for what already works. */
  issue?: number;
}

export const works: ProgressItem[] = [
  {
    lane: 'clients',
    title: 'Booking online',
    detail:
      'On the salon’s own page, from the times that are free, with no account to make.',
  },
  {
    lane: 'clients',
    title: 'The salon’s own look',
    detail: 'Its logo and one of eight colours, readable in light and dark.',
  },
  {
    lane: 'desk',
    title: 'A calendar with a column for each stylist',
    detail: 'Move a visit, check a client in, cancel, and undo any of it.',
  },
  {
    lane: 'desk',
    title: 'Phone-ins and walk-ins',
    detail: 'Booked in one sheet, with the calendar still in view.',
  },
  {
    lane: 'desk',
    title: 'Private on a shared tablet',
    detail: 'Surnames, phone numbers and takings stay hidden at the counter.',
  },
  {
    lane: 'owner',
    title: 'Today, and My day',
    detail: 'The whole salon for the owner; their own clients for a stylist.',
  },
  {
    lane: 'owner',
    title: 'Clients, staff hours and the menu',
    detail: 'The client book, each stylist’s week, services and prices.',
  },
];

export const beforeLaunch: ProgressItem[] = [
  {
    lane: 'clients',
    title: 'Confirmation emails',
    detail: 'Written and tested, but not reaching real inboxes yet.',
    issue: 120,
  },
  {
    lane: 'clients',
    title: 'Reminders before a visit',
    detail: 'Queued today, and never sent.',
    issue: 195,
  },
  {
    lane: 'desk',
    title: 'Resetting a forgotten password',
    detail: 'For owners and staff, by email.',
    issue: 166,
  },
  {
    lane: 'desk',
    title: 'Telling a client their visit moved',
    detail: 'An email once the desk is sure, so Undo still works.',
    issue: 226,
  },
  {
    lane: 'owner',
    title: 'A privacy policy and terms',
    detail: 'With exporting and deleting a client’s records proven to work.',
    issue: 71,
  },
  {
    lane: 'owner',
    title: 'A guide to running it yourself',
    detail: 'And a ready-made image, so installing it is a couple of commands.',
    issue: 76,
  },
];

export const afterLaunch: ProgressItem[] = [
  {
    lane: 'clients',
    title: 'Changing or cancelling online',
    detail: 'From a link in the confirmation, without phoning the salon.',
    issue: 84,
  },
  {
    lane: 'desk',
    title: 'A second client while a colour develops',
    detail: 'The stylist’s free stretch, open to book.',
    issue: 225,
  },
  {
    lane: 'owner',
    title: 'Busy times by the salon’s own clock',
    detail: 'Reports that count a day the way the salon does.',
    issue: 87,
  },
];
