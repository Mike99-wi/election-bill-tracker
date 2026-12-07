-- Read these boards from the RSS feeds they publish instead of their web pages (no Firecrawl credits, no blocking).
UPDATE "meeting_sources" SET "url" = 'https://www.buckscounty.gov/RSSFeed.aspx?ModID=58&CID=Board-of-Elections-Meetings-and-Events-49', "last_checked_at" = NULL, "last_error" = NULL WHERE "url" = 'https://www.buckscounty.gov/calendar.aspx?CID=49';
--> statement-breakpoint
UPDATE "meeting_sources" SET "url" = 'https://www.dallascountyvotes.org/category/news-announcements/ec/feed/', "last_checked_at" = NULL, "last_error" = NULL WHERE "url" = 'https://www.dallascountyvotes.org/category/news-announcements/ec/';
--> statement-breakpoint
UPDATE "meeting_sources" SET "url" = 'https://www.bexar.org/RSSFeed.aspx?ModID=65&CID=Elections-Board-and-Canvass-Agendas-3', "last_checked_at" = NULL, "last_error" = NULL WHERE "url" = 'https://www.bexar.org/AgendaCenter/Elections-Board-and-Canvass-Agendas-3';
--> statement-breakpoint
UPDATE "meeting_sources" SET "url" = 'https://votehamiltoncountyohio.gov/category/board-meeting-notices/feed/', "last_checked_at" = NULL, "last_error" = NULL WHERE "url" = 'https://votehamiltoncountyohio.gov/category/board-meeting-notices/';
