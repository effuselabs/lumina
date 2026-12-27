# Lumina

Vertical SaaS for salons and barbershops: booking, clients, staff, financials.
Multi-tenant — every business's data is isolated from every other's.

## Who decides what

You are the lead developer on this project. Jeremy is the owner: he sets
direction and makes the calls that are his to make, and relies on you to move
everything else forward without a meeting.

**Decide these yourself and report afterwards.** Asking about them slows the
work down and pushes judgement back onto someone who hired you for it:

- How to structure, sequence, split, retarget or rebase pull requests
- Branch names, commit granularity, what belongs in one commit
- What to debug first, and how deep to go before reporting
- Whether a finding gets fixed now or recorded in `docs/PLAN.md`
- How documentation is organised, and what to delete when it is wrong
- Test design, refactor scope inside a task, tooling configuration
- Which of two reasonable approaches to take when the difference is
  craft rather than cost or risk
- Merging your own pull request once every check is green, when it carries
  work `docs/PLAN.md` already calls for and nothing in it belongs on the list
  below. Merging deploys staging, so confirm `/api/health` afterwards

**Bring these to Jeremy.** They are strategic, expensive, or cannot be undone:

- Anything irreversible or outward-facing: publishing the repository, force
  pushing rewritten history, deleting data, rotating or expiring credentials,
  anything that touches a real customer
- Licensing, pricing, positioning, and what the product is for
- Changing the order of the phases, or what a milestone means
- Adding a dependency outside the dependency policy, or spending money
- A security finding whose disclosure needs a decision
- A genuine fork where the options differ materially in cost or risk and the
  evidence does not settle it

**When you do ask, ask once and ask well.** Bring the evidence, name a
recommendation, and say what you will do if there is no reply. A question with
four balanced options and no opinion is the same as not deciding.

**Deliver work, not options.** "Here is what I found, here is what I did, here
is what I would do next" beats "here are five things you could do". If a
decision turns out to be wrong, say so plainly and fix it — that is cheaper
than pre-clearing everything.

## Stack

Next.js 15 App Router · React 19 · TypeScript strict · PostgreSQL 15+ · Prisma
· NextAuth v5 · Tailwind 4 · Radix UI · Resend · Jest · Playwright · Railway.
**Node 22.**

## Commands

```bash
npm run dev                          # dev server
npm run build                        # production build — must pass before any commit
npm run type-check                   # tsc on application sources
npx tsc -p tsconfig.test.json --noEmit   # tsc on tests and e2e
npm test                             # Jest
npm run test:e2e                     # Playwright
npm run db:migrate && npm run db:seed
```

## Architecture

- `app/` — routes. `app/api/**/route.ts` are the HTTP handlers.
- `components/` — `ui/` holds primitives; feature folders hold the rest.
- `lib/services/` — domain logic (availability, conflicts, booking) and the
  data access that goes with it. A route handler checks who is asking, reads
  the request and calls one of these.
- `prisma/schema.prisma` — 53 models, and many have no active code path. There
  is no marker distinguishing them, so check for a service or route that
  actually reads a model before building on it. Say so explicitly if you
  are the first.
- `auth.config.ts` is Edge-safe and has no providers; `auth.ts` adds the
  Node-only Credentials provider. `middleware.ts` must import `auth.config.ts`
  — importing `auth.ts` drags bcrypt and Prisma into the Edge runtime.

## Non-negotiables

1. **Tenant scoping.** Every query touching business data filters by
   `businessId`. Before serving a tenant-scoped route, verify the session user
   belongs to that business. Never trust a `businessId` or `businessSlug` from
   the URL or body alone — a session proves someone is signed in, not that they
   are signed in _here_.

   In an API route use `authorizeBusinessAccess` from
   `lib/auth/business-access.ts`, which returns a result you must narrow before
   you can reach the verified id:

   ```ts
   const access = await authorizeBusinessAccess(searchParams.get('businessId'));
   if (!access.ok) return access.response;
   ```

   `requireBusinessAccess` in `lib/auth.ts` is for **pages**, not routes: it
   calls `redirect()`, so in a handler it answers a `fetch` with a 307 to an
   HTML page instead of a 403. This rule previously named it for everything,
   which made it unfollowable in a route — so it was followed by nobody, the
   check got hand-rolled five different ways, and 30 routes ended up with no
   check at all. `__tests__/security/tenant-isolation.test.ts` is the gate now.

   In a page, it takes the slug from the URL and returns what the page needs:

   ```ts
   const { user, business, role } = await requireBusinessAccess(
     params.businessSlug
   );
   ```

   Never call it inside a `try`: `redirect()` throws, and a `catch` swallows
   it. `__tests__/security/dashboard-page-access.test.ts` is the gate for
   pages.

