import type { BillAction, Sponsor } from "@/db/schema";

const PARTY: Record<string, string> = {
  democratic: "D", democrat: "D", d: "D",
  republican: "R", r: "R",
  independent: "I", i: "I",
  libertarian: "L", green: "G",
  nonpartisan: "NP",
  "democratic-farmer-labor": "DFL", dfl: "DFL",
  progressive: "P",
};

/** "Republican" -> "R"; unknown parties are shown as given. */
export function partyCode(party: string | undefined): string | null {
  if (!party?.trim()) return null;
  return PARTY[party.trim().toLowerCase()] ?? party.trim();
}

export function sponsorLabel(s: Sponsor): string {
  const p = partyCode(s.party);
  return p ? `${s.name} (${p})` : s.name;
}

/** Party counts for a sponsor list, e.g. "3 R, 1 D". Null when no party is known. */
export function partyTally(sponsors: Sponsor[]): string | null {
  const counts = new Map<string, number>();
  for (const s of sponsors) {
    const p = partyCode(s.party);
    if (p) counts.set(p, (counts.get(p) ?? 0) + 1);
  }
  if (!counts.size) return null;
  return [...counts].sort((a, b) => b[1] - a[1]).map(([p, n]) => `${n} ${p}`).join(", ");
}

export function chamberLabel(chamber: string | undefined, jurisdiction: string): string | null {
  if (!chamber) return null;
  if (chamber === "upper") return "Senate";
  if (chamber === "lower") return jurisdiction === "Nebraska" ? null : ["California", "Nevada", "New Jersey", "New York", "Wisconsin"].includes(jurisdiction) ? "Assembly" : ["Maryland", "Virginia", "West Virginia"].includes(jurisdiction) ? "House of Delegates" : "House";
  if (chamber === "executive") return "Governor";
  return chamber;
}

/** Newest first, for the bill page. */
export const newestFirst = (actions: BillAction[]) => [...actions].reverse();
