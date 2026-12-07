import { FirecrawlError } from "@/lib/meetings/firecrawl";

export type ExtractedNotice = {
  title: string;
  agency: string | null;
  noticeType: string | null;
  summary: string | null;
  publishedDate: string | null; // YYYY-MM-DD
  commentDeadline: string | null;
  hearingDate: string | null;
  url: string | null;
  /** Set by sources that already give how to comment (the Federal Register). */
  commentUrl?: string | null;
  commentTime?: string | null;
  /** From the Federal Register: no need to open the notice for comment details. */
  fromRegister?: boolean;
};

export type CommentDetails = {
  commentDeadline: string | null;
  commentTime: string | null;
  commentHow: string | null;
  commentEmail: string | null;
  commentUrl: string | null;
  hearingDate: string | null;
  hearingDetails: string | null;
};

/** Reads one notice (web page or PDF) for how and by when to submit public comments. */
export type CommentReader = (url: string, title: string, today: Date) => Promise<CommentDetails>;

export type NoticeExtractor = (source: { state: string; name: string; url: string }, today: Date) => Promise<ExtractedNotice[]>;

const SCHEMA = {
  type: "object",
  properties: {
    notices: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          agency: { type: ["string", "null"] },
          noticeType: { type: ["string", "null"] },
          summary: { type: ["string", "null"] },
          publishedDate: { type: ["string", "null"], description: "YYYY-MM-DD" },
          commentDeadline: { type: ["string", "null"], description: "YYYY-MM-DD" },
          hearingDate: { type: ["string", "null"], description: "YYYY-MM-DD" },
          url: { type: ["string", "null"] },
        },
        required: ["title"],
      },
    },
  },
  required: ["notices"],
};

/** Replaces {year} so yearly pages (like Arizona's filing log) keep working in January. */
export function sourceUrl(url: string, today: Date): string {
  return url.replaceAll("{year}", String(today.getUTCFullYear()));
}

