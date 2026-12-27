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

**A salon can't run its day on Lumina yet.** No screen finishes a visit, marks a
no-show, records a payment or closes for a holiday, no email has been delivered,
and nobody has used it in a real salon. Staging looks further along than it is,
because its sales and finished visits come from sample data. An audit on
2026-12-26 found this: the launch checklist covered accounts, email and legal
work, and nothing about the visit itself. Phase 7 is now five stages, below.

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
| **7 — From staging to launch, in five stages** | **In progress: stage 1**                     | [1](https://github.com/effuselabs/lumina/milestone/5), [2](https://github.com/effuselabs/lumina/milestone/6), [3](https://github.com/effuselabs/lumina/milestone/7), [4](https://github.com/effuselabs/lumina/milestone/8), [5](https://github.com/effuselabs/lumina/milestone/2); #167 |
| 8 — Ratchet and expand                         | Not started; after launch                    | [3](https://github.com/effuselabs/lumina/milestone/3)                                                                                                                                                                                                                                   |

## Waiting on Jeremy

| Decision or action                                     | Unblocks                       | Issue                                                   |
| ------------------------------------------------------ | ------------------------------ | ------------------------------------------------------- |
| Verify the domain in Resend and set the key on Railway | Every email: stage 3           | [#120](https://github.com/effuselabs/lumina/issues/120) |
| Create the Sentry project, set `SENTRY_DSN` on Railway | Error reporting: stage 1       | [#100](https://github.com/effuselabs/lumina/issues/100) |
| Set up CLA Assistant with the approved text            | The first outside contribution | [#77](https://github.com/effuselabs/lumina/issues/77)   |
| Where production keeps its data                        | Production: stage 3            | [#288](https://github.com/effuselabs/lumina/issues/288) |
| Which salons to ask                                    | The pilot: stage 4             | [#289](https://github.com/effuselabs/lumina/issues/289) |

## Phase 7 — from staging to launch

Agreed by Jeremy on 2026-12-27. Each stage is finished before the next one
starts, and is a milestone. The launch as a whole is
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
booking attempts, and taking someone off the team
([#260](https://github.com/effuselabs/lumina/pull/260)) are done. Left:

| Work                                                    | Issue                                                   | Size |
| ------------------------------------------------------- | ------------------------------------------------------- | ---- |
| Next.js 16, before support for 15 ends on 2027-01-31    | [#261](https://github.com/effuselabs/lumina/issues/261) | M    |
| Error reporting switched on                             | [#100](https://github.com/effuselabs/lumina/issues/100) | S    |
| Security headers, report-only first                     | [#70](https://github.com/effuselabs/lumina/issues/70)   | M    |
| Focus goes back where it was when a panel closes        | [#262](https://github.com/effuselabs/lumina/issues/262) | S    |
| Sign-in works with screen readers and password managers | [#263](https://github.com/effuselabs/lumina/issues/263) | S    |
| Each page has its own title                             | [#264](https://github.com/effuselabs/lumina/issues/264) | S    |
| Skip link, and mistyped addresses                       | [#251](https://github.com/effuselabs/lumina/issues/251) | S    |
| Routes no screen uses are removed                       | [#265](https://github.com/effuselabs/lumina/issues/265) | M    |
| A shared tablet that loses wifi still signs out         | [#258](https://github.com/effuselabs/lumina/issues/258) | S    |

### Stage 2: run a whole day

Three of these change how data is stored, and go first because that is cheap
only while there is no real data: sales, stylists apart from sign-ins, and a
visit in parts.

| Work                                              | Issue                                                   | Size |
| ------------------------------------------------- | ------------------------------------------------------- | ---- |
| **Sales, tax and tips:** record how a client paid | [#267](https://github.com/effuselabs/lumina/issues/267) | L    |
| **Stylists** without a sign-in, or in two salons  | [#276](https://github.com/effuselabs/lumina/issues/276) | M    |
| **A visit in parts**                              | [#277](https://github.com/effuselabs/lumina/issues/277) | M    |
| Finish a visit, or mark a no-show                 | [#266](https://github.com/effuselabs/lumina/issues/266) | M    |
| Tax by service and product                        | [#268](https://github.com/effuselabs/lumina/issues/268) | M    |
| One meaning for a refund                          | [#118](https://github.com/effuselabs/lumina/issues/118) | S    |
| The day's total, and closing the till             | [#269](https://github.com/effuselabs/lumina/issues/269) | M    |
| Holidays, days off, sick days, breaks             | [#270](https://github.com/effuselabs/lumina/issues/270) | M    |
| Change a visit's services, length and price       | [#271](https://github.com/effuselabs/lumina/issues/271) | M    |
| Walk-ins by name alone                            | [#272](https://github.com/effuselabs/lumina/issues/272) | S    |
| Show the name that was booked                     | [#273](https://github.com/effuselabs/lumina/issues/273) | S    |
| Book over a visit on purpose, at the desk         | [#274](https://github.com/effuselabs/lumina/issues/274) | S    |
| A calendar that fits the team, and the phone      | [#275](https://github.com/effuselabs/lumina/issues/275) | M    |
| Finished visits readable                          | [#279](https://github.com/effuselabs/lumina/issues/279) | S    |
| Old Appointments page gone                        | [#278](https://github.com/effuselabs/lumina/issues/278) | S    |
| A stylist's own price on the booking page         | [#222](https://github.com/effuselabs/lumina/issues/222) | S    |
| Policies can be changed after setup               | [#254](https://github.com/effuselabs/lumina/issues/254) | S    |
| Touch targets and faint lines                     | [#252](https://github.com/effuselabs/lumina/issues/252) | S    |
| Older screens in Lumina's voice                   | [#250](https://github.com/effuselabs/lumina/issues/250) | S    |
| **The whole day, proven**                         | [#280](https://github.com/effuselabs/lumina/issues/280) | M    |

Cards stay on the salon's own terminal. Lumina records what was paid and does
not take it. The card routes are off unless `CARD_PAYMENTS=true`, because they
would pay every salon into one account; each salon needs its own first.

### Stage 3: bring a salon in

| Work                                                           | Issue                                                                                                            | Size |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---- |
| Email delivered, on a verified domain, both sides of a booking | [#120](https://github.com/effuselabs/lumina/issues/120), [#165](https://github.com/effuselabs/lumina/issues/165) | S    |
| Reminders sent, on the salon's clock                           | [#195](https://github.com/effuselabs/lumina/issues/195)                                                          | M    |
| Links in reminders that work                                   | [#255](https://github.com/effuselabs/lumina/issues/255)                                                          | S    |
| Unsubscribe without signing in                                 | [#282](https://github.com/effuselabs/lumina/issues/282)                                                          | S    |
| Marketing only with consent                                    | [#281](https://github.com/effuselabs/lumina/issues/281)                                                          | S    |
| Tell clients when a visit moves                                | [#226](https://github.com/effuselabs/lumina/issues/226)                                                          | M    |
| Reset a forgotten password                                     | [#166](https://github.com/effuselabs/lumina/issues/166)                                                          | S    |
| Clients change or cancel online                                | [#84](https://github.com/effuselabs/lumina/issues/84)                                                            | M    |
| Receipts by email                                              | [#284](https://github.com/effuselabs/lumina/issues/284)                                                          | S    |
| Text from the salon's own phone                                | [#285](https://github.com/effuselabs/lumina/issues/285)                                                          | S    |
| Bring a client list in                                         | [#248](https://github.com/effuselabs/lumina/issues/248)                                                          | M    |
| Export the whole salon                                         | [#287](https://github.com/effuselabs/lumina/issues/287)                                                          | M    |
| Privacy policy and terms; export and delete one client         | [#71](https://github.com/effuselabs/lumina/issues/71)                                                            | M    |
| Allergies and health notes kept apart                          | [#283](https://github.com/effuselabs/lumina/issues/283)                                                          | M    |
| Booking page lands in the right place on a phone               | [#286](https://github.com/effuselabs/lumina/issues/286)                                                          | S    |
| Production, backups and a rehearsed restore                    | [#288](https://github.com/effuselabs/lumina/issues/288)                                                          | M    |

### Stage 4: pilot

[#289](https://github.com/effuselabs/lumina/issues/289): three salons, free, for 8 to 12 weeks, beside what they use now at
first. Shared-device mode gets its check on a real 2019 iPad before a salon
relies on it ([#163](https://github.com/effuselabs/lumina/issues/163)).

**The pilot decides what is built next.** Likely candidates, not promises, each
getting its issue when a salon asks: processing time
([#225](https://github.com/effuselabs/lumina/issues/225)), text reminders ([#293](https://github.com/effuselabs/lumina/issues/293)),
deposits, card payments with an account for each salon, a waitlist, repeat
visits, booking for someone else, commission statements, a colour card, one
stylist's week, help when a stylist is sick or running late, an activity log,
and installing Lumina on a phone.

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
- **What the pilot asked for**, one feature at a time, each with its own
  end-to-end spec.

## Parked, not forgotten

- **Later, for salons bigger than the first ones:** rooms and two stylists on
  one visit, a walk-in queue, group bookings, stock, gift cards, packages and
  memberships, accounting exports, chair renters' own money, consent forms,
  review requests and email campaigns, several locations, French, a public API.
- **Not planned:** a marketplace of salons, payroll, loyalty points, app store
  apps.
- **Client list filter** that reads "preferred staff" ([#85](https://github.com/effuselabs/lumina/issues/85))
- **Analytics** by the salon's day ([#87](https://github.com/effuselabs/lumina/issues/87))
- **Telling owners when a service drops off their booking page** ([#86](https://github.com/effuselabs/lumina/issues/86))
- Roughly 20 database models with no code path; check for one that reads a
  model before building on it ([#82](https://github.com/effuselabs/lumina/issues/82))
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
| 2026-12-26 | The voice guide, with Lumina keeping its own beside Effuse Labs'                                                 | #127            |
| 2026-12-27 | Phase 7 becomes five stages, with a full working day and a pilot before launch; security first                   | #167            |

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
`8.0.0-rc`, which waits for stable, in Phase 8. Next.js 16 is the one planned
exception, in stage 1, because version 15 stops getting security fixes on
2027-01-31 ([#261](https://github.com/effuselabs/lumina/issues/261)).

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
