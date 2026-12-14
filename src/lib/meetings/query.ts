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
  return dropDuplicateBoardMeetings(rows.map((r) => ({ ...r.meeting, source: r.source })));
}

/** "Lancaster County Board of Elections" and "Lancaster County Commissioners" -> "lancaster county". */
const countyKey = (s: { state: string; name: string }) =>
  `${s.state}|${(s.name.match(/^(.*?\bCounty)\b/i)?.[1] ?? s.name).toLowerCase()}`;
const BOARD_OF_ELECTIONS = /\b(board of elections?|election board|elections board|election commission|BOE|BOER)\b/i;

/**
 * Several counties list their board of elections' meeting on both the board's own page and the commissioners'
 * calendar. Keep the board's own entry and drop the copy from the commissioners' page.
 */
export function dropDuplicateBoardMeetings<T extends { date: string; title: string; source: { state: string; name: string; kind: string } }>(rows: T[]): T[] {
  const boardDays = new Set(rows.filter((r) => r.source.kind === "election").map((r) => `${countyKey(r.source)}|${r.date}`));
  return rows.filter(
    (r) => r.source.kind === "election" || !BOARD_OF_ELECTIONS.test(r.title) || !boardDays.has(`${countyKey(r.source)}|${r.date}`),
  );
}

export async function listMeetingStates(db: DB): Promise<string[]> {
  const rows = await db.selectDistinct({ s: meetingSources.state }).from(meetingSources).where(ne(meetingSources.state, "Federal")).orderBy(asc(meetingSources.state));
  return rows.map((r) => r.s);
}
