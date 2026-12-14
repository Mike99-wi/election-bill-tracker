/**
 * Reads meetings from feeds agencies publish for automated readers, without Firecrawl (no credits):
 * - Legistar boards (*.legistar.com) through Legistar's public web API
 * - RSS feeds (CivicPlus RSSFeed.aspx calendars and agenda centers, WordPress /feed/ pages, other .rss/.xml feeds)
 */
import type { ExtractedMeeting } from "./firecrawl";
import { isElectionAgendaItem } from "@/lib/filter/election";

const DAY = 86_400_000;
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

export function legistarTarget(url: string): { client: string; bodyId: number | null } | null {
  try {
    const u = new URL(url);
    const m = u.hostname.match(/^([a-z0-9-]+)\.legistar\.com$/i);
    if (!m || m[1].toLowerCase() === "webapi") return null;
    const id = /DepartmentDetail\.aspx$/i.test(u.pathname) ? Number(u.searchParams.get("ID")) : NaN;
    return { client: m[1].toLowerCase(), bodyId: Number.isFinite(id) && id > 0 ? id : null };
  } catch {
    return null;
  }
}

export const isFeedUrl = (url: string) => /RSSFeed\.aspx|Feed\.ashx|\/feed\/?(?:\?.*)?$|\.(?:rss|xml)(?:\?.*)?$/i.test(url);

/** Whether a page is read from a feed (free) rather than through Firecrawl. */
export const readsFromFeed = (url: string) =>
  Boolean(legistarTarget(url)) || isFeedUrl(url) || /^https:\/\/www\.federalregister\.gov\/api\//i.test(url);


type LegistarEvent = {
  EventId: number; EventBodyName: string; EventDate: string; EventTime: string | null; EventLocation: string | null;
  EventAgendaFile: string | null; EventInSiteURL: string | null; EventComment: string | null; EventAgendaStatusName?: string | null;
};

export async function readLegistar(
  target: { client: string; bodyId: number | null },
  today: Date,
  opts: { fetch?: typeof fetch; agendaItems: boolean },
): Promise<ExtractedMeeting[]> {
  const doFetch = opts.fetch ?? fetch;
  const from = new Date(today.getTime() - 30 * DAY).toISOString().slice(0, 10);
  const to = new Date(today.getTime() + 120 * DAY).toISOString().slice(0, 10);
  const filter = [`EventDate ge datetime'${from}'`, `EventDate lt datetime'${to}'`, target.bodyId ? `EventBodyId eq ${target.bodyId}` : null]
    .filter(Boolean)
    .join(" and ");
  const base = `https://webapi.legistar.com/v1/${target.client}`;
  const res = await doFetch(`${base}/events?$filter=${encodeURIComponent(filter)}&$orderby=EventDate`);
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(/SQL Server|timed out/i.test(body) ? `Legistar ${res.status}: its database timed out` : `Legistar ${res.status}`);
  }
  const events = (await res.json()) as LegistarEvent[];
  if (!Array.isArray(events)) throw new Error("Legistar returned something unexpected");
  const soon = new Date(today.getTime() + 60 * DAY).toISOString().slice(0, 10);
  const out: ExtractedMeeting[] = [];
  for (const e of events) {
    const date = e.EventDate?.slice(0, 10);
    if (!date || !e.EventBodyName) continue;
    if (/cancel/i.test(`${e.EventComment ?? ""} ${e.EventAgendaStatusName ?? ""}`)) continue;
    let electionItems: string | null = null;
    // For county commissions, read the agenda's item titles (also free) and keep the election ones.
    if (opts.agendaItems && date >= from && date <= soon) {
      const r = await doFetch(`${base}/events/${e.EventId}/eventitems`);
      if (r.ok) {
        const items = (await r.json()) as { EventItemTitle?: string | null }[];
        const hits = items.map((i) => i.EventItemTitle?.replace(/\s+/g, " ").trim() ?? "").filter((t) => t && isElectionAgendaItem(t));
        electionItems = hits.length ? hits.slice(0, 5).map((t) => (t.length > 200 ? `${t.slice(0, 197)}…` : t)).join("; ") : null;
      }
    }
    out.push({
      title: `${e.EventBodyName} meeting`,
      date,
      time: e.EventTime?.trim() || null,
      location: e.EventLocation?.replace(/\s+/g, " ").trim() || null,
      agendaUrl: e.EventAgendaFile || null,
      detailUrl: e.EventInSiteURL || null,
      electionItems,
      entryType: "meeting",
    });
  }
  return out;
}

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#0*38;|&amp;/g, "&")
    .replace(/&#8211;|&ndash;/g, "–")
    .replace(/&#8217;|&rsquo;/g, "’")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();

const tag = (xml: string, name: string) => {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return m ? decode(m[1]) : null;
};

const pad = (n: number) => String(n).padStart(2, "0");

/** Every meeting day written in the text: "December 2, 2026", "Nov. 17 & 19, 2026", "12/10/2026". */
export function datesInText(text: string): string[] {
  const out: string[] = [];
  const named = /\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})((?:\s*(?:,|&|and)\s*\d{1,2})*)(?:st|nd|rd|th)?,?\s+(\d{4})\b/gi;
  for (const m of text.matchAll(named)) {
    const mo = MONTHS.findIndex((x) => x.startsWith(m[1].toLowerCase().slice(0, 3))) + 1;
    const days = [m[2], ...(m[3].match(/\d{1,2}/g) ?? [])].map(Number);
    for (const d of days) if (d >= 1 && d <= 31) out.push(`${m[4]}-${pad(mo)}-${pad(d)}`);
  }
  for (const m of text.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g)) {
    out.push(`${m[3]}-${pad(Number(m[1]))}-${pad(Number(m[2]))}`);
  }
  return [...new Set(out)].filter((d) => !Number.isNaN(Date.parse(d)));
}

