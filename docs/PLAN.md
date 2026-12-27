# Lumina plan

Living document. Update it in place as things land. Do not create a second plan,
a per-phase plan, or a status report: this project already failed once by
accumulating 335 documents and 85 spec files describing work that did not run.

**This file is the map: where we are, what is next, why that order, and what is
parked.** Detail lives where it is enforced or recorded:

| What                                | Where                                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------------------------ |
| Status of any piece of work         | Its GitHub issue. Phases are [milestones](https://github.com/effuselabs/lumina/milestones) |
| The rules, and who decides what     | `CLAUDE.md`                                                                                |
| The look, materials and motion      | [`visual-language.md`](visual-language.md)                                                 |
| Environments, deploys, secrets      | [`environments.md`](environments.md)                                                       |
| Finished work and the lessons in it | [`history.md`](history.md) (the rebuild log)                                               |
| Why a change was made               | Its commit message and pull request                                                        |
| Whether the product works           | `e2e/booking-loop.spec.ts`, and the five gates in `CLAUDE.md`                              |

**How work is tracked.** Each phase is a milestone. Phase 6 is one epic,
[#126](https://github.com/effuselabs/lumina/issues/126), with a sub-issue per
stage. In Phase 7 each stage is its own milestone, and the launch is
[#167](https://github.com/effuselabs/lumina/issues/167). An issue without a
milestone is parked, and carries the `parked` label.

---

## Where things stand — 2026-12-27

A client can book through a salon's page, in the salon's time zone, without
double-booking a stylist. Staff can book phone-ins, see the day by stylist, move
visits and check clients in. Owners can set up the salon and invite their team,
and take someone off it.

A salon can run its day on it: finish a visit, take payment, mark a no-show,
close for a holiday and close the till. A client can move or cancel their own
visit from the link in their email.

**A real salon can't move in yet.** No email has been delivered, and nobody has used it in a real
salon. Staging's sales and finished visits come from sample data. That is stage
3, below.

The numbers that change with every pull request are not kept here, because they
went out of date. The CI run on `main` has the tests, `budgets.json` the size
limits, and `/api/health` on staging the deployed commit.

## Phases

| Phase                                          | State                                        | Milestone                                                                                                                                                                                                                                                                               |
| ---------------------------------------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0 — Ground truth                               | Done                                         |                                                                                                                                                                                                                                                                                         |
| 1 — Unblock and demolish                       | Done                                         |                                                                                                                                                                                                                                                                                         |
| 2 — Foundation (`CLAUDE.md`, auth, lint)       | Done                                         |                                                                                                                                                                                                                                                                                         |
| 3 — Environments and pipeline                  | Done                                         |                                                                                                                                                                                                                                                                                         |
| 4 — Make the booking loop work                 | Done, as tested; the sign-up half in Phase 7 |                                                                                                                                                                                                                                                                                         |
| 5 — Design system collapse                     | Done; milestone closed 2026-10-27            | [1](https://github.com/effuselabs/lumina/milestone/1)                                                                                                                                                                                                                                   |
| 6 — UI/UX rebuild                              | Done; what was left moved to Phase 7         | [4](https://github.com/effuselabs/lumina/milestone/4), epic #126                                                                                                                                                                                                                        |
| **7 — From staging to launch, in five stages** | **In progress: stage 3**                     | [1](https://github.com/effuselabs/lumina/milestone/5), [2](https://github.com/effuselabs/lumina/milestone/6), [3](https://github.com/effuselabs/lumina/milestone/7), [4](https://github.com/effuselabs/lumina/milestone/8), [5](https://github.com/effuselabs/lumina/milestone/2); #167 |
| 8 — Ratchet and expand                         | Not started; after launch                    | [3](https://github.com/effuselabs/lumina/milestone/3)                                                                                                                                                                                                                                   |

## Waiting on Jeremy

| Decision or action                                                                             | Unblocks                       | Issue                                                   |
| ---------------------------------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------- |
| Verify the domain in Resend and set the key on Railway                                         | Every email: stage 3           | [#120](https://github.com/effuselabs/lumina/issues/120) |
| Create the Sentry project, set `SENTRY_DSN` on Railway                                         | Error reporting: stage 1       | [#100](https://github.com/effuselabs/lumina/issues/100) |
| Set up CLA Assistant with the approved text                                                    | The first outside contribution | [#77](https://github.com/effuselabs/lumina/issues/77)   |
| Approve the privacy policy and terms, with a legal name, a mailing address and a privacy email | A real client list: stage 3    | [#71](https://github.com/effuselabs/lumina/issues/71)   |
| Which salons to ask                                                                            | The pilot: stage 4             | [#289](https://github.com/effuselabs/lumina/issues/289) |

## Phase 7 — from staging to launch

Agreed by Jeremy on 2026-12-27. Each stage is finished before the next one
starts, and is a milestone; stage 2 was built while the last of stage 1 waited
on Jeremy. The launch as a whole is
[#167](https://github.com/effuselabs/lumina/issues/167).

| Stage               | Done when                                                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| **1. Make it safe** | Every route is tested against every role; someone taken off the team is locked out at once; errors reach a log; Next.js is supported |
| 2. Run a whole day  | One test runs a day, from opening to closing the till, on a salon that has just signed up                                            |
| 3. Bring a salon in | A real client list goes in and comes out intact, one real email is delivered, and a backup has been restored                         |
| 4. Pilot            | Three salons still use it daily in week 8, with no lost or doubled bookings, and two agree to pay                                    |
| 5. Launch           | A stranger can sign up and pay; another can run their own copy from the guide                                                        |

### Stage 1: make it safe

Role checks on every route
([#259](https://github.com/effuselabs/lumina/pull/259)), limits on sign-in and
booking attempts, taking someone off the team
([#260](https://github.com/effuselabs/lumina/pull/260)), and the keyboard, sign-in,
page-title and mistyped-address fixes are done, a shared tablet signs itself
out whatever the wifi does, the 28 server routes no screen used are gone
([#265](https://github.com/effuselabs/lumina/issues/265)), a page runs only
the scripts Lumina sent it
([#70](https://github.com/effuselabs/lumina/issues/70)), and Lumina is on
Next.js 16. Left: error reporting switched on
([#100](https://github.com/effuselabs/lumina/issues/100)), which needs an
account at Sentry.

### Stage 2: run a whole day

Done. `e2e/whole-day.spec.ts` signs up a new salon and runs its first day by
what is on screen alone: booked online, by phone and at the door, one visit
moved and then a no-show, one finished and paid two ways, and the till closed
to the cent ([#280](https://github.com/effuselabs/lumina/issues/280)).

What the stages after it build on:

- Whether a stylist is free is read from a visit's parts,
  `lib/services/visit-parts.ts`, never from its own times.
- When the salon is open and who works is answered in one place,
  `lib/services/working-day.ts`.
- A sale is stored with its lines, taxes, payments and tips, is never edited,
  and is what every revenue figure reads. Refunds are positive amounts whose
  type says which way the money went
  ([#118](https://github.com/effuselabs/lumina/issues/118)).
- Cards stay on the salon's own terminal. Lumina records what was paid and does
  not take it. The old card code is gone: it paid every salon into one account,
  and each salon needs its own.

### Stage 3: bring a salon in

Done: clients change or cancel online
([#84](https://github.com/effuselabs/lumina/issues/84)), from a signed link that
opens one visit and is the whole of their permission. What a client may do is
decided in `lib/services/client-visit.ts`. Reminders go by email the day before,
between 8 AM and 9 PM at the salon
([#195](https://github.com/effuselabs/lumina/issues/195)), with links that open
([#255](https://github.com/effuselabs/lumina/issues/255)) and a way to stop them
with no sign-in ([#282](https://github.com/effuselabs/lumina/issues/282)). A yes
to offers is kept with when and where it was given
([#281](https://github.com/effuselabs/lumina/issues/281)); nothing sends offers
yet. Owners and staff reset a forgotten password from an email
([#166](https://github.com/effuselabs/lumina/issues/166)), which ends every
session begun with the old one. When the desk moves or cancels a visit its client
is emailed a minute later, once Undo has passed
([#226](https://github.com/effuselabs/lumina/issues/226)): what is stored is what
the client was last told, so an undone change has nothing to say. A paid visit
emails its receipt ([#284](https://github.com/effuselabs/lumina/issues/284)), and
on a phone the calendar opens a text already written
([#285](https://github.com/effuselabs/lumina/issues/285)). Allergies and health
have a field of their own on the client and the visit
([#283](https://github.com/effuselabs/lumina/issues/283)), read only through
`seesHealth` in `lib/clients/health.ts`: owners, managers and the client's own
stylist, never a shared device or an email. An owner or manager brings a client
list in from a CSV file ([#248](https://github.com/effuselabs/lumina/issues/248)),
seeing who is added and skipped first; nobody already in the book is changed. The
owner takes everything out as a zip of CSV files
([#287](https://github.com/effuselabs/lumina/issues/287)), whose clients come back
in as they were. A client's own card gives them a copy of what the salon has on
them, or deletes it all when they ask: the visits and sales stay, with nobody's
name on them ([#71](https://github.com/effuselabs/lumina/issues/71)). Production
runs on Railway with a database of its own, closed to the public until the pilot;
a restore and going back a version have both been rehearsed
([#288](https://github.com/effuselabs/lumina/issues/288), steps in
[environments.md](environments.md#production)). Left:

| Work                                                           | Issue                                                                                                            | Size |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---- |
| Email delivered, on a verified domain, both sides of a booking | [#120](https://github.com/effuselabs/lumina/issues/120), [#165](https://github.com/effuselabs/lumina/issues/165) | S    |
| Privacy policy and terms                                       | [#71](https://github.com/effuselabs/lumina/issues/71)                                                            | M    |

### Stage 4: pilot

[#289](https://github.com/effuselabs/lumina/issues/289): three salons, free, for 8 to 12 weeks, beside what they use now at
first. Shared-device mode gets its check on a real 2019 iPad before a salon
relies on it ([#163](https://github.com/effuselabs/lumina/issues/163)).

**The pilot decides what is built next.** The candidates, their size and a
starting order are in
[After launch](#after-launch-every-planned-feature).

### Stage 5: launch

| Work                                              | Issue                                                   | Size |
| ------------------------------------------------- | ------------------------------------------------------- | ---- |
| Paid hosting: billing, help, status page, leaving | [#290](https://github.com/effuselabs/lumina/issues/290) | L    |
| A second step at sign-in, for owners              | [#291](https://github.com/effuselabs/lumina/issues/291) | M    |
| Release notes                                     | [#74](https://github.com/effuselabs/lumina/issues/74)   | S    |
| Container image                                   | [#75](https://github.com/effuselabs/lumina/issues/75)   | M    |
| Self-hosting guide                                | [#76](https://github.com/effuselabs/lumina/issues/76)   | M    |
| Accessibility statement                           | [#292](https://github.com/effuselabs/lumina/issues/292) | S    |
| The CLA, before the first outside contribution    | [#77](https://github.com/effuselabs/lumina/issues/77)   | S    |
| Organisation profile                              | [#79](https://github.com/effuselabs/lumina/issues/79)   | S    |

### Releases

**Model them on LatestArr**, which already does this
([v0.11.0](https://github.com/jshields-ca/LatestArr/releases/tag/v0.11.0)): copy
its `.github/workflows`, `.github/release-highlights/` and templates and adapt
them, rather than designing from scratch. Built ahead of the first release, so
that release goes out through the pipeline and not by hand.

- **Notes**, generated by GitHub Actions: _Highlights_ (a short paragraph);
  _What's changed_ under **New**, **Improved** and **Fixed** from the
  `enhancement`, `improvement` and `bug` labels, one plain-language line per
  change, each linked to its issue or pull request; _Upgrading_ (image tag,
  any migration or configuration step, the compare link).
- **A container image** at `ghcr.io/effuselabs/lumina`, tagged `vX.Y.Z` and
  `latest`. It needs a Dockerfile (none exists), standalone output (prefer
  Railway deploying the same image, so staging runs what a release ships),
  `prisma migrate deploy` on start, and a self-hosting compose file. The
  package is public, as the repository is.
- **Versions** are semantic, from `package.json`'s `0.1.0`, `0.x` until
  production launch. A release is a tag; the workflow builds the notes, image
  and GitHub release from it.

## Phase 8 — ratchet and expand

- **Prisma 8** ([#83](https://github.com/effuselabs/lumina/issues/83)), and the `postcss` override once Next.js stops
  pinning it ([#80](https://github.com/effuselabs/lumina/issues/80)).
- **Ratchets:** lint rules from warning to error as their counts reach zero
  ([#81](https://github.com/effuselabs/lumina/issues/81)); a marker or test for database models nothing uses ([#82](https://github.com/effuselabs/lumina/issues/82)).
- **A Canadian home for salon records** ([#322](https://github.com/effuselabs/lumina/issues/322)), once a salon asks for it or
  enough of them pay to cover it. Until then records stay on Railway, in the
  United States, and the privacy policy says so.
- **What the pilot asked for**, one feature at a time, each with its own
  end-to-end spec, from the list below.

## After launch: every planned feature

Agreed by Jeremy on 2026-12-27. The list comes from the plan audit, with stock
and email campaigns moved up to Next, and payments from Square, the calendar
feed and marketing by text added. The home page shows it ("What else is
planned", `lib/site/progress.ts`), and a test keeps the two the same.

**Sizes:** S is one small pull request, M is a few, L is a stage of its own.
**How each is built:** it gets an issue when it is about to start, with its
scope checked against what the pilot salons do today. It lands in pieces that
each work, behind a setting the owner turns on, with an end-to-end spec, and
its line on the home page moves to "Works today" in the last one.

### Next

Starts once the pilot salons use Lumina every day. What they ask for goes
first; otherwise, this order: what saves the desk typing, then what brings
clients back, then what takes money.

| Order | Feature                                 | Size | Builds on                                                                                                                                                                 | Scope                                                                                                                                                                                                                                                          |
| ----- | --------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Payments from Square                    | M    | Recorded sales (done)                                                                                                                                                     | A salon connects its Square account. Every payment taken there arrives with its amount, tip and refunds, and is matched to the visit; the desk picks when two could fit. The day’s sales and the till count it once. Moneris, Clover and Stripe follow, M each |
| 2     | Products and stock                      | L    | Selling products (done)                                                                                                                                                   | A count for each product that goes down with a sale and up with a refund, deliveries and corrections with a reason, a low-stock list to reorder from, cost and margin. Suppliers and purchase orders only if asked for                                         |
| 3     | Commission statements                   | M    | Recorded sales (done)                                                                                                                                                     | A pay period for each stylist: services, products, tips and rate, less refunds. Printed or exported. Working out payroll stays outside Lumina                                                                                                                  |
| 4     | Reminders by text                       | L    | [#195](https://github.com/effuselabs/lumina/issues/195)                                                                                                                   | [#293](https://github.com/effuselabs/lumina/issues/293): on or off for each salon, the client’s consent, STOP honoured, and what it cost. Needs a texting provider, so a price                                                                                 |
| 5     | Email campaigns                         | L    | [#120](https://github.com/effuselabs/lumina/issues/120), [#281](https://github.com/effuselabs/lumina/issues/281), [#282](https://github.com/effuselabs/lumina/issues/282) | Pick who (not seen in a while, a service, a stylist), write it, see it, send it. Only to clients who agreed, with one-click unsubscribe and the salon’s postal address                                                                                         |
| 6     | Review requests                         | S    | [#120](https://github.com/effuselabs/lumina/issues/120), [#282](https://github.com/effuselabs/lumina/issues/282)                                                          | One email after a finished visit, to the salon’s own review link. Never filtered to happy clients                                                                                                                                                              |
| 7     | A second client while a colour develops | L    | Visit parts (done)                                                                                                                                                        | [#225](https://github.com/effuselabs/lumina/issues/225): processing time on a service, offered online and at the desk                                                                                                                                          |
| 8     | Repeat visits                           | M    |                                                                                                                                                                           | Every so many weeks, with clashes shown before they are saved; change one or all that follow. Rebook in 4, 6 or 8 weeks from the payment sheet                                                                                                                 |
| 9     | Taking cards through Lumina             | L    | Payments from Square                                                                                                                                                      | Stripe first, with an account for each salon: the total goes to the terminal and the result comes back. Then Square Terminal, Moneris Go and Clover, M each                                                                                                    |
| 10    | Deposits and cards on file              | L    | Taking cards through Lumina                                                                                                                                               | A rule for each service or for new clients, the salon’s own cancellation notice shown before paying, refunds, and a no-show fee charged by a person                                                                                                            |
| 11    | A waitlist                              | M    | [#120](https://github.com/effuselabs/lumina/issues/120), [#195](https://github.com/effuselabs/lumina/issues/195)                                                          | Clients name days, a stylist and a service; a cancelled time is offered to one at a time, and lapses                                                                                                                                                           |
| 12    | When a stylist is sick or running late  | M    | Telling clients of a move (done)                                                                                                                                          | Everyone affected in one list: move, reassign or tell, with one undo                                                                                                                                                                                           |
| 13    | Booking for a child or a friend         | M    |                                                                                                                                                                           | One contact, several people, each with their own history and notes                                                                                                                                                                                             |
| 14    | A colour card                           | M    | [#283](https://github.com/effuselabs/lumina/issues/283)                                                                                                                   | Formula, developer, timing, patch-test date and photos on the client, newest first. Photos need storage and a consent note                                                                                                                                     |
| 15    | One stylist’s week                      | M    |                                                                                                                                                                           | Seven days of one column, on a desktop and a phone                                                                                                                                                                                                             |
| 16    | Lumina on a stylist’s phone             | M    |                                                                                                                                                                           | Installable from the browser, with alerts for a new, moved or cancelled booking                                                                                                                                                                                |
| 17    | Google, Apple and Outlook calendars     | S    |                                                                                                                                                                           | A private, read-only calendar address for each stylist, which they can replace. First names and services only                                                                                                                                                  |
| 18    | A record of changes                     | M    |                                                                                                                                                                           | Who moved, cancelled, refunded or exported what, and when, for owners. The audit table exists; no screen reads it                                                                                                                                              |

### Later

Waits for salons that pay, because each of these has to be kept running.

| Feature                                 | Size | Builds on                                               | Scope                                                                                                                                     |
| --------------------------------------- | ---- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Marketing by text                       | M    | Reminders by text, Email campaigns                      | Campaigns sent as texts, with a separate yes for marketing, quiet hours and a spending limit                                              |
| QuickBooks and Xero                     | M    | Recorded sales (done)                                   | One entry a day: sales by type, tax, tips, and how it was paid. Sent again when a past day is corrected. A spreadsheet export comes first |
| Gift cards, packages and memberships    | L    | Taking cards through Lumina                             | Gift cards first: sold, part-used, and owed until used. Then prepaid visits, then monthly billing                                         |
| Booking buttons on Google and Instagram | M    |                                                         | Listed with Google as a booking provider, with each salon’s services and prices kept in step. Pasting the booking link in works today     |
| Two stylists, rooms and chairs          | L    | Visit parts (done)                                      | A visit whose parts need different people or a shared room, basin or chair, and never clash                                               |
| A walk-in queue                         | L    |                                                         | Join at the desk or by QR code, an estimated wait, and a text or a call when it’s time                                                    |
| Group bookings                          | L    | Two stylists, rooms and chairs                          | Several people, one organiser, one deposit                                                                                                |
| Consent and intake forms                | L    | [#283](https://github.com/effuselabs/lumina/issues/283) | Built by the salon, filled in before the visit, signed, dated and kept with the client                                                    |
| Chair renters’ own money                | L    | Taking cards through Lumina                             | Their own prices, payments and reports; rent tracked; the salon sees the calendar only                                                    |
| Several locations                       | L    |                                                         | One owner and client list; hours, staff, stock and till for each address                                                                  |
| French                                  | L    |                                                         | The booking page and emails, checked by a fluent reader. Quebec needs legal advice as well                                                |
| A way in for other software             | L    |                                                         | A documented API and webhooks, with keys an owner can withdraw. Not a paid tier                                                           |

### Working with other tools

What was checked on 2026-12-27, so nobody scopes it from memory. Check again
before building.

| Tool               | What it allows                                                                                                                                                                                                                                                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Square             | [Payment events](https://developer.squareup.com/docs/payments-api/webhooks) cover every payment on the account, whichever Square product took it. That is why it goes first: the salon changes nothing. A payment [carries](https://developer.squareup.com/reference/square/objects/Payment) its amount, tip, refunds and team member |
| Stripe             | [Terminal works in Canada](https://docs.stripe.com/terminal/canada), Interac included. Interac can't hold an amount for later, and its refunds need the card in hand, so a card kept for no-shows has to be a credit card                                                                                                             |
| Moneris Go, Clover | A total can be sent to the terminal and the result read back ([Moneris](https://developer.moneris.com/moneris-go/docs/cloud-integration), [Clover](https://docs.clover.com/docs/rest-pay-intro)). Each needs its own app on the terminal, and approval steps still to be read                                                         |
| QuickBooks Online  | Sending records is [reported to be free](https://www.apideck.com/blog/quickbooks-api-pricing-and-the-intuit-app-partner-program), and reading them metered. Intuit's own page couldn't be read                                                                                                                                        |
| Xero               | [Free for five salons](https://developer.xero.com/pricing), then from 35 Australian dollars a month: spending, so Jeremy's call                                                                                                                                                                                                       |
| Google             | An owner can [add a booking link](https://support.google.com/business/answer/6218037) today. A booking button with open times means [being a listed provider](https://developers.google.com/actions-center/verticals/appointments/redirect/policies/integration-policies?hl=en)                                                       |

A salon on hosted Lumina connects its own account by signing in to it. Someone
running their own copy uses their own keys, so nothing here can depend on
Effuse Labs' servers.

### Not planned

A marketplace of salons, payroll, loyalty points, app store apps.

## Parked, not forgotten

- **Client list filter** that reads "preferred staff" ([#85](https://github.com/effuselabs/lumina/issues/85))
- **Telling owners when a service drops off their booking page** ([#86](https://github.com/effuselabs/lumina/issues/86))
- Roughly 20 database models with no code path; check for one that reads a
  model before building on it ([#82](https://github.com/effuselabs/lumina/issues/82))
- Playwright projects beyond Chromium and Mobile Safari

---

## Decisions

Dated, newest last; the issue holds the discussion.

| Date       | Decision                                                                                                             | Record          |
| ---------- | -------------------------------------------------------------------------------------------------------------------- | --------------- |
| 2026-09-06 | AGPL-3.0; free to self-host, revenue from managed hosting and support                                                | below           |
| 2026-10-01 | Dark mode is a requirement; brand text deep teal, gold for fills (superseded by P2)                                  | history         |
| 2026-10-24 | Insert Phase 6, a full rebuild; dark may become the default                                                          | #126            |
| 2026-10-24 | Remove the home page's invented figures; platform admin as a CLI-granted role; free/paid statement in the README     | #128, #72, #78  |
| 2026-10-24 | A CLA now, naming Jeremy, keeping the project open source; Sentry for error tracking; DNS to Cloudflare later        | #77, #100, #120 |
| 2026-10-24 | S1: public bookings never edit saved clients; the lookup goes                                                        | #138            |
| 2026-10-24 | The direction, P1–P8 (confirmed point by point 2026-10-27)                                                           | #126            |
| 2026-10-26 | The visual language; Fraunces; test on Jeremy's 2019 iPad and Samsung tablet; `/book` footer credit; `qrcode`        | #145            |
| 2026-10-27 | First Light logo; a sunrise on sign-in; dark by default with light by choice                                         | #144            |
| 2026-12-26 | The voice guide, with Lumina keeping its own beside Effuse Labs'                                                     | #127            |
| 2026-12-27 | Phase 7 becomes five stages, with a full working day and a pilot before launch; security first                       | #167            |
| 2026-12-27 | The planned features go on the home page, with sizes; stock and email campaigns next, and payments from Square first | #310            |
| 2026-12-27 | Production on Railway, in the United States, to avoid another monthly bill this early; a Canadian option later       | #288, #322      |

## Working agreement

- **Decision rights are in `CLAUDE.md`.** The lead developer decides how the
  work is structured; the owner decides direction, licensing, and anything
  irreversible or outward-facing.
- **One branch per pull request**, named for the change; never per phase.
- **Every piece of work has an issue**, labelled `enhancement`, `improvement`
  or `bug`, milestoned by phase, and under its stage or launch parent where it
  has one. The issue holds the status; this file holds the order and the why.
  A pull request says `Closes #N`. A finished entry leaves this file; its
  write-up, if it taught something, goes to the rebuild log in `history.md`.
- Failing test first, then make it pass.
- The five gates green locally before every pull request:
  `type-check && lint && test && build && test:e2e`.
- Verify, then claim. Run the thing; do not infer from the code.
- Merging to `main` deploys staging. Confirm `/api/health` reports `healthy`
  on the new commit; a green CI job is not a deploy.
- **Update this file when a stage starts or finishes, a decision is made, or
  the order changes** — not for each pull request.

## Dependency policy

Two triggers, and only two:

1. **A production advisory, high or critical.** Taken immediately, whatever
   the phase. `.github/workflows/dependency-audit.yml` fails a pull request,
   and a daily run, on one; it has earned its place twice (Next 14's criticals
   on 2026-09-29, and five advisories overnight on 2026-10-23, which took Zod
   to 4 early — see the rebuild log).
2. **Phase 8**, where majors are surveyed and upgraded in small pull requests,
   each verified by the five gates.

Everything else waits: a version bump has no observable outcome, which is
exactly the kind of work that consumed this project the first time. Two
exceptions, each approved by Jeremy: Tailwind 4 (#154), on rework rather than
the version, and Next.js 15.5.29 (#189) in November 2026, for three moderate
advisories, one of them a session-cookie leak on Edge routes, which is where
`middleware.ts` runs. Build-time packages belong in `devDependencies`, or the
production audit counts them. No release candidates: Prisma's CLI advertises
`8.0.0-rc`, which waits for stable, in Phase 8. Next.js 16
([#261](https://github.com/effuselabs/lumina/issues/261)) came ahead of Phase 8
because version 15 stops getting security fixes on 2027-01-31.

## Tooling: when to add plugins

Three plugins are available and none are enabled, deliberately — capability
arriving ahead of the work it serves is how this project accumulated 335
documents.

| Plugin        | When                        | Why                                                                                                                                                                                                                                                              |
| ------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `design`      | **Phase 6**                 | `/design:ux-copy` for empty states, errors and confirmation copy; `/design:critique` on each rebuilt screen, the booking flow first. Skip `/design:handoff` (needs Figma files we don't have) and `/design:research-synthesis` (needs research we haven't done). |
| `brand-voice` | **Phase 7**                 | For the voice-and-tone guide ([#127](https://github.com/effuselabs/lumina/issues/127)), the one part not generated from `lib/design/tokens.ts`.                                                                                                                  |
| `marketing`   | **After production launch** | SEO, campaigns and competitor analysis presume customers and content. Neither exists yet.                                                                                                                                                                        |

**Any audit output must become a test or a lint rule, never a document.** Run an
audit once for discovery, then encode every finding, or it rots the way the 29
archived design-system documents did.

## Open source positioning

The repository is public at `github.com/effuselabs/lumina` under AGPL-3.0: free
to self-host, revenue intended from managed hosting and support. AGPL is the
licence for exactly that requirement — open source, and unattractive to anyone
wanting to offer Lumina as a closed hosted service. Permissive licences would
let a competitor host it; source-available ones (BSL, SSPL) are not open source.
Why the history starts where it does is in `history.md`.

**AGPL's obligations reach across the network**, and that applies to us: our
deployment is unmodified upstream, so the public repository satisfies them —
until staging or production carries a patch that is not pushed. The `/book`
footer's "Source" link is the visible half of that.

Still open, all under the launch: the CLA (#77) — Jeremy sets up CLA Assistant
with the approved text, then a pull request adds `CLA.md` and changes
`CONTRIBUTING.md` and shows the bot passing (CLA Assistant Lite was archived in
March 2026 and does not get a workflow with write access); self-hosting
instructions (#76), including registration being closed by default
(`ALLOW_PUBLIC_SIGNUP`) and the first-account bootstrap; and the organisation
profile (#79).
