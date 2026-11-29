# Election Bill Tracker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An internal web app that ingests newly introduced election-related bills from all 50 states + DC via Open States every day, lets a 10–15 person team triage them, and emails a weekly digest.

**Architecture:** One Next.js (App Router, TypeScript) project on Vercel. Postgres (Neon) is accessed through Drizzle. Two scheduled routes handle the work: a daily ingest and a weekly digest. They call plain library modules (`lib/openstates`, `lib/filter`, `lib/ingest`, `lib/digest`), which are unit-tested against PGlite (in-process Postgres). Auth.js handles sign-in with emailed magic links, restricted to an allowlist.

**Tech Stack:** Next.js 15+, TypeScript, Drizzle ORM + drizzle-kit, Neon Postgres (`@neondatabase/serverless`), PGlite (`@electric-sql/pglite`) for tests, Auth.js v5 (`next-auth`) with the Resend email provider, Resend for mail, Vitest, Tailwind.

**Spec:** `docs/2026-11-28-election-bill-tracker-design.md`

## Global Constraints

- Data source: Open States API v3, `https://v3.openstates.org/bills`, key in the `X-API-KEY` header. Each request must specify `jurisdiction` (or `q`).
- Coverage: the 50 states + District of Columbia.
- Daily ingest at about 6:00 AM Central → cron `0 12 * * *` (UTC).
- Weekly digest Monday at about 7:00 AM Central → cron `0 13 * * 1` (UTC).
- Triage statuses, exactly: `New`, `Watching`, `Letter`, `Testify`, `No action`.
- Digest: grouped by state, max 25 bills per state followed by a "+N more on the site" link. If there are no new bills, send the one-line body `No new election bills were found this week.` The footer shows the last successful ingest time in America/Chicago.
- Backfilled bills are never included in a digest.
- Sign-in is email-link only. Only emails in `users` may sign in, compared case-insensitively. Roles are `admin` and `member`.
- Secrets live in env vars only: `OPENSTATES_API_KEY`, `DATABASE_URL`, `AUTH_SECRET`, `AUTH_RESEND_KEY`, `EMAIL_FROM`, `CRON_SECRET`, `APP_URL`.
- Admin alert email when a run throws, or when ≥ 5 jurisdictions fail in one run.
- Open States rate limits are undocumented, so the client throttles to 1 request/second, uses `per_page=20`, and retries 429/5xx with exponential backoff (1s, 2s, 4s; 3 attempts).

## Review Focus

1. **A bill that's already stored comes back updated.** It must not duplicate, and its triage status, notes and hearing date must be preserved. Only the Open States fields refresh. → Task 5 test `preserves triage on re-ingest`.
2. **A jurisdiction fails partway (timeout or 429 after all retries).** The other jurisdictions still finish, and the failed one's cursor does not advance, so its bills are picked up on the next run. → Task 5 test `failed jurisdiction keeps old cursor`.
3. **Bills with sparse data** (no abstract, no sponsors, empty `first_action_date`, no sources). The bill is still stored and listed, and `introducedDate` falls back to the date part of `created_at`. → Task 2 test `handles sparse bill`.
4. **Keyword edge cases.** "devoted" must not match `voter`, while "Voters" must match it. `mail-in` must match "mail-in ballots". "election of directors" alone must not match, but a title containing both "election of directors" and "absentee ballot" must. → Task 3 tests.
5. **Email case at sign-in.** `Mike@Company.com` in the allowlist must allow `mike@company.com`, and an email not on the list must be refused with no account created. → Task 7 test.

---

### Task 1: Project scaffold, schema, test DB

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `drizzle.config.ts`, `.env.example`
- Create: `src/db/schema.ts`, `src/db/client.ts`, `src/db/seed.ts`
- Create: `tests/helpers/testDb.ts`
- Test: `tests/db/schema.test.ts`

