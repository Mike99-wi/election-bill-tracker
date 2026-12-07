/**
 * Starting legislature pages for the Firecrawl backup (target states only, chosen with the team on 2026-12-07).
 * Editable in Settings. {year} becomes the current year; {oddyear} the first year of the two-year session.
 * Pages marked "check" in the name weren't confirmed to list new bills with titles; fix them in Settings if they come back empty.
 */
export type BillPageSeed = { state: string; name: string; url: string };

export const TARGET_STATES = [
  "Wisconsin", "Michigan", "Pennsylvania", "Texas", "North Carolina",
  "Arizona", "Nevada", "Ohio", "Iowa", "Alaska",
] as const;

export const STARTING_BILL_PAGES: BillPageSeed[] = [
  { state: "Wisconsin", name: "Assembly bills", url: "https://docs.legis.wisconsin.gov/{oddyear}/proposals/reg/asm/bill" },
  { state: "Wisconsin", name: "Senate bills", url: "https://docs.legis.wisconsin.gov/{oddyear}/proposals/reg/sen/bill" },
  { state: "Michigan", name: "Recent activity (check)", url: "https://www.legislature.mi.gov/" },
  { state: "Pennsylvania", name: "Bills (check)", url: "https://www.palegis.us/legislation/bills" },
  { state: "Texas", name: "Bills filed today (check session code)", url: "https://capitol.texas.gov/Reports/Report.aspx?LegSess=90R&ID=todayfiled" },
  { state: "North Carolina", name: "Bills by last action", url: "https://www.ncleg.gov/Legislation/Bills/LastActionByYear/{oddyear}/All" },
  { state: "Arizona", name: "Bill list", url: "https://www.azleg.gov/bills/" },
  { state: "Nevada", name: "2027 session bills", url: "https://www.leg.state.nv.us/App/NELIS/REL/84th2027/Bills/List" },
  { state: "Ohio", name: "137th GA legislation", url: "https://statusreport.lsc.ohio.gov/legislation/137" },
  { state: "Iowa", name: "All bills", url: "https://www.legis.iowa.gov/legislation/findLegislation/allbills" },
  { state: "Alaska", name: "Prefiled bills (35th Legislature)", url: "https://www.akleg.gov/basis/Bill/Prefile/35" },
];

/** Fills in {year} and {oddyear}. */
export function pageUrl(url: string, today: Date): string {
  const y = today.getUTCFullYear();
  return url.replaceAll("{year}", String(y)).replaceAll("{oddyear}", String(y % 2 ? y : y - 1));
}
