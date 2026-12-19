ALTER TABLE "bills" ADD COLUMN "actions" jsonb;--> statement-breakpoint
ALTER TABLE "bills" ADD COLUMN "favorite" boolean DEFAULT false NOT NULL;