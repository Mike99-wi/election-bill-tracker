ALTER TABLE "meeting_sources" ADD COLUMN "backup_url" text;--> statement-breakpoint
ALTER TABLE "meeting_sources" ADD COLUMN "last_via" text;--> statement-breakpoint
ALTER TABLE "meetings" ADD COLUMN "via" text DEFAULT 'main' NOT NULL;--> statement-breakpoint
UPDATE "meeting_sources" SET "backup_url" = 'https://washoelife.washoecounty.gov/category/washoe-county/board-of-county-commissioners/commission-agenda/feed/' WHERE "url" = 'https://washoe-nv.legistar.com/Calendar.aspx' AND "backup_url" IS NULL;
--> statement-breakpoint
UPDATE "meeting_sources" SET "backup_url" = 'https://www.clarkcountynv.gov/government/board_of_county_commissioners/county-meeting-agendas' WHERE "url" = 'https://clark.legistar.com/Calendar.aspx' AND "backup_url" IS NULL;
