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
    detail: 'Move a visit, check a client in, cancel, and undo it.',
  },
  {
    lane: 'desk',
    title: 'Phone-ins and walk-ins',
    detail:
      'Booked in one sheet, with the calendar still in view. A first name is enough.',
  },
  {
    lane: 'desk',
    title: 'Finishing a visit and recording payment',
    detail:
      'In cash, by card or both, with tax and tips. Cards stay on your terminal.',
  },
  {
    lane: 'desk',
    title: 'Holidays, days off and breaks',
    detail: 'Entered once, and gone from online booking.',
  },
  {
    lane: 'desk',
    title: 'Private on a shared tablet',
    detail:
      'Last names and sales are hidden, and a phone number shows only when tapped.',
  },
  {
    lane: 'desk',
    title: 'Inviting your stylists',
    detail: 'Each joins with their own account, from a link the salon sends.',
  },
  {
    lane: 'owner',
    title: 'A page for today',
    detail: 'The whole salon for the owner; their own clients for a stylist.',
  },
  {
    lane: 'owner',
    title: 'The day’s sales and the till',
    detail: 'What came in and how, whose tips, and the cash counted at close.',
  },
  {
    lane: 'owner',
    title: 'Clients, staff hours and services',
    detail: 'The client book, each stylist’s week, and what you charge.',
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
    detail: 'Not sent yet.',
    issue: 195,
  },
  {
    lane: 'clients',
    title: 'Changing or cancelling online',
    detail: 'From a link in the confirmation, without calling the salon.',
    issue: 84,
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
    title: 'Bringing your client list with you',
    detail: 'All at once, from a file, and all of it out again if you leave.',
    issue: 248,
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
  {
    lane: 'owner',
    title: 'Three salons using it every day',
    detail: 'For at least eight weeks, beside the system they have now.',
    issue: 289,
  },
];

export const afterLaunch: ProgressItem[] = [
  {
    lane: 'clients',
    title: 'Reminders by text',
    detail: 'If the salon turns them on and the client agrees.',
    issue: 293,
  },
  {
    lane: 'desk',
    title: 'A second client while a colour develops',
    detail: 'Booking someone else in during processing time.',
    issue: 225,
  },
  {
    lane: 'owner',
    title: 'Busy times in the salon’s time zone',
    detail: 'Reports that count a day the way the salon does.',
    issue: 87,
  },
];
