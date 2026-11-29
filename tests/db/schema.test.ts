import { describe, it, expect } from "vitest";
import { createTestDb } from "../helpers/testDb";
import { bills, triage } from "@/db/schema";
import { eq } from "drizzle-orm";
import { sampleBill } from "../helpers/factories";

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
