# How Lumina got here

Lumina is on its second attempt, and the first one failed in a way worth being
public about — partly because it explains the conventions in
[CLAUDE.md](../CLAUDE.md), which otherwise look like arbitrary strictness.

## The first attempt, July 2025 – September 2025

Development stopped after roughly 118 commits, spread across several AI coding
tools. There was no shortage of code. What there was no supply of was
verification: features were written, marked done, and never run end to end.

A year later the project was measured rather than described. The result:

| Check                | Result                                 |
| -------------------- | -------------------------------------- |
| `npm run build`      | failed                                 |
| `npm run db:seed`    | failed                                 |
| `npm run type-check` | 686 errors                             |
| `npm run lint`       | 180 errors, and not run at build time  |
| Jest                 | 101 of 114 suites failing, 0% coverage |
| Deployment           | had never happened                     |
| Booking loop         | had never completed once               |

The mechanical root cause was small and had been there for months: a seed
factory that computed required fields and then failed to return them. No seed
meant no working local app, which meant no end-to-end test was possible, which
meant nothing was ever verified. That is how "86% MVP complete" and 0% test
coverage managed to coexist. The status was sincere. It was also derived from
counting written code rather than working code.

The project had also accumulated 335 documents and 85 spec files describing
work that did not run.

## The rebuild, from July 2026

Not a rewrite. The same product, with a feedback loop attached and a small
number of rules that exist because their absence caused the failure:

- **Nothing is done because it was written.** It is done when
  `type-check && lint && test && build && test:e2e` passes.
- **A small CI gate that is actually green** beats a comprehensive one that is
  permanently red and therefore ignored. Checks are added back as they start
  passing, never before.
- **One branch per pull request, small batches.** A branch open for weeks
  produces a diff nobody can review and no feedback until the end.
- **One living plan**, [docs/PLAN.md](PLAN.md), updated in place. Not a second
  plan, not a per-phase plan, not a status report.
- **If a correction comes up twice, it becomes a lint rule or a test.**
  Enforcement beats documentation.

## Where that has got to

| Check                           | Before                                 | 2026-10-27                 |
| ------------------------------- | -------------------------------------- | -------------------------- |
| `npm run build`                 | fails                                  | passes, 62 static pages    |
| `npm run db:seed`               | fails                                  | works, and is reproducible |
| `npm run type-check`            | 686 errors                             | 0                          |
| `npm run lint`                  | 180 errors, not run at build           | 0, and it gates the build  |
| Jest                            | 101 of 114 suites failing, 0% coverage | 1,020 tests, 68 suites     |
| Deployment                      | never happened                         | auto-deploys on green CI   |
| Booking loop                    | never completed once                   | green end to end           |
| Production CVEs (high/critical) | 16                                     | 0                          |

The habit that came out of it, and the one most worth stealing: fix things by
measuring them. "The booking page feels slow" is not a diagnosis. "One
availability request runs 1,318 database queries and reads the same opening
hours 180 times" is, and it tells you what to do next.

## The repository moved, and why the history is short

Lumina lives at `effuselabs/lumina`. It was rebuilt there rather than
transferred, and the git history was rewritten first.

A secret scan over the original history found ten matches. Most were harmless —
build manifests, a fake Stripe key in a test fixture, examples in documentation
— but four were an API key for the issue tracker used during the first attempt,
committed inside an IDE's configuration directory and left in history when that
directory was deleted. The key belonged to an account that no longer exists on a
service no longer in use, so nothing was at risk, but a credential in a public
history is worth removing on principle rather than on impact.

`git filter-repo` removed that directory, the committed `.next/` build output,
and about 185 documentation files from a directory tree that had been deleted
long ago. History went from 331 commits and 19 MiB to 304 and 6.6 MiB, with the
current file tree unchanged.

Force-pushing was not enough. GitHub keeps `refs/pull/N/head` pointing at the
original commits of every pull request, and those survive any rewrite — the old
commits were still fetchable by SHA afterwards. Recreating the repository is the
only way to leave them behind, which is why the pull request history from the
first attempt is not here. It is archived offline.

The lesson worth keeping: a scan is cheap and a rewrite is only cheap before
anyone has cloned you.

## The rebuild log

Moved here from `docs/PLAN.md` on 2026-10-27, when the plan went back to being
only the map. These are the write-ups of finished work, kept because the
lessons in them are the reason several rules exist. Issue and pull request
links point at the full story.

### Phase 4: the booking loop works

`e2e/booking-loop.spec.ts` is the definition of done: a stranger opens a
salon's public booking page, picks a service and a time, enters their details,
books — and the appointment lands in the database against the right business,
staff member and client.

- [x] **4a** Write the failing spec; trim Playwright from 7 browser projects to 2
- [x] **4b** Availability returns real slots — 43 slots in 1.24s cold, 0.61s warm
- [x] **4c** Walk the remaining layers until the spec passes — **all four tests
      green**, and the E2E job now gates `main`
- [x] **4d.1** Delete the legacy suite — 133 files, and the whole of Jest is
      the gate again: **32 suites, 427 tests, green in 7.7s**, down from 117 of
      159 suites failing
- [x] **4d.2** Make the E2E suite runnable — legacy specs deleted, the suite
      collects and passes for the first time: **18 tests, 22s**, and CI runs
      `npm run test:e2e` rather than one named file
- [x] **4d.3** Rebuild the missing tests, starting with tenant isolation —
      **495 tests, 35 suites**, and tenant isolation went from untested to
      enforced by a gate that fails the build for any new unguarded route

### Phase 5: the design system collapse

Deleting 133 test files removed the only importer many components had, and
what that exposed was larger than the phase originally assumed: 85 of 187
components rendered nowhere. Five batches later:

|                                   | Before 4d                             | After the sweep |
| --------------------------------- | ------------------------------------- | --------------- |
| Unused files                      | 112 reported, 181 once the tests went | **0**           |
| `components/`                     | 187 files                             | **106**         |
| `components/ui` primitives        | 57                                    | 37              |
| Lines removed across five batches | —                                     | **~49,000**     |

Nothing reported unused now. The eleven that knip still flagged were all
legitimate — the Railway IaC file, `public/sw.js` registered at runtime by
`offline-support.tsx`, and the resolver script itself — so `knip.json` records
them as entry points rather than leaving a report everyone learns to ignore.

**What the sweep taught, kept because the next sweep will need it.** Grep is
not a dependency graph: matching importers by basename made
`lib/availability/availability-calculator` look alive because a different
directory holds a file of the same name, and matching only same-directory
relative imports missed `../lib/theme-validation`. Both are now handled by
`scripts/maintenance/find-importers.js`, which resolves specifiers to files.
It still is not the authority — knip proposes, the script narrows, the five
gates decide, and `npm run db:seed` runs by hand on anything near
`prisma/factories`.

**Next, in order:**

1. ~~**28 unused dependencies**~~ **Done** — 26 removed, 120 packages out of
   `node_modules`. `husky` and `railway` are recorded in `knip.json` as used,
   and `glob` is gone from `scripts/migrate-calendar-data.ts` rather than
   declared. knip now reports no unused dependencies, unlisted dependencies or
   files.
2. ~~**Next.js 15.5.24**~~ **Done** — on 15.5.26 and React 19, and
   `npm audit` reports nothing, dev dependencies included. Taken ahead of the
   collapse because it was a security fix under the dependency policy's first
   trigger, and because the collapse rewrites the same components React 19
   touches. `.github/workflows/dependency-audit.yml` now fails any pull
   request, and a daily run, on a high or critical production advisory.
