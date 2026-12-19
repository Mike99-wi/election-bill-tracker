import { eq } from "drizzle-orm";
import { bills, type Bill } from "@/db/schema";
import type { DB } from "@/db/types";
import type { OSBill } from "@/lib/openstates/types";
import { actionsOf, sponsorsOf } from "@/lib/openstates/normalize";

export type DetailsFetcher = (id: string) => Promise<Pick<OSBill, "sponsorships" | "actions">>;

/**
 * Bills saved before action histories and sponsor parties were stored have actions = null.
 * The first time one is opened, read them from Open States once and save them; the daily
 * check keeps them current after that. On failure the page shows what it has and tries again next view.
 */
export async function ensureBillDetails(db: DB, bill: Bill, fetchDetails: DetailsFetcher | null): Promise<Bill> {
  if (bill.actions !== null || bill.source !== "openstates" || !fetchDetails) return bill;
  try {
    const raw = await fetchDetails(bill.id);
    const actions = actionsOf(raw);
    const fetched = sponsorsOf(raw);
    const set = { actions, ...(fetched.length ? { sponsors: fetched } : {}) };
    await db.update(bills).set(set).where(eq(bills.id, bill.id));
    return { ...bill, ...set };
  } catch (e) {
    console.warn(`Couldn't load history for ${bill.id}: ${(e as Error).message}`);
    return bill;
  }
}
