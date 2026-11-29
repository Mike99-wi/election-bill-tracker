CREATE TYPE "public"."term_type" AS ENUM('include', 'exclude', 'subject');--> statement-breakpoint
CREATE TYPE "public"."triage_status" AS ENUM('New', 'Watching', 'Letter', 'Testify', 'No action');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('admin', 'member');--> statement-breakpoint
CREATE TABLE "account" (
	"userId" text NOT NULL,
	"type" text NOT NULL,
	"provider" text NOT NULL,
	"providerAccountId" text NOT NULL,
	"refresh_token" text,
	"access_token" text,
	"expires_at" integer,
	"token_type" text,
	"scope" text,
	"id_token" text,
	"session_state" text,
	CONSTRAINT "account_provider_providerAccountId_pk" PRIMARY KEY("provider","providerAccountId")
);
--> statement-breakpoint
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
	"backfilled" boolean DEFAULT false NOT NULL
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
	"failed" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"bills_found" integer DEFAULT 0 NOT NULL,
	"new_bills" integer DEFAULT 0 NOT NULL,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "session" (
	"sessionToken" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"expires" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "triage" (
	"bill_id" text PRIMARY KEY NOT NULL,
	"status" "triage_status" DEFAULT 'New' NOT NULL,
	"hearing_date" date,
	"notes" text DEFAULT '' NOT NULL,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "triage_history" (
	"id" serial PRIMARY KEY NOT NULL,
	"bill_id" text NOT NULL,
	"status" "triage_status" NOT NULL,
	"hearing_date" date,
	"notes" text NOT NULL,
	"changed_by" text NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text,
	"email" text NOT NULL,
	"emailVerified" timestamp,
	"image" text,
	"role" "user_role" DEFAULT 'member' NOT NULL,
	"digest_opt_in" boolean DEFAULT true NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verificationToken" (
	"identifier" text NOT NULL,
	"token" text NOT NULL,
	"expires" timestamp NOT NULL,
	CONSTRAINT "verificationToken_identifier_token_pk" PRIMARY KEY("identifier","token")
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_userId_user_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "triage" ADD CONSTRAINT "triage_bill_id_bills_id_fk" FOREIGN KEY ("bill_id") REFERENCES "public"."bills"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "triage_history" ADD CONSTRAINT "triage_history_bill_id_bills_id_fk" FOREIGN KEY ("bill_id") REFERENCES "public"."bills"("id") ON DELETE cascade ON UPDATE no action;