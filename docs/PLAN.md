# Lumina plan

Living document. Update it in place as things land. Do not create a second
plan, a per-phase plan, or a status report: this project already failed once by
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
stage; each stage holds the older issues it will close, so the epic's progress
bar is the rebuild's. The launch is [#167](https://github.com/effuselabs/lumina/issues/167),
built the same way. An issue without a milestone is parked, and carries the
`parked` label.

---

## Where things stand — 2026-11-21

| Check                 | Now                                                                                                                                                       |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build                 | Passes; 62 static pages                                                                                                                                   |
| Type-check, lint      | 0 errors                                                                                                                                                  |
| Jest                  | 1,119 tests in 76 suites, green                                                                                                                           |
| End to end            | 19 tests, Chromium and Mobile Safari, green in CI                                                                                                         |
| Screenshots           | Home, sign-in, sign-up, booking, dashboard, design system; both themes; desktop, tablet and phone width                                                   |
| Staging               | `staging.uselumina.app`, auto-deploys on green `main`, healthy                                                                                            |
| Production advisories | 0 high or critical on 2026-12-26 ([#246](https://github.com/effuselabs/lumina/issues/246)); moderate ones wait for Phase 8                                |
| Unused code (`knip`)  | None; CI fails on any ([#152](https://github.com/effuselabs/lumina/issues/152))                                                                           |
| Size budgets          | `/book` 152.2 of 153 KB first-load JS, dashboard 141.8 of 142, CSS 27.8 of 28 KB; CI fails over ([#152](https://github.com/effuselabs/lumina/issues/152)) |

**What works for a salon today:** a client can book through the salon's public
page, in the salon's timezone, without double-booking a chair; staff book
phone-ins at the desk, see the day on the calendar by stylist, move visits
through the stylist's lock, and check clients in; owners see Today, stylists
My day and their own booking notifications.

**What does not, yet:** no email has ever been delivered
([#120](https://github.com/effuselabs/lumina/issues/120)); there is no password
reset. Booking, the calendar, Today and the home page are
rebuilt in the new design, and so, in stages 5e to 5g, are settings, clients,
staff, services and onboarding.

**One correction to the record.** Phase 4 was marked done when
`e2e/booking-loop.spec.ts` passed. `CLAUDE.md`'s definition of done is longer:
an owner signs up and sets up, a client books, _both are emailed_, and the
booking is on the calendar. The spec runs on seeded data and does not assert
email, so the sign-up and email halves have never been proven.
[#165](https://github.com/effuselabs/lumina/issues/165) closes that gap, and is
a launch gate.

**Where #165 stands.** The whole loop is proven on every CI run, from
nothing: `e2e/sign-up-loop.spec.ts` signs a new owner up, onboards the salon,
adds a service, books it as a client, reads both emails back from a test
mailbox (`EMAIL_TRANSPORT=outbox`, `lib/email/provider.ts`), and finds the
booking on the owner's calendar. What remains is one real delivery on staging,
which waits on the sending domain
([#120](https://github.com/effuselabs/lumina/issues/120)).

Writing that spec found that **a salon that signed up could not be booked at
all**, for four separate reasons, now fixed: its opening hours were saved
where availability does not read them
([#193](https://github.com/effuselabs/lumina/issues/193)); nobody in it was
bookable ([#194](https://github.com/effuselabs/lumina/issues/194): onboarding
now asks whether the owner takes appointments, and new services go to every
bookable stylist); a blank business email failed onboarding at its last step;
and its booking page was a 404, because only the seed ever enabled public
booking. Separately, queued emails (reminders, and bookings made through
`AppointmentService`) are never sent, because no worker runs
([#195](https://github.com/effuselabs/lumina/issues/195)). A salon with more
than one stylist depends on invitations, which turned out to be broken end to
end ([#247](https://github.com/effuselabs/lumina/issues/247)): no email was
sent, joining failed for everyone on a missing first name hidden by an
`as any`, and any staff member could read a pending invitation's token.
`e2e/staff-invitation.spec.ts` now proves it from the invitation to the
stylist's first sign-in.

## Phases

| Phase                                      | State                                      | Milestone                                                        |
| ------------------------------------------ | ------------------------------------------ | ---------------------------------------------------------------- |
| 0 — Ground truth                           | Done                                       |                                                                  |
| 1 — Unblock and demolish                   | Done                                       |                                                                  |
| 2 — Foundation (`CLAUDE.md`, auth, lint)   | Done                                       |                                                                  |
| 3 — Environments and pipeline              | Done                                       |                                                                  |
| 4 — Make the booking loop work             | Done, as tested (see the correction above) |                                                                  |
| 5 — Design system collapse                 | Done; milestone closed 2026-10-27          | [1](https://github.com/effuselabs/lumina/milestone/1)            |
| 6 — UI/UX rebuild                          | Rebuilt; open issues left on the milestone | [4](https://github.com/effuselabs/lumina/milestone/4), epic #126 |
| **7 — Brand, releases, production launch** | **In progress; checklist proposed**        | [2](https://github.com/effuselabs/lumina/milestone/2), #167      |
| 8 — Ratchet and expand                     | Not started                                | [3](https://github.com/effuselabs/lumina/milestone/3)            |

Phase 5 closed with six issues that were not design work; each moved to where
its work now lives (#104, #105, #118, #123 and #124 into Phase 6, #120 into the
launch).

## Now, next, and waiting

**Now — Phase 7, starting with the public home page**
([#243](https://github.com/effuselabs/lumina/issues/243)), asked for by Jeremy
on 2026-12-26 so it is ready when `uselumina.app`'s DNS moves. The page's
status is drawn as Lumina's own day on its calendar
(`components/home/progress-sheet.tsx`): what works above the gold now-line,
what is left before launch below it, then what is planned, each unfinished
line linked to its issue. The list is `lib/site/progress.ts`; when a pull
request finishes something on it, that pull request moves the line. A daily
workflow (`npm run check:progress`) fails when a listed issue has closed,
because the old list went on saying settings were being rebuilt after they
were done. The main action is Effuse Labs' contact form ("Ask about early
access") while sign-up is closed, and Get started once `ALLOW_PUBLIC_SIGNUP`
opens it. Only `uselumina.app` is indexed. Until production exists,
`SITE_ONLY=true` serves this page and nothing else, with no database behind it
([`environments.md`](environments.md), "The home page on its own").

Jeremy asked for it to be reviewed before it goes live. Four separate
AI reviews (UI design, marketing, brand and communications, accessibility and
front-end) led to a larger calendar picture, a shorter status sheet on phones,
the questions an owner would ask answered on the page, plainer wording, and a
page that fits 320px. What they found beyond the page:

| Finding                                                                                   | Where it goes                                                                                                   |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Inviting a stylist says "sent" when no email goes out, and the token is in the server log | [#247](https://github.com/effuselabs/lumina/issues/247)                                                         |
| Booking emails ask clients for ID and medical details, and price in US dollars            | Done, [#249](https://github.com/effuselabs/lumina/issues/249): they carry the salon's own policies and currency |
| The skip link skips nothing, and a mistyped address asks for a password                   | [#251](https://github.com/effuselabs/lumina/issues/251)                                                         |
| Small touch targets, faint lines, high-contrast themes, printing, one appointment block   | [#252](https://github.com/effuselabs/lumina/issues/252)                                                         |
| Older screens and emails don't sound like Lumina                                          | [#250](https://github.com/effuselabs/lumina/issues/250), a shrink-only list in `__tests__/copy/voice.test.ts`   |
| No way to bring a client list from another system                                         | [#248](https://github.com/effuselabs/lumina/issues/248), Phase 8                                                |

Fixing #249 found two more: a salon can't change its policies once it is set
up ([#254](https://github.com/effuselabs/lumina/issues/254)), and the links in queued reminders go nowhere
([#255](https://github.com/effuselabs/lumina/issues/255), before [#195](https://github.com/effuselabs/lumina/issues/195)
sends them).

**Before it, stage 5g, everything else** ([#164](https://github.com/effuselabs/lumina/issues/164)):
clients, staff, services, onboarding and sign-in in the new look, one screen
per pull request. Staff comes first: a rota rather than a card grid, one row
per stylist with the week as seven marks, today's column picked out, and the
hours in words ("9 AM–5 PM", "Hours vary"). A row opens the stylist in a
sheet (docked right on a wide screen), where an owner or manager turns days
on and off and sets their times, saved together through
`PUT /api/businesses/[id]/staff/[staffId]/hours` (`lib/services/staff-hours.ts`),
so stylists' own working hours are editable at last
([#232](https://github.com/effuselabs/lumina/issues/232)); Settings' hours
note now links there. The week editor is shared with Settings
(`components/schedule/week-rows.tsx`). Pay reads as a sentence
(`lib/staff/pay-terms.ts`: "40% commission on $1,200 base", "Commission rate
not set") instead of "$null" ([#124](https://github.com/effuselabs/lumina/issues/124)).
A stylist sees the rota and nothing to change; pay, email and the editor are
for owners and managers, and stay off a shared device. `e2e/staff.spec.ts`
opens a day off, saves it, and watches the rota follow.

Clients next: the client book, A to Z by first name with the letter in a
gutter like a card box's tabs (Inter: Fraunces stays for h1s), each client a line saying how often and when
they were last in and with whom, and when they're next booked. Typing
searches the way the booking sheet does (`lib/services/client-search.ts`,
shared), from the address (`?q=`), so a search is a page the server draws;
sixty at a time with "Show more". A client opens in a sheet with their
phone and email, notes, what's booked and their past visits, and Book a
visit opens the booking sheet with them in it. Adding and editing happen in
the same sheet, through `/api/businesses/[id]/clients` and
`/clients/[clientId]` (`lib/services/client-{book,details}.ts`); a phone
already in the book is named, with the way to that client, by its last ten
digits, since older rows hold numbers as typed. Prices follow the takings
rule; a shared device gets initials, no notes or prices, and can't save
(it only has the masked name). The old screen, its five dialogs, the old
`/api/clients` routes (one found "the business" as the user's first) and
four primitives nothing else used are gone; the old list showed made-up
clients when its request failed. `Textarea` no longer takes its
placeholder as its name (#63's fix, missed there), and the input-labels
gate covers it. Empty states start the hairline drawings
(`components/illustrations/hairline.tsx`): a chair for clients, a mirror for
the team. Deleting a client belongs with [#71](https://github.com/effuselabs/lumina/issues/71).

Then Services: the menu set like the price list by the till, a section a
category, each service's name joined to its length and price by a dotted
leader, with its description and what to know underneath ("Booked at the
desk only", "3 of 8 stylists", "No one does this yet, so it can't be
booked"); services taken off the menu wait in their own section at the end,
kept for the visits that name them. Owners and managers open a service in a
sheet to change its name, category (from the ones in use, or a new one),
length in steps of five minutes, price, description, whether clients can
book it online, whether it's on the menu, and who does it, all saved at
once through `/api/businesses/[id]/services` (`lib/services/service-menu.ts`;
a stylist's own price and length survive while they still do it). A new
service starts with everyone who takes online bookings (#194, now visible
in the form). Stylists read the menu. The old list, its dialogs and the old
`/api/services` routes are gone, with the dropdown menu primitive and its
Radix package, which nothing else used.

And search ([#105](https://github.com/effuselabs/lumina/issues/105)): the
⌘K palette now finds clients, their visits (upcoming first), services and
the team as you type, through `/api/businesses/[id]/search`
(`lib/services/dashboard-search.ts`, the client search the book and the
booking sheet use), in this salon only and with clients by initial on a
shared device. Picking one lands on its screen with it open: the client's
card (`?client=`), the service's sheet (`?service=`), the stylist's sheet
(`?stylist=`), or the calendar on the visit's day. Help stays out until
there is somewhere for it to go.

Last, onboarding, which ends on the booking link and the brand try-on. Four
questions, one a page, asked in Fraunces with the salon's name in them once
it has one: what it's called (sign-up's salon name comes along, so the first
answer is already there), where it is, when it's open, and how clients book.
The address is named the way its country names it (Province and Postal code
in Canada), and the time zone is asked for at last, starting from where the
browser is (`lib/onboarding/places.ts`): every salon used to be set up on
New York time and in US dollars, wherever it was. The API now refuses a
zone Intl doesn't know. Hours use the week editor Settings and Staff share,
and the owner's "I take appointments myself" (#194) sits under them. The
deposit question is gone: nothing ever took a deposit. Creating the salon
lands on `/dashboard/[slug]/welcome`, which shows the booking link, the look
and the try-on that Settings opens with (`components/settings/brand-sections.tsx`,
read through `lib/settings/brand-preview.ts`), with "Add your menu" first
while nothing can be booked. Sign-up and sign-in lose the last of the coral
gradient. `e2e/onboarding.spec.ts` checks each question; the sign-up loop
now goes on from the welcome page to the menu.

**Before it, stage 5f, shared devices** ([#163](https://github.com/effuselabs/lumina/issues/163)),
in one pull request. Sign-in has a "This is a shared device" box, remembered
in a cookie on that device (`lib/device/shared-device.ts`), so the server
knows before it draws anything. On a shared device the server sends clients
as "Amber M." (`lib/device/private-view.ts`: Today, the calendar and its day
API, the booking sheet's client search) and no takings at all; phone numbers
and emails show masked ("•••• 4567") until tapped and mask themselves again
after 30 seconds; Payments and Analytics leave the menus and send their
address back to Today. After 2 minutes untouched a Solid screen covers
everything with the salon's logo and a large clock: everything else on the
page is hidden outright, sheets included, not blurred (iPadOS 17 draws no
blur), and only a whole tap lifts it, so the tap can't land on what's
beneath. After 30 minutes the session ends, the last minute counted down on
that screen. Glass is off by default there, and Settings has a "This device"
section to change glass, motion and the shared mark itself. It is a privacy
convenience against the glance at the counter, not a security boundary:
anyone can sign in without ticking the box. The dashboard paid 0.4 KB of
JavaScript and 0.05 KB of CSS; the idle watch and privacy screen load only on
a shared device. `e2e/shared-device.spec.ts` signs in shared and checks each
rule, with the browser's clock moved on for the idle screen and sign-out.
Signing out, by hand or by itself, also writes down when
(`lib/auth/signed-out.ts`): an answer already on its way renews the session
cookie, and one that landed late used to sign the tablet back in. Still open:
a sign-out that fails is not tried again
([#258](https://github.com/effuselabs/lumina/issues/258)). Still to do by
hand: Jeremy's 2019 iPad.

**Before it, stage 5e, settings** ([#162](https://github.com/effuselabs/lumina/issues/162)),
in two pull requests, plumbing first. The first stored what Settings
changes where the rest of Lumina reads it, behind tenant-scoped routes under
`/api/businesses/[businessId]/settings` for owners and managers: the week
into `BusinessHours`; the booking page's colour into
`PublicBookingConfig.brandPreset`; online booking into both the page's config
row and the booking engine's columns, which had to agree; and
`showTakingsToStaff`, which only the owner may change (P8). A logo upload is
decoded and drawn again by `sharp` as a fresh PNG (no metadata, at most 512px,
SVG refused, since an SVG can ask the server to fetch), kept in a new
`business_logos` table so it survives a redeploy without object storage, and
served publicly at `/book/[businessId]/logo` behind a content-hash version.
A see-through logo gets the plate it needs: dark marks keep a light plate in
both themes, light marks a dark one (`lib/branding/logo-plate.ts`). Emails
now resolve a stored logo path to a full URL. The second is the page
(`components/settings/`): the booking link to copy, share or open and the
switch that takes it offline; the eight colours as swatches showing each
theme's band; the logo; opening hours, saved together; and the takings
switch. Beside it on a wide screen, below it on a phone, the brand try-on
draws the top of `/book` on two phones, one light and one dark, at a phone's
real width scaled down, redrawn as a colour or logo is chosen. Found on the
way: a stylist's own working hours can't be changed anywhere once set, so a
newly opened day shows the salon open with no times; Settings says so beside
the hours, and the fix belongs with the Staff screen in 5g
([#232](https://github.com/effuselabs/lumina/issues/232)). With it goes what
the link looks like away from Lumina: the card it unfurls into when shared
(`app/book/[businessId]/opengraph-image.tsx`, the salon's band, logo and
name, never Lumina's), and a printable counter card with the link as a QR
code (`qrcode`, drawn on the server, approved 2026-10-26). The dashboard's
131 KB budget holds with the new Settings entry in its menus. `e2e/settings.spec.ts`
opens a day and sees `/book` follow, paints a colour, uploads a logo and
checks its plate on a dark phone, shares the takings with a stylist and back,
prints the counter card, and runs axe in both themes.

**Before it, stage 5h, the home page** ([#210](https://github.com/effuselabs/lumina/issues/210)),
in one pull request: one booking seen from both sides. The ticket a client
gets is the centrepiece, drawn by the booking flow's own `TicketCard` with the
eight booking-page colours to try on it; below it the same visit sits on the
stylist's column, drawn like the calendar with its hues and gold now-line;
then a plain account of what works and what doesn't yet, linking here. Every
claim on it is true of the code: the AI, free-trial, priority-support and
pricing promises are gone, from the page and from the site's metadata. It
opens dark like the rest of the app, with its own theme switch. The old page's
58 classes and the unused Grid primitive went with it, and the home tests now
run every axe rule, at 360, 1280 and 1920px in both themes. The brand voice
guide (#127) is still to write; the copy follows the plainness this file
already keeps.

**Before that, stage 5d, Today and My day** ([#161](https://github.com/effuselabs/lumina/issues/161)),
in one pull request. It makes the overview "Today" for owners and
managers and "My day" for stylists, both read from the calendar's own day
(`lib/services/today.ts` over `calendarDay`, the arithmetic in
`lib/calendar/today.ts`): a ruled strip of figures (visits, arrived, still
to come, free time in gaps of 30 minutes or more, and the day's takings,
payments less refunds), Now and next with check-in, and the time still to
fill, each gap one tap from the desk's sheet. Stylists get their own column
only, and the takings only when `Business.showTakingsToStaff` is on; it is
off by default, and the switch for it belongs with the other settings in 5e
(#162). The server never sends a stylist the figure, and an e2e test reads
the page as sent to prove it. The seed now gives the demo stylist logins
(mike@, emma@) a stylist each, so My day has something to show. The six
quick-action tiles, the stat cards and the schedule card are gone, with 47
of their classes; the stat-card classes the payments page still uses move
to 5g. It also brings stylists their real booking notifications
(#104): the `StaffNotification` rows every booking already wrote, which
nothing read, now behind a tenant-scoped route
(`/api/businesses/[businessId]/notifications`, the caller's own only) and a
bell in the header with the unread count, its list loaded on first open.

**Before it, stage 5c, calendar** ([#160](https://github.com/effuselabs/lumina/issues/160)),
in two pull requests, plumbing first. The first gave the calendar its own
API: one day on the salon's clock (`GET /api/businesses/[businessId]/desk/day`,
`lib/services/calendar-day.ts`), every time in minutes past the salon's
midnight so the browser never converts a zone, with each stylist's working
windows (`lib/calendar/working-hours.ts`, mirroring the availability
calculator: the salon's hours, a date override, time off, holidays); and one
`PATCH` per visit for check-in, move, cancel and the undo of each
(`lib/services/visit-actions.ts`). A move is held to what a booking is: the
stylist's lock (`claimSlot`, never clashing with itself), their hours unless an
owner or manager asks for any time, the services they do, and not the past.
Check-in is its own column, `Appointment.checkedInAt`, not a status: arriving
early is not the service starting. The second rebuilt the calendar on it
(`components/calendar/`): one day, a column per stylist, quarter-hour rows,
the hours each stylist isn't working shaded, the gold now-line, and visits in
their menu category's hue (eight, `categoryHues` in the tokens) as a 3px bar
on a tint. A visit opens a panel (docked right from 1024px) with Check in,
Move (stylist, day and quarter hour: the keyboard's way to do what a drag
does), Rebook (the booking sheet with the same client and services) and
Cancel. Check-in sweeps the success tint across the block, with "Arrived"
beside a dot. A visit is dragged with lift after 4px (a 350 ms press on
touch), snaps to quarter hours and stylist columns, and lands at once with
Undo; a save that fails puts it back and says why, and a stylist who doesn't
do the service or isn't working refuses the drop before anything is sent.
The week and month views went with the old components: they showed a
salon's day too small to act on, and nothing on them saved. Dashboard
headings are Fraunces, now preloaded on dashboard pages only. Found on the
way: processing time can't be hatched because no model records it, and it
changes the booking rules, so it is Phase 8
([#225](https://github.com/effuselabs/lumina/issues/225)); and a move or
cancel from the calendar doesn't email the client yet, because an email can't
be taken back once Undo is pressed
([#226](https://github.com/effuselabs/lumina/issues/226)).
`e2e/calendar.spec.ts` checks in, moves by panel and by drag (and is refused
by the lock dropping onto another visit), cancels with Undo, and runs axe in
both themes.

**Before that, stage 5b, staff booking** ([#159](https://github.com/effuselabs/lumina/issues/159)),
in two pull requests, plumbing first. The first puts `/book` and the front
desk on one booking engine (`lib/services/booking-engine.ts`): one set of
checks and one write under the staff lock, with the rules as the only
difference. Online needs the salon, the service and the stylist to take
online bookings and the salon's notice; the desk needs none of those, and
may book the quarter hour already under way for a walk-in. Both must fall in
the stylist's hours, asked of the same calculator that lists the times —
the public route never checked, so a request could book 3 AM
([#221](https://github.com/effuselabs/lumina/issues/221)), and it held every
salon to two hours' notice while the listing used the salon's own. Owners and
managers may also book outside hours ("any time"); letting stylists do so is a
setting for 5e. The desk reads its menu, times and clients from
`/api/businesses/[businessId]/desk` (client search matches each word to a
name's start, or phone digits however the number was typed). Who is told is
the same both ways, less whoever booked at the desk. Found on the way: the
check that a booking's total matches what `/book` showed never ran, and a
stylist's own price would be charged without being shown
([#222](https://github.com/effuselabs/lumina/issues/222), no screen sets one
yet). The second is the sheet itself (`components/desk/`), docked to the
right from 1024px and a bottom sheet below, so the calendar stays in view
while a phone call is taken. Its sections follow the call: who, what, with
whom, when, and a note; a client is found by name or phone, or typed in as
new with the email optional. The sentence at its foot reads the booking back
("Ana Ruiz for Blowout with Clinton Kiehn on Thursday, December 17 at
2:30 PM") so it can be said down the phone before Book. It opens from an empty
calendar slot (that time and stylist filled in), the New appointment buttons
on Today, the calendar and Appointments, and ⌘K, which is now the dashboard's
command menu (actions and pages) behind the header's Search button. The
dashboard routes share a layout that checks access once and holds the desk;
the sheet and menu load on first use, so the dashboard grew 0.7 KB of
first-load JS. A booking refreshes the calendar without a reload.
`e2e/desk-booking.spec.ts` books a phone-in client from the calendar in one
sheet and finds an existing one from Today and ⌘K.

**Before it, stage 5a, public booking** ([#158](https://github.com/effuselabs/lumina/issues/158)),
in two pull requests. The first is the storefront: a salon's colour is one of
eight presets (`bookingPresets` in `lib/design/tokens.ts`, stored as
`PublicBookingConfig.brandPreset`), each held to its hue, chroma cap, gamut
and 3:1 against the canvas and the logo plate in both themes
(`booking-presets.test.ts`). It paints the band and nothing else: the
salon's name, contact details and hours are ink, so no salon colour can make
them unreadable (#67, #186). The never-written `brandColors` column is no
longer read. The second rebuilt the flow inside it, in three screens
(`components/booking/flow/`): a price list where a tap on a service goes
straight to its times and "+" adds another; a strip of days (#94) that opens
on the salon's today and moves once to the next day with times, with times
by morning, afternoon and evening and "Anyone" showing each time once; and
the client's details, remembered on the device only when they ask. There is
no review screen: the glass summary bar holds the visit and books it, the
tapped time travels into it, and once the server confirms it becomes the
ticket, the date in Fraunces. A new client books in five taps and a returning
one in three (`e2e/book-taps.spec.ts` holds both, against budgets of six and
four). The availability service no longer offers times that have passed or
start inside the salon's notice, and with "Anyone" counts each time once
before its 50-a-day cap, which had cut the day off at noon. Ten old booking
components went with the old page. `/book`'s first JavaScript target of
100 KB was below the 103 KB Next and React ship to every page, so Jeremy
restated it (2026-12-04, [#218](https://github.com/effuselabs/lumina/issues/218))
at 125 KB as `scripts/check-budgets.ts` counts it, every layout above the page
included. Getting there took NextAuth's session provider out of the root
layout (only sign-in and onboarding read the session) and loading the toaster
after the page is interactive: 135.8 → 124.4 KB, and the dashboard
137.7 → 129.3 KB. LCP is about 0.8 s under mobile throttling.

**Before that, stage 4b, design audit** ([#212](https://github.com/effuselabs/lumina/issues/212)),
asked for by Jeremy on 2026-12-03 before 5a: every element the old design
left behind gets a verdict — keep, refresh in a named stage, or cut. The
first pull request cut what nothing used: eight design-system sub-pages, five
components only those pages showed (the hero background, testimonial card,
count-up counter, form field and theme switcher), the card's unused glass,
premium, floating and hover variants, about 4,200 lines of dead CSS with
their keyframes, and the Tailwind 3 safelist, which built 70 classes into the
stylesheet whether anything used them or not (CSS 28.0 → 21.8 KB). What is left is
`__tests__/design/legacy-inventory.test.ts`: each remaining old class named to
the stage that retires it (5d holds most, the stat cards and quick actions;
5h the home page's), and each stage-3 primitive no screen uses yet named to
its first. Nothing new may be added to the old stylesheets, and the lists only
shrink. The second pull request rebuilt `/design-system` as the reference
for the new language, with the frontend-design skill: the mark, both themes'
colours side by side with their contrast worked out live, type, space,
materials, motion you can play, and every primitive. The third cut the old
token groups nothing read: six colour scales (clarity blue, soft peach, sage,
warm grey, lavender, cream) and every Tailwind class built from them, the
supporting accents, the status tints, and the `brand-*` classes but the
destructive red. Coral, peach and the Tailwind 3 palette stay for the
screens that still use them, already named in the legacy inventory.

**Stage 4, shell and logo** ([#157](https://github.com/effuselabs/lumina/issues/157)),
in two pull requests. First Light (#207, closing #144) replaced the
gold-to-coral tile and /book's letter placeholder; its geometry lives once in
`lib/brand/first-light.ts`, and the favicon, home-screen icon and social
preview are generated from it (`npm run brand:assets`). Sign-in has its one
brand moment, the sunrise, held to 800 ms and to reduced motion by
`e2e/brand.spec.ts`. A salon's booking link previews with the salon's own
image, never Lumina's. Then the shell: the sidebar is gone; from 1024px the
header is Glass and carries the navigation, and below that the header is
Solid and a Glass tab bar holds Overview, Appointments, Clients and More (a
bottom sheet, loaded only when wanted). The material is one generated class,
`material-glass`, that the class-hygiene test lets only those two files use.
`e2e/shell.spec.ts` holds it from 360 to 1920px: no sideways scroll, one Glass
surface, the tab bar on the screen's edge and clear of the content, axe in
both themes.

**Stage 3, components** ([#156](https://github.com/effuselabs/lumina/issues/156)),
in two pull requests. The primitives were rebuilt in place (#205): the
metallic gold button with its press, loading and success states, one field
style with a focus halo, Lit menus and dialogs over a plain scrim, and the
durations, springs and lit shadow emitted to CSS. Then the new ones, each on
the design-system page, driven by keyboard and checked with axe in
`e2e/components.spec.ts`: a bottom sheet that drags closed, popover, tooltip,
toggle group, radio group, collapsible, a toast with undo, and the ⌘K
palette (`cmdk`). The last blue controls on `/book` went to ink with them.
The View Transitions hook arrives with the first screen that uses it.

**Stage 2, the look** ([#155](https://github.com/effuselabs/lumina/issues/155)).
The dashboard opens dark, gold is the only accent, and `/book` follows the
client's phone (#185) and shows no gold at all: its actions, selected slot and
focus ring are ink, held by `e2e/book-no-gold.spec.ts`, which reads every
colour the page paints in both themes. Tailwind's theme is generated from the
token layer ([#179](https://github.com/effuselabs/lumina/issues/179)); Inter
and Fraunces are committed (#199), the material and motion tokens are in
(#200), every text role is held to AA in both themes, glass included (#201),
and status notices no longer glare in dark mode (#202). `/book` no longer
downloads `tokens.ts` ([#184](https://github.com/effuselabs/lumina/issues/184)).

Stage 0 and stage 1 before that. Analytics' figures are computed
from the salon's records in its own timezone, and those with nothing behind
them (utilisation, ratings, targets) are gone
([#123](https://github.com/effuselabs/lumina/issues/123)). The guardrails are in CI
([#152](https://github.com/effuselabs/lumina/issues/152)): the class-hygiene ratchet, size
budgets, unused code, and screenshots at three widths.

**Waiting on Jeremy**, each with what it unblocks:

| Decision or action                                                                                         | Unblocks                                | Issue                                                   |
| ---------------------------------------------------------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------- |
| Move DNS to Cloudflare, verify the domain in Resend, set the key on Railway; re-seed staging first (below) | Every email, password reset, the launch | [#120](https://github.com/effuselabs/lumina/issues/120) |
| Create the Sentry project, set `SENTRY_DSN` on Railway                                                     | Error reporting                         | [#100](https://github.com/effuselabs/lumina/issues/100) |
| Set up CLA Assistant with the approved text                                                                | The CLA pull request                    | [#77](https://github.com/effuselabs/lumina/issues/77)   |
| Agree the first-release checklist                                                                          | Phase 7's definition of done            | [#167](https://github.com/effuselabs/lumina/issues/167) |

**Before #120 goes live, re-seed staging** (`db:seed:refresh`,
docs/environments.md). The seed used to give demo stylists and clients real
mail-provider addresses (keith.white@hotmail.com and the like), and staging
still holds them; once email sends, a booking or a moved appointment there
would email those strangers. The seed now uses only reserved domains, and the
booking spec fails if any other appears. Jeremy re-seeded staging on
2026-12-26. The demo logins were on `lumina-demo.com`, which is not ours, and
moved to `example.com`
([#241](https://github.com/effuselabs/lumina/issues/241)); staging picks that
up from one `npm run db:seed`, which must also happen before email goes live.

None of these touches Phase 6. Decided in October 2026: Tailwind 4 moves to
stage 1, dropping iPhones stuck on iOS 15 or older (#154), and `/book` follows
the client's phone rather than opening dark (#126).

---

## Phase 6 — UI/UX rebuild

**Why.** Phase 5 made the design system one thing without redesigning it, on
purpose: every value carried across unchanged. What it surfaced shares one
cause — a palette and components drawn for a light marketing page, stretched
over a dense app and then a dark theme. Patching each finding would have kept
the cause. Decided by Jeremy on 2026-10-24
([#126](https://github.com/effuselabs/lumina/issues/126)), with
[Arcane](https://getarcane.app) as the reference he named.

**What it starts from:** one token source generating CSS and the Tailwind
config, contrast gates, 37 primitives in a fully reachable tree, a dark theme
that works, screenshot tests in both themes, and no dead links (a test fails
on one). Every rule in `CLAUDE.md` still holds.

**The direction** (approved by Jeremy on 2026-10-24, and confirmed point by
point on 2026-10-27):

- **P1 — Scope:** the look _and_ the front desk. One booking engine for the
  public page and a staff booking sheet; an appointment panel with check-in,
  rebook and move; "Today" for owners and "My day" for stylists; Settings for
  hours, booking link and branding. Client CRM, analytics and payments stay
  parked.
- **P2 — Colour:** gold on ink. Ink neutrals at hue 220, gold the only accent;
  coral and the gold-to-coral gradient leave the interface.
- **P3 — Theme:** dark by default; light for anyone who chooses it, remembered
  per device. `/book` follows the client's phone.
- **P4 — Salon branding:** a logo upload and one of eight tested preset
  accents, on the booking page's band and the email header only.
- **P5 — Booking:** three screens; six taps for a new client, four for a
  returning one, held by a test. The "welcome back" lookup is gone (S1,
  [#138](https://github.com/effuselabs/lumina/issues/138)).
- **P6 — Shared devices:** masked phone numbers and surnames, hidden revenue,
  a privacy screen after 2 minutes idle, sign-out after 30.
- **P7 — Dependencies:** five more Radix packages, `cmdk`, `sharp` made
  direct; dev-only `@axe-core/playwright` and `knip`; Inter committed. No
  animation library, no shadcn CLI. Tailwind 4 was "Phase 8"; moved to
  stage 1 (#154).
- **P8 — Stylists' revenue:** hidden by default; the owner can show it.

**The visual language** on top, approved 2026-10-26 after the direction's
preview read as bland: materials by role (glass only for chrome), one gold
ambient light, a metallic gold button, Fraunces for a few moments, three
springs, and three signature moments — the gold now-line, the booking time
that becomes a ticket, and check-in. Spec in
[`visual-language.md`](visual-language.md); clickable prototype on the canvas
linked from #126.

**The logo** is First Light (concept B: a gold sun rising over a line), chosen
by Jeremy on 2026-10-27 ([#144](https://github.com/effuselabs/lumina/issues/144)).
It brings one deliberate brand moment: on sign-in, the sun rises as the page
loads — once, under about 800 ms, never in the way of the form, and simply
present under reduced motion. That is the only animation allowed past the
spec's 240 ms ceiling, and the spec says so.

**Stages.** Each pull request is either pixel-identical or a deliberate visual
change, never both, so every screenshot difference has one cause. Plumbing
goes before paint.

| Stage                 | Issue                                                                                                            | What changes on staging                                             |
| --------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| 0 — Groundwork ✓      | #147 ✓, #150 ✓, #151 ✓, #152 ✓, #123 ✓                                                                           | Dead ends gone; analytics shows real figures                        |
| 1 — Plumbing ✓        | [#153](https://github.com/effuselabs/lumina/issues/153), [#154](https://github.com/effuselabs/lumina/issues/154) | Corners round, hovers and headings work. Tailwind 4 pixel-identical |
| 2 — The look ✓        | [#155](https://github.com/effuselabs/lumina/issues/155)                                                          | **Everything turns gold on ink, dark by default**                   |
| 3 — Components ✓      | [#156](https://github.com/effuselabs/lumina/issues/156)                                                          | New buttons, inputs, sheets, menus, toasts, ⌘K                      |
| 4 — Shell and logo ✓  | [#157](https://github.com/effuselabs/lumina/issues/157)                                                          | Glass header, phone tab bar, First Light, the sign-in sunrise       |
| 4b — Design audit     | [#212](https://github.com/effuselabs/lumina/issues/212)                                                          | Dead styles and demo pages gone; `/design-system` the reference     |
| 5a — Public booking ✓ | [#158](https://github.com/effuselabs/lumina/issues/158)                                                          | Three screens, the salon's band, the ticket                         |
| 5b — Staff booking ✓  | [#159](https://github.com/effuselabs/lumina/issues/159)                                                          | Book a phone-in client from the calendar                            |
| 5c — Calendar ✓       | [#160](https://github.com/effuselabs/lumina/issues/160)                                                          | Day view, appointment panel, check-in, drag to move                 |
| 5d — Today, My day ✓  | [#161](https://github.com/effuselabs/lumina/issues/161)                                                          | The new overview; stylists' own day; real notifications             |
| 5h — Home page ✓      | [#210](https://github.com/effuselabs/lumina/issues/210)                                                          | Runs after 5d: the real booking ticket on it, only true claims      |
| 5e — Settings ✓       | [#162](https://github.com/effuselabs/lumina/issues/162)                                                          | Hours, booking link, logo and preset, the brand try-on              |
| 5f — Shared devices ✓ | [#163](https://github.com/effuselabs/lumina/issues/163)                                                          | Front-desk privacy                                                  |
| 5g — Everything else  | [#164](https://github.com/effuselabs/lumina/issues/164)                                                          | Clients, staff, services, onboarding, sign-in                       |

**What Tailwind 4 leaves behind** (#154): the JavaScript config is gone
(#179; the theme is generated into `app/theme.css` from
`lib/design/tailwind-theme.ts`), and Tailwind 3's look is kept by four
compatibility pieces, each deleted once the screens that need it are
rebuilt on tokens — `app/tailwind-3-components.css` (the old component
classes), `app/tailwind-3-compat.css` (`space-x`/`space-y`), `tailwind3Palette`
in `lib/design/tokens.ts` (the default palette's old colours) and
`lib/design/postcss-tailwind-3-order.js` (the old order of hand-written
utilities). `__tests__/design/tailwind-3-compat.test.ts` keeps the palette and
spacing lists equal to what is still used, so they only shrink.

**The home page** was the pre-Phase-6 marketing page with gold swapped in.
Jeremy found white text on its gold buttons at 1.35:1 and no way to sign in
from a phone; both were fixed at once (#209), with a check that measures text
against every stop of a gradient, since axe reports a gradient as
"incomplete" rather than failing it. Its redesign moved out of 5g into its own
stage after 5d (#210, decided 2026-12-03), so it can show the real booking
ticket rather than a "coming soon" panel.

**When it is testable as a first iteration:** after 5a, 5c and 5d are on
staging — book as a client, check them in, see the day — which is what Jeremy
asked to test on 2026-10-26. Stages 2–4 should already make it feel like a
different product.

**Done when** every screen is rebuilt with its baselines re-approved;
the legacy inventory (#212) has nothing left to refresh; AA holds
in both themes, glass included; nothing scrolls sideways from 360px to
1920px; the booking loop and the tap budget are green; `/book` stays under
125 KB of first-load JavaScript, every layout counted (#218), with LCP of
2.5 s or better under throttling;
and Jeremy's 2019 iPad passes a manual check.

## Phase 7 — brand, releases, production launch

The launch is [#167](https://github.com/effuselabs/lumina/issues/167): a
proposed checklist, for Jeremy to agree, of everything true before a real salon
is invited, each item its own issue under it:

- Phase 6 done, and the whole loop proven, emails included
  ([#165](https://github.com/effuselabs/lumina/issues/165)), on a verified
  sending domain ([#120](https://github.com/effuselabs/lumina/issues/120))
- Password reset ([#166](https://github.com/effuselabs/lumina/issues/166))
- Stylists' invitations emailed
  ([#247](https://github.com/effuselabs/lumina/issues/247): built, and the
  owner is given the link to pass on until
  [#120](https://github.com/effuselabs/lumina/issues/120) turns email on), and
  client emails that say only what the salon set
  ([#249](https://github.com/effuselabs/lumina/issues/249))
- Error reporting live, caught 500s included
  ([#100](https://github.com/effuselabs/lumina/issues/100): the code is done
  and inert without a DSN; 56 route handlers still swallow their own errors)
- HSTS and a Content-Security-Policy, report-only first
  ([#70](https://github.com/effuselabs/lumina/issues/70)); Sentry's ingest host
  goes in `connect-src`
- A privacy policy and terms, and GDPR export and delete under test
  ([#71](https://github.com/effuselabs/lumina/issues/71))
- Release notes ([#74](https://github.com/effuselabs/lumina/issues/74)), a
  container image ([#75](https://github.com/effuselabs/lumina/issues/75)),
  self-hosting instructions ([#76](https://github.com/effuselabs/lumina/issues/76))
- The CLA, before the first outside contribution
  ([#77](https://github.com/effuselabs/lumina/issues/77))
- A production environment on its own database, backups confirmed, one
  restore rehearsed

Alongside: **a brand voice and writing style**
([#127](https://github.com/effuselabs/lumina/issues/127)) — how Lumina speaks
is [`voice.md`](voice.md). Jeremy approved it on 2026-12-26, with Lumina
having its own guide beside Effuse Labs'. The home page is its first
test. Also the `effuselabs`
organisation profile ([#79](https://github.com/effuselabs/lumina/issues/79)),
scoping the performance report to one business
([#73](https://github.com/effuselabs/lumina/issues/73)), and one name for staging
on GitHub's deployments, with the stale entries cleared
([#213](https://github.com/effuselabs/lumina/issues/213); low priority, any time
before launch).

### Releases

**Model them on LatestArr**, which already does this
([v0.11.0](https://github.com/jshields-ca/LatestArr/releases/tag/v0.11.0)):
copy its `.github/workflows`, `.github/release-highlights/` and templates and
adapt them, rather than designing from scratch. Built ahead of the first
release, so that release goes out through the pipeline and not by hand.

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

- **Majors, reviewed deliberately:** Next.js 16 and Prisma
  ([#83](https://github.com/effuselabs/lumina/issues/83)) — Next 16 also
  brings `<ViewTransition>` without experimental React, replacing the
  View Transitions hook; the
  `postcss` override, once Next stops pinning it
  ([#80](https://github.com/effuselabs/lumina/issues/80)).
- **Ratchets:** lint rules from warning to error as their counts reach zero —
  41 of 60 route handlers still import Prisma directly
  ([#81](https://github.com/effuselabs/lumina/issues/81)); a marker or test for
  database models nothing uses ([#82](https://github.com/effuselabs/lumina/issues/82)).
- **Bringing a client list** from another system
  ([#248](https://github.com/effuselabs/lumina/issues/248)): the import API
  exists and no screen calls it.
- **Parked features return**, one at a time, each with its own end-to-end spec.

## Parked, not forgotten

Deferred deliberately; each returns with its own spec.

- **Client CRM**, including the staff filter that reads "preferred staff"
  ([#85](https://github.com/effuselabs/lumina/issues/85))
- **Payments and POS.** The server side is live (payment intents, refunds, the
  webhook); `POSInterface`, `TransactionHistory` and `PaymentForm` are built
  and wired to nothing, and their "Coming Soon" pages are gone (#147).
  Deleting parked feature work is a product decision.
- **Analytics** beyond honest figures (#123), including bucketing by the
  salon's day ([#87](https://github.com/effuselabs/lumina/issues/87))
- **Clients managing their own booking** through a signed link
  ([#84](https://github.com/effuselabs/lumina/issues/84)); until then the
  confirmation says to call the salon
- **Telling owners when a service drops off their booking page** for want of
  staff ([#86](https://github.com/effuselabs/lumina/issues/86))
- Database models with no code path: roughly 20 of 53. There is no `PARKED`
  marker; check for a repository, service or route that reads a model before
  building on it (#82)
- Playwright projects beyond Chromium and Mobile Safari

---

## Decisions

Dated, newest last; the issue holds the discussion.

| Date       | Decision                                                                                                         | Record          |
| ---------- | ---------------------------------------------------------------------------------------------------------------- | --------------- |
| 2026-09-06 | AGPL-3.0; free to self-host, revenue from managed hosting and support                                            | below           |
| 2026-10-01 | Dark mode is a requirement; brand text deep teal, gold for fills (superseded by P2)                              | history         |
| 2026-10-24 | Insert Phase 6, a full rebuild; dark may become the default                                                      | #126            |
| 2026-10-24 | Remove the home page's invented figures; platform admin as a CLI-granted role; free/paid statement in the README | #128, #72, #78  |
| 2026-10-24 | A CLA now, naming Jeremy, keeping the project open source; Sentry for error tracking; DNS to Cloudflare later    | #77, #100, #120 |
| 2026-10-24 | S1: public bookings never edit saved clients; the lookup goes                                                    | #138            |
| 2026-10-24 | The direction, P1–P8 (confirmed point by point 2026-10-27)                                                       | #126            |
| 2026-10-26 | The visual language; Fraunces; test on Jeremy's 2019 iPad and Samsung tablet; `/book` footer credit; `qrcode`    | #145            |
| 2026-10-27 | First Light logo; a sunrise on sign-in; dark by default with light by choice                                     | #144            |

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
`middleware.ts` runs. Build-time packages belong in `devDependencies`, or the production
audit counts them. No release candidates: Prisma's CLI advertises `8.0.0-rc`,
which waits for stable, in Phase 8.

## Tooling: when to add plugins

Three plugins are available and none are enabled, deliberately — capability
arriving ahead of the work it serves is how this project accumulated 335
documents.

| Plugin        | When                        | Why                                                                                                                                                                                                                                                              |
| ------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `design`      | **Phase 6**                 | `/design:ux-copy` for empty states, errors and confirmation copy; `/design:critique` on each rebuilt screen, the booking flow first. Skip `/design:handoff` (needs Figma files we don't have) and `/design:research-synthesis` (needs research we haven't done). |
| `brand-voice` | **Phase 7**                 | For the voice-and-tone guide ([#127](https://github.com/effuselabs/lumina/issues/127)), the one part not generated from `lib/design/tokens.ts`.                                                                                                                  |
| `marketing`   | **After production launch** | SEO, campaigns and competitor analysis presume customers and content. Neither exists yet.                                                                                                                                                                        |

**Any audit output must become a test or a lint rule, never a document.** Run
an audit once for discovery, then encode every finding, or it rots the way the
29 archived design-system documents did.

## Open source positioning

The repository is public at `github.com/effuselabs/lumina` under AGPL-3.0:
free to self-host, revenue intended from managed hosting and support. AGPL is
the licence for exactly that requirement — open source, and unattractive to
anyone wanting to offer Lumina as a closed hosted service. Permissive licences
would let a competitor host it; source-available ones (BSL, SSPL) are not open
source. Why the history starts where it does is in `history.md`.

**AGPL's obligations reach across the network**, and that applies to us: our
deployment is unmodified upstream, so the public repository satisfies them —
until staging or production carries a patch that is not pushed. The `/book`
footer's "Source" link is the visible half of that.

Still open, all under the launch: the CLA (#77) — Jeremy sets up CLA
Assistant with the approved text, then a pull request adds `CLA.md` and
changes `CONTRIBUTING.md` and shows the bot passing (CLA Assistant Lite was
archived in March 2026 and does not get a workflow with write access);
self-hosting instructions (#76), including registration being closed by
default (`ALLOW_PUBLIC_SIGNUP`) and the first-account bootstrap; and the
organisation profile (#79).
