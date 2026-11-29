import { describe, it, expect } from "vitest";
import { createTestDb } from "../helpers/testDb";
import { digestRecipients } from "@/db/schema";
import { addRecipient, removeRecipient } from "@/lib/settings/recipients";

describe("digest recipients", () => {
  it("stores lowercased, trims and dedupes", async () => {
    const db = await createTestDb();
    await addRecipient(db, " Ann@Co.COM ");
    await addRecipient(db, "ann@co.com");
    expect((await db.select().from(digestRecipients)).map((r) => r.email)).toEqual(["ann@co.com"]);
  });
  it("rejects invalid email", async () => {
    const db = await createTestDb();
    await expect(addRecipient(db, "not-an-email")).rejects.toThrow(/valid email/);
  });
  it("removes", async () => {
    const db = await createTestDb();
    await addRecipient(db, "a@co.com");
    await removeRecipient(db, "A@co.com");
    expect(await db.select().from(digestRecipients)).toEqual([]);
  });
});
