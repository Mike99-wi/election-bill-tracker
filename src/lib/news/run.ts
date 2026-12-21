import { and, asc, eq, lt, sql } from "drizzle-orm";
import { newsFeeds, newsItems, type NewsFeed } from "@/db/schema";
import type { DB } from "@/db/types";
import type { FeedEntry } from "./feed";
import { classifyStory, dedupeKey } from "./match";
import { COUNTY_FEEDS, NEWS_KINDS } from "./sources";

export type NewsRunSummary = { checked: number; added: number; failed: { feed: string; error: string }[]; skipped: number };

const MAX_AGE_MS = 14 * 86_400_000;
const KEEP_MS = 90 * 86_400_000;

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
}): Promise<NewsRunSummary> {
  const { db, read } = deps;
  const now = deps.now ?? (() => new Date());
  const started = now().getTime();
  const budget = deps.budgetMs ?? 240_000;
  const summary: NewsRunSummary = { checked: 0, added: 0, failed: [], skipped: 0 };
  let feeds = await db.select().from(newsFeeds).where(eq(newsFeeds.active, true)).orderBy(sql`${newsFeeds.lastCheckedAt} asc nulls first`, asc(newsFeeds.id));
  if (deps.feedIds) feeds = (await db.select().from(newsFeeds)).filter((f) => deps.feedIds!.includes(f.id));

  for (const feed of feeds) {
    if (now().getTime() - started > budget) {
      summary.skipped++;
      continue;
    }
    const social = NEWS_KINDS.find((k) => k.key === feed.kind)?.social ?? false;
    try {
      const entries = await read(feed);
      let found = 0;
      for (const e of entries) {
        if (e.publishedAt && now().getTime() - e.publishedAt.getTime() > MAX_AGE_MS) continue;
        const c = classifyStory(e.title, e.snippet);
        if (!c) continue;
        const rows = await db
          .insert(newsItems)
          .values({
            feedId: feed.id,
            // News: the same headline from two feeds or syndicated papers is one story.
            dedupeKey: dedupeKey(e.title, social ? e.outlet : null),
            url: e.url,
            title: e.title,
            outlet: e.outlet,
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
