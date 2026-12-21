/** A small RSS 2.0 / Atom reader: news search feeds and Reddit need nothing more. */
export type FeedEntry = { title: string; url: string; outlet: string | null; snippet: string | null; publishedAt: Date | null;
  /** For a Reddit or Bluesky post: the article it links to. */
  link?: string | null;
};

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };

export function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+|#39);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(n) ? String.fromCodePoint(n) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    });
}

/** Text of an HTML fragment: tags dropped, entities decoded (twice, since feeds often double-encode), spaces collapsed. */
export function plain(s: string): string {
  return decode(decode(s).replace(/<[^>]+>/g, " ")).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

const tag = (block: string, name: string) => block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"))?.[1] ?? null;

function date(s: string | null): Date | null {
  if (!s) return null;
  const d = new Date(plain(s));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function parseFeed(xml: string): FeedEntry[] {
  const out: FeedEntry[] = [];
  for (const [, block] of xml.matchAll(/<item[\s>]([\s\S]*?)<\/item>/gi)) {
    const rawTitle = plain(tag(block, "title") ?? "");
    let url = plain(tag(block, "link") ?? "") || plain(tag(block, "guid") ?? "");
    // Bing wraps the story's address in a click-tracking link.
    const wrapped = url.match(/[?&]url=([^&]+)/);
    if (/bing\.com\/news\/apiclick/i.test(url) && wrapped) url = decodeURIComponent(wrapped[1]);
    const src = tag(block, "source") ?? tag(block, "News:Source");
    let outlet = src ? plain(src) : null;
    let title = rawTitle;
    // Google News titles end with " - Outlet".
    if (outlet && title.endsWith(` - ${outlet}`)) title = title.slice(0, -(outlet.length + 3)).trim();
    const desc = tag(block, "description");
    let snippet = desc ? plain(desc) : null;
    if (snippet && (snippet === rawTitle || snippet.startsWith(title))) snippet = null;
    if (!outlet) outlet = null;
    if (title && url) out.push({ title, url, outlet, snippet, publishedAt: date(tag(block, "pubDate") ?? tag(block, "dc:date")) });
  }
  for (const [, block] of xml.matchAll(/<entry[\s>]([\s\S]*?)<\/entry>/gi)) {
    const title = plain(tag(block, "title") ?? "");
    const url = decode(block.match(/<link[^>]*href="([^"]+)"/i)?.[1] ?? "");
    const content = tag(block, "content") ?? tag(block, "summary");
    const snippet = content ? plain(content).replace(/\s*submitted by\s+\/u\/.*$/i, "").slice(0, 600) || null : null;
    // Reddit link posts carry the article as <a href="…">[link]</a>.
    const link = content ? decode(decode(content).match(/<a href="([^"]+)">\s*\[link\]\s*<\/a>/i)?.[1] ?? "") || null : null;
    if (title && url) out.push({ title, url, outlet: null, snippet, publishedAt: date(tag(block, "published") ?? tag(block, "updated")), link });
  }
  return out;
}
