import { and, asc, count, desc, eq, gte, ilike, lte, or, sql, type SQL } from "drizzle-orm";
import { bills } from "@/db/schema";
import type { DB } from "@/db/types";
import { loadPriorityTerms, priorityPgPattern } from "@/lib/filter/match";

export const PAGE_SIZE = 50;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export type BillFilters = {
  state?: string;
  showHidden?: boolean;
  /** Only bills the team starred. */
  favoritesOnly?: boolean;
  /** Only bills first found in the last 7 days (not first-load bills). */
  newOnly?: boolean;
  introducedFrom?: string;
  introducedTo?: string;
  /** Only bills introduced in this calendar year. */
  year?: number;
  q?: string;
  page?: number;
};

/** Parse URL search params into filters, ignoring anything invalid. */
/**
 * First day of the current two-year legislative cycle: Nov 1 before the odd year (prefiling starts then).
 * Dec 2026 through Oct 2028 -> 2026-11-01.
 */
export function currentSessionStart(now: Date = new Date()): string {
  const y = now.getUTCFullYear();
  const odd = y % 2 === 1 ? y : now.getUTCMonth() >= 10 ? y + 1 : y - 1;
  return `${odd - 1}-11-01`;
}

export function filtersFromParams(p: Record<string, string | string[] | undefined>): BillFilters {
  const one = (k: string) => (Array.isArray(p[k]) ? p[k]![0] : (p[k] as string | undefined))?.trim() || undefined;
  const date = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
  const page = Number(one("page"));
  const year = Number(one("year"));
  return {
    state: one("state"),
    showHidden: one("hidden") === "1",
    favoritesOnly: one("fav") === "1",
    newOnly: one("new") === "1",
    introducedFrom: date(one("from")),
    introducedTo: date(one("to")),
    q: one("q"),
    page: Number.isInteger(page) && page > 0 ? page : 1,
    year: Number.isInteger(year) && year >= 1900 && year <= 2200 ? year : undefined,
  };
}

export const newThisWeekCond = (now: Date) =>
  and(eq(bills.hidden, false), eq(bills.backfilled, false), gte(bills.firstSeenAt, new Date(now.getTime() - WEEK_MS)))!;

export async function listBills(db: DB, f: BillFilters, now: Date = new Date()) {
  const conds: SQL[] = [];
  if (!f.showHidden) conds.push(eq(bills.hidden, false));
  if (f.favoritesOnly) conds.push(eq(bills.favorite, true));
  if (f.newOnly) conds.push(newThisWeekCond(now));
  if (f.state) conds.push(eq(bills.jurisdiction, f.state));
  if (f.introducedFrom) conds.push(gte(bills.introducedDate, f.introducedFrom));
  if (f.introducedTo) conds.push(lte(bills.introducedDate, f.introducedTo));
  if (f.year) conds.push(gte(bills.introducedDate, `${f.year}-01-01`), lte(bills.introducedDate, `${f.year}-12-31`));
  if (f.q) {
    const pattern = `%${f.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    conds.push(or(ilike(bills.title, pattern), ilike(bills.abstract, pattern), ilike(bills.identifier, pattern))!);
  }
  const where = conds.length ? and(...conds) : undefined;
  const page = f.page ?? 1;

  // Bills on a priority topic (Settings > Priority topics) come first, newest first within each group.
  const priority = await loadPriorityTerms(db);
  const pattern = priorityPgPattern(priority);
  const order: SQL[] = [desc(bills.introducedDate), asc(bills.jurisdiction), asc(bills.identifier)];
  if (pattern) order.unshift(sql`case when ${bills.title} ~* ${pattern} or coalesce(${bills.abstract}, '') ~* ${pattern} then 0 else 1 end`);
  const rows = await db
    .select()
    .from(bills)
    .where(where)
    .orderBy(...order)
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);
  const [{ total }] = await db.select({ total: count() }).from(bills).where(where);
  const [{ newThisWeek }] = await db.select({ newThisWeek: count() }).from(bills).where(newThisWeekCond(now));
  const [{ favorites }] = await db.select({ favorites: count() }).from(bills).where(eq(bills.favorite, true));
  return { rows, total, newThisWeek, favorites, priority };
}

export async function getBill(db: DB, id: string) {
  const [row] = await db.select().from(bills).where(eq(bills.id, id));
  return row ?? null;
}

export async function listStates(db: DB): Promise<string[]> {
  const rows = await db.selectDistinct({ j: bills.jurisdiction }).from(bills).orderBy(asc(bills.jurisdiction));
  return rows.map((r) => r.j);
}

export async function listYears(db: DB): Promise<number[]> {
  const year = sql<number>`extract(year from ${bills.introducedDate})::int`;
  const rows = await db.selectDistinct({ year }).from(bills).orderBy(desc(year));
  return rows.map((r) => Number(r.year));
}
