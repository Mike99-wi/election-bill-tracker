import type { NormalizedBill, OSBill } from "./types";

const blankToNull = (s: string | undefined | null) => (s && s.trim() ? s : null);

function latestCommittee(actions: OSBill["actions"]): string | null {
  const referrals = (actions ?? []).filter((a) => /refer/i.test(a.description));
  const last = referrals.sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  if (!last) return null;
  const entity = last.related_entities?.find((e) => e.entity_type !== "person");
  if (entity?.name) return entity.name;
  const m = last.description.match(/\bto\s+(?:the\s+)?(.+)$/i);
  return m ? m[1].trim() : null;
}

function latestTextUrl(versions: OSBill["versions"]): string | null {
  const sorted = [...(versions ?? [])].sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
  return sorted.at(-1)?.links?.[0]?.url ?? null;
}

export function sponsorsOf(raw: Pick<OSBill, "sponsorships">): NormalizedBill["sponsors"] {
  return (raw.sponsorships ?? []).map((s) => {
    const party = blankToNull(s.person?.party ?? undefined);
    return { name: s.name, primary: !!s.primary, ...(party ? { party } : {}) };
  });
}

export function actionsOf(raw: Pick<OSBill, "actions">): NormalizedBill["actions"] {
  return [...(raw.actions ?? [])]
    .filter((a) => a.date && a.description?.trim())
    .map((a) => {
      const chamber = blankToNull(a.organization?.classification === "legislature" ? undefined : (a.organization?.classification ?? a.organization?.name));
      return { date: a.date.slice(0, 10), description: a.description.trim(), ...(chamber ? { chamber } : {}) };
    })
    // Stable: same-day actions keep the order Open States lists them in.
    .sort((x, y) => x.date.localeCompare(y.date));
}

export function normalizeBill(raw: OSBill): NormalizedBill {
  return {
    id: raw.id,
    jurisdiction: raw.jurisdiction.name,
    session: raw.session,
    identifier: raw.identifier,
    title: raw.title,
    abstract: blankToNull(raw.abstracts?.[0]?.abstract),
    subjects: raw.subject ?? [],
    sponsors: sponsorsOf(raw),
    actions: actionsOf(raw),
    introducedDate: blankToNull(raw.first_action_date)?.slice(0, 10) ?? raw.created_at.slice(0, 10),
    latestAction: blankToNull(raw.latest_action_description),
    latestActionDate: blankToNull(raw.latest_action_date)?.slice(0, 10) ?? null,
    committee: latestCommittee(raw.actions),
    openstatesUrl: raw.openstates_url,
    stateUrl: raw.sources?.[0]?.url ?? null,
    textUrl: latestTextUrl(raw.versions),
  };
}
