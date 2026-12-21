CREATE TABLE "news_feeds" (
	"id" serial PRIMARY KEY NOT NULL,
	"state" text NOT NULL,
	"place" text,
	"kind" text NOT NULL,
	"query" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"last_checked_at" timestamp with time zone,
	"last_error" text,
	"last_found" integer
);
--> statement-breakpoint
CREATE TABLE "news_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"feed_id" integer,
	"dedupe_key" text NOT NULL,
	"url" text NOT NULL,
	"title" text NOT NULL,
	"outlet" text,
	"snippet" text,
	"published_at" timestamp with time zone,
	"state" text NOT NULL,
	"place" text,
	"medium" text DEFAULT 'news' NOT NULL,
	"topics" text[] DEFAULT '{}' NOT NULL,
	"matched_terms" text[] DEFAULT '{}' NOT NULL,
	"hidden" boolean DEFAULT false NOT NULL,
	"favorite" boolean DEFAULT false NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "news_items_dedupe_key_unique" UNIQUE("dedupe_key")
);
--> statement-breakpoint
ALTER TABLE "news_items" ADD CONSTRAINT "news_items_feed_id_news_feeds_id_fk" FOREIGN KEY ("feed_id") REFERENCES "public"."news_feeds"("id") ON DELETE set null ON UPDATE no action;