function prompt(source: { state: string; name: string }, today: string): string {
  return (
    `This page is "${source.name}" in ${source.state}. Today is ${today}. ` +
    `List notices on this page that invite public comment or announce a rule change about how elections are run in ${source.state}: ` +
    `proposed, emergency or adopted administrative rules, scope statements, rule hearings, draft guidance documents or procedures manuals, ` +
    `and requests for attorney general opinions, from the state's election agency (Secretary of State, elections board or commission, Lieutenant Governor's elections division) or about elections. ` +
    `Many pages list notices from every state department (fishing, health, licensing and so on); leave all of those out. Include a notice only if its title or description is clearly about elections or voting. Leave out campaign finance, lobbying and ethics matters. ` +
    `Only include notices published in the last 90 days or whose comment period or hearing is still ahead. ` +
    `For each give: title, agency, noticeType (for example Proposed rule, Emergency rule, Adopted rule, Scope statement, Hearing, Guidance document, AG opinion request, Procedures manual draft), ` +
    `a one-sentence summary, publishedDate, commentDeadline and hearingDate as YYYY-MM-DD, and a link to the notice itself (url). ` +
    `commentDeadline is only the last day to submit public comments, and hearingDate only a scheduled public hearing. Never use an expiration date, a final-rule due date, an effective date or a review deadline for either. ` +
    `Use null for anything not shown. Do not invent notices or dates. If nothing qualifies, return an empty list.`
  );
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const day = (v: unknown) => {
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

/** Comment periods and hearings run weeks or months, not years; a date this far out is an expiration or due date. */
const MAX_AHEAD_DAYS = 270;
const nearFuture = (d: string | null, today: Date) =>
  d && Date.parse(d) - today.getTime() <= MAX_AHEAD_DAYS * 86_400_000 ? d : null;

export function createNoticeExtractor(opts: { apiKey: string; fetch?: typeof fetch }): NoticeExtractor {
  const doFetch = opts.fetch ?? fetch;
  return async (source, today) => {
    const url = sourceUrl(source.url, today);
    const res = await doFetch("https://api.firecrawl.dev/v2/scrape", {
      method: "POST",
      headers: { Authorization: `Bearer ${opts.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        url,
        formats: [{ type: "json", schema: SCHEMA, prompt: prompt(source, today.toISOString().slice(0, 10)) }],
        onlyMainContent: false,
        maxAge: 86_400_000,
        timeout: 60_000,
      }),
    });
    if (!res.ok) throw new FirecrawlError(`Firecrawl ${res.status}: ${(await res.text()).slice(0, 200)}`, res.status);
    const body = (await res.json()) as { data?: { json?: { notices?: unknown[] } } };
    const out: ExtractedNotice[] = [];
    for (const r of (body.data?.json?.notices ?? []) as Record<string, unknown>[]) {
      const title = str(r.title);
      if (!title) continue;
      out.push({
        title,
        agency: str(r.agency),
        noticeType: str(r.noticeType),
        summary: str(r.summary),
        publishedDate: day(r.publishedDate),
        commentDeadline: nearFuture(day(r.commentDeadline), today),
        hearingDate: nearFuture(day(r.hearingDate), today),
        url: cleanUrl(r.url, url),
      });
    }
    return out;
  };
}

const DETAILS_SCHEMA = {
  type: "object",
  properties: {
    commentDeadline: { type: ["string", "null"], description: "YYYY-MM-DD, last day to submit public comments" },
    commentTime: { type: ["string", "null"], description: "Time of day comments are due, e.g. 5:00 p.m. CT" },
    commentHow: { type: ["string", "null"], description: "How to submit comments, in one or two sentences: by email, mail, online form or at the hearing, and to whom (name, office, mailing address)" },
    commentEmail: { type: ["string", "null"] },
    commentUrl: { type: ["string", "null"], description: "Link to an online comment form or portal" },
    hearingDate: { type: ["string", "null"], description: "YYYY-MM-DD" },
    hearingDetails: { type: ["string", "null"], description: "Hearing time and place or call-in or video link, and how to register to testify" },
  },
};

function detailsPrompt(title: string, today: string): string {
  return (
    `This is the notice "${title}". Today is ${today}. Find how members of the public can comment on it. ` +
    `Give the last day to submit comments (commentDeadline, YYYY-MM-DD) and the time of day if stated, how to submit (email, mail, online form, at a hearing) and to whom, ` +
    `with the mailing address if given, the email address, a link to any online comment form, and any public hearing's date, time, place or call-in details and how to sign up to testify. ` +
    `commentDeadline is only the last day for public comments: never an expiration, effective or final-rule date. Copy details as written; use null for anything not stated. Do not invent addresses or emails.`
  );
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function createCommentReader(opts: { apiKey: string; fetch?: typeof fetch }): CommentReader {
  const doFetch = opts.fetch ?? fetch;
  return async (url, title, today) => {
    const res = await doFetch("https://api.firecrawl.dev/v2/scrape", {
      method: "POST",
      headers: { Authorization: `Bearer ${opts.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        url,
        formats: [{ type: "json", schema: DETAILS_SCHEMA, prompt: detailsPrompt(title, today.toISOString().slice(0, 10)) }],
        onlyMainContent: true,
        parsers: [{ type: "pdf", maxPages: 15 }],
        maxAge: 86_400_000,
        timeout: 90_000,
      }),
    });
    if (!res.ok) throw new FirecrawlError(`Firecrawl ${res.status}: ${(await res.text()).slice(0, 200)}`, res.status);
    const r = ((await res.json()) as { data?: { json?: Record<string, unknown> } }).data?.json ?? {};
    const email = str(r.commentEmail)?.replace(/^mailto:/i, "") ?? null;
    return {
      commentDeadline: nearFuture(day(r.commentDeadline), today),
      commentTime: str(r.commentTime),
      commentHow: str(r.commentHow),
      commentEmail: email && EMAIL.test(email) ? email : null,
      commentUrl: cleanUrl(r.commentUrl, url),
      hearingDate: nearFuture(day(r.hearingDate), today),
      hearingDetails: str(r.hearingDetails),
    };
  };
}
