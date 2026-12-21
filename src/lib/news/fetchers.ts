import type { NewsFeed } from "@/db/schema";
import { parseFeed, type FeedEntry } from "./feed";

export type Fetcher = typeof fetch;
const UA = "StateElectionMonitor/1.0 (news reader)";
const TIMEOUT_MS = 15_000;

async function getText(f: Fetcher, url: string, headers: Record<string, string> = {}): Promise<string> {
  const res = await f(url, { headers: { "User-Agent": UA, Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*", ...headers }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`${new URL(url).hostname} answered ${res.status}`);
  return res.text();
}

export function feedUrl(feed: Pick<NewsFeed, "kind" | "query">): string | null {
  const q = encodeURIComponent(feed.query);
  switch (feed.kind) {
    case "google":
      return `https://news.google.com/rss/search?q=${encodeURIComponent(`${feed.query} when:14d`)}&hl=en-US&gl=US&ceid=US:en`;
    case "bing":
      return `https://www.bing.com/news/search?q=${q}&format=rss&qft=${encodeURIComponent('sortbydate="1"')}`;
    case "rss":
      return feed.query;
    case "reddit": {
      const [sub, words = "election"] = feed.query.split("|");
      return `https://www.reddit.com/r/${encodeURIComponent(sub.trim())}/search.rss?q=${encodeURIComponent(words.trim())}&restrict_sr=1&sort=new&t=month`;
    }
    default:
      return null;
  }
}

type BskyExternal = { uri?: string; title?: string; description?: string };
type BskyPost = {
  uri: string;
  author: { handle: string; displayName?: string };
  record: { text?: string; createdAt?: string; embed?: { external?: BskyExternal } };
  embed?: { external?: BskyExternal };
  indexedAt?: string;
};

/** Bluesky's public search refuses most anonymous requests, so it signs in with an app password when one is set. */
async function bluesky(f: Fetcher, query: string, env: Record<string, string | undefined>): Promise<FeedEntry[]> {
  const params = new URLSearchParams({ q: query, sort: "latest", limit: "50" });
  let base = "https://public.api.bsky.app";
  const headers: Record<string, string> = {};
  if (env.BLUESKY_HANDLE && env.BLUESKY_APP_PASSWORD) {
    const res = await f("https://bsky.social/xrpc/com.atproto.server.createSession", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier: env.BLUESKY_HANDLE, password: env.BLUESKY_APP_PASSWORD }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Bluesky sign-in failed (${res.status}). Check BLUESKY_HANDLE and BLUESKY_APP_PASSWORD.`);
    headers.Authorization = `Bearer ${((await res.json()) as { accessJwt: string }).accessJwt}`;
    base = "https://bsky.social";
  }
  const res = await f(`${base}/xrpc/app.bsky.feed.searchPosts?${params}`, { headers: { Accept: "application/json", ...headers }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (res.status === 403 || res.status === 401) throw new Error("Bluesky search needs a login: add BLUESKY_HANDLE and BLUESKY_APP_PASSWORD in Vercel.");
  if (!res.ok) throw new Error(`Bluesky answered ${res.status}`);
  const { posts } = (await res.json()) as { posts: BskyPost[] };
  return posts.map((p) => {
    const text = (p.record.text ?? "").replace(/\s+/g, " ").trim();
    const ext = p.embed?.external ?? p.record.embed?.external;
    const short = text.length > 180 ? `${text.slice(0, 177).replace(/\s+\S*$/, "")}…` : text;
    // A post sharing an article: the article's own headline and summary.
    const title = ext?.uri && ext.title ? ext.title.trim() : short;
    return {
      title,
      link: ext?.uri ?? null,
      url: `https://bsky.app/profile/${p.author.handle}/post/${p.uri.split("/").at(-1)}`,
      outlet: `@${p.author.handle} on Bluesky`,
      snippet: ext?.uri && ext.description ? ext.description.trim() : text.length > title.length ? text : null,
      publishedAt: p.record.createdAt ? new Date(p.record.createdAt) : p.indexedAt ? new Date(p.indexedAt) : null,
    };
  });
}

export async function readFeed(feed: Pick<NewsFeed, "kind" | "query">, opts: { fetch?: Fetcher; env?: Record<string, string | undefined> } = {}): Promise<FeedEntry[]> {
  const f = opts.fetch ?? fetch;
  if (feed.kind === "bluesky") return bluesky(f, feed.query, opts.env ?? process.env);
  const url = feedUrl(feed);
  if (!url) throw new Error(`Unknown feed type ${feed.kind}`);
  const entries = parseFeed(await getText(f, url));
  if (feed.kind === "reddit") {
    const sub = feed.query.split("|")[0].trim();
    return entries.map((e) => ({ ...e, outlet: `r/${sub} on Reddit` }));
  }
  return entries;
}
