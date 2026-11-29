# Election Bill Tracker

An internal site that finds newly introduced election-related bills in all 50 states and DC every morning, lets the team triage them (Watching, Letter, Testify, No action), and emails a weekly digest on Monday mornings.

The bill data comes from the [Open States API](https://docs.openstates.org/api-v3/).

## How it works

- **Daily check (about 6 AM Central):** `/api/cron/ingest` asks Open States for bills created or updated since each state's last successful check (with a 2-day overlap). It keeps the ones that match the election keyword lists and saves them. If a state fails, it's retried the next day. A run stops itself after about 4½ minutes, and the states it didn't reach go first the next time.
- **Weekly digest (Monday about 7 AM Central):** `/api/cron/digest` emails everyone with the digest turned on. The email lists the bills found since the last digest, grouped by state and capped at 25 per state.
- **First load:** the first check of each state loads bills with any activity since `BACKFILL_SINCE` (default 2026-09-01), which covers prefiled 2027 bills and bills still moving in lame-duck sessions. Those bills are marked as backfill and never appear in a digest. An older bill that wakes up later (gets a new action) is picked up then, also without appearing in the digest.
- **Timing:** schedules are in UTC, so the times shift an hour later during daylight saving (about 7 AM check, 8 AM digest).

## Environment variables

| Name | What it is |
|---|---|
| `DATABASE_URL` | Postgres connection string (Neon) |
| `OPENSTATES_API_KEY` | From your openstates.org profile page |
| `AUTH_SECRET` | Random string: `npx auth secret` |
| `AUTH_RESEND_KEY` | Resend API key (used for sign-in links, the digest and alerts) |
| `EMAIL_FROM` | Sender on a domain verified in Resend, e.g. `Bill Tracker <bills@yourcompany.com>` |
| `CRON_SECRET` | Random string. Vercel sends it to the scheduled routes automatically |
| `APP_URL` | The site's address, used for links in the digest |
| `SEED_ADMIN_EMAIL` | The first admin, used once by `npm run db:seed` |
| `BACKFILL_SINCE` | Optional, first-load start date (YYYY-MM-DD, default 2026-09-01) |
| `INGEST_JURISDICTIONS` | Optional, comma-separated states to limit checks while testing |
| `INGEST_BUDGET_MS` | Optional, time budget per run (default 270000) |

## Setup

```bash
npm install
npm run db:migrate        # with DATABASE_URL set
SEED_ADMIN_EMAIL=you@yourcompany.com npm run db:seed
npm run dev
```

## Day-to-day

- **Add or remove people:** Settings → Team. Only people listed there can sign in.
- **Tune what counts as an election bill:** Settings → Keywords / Phrases to ignore / Subject tags. Then click **Re-scan stored bills** to apply the changes to bills already saved.
- **A state keeps failing:** Settings → Daily bill check shows the error for each run. Admins get an email if 5 or more states fail in one run. You can re-run a single state by typing its name and clicking **Check now**.

## Tests

```bash
npm test
```

The tests run against an in-memory Postgres (PGlite), so they need no database or API key.
