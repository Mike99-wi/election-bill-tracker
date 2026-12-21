/**
 * Runs before every build: applies database migrations and adds the starting keyword lists
 * if the database is new. Skipped (with a note) when DATABASE_URL isn't set yet.
 */
import path from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { getDb } from "./client";
import { sql } from "drizzle-orm";
import { rescanBills } from "../lib/ingest/rescan";
import { seedIfEmpty, seedMeetingSourcesIfEmpty, seedNoticeSourcesIfEmpty, seedBillPagesIfEmpty, seedNewsFeedsIfEmpty, seedNewsOutletsIfEmpty, seedPriorityTerms } from "./seed";
import { runNewsCheck, NEWS_SPACING_MS, recheckStoredNews } from "../lib/news/run";
import { readFeed } from "../lib/news/fetchers";

async function main() {
  if (!process.env.DATABASE_URL) {
    console.log("DATABASE_URL not set; skipping database setup.");
    return;
  }
  const db = getDb();
  await migrate(db as never, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  const terms = await seedIfEmpty(db);
  const sources = await seedMeetingSourcesIfEmpty(db);
  const noticePages = await seedNoticeSourcesIfEmpty(db);
  const billPagesAdded = await seedBillPagesIfEmpty(db);
  await seedNewsOutletsIfEmpty(db);
  const newsSeeded = await seedNewsFeedsIfEmpty(db);
  if (newsSeeded) {
    // First fill of Local News, so the page isn't empty until the first daily check.
    const r = await runNewsCheck({ db, read: (feed) => readFeed(feed), spacingMs: NEWS_SPACING_MS, budgetMs: 180_000 });
    console.log(`Local News: ${r.checked} feeds read, ${r.added} stories added, ${r.failed.length} failed.`);
    for (const f of r.failed) console.log(`  ${f.feed}: ${f.error}`);
  }
  // One-time: current search wording, reputable outlets only, posts only as article finders, and a refill.
  const newsTask = "news-2026-12-21-reputable-outlets";
  const newsDone = await db.execute(sql`select 1 from maintenance_tasks where name = ${newsTask}`);
  if (newsSeeded) {
    await db.execute(sql`insert into maintenance_tasks (name) values (${newsTask}) on conflict do nothing`);
  } else if (!(newsDone as unknown as { rows: unknown[] }).rows.length) {
    const removed = await recheckStoredNews(db);
    // Bluesky search needs a login that isn't set up; paused so the daily check doesn't report it failing.
    if (!process.env.BLUESKY_HANDLE) await db.execute(sql`update news_feeds set active = false where kind = 'bluesky'`);
    const r = await runNewsCheck({ db, read: (feed) => readFeed(feed), spacingMs: NEWS_SPACING_MS, budgetMs: 200_000 });
    await db.execute(sql`insert into maintenance_tasks (name) values (${newsTask}) on conflict do nothing`);
    console.log(`Local News re-check: ${removed} stored stories removed (other states, other outlets, or posts); ${r.checked} feeds read, ${r.added} added, ${r.failed.length} failed, ${r.skipped} left for later.`);
    for (const f of r.failed) console.log(`  ${f.feed}: ${f.error}`);
  }
  // One-time: the starting priority topics (national popular vote, ranked choice voting).
  const prioTask = "priority-terms-2026-12-21";
  const prioDone = await db.execute(sql`select 1 from maintenance_tasks where name = ${prioTask}`);
  if (!(prioDone as unknown as { rows: unknown[] }).rows.length) {
    await seedPriorityTerms(db);
    await db.execute(sql`insert into maintenance_tasks (name) values (${prioTask}) on conflict do nothing`);
    console.log("Priority topics added.");
  }
  // One-time: re-apply the bill matching rules of 2026-12-14 (broad words in titles only) to stored bills.
  const task = "rescan-2026-12-14-title-only";
  const done = await db.execute(sql`select 1 from maintenance_tasks where name = ${task}`);
  if (!(done as unknown as { rows: unknown[] }).rows.length) {
    const r = await rescanBills(db);
    await db.execute(sql`insert into maintenance_tasks (name) values (${task}) on conflict do nothing`);
    console.log(`Re-scanned stored bills: ${r.kept} kept, ${r.removed} hidden.`);
  }
  console.log(`Database ready.${terms ? " Starting keyword lists added." : ""}${sources ? " Starting meeting pages added." : ""}${noticePages ? " Starting notice pages added." : ""}${billPagesAdded ? " Starting legislature pages added." : ""}`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error("Database setup failed:", e);
    process.exit(1);
  },
);
