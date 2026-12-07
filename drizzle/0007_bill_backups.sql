CREATE TABLE "backup_checks" (
	"source" text NOT NULL,
	"jurisdiction" text NOT NULL,
	"last_checked_at" timestamp with time zone,
	"last_success_at" timestamp with time zone,
	"last_error" text,
	"last_found" integer,
	CONSTRAINT "backup_checks_source_jurisdiction_unique" UNIQUE("source","jurisdiction")
);
--> statement-breakpoint
CREATE TABLE "bill_pages" (
	"id" serial PRIMARY KEY NOT NULL,
	"state" text NOT NULL,
	"name" text NOT NULL,
	"url" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"last_checked_at" timestamp with time zone,
	"last_error" text,
	"last_found" integer
);
--> statement-breakpoint
ALTER TABLE "bills" ALTER COLUMN "openstates_url" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "bills" ADD COLUMN "source" text DEFAULT 'openstates' NOT NULL;