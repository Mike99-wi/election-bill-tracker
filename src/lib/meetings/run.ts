import { and, asc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { meetingSources, meetings } from "@/db/schema";
import type { DB } from "@/db/types";
import type { MeetingExtractor } from "./firecrawl";

const DAY = 86_400_000;
/** A source is due again ~6.5 days after its last check, so daily runs give weekly checks. */
const RECHECK_AFTER_MS = 6.5 * DAY;
const KEEP_PAST_DAYS = 30;
const DEFAULT_BUDGET_MS = Number(process.env.MEETINGS_BUDGET_MS) || 220_000;

export type MeetingsSummary = {
  checked: number;
  found: number;
  failed: { name: string; error: string }[];
  /** Due sources not reached this run because time ran out; they go first next run. */
  remaining: number;
};

export async function runMeetingsCheck(deps: {
  db: DB;
  extract: MeetingExtractor;
  now?: () => Date;
  budgetMs?: number;
  /** Check every active source now, regardless of when it was last checked. */
  force?: boolean;
  sourceIds?: number[];
}): Promise<MeetingsSummary> {
  const { db, extract } = deps;
  const now = deps.now ?? (() => new Date());
  const budgetMs = deps.budgetMs ?? DEFAULT_BUDGET_MS;
  const startedAt = now();
  const dueBefore = new Date(startedAt.getTime() - RECHECK_AFTER_MS);

  const due = await db
    .select()
    .from(meetingSources)
    .where(
      and(
        eq(meetingSources.active, true),
        deps.force ? undefined : or(isNull(meetingSources.lastCheckedAt), lt(meetingSources.lastCheckedAt, dueBefore)),
        deps.sourceIds?.length ? inArray(meetingSources.id, deps.sourceIds) : undefined,
      ),
    )
    .orderBy(sql`${meetingSources.lastCheckedAt} asc nulls first`, asc(meetingSources.id));

  const summary: MeetingsSummary = { checked: 0, found: 0, failed: [], remaining: 0 };
  for (let i = 0; i < due.length; i++) {
    if (now().getTime() - startedAt.getTime() >= budgetMs) {
      summary.remaining = due.length - i;
      break;
    }
    const source = due[i];
    try {
      const today = now();
      const cutoff = new Date(today.getTime() - KEEP_PAST_DAYS * DAY).toISOString().slice(0, 10);
      const found = (await extract(source, today)).filter((m) => m.date >= cutoff);
      for (const m of found) {
        const fields = {
          time: m.time,
          location: m.location,
          agendaUrl: m.agendaUrl,
          detailUrl: m.detailUrl,
          electionItems: m.electionItems,
          updatedAt: now(),
        };
        await db
          .insert(meetings)
          .values({ sourceId: source.id, title: m.title, date: m.date, ...fields, firstSeenAt: now() })
          .onConflictDoUpdate({ target: [meetings.sourceId, meetings.date, meetings.title], set: fields });
      }
      await db
        .update(meetingSources)
        .set({ lastCheckedAt: now(), lastError: null, lastFound: found.length })
        .where(eq(meetingSources.id, source.id));
      summary.checked++;
      summary.found += found.length;
    } catch (e) {
      const error = (e as Error).message;
      summary.failed.push({ name: source.name, error });
      await db.update(meetingSources).set({ lastError: error }).where(eq(meetingSources.id, source.id));
    }
  }
  return summary;
}
