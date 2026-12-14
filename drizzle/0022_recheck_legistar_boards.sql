-- County boards read through Legistar (free): drop their upcoming entries and re-read them on the next
-- weekday check with the stricter rules (officer elections like "Election of LEPC Vice Chair" and
-- approval of minutes no longer count as election business).
DELETE FROM "meetings" WHERE "date" >= CURRENT_DATE AND "source_id" IN (
  SELECT "id" FROM "meeting_sources" WHERE "kind" = 'general' AND "url" ILIKE '%legistar%');
--> statement-breakpoint
UPDATE "meeting_sources" SET "last_checked_at" = NULL WHERE "kind" = 'general' AND "url" ILIKE '%legistar%';
