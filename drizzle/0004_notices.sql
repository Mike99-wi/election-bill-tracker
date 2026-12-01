CREATE TABLE "notice_sources" (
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
CREATE TABLE "notices" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" integer NOT NULL,
	"title" text NOT NULL,
	"agency" text,
	"notice_type" text,
	"summary" text,
	"published_date" date,
	"comment_deadline" date,
	"hearing_date" date,
	"url" text,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notices_source_id_title_unique" UNIQUE("source_id","title")
);
--> statement-breakpoint
ALTER TABLE "notices" ADD CONSTRAINT "notices_source_id_notice_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."notice_sources"("id") ON DELETE cascade ON UPDATE no action;