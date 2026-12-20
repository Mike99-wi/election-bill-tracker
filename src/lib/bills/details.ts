import { eq } from "drizzle-orm";
import { bills, type Bill, type BillAction, type Sponsor } from "@/db/schema";
import type { DB } from "@/db/types";
import type { LegiscanClient } from "@/lib/legiscan/client";
import { normalizeLegiscanBill } from "@/lib/legiscan/normalize";
import { identifierKey, sameBill } from "@/lib/bills/identifier";
import { stateCode } from "@/lib/states";

export type BillDetails = { actions: BillAction[]; sponsors: Sponsor[]; summary: string | null };
export type DetailsFetcher = (bill: Bill) => Promise<BillDetails | null>;

/**
 * Bills saved before action histories and sponsor parties were stored have actions = null.
 * The first time one is opened, fill them in once and save them; the daily check keeps
 * them current after that. On failure the page shows what it has and tries again next view.
 */
export async function ensureBillDetails(db: DB, bill: Bill, fetchDetails: DetailsFetcher | null): Promise<Bill> {
  if (bill.actions !== null || !fetchDetails) return bill;
  try {
    const d = await fetchDetails(bill);
    if (!d) return bill;
    const set: Partial<Bill> = { actions: d.actions };
    // Take the new sponsor list only when it adds parties the saved one lacks.
    if (d.sponsors.some((s) => s.party) && !bill.sponsors.some((s) => s.party)) set.sponsors = d.sponsors;
    if (!bill.abstract && d.summary) set.abstract = d.summary;
    await db.update(bills).set(set).where(eq(bills.id, bill.id));
    return { ...bill, ...set };
  } catch (e) {
    console.warn(`Couldn't load history for ${bill.id}: ${(e as Error).message}`);
    return bill;
  }
}

/**
 * Reads a bill's history, sponsors (with party) and description from LegiScan: two lookups
 * against its 30,000-a-month allowance, so the Open States allowance stays for the daily check.
 */
export function legiscanDetails(client: LegiscanClient, today: () => string = () => new Date().toISOString().slice(0, 10)): DetailsFetcher {
  return async (bill) => {
    const code = stateCode(bill.jurisdiction);
    if (!code) return null;
    const key = identifierKey(bill.identifier);
    const found = await client.findBill(code, bill.identifier.replace(/\s+/g, ""));
    const hits = found.filter((h) => identifierKey(h.bill_number) === key);
    if (!hits.length) console.warn(`LegiScan has no ${code} ${bill.identifier} yet (search returned ${found.length}: ${found.slice(0, 3).map((h) => h.bill_number).join(", ")})`);
    for (const hit of hits.slice(0, 2)) {
      const ls = await client.getBill(hit.bill_id);
      const n = normalizeLegiscanBill(ls, today());
      if (!sameBill(bill, { ...n, jurisdiction: bill.jurisdiction })) {
        console.warn(`LegiScan ${code} ${hit.bill_number} (introduced ${n.introducedDate}) isn't ${bill.identifier} of ${bill.introducedDate}`);
        continue;
      }
      return { actions: n.actions, sponsors: n.sponsors, summary: n.abstract };
    }
    return null;
  };
}
