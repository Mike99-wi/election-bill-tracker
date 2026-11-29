import { describe, it, expect } from "vitest";
import { createTestDb } from "../helpers/testDb";
import { users } from "@/db/schema";
import { addUser, removeUser, setDigestOptIn, setRole } from "@/lib/settings/users";

describe("team settings", () => {
  it("addUser stores lowercased email", async () => {
    const db = await createTestDb();
    await addUser(db, { email: " Ann@Co.COM ", name: "Ann", role: "member" });
    const [u] = await db.select().from(users);
    expect(u).toMatchObject({ email: "ann@co.com", name: "Ann", role: "member", digestOptIn: true });
  });
  it("addUser rejects invalid email", async () => {
    const db = await createTestDb();
    await expect(addUser(db, { email: "not-an-email", name: "", role: "member" })).rejects.toThrow(/valid email/);
  });
  it("removeUser refuses last admin", async () => {
    const db = await createTestDb();
    await addUser(db, { email: "a@co.com", name: "A", role: "admin" });
    await addUser(db, { email: "b@co.com", name: "B", role: "member" });
    await expect(removeUser(db, "a@co.com")).rejects.toThrow(/last admin/);
    await expect(setRole(db, "a@co.com", "member")).rejects.toThrow(/last admin/);
    await removeUser(db, "b@co.com");
    expect((await db.select().from(users)).map((u) => u.email)).toEqual(["a@co.com"]);
  });
  it("setDigestOptIn toggles", async () => {
    const db = await createTestDb();
    await addUser(db, { email: "a@co.com", name: "A", role: "admin" });
    await setDigestOptIn(db, "A@co.com", false);
    expect((await db.select().from(users))[0].digestOptIn).toBe(false);
  });
});
