import { and, asc, count, desc, eq, gte, ilike, lte, ne, or, type SQL } from "drizzle-orm";
import { bills, triage, triageHistory, TRIAGE_STATUSES, type TriageStatus } from "@/db/schema";
import type { DB } from "@/db/types";

export const PAGE_SIZE = 50;

export type BillFilters = {
  state?: string;
  status?: TriageStatus | "open" | "all";
  introducedFrom?: string;
  introducedTo?: string;
  q?: string;
  page?: number;
};

/** Parse URL search params into filters, ignoring anything invalid. */
export function filtersFromParams(p: Record<string, string | string[] | undefined>): BillFilters {
  const one = (k: string) => (Array.isArray(p[k]) ? p[k]![0] : (p[k] as string | undefined))?.trim() || undefined;
  const status = one("status");
  const date = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
  const page = Number(one("page"));
  return {
    state: one("state"),
    status: status === "all" || status === "open" || TRIAGE_STATUSES.includes(status as TriageStatus) ? (status as BillFilters["status"]) : undefined,
    introducedFrom: date(one("from")),
    introducedTo: date(one("to")),
    q: one("q"),
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

export async function listBills(db: DB, f: BillFilters) {
  const conds: SQL[] = [];
  const status = f.status ?? "open";
  if (status === "open") conds.push(ne(triage.status, "No action"));
  else if (status !== "all") conds.push(eq(triage.status, status));
  if (f.state) conds.push(eq(bills.jurisdiction, f.state));
  if (f.introducedFrom) conds.push(gte(bills.introducedDate, f.introducedFrom));
  if (f.introducedTo) conds.push(lte(bills.introducedDate, f.introducedTo));
  if (f.q) {
    const pattern = `%${f.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    conds.push(or(ilike(bills.title, pattern), ilike(bills.abstract, pattern), ilike(bills.identifier, pattern))!);
  }
  const where = conds.length ? and(...conds) : undefined;
  const page = f.page ?? 1;

  const rows = await db
    .select({ bill: bills, triage })
    .from(bills)
    .innerJoin(triage, eq(triage.billId, bills.id))
    .where(where)
    .orderBy(desc(bills.introducedDate), asc(bills.jurisdiction), asc(bills.identifier))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);
  const [{ total }] = await db.select({ total: count() }).from(bills).innerJoin(triage, eq(triage.billId, bills.id)).where(where);
  const [{ newCount }] = await db.select({ newCount: count() }).from(triage).where(eq(triage.status, "New"));

  return { rows: rows.map((r) => ({ ...r.bill, triage: r.triage })), total, newCount };
}

export async function getBill(db: DB, id: string) {
  const [row] = await db.select({ bill: bills, triage }).from(bills).innerJoin(triage, eq(triage.billId, bills.id)).where(eq(bills.id, id));
  if (!row) return null;
  const history = await db.select().from(triageHistory).where(eq(triageHistory.billId, id)).orderBy(desc(triageHistory.changedAt), desc(triageHistory.id));
  return { bill: row.bill, triage: row.triage, history };
}

export async function listStates(db: DB): Promise<string[]> {
  const rows = await db.selectDistinct({ j: bills.jurisdiction }).from(bills).orderBy(asc(bills.jurisdiction));
  return rows.map((r) => r.j);
}
