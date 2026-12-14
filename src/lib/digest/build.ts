import { TARGET_STATES } from "@/lib/backup/pages";

export type DigestBill = { id: string; jurisdiction: string; identifier: string; title: string; introducedDate: string };
export type DigestMeeting = { state: string; sourceName: string; title: string; date: string; time: string | null; link: string | null; entryType?: string };
export type DigestNotice = {
  state: string; title: string; agency: string | null; commentDeadline: string | null; hearingDate: string | null; link: string | null; isNew: boolean;
  commentTime?: string | null; commentEmail?: string | null; commentUrl?: string | null;
};

/** How much of each state the email shows before "+N more on the site". */
export const CAPS = { bills: 5, meetings: 3, notices: 3 } as const;

const NAVY = "#1f3a5f";
const RULE = "#d9dee5";
const MUTED = "#5b6573";
const FONT = "Arial,Helvetica,sans-serif";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "Deadline: " / "Training: " before entries that aren't meetings. */
const typePrefix = (t?: string) => (t === "deadline" ? "Deadline: " : t === "training" ? "Training: " : "");

const meetingDay = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

export function formatCentral(d: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
  }).format(d).replace(/ /g, " ");
}

const weekOfLabel = (d: Date) => new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric" }).format(d);

function noticeDates(n: DigestNotice) {
  return [n.hearingDate && `Hearing ${meetingDay(n.hearingDate)}`, n.commentDeadline && `Comments due ${meetingDay(n.commentDeadline)}${n.commentTime ? `, ${n.commentTime}` : ""}`]
    .filter(Boolean)
    .join(", ") || "no deadline listed";
}

type StateItems = { bills: DigestBill[]; meetings: DigestMeeting[]; notices: DigestNotice[] };
const total = (s: StateItems) => s.bills.length + s.meetings.length + s.notices.length;

function groupByState(bills: DigestBill[], meetings: DigestMeeting[], notices: DigestNotice[]) {
  const map = new Map<string, StateItems>();
  const get = (s: string) => map.get(s) ?? (map.set(s, { bills: [], meetings: [], notices: [] }), map.get(s)!);
  for (const b of bills) get(b.jurisdiction).bills.push(b);
  for (const m of meetings) get(m.state).meetings.push(m);
  for (const n of notices) get(n.state).notices.push(n);
  for (const s of map.values()) {
    s.bills.sort((a, b) => a.identifier.localeCompare(b.identifier, "en", { numeric: true }));
    s.meetings.sort((a, b) => a.date.localeCompare(b.date));
    // Deadlines first (soonest), then new notices without one.
    s.notices.sort((a, b) => (a.commentDeadline ?? a.hearingDate ?? "9999").localeCompare(b.commentDeadline ?? b.hearingDate ?? "9999"));
  }
  return map;
}

