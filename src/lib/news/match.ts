/**
 * What counts as election administration news, and what is left out (results and horse-race coverage).
 * Every story needs an election word and an administration term from one of the topics below.
 */
export type NewsTopic = "administration" | "registration" | "voting" | "canvass" | "equipment" | "legal" | "officials" | "measures" | "security" | "counting";

export const NEWS_TOPICS: { key: NewsTopic; label: string; terms: string[] }[] = [
  { key: "administration", label: "Election administration", terms: ["election office", "elections office", "election administration", "election administrator", "elections administrator", "board of elections", "election board", "elections board", "election commission", "elections commission", "board of canvassers", "county elections", "election budget", "election funding", "election staff", "election workers", "poll workers", "poll worker", "election judges", "election inspectors", "polling place", "polling places", "polling location", "polling locations", "precinct", "precincts", "consolidat", "election procedures", "election rules", "election manual", "election law", "election laws", "election bill"] },
  { key: "registration", label: "Voter registration and rolls", terms: ["voter registration", "registered voters", "voter rolls", "voter roll", "voter list", "list maintenance", "purge", "voter id", "proof of citizenship", "same-day registration", "automatic voter registration", "inactive voters"] },
  { key: "voting", label: "Absentee, mail and early voting", terms: ["absentee", "mail ballot", "mail ballots", "mail-in", "vote by mail", "early voting", "early vote", "drop box", "drop boxes", "ballot drop", "provisional ballot", "provisional ballots", "curbside", "signature verification", "signature cure", "ballot curing", "cure ballots"] },
  { key: "canvass", label: "Canvass, audits and certification", terms: ["canvass", "certif", "audit", "recount", "risk-limiting", "post-election", "official results certified"] },
  { key: "counting", label: "Recounts and missed or miscounted ballots", terms: ["recount", "missed ballots", "missing ballots", "missed votes", "missing votes", "uncounted", "not counted", "weren't counted", "were not counted", "never counted", "went uncounted", "left uncounted", "ballots found", "found ballots", "discovered ballots", "ballots discovered", "lost ballots", "ballots lost", "misplaced ballots", "unopened ballots", "unscanned", "not scanned", "counting error", "counting errors", "vote-counting", "vote counting error", "tabulation error", "reporting error", "miscount", "undercount", "overcount", "double-counted", "counted twice", "discrepanc", "ballot-handling", "ballot handling", "rejected ballots", "late ballots", "spoiled ballots"] },
  { key: "equipment", label: "Voting equipment and ballots", terms: ["tabulator", "voting machine", "voting machines", "voting equipment", "voting system", "voting systems", "ballot printing", "ballot design", "ballot error", "misprint", "e-poll", "poll book", "pollbook", "hand count", "hand-count", "dominion", "election systems & software", "es&s", "hart intercivic"] },
  { key: "legal", label: "Lawsuits and complaints", terms: ["lawsuit", "sued", "sues", "court", "complaint", "injunction", "subpoena", "investigation", "indicted", "charged with", "violation"] },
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
const RESULTS_OK = /\b(certif\w*|audit\w*|recount\w*|canvass\w*|errors?|mistakes?|discrepanc\w*|miss(?:ed|ing)|uncounted|miscount\w*|undercount\w*|overcount\w*|lost|found|misplaced|lawsuit|challenge[sd]?|contest(?:ed)?)\b/i;

const norm = (s: string) => ` ${s.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ")} `;

/** Candidate and campaign stories that mention a court only in passing. */
const CAMPAIGN = /\b(seeking election|seeks election|running for|runs for|announces? (?:candidacy|run|bid)|campaign launch|launches campaign)\b/;

const RECOUNT_VERB =
  /\brecount(?:s|ed|ing)?\s+(?=(?:her|his|their|my|our|its|a|an|how|what|when|why|being|close|terrifying|harrowing|frightening|scary|chilling|emotional|moments?|experiences?|story|stories|memories|life|lives|ordeal|horror|escape|surviving|survival|night|day|days|time|years?|tragedy|attack|shooting|standoff|crash|fire)\b)/g;

/** Stories about elections abroad (search engines mix them in). */
const FOREIGN =
  /\b(?:greece|greek|india|indian|nigeria|nigerian|fiji|kenya|ghana|uganda|pakistan|bangladesh|sri lanka|nepal|philippines|indonesia|malaysia|japan|korea|china|taiwan|hong kong|russia|ukraine|israel|iran|iraq|turkey|egypt|south africa|zimbabwe|zambia|canada|canadian|ontario|quebec|british columbia|alberta|mexico|brazil|argentina|colombia|venezuela|chile|peru|australia|new zealand|britain|british|england|scotland|wales|ireland|germany|german|france|french|italy|spain|portugal|netherlands|poland|hungary|romania|serbia|european union|eu parliament)\b/;

const MISSED_BALLOTS =
  /\b(?:miss(?:ed|ing)|uncounted|lost|found|discovered|misplaced|unopened|uncast|rejected|double[- ]counted)\s+(?:[\d,]+\s+|more\s+|about\s+[\d,]+\s+|hundreds of\s+|thousands of\s+|dozens of\s+)?(?:mail(?:-in)?\s+|absentee\s+|provisional\s+)?(?:ballots|votes)\b|\b(?:ballots|votes)\s+(?:that\s+)?(?:were\s+|went\s+|weren't\s+|was\s+)?(?:never\s+|not\s+)?(?:counted|uncounted|missed|missing|lost|left out)\b/;

export function isResultsStory(title: string): boolean {
  return RESULTS.some((r) => r.test(title)) && !RESULTS_OK.test(title);
}

/** The topics and terms a story matches, or null when it isn't election administration news (or is about results). */
export function classifyStory(title: string, snippet: string | null): { topics: NewsTopic[]; matched: string[] } | null {
  if (isResultsStory(title)) return null;
  // "Residents recount terrifying moments" is telling a story, not a recount of votes.
  const text = norm(`${title} ${snippet ?? ""}`).replace(RECOUNT_VERB, " tells ");
  if (FOREIGN.test(text)) return null;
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
  // "Missed 1,200 ballots", "ballots that were never counted": wording a fixed term list misses.
  const counting = text.match(MISSED_BALLOTS);
  if (counting && !topics.includes("counting")) {
    topics.push("counting");
    matched.add(counting[0].trim());
  }
  // "Legal" alone (a court story that only mentions voting) isn't enough.
  if (!topics.length || (topics.length === 1 && topics[0] === "legal" && (!/\belection/i.test(text) || CAMPAIGN.test(text)))) return null;
  return { topics, matched: [...matched].slice(0, 6) };
}

export function dedupeKey(title: string, outlet: string | null): string {
  return `${title} ${outlet ?? ""}`.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 300);
}

const US_STATES = [
  "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware", "Florida", "Georgia",
  "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine", "Maryland",
  "Massachusetts", "Michigan", "Minnesota", "Mississippi", "Missouri", "Montana", "Nebraska", "Nevada", "New Hampshire",
  "New Jersey", "New Mexico", "New York", "North Carolina", "North Dakota", "Oklahoma", "Oregon", "Pennsylvania",
  "Rhode Island", "South Carolina", "South Dakota", "Tennessee", "Utah", "Vermont", "Virginia", "West Virginia",
  "Wisconsin", "Wyoming", "Texas", "Ohio",
  // "Washington" is left out: it is far more often the capital or a newspaper.
];

const mentions = (text: string, name: string) => new RegExp(`\\b${name.replace(/ /g, "\\s+")}\\b`, "i").test(text);

/**
 * Whether a story is about the feed's state. Search engines drift: a statewide Bing search returns
 * stories from Delaware, Fiji or India, and a county search can return another state's news.
 * A story that names another state but not this one (or one of its places) is dropped; for searches
 * that drift most, the story must name the state or one of its places.
 */
export function aboutState(opts: { state: string; places: string[]; mustName: boolean }, title: string, snippet?: string | null): boolean {
  let text = `${title} ${snippet ?? ""}`;
  const own = mentions(text, opts.state) || opts.places.some((p) => mentions(text, p));
  if (own) return true;
  if (opts.mustName) return false;
  // Take the state's own place names out first, so "Delaware County" isn't read as Delaware.
  for (const p of opts.places) text = text.replace(new RegExp(p.replace(/ /g, "\\s+"), "gi"), " ");
  // "West Virginia" contains "Virginia", "North Carolina" contains "Carolina": check the long names first.
  const others = US_STATES.filter((s) => s !== opts.state).sort((a, b) => b.length - a.length);
  for (const s of others) {
    if (mentions(text, s)) {
      // "Virginia" inside "West Virginia" when the feed is West Virginia's is not another state.
      if (opts.state.includes(s) && mentions(text, opts.state)) continue;
      return false;
    }
  }
  return true;
}
