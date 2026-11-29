import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";
import type { DB } from "./types";

export type { DB };

let _db: DB | undefined;

/** Lazily created so builds don't need DATABASE_URL. */
export function getDb(): DB {
  if (!_db) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    _db = drizzle(neon(url), { schema }) as unknown as DB;
  }
  return _db;
}
