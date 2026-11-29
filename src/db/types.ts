import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as schema from "./schema";

/** Any Drizzle Postgres database using our schema (Neon in prod, PGlite in tests). */
export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;
