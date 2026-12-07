-- Bucks and Montgomery list no upcoming meetings; the saved entries were made up by the page reader before
-- the date-on-page check existed. Clear them and mark both pages due so today's check reads them again.
DELETE FROM "meetings"
WHERE "date" >= '2026-12-07'
  AND "source_id" IN (
    SELECT "id" FROM "meeting_sources"
    WHERE "url" LIKE 'https://www.buckscounty.gov/calendar.aspx%' OR "url" LIKE 'https://www.montgomerycountypa.gov/%'
  );
--> statement-breakpoint
UPDATE "meeting_sources" SET "last_checked_at" = NULL
WHERE "url" LIKE 'https://www.buckscounty.gov/calendar.aspx%' OR "url" LIKE 'https://www.montgomerycountypa.gov/%';
