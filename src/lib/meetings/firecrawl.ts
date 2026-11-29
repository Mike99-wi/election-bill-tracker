import type { SourceKind } from "./sources";

export type ExtractedMeeting = {
  title: string;
  date: string; // YYYY-MM-DD
  time: string | null;
  location: string | null;
  agendaUrl: string | null;
  detailUrl: string | null;
  electionItems: string | null;
};

export type MeetingExtractor = (
  source: { name: string; url: string; kind: SourceKind },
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
    `Use null for anything not shown. Do not invent meetings or dates. Ignore cancelled meetings unless the cancellation is the notice.`;
  if (source.kind !== "general") return base + ` Leave electionItems null.`;
  return (
    base +
    ` This board handles many topics. In electionItems, briefly list any agenda items about elections ` +
    `(canvassing or certifying results, polling places, voting equipment, election staffing or budget, ballots, voter registration). ` +
    `If the page shows the agenda and it has no election items, leave that meeting out. ` +
    `If the agenda isn't shown on this page, include the meeting with electionItems "Agenda not shown; check for election items".`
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
        formats: [{ type: "json", schema: SCHEMA, prompt: prompt(source, day) }],
        onlyMainContent: false,
        maxAge: 86_400_000, // reuse a copy up to a day old
        timeout: 60_000,
      }),
    });
    if (!res.ok) throw new FirecrawlError(`Firecrawl ${res.status}: ${(await res.text()).slice(0, 200)}`, res.status);
    const body = (await res.json()) as { success?: boolean; data?: { json?: { meetings?: unknown[] } } };
    const raw = body.data?.json?.meetings ?? [];
    const out: ExtractedMeeting[] = [];
    for (const r of raw as Record<string, unknown>[]) {
      const title = str(r.title);
      const date = str(r.date);
      if (!title || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) continue;
      out.push({
        title,
        date,
        time: str(r.time),
        location: str(r.location),
        agendaUrl: cleanUrl(r.agendaUrl, source.url),
        detailUrl: cleanUrl(r.detailUrl, source.url),
        electionItems: str(r.electionItems),
      });
    }
    return out;
  };
}
