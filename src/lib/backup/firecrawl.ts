import { FirecrawlError } from "@/lib/meetings/firecrawl";
import { pageUrl } from "./pages";

export type ExtractedBill = {
  number: string;
  title: string;
  sponsors: string[];
  introducedDate: string | null;
  lastAction: string | null;
  lastActionDate: string | null;
  link: string | null;
};

export type BillPageExtractor = (page: { state: string; name: string; url: string }, today: Date, terms: string[]) => Promise<ExtractedBill[]>;

const SCHEMA = {
  type: "object",
  properties: {
    bills: {
      type: "array",
      items: {
        type: "object",
        properties: {
          number: { type: "string", description: "Bill number as shown, e.g. HB 12 or AB 5" },
          title: { type: "string" },
          sponsors: { type: "array", items: { type: "string" } },
          introducedDate: { type: ["string", "null"], description: "YYYY-MM-DD" },
          lastAction: { type: ["string", "null"] },
          lastActionDate: { type: ["string", "null"], description: "YYYY-MM-DD" },
          link: { type: ["string", "null"] },
        },
        required: ["number", "title"],
      },
    },
  },
  required: ["bills"],
};

export function billPrompt(state: string, today: string, terms: string[]): string {
  return (
    `This page from the ${state} legislature lists bills. Today is ${today}. ` +
    `List only bills whose title or description is about elections or voting` +
    (terms.length ? `, or mentions any of: ${terms.slice(0, 60).join(", ")}` : "") +
    `. For each give: the bill number as shown, the title or description, sponsors, the date introduced or filed (YYYY-MM-DD), ` +
    `the latest action and its date (YYYY-MM-DD), and a link to the bill's own page. ` +
    `Use null for anything not shown. Do not invent bills, numbers or dates. Skip resolutions honoring people or days.`
  );
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const isoDay = (v: unknown) => {
  const s = str(v);
  return s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? s : null;
};
function cleanUrl(value: unknown, base: string): string | null {
  const s = str(value);
  if (!s) return null;
  try {
    const u = new URL(s, base);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export function parseExtractedBills(raw: unknown, base: string): ExtractedBill[] {
  const out: ExtractedBill[] = [];
  for (const r of (Array.isArray(raw) ? raw : []) as Record<string, unknown>[]) {
    const number = str(r?.number);
    const title = str(r?.title);
    if (!number || !title || !/\d/.test(number)) continue;
    out.push({
      number,
      title,
      sponsors: Array.isArray(r.sponsors) ? (r.sponsors as unknown[]).map(str).filter((s): s is string => !!s) : [],
      introducedDate: isoDay(r.introducedDate),
      lastAction: str(r.lastAction),
      lastActionDate: isoDay(r.lastActionDate),
      link: cleanUrl(r.link, base),
    });
  }
  return out;
}

export function createBillPageExtractor(opts: { apiKey: string; fetch?: typeof fetch }): BillPageExtractor {
  const doFetch = opts.fetch ?? fetch;
  return async (page, today, terms) => {
    const url = pageUrl(page.url, today);
    const res = await doFetch("https://api.firecrawl.dev/v2/scrape", {
      method: "POST",
      headers: { Authorization: `Bearer ${opts.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        url,
        formats: [{ type: "json", schema: SCHEMA, prompt: billPrompt(page.state, today.toISOString().slice(0, 10), terms) }],
        onlyMainContent: false,
        maxAge: 6 * 3_600_000,
        timeout: 90_000,
      }),
    });
    if (!res.ok) throw new FirecrawlError(`Firecrawl ${res.status}: ${(await res.text()).slice(0, 200)}`, res.status);
    const body = (await res.json()) as { data?: { json?: { bills?: unknown } } };
    return parseExtractedBills(body.data?.json?.bills, url);
  };
}