**Interfaces:**
- Produces:
  - `db` (Drizzle instance) from `src/db/client.ts`, plus `type DB = typeof db`.
  - `createTestDb(): Promise<DB>` from `tests/helpers/testDb.ts`. It returns a PGlite-backed Drizzle DB with migrations applied.
  - Tables in `src/db/schema.ts`:
    - `bills`: `id` text pk (Open States id), `jurisdiction` text (state name), `session`, `identifier`, `title`, `abstract` text null, `sponsors` jsonb `{name:string, primary:boolean}[]`, `introducedDate` date, `latestAction` text null, `latestActionDate` date null, `committee` text null, `openstatesUrl`, `stateUrl` text null, `textUrl` text null, `matchedTerms` text[], `firstSeenAt` timestamptz, `updatedAt` timestamptz, `backfilled` boolean default false.
    - `triage`: `billId` pk → bills, `status` enum of the five statuses default `New`, `hearingDate` date null, `notes` text default '', `updatedBy` text null, `updatedAt`.
    - `triageHistory`: id serial, `billId`, `status`, `hearingDate`, `notes`, `changedBy`, `changedAt`.
    - `filterTerms`: id serial, `term` text, `type` enum `include|exclude|subject`, `addedBy`, unique(term, type).
    - `ingestRuns`: id serial, `startedAt`, `finishedAt` null, `succeeded` text[], `failed` jsonb `{jurisdiction:string, error:string}[]`, `billsFound` int, `newBills` int, `error` text null.
    - `ingestCursors`: `jurisdiction` pk, `lastSuccessAt` timestamptz.
    - `digestRuns`: id serial, `sentAt`, `billCount` int.
    - `users`: `email` pk (stored lowercased), `name`, `role` enum `admin|member`, `digestOptIn` boolean default true; plus Auth.js adapter tables (`accounts`, `sessions`, `verificationTokens`) per `@auth/drizzle-adapter`.

- [ ] **Step 1:** Scaffold with `npx create-next-app@latest . --ts --app --tailwind --src-dir --eslint`. Add the deps from Tech Stack, plus `vitest` and `@auth/drizzle-adapter`. `git init`.
- [ ] **Step 2: Write failing test** `tests/db/schema.test.ts` → `inserts a bill with default triage`: insert one bill and one `triage` row with only `billId`, then assert `status === 'New'` and `notes === ''`.
- [ ] **Step 3:** Run `npx vitest run tests/db`. Expected: FAIL (schema missing).
- [ ] **Step 4:** Write the schema, run `npx drizzle-kit generate`, and write `createTestDb` (PGlite + `migrate` from `drizzle-orm/pglite/migrator`).
- [ ] **Step 5:** Run `npx vitest run tests/db`. Expected: PASS.
- [ ] **Step 6:** Write `src/db/seed.ts`, which inserts the spec's starting keyword list as `include` terms, `election of directors` and `elect to receive` as `exclude`, and `Elections` as `subject`. It also inserts an admin user taken from the `SEED_ADMIN_EMAIL` env var. Add `"db:seed": "tsx src/db/seed.ts"`.
- [ ] **Step 7:** Commit `chore: scaffold app, schema, test db`.

### Task 2: Normalize Open States bills

**Files:**
- Create: `src/lib/openstates/types.ts`, `src/lib/openstates/normalize.ts`, `src/lib/openstates/jurisdictions.ts`
- Test: `tests/openstates/normalize.test.ts`, `tests/fixtures/bill-full.json`, `tests/fixtures/bill-sparse.json`

**Interfaces:**
- Produces:
  - `type OSBill`: the raw shape (fields `id, session, jurisdiction{name}, identifier, title, subject[], created_at, updated_at, openstates_url, first_action_date, latest_action_date, latest_action_description, abstracts[{abstract}], sponsorships[{name, primary}], sources[{url}], versions[{links[{url, media_type}]}], actions[{description, date, related_entities?}]`).
  - `type NormalizedBill = { id, jurisdiction, session, identifier, title, abstract: string|null, subjects: string[], sponsors: {name:string, primary:boolean}[], introducedDate: string /*YYYY-MM-DD*/, latestAction: string|null, latestActionDate: string|null, committee: string|null, openstatesUrl, stateUrl: string|null, textUrl: string|null }`
  - `normalizeBill(raw: OSBill): NormalizedBill`
  - `JURISDICTIONS: readonly string[]`: the 50 state names + `"District of Columbia"`, 51 entries.