3. **The collapse itself**, against 37 primitives instead of 57 and a
   component tree that is entirely reachable.
   - [x] **3a — every colour in a `.tsx` comes from `lib/design/tokens.ts`.**
         162 raw hex across 23 files (224 across 31 before the sweep deleted
         the rest), now **0**, and the lint rule is an **error** that
         matches hex anywhere in a string — the old form saw 93 of the 162.
         Done at identical values: 9 of 11 pages pixel-identical before and
         after, the analytics chart within its run-to-run noise, and the
         design-system page changed only where it had been wrong (below).
   - [x] **3b — the second palette is gone.** `tokens.legacy` is deleted;
         its values had been copied into components from a `colors.css` that
         was never loaded (see 3e). Each use now takes the main palette's
         nearest role: muted text `#808285` (3.85:1) → `neutral[500]`
         (4.74:1); positive `#22C58B` (2.23:1) → `status.success` (5.02:1);
         negative → `status.error` (4.83:1); strong text → `brand.deepTeal`;
         gridlines → `neutral[200]`; the success card's surface and border →
         `statusTint`; the analytics hover gradient → `gradients.radiantPressed`.
         Screenshots: 14 of 19 pages identical; the other five changed only in
         page subtitles (slightly darker grey), chart lines and axes, and
         stat-card trend colours.
   - [x] **3c — `status` colours meet AA as text.** success `#15803D` and
         warning `#B45309` (both 5.02:1 on white, and white on them), were
         3.30 and 3.19. `status.info` is now `#2563EB`, what `text-info`
         actually rendered — `tokens.ts` said `#0284C7` while the CSS said
         otherwise, and `__tests__/design/css-token-parity.test.ts` now fails
         if `globals.css` and `tokens.ts` disagree. Every status colour is in
         `contrastPairs`, both ways round. Screenshots: only status-coloured
         text changed (the home page's trend lines, analytics, the
         design-system swatches).
   - [x] **3c′ — brand text is deep teal; gold is for fills and accents.**
         Decided by Jeremy on 2026-10-01. Measured in the browser first:
         115 text elements across 21 pages were gold on a light surface, all
         at 1.44:1, and none on a dark one — so nothing needed to stay gold.
         113 came through `.text-lumina-primary`, now `var(--deep-teal)`; the
         rest were a `select` focus and checked state, an animated-counter
         variant, two auth-link hovers, a design-system link, and "Powered by
         Lumina" on the booking page, which was coloured with the _tenant's_
         brand colour. After: one gold text element — none. The most visible
         change is the sidebar wordmark, gold to teal beside its gradient
         mark. `__tests__/design/brand-text-colour.test.ts` fails on gold
         text outside `dark:` (two decorative uses named), and deep teal on
         white (14.9:1) is in `contrastPairs`.
     - **Coral as text fails the same way** — 2.57:1 on white — and is on
       21 elements, a mix of decorative icons and a few links on the auth
       pages. Not changed: the decision was about gold. For the design
       review. ([#66](https://github.com/effuselabs/lumina/issues/66))
     - **Tenant colours are used as text.** The public booking page sets
       text in the business's configured `accent` colour (deep teal by
       default, but any colour a salon picks). A tenant colour used as text
       needs a contrast floor; for the design review. ([#67](https://github.com/effuselabs/lumina/issues/67))
   - [x] **3d — the Button's injected stylesheet is gone**, and the
         variants carry what it had been papering over. Primary text is deep
         teal on the gradient (5.81:1 at the coral end, where white was 2.57:1)
         — "Confirm Booking" included, and four call sites that set white text
         themselves. Outline borders are full `foreground` (its `/30` was about
         1.9:1, under the 3:1 UI minimum); links are deep teal, gold in dark.
         `__tests__/design/gradient-text.test.ts` fails on white text on the
         gradient anywhere in `app/` or `components/`.
     - It also found that `dark:` utilities followed the OS, not the theme.
       Tailwind defaulted to `darkMode: 'media'` while the app is light-only
       by design, so a dark-OS visitor got dark styles on the light page — the
       booking page's search box turned black. It is `class` now; the same
       page went from 76,570 px different between OS settings to 0.

   - [x] **3e — hex outside `.tsx`.** No stylesheet, config or `.ts`
         under the lint gate writes a colour of its own; `tokens.ts` is the
         one place a value lives.
     - `app/design-tokens/` is gone: ten CSS files, 2,210 lines, that
       nothing imported. `knip.json` had ignored it on the belief that it
       was reached through `@import`, which is why no report flagged it.
     - `.ts`: the email templates and every other module import tokens, and
       the hex lint rule covers `.ts`. All 60 email renders hashed the same.
       `lib/theme-accessibility.ts` had its own drifted palette and now
       grades what renders, which surfaced 3f.
     - `tailwind.config.ts`: a dead safelist (87 rules, 11 KB, for the
       Button override 3d removed) is gone and its 67 tint steps live in
       `tokens.scales`; the CSS was byte-identical after the move.
     - CSS: `app/tokens.css` is generated from `tokens.ts`
       (`npm run tokens:css`), and `globals.css` and `booking-mobile.css`
       refer to its properties. `__tests__/design/tokens-css.test.ts` fails
       if the file is stale or either stylesheet gains a hex. Every existing
       custom property resolved the same on six pages, light and `.dark`, and
       every element's computed colours matched.
     - `prisma/seed.ts`, the last one, takes the demo salon's colour from
       `brand.gold`. Nothing in the application writes a hex of its own.
   - [x] **3f — dark mode, done properly.** Decided by Jeremy on
         2026-10-01: dark mode is a requirement, not an extra, and
         "light-only by design" (3d) no longer holds. Three pull requests.
     - [x] **1 — the dark theme applies, and passes AA.** Three faults:
       - **Cascade.** Tailwind 3's `@layer base` is not a CSS cascade layer;
         Tailwind moves its rules up to `@tailwind base`, the top of the
         file. `.dark` lived there, so in the built CSS it came _before_ the
         plain `:root` that sets the same properties, at equal specificity,
         and `:root` won on source order. (This entry first blamed layered
         versus unlayered precedence; the built CSS showed otherwise.)
         `.dark` now sits outside any layer, after `:root`.
       - **Two providers.** `dashboard-layout.tsx` wrapped the dashboard in
         a second `ThemeProvider` with `defaultTheme="system"` and its own
         storage key. It won the class on `<html>`, so the dashboard
         followed the OS — dark-OS users already got a half-dark dashboard,
         despite `providers.tsx` choosing light. It is gone. The
         root provider also force-set four properties as inline styles,
         which hid the cascade bug; that is gone too.
       - **Contrast.** Dark reused light `status` colours (3.5–4.1:1 on dark)
         and a muted grey at 3.71:1. `tokens.statusOnDark` and muted
         `#94949C` clear 4.5:1 on all three dark surfaces, status fills
         carry dark text, and brand text (`.text-lumina-primary`) is gold in
         dark, where deep teal is 1.3:1. All in `contrastPairs`.
       - `__tests__/design/dark-theme-cascade.test.ts` fails on any of the
         three structural faults. Light mode: 18 of 19 pages identical,
         analytics differs only in a seeded figure. Dark mode, measured on four
         pages: background, text, muted, status and brand text all resolve
         to their dark values.
     - [x] **2 — themed colour names.** `themed` in `tokens.ts` gives each
           surface, text and line role a light and a dark value, generated into
           `app/tokens.css` as `--ui-*` (`:root`, then `.dark`) and exposed to
           Tailwind as `bg-surface{,-muted,-sunken,-strong}`,
           `text-ink{-strong,,-soft,-muted,-faint}` and
           `border-line{,-strong,-soft}`. Each light value is the Tailwind gray it
           replaces, which `semantic-colours.test.ts` asserts, so moving a
           component across changes nothing in light mode. Dark pairs are in
           `contrastPairs` wherever the light pair already passed: muted text
           was already 4.39:1 on gray-100 and 3.90:1 on gray-200 in light, and is
           held only on the two lightest surfaces. The input, textarea, select
           and dialog primitives moved first. `hardcoded-light-classes.test.ts`
           is a ratchet: 508 hardcoded light classes today, and the count may
           only fall. The `--color-*-background` properties that `success-50`
           and friends point at are undefined, but nothing uses those classes.
     - [x] **3.1 — the gray sweep.** 506 hardcoded light classes across 50
           files (`bg-white` → `bg-surface`, `text-gray-900` →
           `text-ink-strong`, `border-gray-200` → `border-line`, and so on, with
           `hover:` and other prefixes kept) moved onto the themed names, plus
           `ink-deep` (gray-800) and `surface-dim` (gray-300). Light mode: 18 of
           19 pages pixel-identical, analytics within its noise.
           `hardcoded-light-classes.test.ts` now fails on any hardcoded light
           gray outside two named exceptions.
     - [x] **3.2 — the rest, and the switch.** Found in dark screenshots
           of all 19 pages after 3.1:
       - Deep-teal text (39 classes, 3 inline styles, and
         `.text-lumina-secondary`) is `ink-brand`: deep teal in light, the
         teal ramp's 300 step `#8DD2D8` in dark (7.0–11:1).
         `hardcoded-light-classes.test.ts` now also fails on
         `text-deep-teal` and gray gradient stops.
       - 57 `neutral-*` classes with no `dark:` partner got a mirrored one;
         the booking page's gray gradient takes the surface names; the week
         view's busyness tints are translucent in dark.
       - A light/dark toggle in the dashboard header, and
         `defaultTheme="system"`: dark mode is now reachable.
       - The marketing home page is forced light (`forcedTheme` on
         `ThemeProvider`): its photographic and gradient sections are
         light-only by design, and need a dark design of their own.
         Light mode: identical except the new toggle. Remaining for the
         design review: pastel status boxes (`bg-*-50`) stay light in dark,
         readable but bright ([#68](https://github.com/effuselabs/lumina/issues/68)); tenant brand colours used as text (the booking
         sidebar's phone and email) are unreadable on dark with the default
         deep-teal accent; and the home page's dark design ([#69](https://github.com/effuselabs/lumina/issues/69)).
   - [x] **3g — peach renders.** `--lumina-peach` was never defined, so
         `bg-lumina-peach` painted nothing — and its opacity variants
         (`/10`, `/20`, `/30`) were never generated at all, because Tailwind
         cannot add alpha to a bare `var()`. Tailwind's peach colours now take
         `brand.peach` directly, as the `brand.*` colours already did. The
         "in progress" schedule item, its border and two hover tints paint
         for the first time; checked in the browser, since none of them is
         on screen in the standard screenshots, which were all identical.
4. [x] **Unused exports** — 334 exports and 237 exported types by `knip`,
       taken a directory at a time.
   - `lib/email/` (166): done. Its barrel `index.ts` re-exported everything
     and had one consumer, which now imports `notification-service` directly;
     with the barrel gone, `business-branding.ts`, `retry-logic.ts` and
     `template-repository.ts` (965 lines) had no importer at all and
     were deleted. The rest lost only an `export` keyword.
   - `prisma/factories/` (59): done, 1,458 lines. Five of the six validator
     classes (`BusinessLogicValidator` and the four it composed) were reached
     only through the barrel, as were two seeding helpers and 21 interfaces;
     `DataIntegrityValidator`, which `data-reset-manager` uses, stays. The
     seed runs as before.
   - `lib/security/` (47): done, 408 lines. Read before deleting, because
     an unused security module can mean an unapplied protection. None was:
     the public booking POST requires CSRF, rate-limits and checks for abuse
     through `securePublicBookingPOST`; security headers come from
     `next.config.js` (live on staging), so `generateSecurityHeaders` was a
     second copy; the GDPR helpers were aliases of the service methods the
     routes call. `DataProtectionService.encrypt` is never called — no field
     is encrypted at the application level — but nothing claims otherwise.
   - `components/ui/` (46): done, 216 lines. Six components and props
     types nothing rendered are deleted (`FilterChips`, `LoadingTable`,
     `LoadingList`, `ThemeIndicator`, `ThemeStatus`, …); the rest lose an
     `export`. The shadcn/Radix wrappers (`alert-dialog`, `dialog`,
     `dropdown-menu`, `select`, `table`) keep their full surface —
     `DialogClose` or `SelectGroup` unused today is a vendored kit, not dead
     code — and `knip.json` says so through `ignoreIssues`.
   - `types/` (about 70): done, 675 lines net — 66 type declarations
     nothing referenced. Type-only, so type-check is the whole proof.
   - `lib/validations/` (24): done — 16 schemas and request types nothing
     parsed with. `lib/auth/public-routes.ts` keeps its route lists, now
     unexported: `middleware.ts` reaches them through `isPublicRoute`.
   - `lib/auth.ts`: done, by adoption rather than deletion. All 13
     `/dashboard/[businessSlug]` pages had hand-written the membership check
     while `requireBusinessAccess` — the helper `CLAUDE.md` names — had no
     callers, took an id the pages did not have, and sent non-members to a
     `/unauthorized` page that does not exist. It now takes the slug, returns
     the business and role, and every page calls it;
     `__tests__/security/dashboard-page-access.test.ts` fails on a page that
     does not, or that calls it inside a `try`. That last rule is from a real
     bug: the dashboard and analytics pages wrapped their check in a `try`
     whose `catch` redirected to `/onboarding`, so staff opening analytics
     were sent to onboarding instead of back to the dashboard, and a
     database failure looked like having no business.
   - The remainder (components, hooks, monitoring, performance, theme,
     utils, errors, services): done — 85 declarations nothing referenced,
     among them `lib/theme-utils.ts`'s own theme engine (the switcher uses
     `hooks/use-theme-switcher.ts`), six unused formatters in `lib/utils.ts`
     and two error classes nothing threw. New unused locals were checked
     against a baseline from `main`: only the seven orphaned imports were
     new, and they are removed.
   - Closed with `knip.json` `ignoreIssues` entries, each for a reason that
     is not "dead": the vendored shadcn/Radix kit; `lib/design/tokens.ts`,
     the design system's surface; and payments (`lib/stripe.ts`,
     `lib/financial/`, `components/payments/`), which is **parked**, not
     unused. The server side is live — payment intents, refunds and the
     webhook — while `POSInterface`, `TransactionHistory` and `PaymentForm`
     (1,281 lines) are built but wired to nothing, behind "Coming Soon" POS,
     transactions and reports pages. Deleting parked feature work is a
     product decision; it returns with its own spec (see _Parked_).
   - knip reports nothing.

### Dependency upgrades taken early

`next@16` was parked on these grounds, and that stopped being the right call
once two criticals landed with no 14.x patch; the upgrade went to 15.5.26, the
smallest line that fixed them. The lesson is in the first trigger's wording —
the count that matters is the one `npm audit --omit=dev` prints _today_. It
drifted from 2 to 5 high/critical between 2026-09-06 and 2026-09-29 without
any change on our side, and nothing noticed, so the trigger is now a workflow
rather than a sentence. `next@16` itself remains Phase 8 work. ([#83](https://github.com/effuselabs/lumina/issues/83))

The workflow earned its place on 2026-10-24
([#130](https://github.com/effuselabs/lumina/issues/130)): five advisories
published around 2026-10-23 — `@sentry/nextjs` and `dompurify` critical,
`undici` and `zod` high, `fast-uri` moderate — turned every pull request red
overnight. Four had fixes inside their major. Zod's memory-exhaustion fix
exists only in Zod 4, so the first trigger took Zod from 3 to 4 and
`@hookform/resolvers` from 3 to 5 with it, ahead of Phase 8. What changed in
the code, beyond `ZodError.errors` becoming `.issues`: a single-argument
`z.record()` needs its key schema, `required_error` is `error`, the two
weekday-keyed hours schemas are `z.partialRecord` (a record keyed by an enum
is exhaustive in Zod 4, and those were partial), and the ten forms give
`useForm` their schema's input type as well as its output, since a
`.default()` makes the two differ.

**Build-time packages belong in `devDependencies`**, or the production audit
counts them. On 2026-10-03 GHSA-vfj7-8cjw-p6xm (`braces`, no fix available)
turned every pull request red through `tailwindcss-animate`, a Tailwind plugin
read only by `tailwind.config.ts` but listed as a runtime dependency — which
pulled all of Tailwind's tree into the production count. Moving it to
`devDependencies` took the count to zero with no version change.

### Problems found and fixed along the way

Entries struck through were fixed; the rest are open and tracked in
the linked issues, and listed in the plan.

- ~~**`npm run lint` does not reach `hooks/`, `prisma/`, or root config.**~~
  **Fixed** ([#56](https://github.com/effuselabs/lumina/issues/56)).
  `eslint.dirs` in `next.config.js` is now the whole repository, for both
  `next lint` and the lint step inside `next build`, with generated output
  named in `ignorePatterns`. Widening it found four errors the gate had never
  seen: two `prefer-const` in `prisma/factories/appointment-factory.ts`, an
  import-order error in a test, and the generated `next-env.d.ts`, now
  ignored. The seed still generates its 500 appointments.

- ~~**The booking loop spec fails about one local run in twenty.**~~
  **Fixed.** This entry said it failed "rather than a slow render", and that
  was wrong: the failure context shows step 1 still on its `<Suspense>`
  fallback ("Loading Services", 4s elapsed) when the heading assertion's
  default 5s ran out. Steps 2–4 already waited `STEP_TRANSITION_TIMEOUT` for
  exactly this — a lazy chunk the dev server compiles on first request — and
  step 1 had been missed. Under load it was far worse than one in twenty:
  `--repeat-each=3` at two workers failed two runs in three on `main`. With
  the step timeout, and one worker as CI runs it, `--repeat-each=5` is 20 of 20.

  Still true at two workers, and worth knowing before reading a local run:
  two copies of the _same_ project (which `--repeat-each` creates and a normal
  run does not) book the same day's first slot and can hold availability past
  15s while the dev server compiles for the other. Two projects book different
  days (`projectDayOffset`), so the suite as configured does not do this.

- ~~**The booking test can pick a service nobody is rostered to perform that
  day.**~~ **Fixed.** It clicked the first service card; about 4% of seeded
  services have nobody working on a given weekday, and which card is first is
  stable for a seed, so it failed on every retry. The spec now resolves the
  date first and books a service with staff rostered that weekday, through
  the same helper the availability test uses. The card is found by its
  accessible name, `Add Service: <name>` — every card's button used to read
  just "Add Service", which is the same defect for a screen-reader user as for
  the test, so fixing the name fixed both. The remove button in the selected
  list had no accessible name at all and now has one.

- ~~**Availability times are timezone-wrong.**~~ **Fixed** in
  `fix/availability-business-timezone`. The API emitted naive local times
  tagged as UTC — a salon open 09:00 Los Angeles returned
  `2026-09-14T09:00:00.000Z` — so a 9-to-6 salon showed 4:00 AM slots to a
  UTC-3 visitor and asking for Wednesday returned Tuesday's slots.

  `AvailabilityCalculator` now resolves the timezone from the business row
  itself rather than trusting a caller to pass one, and computes with
  `TimeZoneHandler.localToUTC`. Fixed alongside it: the booking page sent
  `toISOString()` of a browser-local midnight and rendered slots with no
  `timeZone`; `book/route.ts` formatted confirmation emails and staff
  notifications with the server's clock; `alternative-slots-service.ts` had the
  same `setHours` defect in the fallback path.

  The gate is `__tests__/lib/services/availability-calculator-timezone.test.ts`
  in `test:ci`, asserting absolute instants so it fails in UTC too — a test
  that only failed under `TZ=America/Halifax` would gate nothing on a UTC
  runner. `playwright.config.ts` now runs three distinct zones: salon in Los
  Angeles, server in Halifax (`webServer.env.TZ`), browser in Sydney
  (`timezoneId`). Both halves are needed; `timezoneId` alone moves only the
  browser while every conversion at issue happens in Node.

  **What the fix actually taught.** The availability calculator and the
  conflict engine that re-validates its output were wrong in the same
  direction, so they agreed, and the bug hid in the agreement — fixing one and
  not the other turned a wrong answer into no answer at all, and the public
  endpoint returned zero slots for a day the salon was open. Both now share
  `lib/services/business-time.ts`, which holds the only conversions between a
  salon's wall clock and an instant. Two more silent failures surfaced the same
  way, both fixed: `AvailabilityCache` is a Postgres table whose key had no
  timezone, so every row computed by the old code would have kept being served
  after deploy; and `getAvailableStaff` filtered on a relation named
  `staffServices` where the schema declares `services`, so Prisma rejected the
  query and the surrounding catch turned that into an empty staff list.

  `timezone-aware-availability.ts` is gone, along with the test that was its
  last remaining reference — dead, wrapping the broken calculator rather than
  replacing it, 13 of its 19 tests failing, and its `getBusinessTimeZone` a
  stub returning a hardcoded `'America/New_York'`.

- ~~**An appointment outside business hours is invisible on the calendar.**~~
  **Fixed — and the calendar showed no appointments at all.** The real cause
  was one layer down: `appointment-calendar-page-content.tsx` rendered
  `mockAppointments = []` and invented Mon–Fri 9–5 hours, so no booking had
  ever reached the owner's calendar, including the one the milestone's
  definition of done says must land there. Now:
  - The page reads the salon's `BusinessHours` and the calendar fetches
    `/api/appointments` for its visible window (day, week or six-week month),
    paging past the API's 100 limit, through a Zod-validated mapper
    (`lib/calendar/calendar-appointments.ts`).
  - Day and week grids span business hours _union_ the appointments present
    (`lib/calendar/visible-range.ts`), mark those cells as outside hours, and
    say so above the grid.
  - Two latent crashes surfaced on the first real appointment and are fixed:
    `AppointmentBlock` required a `BulkSelectionProvider` that 4d's unused
    export sweep had deleted (nothing rendered it), and the page passed
    Prisma `Decimal` prices into a client component.
  - `types/dashboard-appointments.ts` mirrors `AppointmentStatus` instead of
    importing `@prisma/client`, which is what shipped Prisma's browser stub to
    the calendar page; a test keeps the mirror identical to Prisma's enum.
  - `e2e/booking-loop.spec.ts` now ends with the owner finding the booking on
    the calendar; against the old calendar it fails.

  ~~Still true: the calendar lays its grid out in the _browser's_ timezone.~~
  **Fixed** ([#59](https://github.com/effuselabs/lumina/issues/59)). The views
  use local-time arithmetic throughout, so rather than rewrite them the
  calendar now works in the salon's wall clock (`lib/calendar/zoned.ts`):
  appointments are converted in at the data hook, the fetch window and "now"
  are converted out, and the page says which zone times are in. The booking
  e2e, whose browser runs in Sydney, now requires the owner to find the
  booking at its salon time. Known limit: a salon time that does not exist in
  the _viewer's_ zone (the hour skipped on the viewer's spring-forward night)
  cannot be held by a browser `Date`, and would shift by an hour that night.
  Removing it means replacing the views' local-time arithmetic outright.

- **Business metrics should bucket by the salon's day, not UTC.** ([#87](https://github.com/effuselabs/lumina/issues/87))
  `business-metrics-tracker.ts` bucketed by the _server's_ day, so two hosts in
  different zones wrote two rows for the same date and neither could find the
  other's — the upsert key is (businessId, date, type). Pinned to UTC in
  `fix/availability-business-timezone`, because production runs in UTC and every
  row already written uses UTC midnight, so that keeps them all reachable. But
  UTC is not what a salon owner means by "Tuesday's bookings", and the
  peak-hours histogram is a chart of the wrong hours. Bucketing by business
  timezone changes what the numbers mean and needs a migration for the existing
  rows; it belongs with the analytics work, not behind a bug fix.

  Worth noting how it was found: `npm run test:ci` was **red on `main`** for
  anyone outside UTC, and had been. CI never saw it. The three-zone Playwright
  config now closes that hole for the booking path; nothing yet closes it for
  the rest of the suite.

- ~~**`npm run test:visual` has never run.**~~ **Deleted.** The config could
  not load — it resolved `./e2e/global-setup` from inside `e2e/` — and carried
  two further type errors. Five npm scripts pointed at it. Visual regression
  needs a design system to regress against, so it comes back in Phase 5, built
  against `lib/design/tokens.ts` rather than restored. ([#65](https://github.com/effuselabs/lumina/issues/65))
  **Back**, as `npm run test:visual` and CI's `visual` job
  (`docs/visual-tests.md`). It covers the home, sign-in, sign-up and design
  system pages in both themes at desktop and phone width, and runs inside the
  pinned Playwright image, the only place its baselines are valid. The seed
  is now reproducible ([#112](https://github.com/effuselabs/lumina/issues/112)):
  faker is seeded, so two fresh databases hold the same salon (they used to
  differ on every one of 103 compared rows), and the booking page is covered.
  The dashboard followed its fix
  ([#115](https://github.com/effuselabs/lumina/issues/115)).

- ~~**The dashboard overview showed wrong and made-up figures.**~~ **Fixed**
  ([#115](https://github.com/effuselabs/lumina/issues/115)). It is the first
  page an owner sees. "Appointments today" showed the all-time count (502):
  `/api/dashboard/metrics` counted the server's day up to the current moment,
  usually 0, and the page fell back to the total. Revenue was completed
  appointments × an assumed $75; utilisation a hardcoded 85% beside a TODO;
  schedule times were in the viewer's zone, every appointment 60 minutes; a
  "System Status: All Systems Operational" banner had no check behind it; and
  Quick Actions and the schedule used ~30 CSS classes that never existed. The
  overview is now read on the server in the salon's timezone
  (`lib/services/dashboard-overview.ts`), revenue is payments less refunds
  from real transactions, the metrics endpoint and its mocks are deleted, and
  the components are styled from the token variables. Found on the way: net
  revenue _added_ refunds stored negative (the seed's convention), and every
  seeded transaction was dated the moment the seed ran — both fixed; the sign
  convention itself is [#118](https://github.com/effuselabs/lumina/issues/118),
  and 24 uses of undefined `lumina-heading-*`/`lumina-body-*` classes are
  [#117](https://github.com/effuselabs/lumina/issues/117).

- ~~**`npm run format:check` fails on 772 files.**~~ **Resolved.** The
  repository was formatted in one pass and `format:check` is a CI gate, so it
  cannot drift back.

- **The manual staging deploy reported success against the old deployment.**
  `deploy.yml`'s wait step accepted the first `healthy` response, and the
  running deployment is healthy by definition. On 2026-09-29, during a Railway
  incident ("API degradation causing slow or stuck deployments", from 15:29
  UTC), Railway created no deployment for #26's merge and the manual
  `railway up` was never promoted — and the job went green 0.4s after
  uploading, while staging still served the previous commit. The step now
  requires a process younger than the deploy. The wider lesson: a green deploy
  job is not a deploy; `/api/health`'s `commit` and `uptime` are what say what
  is live.

- ~~Link buttons render as plain unstyled links.~~ **Fixed**
  ([#97](https://github.com/effuselabs/lumina/issues/97)). `<Button asChild>`
  handed Radix `Slot` a fragment rather than the link, and a fragment cannot
  take a `className`, so every link styled as a button — page-header and
  empty-state actions, "New Appointment", the calendar and schedule-card
  links — rendered as plain text. The children now reach `Slot` as an array
  with `Slottable` marking the link, so the icon renders inside it.

- ~~Dashboard content starts about 300px right of the sidebar, and the header
  stacks.~~ **Fixed** ([#98](https://github.com/effuselabs/lumina/issues/98)).
  Two causes. From 1024px the sidebar is the grid's first column, and the
  content column also carried a 280px margin for it — the width counted
  twice, so content began at 560px. And the header had no layout at all:
  `.dashboard-header` and every class inside it were defined nowhere (most
  likely in the never-loaded design-token CSS deleted in 3e), so its groups
  stacked as blocks. The margin is gone, the header is styled on the themed
  tokens in the component, and `e2e/dashboard-layout.spec.ts` fails if the
  content and sidebar stop meeting.

- ~~**The dashboard shows made-up numbers and notifications.**~~ **Fixed**
  ([#102](https://github.com/effuselabs/lumina/issues/102)). The appointments
  page's 8 / 42 / 3.2% (with invented trends) are now read from the business's
  appointments in the salon's own calendar (`lib/services/appointment-stats.ts`).
  What could not be made real was removed rather than kept as decoration: the
  bell's three invented events under real-looking names, the sidebar badges
  fixed at 3 and 2, a header search box and Help button that did nothing, a
  development roadmap shown to owners, and Search and Filter buttons with no
  handlers. A test fails if hardcoded counts, trends or the invented names
  return. Real notifications ([#104](https://github.com/effuselabs/lumina/issues/104))
  and search ([#105](https://github.com/effuselabs/lumina/issues/105)) are
  their own work.

- ~~**The home page reported results and quoted a customer, neither real.**~~
  **Fixed** ([#128](https://github.com/effuselabs/lumina/issues/128)),
  decided by Jeremy on 2026-10-24. "24% average revenue increase", "8.5 hours
  saved weekly" and "89% client retention rate", shown twice, and a quote
  from "Sarah Chen, Owner, Bloom Beauty Salon" — with no customers yet. The
  "See the impact in action" section is gone; where the figures first
  appeared, the page now says what Lumina does today.
  `__tests__/app/home-page-claims.test.ts` fails if a percentage, an hours
  figure, a stat card or a quotation returns. The rest of the page's copy is
  [#127](https://github.com/effuselabs/lumina/issues/127)'s.

- ~~**There is no `error.tsx` anywhere in `app/`.**~~ **Fixed**
  ([#57](https://github.com/effuselabs/lumina/issues/57)). A failing page now
  shows a branded message with "Try again", a way back, and the error's
  digest as a reference — the identifier Next writes beside it in the server
  log. Boundaries in `app/dashboard/[businessSlug]/` (back to that salon's
  dashboard), `app/` and `app/global-error.tsx`; checked end to end by making
  a dashboard page throw in a production build.

- **Sentry is installed but not running**
  ([#100](https://github.com/effuselabs/lumina/issues/100)). Sentry 10 only
  initialises from `instrumentation.ts`, which does not exist, so
  `sentry.server.config.js` never runs; the browser config reads a DSN that
  is never sent to the browser; and `withSentryConfig` applies only when
  `SENTRY_DSN` is set at build. No error reaches Sentry. Decided by Jeremy on
  2026-10-24: yes, for error tracking; no account exists yet. The code side
  comes first and stays inert without a DSN; then Jeremy creates the project
  and sets the DSN on Railway, and a deliberate error on staging proves
  events arrive.

  **The code side is done.** `instrumentation.ts` initialises the server and
  edge SDKs from `SENTRY_DSN` at runtime and reports uncaught request errors;
  the browser gets the same DSN inlined at build and loads the SDK lazily, so
  a build without one ships none of it (first-load JS unchanged); the error
  screens report what their boundary caught, except server errors, which were
  reported where they happened. Errors only, `sendDefaultPii: false`. The
  old `sentry.*.config.js` files are deleted: never loaded, and the browser
  one called `new Sentry.Replay`, a Sentry 7 API that would have thrown.
  Checked against a local listener standing in for Sentry: a thrown route
  handler and a failed client render each arrived once, tagged with
  `SENTRY_ENVIRONMENT`, with no user or IP.

  **Still to do, and the larger part:** 56 route handlers catch their own
  errors and answer 500 with a `console.error`, so Sentry never sees them —
  uncaught errors are the minority. They need one shared way to report a
  caught failure. A Content-Security-Policy (#70) will need Sentry's ingest
  host in `connect-src`.

- **No `Strict-Transport-Security` or `Content-Security-Policy` header.** ([#70](https://github.com/effuselabs/lumina/issues/70))
  `next.config.js` sets `X-Frame-Options`, `X-Content-Type-Options`,
  `Referrer-Policy` and `Permissions-Policy`, and staging serves them; it sets
  neither HSTS nor a CSP. Worth adding before production (Phase 7) — a CSP in
  report-only mode first, since inline styles are in use.

- ~~**`npm run db:seed` is not idempotent.**~~ **Fixed.** A second run
  appended another copy of the catalogue — six local runs left 264 services,
  each name six times, and the booking e2e failed for want of a uniquely named
  one. The seed now stops after its upserts when the demo salon already has
  staff, and says so; `npm run db:seed:refresh` (reset the demo salon, then
  seed) is the way to a fresh dataset. This entry first said
  `prisma migrate reset` was the recovery, which destroys every table:
  `db:seed:refresh` already existed and deletes one row.

- **Railway's native deploy can lag CI by a quarter of an hour.** After #32
  merged, main CI finished at 20:28 and the deployment went live at 20:42 —
  #30 and #31 had taken 8–9 minutes, #33 about 7. At 20:43 a manual
  `deploy.yml` run was dispatched as if the deploy had been skipped, and
  duplicated one that had gone live a minute earlier; its upload then
  replaced the native deployment with the same code under commit `unknown`.
  Wait about 20 minutes after CI before treating a deploy as stuck, and check
  Railway's deployment list rather than inferring from `/api/health` alone.

- ~~**Merging two pull requests within seconds of each other skips a
  deploy.**~~ **Fixed** ([#61](https://github.com/effuselabs/lumina/issues/61)).
  `ci.yml` cancelled an older run when a newer one started on the same ref; on
  `main`, Railway reads the cancelled run as a failed check suite and skips
  that commit's deploy (`skippedReason: "CI check suite failed"`), with no
  failure anywhere to notice. It happened on 2026-09-06 (#108, #109, before
  the repository was rebuilt) and again on 2026-10-01, when #45's run on
  `main` was cancelled — harmless both times, because the next commit
  contained the code. Each commit on `main` now gets its own concurrency
  group, so its run is never cancelled or left queued; pull requests still
  cancel superseded runs.

- **What a first `knip` run found**, recorded as input to 4d rather than as a
  task in itself. 112 unused files, 10 unused dependencies and 8 unused
  devDependencies, 25 unlisted dependencies, 363 unused exports — and, most
  usefully, **13 unresolved imports**: test files importing modules that do not
  exist (`lib/daily-status-blocker-tracker`, `lib/documentation-audit`,
  `@/components/appointments/appointment-dashboard`,
  `@/test-utils/appointment-mocks`, `@/lib/services/booking-api`,
  `@/lib/framework-integration`). Those suites cannot pass under any
  circumstances. `__tests__/agent-hooks/` is the same category: tests for the
  previous era's process tooling, not for this application.

  Treat the output as candidates, not a delete list — it flags `public/sw.js`
  (a service worker, loaded at runtime), the `app/design-tokens/*.css` files
  (believed reachable via CSS `@import` — wrong, as it turned out: nothing
  imported them, knip had been right, and they were deleted in 3e), and
  `husky` and
  `lint-staged` (which it simultaneously reports as used by the pre-commit
  hook). Verify against the gates, in small batches.

- ~~**Availability re-validates every slot two or three times over.**~~
  **Fixed** ([#62](https://github.com/effuselabs/lumina/issues/62)). The listing
  no longer re-checks each slot through `CalendarIntegration`; the calculator's
  own conflict check is the answer, and the booking write's staff lock is the
  guarantee. Measured on the seeded salon, one service, every qualified staff
  member, cold caches (both the in-process schedule cache and the
  `availability_cache` table cleared), Postgres `log_statement = all`:
  **561 → 172 statements, 1.41 s → 0.48 s**, the same 50 slots. Slots are now
  never shorter than their services' total, which the removed layer used to
  enforce. History, kept for the measurement:
  one request issued **1,318 database queries**, reading the day's opening
  hours 180 times. The calculator checks each slot it generates through the
  conflict engine; the real-time service then re-checks each survivor through
  `CalendarIntegration`, which calls the calculator again. Each layer keeps its
  own copy of the same queries.

  `schedule-cache.ts` brought that to **391 queries / 312ms**, which is enough:
  the booking page aborts its own request after 8 seconds
  (`use-network-resilience.ts:174`), and it was exceeding that on CI while
  returning correct answers. But memoising reads treats the symptom. Removing a
  validation layer is the fix, and it is not a tidy-up — it touches the booking
  write path, so it wants its own PR, its own failing test, and this
  measurement to check itself against. `Appointment.findMany` is still issued
  per slot and is the largest remaining item.

- ~~**The booking write re-checks conflicts outside its transaction.**~~
  **Fixed** for both ways an appointment is created: the public booking
  route and `AppointmentRepository.create` (the dashboard). The clash check
  and the insert now share a transaction holding a Postgres advisory lock on
  the staff member (`lib/services/staff-schedule-lock.ts`), so concurrent
  bookings for one person queue and bookings for different people do not.
  Before the fix, four concurrent requests for one slot were all booked into
  the same chair; `e2e/booking-loop.spec.ts` ("concurrent bookings of one
  slot book it once") now gates it. The unique constraint on
  (staffId, startTime) suggested here was rejected: it misses overlaps that
  start at different minutes.

- ~~**Rescheduling still checks for a clash outside its write.**~~ **Fixed.**
  Every path that puts an appointment into a slot now goes through
  `claimSlot` (`lib/services/staff-schedule-lock.ts`) inside the transaction
  that writes it: booking, `AppointmentRepository.update` (every dashboard
  move, including `rescheduleAppointment`), `PUT /api/booking/[id]`, and
  reinstating a cancelled or no-show appointment in
  `AppointmentStatusManager`. Reinstating had no clash check at all, racy or
  otherwise. Before the fix, two concurrent moves into one free hour both
  returned 200; "concurrent reschedules into one slot move only one" gates
  it. An exclusion constraint would cover writes that bypass these paths, but
  its migration fails on any database already holding overlaps, so it needs a
  data check first.

- ~~**`/api/booking/[id]` had no tenant check.**~~ **Fixed** in the same
  change. Middleware required a session; nothing checked the session belonged
  to the appointment's business, so any signed-in user of any salon could
  read, reschedule or cancel any other salon's appointment by id. The
  tenant-isolation gate missed it because it only inspected routes whose
  source mentions `businessId`; it now also inspects every authenticated
  route that reads the database, and this was the only one it had missed.
  Appointment ids are cuids, not guessable, and there are no real customers
  yet, so no data is known to have been exposed.

- **Clients cannot manage their own booking.** ([#84](https://github.com/effuselabs/lumina/issues/84)) `/booking/[id]` is a public
  page ("View and manage your appointment booking") whose API,
  `/api/booking/[id]`, has always required a staff session — so for a client
  it has never worked. Making it work needs a capability the client holds,
  such as a signed link in the confirmation email (the pattern
  `/api/notifications/preferences` already uses), not a session. A feature,
  not a fix; build it when client self-service is on the roadmap.

- ~~**The reschedule email from `PUT /api/booking/[id]` formats times in the
  server's zone**~~ **Fixed** ([#60](https://github.com/effuselabs/lumina/issues/60)).
  It also sent the booking _confirmation_ for a reschedule — and for a
  cancellation, so a cancelled client read "Appointment Confirmed!" — while
  `DELETE` sent nothing and left a TODO. Every client email about an
  appointment now formats through `lib/email/appointment-time.ts`, in the
  salon's zone, and says what happened: confirmed, moved (with where it was),
  or cancelled. `__tests__/api/booking-change-emails.test.ts` runs a Los
  Angeles salon on a UTC server.

- **Railway security incident, 2026-10-21.** Railway reported that a third
  party may have read customers' environment variables, some decrypted
  ([notice](https://blog.railway.com/p/security-disclosure-wednesday-october-21st),
  [status](https://status.railway.com)). Railway invalidated every API token
  and paused builds; Hobby workspaces, ours included, were still paused on
  2026-10-22. Lumina has no customers, and staging holds only seeded data.
  Done on 2026-10-22:
  - Postgres: public TCP proxy removed; password regenerated from the
    database's Config tab (the app reads it through a variable reference).
  - `NEXTAUTH_SECRET` rotated. The public booking CSRF falls back to it, so
    that rotated too.
  - Resend API key deleted. It had never sent mail: the domain never
    verified ([#120](https://github.com/effuselabs/lumina/issues/120)).
  - `RAILWAY_STAGING_TOKEN` in GitHub replaced with a new project token; the
    Railway GitHub app removed from Jeremy's personal account, kept only on
    `effuselabs/lumina`.
  - Checked, nothing found: GitHub deploy keys, security log, branches,
    commits and workflow runs since 2026-10-20.

  Staging was down until Railway re-enabled Hobby builds, and resuming them
  did not redeploy it; `deploy.yml`, dispatched by hand on 2026-10-23, did.
  Checked then: `/api/health` healthy, an owner sign-in, the rebuilt
  dashboard, a public booking (201), and a booking without its CSRF token
  refused (403). That paused build is also why #114 and #116 had not
  deployed. Health reports `commit: "unknown"` after a CLI deploy.
  `CRON_SECRET` and `PUBLIC_BOOKING_CSRF_SECRET` were never set on staging;
  both fail safe, but give each its own value. Auditing the secrets turned up
  a CSRF helper with a built-in fallback secret, unreachable
  ([#121](https://github.com/effuselabs/lumina/issues/121), fixed in #122).

- ~~**Railway had stopped reading `railway.json`.**~~ **Resolved**, and the
  service has since migrated to Infrastructure as Code entirely. The service's
  `railwayConfigFile` was null and every setting it supplied had reverted to
  defaults — no `healthcheckPath`, no `preDeployCommand`, `RAILPACK` instead of
  `NIXPACKS`. So the guarantee `deploy.yml` documents ("Railway aborts the
  release if the pre-deploy command fails, so new code can never go live
  against an un-migrated schema") was not true. Restored to `/railway.json`
  with its six settings on 2026-09-06.

  Cause: a `railway config` run created `.railway/railway.ts` and switched the
  service to Infrastructure-as-Code, but that file was never committed and its
  `builder` and `preDeployCommand` are commented out. Config as Code stops
  working 2026-12-01; **done** — `.railway/railway.ts` is now the complete
  configuration (builder, pre-deploy migration, health check), committed.

  Separately: a deploy is skipped, not failed, when CI is red — `skippedReason:
"CI check suite failed"`. Staging silently ran week-old code. Worth knowing
  that a red `main` is invisible from the staging URL.

- ~~**`npm run test:e2e` cannot pass — two spec files fail to load at all.**~~
  **Resolved in 4d.2.** `cross-browser-responsive.spec.ts` and
  `public-booking-e2e.spec.ts` called `test.use({ browserName })` inside a
  `test.describe`, which Playwright rejects at collection — so the command
  could not start, whatever you passed it. They and the rest of the
  deleted-tests-era specs are gone; three remain, and all 18 tests pass in 22s
  across both browser projects. CI runs the suite rather than one named file.

  One real defect surfaced on the way: `health-check.spec.ts` asserted
  `checks.memory === 'healthy'`, but the route downgrades to `'warning'` above
  a 512MB heap and still returns 200 by design. The test passed alone and
  failed inside the full suite — an assertion on how busy the machine was.

- The Clients page's staff filter matches `Client.preferredStaff`
  (`app/api/clients/route.ts:108`), not the staff a client has actually
  booked with. A client who books through the public page never has that
  field set, so filtering by the staff member they just booked with is
  guaranteed to hide them. Found on staging looking for a real booking.
  Belongs with client CRM when that is unparked; the query wants to go
  through `appointments.some({ staffId })`. ([#85](https://github.com/effuselabs/lumina/issues/85))

- ~~The booking page opens on today and offers no way forward when the salon is
  closed that day.~~ **Fixed** ([#58](https://github.com/effuselabs/lumina/issues/58)).
  It was worse than recorded: a "Next available date" button did exist, but it
  parsed the API's `2026-10-12` with `new Date()`, which is UTC midnight —
  the evening before anywhere west of Greenwich. A Los Angeles visitor on a
  closed Sunday was offered "Sunday, Oct 11", and clicking it selected the
  closed day again. `lib/booking/date-param.ts` now reads and writes the API's
  bare dates in the visitor's zone, and on first arrival the page moves to the
  next day with times and says so. The e2e spec opens the page in the salon's
  zone with the browser clock on a closed day; the project's own browser runs
  in Sydney, east of UTC, where the bug never showed.

- ~~The booking page could show the closed day's empty list under the day it
  moved to.~~ **Fixed** ([#92](https://github.com/effuselabs/lumina/issues/92)),
  a regression from #58's fix. The page drew every availability response it
  received, including ones for a day it was no longer showing: a fetch that
  re-runs while its request is in flight shares that request, so one answer
  reached two handlers — the first moved the page on, the second drew the
  closed day over it. Separately, the loading state cleared between the hand
  over and the next day's fetch, drawing that day as empty for a frame. Only
  the latest request may now change the page, and loading holds through the
  hand-over. #58's test passed regardless, because it looked for any button
  containing a time and the "other times" tiles contain times too; it now
  forces the shared-request case and records whether the empty state is ever
  drawn for the new day, even briefly.

- ~~The booking page's time buttons, and its "other times" tiles, clip their
  own text.~~ **Fixed** ([#90](https://github.com/effuselabs/lumina/issues/90)).
  Both used the Button's `sm` size, a fixed 32px height, with
  `whitespace-nowrap` and `overflow-hidden` from its base — and two lines of
  text. They now grow to fit (44px minimum, a comfortable touch target) and
  their grids size columns by available width, so a time stays on one line.
  The e2e spec fails on any time button or tile whose content overflows it.

- The booking page's date-and-time step is squeezed at desktop width: two
  ~225px cards beside the sidebar, weekday headers running together, the
  month heading wrapping. For the design review
  ([#94](https://github.com/effuselabs/lumina/issues/94)).

- ~~**Prisma is bundled into the browser on the booking page.**~~ **Fixed.**
  `staff-time-selection.tsx` called `AlternativeSlotsService` from the
  browser, so "here are some other times" never worked. The availability
  route now computes alternatives when a day is empty and returns them in
  the same response; the page renders them in the salon's timezone. Three
  defects were behind the first one, each hidden by it:
  - The search started a day early: the route passed `new Date(date)`, UTC
    midnight, which in Los Angeles is the evening before. It now passes the
    salon's own midnight.
  - The service read opening hours from the legacy `Business.operatingHours`
    JSON (through an `as any`), which disagreed with the `BusinessHours`
    table everything else reads: it offered Sunday slots for a salon the page
    showed as closed.
  - The page only rendered alternatives inside its error panel, never for an
    empty day, and in the browser's timezone.
    `e2e/booking-loop.spec.ts` asks for a closed day and checks every
    alternative falls on a later salon day; it fails on each of the first two.
    The dashboard calendar's Prisma browser stub went in #52: no client
    bundle contains Prisma.

- ~~The landing page links to `/book/demo` (`app/page.tsx`), which 404s.~~
  **Fixed** ([#64](https://github.com/effuselabs/lumina/issues/64)) by removing
  the button. It read "Watch Demo" and promised a three-minute video that does
  not exist, so pointing it at a real booking page would still have
  misdescribed it. `e2e/homepage.spec.ts` now fails on any home-page link that
  answers 4xx or 5xx. A real demo — a video, or a sandbox salon that sends no
  real email — belongs with the marketing redesign
  ([#69](https://github.com/effuselabs/lumina/issues/69)). Readable booking links
  (`/book/<slug>`) remain a good idea for salons, separately.

- The public booking page now hides services no active staff can perform. A
  salon whose only nail technician leaves will see nail services disappear from
  their booking page with no notice. Better than the dead end it replaces — the
  service was listed, selectable, and unbookable — but the owner should be told.
  Belongs with staff management, when that is unparked. ([#86](https://github.com/effuselabs/lumina/issues/86))

- ~~`app/api/booking/*` duplicates the public booking API.~~ **Resolved** in
  4d: only `/api/booking/[id]` remains (tenant-checked since #54), and
  `offline-support.tsx` no longer fetches a missing endpoint.
- ~~`booking-confirmation.tsx`, `public-booking-interface.tsx` and
  `simple-booking-layout.tsx` are unreferenced.~~ **Resolved**: deleted in the
  4d sweep.
- ~~The client form's `<Input>` sets `aria-label` from its placeholder, which
  overrides the visible `<Label>`.~~ **Fixed**
  ([#63](https://github.com/effuselabs/lumina/issues/63)). The fallback was in
  `Input` itself, so it affected every input with a placeholder, and it was
  hiding 17 inputs — search boxes and the design-system demos — that had no
  label at all. Those now carry an explicit `aria-label`, `Input` never
  derives one, and `__tests__/accessibility/input-labels.test.ts` fails on any
  `<Input>` without a real label.
- ~~"Confirm Booking" renders white text on the coral/gold gradient.~~
  **Fixed** in 3d, and gated by a test that reads the components, not only
  the tokens.
- ~~**Sign-in reports a database outage as a wrong password.**~~ **Fixed.**
  `authorize` caught every error, returned `null`, and logged nothing, so a
  stopped database read as "Invalid email or password". It now lives in
  `lib/auth/authorize-credentials.ts`: `null` only for malformed input, an
  unknown email or a wrong password; anything else is logged and thrown as a
  `CredentialsSignin` with `code: 'service_unavailable'`, which the form shows
  as an outage. Checked against a real server with Postgres stopped.
- `optimized-booking-interface.tsx` is the **live** booking UI.
  `public-booking-interface.tsx` and `simple-booking-layout.tsx` have zero
  importers. An earlier demolition list had this backwards — do not delete the
  wrong one.
- ~~**`next@14.2.35` carried 23 advisories, two of them critical RCE, with
  no 14.x patch.**~~ **Fixed** by the upgrade to 15.5.26. GHSA-2xp9-vwfh-vxw4
  (Image Optimization API, AVIF) had reached us: `/_next/image` is excluded
  from auth in `middleware.ts` and fetched from allowed hosts on request. It
  was mitigated first with `images.unoptimized` — measured on a production
  build, the endpoint went from fetching on request to 404 — and the
  optimizer stays off after the fix, for the reasons in `next.config.js`.
  `postcss`, pinned inside `next` at a vulnerable 8.4.31, is redirected to the
  root copy with an npm `overrides` entry; remove it when `next` stops pinning. ([#80](https://github.com/effuselabs/lumina/issues/80))

- Before real customers: `/api/gdpr/export` and `/delete` are untested while
  handling PII, and there is no privacy policy or terms. ([#71](https://github.com/effuselabs/lumina/issues/71))
- ~~Tenant isolation has no test coverage.~~ **Done.** Thirty authenticated
  routes took a `businessId` from the caller and never checked it. The cause
  was that `CLAUDE.md` mandated `requireBusinessAccess`, which calls
  `redirect()` and so cannot work in a route handler — a rule nobody could
  follow, hand-rolled six ways instead. `authorizeBusinessAccess` in
  `lib/auth/business-access.ts` is the one that works, and
  `__tests__/security/tenant-isolation.test.ts` fails the build for any new
  route that skips it.

  Ten routes were fixed; fifteen were deleted as dead (`/api/availability/*`
  in full, three `/api/booking/*` duplicates, three telemetry routes whose
  only caller had no importers); five turned out to authorize correctly by a
  mechanism the detector could not see, and are recorded as such.

  Two things the sweep found and did not fix:

  - `/api/monitoring/performance` now checks membership, but
    `appointmentPerformanceMonitor.generateReport` takes only a time window —
    it does not scope by business. The check stops a stranger asking; it does
    not yet make the answer theirs. Scoping the report is real work with no
    consumer today, since nothing calls the endpoint. ([#73](https://github.com/effuselabs/lumina/issues/73))
  - ~~There is no admin role. Several endpoints are application-wide by
    nature and are currently open to any authenticated user.~~ **Fixed**
    ([#72](https://github.com/effuselabs/lumina/issues/72)), decided by Jeremy
    on 2026-10-24. A platform administrator runs a whole deployment, one
    salon or many, and is not a salon role. An allow-list of email addresses
    was proposed first and withdrawn — nothing verifies an address, so
    whoever registered a listed one first would have become admin. Instead
    the role is `UserRole.SUPER_ADMIN`, which existed unused, granted only
    from the command line (`npm run admin:grant`, `docs/environments.md`).
    `authorizePlatformAdmin` reads it from the database on every request, so
    revoking is immediate. `/api/monitoring/alerts` and
    `/api/notifications/health` answer only an administrator. The tenant
    isolation gate missed both because it looked only at routes naming a
    business or reading Prisma, and these read in-memory monitors; it now
    requires a guard on every route behind sign-in.

### Phase 6: the rebuild, stage by stage

Moved here from `docs/PLAN.md` on 2026-12-27, when Phase 7 was split into
stages. The first part is the plan's own account of the phase: why, the
direction, and what each stage changed. The second is the running log, newest
first, as it was written. Present tense in either is as of then.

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

#### The running log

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

#### Proving the sign-up loop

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

## A note on this file

There is no `CHANGELOG.md` yet, on purpose. The previous one was maintained by
hand, went a year without an entry, and its final entry recorded the 86% figure
above. Conventional commits are enforced, so a changelog can be generated from
history at the first release rather than hand-written and left to rot.
