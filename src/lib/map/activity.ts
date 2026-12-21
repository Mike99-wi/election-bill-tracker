import { and, count, eq, gte, lte } from "drizzle-orm";
import { bills, meetings, meetingSources, newsItems } from "@/db/schema";
import type { DB } from "@/db/types";
import { newThisWeekCond } from "@/lib/bills/query";
import { NEW_DAYS } from "@/lib/news/query";

/** How far ahead a meeting counts as "coming up" on the map. */
export const MEETING_DAYS = 14;

export type StateActivity = { meetings: number; bills: number; news: number };

const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/**
 * Per state: meetings in the next two weeks, bills new to the site this week (as on the Bills
 * page's "new" filter), and news stories found this week.
 */
export async function stateActivity(db: DB, now: Date = new Date()): Promise<Map<string, StateActivity>> {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(now);
  const [m, b, n] = await Promise.all([
    db
      .select({ state: meetingSources.state, n: count() })
      .from(meetings)
      .innerJoin(meetingSources, eq(meetings.sourceId, meetingSources.id))
      .where(and(eq(meetings.entryType, "meeting"), gte(meetings.date, today), lte(meetings.date, addDays(today, MEETING_DAYS))))
      .groupBy(meetingSources.state),
    db.select({ state: bills.jurisdiction, n: count() }).from(bills).where(newThisWeekCond(now)).groupBy(bills.jurisdiction),
    db
      .select({ state: newsItems.state, n: count() })
      .from(newsItems)
      .where(and(eq(newsItems.hidden, false), gte(newsItems.firstSeenAt, new Date(now.getTime() - NEW_DAYS * 86_400_000))))
      .groupBy(newsItems.state),
  ]);
  const out = new Map<string, StateActivity>();
  const get = (s: string) => out.get(s) ?? (out.set(s, { meetings: 0, bills: 0, news: 0 }), out.get(s)!);
  for (const r of m) get(r.state).meetings = r.n;
  for (const r of b) get(r.state).bills = r.n;
  for (const r of n) get(r.state).news = r.n;
  return out;
}
