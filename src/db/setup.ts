/**
 * Runs before every build: applies database migrations and adds the starting keyword lists
 * if the database is new. Skipped (with a note) when DATABASE_URL isn't set yet.
 */
import path from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { getDb } from "./client";
import { seedIfEmpty } from "./seed";

async function main() {
  if (!process.env.DATABASE_URL) {
    console.log("DATABASE_URL not set; skipping database setup.");
    return;
  }
  const db = getDb();
  await migrate(db as never, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  console.log((await seedIfEmpty(db)) ? "Database ready; starting keyword lists added." : "Database ready.");
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error("Database setup failed:", e);
    process.exit(1);
  },
);
