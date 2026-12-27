/**
 * What works in Lumina, what has to be finished before a salon can rely on
 * it, and what is planned after that. The home page draws the first two as a
 * day on the calendar (`ProgressSheet`), and the third by subject, with how
 * much there is to build (`PlannedFeatures`).
 *
 * Every line is a claim made in public, so it follows the code. Something
 * moves to `works` in the pull request that makes it work, and anything that
 * doesn't work yet names the issue it is tracked in. `npm run
 * check:progress` asks GitHub whether one of those issues has since closed;
 * a daily workflow runs it, because the page once went on saying settings
 * were being rebuilt for two weeks after they were done.
 *
 * `planned` is the public side of "After launch" in docs/PLAN.md, which has
 * each feature's full scope and what it builds on. A test holds the two
 * together, so moving a feature between Next and Later, or resizing it, is a
 * change to both.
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
    lane: 'clients',
    title: 'A QR code for the front desk',
    detail: 'Print the card, and clients scan it to book.',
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
    title: 'Selling products',
    detail: 'Shampoo or wax, added to the visit and paid for with it.',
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
  {
    lane: 'owner',
    title: 'Reports',
    detail:
      'Sales, visits, services and stylists, over a week, a month or 12 weeks.',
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
    lane: 'clients',
    title: 'Receipts by email',
    detail: 'With the tax and the tip, once the visit is paid.',
    issue: 284,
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
    lane: 'desk',
    title: 'Texting a client from your own phone',
    detail: 'With the message already written.',
    issue: 285,
  },
  {
    lane: 'desk',
    title: 'Allergies and health notes',
    detail:
      'Kept apart from other notes, and seen only by those who need them.',
    issue: 283,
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
    title: 'Lumina, hosted for you',
    detail: 'No server to look after, and someone to ask for help.',
    issue: 290,
  },
  {
    lane: 'owner',
    title: 'A second step at sign-in',
    detail: 'So a stolen password isn’t enough to open the salon’s records.',
    issue: 291,
  },
  {
    lane: 'owner',
    title: 'Three salons using it every day',
    detail: 'For at least eight weeks, beside the system they have now.',
    issue: 289,
  },
];

/** What a planned feature is about: the page's rows, in order. */
export const SUBJECTS = [
  { id: 'booking', name: 'Booking and the calendar' },
  { id: 'money', name: 'Payments and products' },
  { id: 'clients', name: 'Clients and marketing' },
  { id: 'team', name: 'Staff and the business' },
  { id: 'tools', name: 'Tools you already use' },
] as const;

export type Subject = (typeof SUBJECTS)[number]['id'];

/** `next` starts once the first salons use Lumina daily; `later` waits. */
export type When = 'next' | 'later';

/** How much there is to build: one change, a few, or a stage of its own. */
export type Size = 'small' | 'medium' | 'large';

export interface PlannedFeature {
  subject: Subject;
  when: When;
  size: Size;
  title: string;
  detail: string;
  /** What has to be there first, when that isn't built either. */
  after?: string;
  /** Opened when work on it is near; until then it is tracked in the plan. */
  issue?: number;
}

