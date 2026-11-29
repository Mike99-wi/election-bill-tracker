ALTER TABLE "ingest_cursors" ALTER COLUMN "last_success_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "ingest_cursors" ADD COLUMN "pending_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ingest_cursors" ADD COLUMN "pending_started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ingest_cursors" ADD COLUMN "next_page" integer;