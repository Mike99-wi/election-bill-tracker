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

export function electionTest(keywords: string[]) {
  const patterns = [...new Set([...ELECTION_WORDS, ...keywords])].map(termRegex);
  return (...parts: (string | null | undefined)[]) => {
    const text = parts.filter(Boolean).join(" ");
    return patterns.some((p) => p.test(text));
  };
}

