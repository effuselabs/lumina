# Development setup

From a fresh clone to the app running with a demo salon in it. The short
version is in the [README](../README.md); this adds what goes wrong.

## What you need

- **Node 22** and npm
- **PostgreSQL 15 or newer**, or Docker to run it

## Steps

```bash
npm ci
cp .env.example .env     # says what each value is for
npm run docker:dev       # Postgres and Redis; skip it if you run your own
npm run db:migrate
npm run db:seed          # prints the demo salon's booking address
npm run dev
```

`DATABASE_URL` in `.env.example` already matches the Docker database. Set
`NEXTAUTH_SECRET` to the output of `openssl rand -base64 32`. Everything else
can stay empty: a feature whose key is missing is off.

Open <http://localhost:3000>. <http://localhost:3000/api/health> should say
`"status":"healthy"`.

## Demo sign-ins

The password for all three is `demo123`. They exist only on a seeded database.

| Email               | Sees                                          |
| ------------------- | --------------------------------------------- |
| `owner@example.com` | The whole salon                               |
| `mike@example.com`  | A stylist's own day, and the salon's calendar |
| `emma@example.com`  | The same, for another stylist                 |

## Before you push

The five checks CI runs are in [CLAUDE.md](../CLAUDE.md) under "How to know
you're done". Two notes on the browser tests:

- `npx playwright install chromium webkit` the first time.
- They need the seeded database, and `DATABASE_URL` in the environment as well
  as in `.env`: `set -a; . ./.env; set +a`.

Commits run a formatter and linter on the files you changed.

## When something goes wrong

- **A type error about a Prisma model after pulling:** `npm run db:generate`.
- **"The table does not exist":** `npm run db:migrate`.
- **You want a clean demo salon:** `npm run db:seed:refresh` replaces the demo
  data. `npm run db:reset` drops the whole database.
- **A change doesn't show up after `npm run build`:** `npm run dev` and
  `npm start` share the `.next` folder. Stop one before you start the other,
  and build again before `npm start`.

Next: [the plan](PLAN.md) for what is being built, and
[environments](environments.md) for how it reaches staging.
