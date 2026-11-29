# Election Bill Tracker — Design

Date: 2026-11-28
Owner: Mike Hoffman
Status: Ready for approval

## Intent

An internal website for Mike's company that catches election-related bills in all 50 state legislatures as soon as they are introduced. The company decides bill by bill whether to act: testify at a committee hearing, or send a letter. The tool exists so nothing relevant slips by unnoticed and the team has as much lead time as possible.

## Goals

- Detect newly introduced election-related bills in all 50 states (DC optional) every day.
- Show each bill with: state, bill number, title, summary/abstract, primary sponsor(s), date introduced, committee referral if known, current status, and links to the official bill page and text.
- Let the team triage each bill: a status (New → Watching / Letter / Testify / No action) and free-text notes, with who changed it and when.
- Send a weekly digest email of newly found bills so nobody has to remember to check the site.
- Make the keyword/subject filter editable by the team without a code change.

## Non-goals (for v1)

- Hearing dates and testimony deadlines. The team finds these manually; there is a manual "hearing date" field on each bill instead.
- Scraping state legislature websites directly.
- Bill text analysis, AI summaries, or vote tracking.
- Federal (Congress) bills.
- Public access. Only the company team uses it.

## Anti-goals (failure even if it "works")

- **Missing relevant bills silently.** A bill that never shows up is worse than a few false positives. Filtering leans inclusive, and the team can dismiss noise with "No action."
- **Burying the team in noise** so they stop reading it. The digest only shows bills that are new since the last digest. Dismissed bills stay out of the default view.
- **Exposing internal triage notes** (which bills the company plans to testify on) to anyone outside the company.

## Constraints

- Data comes from the Open States API v3 (free, requires an API key; data is public domain). The rate limits on the free key must be checked before building; the daily job must stay inside them.
- Open States can lag the official state sites by up to about a day. That's acceptable for v1.
- Hosting is on Vercel, which is already connected to Mike's account.
- Keep running costs near zero (free or hobby tiers where possible).
- Users: 10–15 people at most.

## Approaches considered

1. **Open States API + small web app on Vercel. CHOSEN.** Free and public domain, with all 50 states behind one API. It lags slightly and its subject tags are inconsistent across states, so keyword matching does most of the work.
2. **LegiScan API + the same app.** Faster change detection and better full-text search. The free tier is under personal-use terms, though, so company use likely means a paid plan. Rejected for v1. The data layer is kept behind one module so it can be swapped in later.
3. **Google Sheet + daily email, no site.** The fastest option, but no sign-in, weak triage workflow, and no room to grow. Rejected.

## Design

### Architecture

- **App:** Next.js on Vercel (UI and API routes in one project).
- **Database:** Postgres (Neon via Vercel Marketplace).
- **Scheduled job:** a daily ingest at about 6:00 AM Central, running on Vercel's scheduler.
- **Email:** a transactional email provider (e.g. Resend) for the digest.
- **Auth:** email sign-in links (no passwords), limited to an allowlist of team emails that admins manage on the Settings page. Can switch to company Google/Microsoft sign-in later.

### Data flow (daily ingest)

1. For each state, ask Open States for bills created or updated since the last successful run (with a small overlap window so nothing falls in a gap).
2. For each bill, check it against the election filter (below).
3. Upsert matching bills into `bills`, keyed by Open States bill ID. Insert new ones with triage status `New`. For existing ones, refresh status, latest action, and committee.
4. Record the run in `ingest_runs` (start, end, states succeeded/failed, bills found, errors). If a state fails, retry it on the next run; one failure must not stop the other states.
5. The ingest itself runs daily; the digest is a separate weekly job (below).

### Backfill

On first run, load every bill from each state's current or upcoming session that matches the filter. That includes prefiled bills for the 2027 sessions. They come in as `New` but are excluded from the first digest, so the team isn't sent hundreds of bills in one email.

### Election filter

- **Keywords:** case-insensitive, whole-word matching against the title, abstract and subjects. The starting list includes election, elections, voter, voters, voting, ballot, ballots, absentee, mail-in, early voting, polling place, poll worker, canvass, recount, certification of results, election official, county clerk (elections), secretary of state (elections), voter registration, voter ID, redistricting, apportionment, campaign finance, primary election, runoff, ranked choice, voting machine, voting system, tabulator.
- **Subject tags:** a bill also matches if its Open States subjects include an election-type subject.
- **Exclusions list:** phrases that cause false positives (e.g. "election of directors," "elect to receive").
- Both lists are editable on a Settings page. Changes apply to future ingests. A "re-scan" button reapplies them to bills already stored.
- Each bill stores which keyword or subject matched, so the team can see why it showed up.

### Data model

- `bills`: id (Open States ID), state, session, identifier (e.g. HB 123), title, abstract, sponsors (json), introduced_date, latest_action, latest_action_date, committee, openstates_url, state_url, text_url, matched_terms, first_seen_at, updated_at.
- `triage`: bill_id, status (New/Watching/Letter/Testify/No action), hearing_date (manual), notes, updated_by, updated_at.
- `triage_history`: append-only log of status/notes changes.
- `filter_terms`: term, type (include/exclude/subject), added_by.
- `ingest_runs`: as above.
- `users`: email, name, role (admin/member), digest opt-in.

### Pages

- **Bills (home):** table, newest first. Filters: state, date introduced, triage status, and free-text search over title and abstract. Bills marked "No action" are hidden by default. A count of `New` items is shown at the top.

  ```
  [State ▾] [Status: open ▾] [Introduced: last 30 days ▾] [search…]
  ● TX  HB 1442  Relating to mail ballot ID requirements   Jan 6  New
  ● AZ  SB 1031  Early ballot drop boxes                    Jan 5  Watching
  ```

- **Bill detail:** all fields, links to official page and text, triage status picker, hearing date, notes, change history.
- **Settings (admin):** keyword/exclusion/subject lists, users and digest recipients, recent ingest runs with any errors.

### Digest email

Sent weekly, Monday at about 7 AM Central, to every user who hasn't opted out. It covers bills first seen since the last digest. If there are none, it says so in one line. The bills are grouped by state, each showing the bill number, title and a link to its detail page. If one state has more than 25 new bills, the email shows the first 25 and links to the rest on the site. The email footer says when the last successful ingest ran.

### Operational

- If an ingest run fails, or more than N states fail, admins get an alert email.
- The API key and other secrets are stored as Vercel environment variables.
- An "ingest now" button for admins.

## Decided by Mike

- Topic: election-related bills only.
- Internal company use only.
- Purpose: decide whether to testify at hearings or send letters.
- v1 scope: bill introductions. Hearing dates are found manually.
- Approach 1 (Open States + web app on Vercel), with an email digest.
- Weekly digest.
- 10–15 users at most.

## Builder's calls (Claude's proposals, correctable)

- All 50 states, with DC included as well.
- Next.js + Neon Postgres + Resend, daily run at about 6 AM Central.
- Inclusive keyword matching with editable include/exclude lists. The starting list is above.
- Backfill current/upcoming sessions, excluded from the first digest.
- Triage statuses: New, Watching, Letter, Testify, No action.
- Sign-in by emailed link with an admin-managed allowlist.
- Digest goes to all users by default (each can opt out), Monday about 7 AM Central, with a cap of 25 bills per state.

## Left to the builder

- Exact Open States query parameters and paging. Staying within the rate limits.
- UI styling, component library, table library.
- Test strategy.
