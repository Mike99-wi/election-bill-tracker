import { describe, it, expect } from "vitest";
import { createTestDb } from "../helpers/testDb";
import { meetingSources } from "@/db/schema";
import { addSource, setSourceActive, removeSource } from "@/lib/settings/sources";

describe("meeting source settings", () => {
  it("adds a source with a valid https URL and state", async () => {
    const db = await createTestDb();
    await addSource(db, { state: "Ohio", name: " Summit County BOE ", url: "https://summit.gov/meetings", kind: "election" });
    const [s] = await db.select().from(meetingSources);
    expect(s).toMatchObject({ state: "Ohio", name: "Summit County BOE", url: "https://summit.gov/meetings", kind: "election", active: true });
  });
  it("rejects bad input", async () => {
    const db = await createTestDb();
    await expect(addSource(db, { state: "Ohio", name: "X", url: "not a url", kind: "election" })).rejects.toThrow(/web address/);
    await expect(addSource(db, { state: "Atlantis", name: "X", url: "https://x.gov", kind: "election" })).rejects.toThrow(/state/);
    await expect(addSource(db, { state: "Ohio", name: " ", url: "https://x.gov", kind: "election" })).rejects.toThrow(/name/);
  });
  it("turns a source off and on, and removes it", async () => {
    const db = await createTestDb();
    await addSource(db, { state: "Ohio", name: "A", url: "https://a.gov", kind: "general" });
    const [s] = await db.select().from(meetingSources);
    await setSourceActive(db, s.id, false);
    expect((await db.select().from(meetingSources))[0].active).toBe(false);
    await removeSource(db, s.id);
    expect(await db.select().from(meetingSources)).toEqual([]);
  });
});

describe("setSourceBackup", () => {
  it("saves, rejects bad or same addresses, and clears", async () => {
    const { createTestDb } = await import("../helpers/testDb");
    const { meetingSources } = await import("@/db/schema");
    const { setSourceBackup } = await import("@/lib/settings/sources");
    const db = await createTestDb();
    const [s] = await db.insert(meetingSources).values({ state: "Nevada", name: "Washoe", url: "https://washoe-nv.legistar.com/Calendar.aspx", kind: "general" }).returning();
    await setSourceBackup(db, s.id, "https://washoelife.washoecounty.gov/feed/");
    expect((await db.select().from(meetingSources))[0].backupUrl).toBe("https://washoelife.washoecounty.gov/feed/");
    await expect(setSourceBackup(db, s.id, "nope")).rejects.toThrow("https://");
    await expect(setSourceBackup(db, s.id, "https://washoe-nv.legistar.com/Calendar.aspx")).rejects.toThrow("different page");
    await setSourceBackup(db, s.id, "  ");
    expect((await db.select().from(meetingSources))[0].backupUrl).toBeNull();
  });
});
