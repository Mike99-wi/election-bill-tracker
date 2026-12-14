import { and, asc, eq, gte, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { meetingSources, meetings } from "@/db/schema";
import type { DB } from "@/db/types";
import type { MeetingExtractor, EntryType, ExtractedMeeting } from "./firecrawl";
import { loadFilterTerms } from "@/lib/filter/match";
import { electionTest } from "@/lib/filter/election";

const DAY = 86_400_000;
/** A source is due again ~6.5 days after its last check, so daily runs give weekly checks. */
const RECHECK_AFTER_MS = 6.5 * DAY;
const KEEP_PAST_DAYS = 30;
/** Placeholder older checks saved when a county board's agenda wasn't visible; it isn't evidence of election items. */
const LEGACY_PLACEHOLDER = /agenda not shown;? check for election items\.?/i;
/** Calendar entries that aren't meetings: notes, reminders, closures, holidays and election days themselves. */
const NOT_KEPT =
  /\b(notes?|reminder|office (?:closed|hours)|closed|closure|holiday|observed|polls? (?:open|close)|election day)\b|^\s*(?:(?:general|primary|municipal|special|presidential)\s+)+(?:election|primary)\s*$/i;
const MEETING_WORDS = /\b(meeting|hearing|canvass|recount|session|board|commission|certif\w*|computation|adjudication)\b/i;
const TRAINING_WORDS = /\b(training|class|workshop|webinar)\b/i;
const DEADLINE_WORDS = /\b(deadline|last day|due|must be (?:received|postmarked|filed))\b/i;

/** What a calendar entry is, from Firecrawl's answer or its title; null for entries the site doesn't keep. */
/** The Public Meeting Calendar keeps only public meetings; trainings, deadlines and notes are left out. */
export function entryTypeOf(title: string, given?: EntryType): EntryType | null {
  if (given && given !== "meeting") return null;
  if (MEETING_WORDS.test(title)) return "meeting";
  if (TRAINING_WORDS.test(title) || DEADLINE_WORDS.test(title) || NOT_KEPT.test(title)) return null;
  return "meeting";
}

const DEFAULT_BUDGET_MS = Number(process.env.MEETINGS_BUDGET_MS) || 220_000;

export type MeetingsSummary = {
  checked: number;
  found: number;
  failed: { name: string; error: string }[];
  /** Due sources not reached this run because time ran out; they go first next run. */
  remaining: number;
  /** Pages whose main source failed and whose backup was read instead. */
  usedBackup: string[];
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

  // County boards ("general") meet about everything; keep their meetings only when the title or agenda
  // items are about elections. Election boards' meetings are all kept.
  // County boards meet about everything: only a real elections item (a canvass, polling places, ballots...) keeps a meeting.
  const isElection = electionTest((await loadFilterTerms(db)).include, { strict: true });
  const generalIds = new Set(
    (await db.select({ id: meetingSources.id }).from(meetingSources).where(eq(meetingSources.kind, "general"))).map((r) => r.id),
  );
  const keep = (sourceId: number, m: { title: string; electionItems: string | null; entryType?: EntryType }) =>
    entryTypeOf(m.title, m.entryType) !== null && (!generalIds.has(sourceId) || isElection(m.title, m.electionItems?.replace(LEGACY_PLACEHOLDER, "")));
  const saved = await db.select({ id: meetings.id, sourceId: meetings.sourceId, title: meetings.title, electionItems: meetings.electionItems }).from(meetings);
  const stale = saved.filter((r) => !keep(r.sourceId, r));
  if (stale.length) await db.delete(meetings).where(inArray(meetings.id, stale.map((r) => r.id)));

  const summary: MeetingsSummary = { checked: 0, found: 0, failed: [], remaining: 0, usedBackup: [] };
  for (let i = 0; i < due.length; i++) {
    if (now().getTime() - startedAt.getTime() >= budgetMs) {
      summary.remaining = due.length - i;
      break;
    }
    const source = due[i];
    try {
      const today = now();
      const cutoff = new Date(today.getTime() - KEEP_PAST_DAYS * DAY).toISOString().slice(0, 10);
      let raw: ExtractedMeeting[];
      let mainError: string | null = null;
      // Backups are only for real outages: they're used when the main source also failed at its previous check.
      const failedLastTime = Boolean(source.lastError);
      try {
        raw = await extract({ ...source, fallback: failedLastTime }, today);
      } catch (e) {
        if (!source.backupUrl || !failedLastTime) throw e;
        mainError = (e as Error).message;
        try {
          raw = await extract({ ...source, url: source.backupUrl, fallback: false }, today);
        } catch (e2) {
          throw new Error(`Main source failed: ${mainError} Backup also failed: ${(e2 as Error).message}`);
        }
      }
      const found = raw.filter((m) => m.date >= cutoff && keep(source.id, m));
      if (mainError) {
        // Backup in use: add only meetings on days the board has nothing listed yet, and never change or remove
        // what the main source published. The main source takes over again once it works.
        const have = new Set(
          (await db.select({ date: meetings.date }).from(meetings).where(eq(meetings.sourceId, source.id))).map((r) => r.date),
        );
        let added = 0;
        for (const m of found) {
          if (have.has(m.date)) continue;
          have.add(m.date);
          await db
            .insert(meetings)
            .values({
              sourceId: source.id, title: m.title, date: m.date, time: m.time, location: m.location, agendaUrl: m.agendaUrl,
              detailUrl: m.detailUrl ?? source.backupUrl, electionItems: m.electionItems,
              entryType: entryTypeOf(m.title, m.entryType) ?? "meeting", via: "backup", firstSeenAt: now(), updatedAt: now(),
            })
            .onConflictDoNothing();
          added++;
        }
        // Back on the normal weekly schedule; the main source is tried first again next time.
        await db
          .update(meetingSources)
          .set({ lastCheckedAt: now(), lastError: `Main source failed twice in a row, so the backup was used: ${mainError}`, lastVia: "backup", lastFound: added })
          .where(eq(meetingSources.id, source.id));
        summary.checked++;
        summary.found += added;
        summary.usedBackup.push(source.name);
        continue;
      }
      for (const m of found) {
        const fields = {
          time: m.time,
          location: m.location,
          agendaUrl: m.agendaUrl,
          detailUrl: m.detailUrl,
          electionItems: m.electionItems,
          entryType: entryTypeOf(m.title, m.entryType) ?? "meeting",
          via: "main",
          updatedAt: now(),
        };
        await db
          .insert(meetings)
          .values({ sourceId: source.id, title: m.title, date: m.date, ...fields, firstSeenAt: now() })
          .onConflictDoUpdate({ target: [meetings.sourceId, meetings.date, meetings.title], set: fields });
      }
      // Upcoming entries the page no longer shows were cancelled, moved or never real: take them off.
      const todayDay = today.toISOString().slice(0, 10);
      const current = new Set(found.map((m) => `${m.date}|${m.title}`));
      const upcoming = await db
        .select({ id: meetings.id, date: meetings.date, title: meetings.title })
        .from(meetings)
        .where(and(eq(meetings.sourceId, source.id), gte(meetings.date, todayDay)));
      const gone = upcoming.filter((r) => !current.has(`${r.date}|${r.title}`)).map((r) => r.id);
      if (gone.length) await db.delete(meetings).where(inArray(meetings.id, gone));
      await db
        .update(meetingSources)
        .set({ lastCheckedAt: now(), lastError: null, lastFound: found.length, lastVia: "main" })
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
