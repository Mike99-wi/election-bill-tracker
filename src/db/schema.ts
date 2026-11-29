import {
  pgTable,
  pgEnum,
  text,
  date,
  timestamp,
  jsonb,
  boolean,
  integer,
  serial,
  unique,
} from "drizzle-orm/pg-core";

export const termType = pgEnum("term_type", ["include", "exclude", "subject"]);

export type Sponsor = { name: string; primary: boolean };

export const bills = pgTable("bills", {
  id: text("id").primaryKey(),
  jurisdiction: text("jurisdiction").notNull(),
  session: text("session").notNull(),
  identifier: text("identifier").notNull(),
  title: text("title").notNull(),
  abstract: text("abstract"),
  sponsors: jsonb("sponsors").$type<Sponsor[]>().notNull().default([]),
  introducedDate: date("introduced_date").notNull(),
  latestAction: text("latest_action"),
  latestActionDate: date("latest_action_date"),
  committee: text("committee"),
  openstatesUrl: text("openstates_url").notNull(),
  stateUrl: text("state_url"),
  textUrl: text("text_url"),
  matchedTerms: text("matched_terms").array().notNull().default([]),
  firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  backfilled: boolean("backfilled").notNull().default(false),
  /** Entered by the team by hand. */
  hearingDate: date("hearing_date"),
  /** Hidden from the default list by the team (not relevant). */
  hidden: boolean("hidden").notNull().default(false),
});

export const filterTerms = pgTable(
  "filter_terms",
  {
    id: serial("id").primaryKey(),
    term: text("term").notNull(),
    type: termType("type").notNull(),
    addedBy: text("added_by"),
  },
  (t) => [unique().on(t.term, t.type)],
);

export const ingestRuns = pgTable("ingest_runs", {
  id: serial("id").primaryKey(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  succeeded: text("succeeded").array().notNull().default([]),
  skipped: text("skipped").array().notNull().default([]),
  failed: jsonb("failed").$type<{ jurisdiction: string; error: string }[]>().notNull().default([]),
  billsFound: integer("bills_found").notNull().default(0),
  newBills: integer("new_bills").notNull().default(0),
  error: text("error"),
});

export const ingestCursors = pgTable("ingest_cursors", {
  jurisdiction: text("jurisdiction").primaryKey(),
  /** Start time of the last scan that finished. Null until the first full scan completes. */
  lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
  /** A scan cut short by the time limit: resume it from nextPage with the same "since". */
  pendingSince: timestamp("pending_since", { withTimezone: true }),
  pendingStartedAt: timestamp("pending_started_at", { withTimezone: true }),
  nextPage: integer("next_page"),
});

export const digestRuns = pgTable("digest_runs", {
  id: serial("id").primaryKey(),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull(),
  billCount: integer("bill_count").notNull(),
});

export const digestRecipients = pgTable("digest_recipients", {
  email: text("email").primaryKey(), // stored lowercased
  addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Bill = typeof bills.$inferSelect;