export function buildDigest(input: {
  bills: DigestBill[]; lastIngestAt: Date | null; appUrl: string; meetings?: DigestMeeting[]; notices?: DigestNotice[]; now?: Date;
}) {
  const appUrl = input.appUrl.replace(/\/$/, "");
  const now = input.now ?? new Date();
  const week = weekOfLabel(now);
  const meetingsAll = input.meetings ?? [];
  const noticesAll = input.notices ?? [];
  const federalMeetings = meetingsAll.filter((m) => m.state === "Federal");
  const byState = groupByState(input.bills, meetingsAll.filter((m) => m.state !== "Federal"), noticesAll.filter((n) => n.state !== "Federal"));
  const federalNotices = noticesAll.filter((n) => n.state === "Federal");

  const billCount = input.bills.length;
  const meetingCount = meetingsAll.length;
  const deadlineCount = noticesAll.filter((n) => n.commentDeadline).length;

  const subject = `State Election Monitor: ${billCount ? plural(billCount, "new bill") : "no new bills"}, ${plural(meetingCount, "meeting")} (week of ${week})`;
  const summary = `This week: ${plural(billCount, "new bill")} · ${plural(meetingCount, "meeting")} in the next 14 days · ${plural(deadlineCount, "comment deadline")}`;
  const footer = input.lastIngestAt ? `Last successful bill check: ${formatCentral(input.lastIngestAt)}.` : "No successful bill check has run yet.";

  // Focus states: busiest first, then the team's order.
  const focus = TARGET_STATES.map((s, i) => ({ state: s as string, i, items: byState.get(s) ?? { bills: [], meetings: [], notices: [] } }))
    .sort((a, b) => total(b.items) - total(a.items) || a.i - b.i);
  const focusSet = new Set<string>(TARGET_STATES);
  const others = [...byState.entries()].filter(([s, it]) => !focusSet.has(s) && total(it) > 0).sort(([a], [b]) => a.localeCompare(b));

  const text: string[] = [`STATE ELECTION MONITOR · Week of ${week}`, "", summary, "", "At a glance (focus states)"];
  const html: string[] = [];
  const link = (href: string, label: string, style = "") => `<a href="${esc(href)}" style="color:${NAVY};${style}">${esc(label)}</a>`;

  // Banner + summary
  html.push(
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${NAVY}"><tr>`,
    `<td style="padding:16px 20px;color:#fff;font:bold 18px ${FONT};letter-spacing:.5px">State Election Monitor</td>`,
    `<td align="right" style="padding:16px 20px;color:#c9d6e8;font:14px ${FONT}">Week of ${esc(week)}</td></tr></table>`,
    `<p style="margin:16px 0;font:15px ${FONT};color:#1b1f24"><strong>${esc(summary)}</strong></p>`,
  );

  // At-a-glance table
  const cell = (v: number) => (v ? String(v) : "—");
  html.push(
    `<h2 style="margin:20px 0 6px;font:bold 15px ${FONT};color:${NAVY}">At a glance (focus states)</h2>`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font:14px ${FONT}">`,
    `<tr style="color:${MUTED};font-size:12px"><td style="padding:4px 6px;border-bottom:2px solid ${NAVY}">State</td>` +
      ["New bills", "Meetings", "Notices"].map((h) => `<td align="center" style="padding:4px 6px;border-bottom:2px solid ${NAVY}">${h}</td>`).join("") + "</tr>",
  );
  text.push("  State            Bills  Meetings  Notices");
  for (const { state, items } of focus) {
    const active = total(items) > 0;
    const name = active ? `<a href="#${state.replace(/\s/g, "-")}" style="color:${NAVY};text-decoration:none">${esc(state)}</a>` : esc(state);
    html.push(
      `<tr style="${active ? "" : `color:${MUTED};`}"><td style="padding:5px 6px;border-bottom:1px solid ${RULE}">${active ? `<strong>${name}</strong>` : name}</td>` +
        [items.bills.length, items.meetings.length, items.notices.length].map((n) => `<td align="center" style="padding:5px 6px;border-bottom:1px solid ${RULE}">${cell(n)}</td>`).join("") + "</tr>",
    );
    text.push(`  ${state.padEnd(16)} ${cell(items.bills.length).padStart(5)}  ${cell(items.meetings.length).padStart(8)}  ${cell(items.notices.length).padStart(7)}`);
  }
  html.push("</table>");

  // One section per focus state with something new
  const sub = (label: string) => `<p style="margin:10px 0 4px;font:bold 12px ${FONT};color:${MUTED};text-transform:none">${label}</p>`;
  const li = (inner: string) => `<li style="margin:0 0 5px">${inner}</li>`;
  const more = (n: number, href: string) => (n > 0 ? li(link(href, `+${n} more on the site`, "font-size:13px")) : "");
  for (const { state, items } of focus) {
    if (total(items) === 0) continue;
    const q = encodeURIComponent(state);
    html.push(
      `<h2 id="${state.replace(/\s/g, "-")}" style="margin:28px 0 4px;padding-bottom:4px;border-bottom:2px solid ${NAVY};font:bold 16px ${FONT};color:${NAVY}">${esc(state)}</h2>`,
    );
    text.push("", `── ${state.toUpperCase()} ──`);
    const ul = `<ul style="margin:0;padding-left:18px;font:14px ${FONT};color:#1b1f24">`;

    if (items.bills.length) {
      html.push(sub("New bills"), ul);
      text.push("New bills");
      for (const b of items.bills.slice(0, CAPS.bills)) {
        const url = `${appUrl}/bills/${encodeURIComponent(b.id)}`;
        html.push(li(`${link(url, b.identifier, "font-weight:bold")} ${esc(b.title)}`));
        text.push(`  ${b.identifier} - ${b.title}\n    ${url}`);
      }
      const extra = items.bills.length - CAPS.bills;
      html.push(more(extra, `${appUrl}/?state=${q}&new=1`), "</ul>");
      if (extra > 0) text.push(`  +${extra} more on the site: ${appUrl}/?state=${q}&new=1`);
    }
    if (items.meetings.length) {
      html.push(sub("Meetings (next 14 days)"), ul);
      text.push("Meetings (next 14 days)");
      for (const m of items.meetings.slice(0, CAPS.meetings)) {
        const when = [meetingDay(m.date), m.time].filter(Boolean).join(", ");
        const title = m.link ? link(m.link, m.title) : esc(m.title);
        html.push(li(`<strong>${esc(when)}</strong> · ${typePrefix(m.entryType)}${esc(m.sourceName)}: ${title}`));
        text.push(`  ${when} · ${typePrefix(m.entryType)}${m.sourceName}: ${m.title}${m.link ? `\n    ${m.link}` : ""}`);
      }
      const extra = items.meetings.length - CAPS.meetings;
      html.push(more(extra, `${appUrl}/meetings?state=${q}`), "</ul>");
      if (extra > 0) text.push(`  +${extra} more on the site: ${appUrl}/meetings?state=${q}`);
    }
    if (items.notices.length) {
      html.push(sub("Notices"), ul);
      text.push("Notices");
      for (const n of items.notices.slice(0, CAPS.notices)) {
        const title = n.link ? link(n.link, n.title) : esc(n.title);
        const badge = n.isNew ? `<strong style="color:#b3261e">NEW</strong> ` : "";
        const ways = [
          n.commentEmail && `email <a href="mailto:${esc(n.commentEmail)}" style="color:${NAVY}">${esc(n.commentEmail)}</a>`,
          n.commentUrl && link(n.commentUrl, "online form"),
        ].filter(Boolean);
        const how = n.commentDeadline && ways.length ? `<br><span style="font-size:13px;color:${MUTED}">Comment by ${ways.join(" or ")}</span>` : "";
        html.push(li(`${badge}${n.agency ? `${esc(n.agency)}: ` : ""}${title} <strong>(${esc(noticeDates(n))})</strong>${how}`));
        const howText = n.commentDeadline ? [n.commentEmail && `email ${n.commentEmail}`, n.commentUrl && `online form ${n.commentUrl}`].filter(Boolean) : [];
        text.push(`  ${n.isNew ? "NEW " : ""}${n.agency ? `${n.agency}: ` : ""}${n.title} (${noticeDates(n)})${n.link ? `\n    ${n.link}` : ""}${howText.length ? `\n    Comment by ${howText.join(" or ")}` : ""}`);
      }
      const extra = items.notices.length - CAPS.notices;
      html.push(more(extra, `${appUrl}/notices?state=${q}`), "</ul>");
      if (extra > 0) text.push(`  +${extra} more on the site: ${appUrl}/notices?state=${q}`);
    }
  }

  // Other states and federal, one line each
  const tail: string[] = [];
  if (others.length) {
    const parts = others.map(([s, it]) => {
      const bits = [it.bills.length && plural(it.bills.length, "bill"), it.meetings.length && plural(it.meetings.length, "meeting"), it.notices.length && plural(it.notices.length, "notice")].filter(Boolean).join(", ");
      return { s, bits, href: it.bills.length ? `${appUrl}/?state=${encodeURIComponent(s)}&new=1` : it.meetings.length ? `${appUrl}/meetings?state=${encodeURIComponent(s)}` : `${appUrl}/notices?state=${encodeURIComponent(s)}` };
    });
    tail.push(`<p style="margin:6px 0;font:14px ${FONT}"><strong>Other states:</strong> ${parts.map((p) => `${link(p.href, p.s)} ${esc(p.bits)}`).join(" · ")}</p>`);
    text.push("", `Other states: ${parts.map((p) => `${p.s} ${p.bits}`).join(" · ")}`);
  }
  if (federalMeetings.length || federalNotices.length) {
    const fm = federalMeetings.slice(0, CAPS.meetings).map((m) => `${m.sourceName}: ${m.title}, ${meetingDay(m.date)}`);
    const fn = federalNotices.length ? [plural(federalNotices.length, "notice")] : [];
    const line = [...fm, ...fn].join(" · ");
    tail.push(`<p style="margin:6px 0;font:14px ${FONT}"><strong>Federal:</strong> ${esc(line)} ${link(`${appUrl}/federal`, "Federal page")}</p>`);
    text.push(`Federal: ${line} (${appUrl}/federal)`);
  }
  if (tail.length) html.push(`<div style="margin-top:28px;padding-top:10px;border-top:1px solid ${RULE}">`, ...tail, "</div>");
  if (billCount + meetingCount + noticesAll.length === 0) {
    html.push(`<p style="font:14px ${FONT}">Nothing new this week: no new election bills, meetings or notices.</p>`);
    text.push("", "Nothing new this week: no new election bills, meetings or notices.");
  }

  // Button + footer
  html.push(
    `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0 12px"><tr><td style="background:${NAVY};border-radius:4px">`,
    `<a href="${esc(appUrl)}/" style="display:inline-block;padding:10px 18px;color:#fff;font:bold 14px ${FONT};text-decoration:none">Open State Election Monitor</a></td></tr></table>`,
    `<p style="margin:0;font:12px ${FONT};color:${MUTED}">${esc(footer)}</p>`,
  );
  text.push("", `Open State Election Monitor: ${appUrl}/`, footer);

  // Banner is the first 3 entries; everything after it gets side padding (email clients ignore most CSS).
  const banner = html.slice(0, 3).join("\n");
  const content = html.slice(3).join("\n");
  const page = `<div style="background:#f3f5f8;padding:16px 0"><div style="max-width:640px;margin:0 auto;background:#fff;padding:0 0 20px">${banner}<div style="padding:0 20px">${content}</div></div></div>`;
  return { subject, text: text.join("\n"), html: page };
}
