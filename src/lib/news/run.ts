import { and, asc, eq, lt, sql } from "drizzle-orm";
import { newsFeeds, newsItems, newsOutlets, type NewsFeed } from "@/db/schema";
import type { DB } from "@/db/types";
import type { FeedEntry } from "./feed";
import { aboutState, classifyStory, dedupeKey } from "./match";
import { COUNTY_FEEDS, NEWS_KINDS, bingQuery, countyQuery, googleQuery, oldBingQuery, oldCountyQuery, oldGoogleQuery } from "./sources";
import { isArticleLink, reputableOutlet, type OutletList } from "./outlets";

export type NewsRunSummary = { checked: number; added: number; failed: { feed: string; error: string }[]; skipped: number };

const MAX_AGE_MS = 14 * 86_400_000;
const KEEP_MS = 90 * 86_400_000;

/** Gaps between requests to one site that keep the free searches from refusing us. */
export const NEWS_SPACING_MS = { google: 2500, bing: 1000, reddit: 4000, bluesky: 500 } as const;

export const feedLabel = (f: Pick<NewsFeed, "state" | "place" | "kind">) =>
  `${f.place ? `${f.place}, ` : ""}${f.state} (${NEWS_KINDS.find((k) => k.key === f.kind)?.label ?? f.kind})`;

/** The county or city a statewide story is about, when it names one the site follows. */
function placeIn(state: string, text: string): string | null {
  const lower = text.toLowerCase();
  return COUNTY_FEEDS.find((c) => c.state === state && lower.includes(c.place.toLowerCase()))?.place ?? null;
}

export async function runNewsCheck(deps: {
  db: DB;
  read: (feed: NewsFeed) => Promise<FeedEntry[]>;
  now?: () => Date;
  budgetMs?: number;
  feedIds?: number[];
  /** Pause between two requests to the same site, so Google and Reddit don't refuse a burst. */
  spacingMs?: Partial<Record<NewsFeed["kind"], number>>;
  sleep?: (ms: number) => Promise<void>;
}): Promise<NewsRunSummary> {
  const { db, read } = deps;
  const now = deps.now ?? (() => new Date());
  const started = now().getTime();
  const budget = deps.budgetMs ?? 240_000;
  const summary: NewsRunSummary = { checked: 0, added: 0, failed: [], skipped: 0 };
  let feeds = await db.select().from(newsFeeds).where(eq(newsFeeds.active, true)).orderBy(sql`${newsFeeds.lastCheckedAt} asc nulls first`, asc(newsFeeds.id));
  if (deps.feedIds) feeds = (await db.select().from(newsFeeds)).filter((f) => deps.feedIds!.includes(f.id));

  const outlets: OutletList = await db.select({ name: newsOutlets.name, domain: newsOutlets.domain }).from(newsOutlets).where(eq(newsOutlets.active, true));
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const lastHit = new Map<string, number>();
  for (const feed of feeds) {
    if (now().getTime() - started > budget) {
      summary.skipped++;
      continue;
    }
    const gap = deps.spacingMs?.[feed.kind] ?? 0;
    const last = lastHit.get(feed.kind);
    if (gap && last !== undefined) {
      const wait = last + gap - Date.now();
      if (wait > 0) await sleep(wait);
    }
    lastHit.set(feed.kind, Date.now());
    const places = feed.place ? [feed.place] : COUNTY_FEEDS.filter((c) => c.state === feed.state).map((c) => c.place);
    // Statewide Bing, Reddit and Bluesky searches drift the most; Google honors the quoted state name.
    const mustName = !feed.place && feed.kind !== "google" && feed.kind !== "rss";
    const social = NEWS_KINDS.find((k) => k.key === feed.kind)?.social ?? false;
    try {
      const entries = await read(feed);
      let found = 0;
      for (const raw of entries) {
        if (raw.publishedAt && now().getTime() - raw.publishedAt.getTime() > MAX_AGE_MS) continue;
        // Reddit and Bluesky only point to articles: a post without an article link is skipped,
        // and the article is shown with its outlet, not the post.
        let e = raw;
        let foundVia: string | null = null;
        if (social) {
          if (!raw.link || !isArticleLink(raw.link)) continue;
          foundVia = raw.outlet;
          e = { ...raw, url: raw.link, outlet: null };
        }
        const outlet = reputableOutlet(outlets, e.outlet, e.url);
        if (!outlet) continue;
        const c = classifyStory(e.title, e.snippet);
        if (!c) continue;
        if (!aboutState({ state: feed.state, places, mustName }, e.title, e.snippet)) continue;
        const rows = await db
          .insert(newsItems)
          .values({
            feedId: feed.id,
            // The same headline from two feeds or syndicated papers is one story.
            dedupeKey: dedupeKey(e.title, null),
            url: e.url,
            title: e.title,
            outlet,
            foundVia,
            snippet: e.snippet?.slice(0, 800) ?? null,
            publishedAt: e.publishedAt,
            state: feed.state,
            place: feed.place ?? placeIn(feed.state, `${e.title} ${e.snippet ?? ""}`),
            medium: social ? "social" : "news",
            topics: c.topics,
            matchedTerms: c.matched,
            firstSeenAt: now(),
          })
          .onConflictDoNothing()
          .returning({ id: newsItems.id });
        found += rows.length;
      }
      summary.added += found;
      await db.update(newsFeeds).set({ lastCheckedAt: now(), lastError: null, lastFound: found }).where(eq(newsFeeds.id, feed.id));
    } catch (err) {
      const error = (err as Error).message.slice(0, 300);
      summary.failed.push({ feed: feedLabel(feed), error });
      await db.update(newsFeeds).set({ lastCheckedAt: now(), lastError: error }).where(eq(newsFeeds.id, feed.id));
    }
    summary.checked++;
  }
  // Keep three months; favorites stay.
  await db.delete(newsItems).where(and(lt(newsItems.firstSeenAt, new Date(now().getTime() - KEEP_MS)), eq(newsItems.favorite, false)));
  return summary;
}

