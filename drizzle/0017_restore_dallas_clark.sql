-- 0016 removed Dallas and Clark by mistake (the request was to drop their irrelevant meetings, not the boards).
-- Put both back, due for a check so their meetings are re-read under the elections-only rules.
INSERT INTO "meeting_sources" ("state", "name", "url", "kind")
SELECT 'Texas', 'Dallas County Elections Commission', 'https://www.dallascountyvotes.org/category/news-announcements/ec/feed/', 'election'
WHERE NOT EXISTS (SELECT 1 FROM "meeting_sources" WHERE "url" = 'https://www.dallascountyvotes.org/category/news-announcements/ec/feed/');
--> statement-breakpoint
INSERT INTO "meeting_sources" ("state", "name", "url", "kind", "backup_url")
SELECT 'Nevada', 'Clark County Commission', 'https://clark.legistar.com/Calendar.aspx', 'general', 'https://www.clarkcountynv.gov/government/board_of_county_commissioners/county-meeting-agendas'
WHERE NOT EXISTS (SELECT 1 FROM "meeting_sources" WHERE "url" = 'https://clark.legistar.com/Calendar.aspx');
