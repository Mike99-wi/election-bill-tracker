/**
 * Federal Register public API (https://www.federalregister.gov/developers/documentation/api/v1): free, no key.
 * Used for federal election agencies' rules, comment deadlines and Sunshine Act meeting notices.
 */
import type { ExtractedMeeting } from "@/lib/meetings/firecrawl";
import type { ExtractedNotice } from "@/lib/notices/firecrawl";
import { datesInText } from "@/lib/meetings/feeds";

export const FEDERAL = "Federal";

const FIELDS = ["title", "type", "agencies", "publication_date", "comments_close_on", "html_url", "dates", "abstract", "comment_url", "document_number", "action"];

/** Builds a Federal Register search address for the given agencies, document types and words. */
export function registerUrl(q: { agencies?: string[]; types?: ("RULE" | "PRORULE" | "NOTICE")[]; term?: string; perPage?: number }): string {
  const p = new URLSearchParams();
  for (const a of q.agencies ?? []) p.append("conditions[agencies][]", a);
  for (const t of q.types ?? []) p.append("conditions[type][]", t);
  if (q.term) p.set("conditions[term]", q.term);
  for (const f of FIELDS) p.append("fields[]", f);
  p.set("order", "newest");
  p.set("per_page", String(q.perPage ?? 40));
  return `https://www.federalregister.gov/api/v1/documents.json?${p.toString()}`;
}

export const isRegisterUrl = (url: string) => /^https:\/\/www\.federalregister\.gov\/api\/v1\/documents(\.json)?\?/i.test(url);

export type RegisterDoc = {
  title: string; type: string; agencies?: { name: string }[]; publication_date: string; comments_close_on: string | null;
  html_url: string; dates: string | null; abstract: string | null; comment_url: string | null; document_number: string; action?: string | null;
};

async function fetchDocs(url: string, doFetch: typeof fetch): Promise<RegisterDoc[]> {
  const res = await doFetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Federal Register returned ${res.status}`);
  const body = (await res.json()) as { results?: RegisterDoc[] };
  return body.results ?? [];
}

const isSunshine = (d: RegisterDoc) => /sunshine act/i.test(`${d.title} ${d.action ?? ""}`);
const agencyOf = (d: RegisterDoc) => d.agencies?.[0]?.name ?? null;

/** Meetings from Sunshine Act notices: the meeting day comes from the notice's DATES section. Newest notice wins (it carries corrections). */
export async function readRegisterMeetings(url: string, opts: { fetch?: typeof fetch } = {}): Promise<ExtractedMeeting[]> {
  const docs = (await fetchDocs(url, opts.fetch ?? fetch)).filter(isSunshine);
  const byDate = new Map<string, ExtractedMeeting>();
  for (const d of docs) {
    const text = d.dates ?? "";
    if (/cancel/i.test(`${text} ${d.abstract ?? ""}`)) continue;
    // Only the first sentence(s) give the meeting; later ones are registration and comment deadlines.
    const meetingPart = text.split(/\.\s+(?=The |Written |Comments |Registration )/)[0];
    const days = datesInText(meetingPart);
    const name = (d.abstract ?? "")
      .replace(/^public meeting:\s*/i, "")
      .replace(/\.$/, "")
      .trim();
    const title = name && name.length < 160 ? name : `${agencyOf(d) ?? "Agency"} public meeting`;
    const time = meetingPart.match(/\b(\d{1,2}(?::\d{2})?\s*[ap]\.?m\.?(?:\s*(?:to|-|–)\s*\d{1,2}(?::\d{2})?\s*[ap]\.?m\.?)?(?:\s*[ECMP][SD]?T)?)/i)?.[1] ?? null;
    for (const date of days) {
      if (byDate.has(date)) continue;
      byDate.set(date, { title, date, time, location: null, agendaUrl: null, detailUrl: d.html_url, electionItems: null, entryType: "meeting" });
    }
  }
  return [...byDate.values()];
}

const TYPE_LABEL: Record<string, string> = { Rule: "Final rule", "Proposed Rule": "Proposed rule", Notice: "Notice" };

/** Rules, proposed rules and notices (not meeting notices) from the last 90 days or still open for comment. */
export async function readRegisterNotices(url: string, today: Date, opts: { fetch?: typeof fetch } = {}): Promise<ExtractedNotice[]> {
  const cutoff = new Date(today.getTime() - 90 * 86_400_000).toISOString().slice(0, 10);
  const day = today.toISOString().slice(0, 10);
  return (await fetchDocs(url, opts.fetch ?? fetch))
    .filter((d) => !isSunshine(d))
    .filter((d) => d.publication_date >= cutoff || (d.comments_close_on ?? "") >= day)
    .map((d) => ({
      title: d.title,
      agency: agencyOf(d),
      noticeType: TYPE_LABEL[d.type] ?? d.type,
      summary: d.abstract ? (d.abstract.length > 400 ? `${d.abstract.slice(0, 397)}…` : d.abstract) : null,
      publishedDate: d.publication_date,
      commentDeadline: d.comments_close_on,
      hearingDate: null,
      url: d.html_url,
      commentUrl: d.comment_url?.replace(/^http:/, "https:") ?? null,
      commentTime: d.comments_close_on ? (d.dates?.match(/\b(\d{1,2}(?::\d{2})?\s*[ap]\.?m\.?\s*(?:Eastern|ET|EST|EDT)?)/i)?.[1] ?? null) : null,
      fromRegister: true,
    }));
}

/** Starting federal sources (added by migration and on new installs). */
export const FEDERAL_MEETING_SOURCES = [
  {
    name: "U.S. Election Assistance Commission (EAC) public meetings",
    url: registerUrl({ agencies: ["election-assistance-commission"], types: ["NOTICE"], term: "Sunshine Act", perPage: 20 }),
    backupUrl: "https://www.eac.gov/events",
    kind: "election" as const,
  },
  {
    name: "Federal Election Commission (FEC) open meetings",
    url: registerUrl({ agencies: ["federal-election-commission"], types: ["NOTICE"], term: "Sunshine Act", perPage: 20 }),
    backupUrl: "https://www.fec.gov/meetings/",
    kind: "election" as const,
  },
  { name: "House Committee on House Administration hearings", url: "https://cha.house.gov/hearings", backupUrl: null, kind: "general" as const },
  { name: "Senate Committee on Rules and Administration hearings", url: "https://www.rules.senate.gov/hearings", backupUrl: null, kind: "general" as const },
];

export const FEDERAL_NOTICE_SOURCES = [
  { name: "EAC rules and notices (Federal Register)", url: registerUrl({ agencies: ["election-assistance-commission"] }) },
  { name: "FEC rules and proposed rules (Federal Register)", url: registerUrl({ agencies: ["federal-election-commission"], types: ["RULE", "PRORULE"] }) },
  { name: "Federal Voting Assistance Program (Federal Register)", url: registerUrl({ term: '"Federal Voting Assistance Program"' }) },
];
