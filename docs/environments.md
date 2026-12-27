# Environments

Four environments, one direction of travel: **local → PR → staging → production.**
Nothing skips a step, and production is only ever reached by a manual promotion.

| Environment    | Host           | Database                      | URL                     | Deploys when          |
| -------------- | -------------- | ----------------------------- | ----------------------- | --------------------- |
| **Local**      | `npm run dev`  | Local Postgres                | `localhost:3000`        | —                     |
| **PR**         | none (CI only) | ephemeral Postgres in CI      | —                       | every push to a PR    |
| **Staging**    | Railway        | Railway Postgres              | `staging.uselumina.app` | CI passes on `main`   |
| **Production** | Railway        | Railway Postgres (backups on) | `uselumina.app`         | manual promotion only |

There are no per-PR preview deployments. Railway's PR environments are not
available on the Hobby plan, and the previous hand-rolled version (creating a
Railway service per PR from a workflow) was fragile enough to be worse than
nothing. PRs are verified by CI and locally; staging is the first deployed
environment. Revisit if the plan changes.

## Local

```bash
cp .env.example .env          # then fill in the values it describes
docker compose up -d postgres # or use a local Postgres on :5432
npm ci
npm run db:migrate
npm run db:seed
npm run dev
```

`.env` is gitignored. Its secrets are throwaway and **must never be reused in a
deployed environment** — a leaked local secret should never grant access to
staging or production.

Verify: <http://localhost:3000/api/health> should return `"status":"healthy"`.

## Staging

Purpose: the last place a change is checked before customers can see it. It runs
the same code, same migrations and same build as production, with seeded demo
data rather than real client records.

**Railway deploys staging itself.** The service has GitHub auto-deploy enabled
with **Wait for CI**, so a push to `main` deploys only once the CI check is
green. Nothing in GitHub Actions drives it.

`.railway/railway.ts` supplies the safety rails:

- `deploy.preDeployCommand` runs `prisma migrate deploy` inside Railway, where
  `DATABASE_URL` resolves to the Postgres plugin. Railway aborts the release if
  it fails, so new code never meets an un-migrated schema.
- `deploy.healthcheckPath` points at `/api/health`. Railway will not promote a
  release that fails to answer, so a broken deploy does not take staging down.

This is deliberately simpler than driving deploys from a workflow: no token to
manage or rotate, no coupling to the service name, and no chance of two systems
deploying at once. `.github/workflows/deploy.yml` is manual-only, for
re-deploying staging by hand.

### Seeding and refreshing staging demo data

`preDeployCommand` runs migrations only, so a fresh staging database has a
schema and no data. Seed it once, by hand.

`DATABASE_URL` on the service resolves to `postgres.railway.internal`, which
only exists inside Railway's network — `railway run` from a laptop cannot reach
it. Use the Postgres service's **public** URL, which Railway exposes through its
TCP proxy:

```bash
railway login
railway link                          # Lumina project → staging

railway variables --service Postgres  # copy DATABASE_PUBLIC_URL
                                      # postgresql://…@…proxy.rlwy.net:PORT/railway

DATABASE_URL="<public URL>" npm run db:seed:refresh
```

If `DATABASE_PUBLIC_URL` is absent, the TCP proxy is disabled — enable it under
the Postgres service's Settings → Networking, and disable it again afterwards.

**Use `db:seed:refresh`, not `db:seed`.** The seed upserts its scaffolding but
creates staff, services, clients, appointments and sales fresh every
run, so running it twice duplicates the catalogue — six runs against a local
database produced 280 services where there should have been 40. `db:seed:refresh`
removes the demo salon first, and is safe to run repeatedly.

The reset deletes **one row**, matched by the slug `lumina-demo-salon`, and lets
the schema's cascades take its data with it. A real business that signs up on
staging is not touched, because its slug is different. `prisma/reset-demo-data.ts`
carries the reasoning; `__tests__/factories/reset-demo-data.test.ts` pins the
scoping so it cannot quietly broaden.

The seed prints the demo salon's **business ID** and its public booking URL when
it finishes. That page is keyed by the id, not the slug, and nothing in the app
links to it, so the printed id is the only way to reach it. The host in the
printed URL comes from `NEXT_PUBLIC_APP_URL` in your local `.env` — when seeding
staging from a laptop it will say `localhost`; keep the id and put it after
`/book/` on `staging.uselumina.app`.

Demo logins, all with password `demo123`:

