/**
 * Starting list of free feeds for Local News, built from the target states and the counties whose
 * election boards the Public Meeting Calendar follows. Editable in Settings.
 */
import { TARGET_STATES } from "@/lib/backup/pages";

export type NewsKind = "google" | "bing" | "rss" | "reddit" | "bluesky";
export type NewsFeedSeed = { state: string; place: string | null; kind: NewsKind; query: string };

export const NEWS_KINDS: { key: NewsKind; label: string; social: boolean; help: string }[] = [
  { key: "google", label: "Google News search", social: false, help: "Search words, as you'd type them into Google News" },
  { key: "bing", label: "Bing News search", social: false, help: "Search words" },
  { key: "rss", label: "News feed (RSS)", social: false, help: "The feed's web address, e.g. a local paper's politics RSS" },
  { key: "reddit", label: "Reddit", social: true, help: "subreddit|search words, e.g. wisconsin|election OR ballot" },
  { key: "bluesky", label: "Bluesky", social: true, help: "Search words (needs a Bluesky login in the environment settings)" },
];

/** Words that pull in election administration stories; the matcher then keeps only the relevant ones. */
const ADMIN_WORDS = '(election OR elections OR ballot OR ballots OR voter OR voters OR "poll workers" OR canvass OR recount OR clerk)';

export const COUNTY_FEEDS: { state: string; place: string }[] = [
  { state: "Wisconsin", place: "Milwaukee" }, { state: "Wisconsin", place: "Dane County" },
  { state: "Michigan", place: "Wayne County" }, { state: "Michigan", place: "Oakland County" },
  { state: "Pennsylvania", place: "Philadelphia" }, { state: "Pennsylvania", place: "Allegheny County" },
  { state: "Pennsylvania", place: "Montgomery County" }, { state: "Pennsylvania", place: "Bucks County" },
  { state: "Pennsylvania", place: "Delaware County" }, { state: "Pennsylvania", place: "Chester County" },
  { state: "Pennsylvania", place: "Lancaster County" }, { state: "Pennsylvania", place: "Berks County" },
  { state: "Pennsylvania", place: "Lehigh County" }, { state: "Pennsylvania", place: "Northampton County" },
  { state: "Pennsylvania", place: "Luzerne County" }, { state: "Pennsylvania", place: "York County" },
  { state: "Pennsylvania", place: "Dauphin County" }, { state: "Pennsylvania", place: "Erie County" },
  { state: "Pennsylvania", place: "Westmoreland County" },
  { state: "Texas", place: "Harris County" }, { state: "Texas", place: "Dallas County" },
  { state: "Texas", place: "Tarrant County" }, { state: "Texas", place: "Bexar County" },
  { state: "North Carolina", place: "Wake County" }, { state: "North Carolina", place: "Mecklenburg County" },
  { state: "Arizona", place: "Maricopa County" }, { state: "Arizona", place: "Pima County" },
  { state: "Nevada", place: "Clark County" }, { state: "Nevada", place: "Washoe County" },
  { state: "Ohio", place: "Cuyahoga County" }, { state: "Ohio", place: "Franklin County" }, { state: "Ohio", place: "Hamilton County" },
  { state: "Iowa", place: "Polk County" },
];

const SUBREDDITS: Record<string, string> = {
  Wisconsin: "wisconsin", Michigan: "Michigan", Pennsylvania: "Pennsylvania", Texas: "texas", "North Carolina": "NorthCarolina",
  Arizona: "arizona", Nevada: "Nevada", Ohio: "Ohio", Iowa: "Iowa", Alaska: "alaska",
};

/** Statewide Google News search. */
export const googleQuery = (state: string) =>
  `"${state}" ("election officials" OR "election administration" OR "elections commission" OR "board of elections" OR "county clerk" OR "secretary of state" OR "voter rolls" OR "poll workers" OR recount OR "uncounted ballots" OR "missing ballots" OR "ballots found" OR "counting error")`;
/** Earlier statewide Google query; the "-results" left out recount and missed-ballot stories. */
export const oldGoogleQuery = (state: string) =>
  `"${state}" ("election officials" OR "election administration" OR "elections commission" OR "board of elections" OR "county clerk" OR "secretary of state" OR "voter rolls" OR "poll workers") -results`;
/** Bing reads a bare OR across the whole query, so the state name is quoted and the rest grouped. */
export const bingQuery = (state: string) => `"${state}" (election officials OR "election administration" OR "voter registration" OR "poll workers" OR recount OR "uncounted ballots" OR "missing ballots")`;
/** The first Bing query, which pulled in stories from anywhere. */
export const oldBingQuery = (state: string) => `${state} election officials OR "election administration" OR "voter registration" OR "poll workers"`;

export const countyQuery = (place: string, state: string) => `"${place}" ${state} ${ADMIN_WORDS}`;
export const oldCountyQuery = (place: string, state: string) => `"${place}" ${state} ${ADMIN_WORDS} -results`;

export function startingNewsFeeds(): NewsFeedSeed[] {
  const out: NewsFeedSeed[] = [];
  for (const state of TARGET_STATES) {
    out.push({ state, place: null, kind: "google", query: googleQuery(state) });
    out.push({ state, place: null, kind: "bing", query: bingQuery(state) });
    out.push({ state, place: null, kind: "reddit", query: `${SUBREDDITS[state]}|election OR ballot OR voter OR clerk` });
    out.push({ state, place: null, kind: "bluesky", query: `${state} election administration` });
  }
  for (const { state, place } of COUNTY_FEEDS) {
    out.push({ state, place, kind: "google", query: countyQuery(place, state) });
  }
  return out;
}
