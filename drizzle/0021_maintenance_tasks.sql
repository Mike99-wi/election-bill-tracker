-- One-time jobs that run at build (see src/db/setup.ts), each recorded here once done.
CREATE TABLE IF NOT EXISTS "maintenance_tasks" ("name" text PRIMARY KEY, "done_at" timestamp with time zone NOT NULL DEFAULT now());
--> statement-breakpoint
-- 0020 missed website bills re-checked on a later day: each check re-stamped the date with that day.
UPDATE "bills" SET "hidden" = true, "backfilled" = true
WHERE "source" = 'web'
  AND ("introduced_date" = ("updated_at" AT TIME ZONE 'UTC')::date
       OR "introduced_date" = ("updated_at" AT TIME ZONE 'America/Chicago')::date);
