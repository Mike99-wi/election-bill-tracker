import { and, asc, desc, eq, gte, lt, lte, ne, type SQL } from "drizzle-orm";
import { meetingSources, meetings } from "@/db/schema";
import type { DB } from "@/db/types";

export type MeetingFilters = { today: string; state?: string; past?: boolean; until?: string; /** Leave out federal bodies (they have their own page). */ excludeState?: string };

/** Upcoming meetings (soonest first), or with past=true the last 30 days (most recent first). */
export async function listMeetings(db: DB, f: MeetingFilters) {
  const conds: SQL[] = [f.past ? lt(meetings.date, f.today) : gte(meetings.date, f.today)];
  if (f.state) conds.push(eq(meetingSources.state, f.state));
  if (f.excludeState) conds.push(ne(meetingSources.state, f.excludeState));
  if (f.until) conds.push(lte(meetings.date, f.until));
  const rows = await db
    .select({ meeting: meetings, source: meetingSources })
    .from(meetings)
    .innerJoin(meetingSources, eq(meetingSources.id, meetings.sourceId))
    .where(and(...conds))
    .orderBy(f.past ? desc(meetings.date) : asc(meetings.date), asc(meetingSources.state), asc(meetings.time));
  return rows.map((r) => ({ ...r.meeting, source: r.source }));
}

export async function listMeetingStates(db: DB): Promise<string[]> {
  const rows = await db.selectDistinct({ s: meetingSources.state }).from(meetingSources).where(ne(meetingSources.state, "Federal")).orderBy(asc(meetingSources.state));
  return rows.map((r) => r.s);
}
