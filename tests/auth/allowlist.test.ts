import { describe, it, expect } from "vitest";
import { createTestDb } from "../helpers/testDb";
import { users } from "@/db/schema";
import { isAllowed, normalizeEmail } from "@/lib/auth/allowlist";

describe("allowlist", () => {
  it("matches emails case-insensitively and trims", async () => {
    const db = await createTestDb();
    await db.insert(users).values({ email: normalizeEmail("Mike@Company.com"), role: "admin" });
    expect(await isAllowed(db, "mike@company.com")).toBe(true);
    expect(await isAllowed(db, " MIKE@company.com ")).toBe(true);
    expect(await isAllowed(db, "other@company.com")).toBe(false);
    expect(await isAllowed(db, "")).toBe(false);
  });
});
