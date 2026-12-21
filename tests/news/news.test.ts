import { describe, it, expect } from "vitest";
import { parseFeed } from "@/lib/news/feed";
import { classifyStory, isResultsStory } from "@/lib/news/match";
import { runNewsCheck } from "@/lib/news/run";
import { feedUrl } from "@/lib/news/fetchers";
import { listNews } from "@/lib/news/query";
import { createTestDb } from "../helpers/testDb";
import { newsFeeds, newsItems, newsOutlets } from "@/db/schema";

const GOOGLE = `<?xml version="1.0"?><rss><channel>
<item><title>Washoe County registrar hires 200 poll workers for spring - Reno Gazette Journal</title>
<link>https://news.google.com/rss/articles/abc</link><pubDate>Fri, 18 Dec 2026 15:00:00 GMT</pubDate>
<description>&lt;a href="x"&gt;Washoe County registrar hires 200 poll workers for spring&lt;/a&gt;&amp;nbsp;&amp;nbsp;&lt;font color="#6f6f6f"&gt;Reno Gazette Journal&lt;/font&gt;</description>
<source url="https://www.rgj.com">Reno Gazette Journal</source></item>
<item><title><![CDATA[Smith wins county commission race - Daily Example]]></title><link>https://news.google.com/rss/articles/def</link>
<pubDate>Fri, 18 Dec 2026 15:00:00 GMT</pubDate><source url="x">Daily Example</source></item>
</channel></rss>`;

const BING = `<rss><channel><item><title>Clerk explains new absentee ballot drop boxes</title>
<link>http://www.bing.com/news/apiclick.aspx?ref=FexRss&amp;aid=&amp;tid=1&amp;url=https%3a%2f%2fexample.com%2fstory&amp;c=1</link>
<description>The Dane County clerk said drop boxes will be emptied daily.</description><pubDate>Sat, 19 Dec 2026 10:00:00 GMT</pubDate>
<News:Source>Example Journal</News:Source></item></channel></rss>`;

const REDDIT = `<feed><entry><title>Our county clerk is purging the voter rolls?</title><link href="https://www.reddit.com/r/wisconsin/comments/1"/>
<updated>2026-12-19T10:00:00+00:00</updated><content type="html">&lt;p&gt;Got a letter about list maintenance&lt;/p&gt; submitted by /u/someone</content></entry></feed>`;

describe("feed parsing", () => {
  it("reads Google News, strips the outlet from the title", () => {
    const [a] = parseFeed(GOOGLE);
    expect(a).toMatchObject({ title: "Washoe County registrar hires 200 poll workers for spring", outlet: "Reno Gazette Journal", snippet: null });
    expect(a.publishedAt?.toISOString()).toBe("2026-12-18T15:00:00.000Z");
  });
  it("reads Bing News and unwraps its click link", () => {
    expect(parseFeed(BING)[0]).toMatchObject({ url: "https://example.com/story", outlet: "Example Journal", snippet: "The Dane County clerk said drop boxes will be emptied daily." });
  });
  it("reads Reddit's Atom feed", () => {
    expect(parseFeed(REDDIT)[0]).toMatchObject({ title: "Our county clerk is purging the voter rolls?", url: "https://www.reddit.com/r/wisconsin/comments/1", snippet: "Got a letter about list maintenance" });
  });
  it("builds search addresses", () => {
    expect(feedUrl({ kind: "reddit", query: "wisconsin|election OR ballot" })).toContain("/r/wisconsin/search.rss?q=election%20OR%20ballot&restrict_sr=1");
    expect(feedUrl({ kind: "google", query: "\"Ohio\" clerk" })).toContain("news.google.com/rss/search?q=%22Ohio%22%20clerk%20when%3A14d");
  });
});