/**
 * Applies the state and outlet checks to stories already stored (favorites stay), removes the
 * social posts stored before posts were used only to find articles, and moves the starting
 * searches still on their first wording to the current one. Returns how many stories were removed.
 */
export async function recheckStoredNews(db: DB): Promise<number> {
  const feeds = await db.select().from(newsFeeds);
  for (const f of feeds) {
    let query: string | null = null;
    if (f.kind === "bing" && !f.place && f.query === oldBingQuery(f.state)) query = bingQuery(f.state);
    if (f.kind === "google" && !f.place && f.query === oldGoogleQuery(f.state)) query = googleQuery(f.state);
    if (f.kind === "google" && f.place && f.query === oldCountyQuery(f.place, f.state)) query = countyQuery(f.place, f.state);
    if (query) await db.update(newsFeeds).set({ query }).where(eq(newsFeeds.id, f.id));
  }
  const outlets: OutletList = await db.select({ name: newsOutlets.name, domain: newsOutlets.domain }).from(newsOutlets).where(eq(newsOutlets.active, true));
  const byId = new Map(feeds.map((f) => [f.id, f]));
  const items = await db.select().from(newsItems).where(eq(newsItems.favorite, false));
  let removed = 0;
  for (const it of items) {
    const feed = it.feedId ? byId.get(it.feedId) : undefined;
    const place = feed?.place ?? null;
    const places = place ? [place] : COUNTY_FEEDS.filter((c) => c.state === it.state).map((c) => c.place);
    const mustName = !place && !!feed && feed.kind !== "google" && feed.kind !== "rss";
    const keep =
      classifyStory(it.title, it.snippet) !== null &&
      (it.medium === "news" || it.foundVia !== null) && reputableOutlet(outlets, it.outlet, it.url) !== null && aboutState({ state: it.state, places, mustName }, it.title, it.snippet);
    if (!keep) {
      await db.delete(newsItems).where(eq(newsItems.id, it.id));
      removed++;
    }
  }
  return removed;
}
