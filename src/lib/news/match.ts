/**
 * What counts as election administration news, and what is left out (results and horse-race coverage).
 * Every story needs an election word and an administration term from one of the topics below.
 */
export type NewsTopic = "administration" | "registration" | "voting" | "canvass" | "equipment" | "legal" | "officials" | "measures" | "security";

export const NEWS_TOPICS: { key: NewsTopic; label: string; terms: string[] }[] = [
  { key: "administration", label: "Election administration", terms: ["election office", "elections office", "election administration", "election administrator", "elections administrator", "board of elections", "election board", "elections board", "election commission", "elections commission", "board of canvassers", "county elections", "election budget", "election funding", "election staff", "election workers", "poll workers", "poll worker", "election judges", "election inspectors", "polling place", "polling places", "polling location", "polling locations", "precinct", "precincts", "consolidat", "election procedures", "election rules", "election manual", "election law", "election laws", "election bill"] },
  { key: "registration", label: "Voter registration and rolls", terms: ["voter registration", "registered voters", "voter rolls", "voter roll", "voter list", "list maintenance", "purge", "voter id", "proof of citizenship", "same-day registration", "automatic voter registration", "inactive voters"] },
  { key: "voting", label: "Absentee, mail and early voting", terms: ["absentee", "mail ballot", "mail ballots", "mail-in", "vote by mail", "early voting", "early vote", "drop box", "drop boxes", "ballot drop", "provisional ballot", "provisional ballots", "curbside", "signature verification", "signature cure", "ballot curing", "cure ballots"] },
  { key: "canvass", label: "Canvass, audits and certification", terms: ["canvass", "certif", "audit", "recount", "risk-limiting", "post-election", "official results certified"] },
  { key: "equipment", label: "Voting equipment and ballots", terms: ["tabulator", "voting machine", "voting machines", "voting equipment", "voting system", "voting systems", "ballot printing", "ballot design", "ballot error", "misprint", "e-poll", "poll book", "pollbook", "hand count", "hand-count", "dominion", "election systems & software", "es&s", "hart intercivic"] },
  { key: "legal", label: "Lawsuits and complaints", terms: ["lawsuit", "sued", "sues", "court", "judge", "complaint", "injunction", "subpoena", "investigation", "indicted", "charged with", "violation"] },
  { key: "officials", label: "Election officials", terms: ["county clerk", "city clerk", "town clerk", "township clerk", "municipal clerk", "clerk's office", "registrar", "election director", "elections director", "county auditor", "secretary of state", "elections chief", "election chief", "election official", "election officials", "elections supervisor", "supervisor of elections"] },
  { key: "measures", label: "Ballot measures and referendums", terms: ["ballot measure", "ballot question", "ballot language", "referendum", "petition signatures", "ballot initiative", "initiative petition", "recall petition"] },
  { key: "security", label: "Election security and threats", terms: ["election security", "cybersecurity", "threats to election", "harassment of election", "election observers", "poll watchers", "election interference", "misinformation", "disinformation"] },
];

const ELECTION_WORD = /\b(elect(?:ion|ions|oral)|vot(?:e|es|er|ers|ing)|ballots?|polls?|polling|precincts?|canvass\w*|recounts?|registrar|clerks?)\b/i;

/** Results and race coverage: left out unless the story is about certifying, auditing or recounting them. */
const RESULTS = [
  /\b(election|primary|runoff|race|preliminary|unofficial|final|official)\s+results\b/i,
  /\bresults\s+(are in|show|for|of the)\b/i,
  /\b(wins?|won|defeats?|defeated|beats?|unseats?|ousts?|concedes?|conceded|declares? victory|victory|re-?elected|elected (?:mayor|to|as)|edges out|cruises to|landslide|takes the lead|leads? (?:in|race|the race)|projected (?:winner|to win)|race call(?:ed)?|winner|winners|vote totals?|turnout (?:was|hit|reached))\b/i,
];
const RESULTS_OK = /\b(certif\w*|audit\w*|recount\w*|canvass\w*|error|discrepanc\w*|lawsuit|challenge[sd]?|contest(?:ed)?)\b/i;

const norm = (s: string) => ` ${s.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ")} `;

export function isResultsStory(title: string): boolean {
  return RESULTS.some((r) => r.test(title)) && !RESULTS_OK.test(title);
}

/** The topics and terms a story matches, or null when it isn't election administration news (or is about results). */
export function classifyStory(title: string, snippet: string | null): { topics: NewsTopic[]; matched: string[] } | null {
  if (isResultsStory(title)) return null;
  const text = norm(`${title} ${snippet ?? ""}`);
  if (!ELECTION_WORD.test(text)) return null;
  const topics: NewsTopic[] = [];
  const matched = new Set<string>();
  for (const t of NEWS_TOPICS) {
    // Each term must start a word ("audit" matches "audits", not "plaudit").
    const hits = t.terms.filter((term) => new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(text));
    if (hits.length) {
      topics.push(t.key);
      for (const h of hits) matched.add(h);
    }
  }
  // "Legal" alone (a court story that only mentions voting) isn't enough.
  if (!topics.length || (topics.length === 1 && topics[0] === "legal" && !/\belection/i.test(text))) return null;
  return { topics, matched: [...matched].slice(0, 6) };
}

export function dedupeKey(title: string, outlet: string | null): string {
  return `${title} ${outlet ?? ""}`.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 300);
}
