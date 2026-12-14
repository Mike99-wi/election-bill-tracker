/**
 * Starting list of meeting pages to check (27), chosen with the team on 2026-11-29. Editable in Settings.
 * RSS feeds and Legistar boards are read directly (no Firecrawl credits); other pages go through Firecrawl.
 */
import { FEDERAL_MEETING_SOURCES } from "@/lib/federal/register";

export type SourceKind = "election" | "certification" | "general";
/** backupUrl: an official second source read only when the main one fails. */
export type SourceSeed = { state: string; name: string; url: string; kind: SourceKind; backupUrl?: string };

export const STARTING_SOURCES: SourceSeed[] = [
  // Wisconsin
  { state: "Wisconsin", name: "Wisconsin Elections Commission", url: "https://elections.wi.gov/commission-meetings-and-minutes", kind: "election" },
  { state: "Wisconsin", name: "Milwaukee Board of Election Commissioners", url: "https://milwaukee.legistar.com/DepartmentDetail.aspx?ID=2038&GUID=3D515A6E-C77B-4F2A-B51E-534B40DF7CF0", kind: "election" },
  // Michigan
  { state: "Michigan", name: "Board of State Canvassers", url: "https://www.michigan.gov/sos/elections/bsc", kind: "certification" },
  { state: "Michigan", name: "Wayne County Board of Canvassers", url: "https://www.waynecountymi.gov/Government/Elected-Officials/Clerk/Elections/Board-of-Canvassers", kind: "certification" },
  { state: "Michigan", name: "Oakland County Board of Canvassers", url: "https://elections.oaklandcountymi.gov/government/clerk-register-of-deeds/elections-voting/board-information/meeting-resources", kind: "certification" },
  // Pennsylvania
  { state: "Pennsylvania", name: "Election Law Advisory Board", url: "https://jsg.legis.state.pa.us/act12.cfm", kind: "election" },
  { state: "Pennsylvania", name: "Philadelphia City Commissioners", url: "https://vote.phila.gov/resources-data/commissioner-meetings/commissioner-meetings/", kind: "election" },
  { state: "Pennsylvania", name: "Allegheny County Board of Elections", url: "https://www.alleghenycounty.us/Government/Elections/Board-of-Elections", kind: "election" },
  { state: "Pennsylvania", name: "Montgomery County Election Board", url: "https://www.montgomerycountypa.gov/events?department=27&page=0&category=40", kind: "election" },
  { state: "Pennsylvania", name: "Bucks County Board of Elections", url: "https://www.buckscounty.gov/RSSFeed.aspx?ModID=58&CID=Board-of-Elections-Meetings-and-Events-49", kind: "election" },
  // Added 2026-12-14: more Pennsylvania counties, with commissioners'/council meetings for election items.
  { state: "Pennsylvania", name: "Delaware County Board of Elections", url: "https://delcopa.gov/vote/boe", kind: "election" },
  { state: "Pennsylvania", name: "Delaware County Council", url: "https://delcopa.gov/council/calendar", kind: "general" },
  { state: "Pennsylvania", name: "Chester County Commissioners and Board of Elections", url: "https://www.chesco.org/AgendaCenter", kind: "general" },
  { state: "Pennsylvania", name: "Lancaster County Board of Elections", url: "https://co.lancaster.pa.us/AgendaCenter/Board-of-Elections-6", kind: "election" },
  { state: "Pennsylvania", name: "Lancaster County Commissioners", url: "https://co.lancaster.pa.us/AgendaCenter", kind: "general" },
  { state: "Pennsylvania", name: "Lehigh County Board of Elections", url: "https://www.lehighcounty.org/Departments/Voter-Registration/Election-Board", kind: "election" },
  { state: "Pennsylvania", name: "Northampton County Election Commission", url: "https://www.norcopa.gov/election-commission-agenda-minutes", kind: "election" },
  { state: "Pennsylvania", name: "Northampton County Council", url: "https://www.norcopa.gov/master-calendar", kind: "general" },
  { state: "Pennsylvania", name: "Luzerne County Board of Elections and Registration", url: "https://www.luzernecounty.org/AgendaCenter/Search/?CIDs=8,2", kind: "election" },
  { state: "Pennsylvania", name: "Luzerne County Council", url: "https://www.luzernecounty.org/AgendaCenter", kind: "general" },
  { state: "Pennsylvania", name: "Berks County Commissioners and Election Board", url: "https://www.berkspa.gov/departments/commissioners/meetings", kind: "general" },
  { state: "Pennsylvania", name: "Erie County Board of Elections", url: "https://www.eriecountycouncilpa.gov/elections-voting/election-board-meetings", kind: "election" },
  { state: "Pennsylvania", name: "Erie County Council", url: "https://www.eriecountycouncilpa.gov/county-council/agendas-and-meetings", kind: "general" },
  { state: "Pennsylvania", name: "York County Commissioners and Board of Elections (2026 page; update yearly)", url: "https://www.yorkcountypa.gov/1275/_2026", kind: "general" },
  { state: "Pennsylvania", name: "Westmoreland County Board of Elections", url: "https://www.westmorelandcountypa.gov/264/Board-of-Elections", kind: "election" },
  { state: "Pennsylvania", name: "Westmoreland County Commissioners", url: "https://www.westmorelandcountypa.gov/AgendaCenter/Board-of-Commissioners-Meetings-13", kind: "general" },
  { state: "Pennsylvania", name: "Dauphin County Board of Elections", url: "https://www.dauphincounty.gov/government/publicly-elected-officials/commissioners/commissioner-meetings/election-board-minutes", kind: "election" },
  { state: "Pennsylvania", name: "Montgomery County Commissioners", url: "https://www.montgomerycountypa.gov/your-government/administration/commissioners-office/board-commissioners-meeting", kind: "general" },
  { state: "Pennsylvania", name: "Bucks County Commissioners", url: "https://www.buckscounty.gov/129/Meeting-Agendas-Minutes-Videos-Portal", kind: "general" },
  { state: "Pennsylvania", name: "Allegheny County Council", url: "https://allegheny.legistar.com/Calendar.aspx", kind: "general" },
  // Texas
  { state: "Texas", name: "Dallas County Elections Commission", url: "https://www.dallascountyvotes.org/category/news-announcements/ec/feed/", kind: "election" },
  { state: "Texas", name: "Bexar County Election Commission & Elections Board", url: "https://www.bexar.org/RSSFeed.aspx?ModID=65&CID=Elections-Board-and-Canvass-Agendas-3", kind: "election" },
  { state: "Texas", name: "Tarrant County Elections Commission", url: "https://www.tarrantcountytx.gov/en/commissioners-court/boards---commissions/tarrant-county-elections-commission.html", kind: "election" },
  { state: "Texas", name: "Harris County Commissioners Court", url: "https://agenda.harriscountytx.gov/", kind: "general" },
  // North Carolina
  { state: "North Carolina", name: "State Board of Elections", url: "https://www.ncsbe.gov/event-terms/board-meetings", kind: "election" },
  { state: "North Carolina", name: "Wake County Board of Elections", url: "https://www.wake.gov/departments-government/board-elections", kind: "election" },
  { state: "North Carolina", name: "Mecklenburg County Board of Elections", url: "https://vote.mecknc.gov/Calendar", kind: "election" },
  // Arizona
  { state: "Arizona", name: "Maricopa County Board of Supervisors", url: "https://www.maricopa.gov/AgendaCenter", kind: "general" },
  { state: "Arizona", name: "Pima County Board of Supervisors", url: "https://pima.legistar.com/Calendar.aspx", kind: "general" },
  // Nevada
  { state: "Nevada", name: "Nevada Secretary of State public meetings", url: "https://www.nvsos.gov/sos-information/news/public-notices", kind: "general" },
  { state: "Nevada", name: "Clark County Commission", url: "https://clark.legistar.com/Calendar.aspx", kind: "general", backupUrl: "https://www.clarkcountynv.gov/government/board_of_county_commissioners/county-meeting-agendas" },
  { state: "Nevada", name: "Washoe County Commission", url: "https://washoe-nv.legistar.com/Calendar.aspx", kind: "general", backupUrl: "https://washoelife.washoecounty.gov/category/washoe-county/board-of-county-commissioners/commission-agenda/feed/" },
  // Ohio
  { state: "Ohio", name: "Ohio Ballot Board", url: "https://www.ohiosos.gov/office/duties-and-responsibilities/ohio-ballot-board/currently-circulating-petitions", kind: "certification" },
  { state: "Ohio", name: "Franklin County Board of Elections", url: "https://vote.franklincountyohio.gov/about/calendar", kind: "election" },
  { state: "Ohio", name: "Cuyahoga County Board of Elections", url: "https://boe.cuyahogacounty.gov/", kind: "election" },
  { state: "Ohio", name: "Hamilton County Board of Elections", url: "https://votehamiltoncountyohio.gov/category/board-meeting-notices/feed/", kind: "election" },
  // Iowa
  // Federal (Federal Register and committee pages; see src/lib/federal/register.ts)
  ...FEDERAL_MEETING_SOURCES.map((f) => ({ state: "Federal", name: f.name, url: f.url, kind: f.kind, ...(f.backupUrl ? { backupUrl: f.backupUrl } : {}) })),
  { state: "Iowa", name: "Polk County Board of Supervisors", url: "https://www.polkcountyiowa.gov/board-of-supervisors/meeting-agenda-and-minutes/", kind: "general" },
];
