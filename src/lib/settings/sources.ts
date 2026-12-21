import { eq } from "drizzle-orm";
import { meetingSources } from "@/db/schema";
import type { DB } from "@/db/types";
import { JURISDICTIONS } from "@/lib/openstates/jurisdictions";
import { FEDERAL } from "@/lib/federal/register";

/** States plus "Federal" (federal agencies and congressional committees). */
const PLACES: readonly string[] = [...JURISDICTIONS, FEDERAL];
import type { SourceKind } from "@/lib/meetings/sources";

export async function addSource(db: DB, s: { state: string; name: string; url: string; kind: SourceKind }) {
  const name = s.name.trim();
  if (!name) throw new Error("Enter a name for this board.");
  if (!PLACES.includes(s.state)) throw new Error("Pick a state.");
  let url: URL;
  try {
    url = new URL(s.url.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error();
  } catch {
    throw new Error("Enter the meeting page's full web address, starting with https://");
  }
  if (!["election", "certification", "general"].includes(s.kind)) throw new Error("Pick a type.");
  await db.insert(meetingSources).values({ state: s.state, name, url: url.toString(), kind: s.kind });
}

/** Sets or clears a meeting page's backup source (a page or feed read only when the main one fails). */
export async function setSourceBackup(db: DB, id: number, backupUrl: string) {
  const raw = backupUrl.trim();
  if (!raw) {
    await db.update(meetingSources).set({ backupUrl: null }).where(eq(meetingSources.id, id));
    return;
  }
  let url: URL;
  try {
    url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error();
  } catch {
    throw new Error("Enter the backup's full web address, starting with https://");
  }
  const [src] = await db.select({ url: meetingSources.url }).from(meetingSources).where(eq(meetingSources.id, id));
  if (src && src.url === url.toString()) throw new Error("The backup has to be a different page from the main one.");
  await db.update(meetingSources).set({ backupUrl: url.toString() }).where(eq(meetingSources.id, id));
}

export async function setSourceActive(db: DB, id: number, active: boolean) {
  await db.update(meetingSources).set({ active }).where(eq(meetingSources.id, id));
}

export async function removeSource(db: DB, id: number) {
  await db.delete(meetingSources).where(eq(meetingSources.id, id));
}

// ---- Notice pages ----
import { noticeSources } from "@/db/schema";

export async function addNoticeSource(db: DB, s: { state: string; name: string; url: string }) {
  const name = s.name.trim();
  if (!name) throw new Error("Enter a name for this page.");
  if (!PLACES.includes(s.state)) throw new Error("Pick a state.");
  const raw = s.url.trim();
  try {
    const url = new URL(raw.replaceAll("{year}", "2000"));
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error();
  } catch {
    throw new Error("Enter the page's full web address, starting with https://");
  }
  await db.insert(noticeSources).values({ state: s.state, name, url: raw });
}

export async function setNoticeSourceActive(db: DB, id: number, active: boolean) {
  await db.update(noticeSources).set({ active }).where(eq(noticeSources.id, id));
}

export async function removeNoticeSource(db: DB, id: number) {
  await db.delete(noticeSources).where(eq(noticeSources.id, id));
}

// ---- Legislature pages for the bill backup (target states only) ----
import { billPages } from "@/db/schema";
import { TARGET_STATES } from "@/lib/backup/pages";

export async function addBillPage(db: DB, s: { state: string; name: string; url: string }) {
  const name = s.name.trim();
  if (!name) throw new Error("Enter a name for this page.");
  if (!(TARGET_STATES as readonly string[]).includes(s.state)) throw new Error("Pick one of the target states.");
  const raw = s.url.trim();
  try {
    const url = new URL(raw.replaceAll("{year}", "2000").replaceAll("{oddyear}", "1999"));
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error();
  } catch {
    throw new Error("Enter the page's full web address, starting with https://");
  }
  await db.insert(billPages).values({ state: s.state, name, url: raw });
}

export async function setBillPageActive(db: DB, id: number, active: boolean) {
  await db.update(billPages).set({ active }).where(eq(billPages.id, id));
}

export async function removeBillPage(db: DB, id: number) {
  await db.delete(billPages).where(eq(billPages.id, id));
}

import { newsFeeds } from "@/db/schema";
import { NEWS_KINDS, type NewsKind } from "@/lib/news/sources";

export async function addNewsFeed(db: DB, f: { state: string; place: string; kind: string; query: string }) {
  if (!(JURISDICTIONS as readonly string[]).includes(f.state)) throw new Error("Pick a state.");
  if (!NEWS_KINDS.some((k) => k.key === f.kind)) throw new Error("Pick a feed type.");
  const query = f.query.trim();
  if (!query) throw new Error("Enter search words or a feed address.");
  if (f.kind === "rss") {
    try {
      const u = new URL(query);
      if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error();
    } catch {
      throw new Error("Enter the feed's full web address, starting with https://");
    }
  }
  if (f.kind === "reddit" && !/^[A-Za-z0-9_]+\|.+/.test(query)) throw new Error("For Reddit, enter subreddit|search words, e.g. wisconsin|election OR ballot");
  await db.insert(newsFeeds).values({ state: f.state, place: f.place.trim() || null, kind: f.kind as NewsKind, query });
}

export async function setNewsFeedActive(db: DB, id: number, active: boolean) {
  await db.update(newsFeeds).set({ active }).where(eq(newsFeeds.id, id));
}

export async function removeNewsFeed(db: DB, id: number) {
  await db.delete(newsFeeds).where(eq(newsFeeds.id, id));
}

import { newsOutlets } from "@/db/schema";

/** Adds a reputable outlet for Local News. The web address is optional but makes matching surer. */
export async function addNewsOutlet(db: DB, o: { name: string; domain: string }) {
  const name = o.name.trim();
  if (!name) throw new Error("Enter the outlet's name as news searches show it, e.g. Milwaukee Journal Sentinel.");
  let domain: string | null = o.domain.trim().toLowerCase() || null;
  if (domain) {
    domain = domain.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) throw new Error("Enter the web address like jsonline.com, or leave it empty.");
  }
  const rows = await db.insert(newsOutlets).values({ name, domain }).onConflictDoNothing().returning({ id: newsOutlets.id });
  if (!rows.length) throw new Error(`${name} is already on the list.`);
}

export async function setNewsOutletActive(db: DB, id: number, active: boolean) {
  await db.update(newsOutlets).set({ active }).where(eq(newsOutlets.id, id));
}

export async function removeNewsOutlet(db: DB, id: number) {
  await db.delete(newsOutlets).where(eq(newsOutlets.id, id));
}
