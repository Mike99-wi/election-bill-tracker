export type DigestBill = { id: string; jurisdiction: string; identifier: string; title: string; introducedDate: string };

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

export function buildDigest(input: { bills: DigestBill[]; lastIngestAt: Date | null; appUrl: string }) {
  const { bills, lastIngestAt } = input;
  const appUrl = input.appUrl.replace(/\/$/, "");
  const subject = bills.length
    ? `Election bills: ${bills.length} new this week`
    : "Election bills: no new bills this week";
  const footer = lastIngestAt
    ? `Last successful bill check: ${formatCentral(lastIngestAt)}.`
    : "No successful bill check has run yet.";

  if (bills.length === 0) {
    const line = "No new election bills were found this week.";
    return {
      subject,
      text: `${line}\n\n${footer}\n${appUrl}/`,
      html: `<p>${line}</p><p style="color:#666;font-size:12px">${esc(footer)} <a href="${appUrl}/">Open the tracker</a></p>`,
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
    const moreUrl = `${appUrl}/?state=${encodeURIComponent(state)}&status=New`;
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
  textParts.push(footer);
  htmlParts.push(`<p style="color:#666;font-size:12px;margin-top:24px">${esc(footer)}</p>`);
  return { subject, text: textParts.join("\n"), html: htmlParts.join("\n") };
}
