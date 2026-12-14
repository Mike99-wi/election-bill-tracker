-- Removed at the team's request (2026-12-14): Dallas County Elections Commission and Clark County Commission.
-- Their saved meetings go with them (meetings.source_id cascades).
DELETE FROM "meeting_sources"
WHERE "url" IN ('https://www.dallascountyvotes.org/category/news-announcements/ec/feed/', 'https://www.dallascountyvotes.org/category/news-announcements/ec/', 'https://clark.legistar.com/Calendar.aspx');
