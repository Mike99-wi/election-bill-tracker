import { describe, it, expect } from "vitest";
import { createTestDb } from "../helpers/testDb";
import { bills, triage } from "@/db/schema";
import { eq } from "drizzle-orm";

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

describe("schema", () => {
  it("inserts a bill with default triage", async () => {
    const db = await createTestDb();
    await db.insert(bills).values(sampleBill());
    await db.insert(triage).values({ billId: "ocd-bill/1" });
    const [t] = await db.select().from(triage).where(eq(triage.billId, "ocd-bill/1"));
    expect(t.status).toBe("New");
    expect(t.notes).toBe("");
  });
});
