import { describe, it, expect } from "vitest";
import { sql } from "drizzle-orm";
import { readFileSync } from "node:fs";
import { createTestDb } from "../helpers/testDb";
import { sampleBill } from "../helpers/factories";
import { bills } from "@/db/schema";

describe("migration 0020", () => {
  it("hides website bills dated the day they were found, and leaves the rest", async () => {
    const db = await createTestDb();
    const seen = new Date("2026-12-11T15:00:00Z");
    await db.insert(bills).values([
      sampleBill({ id: "web:WI:SB915:2026", jurisdiction: "Wisconsin", identifier: "SB 915", introducedDate: "2026-12-11", source: "web", firstSeenAt: seen }),
      sampleBill({ id: "web:IA:SF1:2026", jurisdiction: "Iowa", identifier: "SF 1", introducedDate: "2026-12-01", source: "web", firstSeenAt: seen }),
      sampleBill({ id: "ocd-bill/ok1", jurisdiction: "Oklahoma", identifier: "HB 1006", introducedDate: "2026-12-11", firstSeenAt: seen }),
    ]);
    await db.execute(sql.raw(readFileSync("drizzle/0020_hide_misdated_web_bills.sql", "utf8")));
    const rows = await db.select().from(bills).orderBy(bills.id);
    expect(rows.map((r) => [r.id, r.hidden, r.backfilled])).toEqual([
      ["ocd-bill/ok1", false, false],
      ["web:IA:SF1:2026", false, false],
      ["web:WI:SB915:2026", true, true],
    ]);
  });
});

describe("migration 0021", () => {
  it("also hides website bills dated the day they were last re-checked", async () => {
    const db = await createTestDb();
    await db.insert(bills).values(
      sampleBill({ id: "web:IA:SF158:2026", jurisdiction: "Iowa", identifier: "SF 158", introducedDate: "2026-12-11", source: "web", firstSeenAt: new Date("2026-12-08T15:00:00Z"), updatedAt: new Date("2026-12-11T15:00:00Z") }),
    );
    for (const stmt of readFileSync("drizzle/0021_maintenance_tasks.sql", "utf8").split("--> statement-breakpoint")) await db.execute(sql.raw(stmt));
    const [row] = await db.select().from(bills);
    expect([row.hidden, row.backfilled]).toEqual([true, true]);
  });
});
