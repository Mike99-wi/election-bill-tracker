import type { LSBill } from "./client";
import { spacedIdentifier } from "@/lib/bills/identifier";
import { stateName } from "@/lib/states";

const day = (s: string | null | undefined) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) && !s.startsWith("0000") ? s.slice(0, 10) : null);

/** A LegiScan bill as the fields of a bills row (id, source and bookkeeping left to the caller). */
export function normalizeLegiscanBill(b: LSBill, today: string) {
  const history = [...(b.history ?? [])].filter((h) => day(h.date)).sort((x, y) => x.date.localeCompare(y.date));
  const first = history[0];
  const last = history.at(-1);
  const committee = b.committee && !Array.isArray(b.committee) ? (b.committee.name?.trim() || null) : null;
  const texts = [...(b.texts ?? [])].sort((x, y) => (x.date ?? "").localeCompare(y.date ?? ""));
  const description = b.description?.trim() || null;
  const s = b.session;
  return {
    jurisdiction: stateName(b.state),
    session: s?.session_name || (s?.year_start ? `${s.year_start}-${s.year_end ?? s.year_start}` : ""),
    identifier: spacedIdentifier(b.bill_number),
    title: b.title.trim(),
    abstract: description && description !== b.title.trim() ? description : null,
    sponsors: [...(b.sponsors ?? [])]
      .sort((x, y) => (x.sponsor_order ?? 0) - (y.sponsor_order ?? 0))
      .map((p) => ({ name: p.name, primary: p.sponsor_type_id === 1, ...(p.party?.trim() ? { party: p.party.trim() } : {}) })),
    actions: history.map((h) => ({
      date: h.date.slice(0, 10),
      description: h.action,
      ...(h.chamber === "H" ? { chamber: "lower" } : h.chamber === "S" ? { chamber: "upper" } : {}),
    })),
    introducedDate: day(first?.date) ?? day(b.status_date) ?? today,
    latestAction: last?.action ?? null,
    latestActionDate: day(last?.date),
    committee,
    openstatesUrl: null,
    stateUrl: b.state_link || b.url || null,
    textUrl: texts.at(-1)?.state_link || texts.at(-1)?.url || null,
  };
}