| Account             | Role  |
| ------------------- | ----- |
| `owner@example.com` | Owner |
| `mike@example.com`  | Staff |
| `emma@example.com`  | Staff |

They are on `example.com` because it is reserved: nothing sent there reaches
anyone, and Resend refuses it with a 422.

**Staging emails only the addresses in `EMAIL_RECIPIENTS`** (#295). The owner
login above is public, and the booking page emails whatever address a visitor
types, so without the list a stranger could send mail to anyone from Lumina's
domain. An address that isn't listed logs "Not sent"; with the variable unset,
nothing is sent at all. To see real delivery, add your own address and book with
it. `you+client@…` counts as `you@…`, so one inbox can play both sides.
Production sets it to `anyone`.

A database seeded before
[#241](https://github.com/effuselabs/lumina/issues/241) has them on
`lumina-demo.com`. Plain `npm run db:seed` moves them, along with the salon's
own contact address. It keeps the salon, its bookings and its booking link, and
is safe to run again.

### Health contract

`/api/health` is what Railway polls before promoting a release.

| Condition                | `status`    | HTTP    | Effect                                                   |
| ------------------------ | ----------- | ------- | -------------------------------------------------------- |
| All checks pass          | `healthy`   | 200     | Release promoted                                         |
| Memory pressure only     | `degraded`  | 200     | Promoted — the app still serves correctly                |
| **Database unreachable** | `unhealthy` | **503** | **Release rejected; staging stays on the last good one** |

The database case is deliberately fatal. Without a database the instance
cannot serve a booking page, authenticate anyone, or read a calendar, so
promoting it would publish a broken release. This previously returned 200 for
every state, which is exactly how a deploy that could not reach its database
was promoted anyway — the gate existed but could never fire.

Memory pressure stays 200 on purpose: taking a working instance out of rotation
would cause an outage rather than prevent one.

On failure the response includes `databaseError` with Prisma's code, a one-line
reason, and the **host** it tried to reach — enough to tell Railway's internal
networking host from a public proxy host or a stale localhost without opening
deploy logs. Credentials are never included.

Confirm what is actually running at any time:

```bash
curl -s https://staging.uselumina.app/api/health | jq
# → "runtime": "v22.x.x"   the Node version actually in use
#   "commit":  "abc1234"   the deployed commit
```

## Production

Purpose: real salons, real client data. It is the Railway project
`lumina-production`, environment `production`: an app service and a Postgres of
its own, in the US East region. It holds no demo data, and shares no
secret with staging.

**It is closed to the public until the pilot.** It has no address yet, because
an empty Lumina gives the owner's account to whoever signs up first.
`EMAIL_RECIPIENTS` is unset, so it emails nobody.

### Releasing

The app service is **pinned to one commit**. A merge to `main` deploys staging
and leaves production alone; a release moves the pin.

1. Check staging runs the commit, and is healthy.
2. If the release carries a migration, back up the database first: the Postgres
   service, **Backups**, **Create backup**.
3. Point the service at the new commit. Claude does this through the Railway
   connector, after Jeremy says yes. By hand it is <kbd>Ctrl</kbd> <kbd>K</kbd>,
   **Deploy Latest Commit**, on the app service.
4. Railway builds, runs `prisma migrate deploy`, and swaps the new release in
   only once `/api/health` answers. A release that fails either step never
   replaces the running one.

### Going back a version

On the app service, **Deployments**, open the last good one and choose
**Redeploy** (or **Rollback**, which skips the build while Railway still has the
image). The running version keeps serving until the old one answers
`/api/health`. Rehearsed on 2026-12-27: 2 minutes 3 seconds from asking to the
old version serving, rebuild included, with no gap.

**Never go back past the first release from `main`.** Redeploying reuses that
deployment's own settings, and the ones before it are rehearsals whose pre-deploy
commands add, remove or empty demo data.

This puts back code, not data. Migrations are never undone, so the older code
has to work with the newer tables. Keep it that way: a migration adds, and
whatever it replaces is dropped in a later release. The rehearsal had no
migration between the two versions, so it didn't test this.

### Restoring a backup

The database is backed up every day and every week, and the oldest backup is
gone after about 30 days. The privacy policy promises that, so **a backup made
by hand has to be deleted by hand**: those don't expire.

Restoring replaces the whole database. Everything written after the backup was
taken is no longer served, bookings included, so it is for losing the lot. For
one salon's mistake, restore into a new service instead (the backup's menu has
it) and copy back what they need.

1. Take a backup of the database as it is now, however broken it is.
2. On the Postgres service, **Backups**, choose the backup and **Restore**.
   Railway copies it to a new volume and stages the swap. Nothing has changed
   yet.
3. Press **Deploy** on the staged change. The database is away for a few
   seconds, and the app reconnects by itself.
4. Check it. `npm run db:fingerprint` prints a count and a checksum for each
   table, and never what a row says. Run it where the app runs (`railway ssh`
   into the service).
5. Check the backup schedule is still daily and weekly.
6. The old volume stays, detached. Delete it once nobody needs it, and within 30
   days.

Rehearsed on 2026-12-27 with the demo salon, before any real one: 3,891 rows in
17 tables, backed up, the salon deleted, the backup restored. Every table's
count and checksum matched. The copy took under 30 seconds to stage, and the
database was away for 4. The database was emptied again afterwards.

### The home page on its own, until then

`SITE_ONLY=true` makes a deployment serve the home page and nothing else, so
`uselumina.app` can show it before production exists. Every other page sends
people back to it and every other API route is a 404, both decided in
`middleware.ts` before a route runs (`lib/site/site-only.ts`). It needs no
database and no secrets, and the page offers early access rather than an
account. Without it, an empty Lumina at a public address would give the
owner's account to whoever signed up first.

It is a Railway service of its own, built from `main` like staging:

1. In a new Railway project, add a service from this repository, with
   auto-deploy from `main` and **Wait for CI** on. Add no database.
2. Build command `npm run build`, start command `npm start`, healthcheck path
   `/api/health`, and no pre-deploy command, since there is nothing to migrate.
3. Set two variables before the first build: `SITE_ONLY=true` and
   `NEXT_PUBLIC_APP_URL=https://uselumina.app`. The second is the address
   link previews point to, and is read at build. Search engines are let in by
   the address itself: only at `uselumina.app` does the page ask to be listed.
4. Add `uselumina.app` and `www.uselumina.app` as custom domains, and create
   the DNS records Railway shows. `www` redirects to the bare address.

When production is ready, move the domains to it and delete this service.

### Before production opens

- [x] Its own database, with backups on a schedule
- [x] A `NEXTAUTH_SECRET` and `PUBLIC_BOOKING_CSRF_SECRET` of its own
- [ ] The privacy policy and terms published
      ([#71](https://github.com/effuselabs/lumina/issues/71))
- [ ] `RESEND_API_KEY` set, and `EMAIL_RECIPIENTS=anyone`
      ([#120](https://github.com/effuselabs/lumina/issues/120))
- [ ] `SENTRY_DSN` set ([#100](https://github.com/effuselabs/lumina/issues/100))
- [ ] The first account created by Jeremy on a temporary Railway address, before
      anyone else has one
- [ ] `uselumina.app` and `www` moved over from the home page's own service

## Provisioning a deployed environment

Run once per environment. Written for staging; production was the same list with
production values, and a commit to pin to instead of auto-deploy.

### 1. Railway

1. Create a project, e.g. `lumina-staging`, and rename its environment (Railway
   calls the first one `production`) to what it is. GitHub shows deploys under
   both names (see [GitHub](#5-github)).
2. Add a **Postgres** database to it.
3. Add a service from this GitHub repo. Set **Root Directory** to `/` and let
   Nixpacks build — `.railway/railway.ts` supplies the build and start commands and
   points the healthcheck at `/api/health`. Note that Railway prefers a
   root-level `Dockerfile` over `.railway/railway.ts`'s declared builder if one
   exists; this repo deliberately has none.
4. Note the **service** name (the repo service, e.g. `lumina`) — it is not the
   project name, and the manual deploy workflow refers to the service.
5. Under **Settings → Networking**, add the custom domain
   `staging.uselumina.app`. Railway shows a CNAME target.
6. In **Settings → Source**, enable GitHub auto-deploy from `main` **with
   "Wait for CI" turned on**, so Railway deploys only after the CI check passes.
7. In **Variables**, set the following. For `DATABASE_URL`, use Railway's
   **"Add a Variable Reference"** button and pick the Postgres service's
   `DATABASE_URL` — do not paste a connection string, or it will break the next
   time credentials rotate. Typing `${{Postgres.DATABASE_URL}}` by hand does the
   same thing, where `Postgres` is the exact name of the database service.

   | Variable                     | Value                                                     |
   | ---------------------------- | --------------------------------------------------------- |
   | `DATABASE_URL`               | `${{Postgres.DATABASE_URL}}` — reference, never a literal |
   | `NEXTAUTH_SECRET`            | `openssl rand -base64 32`, unique to this environment     |
   | `NEXTAUTH_URL`               | `https://staging.uselumina.app`                           |
   | `NEXT_PUBLIC_APP_URL`        | `https://staging.uselumina.app`                           |
   | `RESEND_API_KEY`             | from Resend                                               |
   | `EMAIL_RECIPIENTS`           | the few addresses staging may email, comma-separated      |
   | `EMAIL_FROM`                 | `noreply@mail.uselumina.app`                              |
   | `EMAIL_FROM_NAME`            | `Lumina`                                                  |
   | `CRON_SECRET`                | `openssl rand -hex 32`                                    |
   | `PUBLIC_BOOKING_CSRF_SECRET` | `openssl rand -hex 32`, unique to this environment        |
   | `SENTRY_DSN`                 | from Sentry                                               |
   | `NODE_ENV`                   | `production` (staging runs a production build)            |
   | `NODE_OPTIONS`               | `--dns-result-order=ipv6first` — see note below           |

   `NODE_OPTIONS` is needed because Railway's private networking host
   (`postgres.railway.internal`) resolves **IPv6-only**. Without it Node may try
   an IPv4 address that does not exist and the database is unreachable at
   runtime, even though `DATABASE_URL` is correct and migrations succeed during
   pre-deploy.

8. Create a **project token** (Settings → Tokens). Only the manual deploy
   workflow needs it; routine deploys do not.

### 2. DNS on `uselumina.app`

| Record      | Name      | Value                       |
| ----------- | --------- | --------------------------- |
| CNAME       | `staging` | the target Railway shows    |
| TXT / CNAME | as issued | Resend's SPF + DKIM records |

Production later adds an apex record and `www` for `uselumina.app`.

### 3. Resend

Sending is from the **`mail.uselumina.app` subdomain**, not the apex. The apex
is hosted at DreamHost, whose MX handling makes it impractical to add Resend's
records there without disturbing existing mail. A dedicated sending subdomain is
the normal pattern anyway: it isolates sending reputation from the root domain,
so a deliverability problem never affects mail to `@uselumina.app`.

1. Add `mail.uselumina.app` as a domain in Resend.
2. Publish the records it issues on `uselumina.app`:
   - **TXT** — SPF, on `mail`
   - **TXT** — DKIM, on the selector host Resend names (e.g. `resend._domainkey.mail`)
   - **MX** — on `mail`, for bounce and complaint handling
3. Wait for Resend to report the domain verified. Sending fails until it does.
4. Create an API key.

`EMAIL_FROM` is therefore `noreply@mail.uselumina.app`. Replies still work if
you set a `Reply-To` of `@uselumina.app` later.

### 4. Sentry

Create a project (platform: Next.js) and copy its DSN. Only staging and
production set `SENTRY_DSN`; local leaves it blank, which disables Sentry.

- The server reads `SENTRY_DSN` at runtime (`instrumentation.ts`). The browser
  gets the same value inlined at build (`next.config.js`), so redeploy after
  setting it.
- Set `SENTRY_ENVIRONMENT=staging` on staging. `NODE_ENV` there is
  `production` (staging runs a production build), so without it staging's
  errors are tagged production.
- Errors only: no performance tracing, no session replay.
- Optional: `SENTRY_AUTH_TOKEN` and `SENTRY_ORG` upload source maps at build,
  so stack traces name source files rather than minified chunks.

### 5. GitHub

Repository **Settings → Secrets and variables → Actions**:

| Kind     | Name                      | Value                                   |
| -------- | ------------------------- | --------------------------------------- |
| Secret   | `RAILWAY_STAGING_TOKEN`   | Railway project token                   |
| Variable | `RAILWAY_STAGING_SERVICE` | the service name, e.g. `lumina-staging` |

**One name per environment on GitHub (#213).** Railway reports each deploy to
GitHub under `<project> / <environment>`, so staging shows as
`lumina-staging / staging`, and the Deploy workflow's staging job uses exactly
that name. Name a Railway environment for what it is: staging's was called
`production` (Railway's default) until December 2026, which put the word
production on every staging deploy. Production's shows as
`lumina-production / production`.

**Branch protection is intentionally not enforced.** Rulesets on a private repo
require a paid GitHub plan, and with a two-person project the cost is not yet
worth it. The convention instead: work on a branch, open a PR, let CI run, merge
when green. Railway's "Wait for CI" enforces the part that actually matters —
a red commit cannot reach staging even if it lands on `main`.

Revisit when a third person joins, or when a bad merge costs more than a few
dollars a month.

### 6. Verify

Push to `main`. CI runs; when it goes green Railway deploys, applies migrations
via `preDeployCommand`, and refuses to promote the release unless
`/api/health` answers. Then:

```bash
curl -s https://staging.uselumina.app/api/health | jq
```

Expect `"status": "healthy"`, `"runtime": "v22.x.x"`, and a `"commit"` matching
what you pushed. A `"degraded"` status means the app is up but a dependency is
not — the `checks` object says which.

## Environment variables

`.env.example` is the reference and explains each variable. Deployed
environments set these in the Railway dashboard, never in a file.

Two that are easy to get wrong:

- **`NEXTAUTH_SECRET` must differ per environment.** Sharing one means a
  staging session token is also valid in production.
- **`DATABASE_URL` on Railway** should reference the Postgres plugin
  (`${{Postgres.DATABASE_URL}}`), never a pasted connection string, so it keeps
  working when credentials rotate.

## Scheduled jobs

Reminder emails go out from the server itself: a timer started by
`instrumentation.ts` looks every ten minutes for visits in the next day
(`lib/services/reminders.ts`). There is nothing to set up. Each visit is claimed
in the database first, so running more than one server sends no doubles. Nothing
goes until the server can send email, and never outside 8 AM to 9 PM at the
salon.

News that the desk moved or cancelled a visit waits a minute, then goes
(`lib/services/client-notices.ts`). The same timer picks up any a restart
interrupted.

`POST /api/cron/reminders` does both on request, for a deployment that
sleeps between requests: call it every 15 minutes with
`Authorization: Bearer $CRON_SECRET`. It is reachable without a session, so
that secret is the only thing protecting it. Unset, every call is refused, and
the timer still runs.

## Routes that bypass session auth

`middleware.ts` redirects unauthenticated traffic, with two allow-lists. Adding
to either is a security decision and should be called out explicitly in review.

Genuinely public: `/`, `/api/health`, `/auth/*`, `/api/auth/*`, `/api/public/*`,
`/book/*` (the public booking page), `/booking/*` (a client's own visit and email choices, on a
signed link).

Public at the middleware layer but **authenticated by other means** — each
carries its own check and must keep it:

| Route                      | Authenticated by            |
| -------------------------- | --------------------------- |
| `/api/cron/*`              | `Bearer $CRON_SECRET`       |
| `/api/staff/invite/verify` | single-use invitation token |
| `/api/staff/invite/accept` | single-use invitation token |
| `.../booking/[id]/book`    | CSRF token + rate limit     |

`POST /api/public/booking/[businessId]/book` cannot require a session — the
person booking is a stranger. It is guarded by a double-submit CSRF token
issued by `GET .../csrf-token`, signed with `PUBLIC_BOOKING_CSRF_SECRET`, plus
per-IP rate limiting. Public booking routes return no client PII and say
nothing about who is a client. A booking attaches to an existing client
matched by email or phone without changing that client's record; what the
person typed is kept on the appointment (`clientName`, `clientEmail`,
`clientPhone`) and is all the response and confirmation email repeat.

The staff-invite routes must be reachable without a session: a new staff member
has no account until they accept, so requiring one would deadlock the flow.
Whoever holds an invitation's token can join that salon, so it is kept out of
every log: the link carries it after a `#`, which browsers don't send, and both
routes take it in a POST body. When no email can be sent, the owner or manager
who invited them is shown the link to pass on.

## Platform administrators

A platform administrator runs a deployment, one salon or many. The role
opens nothing today and gives no access to any salon's data. It is kept for
the screens that will run hosted Lumina
([#290](https://github.com/effuselabs/lumina/issues/290)); the two endpoints it
used to open had no screen, and went with #265.

It is granted from the command line, never in the app: nothing verifies an
email address, so an allow-list of addresses would make admin whoever
registered a listed one first. The account must exist; sign up first.

```bash
npm run admin:grant -- you@example.com
npm run admin:revoke -- you@example.com
npm run admin:list
```

On Railway, run these where the app runs (`railway ssh` into the service), or
in the database's **Data** tab:
`UPDATE users SET role = 'SUPER_ADMIN' WHERE email = 'you@example.com';`.
Revoking takes effect on the next request, because the guard reads the role
from the database rather than the session.
