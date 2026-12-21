/**
 * MOCKUP ONLY: made-up stories to show how a Local News section could look.
 * Outlet names are invented; nothing here is real reporting.
 */
export type NewsTopic = "administration" | "canvass" | "equipment" | "legal" | "officials" | "measures";

export const NEWS_TOPICS: { key: NewsTopic; label: string }[] = [
  { key: "administration", label: "Election administration" },
  { key: "canvass", label: "Canvass and recounts" },
  { key: "equipment", label: "Voting equipment" },
  { key: "legal", label: "Lawsuits and complaints" },
  { key: "officials", label: "Election officials" },
  { key: "measures", label: "Local ballot measures" },
];

export type SampleStory = {
  id: number;
  state: string;
  place: string;
  outlet: string;
  published: string; // YYYY-MM-DD
  headline: string;
  snippet: string;
  topics: NewsTopic[];
  matched: string[];
  related?: { label: string; href: string };
  isNew?: boolean;
};

export const SAMPLE_STORIES: SampleStory[] = [
  {
    id: 1, state: "Pennsylvania", place: "Sample County", outlet: "Sample County Courier (sample)", published: "2026-12-20", isNew: true,
    headline: "County board weighs adding two ballot drop boxes before the spring primary",
    snippet: "Commissioners heard a staff proposal for drop boxes at the library branches. A vote is expected at the January meeting after a public comment period.",
    topics: ["administration"], matched: ["drop box", "primary"],
    related: { label: "Public meeting: county board, Jan 7", href: "/meetings" },
  },
  {
    id: 2, state: "Nevada", place: "Example County", outlet: "Example Valley Tribune (sample)", published: "2026-12-19", isNew: true,
    headline: "Registrar says canvass wrapped on schedule; board approves minutes",
    snippet: "The registrar told commissioners the post-election audit found no discrepancies. The board approved minutes of last month's canvass meeting without discussion.",
    topics: ["canvass"], matched: ["canvass", "audit"],
    related: { label: "Public meeting: county commission, Dec 15", href: "/meetings" },
  },
  {
    id: 3, state: "Wisconsin", place: "Sampleton", outlet: "Sampleton Daily Record (sample)", published: "2026-12-18", isNew: true,
    headline: "City clerk to retire after 22 years running local elections",
    snippet: "The council will name an interim clerk next month. Candidates must complete state election administration training before the April election.",
    topics: ["officials"], matched: ["clerk", "election"],
  },
  {
    id: 4, state: "Michigan", place: "Placeholder Township", outlet: "Lakeshore News (sample)", published: "2026-12-17",
    headline: "Township approves contract for new ballot tabulators",
    snippet: "The board voted 5-2 to replace tabulators that are more than ten years old. The vendor will train election workers before the May election.",
    topics: ["equipment"], matched: ["tabulator", "election workers"],
    related: { label: "Bill: voting equipment certification", href: "/?q=voting+equipment" },
  },
  {
    id: 5, state: "Arizona", place: "Example County", outlet: "Desert Example Times (sample)", published: "2026-12-16",
    headline: "Lawsuit asks court to review county's signature verification rules",
    snippet: "A voter group filed suit over how early ballot signatures are checked. The county attorney said the office will respond within 20 days.",
    topics: ["legal"], matched: ["signature verification", "early ballot"],
  },
  {
    id: 6, state: "Ohio", place: "Sample City", outlet: "Sample City Ledger (sample)", published: "2026-12-15",
    headline: "Board of elections certifies school levy for May ballot",
    snippet: "The board certified the levy language submitted by the school district. Voters will decide the measure in the May primary.",
    topics: ["measures", "administration"], matched: ["board of elections", "ballot"],
  },
  {
    id: 7, state: "North Carolina", place: "Example County", outlet: "Piedmont Example Post (sample)", published: "2026-12-12",
    headline: "Early voting sites for 2027 municipal elections up for public comment",
    snippet: "The county board posted a draft early voting plan with five sites and asked residents to comment by January 9.",
    topics: ["administration"], matched: ["early voting"],
    related: { label: "Notice: comment on early voting plan", href: "/notices" },
  },
  {
    id: 8, state: "Iowa", place: "Sample County", outlet: "Prairie Sample Gazette (sample)", published: "2026-12-10",
    headline: "Auditor requests recount equipment funding in next year's budget",
    snippet: "The county auditor asked supervisors for money to buy a second high-speed scanner, citing slow recounts in close local races.",
    topics: ["equipment", "canvass"], matched: ["auditor", "recount"],
  },
];