- [ ] **Step 1: Write failing tests:**
  - `normalizes full bill`: the fixture gives the expected `identifier`, and `abstract` is the first abstract. `sponsors` keep their `primary` flags. `introducedDate === first_action_date`. `stateUrl` is the first source url. `textUrl` is the latest version's first link. `committee` comes from the most recent action whose description matches `/refer/i`: its related committee entity name, or failing that, the text after "to " in the description.
  - `handles sparse bill`: with no abstracts, sponsorships, sources or versions and `first_action_date: ""`, the result has `abstract null`, `sponsors []`, `stateUrl null`, `textUrl null`, `committee null`, and `introducedDate` equal to `created_at.slice(0,10)`.
  - `JURISDICTIONS has 51 entries including District of Columbia`.
- [ ] **Step 2:** Run `npx vitest run tests/openstates/normalize.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat: normalize open states bills`.

### Task 3: Election filter

**Files:**
- Create: `src/lib/filter/match.ts`
- Test: `tests/filter/match.test.ts`

**Interfaces:**
- Consumes: `NormalizedBill` (Task 2).
- Produces:
  - `type FilterTerms = { include: string[]; exclude: string[]; subjects: string[] }`
  - `matchBill(bill: Pick<NormalizedBill,'title'|'abstract'|'subjects'>, terms: FilterTerms): string[]`: returns the matched include terms plus `subject:<name>` entries, deduped, in list order. An empty array means no match.
  - `loadFilterTerms(db: DB): Promise<FilterTerms>`

Algorithm: build the haystack from `title + " " + abstract`, lowercased. Delete every exclude phrase occurrence from it first, then test each include term with a regex: escape the term, replace spaces and hyphens with `[\s-]+`, and wrap it in `(?<![a-z0-9])` … `(?:s)?(?![a-z0-9])`. Subject match is a case-insensitive equality between the bill's `subjects` and `terms.subjects`.

- [ ] **Step 1: Write failing tests** (with terms `{include:['voter','mail-in','absentee','election'], exclude:['election of directors'], subjects:['Elections']}`):
  - `matches plural` → title "Voters' rights" gives `['voter']`.
  - `whole word only` → "devoted funding" gives `[]`.
  - `hyphen and space variants` → "mail in ballots" and "mail-in ballots" both give `['mail-in']`.
  - `exclusion alone does not match` → "Election of directors for water districts" gives `[]`.
  - `exclusion plus real term matches` → "Election of directors; absentee ballot changes" gives `['absentee']`.
  - `subject match` → `subjects:['ELECTIONS']` with an unrelated title gives `['subject:Elections']`.
  - `null abstract ok`.
