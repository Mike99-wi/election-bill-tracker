import { describe, it, expect } from "vitest";
import { createTestDb } from "../helpers/testDb";
import { filterTerms } from "@/db/schema";
import { addTerm, removeTerm } from "@/lib/settings/terms";

describe("filter term settings", () => {
  it("addTerm lowercases and dedupes", async () => {
    const db = await createTestDb();
    await addTerm(db, "  Drop Box ", "include", "m@co.com");
    await addTerm(db, "drop box", "include", "m@co.com");
    await addTerm(db, "Elections", "subject", "m@co.com");
    const rows = await db.select().from(filterTerms).orderBy(filterTerms.id);
    expect(rows.map((r) => [r.term, r.type])).toEqual([["drop box", "include"], ["Elections", "subject"]]);
  });
  it("ignores blank terms and removes by id", async () => {
    const db = await createTestDb();
    await addTerm(db, "   ", "exclude", "m@co.com");
    await addTerm(db, "recount", "include", "m@co.com");
    const [r] = await db.select().from(filterTerms);
    await removeTerm(db, r.id);
    expect(await db.select().from(filterTerms)).toEqual([]);
  });
});