describe("what counts", () => {
  it("keeps election administration stories with their topics", () => {
    expect(classifyStory("Washoe County registrar hires 200 poll workers", null)?.topics).toEqual(expect.arrayContaining(["administration", "officials"]));
    expect(classifyStory("County board approves new ballot tabulators", null)?.topics).toContain("equipment");
    expect(classifyStory("Clerk explains new absentee ballot drop boxes", null)?.topics).toContain("voting");
    expect(classifyStory("Board certifies November election results after canvass", null)?.topics).toContain("canvass");
  });
  it("leaves out results and race coverage", () => {
    expect(isResultsStory("Smith wins county commission race")).toBe(true);
    expect(isResultsStory("Election results: Jones leads in District 4")).toBe(true);
    expect(classifyStory("Smith wins county commission race", null)).toBeNull();
    expect(isResultsStory("Board certifies November election results after canvass")).toBe(false);
  });
  it("leaves out stories with no election administration in them", () => {
    expect(classifyStory("County board approves road budget", null)).toBeNull();
    expect(classifyStory("Judge sentences man in robbery case", null)).toBeNull();
  });
});

describe("runNewsCheck", () => {
  it("stores matching stories once, skips old ones and records failures", async () => {
    const db = await createTestDb();
    await db.insert(newsOutlets).values({ name: "Reno Gazette Journal", domain: "rgj.com" });
    const [g] = await db.insert(newsFeeds).values({ state: "Nevada", place: null, kind: "google", query: "Nevada" }).returning();
    const [b] = await db.insert(newsFeeds).values({ state: "Nevada", place: "Washoe County", kind: "google", query: "Washoe" }).returning();
    const [bad] = await db.insert(newsFeeds).values({ state: "Nevada", place: null, kind: "reddit", query: "Nevada|vote" }).returning();
    const now = () => new Date("2026-12-20T12:00:00Z");
    const old = GOOGLE.replace(/<\/channel>/, `<item><title>Clerk retires after poll worker shortage - Old News</title><link>x</link><pubDate>Mon, 01 Jun 2026 00:00:00 GMT</pubDate></item></channel>`);
    const r = await runNewsCheck({
      db, now,
      read: async (f) => {
        if (f.id === bad.id) throw new Error("www.reddit.com answered 403");
        return parseFeed(f.id === g.id ? old : GOOGLE);
      },
    });
    expect(r.added).toBe(1);
    expect(r.failed).toEqual([{ feed: "Nevada (Reddit)", error: "www.reddit.com answered 403" }]);
    const items = await db.select().from(newsItems);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ state: "Nevada", place: "Washoe County", medium: "news" });
    expect(b.id).toBeGreaterThan(0);
    const { rows, newCount } = await listNews(db, { topic: "officials" }, now());
    expect(rows).toHaveLength(1);
    expect(newCount).toBe(1);
  });
});

describe("aboutState", () => {
  it("drops stories from other states and countries when the search drifts", async () => {
    const { aboutState } = await import("@/lib/news/match");
    const wi = { state: "Wisconsin", places: ["Milwaukee", "Dane County"], mustName: true };
    expect(aboutState(wi, "House Dems eye same-day voter registration", "Democrats in the Delaware House have proposed")).toBe(false);
    expect(aboutState(wi, "UP CEO inspects voter registration drive in Meerut")).toBe(false);
    expect(aboutState(wi, "Wisconsin Elections Commission finds probable cause")).toBe(true);
    expect(aboutState(wi, "Milwaukee election officials train poll workers")).toBe(true);
  });
  it("keeps county stories that don't name the state, but not ones about another state", async () => {
    const { aboutState } = await import("@/lib/news/match");
    const berks = { state: "Pennsylvania", places: ["Berks County"], mustName: false };
    expect(aboutState(berks, "Michigan voters approve ballot initiative; lawsuit filed")).toBe(false);
    expect(aboutState(berks, "County election board certifies the vote")).toBe(true);
    const delco = { state: "Pennsylvania", places: ["Delaware County"], mustName: false };
    expect(aboutState(delco, "Delaware County election board meets")).toBe(true);
    const ohio = { state: "Ohio", places: ["Franklin County"], mustName: false };
    expect(aboutState(ohio, "Remaining three Lucas County Board of Elections members resign")).toBe(true);
  });
});

