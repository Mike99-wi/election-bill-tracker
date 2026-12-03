/**
 * Statutory election deadlines for the 10 tracked states, 2027–2028.
 *
 * Each date is computed from the rule written in the statute (for example "15th Tuesday before the primary"),
 * so the same rules can be extended to later years. Researched from the state codes in December 2026.
 * Laws change and legislatures sometimes move election dates for one cycle, so every entry links to its statute,
 * and the page tells readers to confirm dates with the state's own election calendar.
 */
import {
  addDays, businessDaysAfter, businessDaysBefore, make, nthWeekday, tuesdayAfterFirstMonday,
  weekdayAfter, weekdayBefore, type Ymd,
} from "./dates";

export const CATEGORIES = [
  { key: "election", label: "Election days" },
  { key: "ballot-access", label: "Ballot access" },
  { key: "pollworker-party", label: "Poll worker nominations by parties" },
  { key: "pollworker-appoint", label: "Poll worker hiring and appointment" },
  { key: "la", label: "Logic and accuracy testing" },
  { key: "observers", label: "Observer and challenger nominations" },
  { key: "adjudication", label: "Ballot processing and adjudication" },
  { key: "canvass", label: "Canvass and certification" },
] as const;
export type Category = (typeof CATEGORIES)[number]["key"];

export type CalendarEvent = {
  date: Ymd;
  /** Last day of a window, when the entry is a range. */
  endDate?: Ymd;
  state: string;
  category: Category;
  title: string;
  /** The rule in plain words, with the time of day when the statute sets one. */
  rule: string;
  cite: string;
  url: string;
};

export type Irregularity = { state: string; category: Category; note: string; cite: string; url: string };

type Election = { state: string; date: Ymd; name: string; statewide: boolean; federal: boolean; presidentialGeneral?: boolean };

// ---- Statute links ----
const WI = (s: string) => `https://docs.legis.wisconsin.gov/document/statutes/${s}`;
const MI = (s: string) => `https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-168-${s}`;
const PA = "https://www.legis.state.pa.us/WU01/LI/LI/US/HTM/1937/0/0320..HTM";
const TX = (ch: number) => `https://statutes.capitol.texas.gov/Docs/EL/htm/EL.${ch}.htm`;
const NC = (s: string) => `https://www.ncleg.gov/EnactedLegislation/Statutes/HTML/BySection/Chapter_163/GS_163-${s}.html`;
const AZ = (s: string) => `https://www.azleg.gov/ars/16/${s.padStart(5, "0")}.htm`;
const NV = "https://www.leg.state.nv.us/NRS/NRS-293.html";
const NVB = "https://www.leg.state.nv.us/NRS/NRS-293B.html";
const OH = (s: string) => `https://codes.ohio.gov/ohio-revised-code/section-${s}`;
const IA = (s: string) => `https://www.legis.iowa.gov/docs/code/${s}.pdf`;
const AK = (s: string) => `https://www.akleg.gov/basis/statutes.asp?media=print&secStart=${s}&secEnd=${s}`;

const TUE = 2, MON = 1, THU = 4, FRI = 5, SAT = 6;

// ---- Election days ----
const GENERAL_2028 = tuesdayAfterFirstMonday(2028, 11); // Nov 7, 2028
const NOV_2027 = tuesdayAfterFirstMonday(2027, 11); // Nov 2, 2027

