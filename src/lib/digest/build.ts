export type DigestBill = { id: string; jurisdiction: string; identifier: string; title: string; introducedDate: string };
export type DigestMeeting = { state: string; sourceName: string; title: string; date: string; time: string | null; link: string | null; entryType?: string };

/** "Deadline: " / "Training: " before entries that aren't meetings. */
const typePrefix = (t?: string) => (t === "deadline" ? "Deadline: " : t === "training" ? "Training: " : "");

const meetingDay = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

function meetingsSection(meetings: DigestMeeting[], appUrl: string) {
  if (meetings.length === 0) return { text: [] as string[], html: [] as string[] };
  const text = ["", "Upcoming public meetings (next 14 days)"];
  const html = [`<h3 style="margin:24px 0 4px">Upcoming public meetings (next 14 days)</h3><ul style="margin:0;padding-left:18px">`];
  for (const m of meetings) {
    const head = [meetingDay(m.date), m.time, m.state].filter(Boolean).join(" · ");
    text.push(`  ${head} · ${typePrefix(m.entryType)}${m.sourceName}: ${m.title}${m.link ? `\n    ${m.link}` : ""}`);
    const title = m.link ? `<a href="${esc(m.link)}">${esc(m.title)}</a>` : esc(m.title);
    html.push(`<li>${esc(head)} · ${typePrefix(m.entryType)}${esc(m.sourceName)}: ${title}</li>`);
  }
  html.push(`</ul><p style="margin:4px 0"><a href="${appUrl}/meetings">Public Meeting Calendar on the site</a></p>`);
  text.push(`  Public Meeting Calendar: ${appUrl}/meetings`);
  return { text, html };
}

export type DigestNotice = {
  state: string; title: string; agency: string | null; commentDeadline: string | null; hearingDate: string | null; link: string | null; isNew: boolean;
  commentTime?: string | null; commentEmail?: string | null; commentUrl?: string | null;
};

/** "Comment: email x@y.gov or online form" for the email, when the notice says how. */
function howToComment(n: DigestNotice): string | null {
  const ways = [n.commentEmail && `email ${n.commentEmail}`, n.commentUrl && `online form ${n.commentUrl}`].filter(Boolean);
  return ways.length ? `Comment by ${ways.join(" or ")}` : null;
}

function noticesSection(list: DigestNotice[], appUrl: string) {
  if (list.length === 0) return { text: [] as string[], html: [] as string[] };
  const heading = "Notices: new this week and deadlines coming up (next 3 weeks)";
  const text = ["", heading];
  const html = [`<h3 style="margin:24px 0 4px">${heading}</h3><ul style="margin:0;padding-left:18px">`];
  for (const n of list) {
    const dates = [n.hearingDate && `Hearing ${meetingDay(n.hearingDate)}`, n.commentDeadline && `Comments due ${meetingDay(n.commentDeadline)}${n.commentTime ? `, ${n.commentTime}` : ""}`]
      .filter(Boolean)
      .join(", ") || "no deadline listed";
    const who = [n.state, n.agency].filter(Boolean).join(", ");
    const how = n.commentDeadline ? howToComment(n) : null;
    text.push(`  ${n.isNew ? "NEW " : ""}${who}: ${n.title} (${dates})${n.link ? `\n    ${n.link}` : ""}${how ? `\n    ${how}` : ""}`);
    const title = n.link ? `<a href="${esc(n.link)}">${esc(n.title)}</a>` : esc(n.title);
    const badge = n.isNew ? `<strong style="color:#c81f3f">NEW</strong> ` : "";
    const howHtml = how
      ? `<br><span style="font-size:13px">Comment by ${[
          n.commentEmail && `email <a href="mailto:${esc(n.commentEmail)}">${esc(n.commentEmail)}</a>`,
          n.commentUrl && `<a href="${esc(n.commentUrl)}">online form</a>`,
        ].filter(Boolean).join(" or ")}</span>`
      : "";
    html.push(`<li>${badge}${esc(who)}: ${title} <strong>(${esc(dates)})</strong>${howHtml}</li>`);
  }
  html.push(`</ul><p style="margin:4px 0"><a href="${appUrl}/notices">All notices on the site</a></p>`);
  text.push(`  All notices: ${appUrl}/notices`);
  return { text, html };
}

const PER_STATE_CAP = 25;

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function formatCentral(d: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(d).replace(/ /g, " ");
}

export function buildDigest(input: { bills: DigestBill[]; lastIngestAt: Date | null; appUrl: string; meetings?: DigestMeeting[]; notices?: DigestNotice[] }) {
  const { bills, lastIngestAt } = input;
  const appUrl = input.appUrl.replace(/\/$/, "");
  const subject = bills.length
    ? `Election bills: ${bills.length} new this week`
    : "Election bills: no new bills this week";
  const footer = lastIngestAt
    ? `Last successful bill check: ${formatCentral(lastIngestAt)}.`
    : "No successful bill check has run yet.";

  const m = meetingsSection(input.meetings ?? [], appUrl);
  const nt = noticesSection(input.notices ?? [], appUrl);
  const mtg = { text: [...nt.text, ...m.text], html: [...nt.html, ...m.html] };
  if (bills.length === 0) {
    const line = "No new election bills were found this week.";
    return {
      subject,
      text: [line, ...mtg.text, "", footer, `${appUrl}/`].join("\n"),
      html: `<p>${line}</p>${mtg.html.join("\n")}<p style="color:#666;font-size:12px">${esc(footer)} <a href="${appUrl}/">Open the tracker</a></p>`,
    };
  }

  const byState = new Map<string, DigestBill[]>();
  for (const b of bills) byState.set(b.jurisdiction, [...(byState.get(b.jurisdiction) ?? []), b]);
  const states = [...byState.keys()].sort();

  const textParts: string[] = [`${bills.length} new election bill${bills.length === 1 ? "" : "s"} this week.`, ""];
  const htmlParts: string[] = [`<p>${bills.length} new election bill${bills.length === 1 ? "" : "s"} this week.</p>`];
  for (const state of states) {
    const list = byState.get(state)!.sort((a, b) => a.identifier.localeCompare(b.identifier, "en", { numeric: true }));
    const shown = list.slice(0, PER_STATE_CAP);
    const extra = list.length - shown.length;
    const moreUrl = `${appUrl}/?state=${encodeURIComponent(state)}&new=1`;
    textParts.push(`${state} (${list.length})`);
    htmlParts.push(`<h3 style="margin:16px 0 4px">${esc(state)} (${list.length})</h3><ul style="margin:0;padding-left:18px">`);
    for (const b of shown) {
      const url = `${appUrl}/bills/${encodeURIComponent(b.id)}`;
      textParts.push(`  ${b.identifier} - ${b.title}\n    ${url}`);
      htmlParts.push(`<li><a href="${url}">${esc(b.identifier)}</a> ${esc(b.title)}</li>`);
    }
    htmlParts.push("</ul>");
    if (extra > 0) {
      textParts.push(`  +${extra} more on the site: ${moreUrl}`);
      htmlParts.push(`<p style="margin:4px 0"><a href="${esc(moreUrl)}">+${extra} more on the site</a></p>`);
    }
    textParts.push("");
  }
  textParts.push(...mtg.text, "", footer);
  htmlParts.push(...mtg.html);
  htmlParts.push(`<p style="color:#666;font-size:12px;margin-top:24px">${esc(footer)}</p>`);
  return { subject, text: textParts.join("\n"), html: htmlParts.join("\n") };
}
