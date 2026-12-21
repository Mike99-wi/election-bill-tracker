CREATE TABLE "news_outlets" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"domain" text,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "news_outlets_name_unique" UNIQUE("name")
);
--> statement-breakpoint
ALTER TABLE "news_items" ADD COLUMN "found_via" text;