- [ ] **Step 2:** Run `npx vitest run tests/filter`. Expected: FAIL.
- [ ] **Step 3:** Implement `matchBill` and `loadFilterTerms`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat: election keyword filter`.

### Task 4: Open States client

**Files:**
- Create: `src/lib/openstates/client.ts`
- Test: `tests/openstates/client.test.ts`

**Interfaces:**
- Consumes: `OSBill` (Task 2).
- Produces:
  - `type Fetcher = typeof fetch`
  - `createClient(opts: { apiKey: string; fetch?: Fetcher; sleep?: (ms:number)=>Promise<void>; minIntervalMs?: number /*1000*/ })` returns `{ billsSince(jurisdiction: string, since: Date): AsyncGenerator<OSBill> }`.
  - Each request is `GET /bills?jurisdiction=<j>&created_since=<YYYY-MM-DD>&sort=updated_desc&per_page=20&page=N&include=sponsorships&include=abstracts&include=sources&include=versions&include=actions`. It pages until `page >= pagination.max_page`.
  - `class OpenStatesError extends Error { status: number }`, thrown after the final failed attempt.

- [ ] **Step 1: Write failing tests** with a fake `fetch` and a recording `sleep`:
  - `pages through all results`: with `max_page: 2`, it yields bills from both pages and makes 2 requests, both with the `X-API-KEY` header.
  - `throttles between requests`: `sleep` is called with ≥ 1000ms between consecutive requests (track elapsed time with an injected clock, or assert the sleep calls).
  - `retries 429 then succeeds`: the responses are 429 then 200, it yields results, and the backoff sleeps include 1000.
  - `throws after 3 failures`: three 503 responses throw `OpenStatesError` with `status 503`.
- [ ] **Step 2:** Run `npx vitest run tests/openstates/client.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat: open states client with throttle and retry`.

### Task 5: Ingest runner

**Files:**
- Create: `src/lib/ingest/run.ts`, `src/lib/ingest/rescan.ts`, `src/lib/mail/send.ts`
- Create: `src/app/api/cron/ingest/route.ts`
- Test: `tests/ingest/run.test.ts`, `tests/ingest/rescan.test.ts`

**Interfaces:**
- Consumes: `createClient` (Task 4), `normalizeBill`, `JURISDICTIONS` (Task 2), `matchBill`, `loadFilterTerms` (Task 3), `DB`, `createTestDb` (Task 1).
- Produces:
  - `type IngestSummary = { runId: number; succeeded: string[]; failed: {jurisdiction:string; error:string}[]; billsFound: number; newBills: number }`
  - `runIngest(deps: { db: DB; client: { billsSince(j:string, since:Date): AsyncIterable<OSBill> }; now?: () => Date; jurisdictions?: readonly string[]; backfillSince?: Date }): Promise<IngestSummary>`
  - `rescanBills(db: DB): Promise<{ removed: number; kept: number }>`. It recomputes `matchedTerms` for every stored bill. Bills that no longer match *and* still have triage `New` are deleted. Every other bill keeps its row and gets its `matchedTerms` updated.
  - `sendMail(msg: { to: string[]; subject: string; html: string; text: string }): Promise<void>` (Resend).
  - `GET /api/cron/ingest`: returns 401 unless `Authorization: Bearer ${CRON_SECRET}`. Otherwise it runs the ingest and returns the summary as JSON.

Behavior:
- Per jurisdiction, `since` is `cursor.lastSuccessAt − 2 days`. With no cursor, it's `backfillSince` (default `2026-11-01`, configurable via `BACKFILL_SINCE`). Bills inserted when there was no cursor get `backfilled=true`.
- For each matching bill, upsert into `bills`, setting `firstSeenAt` only on insert, and insert a `triage` row with `onConflictDoNothing`.
- A jurisdiction's cursor is set to the run's start time only if that jurisdiction completed. Any error goes into `failed`, and the loop moves on.
- Write `ingestRuns` at the start, and update it at the end.
- After the run, if `failed.length >= 5`, or if an error was thrown and caught at the top level, call `sendMail` to all admins with subject `Bill tracker: ingest problem`.

- [ ] **Step 1: Write failing tests** with a fake client keyed by jurisdiction:
  - `stores only matching bills`: of 3 bills, 1 matches, so 1 row in `bills`, its triage `New`, and `matchedTerms` set.
  - `marks first run as backfill`: with no cursor, `backfilled=true`. On a second run with the cursor set, a new bill has `backfilled=false`.
  - `preserves triage on re-ingest`: set triage to `Watching` with notes "call clerk", re-ingest the same bill with a changed `latest_action_description`, and confirm the triage is unchanged, `latestAction` is updated, there's still only 1 bill row, and `firstSeenAt` is unchanged.
  - `failed jurisdiction keeps old cursor`: the client throws for "Texas", Ohio succeeds, `failed[0].jurisdiction === 'Texas'`, the Texas cursor is unchanged, and the Ohio cursor equals the run start.
  - `uses 2-day overlap`: when the cursor is 2027-01-10T12:00Z, the client receives a `since` of 2027-01-08T12:00Z.
  - `alerts admins when 5 fail`: an injected `sendMail` spy is called once.
  - `rescanBills`: after removing a term, an untriaged bill that only matched on it is deleted, while a `Watching` bill that matched on it is kept.
  - `cron route rejects missing secret` → 401.
- [ ] **Step 2:** Run `npx vitest run tests/ingest`. Expected: FAIL.
- [ ] **Step 3:** Implement. Make `sendMail` injectable through deps (`deps.sendMail ?? sendMail`).
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat: daily ingest runner and cron route`.

### Task 6: Weekly digest

**Files:**
- Create: `src/lib/digest/build.ts`, `src/lib/digest/run.ts`, `src/app/api/cron/digest/route.ts`
- Test: `tests/digest/build.test.ts`, `tests/digest/run.test.ts`

