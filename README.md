# State Election Monitor

An unlisted internal site that finds newly introduced election-related bills in all 50 states and DC every morning. The team can note a possible hearing date on any bill or hide bills that aren't relevant. A Monday email digest can be switched on later.

There's no sign-in: anyone with the link can view bills and edit hearing dates, and search engines are told not to index the site. Settings (keyword lists, the email list, manual checks) are behind one admin password.

The bill data comes from the [Open States API](https://docs.openstates.org/api-v3/).

## How it works

- **Daily check (8 runs, about 4–11 AM Central):** `/api/cron/ingest` asks Open States for bills created or updated since each state's last successful check (with a 2-day overlap). It keeps the ones that match the election keyword lists and saves them. Open States free keys allow 10 requests a minute, so the tracker waits 6½ seconds between requests and each run stops itself after about 3½ minutes. The next run continues where it stopped, including partway through a large state. A failed state is retried on the next run.
- **Weekly digest (Mondays about 12:30 PM Central, after the morning checks):** `/api/cron/digest` emails the Monday email list the bills found since the last digest (not hidden ones), grouped by state and capped at 25 per state. Until Resend is set up it sends nothing.
- **First load:** the first check of each state loads bills with any activity since `BACKFILL_SINCE` (default 2026-11-01), which covers prefiled 2027 bills and bills that moved in November lame-duck sessions. Those bills are marked as backfill and never appear in a digest. An older bill that wakes up later (gets a new action) is picked up then, also without appearing in the digest.
- **Timing:** schedules are in UTC, so the times shift an hour later during daylight saving (checks about 5 AM to noon, digest about 1:30 PM).

- **Bill backups (weekdays, about noon Central, after the morning checks):** `/api/cron/backup` runs only where needed: for a state whose Open States check hasn't succeeded in 48 hours, it reads LegiScan's bill list and saves matching bills Open States hasn't listed yet (same keyword lists, same `BACKFILL_SINCE` cutoff). Bills are matched across sources by state, bill number (spacing and leading zeros ignored) and session, so nothing shows twice; when Open States catches up it takes the bill over, keeping any hearing date, hidden flag and first-seen time. LegiScan bills are labelled "via LegiScan" with the CC BY 4.0 credit LegiScan requires. Then, only for the 10 target states (WI, MI, PA, TX, NC, AZ, NV, OH, IA, AK) and only when neither Open States nor LegiScan has finished a check for that state in 48 hours, it reads that state's legislature pages through Firecrawl (`src/lib/backup/pages.ts`, editable in Settings). Those bills are labelled "from state site". Status and a "Run backups now" button are in Settings.
- **Public meetings (weekdays, about 1 PM Central):** `/api/cron/meetings` reads each board's meetings about once a week. Boards on Legistar are read from Legistar's public web API, and boards whose address is an RSS feed (CivicPlus `RSSFeed.aspx`, WordPress `/feed/`) are read from the feed; both are free and don't need Firecrawl, and Settings marks them "Feed, no credits". A Legistar board whose API is down falls back to reading its calendar page through Firecrawl only if the API also failed at the previous check. Any page can also have a **backup source** (an official page or feed, set in Settings) that is read only when the main source fails twice in a row (after that the page goes back to its weekly schedule): it can add meetings on days with nothing listed, never changes or removes what the main source published, and its meetings are labelled on the calendar; the main source is retried at the next weekday run and takes over again when it works. Washoe (county news feed) and Clark (county agendas page) start with backups. Every other page is read through Firecrawl, a few pages per day, and lists upcoming meetings on the Meetings page and in the Monday email. The 27 starting pages are in `src/lib/meetings/sources.ts`; admins add, pause or remove pages in Settings. County boards marked "County board" keep every meeting whose title or agenda has an election administration item: canvassing or certifying results, polling places, buying or funding voting equipment (tabulators, ballot-marking devices, poll books), contracts with election vendors, election office budgets, staffing or appointments, ballots and voter registration. A board electing its own officers, or a plain "vote to approve", doesn't count (`src/lib/filter/election.ts`).
- **Notices (weekdays, about 2 PM Central):** `/api/cron/notices` reads each state notice page (registers, rulemaking pages, AG opinion requests) through Firecrawl about once a week and lists election rule notices with comment deadlines and hearing dates on the Notices page. Campaign finance, lobbying and ethics notices are left out. The 10 starting pages are in `src/lib/notices/sources.ts`; admins manage them in Settings. A `{year}` in an address is filled in with the current year. For notices still open for comment, it also opens the notice itself (web page or PDF, up to 8 a day, re-read every two weeks) for how to comment: the time comments are due, how and where to send them, the email address, any online comment form, and hearing details. These show under "How to comment" on the Notices page and in the Monday email.
- **Federal:** `/federal` covers federal election administration. EAC and FEC meetings come from their Sunshine Act notices in the Federal Register (free public API, with eac.gov/events and fec.gov/meetings as backups); EAC, FEC and Federal Voting Assistance Program rules, notices and comment deadlines (with regulations.gov comment links) also come from the Federal Register; election hearings come from the House Administration and Senate Rules committee pages (through Firecrawl, keeping only election hearings). These sources are listed under the state "Federal" in Settings, run with the daily meetings and notices checks, appear in the Monday email, and are left off the state pages. The page ends with a directory of federal bodies to watch (`src/lib/federal/bodies.ts`).
- **Election Deadlines:** `/calendar` lists statutory deadlines for 2027–2028 in the 10 states (ballot access, poll worker nominations and appointment, logic and accuracy testing, observers, ballot processing and adjudication, canvass), each computed from its statute in `src/lib/calendar/deadlines.ts`, plus a section of irregularities and gaps. To add a year, add its election days to `ELECTIONS`; the rules generate the rest.

## Environment variables

| Name | What it is |
|---|---|
| `DATABASE_URL` | Postgres connection string (Neon) |
| `OPENSTATES_API_KEY` | From your openstates.org profile page |
| `ADMIN_PASSWORD` | Password for the Settings page. Change it to lock everyone out of Settings |
| `CRON_SECRET` | Random string. Vercel sends it to the scheduled routes automatically |
| `APP_URL` | The site's address, used for links in the email |
| `RESEND_API_KEY`, `EMAIL_FROM` | Optional. Set both to turn on the Monday email and problem alerts. `EMAIL_FROM` must be on a domain verified in Resend |
| `LEGISCAN_API_KEY` | Optional. Turns on the LegiScan backup. Free account at legiscan.com (30,000 requests a month; the daily run uses about 51 plus one per new bill) |
| `FIRECRAWL_API_KEY` | Optional. Turns on notice and legislature-page checks, and meeting pages that have no feed (meeting feeds and Legistar boards work without it). Legislature pages are only read while a target state's other sources are down. Free Firecrawl accounts include 1,000 credits a month; 27 pages weekly uses roughly 750–850 |
| `ALERT_EMAIL` | Optional, comma-separated addresses for problem alerts (default: the Monday email list) |
| `BACKFILL_SINCE` | Optional, first-load start date (YYYY-MM-DD, default 2026-11-01) |
| `INGEST_JURISDICTIONS` | Optional, comma-separated states to limit checks while testing |
| `INGEST_BUDGET_MS` | Optional, time budget per run (default 220000) |

## Setup

```bash
npm install
npm run db:migrate        # with DATABASE_URL set
npm run db:seed           # starting keyword lists
npm run dev
```

## Day-to-day

- **Hearing dates and hiding bills:** on any bill's page. Hidden bills drop off the list; tick "Include hidden bills" to see them again.
- **Tune what counts as an election bill:** Settings → Keywords / Phrases to ignore / Subject tags. Then click **Re-scan stored bills** to apply the changes to bills already saved. Bills with a hearing date are never removed by a re-scan.
- **Monday email:** add people under Settings → Monday email. Nothing is sent until `RESEND_API_KEY` and `EMAIL_FROM` are set.
- **A state keeps failing:** Settings → Daily bill check shows the error for each run. You can re-run one state by typing its name and clicking **Check now**. Once email is on, you're also alerted if 5 or more states fail in one run.

## Tests

```bash
npm test
```

The tests run against an in-memory Postgres (PGlite), so they need no database or API key.
