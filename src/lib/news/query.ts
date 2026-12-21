import { and, arrayContains, count, desc, eq, gte, sql, type SQL } from "drizzle-orm";
import { newsItems } from "@/db/schema";
import type { DB } from "@/db/types";
import type { NewsTopic } from "./match";

export const NEW_DAYS = 7;

export async function listNews(
  db: DB,
  f: { state?: string; topic?: NewsTopic; medium?: "news" | "social"; favoritesOnly?: boolean; includeHidden?: boolean; limit?: number },
  now: Date = new Date(),
) {
  const conds: SQL[] = [];
  if (!f.includeHidden) conds.push(eq(newsItems.hidden, false));
  if (f.state) conds.push(eq(newsItems.state, f.state));
  if (f.topic) conds.push(arrayContains(newsItems.topics, [f.topic]));
  if (f.medium) conds.push(eq(newsItems.medium, f.medium));
  if (f.favoritesOnly) conds.push(eq(newsItems.favorite, true));
  const rows = await db
    .select()
    .from(newsItems)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(sql`coalesce(${newsItems.publishedAt}, ${newsItems.firstSeenAt})`))
    .limit(f.limit ?? 150);
  const since = new Date(now.getTime() - NEW_DAYS * 86_400_000);
  const [{ n }] = await db.select({ n: count() }).from(newsItems).where(and(eq(newsItems.hidden, false), gte(newsItems.firstSeenAt, since)));
  return { rows, newCount: n };
}

export async function listNewsStates(db: DB): Promise<string[]> {
  const rows = await db.selectDistinct({ s: newsItems.state }).from(newsItems).orderBy(newsItems.state);
  return rows.map((r) => r.s);
}

export async function setNewsHidden(db: DB, id: number, hidden: boolean) {
  await db.update(newsItems).set({ hidden }).where(eq(newsItems.id, id));
}

export async function setNewsFavorite(db: DB, id: number, favorite: boolean) {
  await db.update(newsItems).set({ favorite }).where(eq(newsItems.id, id));
}
