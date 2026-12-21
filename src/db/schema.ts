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

export const termType = pgEnum("term_type", ["include", "exclude", "subject", "priority"]);

/** party: as the source gives it ("Republican", "Democratic", "R"...), when known. */
export type Sponsor = { name: string; primary: boolean; party?: string };

/** One step in a bill's history. chamber: "upper", "lower" or a body's name, when known. */
export type BillAction = { date: string; description: string; chamber?: string };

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
  /** Null for bills found by a backup source (LegiScan or a legislature's website). */
  openstatesUrl: text("openstates_url"),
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
  /** Where the record came from: openstates, legiscan (backup for every state) or web (Firecrawl backup for target states). */
  source: text("source").notNull().default("openstates"),
  /** Full action history, oldest first. Null until it has been loaded for this bill. */
  actions: jsonb("actions").$type<BillAction[]>(),
  /** Starred by the team to keep an eye on. */
  favorite: boolean("favorite").notNull().default(false),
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

/** Last run of each backup source per state (source: legiscan). */
export const backupChecks = pgTable(
  "backup_checks",
  {
    source: text("source").notNull(),
    jurisdiction: text("jurisdiction").notNull(),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
    lastError: text("last_error"),
    lastFound: integer("last_found"),
  },
  (t) => [unique().on(t.source, t.jurisdiction)],
);

/** Legislature pages read with Firecrawl when Open States and LegiScan have both been down for a target state. */
export const billPages = pgTable("bill_pages", {
  id: serial("id").primaryKey(),
  state: text("state").notNull(),
  name: text("name").notNull(),
  /** May contain {year} (current year) or {oddyear} (first year of the two-year session). */
  url: text("url").notNull(),
  active: boolean("active").notNull().default(true),
  lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
  lastError: text("last_error"),
  lastFound: integer("last_found"),
});

export type BillPage = typeof billPages.$inferSelect;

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

// ---- Meetings (election board meeting schedules, read via Firecrawl) ----

/** election: runs elections · certification: canvass/ballot language · general: county board that also handles elections */
export const sourceKind = pgEnum("source_kind", ["election", "certification", "general"]);

export const meetingSources = pgTable("meeting_sources", {
  id: serial("id").primaryKey(),
  state: text("state").notNull(),
  name: text("name").notNull(),
  url: text("url").notNull(),
  kind: sourceKind("kind").notNull(),
  /** Official second source (page or feed), read only when the main one fails. It can add meetings but never removes them. */
  backupUrl: text("backup_url"),
  /** Which source the last successful check used: main or backup. */
  lastVia: text("last_via"),
  active: boolean("active").notNull().default(true),
  lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
  lastError: text("last_error"),
  lastFound: integer("last_found"),
});

export const meetings = pgTable(
  "meetings",
  {
    id: serial("id").primaryKey(),
    sourceId: integer("source_id")
      .notNull()
      .references(() => meetingSources.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    date: date("date").notNull(),
    time: text("time"),
    location: text("location"),
    agendaUrl: text("agenda_url"),
    detailUrl: text("detail_url"),
    /** For general county boards: the election items on the agenda, or a note to check it. */
    electionItems: text("election_items"),
    /** meeting, training or deadline (calendars mix all three). */
    entryType: text("entry_type").notNull().default("meeting"),
    /** main: from the board's main source; backup: added from its backup source while the main one was down. */
    via: text("via").notNull().default("main"),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique().on(t.sourceId, t.date, t.title)],
);

export type MeetingSource = typeof meetingSources.$inferSelect;
export type Meeting = typeof meetings.$inferSelect;

// ---- Notices (proposed election rules and other comment opportunities, read via Firecrawl) ----

export const noticeSources = pgTable("notice_sources", {
  id: serial("id").primaryKey(),
  state: text("state").notNull(),
  name: text("name").notNull(),
  /** May contain {year}, replaced with the current year when the page is checked. */
  url: text("url").notNull(),
  active: boolean("active").notNull().default(true),
  lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
  lastError: text("last_error"),
  lastFound: integer("last_found"),
});

export const notices = pgTable(
  "notices",
  {
    id: serial("id").primaryKey(),
    sourceId: integer("source_id")
      .notNull()
      .references(() => noticeSources.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    agency: text("agency"),
    /** e.g. Proposed rule, Scope statement, Guidance document, AG opinion request, Procedures manual draft */
    noticeType: text("notice_type"),
    summary: text("summary"),
    publishedDate: date("published_date"),
    commentDeadline: date("comment_deadline"),
    hearingDate: date("hearing_date"),
    url: text("url"),
    /** How to comment, read from the notice itself: time of day the period closes (e.g. "5:00 p.m."). */
    commentTime: text("comment_time"),
    /** How to submit (e.g. "Email or mail written comments to Jane Doe, Elections Division, PO Box 2973, Madison WI"). */
    commentHow: text("comment_how"),
    commentEmail: text("comment_email"),
    /** An online comment form or portal. */
    commentUrl: text("comment_url"),
    /** Time and place of the hearing, and how to attend or testify. */
    hearingDetails: text("hearing_details"),
    /** When the notice itself was last read for comment details (null: not yet). */
    detailsCheckedAt: timestamp("details_checked_at", { withTimezone: true }),
    hidden: boolean("hidden").notNull().default(false),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique().on(t.sourceId, t.title)],
);

export type NoticeSource = typeof noticeSources.$inferSelect;
export type Notice = typeof notices.$inferSelect;

// ---- Local news (free news feeds and social posts about election administration) ----

/** google: Google News search · bing: Bing News search · rss: any RSS/Atom feed · reddit: subreddit search · bluesky: post search */
export const newsFeeds = pgTable("news_feeds", {
  id: serial("id").primaryKey(),
  state: text("state").notNull(),
  /** County or city the feed is about; null for statewide. */
  place: text("place"),
  kind: text("kind").notNull(),
  /** Search words for google, bing, reddit and bluesky; the feed address for rss. reddit: "subreddit|words". */
  query: text("query").notNull(),
  active: boolean("active").notNull().default(true),
  lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
  lastError: text("last_error"),
  lastFound: integer("last_found"),
});

export const newsItems = pgTable("news_items", {
  id: serial("id").primaryKey(),
  feedId: integer("feed_id").references(() => newsFeeds.id, { onDelete: "set null" }),
  /** Lowercased headline and outlet without punctuation: the same story from two feeds is stored once. */
  dedupeKey: text("dedupe_key").notNull().unique(),
  url: text("url").notNull(),
  title: text("title").notNull(),
  outlet: text("outlet"),
  snippet: text("snippet"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  state: text("state").notNull(),
  place: text("place"),
  /** news: from a news search or feed · social: an article link found in a Reddit or Bluesky post */
  medium: text("medium").notNull().default("news"),
  /** For articles found through a post: where, e.g. "r/wisconsin". */
  foundVia: text("found_via"),
  topics: text("topics").array().notNull().default([]),
  matchedTerms: text("matched_terms").array().notNull().default([]),
  hidden: boolean("hidden").notNull().default(false),
  favorite: boolean("favorite").notNull().default(false),
  firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
});

/** News outlets whose stories Local News shows. Matched on outlet name or web address. */
export const newsOutlets = pgTable("news_outlets", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  /** e.g. jsonline.com; matches the story's address and subdomains. */
  domain: text("domain"),
  active: boolean("active").notNull().default(true),
});

export type NewsOutlet = typeof newsOutlets.$inferSelect;
export type NewsFeed = typeof newsFeeds.$inferSelect;
export type NewsItem = typeof newsItems.$inferSelect;
