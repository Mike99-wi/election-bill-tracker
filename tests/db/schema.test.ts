import { describe, it, expect } from "vitest";
import { createTestDb } from "../helpers/testDb";
import { sampleBill } from "../helpers/factories";
import { bills } from "@/db/schema";

describe("schema", () => {
  it("inserts a bill with hearing date empty and not hidden", async () => {
    const db = await createTestDb();
    await db.insert(bills).values(sampleBill());
    const [b] = await db.select().from(bills);
    expect(b.hidden).toBe(false);
    expect(b.hearingDate).toBeNull();
  });
});
