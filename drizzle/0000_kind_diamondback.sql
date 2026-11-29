CREATE TYPE "public"."term_type" AS ENUM('include', 'exclude', 'subject');--> statement-breakpoint
CREATE TABLE "bills" (
	"id" text PRIMARY KEY NOT NULL,
	"jurisdiction" text NOT NULL,
	"session" text NOT NULL,
	"identifier" text NOT NULL,
	"title" text NOT NULL,
	"abstract" text,
	"sponsors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"introduced_date" date NOT NULL,
	"latest_action" text,
	"latest_action_date" date,
	"committee" text,
	"openstates_url" text NOT NULL,
	"state_url" text,
	"text_url" text,
	"matched_terms" text[] DEFAULT '{}' NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"backfilled" boolean DEFAULT false NOT NULL,
	"hearing_date" date,
	"hidden" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "digest_recipients" (
	"email" text PRIMARY KEY NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "digest_runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"sent_at" timestamp with time zone NOT NULL,
	"bill_count" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "filter_terms" (
	"id" serial PRIMARY KEY NOT NULL,
	"term" text NOT NULL,
	"type" "term_type" NOT NULL,
	"added_by" text,
	CONSTRAINT "filter_terms_term_type_unique" UNIQUE("term","type")
);
--> statement-breakpoint
CREATE TABLE "ingest_cursors" (
	"jurisdiction" text PRIMARY KEY NOT NULL,
	"last_success_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ingest_runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	"succeeded" text[] DEFAULT '{}' NOT NULL,
	"skipped" text[] DEFAULT '{}' NOT NULL,
	"failed" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"bills_found" integer DEFAULT 0 NOT NULL,
	"new_bills" integer DEFAULT 0 NOT NULL,
	"error" text
);
