import type { OSBill } from "@/lib/openstates/types";
import { filterTerms, bills } from "@/db/schema";
import type { DB } from "@/db/types";

export const osBill = (id: string, title: string, jurisdiction = "Ohio", over: Partial<OSBill> = {}): OSBill => ({
  id,
  session: "2027",
  jurisdiction: { name: jurisdiction },
  identifier: `HB ${id.replace(/\D/g, "") || 1}`,
  title,
  created_at: "2027-01-05T15:00:00Z",
  updated_at: "2027-01-05T15:00:00Z",
  openstates_url: `https://openstates.org/x/${id}`,
  first_action_date: "2027-01-05",
  latest_action_description: "Introduced",
  latest_action_date: "2027-01-05",
  ...over,
});

export async function seedTerms(db: DB, include = ["election", "ballot", "absentee", "voter"]) {
  await db.insert(filterTerms).values(include.map((term) => ({ term, type: "include" as const })));
}

/** Fake client: map of jurisdiction -> bills, or an Error to throw. Records calls. */
export function fakeClient(data: Record<string, OSBill[] | Error>) {
  const calls: { jurisdiction: string; since: Date; startPage?: number }[] = [];
  return {
    calls,
    async *billsSince(jurisdiction: string, since: Date, opts?: { startPage?: number }) {
      calls.push({ jurisdiction, since, startPage: opts?.startPage });
      const d = data[jurisdiction] ?? [];
      if (d instanceof Error) throw d;
      for (const b of d) yield b;
    },
  };
}

export const sampleBill = (over: Partial<typeof bills.$inferInsert> = {}) => ({
  id: "ocd-bill/1",
  jurisdiction: "Ohio",
  session: "136",
  identifier: "HB 1",
  title: "Election bill",
  introducedDate: "2027-01-05",
  openstatesUrl: "https://openstates.org/oh/bills/136/HB1/",
  matchedTerms: ["election"],
  ...over,
});

