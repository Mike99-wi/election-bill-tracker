import type { SourceKind } from "./sources";

export type ExtractedMeeting = {
  title: string;
  date: string; // YYYY-MM-DD
  time: string | null;
  location: string | null;
  agendaUrl: string | null;
  detailUrl: string | null;
  electionItems: string | null;
  /** Left out by older callers and tests; the run fills it in from the title. */
  entryType?: EntryType;
};

export type EntryType = "meeting" | "training" | "deadline";

export type MeetingExtractor = (
  /** fallback: the main source also failed last time, so a fallback read (e.g. a Legistar board's calendar page) is allowed. */
  source: { name: string; url: string; kind: SourceKind; fallback?: boolean },
  today: Date,
) => Promise<ExtractedMeeting[]>;

export class FirecrawlError extends Error {
  constructor(message: string, public status: number) {
    super(message);
    this.name = "FirecrawlError";
  }
}

const SCHEMA = {
  type: "object",
  properties: {
    meetings: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          date: { type: "string", description: "YYYY-MM-DD" },
          time: { type: ["string", "null"] },
          location: { type: ["string", "null"] },
          agendaUrl: { type: ["string", "null"] },
          detailUrl: { type: ["string", "null"] },
          electionItems: { type: ["string", "null"] },
          entryType: {
            type: "string",
            enum: ["meeting", "other"],
            description: "meeting: a public meeting of the board or a public body (regular, special or emergency meeting, hearing, canvass, recount, certification). other: anything else, including trainings, deadlines, notes, reminders, office hours, closures, holidays and election days.",
          },
        },
        required: ["title", "date"],
      },
    },
  },
  required: ["meetings"],
};

function prompt(source: { name: string; kind: SourceKind }, today: string): string {
  const base =
    `This page lists public meetings of the ${source.name}. Today is ${today}. ` +
    `List every meeting on the page dated from 30 days before today onward, including special, emergency, canvass and recount meetings. ` +
    `For each give: title, date as YYYY-MM-DD, start time, location, a link to the agenda or notice (agendaUrl), and a link to the meeting's own page (detailUrl). ` +
    `Use null for anything not shown. Do not invent meetings or dates. Ignore cancelled meetings unless the cancellation is the notice. ` +
    `List only public meetings. Calendars often mix in trainings, deadlines, notes, reminders, office hours, closures, holidays ` +
    `and election days; leave those out, or set entryType "other" if unsure. Only list a meeting whose date is written on this page.`;
  if (source.kind !== "general") return base + ` Leave electionItems null.`;
  return (
    base +
    ` This board handles many topics. In electionItems, briefly list any agenda items about running elections: canvassing or ` +
    `certifying results, polling places or vote centers, buying, leasing or funding voting equipment (tabulators, ballot-marking ` +
    `devices, poll books) or contracts with election vendors, election office budgets, staffing, grants or appointments, ballots ` +
    `and ballot printing, voter registration, and the board or office of elections. Name the vendor or amount if shown. ` +
    `Include a meeting only if its title or its agenda shown on this page has such an item; leave out meetings with none. ` +
    `Never guess at agenda items you can't see.`
  );
}

function cleanUrl(value: unknown, base: string): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const u = new URL(value.trim(), base);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/** Whether a YYYY-MM-DD date is written on the page in a usual form (December 10, Dec. 10, 12/10, 2026-12-10, 10 December). */
export function dateShownOnPage(date: string, text: string): boolean {
  const [y, mo, d] = date.split("-").map(Number);
  const t = text.toLowerCase().replace(/\s+/g, " ");
  const name = MONTHS[mo - 1];
  const month = `(?:${name}|${name.slice(0, 3)}\\.?${name === "september" ? "|sept\\.?" : ""})`;
  const day = `0?${d}(?:st|nd|rd|th)?`;
  const patterns = [
    `\\b${month},? ${day}\\b`,
    `\\b${day} ${month}\\b`,
    `(?<!\\d)0?${mo}[/.-]0?${d}(?:[/.-](?:${y}|${String(y).slice(2)}))?(?!\\d)`,
    `\\b${y}-0?${mo}-0?${d}\\b`,
  ];
  return patterns.some((p) => new RegExp(p).test(t));
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

export function createExtractor(opts: { apiKey: string; fetch?: typeof fetch }): MeetingExtractor {
  const doFetch = opts.fetch ?? fetch;
  return async (source, today) => {
    const day = today.toISOString().slice(0, 10);
    const res = await doFetch("https://api.firecrawl.dev/v2/scrape", {
      method: "POST",
      headers: { Authorization: `Bearer ${opts.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        url: source.url,
        formats: [{ type: "json", schema: SCHEMA, prompt: prompt(source, day) }, "markdown"],
        onlyMainContent: false,
        maxAge: 86_400_000, // reuse a copy up to a day old
        waitFor: 3000, // let script-built calendars fill in
        timeout: 60_000,
      }),
    });
    if (!res.ok) throw new FirecrawlError(`Firecrawl ${res.status}: ${(await res.text()).slice(0, 200)}`, res.status);
    const body = (await res.json()) as { success?: boolean; data?: { json?: { meetings?: unknown[] }; markdown?: string } };
    const pageText = body.data?.markdown;
    const raw = body.data?.json?.meetings ?? [];
    const out: ExtractedMeeting[] = [];
    for (const r of raw as Record<string, unknown>[]) {
      const title = str(r.title);
      const date = str(r.date);
      if (!title || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) continue;
      // An entry whose date isn't written anywhere on the page was made up (e.g. from a page that lists no meetings).
      if (typeof pageText === "string" && !dateShownOnPage(date, pageText)) continue;
      const entryType = r.entryType === "meeting" ? "meeting" : r.entryType === "other" ? null : undefined;
      if (entryType === null) continue;
      out.push({
        title,
        date,
        time: str(r.time),
        location: str(r.location),
        agendaUrl: cleanUrl(r.agendaUrl, source.url),
        detailUrl: cleanUrl(r.detailUrl, source.url),
        electionItems: str(r.electionItems),
        ...(entryType ? { entryType } : {}),
      });
    }
    return out;
  };
}