**Interfaces:**
- Consumes: `DB`, `sendMail` (Task 5), schema (Task 1).
- Produces:
  - `type DigestBill = { id; jurisdiction; identifier; title; introducedDate }`
  - `buildDigest(input: { bills: DigestBill[]; lastIngestAt: Date | null; appUrl: string }): { subject: string; html: string; text: string }`
  - `runDigest(deps: { db: DB; sendMail?; now?; appUrl: string }): Promise<{ sent: boolean; billCount: number }>`. It selects bills where `firstSeenAt > last digestRuns.sentAt` (or all of them, if no digest has run yet) and `backfilled = false`. It sends to users with `digestOptIn`, then inserts a `digestRuns` row.
  - `GET /api/cron/digest`: the same `CRON_SECRET` check as Task 5.

- [ ] **Step 1: Write failing tests:**
  - `groups by state alphabetically`: Arizona appears before Texas, and each bill line has its identifier, title and the link `${appUrl}/bills/${encodeURIComponent(id)}`.
  - `caps at 25 per state`: 30 Texas bills give 25 lines plus the text `+5 more on the site` linking to `${appUrl}/?state=Texas&status=New`.
  - `empty week`: the text contains exactly `No new election bills were found this week.`
  - `footer shows Central time`: when `lastIngestAt` is 2027-01-11T12:05Z, the footer contains `Jan 11, 2027, 6:05 AM CST`.
  - `subject line`: `Election bills: 12 new this week` (or `no new bills this week` when there are none).
  - `runDigest excludes backfilled and already-digested bills, skips opted-out users, records digestRuns`.
