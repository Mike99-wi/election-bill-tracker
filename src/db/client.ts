import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";
import type { DB } from "./types";

export type { DB };

let _db: DB | undefined;

/** Lazily created so builds don't need DATABASE_URL. Works with Neon or any Postgres. */
export function getDb(): DB {
  if (!_db) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
    const pool = new Pool({ connectionString: url, max: Number(process.env.PG_POOL_MAX) || 5, ssl: local ? false : { rejectUnauthorized: true } });
    _db = drizzle(pool, { schema }) as unknown as DB;
  }
  return _db;
}
