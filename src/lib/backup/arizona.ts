import { and, eq } from "drizzle-orm";
import { bills } from "@/db/schema";
import type { DB } from "@/db/types";
import { identifierKey } from "@/lib/bills/identifier";

/**
 * Arizona's bill pages are addressed by an internal ID (apps.azleg.gov/BillStatus/BillOverview/<id>)
 * that is not in bill-number order, so a link read off a list page is easily off by a few bills.
 * The legislature's own API gives the exact ID, dates, sponsors and committee history for a bill number.
 */
const API = "https://apps.azleg.gov/api";

export type ArizonaBill = {
  billId: number;
  url: string;
  /** Session year, e.g. "2026". */
  sessionYear: string;
  introducedDate: string | null;
  sponsors: { name: string; primary: boolean }[];
  committee: string | null;
  latestAction: string | null;
  latestActionDate: string | null;
};

export type ArizonaLookup = (number: string, year: number) => Promise<ArizonaBill | null>;

type Session = { SessionId: number; Code: string; Name: string };
type OverviewRow = { DateType: string; SortedDate: string | null; Body: string | null; col2: string | null; col6: string | null; col7: string | null; Action: string | null };

const day = (v: unknown): string | null => {
  if (typeof v !== "string" || !v.trim()) return null;
  const us = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); // "2/5/2026"
  if (us) return `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
  const iso = v.match(/^(\d{4}-\d{2}-\d{2})/);
  return iso ? iso[1] : null;
};

const chamber = (b: string | null) => (b === "H" ? "House" : b === "S" ? "Senate" : "");

/** One line of the bill's history, worded for the bill page. */
export function describeAction(r: OverviewRow): string {
  const where = chamber(r.Body);
  switch (r.DateType) {
    case "FIRST": return `First read in the ${where}`;
    case "SECOND": return `Second read in the ${where}`;
    case "_STANDING": return r.col7 && r.col7 !== "No Action" ? `${r.col6 ?? r.col2}: ${r.col7}` : `Assigned to ${r.col6 ?? r.col2} (${where})`;
    case "CONSENT": return `On the ${where} consent calendar`;
    case "MAJCAUCUS":
    case "MINCAUCUS": return `${where} caucus`;
    case "COW": return `${where} Committee of the Whole${r.Action ? `: ${r.Action}` : ""}`;
    case "THIRD": return `${where} third read${r.Action ? `: ${r.Action.toLowerCase()}` : ""}`;
    case "TRANSMIT": return `Transmitted to the ${where}`;
    default: return r.DateType.replace(/^_/, "").toLowerCase();
  }
}

export function createArizonaLookup(opts: { fetch?: typeof fetch } = {}): ArizonaLookup {
  const doFetch = opts.fetch ?? fetch;
  let sessions: Promise<Session[]> | null = null;
  const get = async <T>(path: string): Promise<T> => {
    const res = await doFetch(`${API}${path}`, { headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(`azleg.gov ${res.status} for ${path}`);
    return (await res.json()) as T;
  };

  return async (number, year) => {
    const key = identifierKey(number);
    const body = key.startsWith("S") ? "S" : "H";
    sessions ??= get<Session[]>("/Session/");
    const all = await sessions;
    // This year's sessions first (regular before special), then last year's.
    const candidates = [year, year - 1].flatMap((y) =>
      all.filter((s) => s.Name.startsWith(`${y} `)).sort((a, b) => Number(b.Code.endsWith("R")) - Number(a.Code.endsWith("R")) || b.SessionId - a.SessionId),
    );
    for (const s of candidates) {
      const bill = await get<Record<string, unknown> | null>(`/Bill/?billNumber=${key}&sessionId=${s.SessionId}&legislativeBody=${body}`);
      const billId = Number(bill?.BillId);
      if (!bill || !billId) continue;

      const [sponsorRows, overview] = await Promise.all([
        get<{ SponsorType: string | null; Legislator?: { FullName?: string | null } }[]>(`/BillSponsor/?id=${billId}`).catch(() => []),
        get<OverviewRow[]>(`/BillStatusOverview/?billNumber=${key}&sessionId=${s.SessionId}`).catch(() => []),
      ]);
      const sponsors = sponsorRows
        .map((r) => ({ name: (r.Legislator?.FullName ?? "").trim(), primary: r.SponsorType === "Prime" }))
        .filter((r) => r.name)
        .sort((a, b) => Number(b.primary) - Number(a.primary));

      const history = [...overview].filter((r) => r.SortedDate).sort((a, b) => a.SortedDate!.localeCompare(b.SortedDate!));
      const committees = history.filter((r) => r.DateType === "_STANDING" && r.col2 !== "RULES");
      const last = history.at(-1);
      let latestAction = last ? describeAction(last) : null;
      let latestActionDate = last ? day(last.SortedDate) : null;
      if (typeof bill.GovernorAction === "string" && bill.GovernorAction) {
        latestAction = `Governor: ${bill.GovernorAction}`;
        latestActionDate = day(bill.GovernorActionDate) ?? latestActionDate;
      } else if (typeof bill.FinalDisposition === "string" && bill.FinalDisposition) {
        latestAction = bill.FinalDisposition;
      }

      return {
        billId,
        url: `https://apps.azleg.gov/BillStatus/BillOverview/${billId}`,
        sessionYear: s.Name.slice(0, 4),
        introducedDate: day(bill.DateIntroduced) ?? day(bill.PreFileDate) ?? day(bill.House1stRead) ?? day(bill.Senate1stRead),
        sponsors,
        committee: committees.at(-1)?.col6 ?? null,
        latestAction,
        latestActionDate,
      };
    }
    return null;
  };
}

/** Fields of a bill row taken from Arizona's own record. */
export function arizonaFields(az: ArizonaBill) {
  return {
    stateUrl: az.url,
    ...(az.introducedDate ? { introducedDate: az.introducedDate } : {}),
    ...(az.sponsors.length ? { sponsors: az.sponsors } : {}),
    committee: az.committee,
    latestAction: az.latestAction,
    latestActionDate: az.latestActionDate,
  };
}

/**
 * Corrects Arizona bills already saved from the legislature's website (links, dates, sponsors, committee).
 * Bills from Open States or LegiScan are left alone.
 */
export async function refreshArizonaWebBills(deps: { db: DB; lookup: ArizonaLookup; now?: () => Date }): Promise<{ updated: number; failed: number }> {
  const now = deps.now ?? (() => new Date());
  const rows = await deps.db
    .select({ id: bills.id, identifier: bills.identifier, session: bills.session, introducedDate: bills.introducedDate })
    .from(bills)
    .where(and(eq(bills.source, "web"), eq(bills.jurisdiction, "Arizona")));
  let updated = 0;
  let failed = 0;
  for (const r of rows) {
    try {
      const year = Number(r.session) || Number(r.introducedDate.slice(0, 4));
      const az = await deps.lookup(r.identifier, year);
      if (!az) continue;
      await deps.db.update(bills).set({ ...arizonaFields(az), updatedAt: now() }).where(eq(bills.id, r.id));
      updated++;
    } catch {
      failed++;
    }
  }
  return { updated, failed };
}