- [ ] **Step 2:** Run `npx vitest run tests/digest`. Expected: FAIL.
- [ ] **Step 3:** Implement. Format times with `Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', dateStyle: 'medium', timeStyle: 'short', timeZoneName: 'short' })`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat: weekly digest email`.

### Task 7: Sign-in with allowlist

**Files:**
- Create: `src/auth.ts`, `src/middleware.ts`, `src/lib/auth/allowlist.ts`, `src/app/signin/page.tsx`
- Test: `tests/auth/allowlist.test.ts`

**Interfaces:**
- Consumes: `DB`, `users` table (Task 1).
- Produces:
  - `isAllowed(db: DB, email: string): Promise<boolean>`: compares the trimmed, lowercased address.
  - `auth()`, `signIn`, `signOut` from `src/auth.ts` (Auth.js v5, Resend provider, Drizzle adapter, `session.user.role` populated from `users`).
  - `requireUser(): Promise<{ email: string; name: string; role: 'admin'|'member' }>` (redirects to `/signin`), and `requireAdmin()` (returns 403 for members).
  - Middleware protects every route except `/signin`, `/api/auth/*` and `/api/cron/*`.

- [ ] **Step 1: Write failing tests:** with `Mike@Company.com` seeded, `isAllowed(db,'mike@company.com')` and `isAllowed(db,' MIKE@company.com ')` both return true, and `isAllowed(db,'other@company.com')` returns false.
- [ ] **Step 2:** Run `npx vitest run tests/auth`. Expected: FAIL.
- [ ] **Step 3:** Implement. In the `signIn` callback, return `isAllowed(...)` so unknown emails never get a link or a row. Users are always inserted lowercased (seed and Settings both go through `email.trim().toLowerCase()`).
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Manual check: run `npm run dev`, sign in with the seeded admin (link received), and try an unknown email (shows "This email isn't on the team list."). No row appears in `users`.
- [ ] **Step 6:** Commit `feat: email-link sign-in with allowlist`.

### Task 8: Bills list, detail, triage

**Files:**
- Create: `src/lib/bills/query.ts`, `src/lib/triage/update.ts`, `src/app/page.tsx`, `src/app/bills/[id]/page.tsx`, `src/app/bills/[id]/TriageForm.tsx`, `src/app/actions.ts`
- Test: `tests/bills/query.test.ts`, `tests/triage/update.test.ts`

**Interfaces:**
- Consumes: `DB`, schema, `requireUser` (Task 7).
- Produces:
  - `type BillFilters = { state?: string; status?: TriageStatus | 'open' | 'all'; introducedFrom?: string; introducedTo?: string; q?: string; page?: number }`. `'open'` is the default and means every status except `No action`.
  - `listBills(db: DB, f: BillFilters): Promise<{ rows: (Bill & { triage: Triage })[]; total: number; newCount: number }>`. Results are ordered `introducedDate desc, identifier asc`, 50 per page. `q` does an ILIKE over title and abstract.
  - `getBill(db: DB, id: string): Promise<{ bill; triage; history } | null>`
  - `updateTriage(db: DB, billId: string, patch: { status?: TriageStatus; hearingDate?: string|null; notes?: string }, by: string): Promise<void>`. It updates `triage` and appends a `triageHistory` row with the resulting values.
  - Server action `saveTriage(formData)` calls `requireUser()` and then `updateTriage`.

- [ ] **Step 1: Write failing tests:**
  - `default hides No action`
  - `filters by state and status`
  - `search matches abstract`
  - `newCount counts New regardless of page`
  - `updateTriage writes history with changedBy`
- [ ] **Step 2:** Run `npx vitest run tests/bills tests/triage`. Expected: FAIL.
- [ ] **Step 3:** Implement the query and update functions, then the pages. The list page puts its filters in URL search params (so digest links like `/?state=Texas&status=New` work) and shows "N new" at the top. Each row shows state, identifier, title, introduced date and status, as in the spec sketch. The detail page shows every field, the official/text links, "Matched: …", the triage form (status select, hearing date, notes), and the history list.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Manual check with seeded sample bills: filter, open a bill, change its status, and see the history line.
- [ ] **Step 6:** Commit `feat: bills list, detail and triage`.

### Task 9: Settings (admin)

**Files:**
- Create: `src/app/settings/page.tsx`, `src/app/settings/actions.ts`, `src/lib/settings/terms.ts`, `src/lib/settings/users.ts`
- Test: `tests/settings/terms.test.ts`, `tests/settings/users.test.ts`

**Interfaces:**
- Consumes: `requireAdmin` (Task 7), `rescanBills`, `runIngest`, `createClient` (Tasks 4–5), schema.
- Produces:
  - `addTerm(db, term: string, type: 'include'|'exclude'|'subject', by: string)`: trims and lowercases include and exclude terms (subjects keep their case), and ignores duplicates.
  - `removeTerm(db, id: number)`
  - `addUser(db, { email, name, role })`, `removeUser(db, email)`, `setDigestOptIn(db, email, on: boolean)`. `removeUser` refuses to remove the last admin.
  - The page has sections for Keywords / Exclusions / Subjects (list, add, remove), Re-scan stored bills, Team (list, add, remove, role, digest toggle), and Recent ingest runs (last 20, with failed jurisdictions and errors), plus an "Ingest now" button that runs `runIngest` inline via a server action. Each member can also toggle their own digest setting from a small control in the header.

- [ ] **Step 1: Write failing tests:**
  - `addTerm lowercases and dedupes`
  - `removeUser refuses last admin`
  - `addUser stores lowercased email`
- [ ] **Step 2:** Run `npx vitest run tests/settings`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Manual check: as a member, `/settings` returns 403. As an admin, add a term, re-scan, and run "Ingest now" against a real `OPENSTATES_API_KEY` limited to one state (`INGEST_JURISDICTIONS=Ohio` env override, read in the route/action).
- [ ] **Step 6:** Commit `feat: admin settings`.

### Task 10: Deploy

**Files:**
- Create: `vercel.json`, `README.md`

- [ ] **Step 1:** Write `vercel.json` with crons `{"path":"/api/cron/ingest","schedule":"0 12 * * *"}` and `{"path":"/api/cron/digest","schedule":"0 13 * * 1"}`. Set the ingest route's `maxDuration = 800` (with 1 req/s across 51 jurisdictions, the backfill can take many minutes). If the backfill exceeds the limit, split it: run the route with `?jurisdictions=` batches from the admin page.
- [ ] **Step 2:** Create the Vercel project and the Neon database (Marketplace). Set every env var from Global Constraints. Run `drizzle-kit migrate` and `db:seed` with `SEED_ADMIN_EMAIL` set to Mike's email.
- [ ] **Step 3:** Mike provides `OPENSTATES_API_KEY` (from his openstates.org profile) and a Resend key with a verified sender domain.
- [ ] **Step 4:** Deploy. Trigger the ingest once via "Ingest now" (or curl with the secret). Confirm in Recent ingest runs that 51 jurisdictions succeeded, then spot-check 3 bills against their state sites.
- [ ] **Step 5:** Write the README: env vars, how to add users and terms, and what to do when a state fails.
- [ ] **Step 6:** Commit `chore: deploy config and readme`.