export const ELECTIONS: Election[] = [
  // Wisconsin: spring primary 3rd Tuesday in Feb, spring election 1st Tuesday in April, partisan primary 2nd Tuesday in August.
  { state: "Wisconsin", date: nthWeekday(2027, 2, TUE, 3), name: "Spring primary", statewide: true, federal: false },
  { state: "Wisconsin", date: nthWeekday(2027, 4, TUE, 1), name: "Spring election", statewide: true, federal: false },
  { state: "Wisconsin", date: nthWeekday(2028, 2, TUE, 3), name: "Spring primary", statewide: true, federal: false },
  { state: "Wisconsin", date: nthWeekday(2028, 4, TUE, 1), name: "Spring election and presidential preference primary", statewide: true, federal: true },
  { state: "Wisconsin", date: nthWeekday(2028, 8, TUE, 2), name: "Partisan primary", statewide: true, federal: true },
  { state: "Wisconsin", date: GENERAL_2028, name: "General election", statewide: true, federal: true, presidentialGeneral: true },
  // Michigan: May and November local election dates; presidential primary 4th Tuesday in February (MCL 168.613a); August primary.
  { state: "Michigan", date: tuesdayAfterFirstMonday(2027, 5), name: "May election (local)", statewide: false, federal: false },
  { state: "Michigan", date: NOV_2027, name: "November election (local)", statewide: false, federal: false },
  { state: "Michigan", date: nthWeekday(2028, 2, TUE, 4), name: "Presidential primary", statewide: true, federal: true },
  { state: "Michigan", date: tuesdayAfterFirstMonday(2028, 8), name: "August primary", statewide: true, federal: true },
  { state: "Michigan", date: GENERAL_2028, name: "General election", statewide: true, federal: true, presidentialGeneral: true },
  // Pennsylvania: municipal primary 3rd Tuesday in May; presidential-year primary 4th Tuesday in April.
  { state: "Pennsylvania", date: nthWeekday(2027, 5, TUE, 3), name: "Municipal primary", statewide: true, federal: false },
  { state: "Pennsylvania", date: NOV_2027, name: "Municipal election", statewide: true, federal: false },
  { state: "Pennsylvania", date: nthWeekday(2028, 4, TUE, 4), name: "General primary", statewide: true, federal: true },
  { state: "Pennsylvania", date: GENERAL_2028, name: "General election", statewide: true, federal: true, presidentialGeneral: true },
  // Texas: uniform May date (1st Saturday in May), November constitutional amendment election; March primary, May runoff (4th Tuesday).
  { state: "Texas", date: nthWeekday(2027, 5, SAT, 1), name: "Uniform May election (local)", statewide: false, federal: false },
  { state: "Texas", date: NOV_2027, name: "Constitutional amendment election", statewide: true, federal: false },
  { state: "Texas", date: nthWeekday(2028, 3, TUE, 1), name: "Primary election", statewide: true, federal: true },
  { state: "Texas", date: nthWeekday(2028, 5, TUE, 4), name: "Primary runoff", statewide: true, federal: true },
  { state: "Texas", date: GENERAL_2028, name: "General election", statewide: true, federal: true, presidentialGeneral: true },
  // North Carolina: November municipal elections; primary Tuesday after the 1st Monday in March in presidential years (G.S. 163-213.2).
  { state: "North Carolina", date: NOV_2027, name: "Municipal general election", statewide: false, federal: false },
  { state: "North Carolina", date: tuesdayAfterFirstMonday(2028, 3), name: "Primary election", statewide: true, federal: true },
  { state: "North Carolina", date: GENERAL_2028, name: "General election", statewide: true, federal: true, presidentialGeneral: true },
  // Arizona: presidential preference election the Tuesday after March 15 (A.R.S. 16-241); primary 1st Tuesday in August.
  { state: "Arizona", date: weekdayAfter(make(2028, 3, 15), TUE), name: "Presidential preference election", statewide: true, federal: true },
  { state: "Arizona", date: nthWeekday(2028, 8, TUE, 1), name: "Primary election", statewide: true, federal: true },
  { state: "Arizona", date: GENERAL_2028, name: "General election", statewide: true, federal: true, presidentialGeneral: true },
  // Nevada: presidential preference primary 1st Tuesday in February (NRS 298.650); primary 2nd Tuesday in June.
  { state: "Nevada", date: nthWeekday(2028, 2, TUE, 1), name: "Presidential preference primary", statewide: true, federal: true },
  { state: "Nevada", date: nthWeekday(2028, 6, TUE, 2), name: "Primary election", statewide: true, federal: true },
  { state: "Nevada", date: GENERAL_2028, name: "General election", statewide: true, federal: true, presidentialGeneral: true },
  // Ohio: May primary in odd years; in presidential years the primary is the 3rd Tuesday after the 1st Monday in March (R.C. 3501.01).
  { state: "Ohio", date: tuesdayAfterFirstMonday(2027, 5), name: "Primary election", statewide: true, federal: false },
  { state: "Ohio", date: NOV_2027, name: "General election", statewide: true, federal: false },
  { state: "Ohio", date: weekdayAfter(nthWeekday(2028, 3, MON, 1), TUE, 3), name: "Primary election", statewide: true, federal: true },
  { state: "Ohio", date: GENERAL_2028, name: "General election", statewide: true, federal: true, presidentialGeneral: true },
  // Iowa: November city elections in odd years; primary Tuesday after the 1st Monday in June.
  { state: "Iowa", date: NOV_2027, name: "City election", statewide: false, federal: false },
  { state: "Iowa", date: tuesdayAfterFirstMonday(2028, 6), name: "Primary election", statewide: true, federal: true },
  { state: "Iowa", date: GENERAL_2028, name: "General election", statewide: true, federal: true, presidentialGeneral: true },
  // Alaska: primary 3rd Tuesday in August.
  { state: "Alaska", date: nthWeekday(2028, 8, TUE, 3), name: "Primary election", statewide: true, federal: true },
  { state: "Alaska", date: GENERAL_2028, name: "General election", statewide: true, federal: true, presidentialGeneral: true },
];

