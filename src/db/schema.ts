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
  primaryKey,
  unique,
} from "drizzle-orm/pg-core";

export const TRIAGE_STATUSES = ["New", "Watching", "Letter", "Testify", "No action"] as const;
export type TriageStatus = (typeof TRIAGE_STATUSES)[number];

export const triageStatus = pgEnum("triage_status", TRIAGE_STATUSES);
export const termType = pgEnum("term_type", ["include", "exclude", "subject"]);
export const userRole = pgEnum("user_role", ["admin", "member"]);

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
});

export const triage = pgTable("triage", {
  billId: text("bill_id")
    .primaryKey()
    .references(() => bills.id, { onDelete: "cascade" }),
  status: triageStatus("status").notNull().default("New"),
  hearingDate: date("hearing_date"),
  notes: text("notes").notNull().default(""),
  updatedBy: text("updated_by"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const triageHistory = pgTable("triage_history", {
  id: serial("id").primaryKey(),
  billId: text("bill_id")
    .notNull()
    .references(() => bills.id, { onDelete: "cascade" }),
  status: triageStatus("status").notNull(),
  hearingDate: date("hearing_date"),
  notes: text("notes").notNull(),
  changedBy: text("changed_by").notNull(),
  changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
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
  lastSuccessAt: timestamp("last_success_at", { withTimezone: true }).notNull(),
});

export const digestRuns = pgTable("digest_runs", {
  id: serial("id").primaryKey(),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull(),
  billCount: integer("bill_count").notNull(),
});

// Users: Auth.js adapter shape plus role and digest opt-in. Email is stored lowercased.
export const users = pgTable("user", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").notNull().unique(),
  emailVerified: timestamp("emailVerified", { mode: "date" }),
  image: text("image"),
  role: userRole("role").notNull().default("member"),
  digestOptIn: boolean("digest_opt_in").notNull().default(true),
});

export const accounts = pgTable(
  "account",
  {
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("providerAccountId").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerAccountId] })],
);

export const sessions = pgTable("session", {
  sessionToken: text("sessionToken").primaryKey(),
  userId: text("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
});

export const verificationTokens = pgTable(
  "verificationToken",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.identifier, t.token] })],
);

export type Bill = typeof bills.$inferSelect;
export type Triage = typeof triage.$inferSelect;
export type User = typeof users.$inferSelect;
