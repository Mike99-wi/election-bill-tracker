/**
 * Starting list of places states publish election rule notices (chosen with the team on 2026-12-01).
 * Editable in Settings. Ethics and campaign-finance agencies are left out on purpose.
 * A {year} in an address is replaced with the current year when the page is checked.
 */
import { FEDERAL_NOTICE_SOURCES } from "@/lib/federal/register";

export type NoticeSourceSeed = { state: string; name: string; url: string };

export const STARTING_NOTICE_SOURCES: NoticeSourceSeed[] = [
  { state: "Wisconsin", name: "Active rule scope statements (all agencies)", url: "https://docs.legis.wisconsin.gov/code/scope_statements/active" },
  { state: "Wisconsin", name: "DOJ: AG opinion requests open for comment", url: "https://www.wisdoj.gov/Pages/AboutUs/comment-on-attorney-general-opinion-requests.aspx" },
  { state: "Michigan", name: "Pending rulemaking (Administrative Rules System)", url: "https://ars.apps.lara.state.mi.us/" },
  { state: "North Carolina", name: "State Board of Elections rulemaking", url: "https://www.ncsbe.gov/about-elections/legal-resources/rulemaking" },
  { state: "Arizona", name: "Administrative Register filing log", url: "https://apps.azsos.gov/public_services/register/{year}/Online_Log.html" },
  { state: "Arizona", name: "Elections Procedures Manual", url: "https://azsos.gov/elections/about-elections/elections-procedures/epm" },
  { state: "Nevada", name: "Administrative regulation notices (LCB)", url: "https://www.leg.state.nv.us/App/Notice/A" },
  { state: "Ohio", name: "Register of Ohio: upcoming rule hearings", url: "https://www.registerofohio.state.oh.us/hearings/hearingsSearch" },
  { state: "Iowa", name: "Rules open for comment", url: "https://rules.iowa.gov/Notice" },
  { state: "Alaska", name: "Online Public Notices", url: "https://aws.state.ak.us/OnlinePublicNotices/" },
  ...FEDERAL_NOTICE_SOURCES.map((f) => ({ state: "Federal", ...f })),
];