const isPrimary = (e: Election) => /primary/i.test(e.name) && !/presidential|runoff/i.test(e.name);
const label = (e: Election) => `${e.name}, ${new Date(`${e.date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}`;

// ---- Rules that run off each election ----
function perElection(e: Election): CalendarEvent[] {
  const ev = (date: Ymd, category: Category, title: string, rule: string, cite: string, url: string, endDate?: Ymd): CalendarEvent => ({
    date, endDate, state: e.state, category, title: `${title} (${label(e)})`, rule, cite, url,
  });
  const out: CalendarEvent[] = [];
  const d = e.date;

  switch (e.state) {
    case "Wisconsin": {
      out.push(ev(addDays(d, -10), "la", "Public test of voting equipment window", "Test on any day not more than 10 days before election day, with 48 hours' public notice.", "Wis. Stat. § 5.84(1)", WI("5.84"), addDays(d, -1)));
      out.push(ev(weekdayAfter(d, FRI), "adjudication", "Provisional ballots: proof of ID due", "Voter must provide missing ID to the municipal clerk by 4 p.m. on the Friday after the election.", "Wis. Stat. § 6.97(3)(b)", WI("6.97")));
      if (e.presidentialGeneral) {
        out.push(ev(weekdayAfter(d, FRI), "canvass", "Municipal canvass begins", "Municipal board of canvassers begins no later than noon on the Friday after a presidential election.", "Wis. Stat. § 7.53(2)", WI("7.53")));
        out.push(ev(weekdayAfter(d, SAT), "canvass", "County canvass begins", "County board of canvassers opens the returns no later than noon on the Saturday after a presidential election.", "Wis. Stat. § 7.60(3)", WI("7.60")));
        out.push(ev(addDays(d, 7), "canvass", "County results due to the Elections Commission", "County clerk delivers the certified statement no later than 7 days after a presidential election.", "Wis. Stat. § 7.60(5)", WI("7.60")));
        out.push(ev(addDays(d, 21), "canvass", "State certification", "Commission chair concludes the state canvass no later than 21 days after a presidential election.", "Wis. Stat. § 7.70(3)(cm)", WI("7.70")));
      } else {
        out.push(ev(weekdayAfter(d, MON), "canvass", "Municipal canvass begins", "Municipal board of canvassers begins no later than 9 a.m. on the Monday after the election.", "Wis. Stat. § 7.53(2)", WI("7.53")));
        out.push(ev(weekdayAfter(d, TUE), "canvass", "County canvass begins", "County board of canvassers opens the returns no later than 9 a.m. on the Tuesday after the election.", "Wis. Stat. § 7.60(3)", WI("7.60")));
        const partisan = /partisan/i.test(e.name);
        const spring = /spring primary/i.test(e.name);
        out.push(ev(addDays(d, spring ? 9 : 10), "canvass", "County results due to the Elections Commission", `County clerk delivers the certified statement no later than ${spring ? 9 : 10} days after the election.`, "Wis. Stat. § 7.60(5)", WI("7.60")));
        const stateDate = spring ? weekdayAfter(d, TUE, 2) : partisan ? weekdayAfter(d, 3, 3) : make(Number(d.slice(0, 4)), 5, 15);
        out.push(ev(stateDate, "canvass", "State certification", spring ? "On or before the 2nd Tuesday after a spring primary." : partisan ? "On or before the 3rd Wednesday after a partisan primary." : "On or before May 15 after a spring election.", "Wis. Stat. § 7.70(3)(a)", WI("7.70")));
      }
      break;
    }
    case "Michigan": {
      out.push(ev(addDays(d, -28), "adjudication", "Notice to Secretary of State to pre-process absentee ballots", "Clerks that will process absentee ballots before election day notify the Secretary of State no later than 28 days before.", "MCL 168.765a(12)", MI("765a")));
      out.push(ev(addDays(d, -21), "pollworker-appoint", "Election inspectors appointed", "Board of election commissioners appoints inspectors at least 21 days before the election; party county chairs are notified within 2 business days and may challenge within 4 business days of notice (state and federal elections).", "MCL 168.674(1)–(3)", MI("674")));
      out.push(ev(addDays(d, -30), "observers", "Non-party challenger statements: filing window", "Organizations other than political parties file a statement of intent to appoint challengers not less than 20 and not more than 30 days before the election. Parties have no advance filing deadline.", "MCL 168.731(1)", MI("731"), addDays(d, -20)));
      if (e.statewide) {
        const earlyVoting = weekdayBefore(d, SAT, 2);
        out.push(ev(addDays(earlyVoting, -5), "la", "Public accuracy test: latest date", "Test must be done at least 5 days before early voting begins (early voting must start by the 2nd Saturday before the election, earlier if the clerk opens sooner); 48 hours' public notice.", "MCL 168.720j; MCL 168.798; Mich. Const. art. 2, § 4", MI("720j")));
      } else {
        out.push(ev(addDays(d, -5), "la", "Public accuracy test: latest date", "Without early voting, the public accuracy test is held at least 5 days before the election; 48 hours' public notice.", "R 168.778; MCL 168.798", MI("798")));
      }
      out.push(ev(weekdayBefore(d, MON, 2), "adjudication", "Absentee pre-processing and tabulation window", "Cities and townships of 5,000+ may process and tabulate absentee ballots 7 a.m.–8 p.m. from the 2nd Monday before through the Monday before election day (any size on the Monday before).", "MCL 168.765a(11)", MI("765a"), addDays(d, -1)));
      out.push(ev(addDays(d, 3), "adjudication", "Absentee signature cure deadline", "Voters may cure a missing or mismatched envelope signature until 5 p.m. on the 3rd day after the election.", "MCL 168.766", MI("766")));
      out.push(ev(addDays(d, 6), "adjudication", "Provisional ballots resolved", "Clerk determines eligibility of provisional (envelope) ballots within 6 days after the election.", "MCL 168.813(1)", MI("813")));
      out.push(ev(weekdayAfter(d, THU), "canvass", "County canvass begins", "Board of county canvassers meets no later than 9 a.m. on the Thursday after the election.", "MCL 168.821", MI("821")));
      out.push(ev(addDays(d, 14), "canvass", "County canvass complete", "County canvass concludes no later than the 14th day after the election.", "MCL 168.822", MI("822")));
      if (e.statewide) out.push(ev(addDays(d, 20), "canvass", "State board of canvassers meets", "Board of state canvassers meets on or before the 20th day after the election.", "MCL 168.842(1)", MI("842")));
      if (isPrimary(e)) out.push(ev(weekdayBefore(d, TUE, 15), "ballot-access", "Partisan nominating petitions due", "Petitions for Congress and the legislature due by 4 p.m. on the 15th Tuesday before the August primary.", "MCL 168.133; MCL 168.163", MI("163")));
      break;
    }
    case "Pennsylvania": {
      out.push(ev(addDays(d, -4), "la", "Central tabulators tested (latest date)", "County board tests central tabulating equipment by the 4th day before the election, with 48 hours' public notice. Department of State directives require L&A testing before every election.", "25 P.S. § 3031.14 (Election Code § 1114-A)", PA));
      out.push(ev(d, "adjudication", "Mail ballot pre-canvass may begin", "County boards may begin pre-canvassing mail and absentee ballots no earlier than 7 a.m. on election day.", "25 P.S. § 3146.8(g)(1.1) (Election Code § 1308)", PA));
      out.push(ev(addDays(d, 7), "adjudication", "Provisional ballots determined", "County board examines provisional ballots within 7 calendar days of the election.", "25 P.S. § 3050(a.4)(4) (Election Code § 1210)", PA));
      out.push(ev(addDays(d, 3), "canvass", "County computation of returns begins", "County board begins computing returns at 9 a.m. on the 3rd day after the election.", "25 P.S. § 3154(a) (Election Code § 1404)", PA));
      if (/primary/i.test(e.name)) {
        out.push(ev(weekdayBefore(d, TUE, 13), "ballot-access", "Nomination petitions: circulation window", "Petitions may be circulated from the 13th Tuesday before the primary; signatures must be dated no later than the 10th Tuesday, when petitions are due.", "25 P.S. §§ 2868, 2873 (Election Code §§ 908, 913)", PA, weekdayBefore(d, TUE, 10)));
      }
      break;
    }
    case "Texas": {
      if (e.date === GENERAL_2028) out.push(ev(addDays(d, -20), "pollworker-party", "Party chairs' last day to supplement election judge lists", "County chairs may supplement their lists of eligible election judges until the 20th day before a general election.", "Tex. Elec. Code § 32.002(c)", TX(32)));
      out.push(ev(addDays(d, 6), "adjudication", "Mail ballot defect and provisional ID cure deadline", "Voters may correct a mail ballot defect (corrective action form or in person) and provisional voters may present ID by the 6th day after election day.", "Tex. Elec. Code §§ 86.015, 87.0411, 65.0541", TX(86)));
      if (!/primary|runoff/i.test(e.name)) out.push(ev(addDays(d, 3), "canvass", "Local canvass window", "Local canvassing authority canvasses not earlier than the 3rd day and not later than the 11th day after election day.", "Tex. Elec. Code § 67.003(b)", TX(67), addDays(d, 11)));
      if (e.statewide && !/primary|runoff/i.test(e.name)) {
        out.push(ev(addDays(d, 15), "canvass", "State canvass window", "Governor conducts the state canvass not earlier than the 15th or later than the 30th day after election day.", "Tex. Elec. Code § 67.012(a)", TX(67), addDays(d, 30)));
      }
      break;
    }
    case "North Carolina": {
      out.push(ev(businessDaysBefore(d, 1), "observers", "Election-day observer lists due", "Party chairs submit observer lists by noon on the business day before each day an observer serves (the same rule applies for each early voting day).", "G.S. 163-45.1(c)", NC("45.1")));
      out.push(ev(businessDaysAfter(d, 3), "adjudication", "Absentee and photo ID cure deadline", "Absentee envelope cure documents and provisional voters' photo ID due by noon on the 3rd business day after the election.", "G.S. 163-230.1; G.S. 163-166.16", NC("230.1")));
      out.push(ev(addDays(d, 10), "canvass", "County canvass", "County board meets at 11 a.m. on the 10th day after the election to complete the canvass.", "G.S. 163-182.5(b)", NC("182.5")));
      if (e.date === GENERAL_2028) out.push(ev(weekdayAfter(d, TUE, 3), "canvass", "State Board canvass", "State Board meets at 11 a.m. on the Tuesday three weeks after the general election.", "G.S. 163-182.5(c)", NC("182.5")));
      break;
    }
    case "Arizona": {
      if (e.date === GENERAL_2028 || isPrimary(e)) {
        out.push(ev(addDays(d, -90), "pollworker-party", "Party designations of election judges due", "If a party's county chair designates qualified voters as judges not less than 90 days before the election, the board of supervisors must appoint them.", "A.R.S. § 16-531(A)", AZ("531")));
        out.push(ev(addDays(d, -20), "pollworker-appoint", "Election boards appointed (latest date)", "Board of supervisors appoints each voting location's inspector, marshal, two judges and clerks not less than 20 days before a primary or general election, split between the two largest parties.", "A.R.S. § 16-531(A)", AZ("531")));
        out.push(ev(addDays(d, -30), "pollworker-party", "Small-precinct notice to party chairs", "Board of supervisors notifies the two largest parties' county chairs of precincts under 300 electors no later than 30 days before the election.", "A.R.S. § 16-531(B)", AZ("531")));
        out.push(ev(addDays(d, 5), "adjudication", "Early ballot signature cure deadline", "Voters may confirm or correct an inconsistent signature until 5 p.m. on the 5th calendar day after an election that includes a federal office.", "A.R.S. § 16-550(A)", AZ("550")));
      }
      if (e.date === GENERAL_2028) {
        out.push(ev(businessDaysAfter(d, 5), "adjudication", "Conditional provisional ballots: ID due", "Voters who lacked ID provide it to the county recorder by 5 p.m. on the 5th business day after a general election.", "A.R.S. § 16-579(A)(2)", AZ("579")));
        out.push(ev(weekdayAfter(d, THU, 3), "canvass", "County canvass (latest date)", "Board of supervisors canvasses the general election no later than the 3rd Thursday after the election.", "A.R.S. § 16-642(A)(1)(b)", AZ("642")));
        out.push(ev(weekdayAfter(d, MON, 3), "canvass", "Statewide canvass (latest date)", "Secretary of State canvasses the general election no later than the 3rd Monday after the election.", "A.R.S. §§ 16-642(A)(2)(b), 16-648", AZ("648")));
      }
      if (isPrimary(e)) {
        out.push(ev(weekdayAfter(d, MON, 2), "canvass", "County canvass (latest date)", "Board of supervisors canvasses the primary no later than the 2nd Monday after the election.", "A.R.S. § 16-642(A)(1)(a)", AZ("642")));
        out.push(ev(weekdayAfter(d, THU, 3), "canvass", "Statewide canvass (latest date)", "Secretary of State canvasses the primary no later than the 3rd Thursday after the election.", "A.R.S. § 16-642(A)(2)(a)", AZ("642")));
        out.push(ev(addDays(d, -150), "ballot-access", "Nomination papers and petitions: filing window", "Filed not less than 120 nor more than 150 days before the primary.", "A.R.S. §§ 16-311(A), 16-314", AZ("311"), addDays(d, -120)));
      }
      break;
    }
    case "Nevada": {
      if (e.date === GENERAL_2028 || isPrimary(e)) {
        const earlyVoting = weekdayBefore(d, SAT, 3);
        out.push(ev(addDays(earlyVoting, -14), "la", "Voting system tests: window", "Tests run not earlier than 2 weeks before, and not later than 5 p.m. the day before, the first day of early voting (which begins the 3rd Saturday before the election). Candidates and press may observe.", "NRS 293B.150; NRS 293.3568", NVB, addDays(earlyVoting, -1)));
        out.push(ev(addDays(d, 4), "adjudication", "Postmarked mail ballots: receipt deadline", "Mail ballots postmarked by election day count if received by 5 p.m. on the 4th day after the election.", "NRS 293.269921; NAC 293", NV));
        out.push(ev(addDays(d, 6), "adjudication", "Mail ballot signature cure deadline", "Voters must provide a signature or confirmation by 5 p.m. on the 6th day after the election.", "NRS 293.269927", NV));
        out.push(ev(addDays(d, 10), "canvass", "County canvass complete", "Board of county commissioners completes the canvass on or before the 10th day after the election.", "NRS 293.387", NV));
      }
      if (e.date === GENERAL_2028) out.push(ev(nthWeekday(2028, 11, TUE, 4), "canvass", "Supreme Court canvass", "Justices of the Supreme Court canvass statewide returns on the 4th Tuesday of November.", "NRS 293.395", NV));
      if (isPrimary(e)) {
        const firstMonMarch = nthWeekday(2028, 3, MON, 1);
        out.push(ev(firstMonMarch, "ballot-access", "Candidate filing period", "Declarations of candidacy (non-judicial) filed from the 1st Monday in March to 5 p.m. on the 2nd Friday after.", "NRS 293.177", NV, weekdayAfter(firstMonMarch, FRI, 2)));
      }
      break;
    }
    case "Ohio": {
      out.push(ev(addDays(d, -11), "observers", "Observer appointments due", "Party committees and candidates notify the board of elections of observer names and precincts not less than 11 days before the election, on Secretary of State forms.", "R.C. 3505.21", OH("3505.21")));
      out.push(ev(addDays(d, 4), "adjudication", "Absentee ID-envelope and provisional cure deadline", "Absentee voters fix ID-envelope defects, and provisional voters provide ID or information, by the 4th day after the election.", "R.C. 3509.06; R.C. 3505.181", OH("3509.06")));
      if (/general/i.test(e.name)) {
        out.push(ev(addDays(d, 5), "canvass", "Official canvass begins (window)", "Board begins the official canvass not earlier than the 5th or later than the 15th day after the election.", "R.C. 3505.32(A)", OH("3505.32"), addDays(d, 15)));
        out.push(ev(addDays(d, 21), "canvass", "Official canvass complete", "Board completes the canvass no later than the 21st day after the election.", "R.C. 3505.32(A)", OH("3505.32")));
      }
      if (/primary/i.test(e.name)) out.push(ev(addDays(d, -90), "ballot-access", "Declarations of candidacy and petitions due", "Filed by 4 p.m. on the 90th day before the primary.", "R.C. 3513.05", OH("3513.05")));
      break;
    }
    case "Iowa": {
      out.push(ev(addDays(d, -15), "pollworker-appoint", "Precinct election officials appointed", "Commissioner appoints each precinct election board not less than 15 days before the election, from the election board panel.", "Iowa Code § 49.13", IA("49.13")));
      out.push(ev(weekdayAfter(d, MON), "adjudication", "Provisional ballots: evidence due", "Provisional voters' proof due to the commissioner by noon on the Monday after the election.", "Iowa Code § 49.81", IA("49.81")));
      out.push(ev(weekdayAfter(d, TUE), "canvass", "County canvass", "Board of supervisors canvasses on the first Tuesday after the election.", "Iowa Code § 50.24", IA("50.24")));
      if (e.statewide) out.push(ev(addDays(d, 27), "canvass", "State canvass abstracts", "Secretary of State presents abstracts to the state board of canvassers not later than 27 days after the election.", "Iowa Code § 50.38", IA("50.38")));
      if (isPrimary(e)) {
        out.push(ev(addDays(d, -30), "pollworker-party", "Party designations for the election board panel", "County party chairs designate names for the two-year election board panel not less than 30 days before the primary.", "Iowa Code § 49.15", IA("49.15")));
        out.push(ev(addDays(d, -99), "ballot-access", "Nomination papers: filing window (state and federal offices)", "Filed with the Secretary of State not earlier than 99 days, and by 5 p.m. on the 81st day, before the primary. County offices: 92 to 74 days.", "Iowa Code § 43.11", IA("43.11"), addDays(d, -81)));
      }
      break;
    }
    case "Alaska": {
      out.push(ev(addDays(d, 16), "canvass", "State ballot counting review begins (latest date)", "State review begins as soon as practicable and not later than 16 days after the election.", "AS 15.15.440", AK("15.15.440")));
      break;
    }
  }
  return out;
}

// ---- Fixed-date and cycle deadlines ----
const FIXED: CalendarEvent[] = [
  { date: make(2027, 11, 30), state: "Wisconsin", category: "pollworker-party", title: "Party lists of election inspector nominees due", rule: "Party committee chairs submit certified lists of nominees by November 30 of each odd-numbered year for the 2-year term starting January 1.", cite: "Wis. Stat. § 7.30(4)(b)–(c)", url: WI("7.30") },
  { date: make(2027, 12, 31), state: "Wisconsin", category: "pollworker-appoint", title: "Election inspectors nominated and appointed", rule: "Mayor, president or chair nominates inspectors to the governing body no later than its last regular December meeting of each odd-numbered year (special meeting by Dec. 31); boards of election commissioners appoint by Dec. 31.", cite: "Wis. Stat. § 7.30(4)(a), (6)", url: WI("7.30") },
  { date: make(2028, 6, 1), state: "Wisconsin", category: "ballot-access", title: "Nomination papers due (partisan primary)", rule: "Circulation begins April 15; papers due by 5 p.m. June 1 (72-hour extension for an office whose incumbent doesn't file).", cite: "Wis. Stat. § 8.15(1)", url: WI("8.15") },
  { date: make(2027, 5, 15), state: "Michigan", category: "pollworker-party", title: "Party lists of interested election inspectors", rule: "County chair of each major party may submit lists to city and township clerks by May 15 each year.", cite: "MCL 168.673a", url: MI("673a") },
  { date: make(2028, 5, 15), state: "Michigan", category: "pollworker-party", title: "Party lists of interested election inspectors", rule: "County chair of each major party may submit lists to city and township clerks by May 15 each year.", cite: "MCL 168.673a", url: MI("673a") },
  { date: nthWeekday(2027, 7, MON, 1), endDate: make(2027, 7, 31), state: "Texas", category: "pollworker-appoint", title: "Election judges appointed (July term of commissioners court)", rule: "Commissioners court appoints presiding and alternate judges at its July term, from lists submitted by the county chairs of the two largest parties.", cite: "Tex. Elec. Code § 32.002", url: TX(32) },
  { date: nthWeekday(2028, 7, MON, 1), endDate: make(2028, 7, 31), state: "Texas", category: "pollworker-appoint", title: "Election judges appointed (July term of commissioners court)", rule: "Commissioners court appoints presiding and alternate judges at its July term, from lists submitted by the county chairs of the two largest parties.", cite: "Tex. Elec. Code § 32.002", url: TX(32) },
  { date: nthWeekday(2027, 12, MON, 2), state: "Texas", category: "ballot-access", title: "Primary filing deadline (March 2028 primary)", rule: "Applications for a place on the general primary ballot due by 6 p.m. on the 2nd Monday in December of the odd-numbered year.", cite: "Tex. Elec. Code § 172.023(a)", url: TX(172) },
  { date: addDays(nthWeekday(2027, 8, MON, 3), 1), state: "North Carolina", category: "pollworker-appoint", title: "Precinct officials appointed for 2027–2029", rule: "County board appoints chief judges and judges, from party chairs' recommendations, at its meeting on the Tuesday after the 3rd Monday in August of odd-numbered years (2-year terms).", cite: "G.S. 163-41; G.S. 163-31", url: NC("41") },
  { date: nthWeekday(2027, 12, MON, 1), endDate: nthWeekday(2027, 12, FRI, 3), state: "North Carolina", category: "ballot-access", title: "Candidate filing period (March 2028 primary)", rule: "Notices of candidacy from noon on the 1st Monday in December to noon on the 3rd Friday in December.", cite: "G.S. 163-106.2", url: NC("106.2") },
  { date: make(2027, 9, 15), state: "Ohio", category: "pollworker-appoint", title: "Precinct election officials appointed", rule: "Board of elections appoints four precinct election officials per precinct (split between the major parties) on or before September 15 each year.", cite: "R.C. 3501.22(A)(1)", url: OH("3501.22") },
  { date: make(2028, 9, 15), state: "Ohio", category: "pollworker-appoint", title: "Precinct election officials appointed", rule: "Board of elections appoints four precinct election officials per precinct (split between the major parties) on or before September 15 each year.", cite: "R.C. 3501.22(A)(1)", url: OH("3501.22") },
  { date: make(2028, 4, 15), state: "Alaska", category: "pollworker-party", title: "Party nominations for precinct election boards", rule: "Party district or state central committees may nominate two candidates for each election board on or before April 15 of each regular election year.", cite: "AS 15.10.120(b)", url: AK("15.10.120") },
  { date: make(2028, 6, 1), state: "Alaska", category: "ballot-access", title: "Declarations of candidacy due", rule: "Filed by 5 p.m. June 1 of the general election year.", cite: "AS 15.25.040", url: AK("15.25.040") },
];

export const IRREGULARITIES: Irregularity[] = [
  { state: "Wisconsin", category: "observers", note: "No observer nomination or deadline: any member of the public may observe at polling places and clerks' offices.", cite: "Wis. Stat. § 7.41", url: WI("7.41") },
  { state: "Wisconsin", category: "pollworker-party", note: "Inspector nominations run on a two-year cycle (lists due Nov. 30 of odd years), not per election.", cite: "Wis. Stat. § 7.30(4)", url: WI("7.30") },
  { state: "Wisconsin", category: "adjudication", note: "No early processing: absentee ballots are canvassed only on election day.", cite: "Wis. Stat. § 7.52", url: WI("7.52") },
  { state: "Michigan", category: "observers", note: "Parties have no advance filing deadline for challengers; only non-party organizations must file 20 to 30 days before.", cite: "MCL 168.730–.731", url: MI("731") },
  { state: "Michigan", category: "pollworker-party", note: "Party inspector lists are annual (May 15), not tied to a specific election.", cite: "MCL 168.673a", url: MI("673a") },
  { state: "Pennsylvania", category: "pollworker-appoint", note: "Judges and inspectors of election are elected at municipal elections, not appointed; county boards fill vacancies.", cite: "Pa. Const. art. VII, § 11; Election Code § 402", url: PA },
  { state: "Pennsylvania", category: "observers", note: "No statutory deadline to name watchers; county boards issue certificates on their own timelines.", cite: "25 P.S. § 2687", url: PA },
  { state: "Pennsylvania", category: "adjudication", note: "No statutory mail ballot cure process, and pre-canvassing cannot start before 7 a.m. on election day.", cite: "25 P.S. § 3146.8", url: PA },
  { state: "Texas", category: "observers", note: "No advance filing deadline for watchers: the certificate of appointment and training certificate are presented when the watcher reports for duty.", cite: "Tex. Elec. Code §§ 33.051, 33.008", url: TX(33) },
  { state: "Texas", category: "la", note: "Timing is unclear: the statute says the logic and accuracy test is held not later than the 48th day before election day, while Secretary of State procedures say no later than 48 hours before voting begins. Confirm with each county.", cite: "Tex. Elec. Code § 129.023(b)", url: TX(129) },
  { state: "North Carolina", category: "observers", note: "Observer lists are rolling: due by noon on the business day before each day served, including each early voting day.", cite: "G.S. 163-45.1(c)", url: NC("45.1") },
  { state: "North Carolina", category: "la", note: "No statutory deadline for logic and accuracy testing; timing is set by State Board rules and procedures.", cite: "G.S. 163-165.9", url: NC("165.9") },
  { state: "Arizona", category: "observers", note: "Party observer lists are due by a deadline each county sets, not one in statute.", cite: "A.R.S. § 16-590(A)", url: AZ("590") },
  { state: "Arizona", category: "la", note: "Testing is tied to first use of tabulators for early ballots (within 7 days before), not to a fixed day count before the election.", cite: "A.R.S. § 16-449(B)", url: AZ("449") },
  { state: "Arizona", category: "election", note: "The Legislature has moved primary dates for single cycles in recent years; confirm the 2028 dates closer to the election.", cite: "A.R.S. § 16-201", url: AZ("201") },
  { state: "Arizona", category: "canvass", note: "The 2028 county canvass deadline (3rd Thursday after the general) falls on Thanksgiving, Nov. 23.", cite: "A.R.S. § 16-642(A)(1)(b)", url: AZ("642") },
  { state: "Nevada", category: "pollworker-party", note: "Parties have no role in naming poll workers; county clerks appoint them (not all from one party).", cite: "NRS 293.217", url: NV },
  { state: "Nevada", category: "observers", note: "No observer nominations: members of the public may observe voting.", cite: "NRS 293.274", url: NV },
  { state: "Ohio", category: "la", note: "No statutory day count for logic and accuracy testing; timing is set by Secretary of State directive.", cite: "R.C. 3506.14", url: OH("3506.14") },
  { state: "Iowa", category: "observers", note: "No advance filing deadline: party challenging committees (up to 3 at a time) are accredited by the party.", cite: "Iowa Code § 49.104", url: IA("49.104") },
  { state: "Iowa", category: "la", note: "No statutory day count for testing; equipment is tested before each election under administrative rules.", cite: "Iowa Code § 52.35; IAC 721—22.41", url: IA("52.35") },
  { state: "Alaska", category: "observers", note: "No advance filing deadline: watchers bring written proof of appointment to the polls.", cite: "AS 15.10.170", url: AK("15.10.170") },
  { state: "Alaska", category: "la", note: "Testing is set by regulation, not statute (state review board and regional boards each test).", cite: "6 AAC 25.045", url: "https://www.akleg.gov/basis/aac.asp?media=print&secStart=6.25.045&secEnd=6.25.045" },
  { state: "Alaska", category: "election", note: "No statewide elections in 2027; only local elections.", cite: "AS 15.25.020", url: AK("15.25.020") },
  { state: "Arizona", category: "election", note: "No statewide elections in 2027; only local and special elections.", cite: "A.R.S. § 16-201", url: AZ("201") },
  { state: "Nevada", category: "election", note: "No statewide elections in 2027; only local and special elections.", cite: "NRS 293.12755", url: NV },
];

export function calendarEvents(): CalendarEvent[] {
  const elections: CalendarEvent[] = ELECTIONS.map((e) => ({
    date: e.date, state: e.state, category: "election", title: e.name,
    rule: e.statewide ? "Statewide election." : "Local elections only.", cite: "", url: "",
  }));
  return [...elections, ...ELECTIONS.flatMap(perElection), ...FIXED].sort(
    (a, b) => a.date.localeCompare(b.date) || a.state.localeCompare(b.state) || a.title.localeCompare(b.title),
  );
}
