import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import path from "node:path";
import * as schema from "@/db/schema";
import type { DB } from "@/db/types";

export async function createTestDb(): Promise<DB> {
  const db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: path.resolve(__dirname, "../../drizzle") });
  // Migration 0014 adds the federal sources for existing sites; tests start from empty source lists.
  await db.delete(schema.meetingSources);
  await db.delete(schema.noticeSources);
  return db as unknown as DB;
}