describe("reputable outlets and posts as article finders", () => {
  it("keeps listed outlets and local stations, drops others", async () => {
    const { reputableOutlet } = await import("@/lib/news/outlets");
    const list = [{ name: "Milwaukee Journal Sentinel", domain: "jsonline.com" }, { name: "Votebeat", domain: "votebeat.org" }];
    expect(reputableOutlet(list, "Milwaukee Journal Sentinel", "https://news.google.com/x")).toBe("Milwaukee Journal Sentinel");
    expect(reputableOutlet(list, null, "https://www.jsonline.com/story/1")).toBe("Milwaukee Journal Sentinel");
    expect(reputableOutlet(list, "WTOL", "https://news.google.com/x")).toBe("WTOL");
    expect(reputableOutlet(list, "KSAT 12", "https://news.google.com/x")).toBe("KSAT 12");
    expect(reputableOutlet(list, "Some Patriot Blog", "https://patriotblog.example/x")).toBeNull();
    expect(reputableOutlet(list, "The Pioneer on MSN", "https://www.msn.com/x")).toBeNull();
  });

  it("stores the article a Reddit post links to, from a listed outlet, and never the post", async () => {
    const db = await createTestDb();
    await db.insert(newsOutlets).values({ name: "Milwaukee Journal Sentinel", domain: "jsonline.com" });
    const [r] = await db.insert(newsFeeds).values({ state: "Wisconsin", place: null, kind: "reddit", query: "wisconsin|ballots" }).returning();
    const now = () => new Date("2026-12-20T12:00:00Z");
    const entry = (title: string, link: string | null) => ({ title, url: "https://www.reddit.com/r/wisconsin/comments/1", outlet: "r/wisconsin on Reddit", snippet: null, publishedAt: new Date("2026-12-19T00:00:00Z"), link });
    const res = await runNewsCheck({
      db, now,
      read: async () => [
        entry("Milwaukee finds 300 uncounted ballots in Wisconsin recount", "https://www.jsonline.com/story/news/2026/12/19/ballots"),
        entry("Wisconsin clerks say they need more poll workers", null),
        entry("Wisconsin voters: my polling place moved again?!", "https://i.redd.it/photo.jpg"),
        entry("Wisconsin election official resigns", "https://patriotblog.example/x"),
      ],
    });
    expect(res.added).toBe(1);
    const [item] = await db.select().from(newsItems);
    expect(item).toMatchObject({ url: "https://www.jsonline.com/story/news/2026/12/19/ballots", outlet: "Milwaukee Journal Sentinel", foundVia: "r/wisconsin on Reddit" });
    expect(item.topics).toContain("counting");
    expect(r.id).toBeGreaterThan(0);
  });

  it("reads the linked article from a Reddit Atom entry", () => {
    const xml = `<feed><entry><title>Ballots found in county office</title><link href="https://www.reddit.com/r/x/comments/1"/>
<content type="html">&lt;div&gt;submitted by &lt;a href="https://www.reddit.com/user/a"&gt; /u/a &lt;/a&gt; &lt;br/&gt; &lt;span&gt;&lt;a href="https://www.jsonline.com/story/1"&gt;[link]&lt;/a&gt;&lt;/span&gt;&lt;/div&gt;</content>
<updated>2026-12-19T00:00:00Z</updated></entry></feed>`;
    expect(parseFeed(xml)[0].link).toBe("https://www.jsonline.com/story/1");
  });

  it("keeps recount and missed-ballot stories even when they mention results", () => {
    expect(classifyStory("Election results missed 1,200 ballots, clerk says", null)?.topics).toContain("counting");
    expect(classifyStory("Recount confirms winner in county race", null)?.topics).toContain("counting");
    expect(classifyStory("Board finds uncounted ballots in storage room", null)?.topics).toContain("counting");
    expect(classifyStory("Smith wins county commission race", null)).toBeNull();
  });
});

describe("classifier tightening", () => {
  it("doesn't take 'recount' as telling a story, foreign elections, or candidate news", () => {
    expect(classifyStory("Kingston residents recount terrifying moments during active shooter situation", null)).toBeNull();
    expect(classifyStory("Montgomery County woman recounts close call during deadly standoff", null)).toBeNull();
    expect(classifyStory("Greece tightens cybersecurity after major AI-assisted attack, concerns raised ahead of election year", null)).toBeNull();
    expect(classifyStory("Election 2027: Dan Nevins seeking election as judge in Berks", null)).toBeNull();
    expect(classifyStory("Highland Park begins hand recount for Nov. 3 election", null)?.topics).toContain("counting");
    expect(classifyStory("Shamayim Harris wins recount of Highland Park mayoral race", null)?.topics).toContain("counting");
  });
});
