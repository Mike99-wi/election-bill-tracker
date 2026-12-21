import { count } from "drizzle-orm";
import { filterTerms } from "./schema";
import type { DB } from "./types";

export const STARTING_INCLUDE_TERMS = [
  "election", "voter", "ballot", "absentee", "mail-in", "vote by mail", "voting by mail",
  "early voting", "voting rights", "polling place", "poll worker", "canvass", "recount",
  "certification of results", "election official", "voter registration", "voter id",
  "redistricting", "campaign finance", "primary election", "runoff election", "ranked choice",
  "voting machine", "voting system", "tabulator",
];
/** Phrases removed before matching, so tax/benefit/corporate uses of "election" don't count. */
export const STARTING_EXCLUDE_TERMS = [
  "election of directors", "elect to receive", "election to receive", "election to participate",
  "make an election", "makes an election", "made an election", "irrevocable election", "tax election",
];
export const STARTING_SUBJECTS = ["Elections"];

/** Adds the starting keyword lists only if there are no terms yet, so edits made in Settings stick. */
/** Topics Mike asked to see first (Dec 2026). */
export const STARTING_PRIORITY_TERMS = ["national popular vote", "popular vote compact", "ranked choice", "instant runoff"];

/** Adds the starting priority topics once, for a database seeded before the list existed. */
export async function seedPriorityTerms(db: DB) {
  await db
    .insert(filterTerms)
    .values(STARTING_PRIORITY_TERMS.map((term) => ({ term, type: "priority" as const, addedBy: "seed" })))
    .onConflictDoNothing();
}

export async function seedIfEmpty(db: DB): Promise<boolean> {
  const [{ n }] = await db.select({ n: count() }).from(filterTerms);
  if (n > 0) return false;
  await db.insert(filterTerms).values([
    ...STARTING_INCLUDE_TERMS.map((term) => ({ term, type: "include" as const, addedBy: "seed" })),
    ...STARTING_EXCLUDE_TERMS.map((term) => ({ term, type: "exclude" as const, addedBy: "seed" })),
    ...STARTING_SUBJECTS.map((term) => ({ term, type: "subject" as const, addedBy: "seed" })),
    ...STARTING_PRIORITY_TERMS.map((term) => ({ term, type: "priority" as const, addedBy: "seed" })),
  ]);
  return true;
}

import { meetingSources } from "./schema";
import { STARTING_SOURCES } from "@/lib/meetings/sources";

/** Adds the starting meeting pages only if none exist yet, so edits made in Settings stick. */
export async function seedMeetingSourcesIfEmpty(db: DB): Promise<boolean> {
  const [{ n }] = await db.select({ n: count() }).from(meetingSources);
  if (n > 0) return false;
  await db.insert(meetingSources).values(STARTING_SOURCES);
  return true;
}

import { noticeSources } from "./schema";
import { STARTING_NOTICE_SOURCES } from "@/lib/notices/sources";

/** Adds the starting notice pages only if none exist yet, so edits made in Settings stick. */
export async function seedNoticeSourcesIfEmpty(db: DB): Promise<boolean> {
  const [{ n }] = await db.select({ n: count() }).from(noticeSources);
  if (n > 0) return false;
  await db.insert(noticeSources).values(STARTING_NOTICE_SOURCES);
  return true;
}

import { billPages } from "./schema";
import { STARTING_BILL_PAGES } from "@/lib/backup/pages";

/** Adds the starting legislature pages for the bill backup only if none exist yet. */
export async function seedBillPagesIfEmpty(db: DB): Promise<boolean> {
  const [{ n }] = await db.select({ n: count() }).from(billPages);
  if (n > 0) return false;
  await db.insert(billPages).values(STARTING_BILL_PAGES);
  return true;
}

import { newsFeeds } from "./schema";
import { startingNewsFeeds } from "@/lib/news/sources";

/** Adds the starting Local News feeds only if none exist yet, so edits made in Settings stick. */
export async function seedNewsFeedsIfEmpty(db: DB): Promise<boolean> {
  const [{ n }] = await db.select({ n: count() }).from(newsFeeds);
  if (n > 0) return false;
  await db.insert(newsFeeds).values(startingNewsFeeds());
  return true;
}

import { newsOutlets } from "./schema";
import { STARTING_OUTLETS } from "@/lib/news/outlets";

/** Adds the starting list of reputable outlets only if none exist yet, so edits in Settings stick. */
export async function seedNewsOutletsIfEmpty(db: DB): Promise<boolean> {
  const [{ n }] = await db.select({ n: count() }).from(newsOutlets);
  if (n > 0) return false;
  await db.insert(newsOutlets).values(STARTING_OUTLETS).onConflictDoNothing();
  return true;
}