export const planned: PlannedFeature[] = [
  {
    subject: 'booking',
    when: 'next',
    size: 'large',
    title: 'A second client while a colour develops',
    detail: 'Someone else can be booked in during processing time.',
    issue: 225,
  },
  {
    subject: 'booking',
    when: 'next',
    size: 'medium',
    title: 'Repeat visits',
    detail: 'Every six weeks, say, booked in one go.',
  },
  {
    subject: 'booking',
    when: 'next',
    size: 'medium',
    title: 'A waitlist',
    detail:
      'When a visit is cancelled, the time is offered to someone who wanted it.',
    after: 'reminders by email',
  },
  {
    subject: 'booking',
    when: 'next',
    size: 'medium',
    title: 'Booking for a child or a friend',
    detail:
      'One person books and gets the emails. The visit has the right name on it.',
  },
  {
    subject: 'booking',
    when: 'next',
    size: 'medium',
    title: 'One stylist’s week',
    detail: 'Seven days of one column, beside the day view.',
  },
  {
    subject: 'booking',
    when: 'later',
    size: 'large',
    title: 'Two stylists, rooms and chairs',
    detail:
      'A visit that needs a colourist, then a stylist, or the only basin.',
  },
  {
    subject: 'booking',
    when: 'later',
    size: 'large',
    title: 'A walk-in queue',
    detail: 'Who is waiting, for whom, and about how long.',
  },
  {
    subject: 'booking',
    when: 'later',
    size: 'large',
    title: 'Group bookings',
    detail: 'A wedding party, booked and paid for together.',
  },
  {
    subject: 'booking',
    when: 'later',
    size: 'large',
    title: 'French',
    detail: 'The booking page and the emails. Lumina is in English only today.',
  },
  {
    subject: 'money',
    when: 'next',
    size: 'large',
    title: 'Products and stock',
    detail:
      'What’s on the shelf, counted down as it sells, with a list of what to reorder.',
  },
  {
    subject: 'money',
    when: 'next',
    size: 'large',
    title: 'Taking cards through Lumina',
    detail:
      'The total goes to the card machine and the payment comes back, into the salon’s own account.',
  },
  {
    subject: 'money',
    when: 'next',
    size: 'large',
    title: 'Deposits and cards on file',
    detail:
      'Asked for at booking, if the salon wants them, to cover a no-show.',
    after: 'taking cards',
  },
  {
    subject: 'money',
    when: 'later',
    size: 'large',
    title: 'Gift cards, packages and memberships',
    detail: 'Sold at the desk, and taken off the total when they’re used.',
  },
  {
    subject: 'clients',
    when: 'next',
    size: 'large',
    title: 'Reminders by text',
    detail: 'If the salon turns them on and the client agrees.',
    after: 'reminders by email',
    issue: 293,
  },
  {
    subject: 'clients',
    when: 'next',
    size: 'large',
    title: 'Email campaigns',
    detail:
      'A note to clients you haven’t seen in a while, or about a quiet week. Only to those who said yes.',
    after: 'asking clients first',
  },
  {
    subject: 'clients',
    when: 'next',
    size: 'small',
    title: 'Review requests',
    detail:
      'One email after a visit, with a link to where the salon collects reviews.',
    after: 'confirmation emails',
  },
  {
    subject: 'clients',
    when: 'next',
    size: 'medium',
    title: 'A colour card',
    detail:
      'The formula, the patch-test date and a photo, on the client’s page.',
  },
  {
    subject: 'clients',
    when: 'later',
    size: 'medium',
    title: 'Marketing by text',
    detail: 'The same campaigns by text, with their own yes from each client.',
    after: 'reminders by text',
  },
  {
    subject: 'clients',
    when: 'later',
    size: 'large',
    title: 'Consent and intake forms',
    detail: 'Filled in on a phone before the visit, and kept with the client.',
  },
  {
    subject: 'team',
    when: 'next',
    size: 'medium',
    title: 'Commission statements',
    detail:
      'What each stylist earned over a pay period, worked out from their sales.',
  },
  {
    subject: 'team',
    when: 'next',
    size: 'medium',
    title: 'When a stylist is sick or running late',
    detail: 'Everyone affected in one list, to move or to tell.',
    after: 'telling a client their visit moved',
  },
  {
    subject: 'team',
    when: 'next',
    size: 'medium',
    title: 'Lumina on a stylist’s phone',
    detail: 'Opened like an app, with an alert for a new booking.',
  },
  {
    subject: 'team',
    when: 'next',
    size: 'medium',
    title: 'A record of changes',
    detail: 'Who moved, cancelled or refunded what, and when.',
  },
  {
    subject: 'team',
    when: 'later',
    size: 'large',
    title: 'Chair renters’ own money',
    detail: 'Their clients pay them, and their sales stay out of the salon’s.',
    after: 'taking cards',
  },
  {
    subject: 'team',
    when: 'later',
    size: 'large',
    title: 'Several locations',
    detail: 'One owner, one client list, and a calendar for each address.',
  },
  {
    subject: 'tools',
    when: 'next',
    size: 'medium',
    title: 'Payments from Square',
    detail:
      'A payment taken on Square shows up on the visit, with its tip and any refund. Other card machines come after.',
  },
  {
    subject: 'tools',
    when: 'next',
    size: 'small',
    title: 'Google, Apple and Outlook calendars',
    detail: 'A stylist’s visits in the calendar already on their phone.',
  },
  {
    subject: 'tools',
    when: 'later',
    size: 'medium',
    title: 'QuickBooks and Xero',
    detail: 'Each day’s sales, tax and tips sent to your books.',
  },
  {
    subject: 'tools',
    when: 'later',
    size: 'medium',
    title: 'Booking buttons on Google and Instagram',
    detail:
      'You can add your booking link there today. This puts open times behind the button.',
  },
  {
    subject: 'tools',
    when: 'later',
    size: 'large',
    title: 'A way in for other software',
    detail:
      'For a developer to connect something of yours that isn’t listed here.',
  },
];