const timeIn = (text: string) => text.match(/\b(\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?))/i)?.[1].replace(/\s+/g, " ") ?? null;

/** Reads an RSS feed. The meeting day comes from the item's title (or, failing that, its text), never the post date. */
export async function readRss(url: string, opts: { fetch?: typeof fetch } = {}): Promise<ExtractedMeeting[]> {
  const res = await (opts.fetch ?? fetch)(url, { headers: { Accept: "application/rss+xml, application/xml, text/xml" } });
  if (!res.ok) throw new Error(`Feed returned ${res.status}`);
  const xml = await res.text();
  if (!/<rss|<feed|<channel/i.test(xml)) throw new Error("That address isn't an RSS feed");
  const out: ExtractedMeeting[] = [];
  for (const item of xml.match(/<item[\s>][\s\S]*?<\/item>|<entry[\s>][\s\S]*?<\/entry>/gi) ?? []) {
    const rawTitle = tag(item, "title");
    if (!rawTitle) continue;
    const description = tag(item, "description") ?? tag(item, "summary") ?? "";
    const eventDates = tag(item, "calendarEvent:EventDates") ?? "";
    let dates = datesInText(`${eventDates} ${rawTitle}`);
    if (!dates.length) dates = datesInText(description).slice(0, 1);
    if (!dates.length) continue;
    const link = tag(item, "link") ?? item.match(/<link[^>]*href="([^"]+)"/i)?.[1] ?? null;
    const title = rawTitle
      .replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:\s*(?:,|&|and)\s*\d{1,2})*(?:st|nd|rd|th)?,?\s+\d{4},?/gi, "")
      .replace(/^[\s–—:,-]+|[\s–—:,-]+$/g, "")
      .replace(/\s{2,}/g, " ") || rawTitle;
    const location = tag(item, "calendarEvent:Location");
    const time = tag(item, "calendarEvent:EventTimes") ?? timeIn(description);
    for (const date of dates) {
      out.push({ title, date, time, location, agendaUrl: null, detailUrl: link, electionItems: null });
    }
  }
  return out.filter((m) => !/cancel/i.test(m.title));
}

/**
 * The page a person should land on for a source address: feeds and data addresses (RSS, Federal Register API)
 * aren't readable pages, so they're turned into the agency's matching web page.
 */
export function humanPageUrl(url: string): string {
  try {
    const u = new URL(url);
    if (u.hostname === "www.federalregister.gov" && u.pathname.startsWith("/api/")) {
      const q = new URLSearchParams();
      for (const [k, v] of u.searchParams) if (k.startsWith("conditions[")) q.append(k, v);
      return `https://www.federalregister.gov/documents/search?${q.toString()}`;
    }
    if (/\/RSSFeed\.aspx$/i.test(u.pathname)) {
      const mod = u.searchParams.get("ModID");
      const cid = u.searchParams.get("CID")?.match(/-(\d+)$/)?.[1];
      if (mod === "58") return `${u.origin}/calendar.aspx${cid ? `?CID=${cid}` : ""}`;
      if (mod === "65") return `${u.origin}/AgendaCenter`;
      return u.origin;
    }
    if (/\/feed\/?$/i.test(u.pathname)) return `${u.origin}${u.pathname.replace(/feed\/?$/i, "")}`;
    return url;
  } catch {
    return url;
  }
}
