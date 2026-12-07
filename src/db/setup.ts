/**
 * Runs before every build: applies database migrations and adds the starting keyword lists
 * if the database is new. Skipped (with a note) when DATABASE_URL isn't set yet.
 */
import path from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { getDb } from "./client";
import { seedIfEmpty, seedMeetingSourcesIfEmpty, seedNoticeSourcesIfEmpty, seedBillPagesIfEmpty } from "./seed";

async function main() {
  if (!process.env.DATABASE_URL) {
    console.log("DATABASE_URL not set; skipping database setup.");
    return;
  }
  const db = getDb();
  await migrate(db as never, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  const terms = await seedIfEmpty(db);
  const sources = await seedMeetingSourcesIfEmpty(db);
  const noticePages = await seedNoticeSourcesIfEmpty(db);
  const billPagesAdded = await seedBillPagesIfEmpty(db);
  console.log(`Database ready.${terms ? " Starting keyword lists added." : ""}${sources ? " Starting meeting pages added." : ""}${noticePages ? " Starting notice pages added." : ""}${billPagesAdded ? " Starting legislature pages added." : ""}`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error("Database setup failed:", e);
    process.exit(1);
  },
);
