-- Meetings saved from the Dallas, Hamilton, Bucks and Bexar web pages before they were switched to RSS feeds have no
-- link of their own; the feeds give every meeting a link. Remove the old linkless copies; the next check re-adds anything real.
DELETE FROM "meetings"
WHERE "detail_url" IS NULL AND "agenda_url" IS NULL
  AND "source_id" IN (SELECT "id" FROM "meeting_sources" WHERE "url" LIKE '%/feed/' OR "url" LIKE '%RSSFeed.aspx%');
--> statement-breakpoint
-- Re-check the county commissions under the stricter elections-only rule (officer elections no longer count).
UPDATE "meeting_sources" SET "last_checked_at" = NULL WHERE "kind" = 'general';
--> statement-breakpoint
DELETE FROM "meetings"
WHERE "date" >= '2026-12-14'
  AND "source_id" IN (SELECT "id" FROM "meeting_sources" WHERE "kind" = 'general')
  AND ("election_items" IS NULL OR "election_items" ~* '(election|elect|selection)\s+(of\s+)?(the\s+|a\s+)?(chair|vice|officers?)')
  AND "title" !~* '(election|ballot|canvass|voter|polling|recount|precinct)';
