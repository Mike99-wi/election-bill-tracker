CREATE TYPE "public"."source_kind" AS ENUM('election', 'certification', 'general');--> statement-breakpoint
CREATE TABLE "meeting_sources" (
	"id" serial PRIMARY KEY NOT NULL,
	"state" text NOT NULL,
	"name" text NOT NULL,
	"url" text NOT NULL,
	"kind" "source_kind" NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"last_checked_at" timestamp with time zone,
	"last_error" text,
	"last_found" integer
);
--> statement-breakpoint
CREATE TABLE "meetings" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" integer NOT NULL,
	"title" text NOT NULL,
	"date" date NOT NULL,
	"time" text,
	"location" text,
	"agenda_url" text,
	"detail_url" text,
	"election_items" text,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meetings_source_id_date_title_unique" UNIQUE("source_id","date","title")
);
--> statement-breakpoint
ALTER TABLE "meetings" ADD CONSTRAINT "meetings_source_id_meeting_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."meeting_sources"("id") ON DELETE cascade ON UPDATE no action;