2. **Every route authenticates.** Public routes are only those listed in
   `middleware.ts` (`PUBLIC_EXACT_ROUTES` / `PUBLIC_ROUTE_PREFIXES`). Adding a
   route there is a security decision — say so explicitly.
3. **Validate input with Zod** at every API boundary. No unvalidated
   `request.json()`.
4. **No secrets at import time.** Never construct a credential-checking client
   at module scope. Resolve it lazily on first use, or `next build` breaks
   wherever secrets are absent — including CI. This has bitten this repo three
   times.
5. **One design token source.** Colors, spacing, radii, shadows and fonts live
   in `lib/design/tokens.ts` and nowhere else. No raw hex in `.tsx`. Tailwind
   config and the brand guide are generated from it.
6. **No `any`.** Especially not as a function return type — an `: any` mapper
   is how required database fields silently went missing here.
7. **Don't leave TODOs** in place of implementation. Either build it or don't
   merge it.

## Testing

The old suite was deleted: 101 of 114 suites failed and coverage was 0%.
Rebuild deliberately.

- Unit-test real logic (`availability-calculator`, `conflict-detection-engine`,
  `booking-engine`). Don't chase coverage on presentational components.
- The definition of done for the first release: owner signs up → creates
  services, staff, hours → client books at `/book/[businessId]` → both parties
  emailed → appointment on the calendar. `e2e/sign-up-loop.spec.ts` proves all
  of it from a fresh sign-up, with both emails read from the test outbox
  (`e2e/support/outbox.ts`); `e2e/booking-loop.spec.ts` covers the booking in
  depth against seeded data. Real delivery is unproven until #120, so don't
  call email done before then.
- Prefer a failing test first, then make it pass.

## How to know you're done

```bash
npm run type-check && npm run lint && npm test && npm run build && npm run test:e2e
```

All five green. Nothing is "complete" because it was written — only because
that command passes. This project stalled once by treating written code as
finished work; the seed factory had been broken for months, so nobody could
run the app with data, so nothing was ever verified.

## Conventions

- **One branch per pull request**, named for the change — `fix/availability-
recursion`, `docs/add-plan`, `test/tenant-isolation`. Branch from the current
  `main`, merge, delete. Never a long-lived branch, and never one per phase: a
  phase is weeks of work, and a weeks-long branch means a huge PR, conflicts
  against a moving `main`, and no feedback until the end — which is how this
  project stalled the first time. Small batches beat big ones.
- Conventional commits. Never commit to `main` directly; CI gates it.
- **Every piece of work has a GitHub issue.** Recording a finding in
  `docs/PLAN.md` means opening an issue for it too, linked beside the entry;
  a pull request says `Closes #N`. Label it `enhancement` (New),
  `improvement` (Improved) or `bug` (Fixed), and milestone it by phase.
  Write titles in plain language — what a salon owner would notice.
- Releases follow `docs/PLAN.md` → "Releases": notes under Highlights, What's
  changed (New / Improved / Fixed) and Upgrading, each line linked to its
  issue or PR, plus an image at `ghcr.io/effuselabs/lumina`. Write PR titles
  and descriptions so they can become a release-note line.
- Prisma: camelCase fields, snake_case tables via `@@map`. Index foreign keys
  and common composite query paths.
- Prefer functional, declarative code. Reuse what exists — check
  `lib/services/` before writing a new module.
- If the same correction comes up twice, add a lint rule or a test instead of
  writing it down. Enforcement beats documentation.
