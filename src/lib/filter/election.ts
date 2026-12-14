import { termRegex } from "./match";

/**
 * Shared election-word check. Pages like Alaska's notice board or a county commission calendar cover every topic,
 * and the page reader sometimes lets unrelated items through, so notices and county-board meetings are kept only
 * if their text uses an election word: these, plus the bill keywords from Settings.
 */
const ELECTION_WORDS = [
  "election", "elections", "ballot", "voter", "voting", "vote", "poll", "polling", "pollbook", "precinct",
  "recount", "canvass", "absentee", "electoral", "elector", "redistricting",
];

/**
 * For county commissions and other bodies that meet about everything (the "County board" pages): words that only
 * show up when an agenda really is about running elections. Plain "vote" and "poll" are left out ("vote to approve").
 */
const STRICT_WORDS = [
  "election", "elections", "ballot", "ballots", "voter", "voters", "polling", "pollbook", "precinct", "precincts",
  "recount", "canvass", "absentee", "electoral", "redistricting", "registrar of voters", "voting equipment",
  "voting system", "voting systems", "vote center", "vote centers", "poll worker", "poll workers", "election department",
  // Election offices
  "board of elections", "board of election commissioners", "election board", "election commission", "elections office",
  "elections division", "election administrator", "elections administrator", "supervisor of elections", "registrar of voters",
  "voter registrar", "voter services", "voter registration", "county recorder elections", "BOE", "BOER",
  "board of elections and registration",
  // Equipment and money for it
  "voting machine", "voting machines", "voting equipment", "election equipment", "tabulator", "tabulators",
  "ballot marking device", "ballot marking devices", "ballot-marking device", "ballot-marking devices", "BMD", "BMDs",
  "poll book", "poll books", "pollbooks", "e-pollbook", "e-pollbooks", "electronic poll book", "electronic poll books",
  "ballot printing", "ballot on demand", "election security", "HAVA", "Help America Vote Act",
  // Election equipment and services vendors
  "Dominion Voting", "Election Systems & Software", "Election Systems and Software", "ES&S", "Hart InterCivic",
  "Clear Ballot", "KnowInk", "Tenex", "Enhanced Voting", "Democracy Live", "VR Systems", "Unisyn", "BallotTrax",
];

/** "Election of Chair and Vice Chair", "elect officers", "officer elections": a board choosing its own officers, not an election. */
const OFFICER_ELECTION =
  /\b(?:annual\s+)?(?:elections?|elect(?:ing)?|selection)\s+(?:of\s+)?(?:(?:a|the|new|its|board|committee|commission|[A-Z]{2,6})\s+){0,3}(?:chair(?:man|person|woman)?|vice[-\s]?chair\w*|officers?|president|vice[-\s]?president|secretary|treasurer|clerk|members?\s+to\b|at[-\s]large|positions?\b)[^.;]*|\b(?:chair(?:man|person)?|officers?)(?:\s+and\s+vice[-\s]?chair\w*)?\s+elections?\b/gi;
/** "Approval of minutes of ... the Canvass meeting of Nov 13" is housekeeping, not election business. */
const MINUTES = /\b(?:approv\w*|accept\w*|adopt\w*)\s+(?:of\s+)?(?:the\s+)?(?:[\w-]+\s+){0,2}?minutes\b[^.;]*/gi;

export const stripOfficerElections = (text: string) => text.replace(OFFICER_ELECTION, " ").replace(MINUTES, " ");

export function electionTest(keywords: string[], opts: { strict?: boolean } = {}) {
  const words = opts.strict ? STRICT_WORDS : ELECTION_WORDS;
  const patterns = [...new Set([...words, ...keywords])].map(termRegex);
  return (...parts: (string | null | undefined)[]) => {
    const text = stripOfficerElections(parts.filter(Boolean).join(" "));
    return patterns.some((p) => p.test(text));
  };
}

/** Strict check with no Settings keywords, for picking election items out of an agenda. */
export const isElectionAgendaItem = electionTest([], { strict: true });
