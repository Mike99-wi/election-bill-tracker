/** Federal bodies that shape election administration, for the Federal page's directory. */
export type FederalBody = { name: string; what: string; url: string; tracked: string | null };

export const FEDERAL_BODIES: FederalBody[] = [
  {
    name: "U.S. Election Assistance Commission (EAC)",
    what: "Administers HAVA, the Voluntary Voting System Guidelines and voting system certification. Its Standards Board, Board of Advisors, Technical Guidelines Development Committee and Local Leadership Council meet in public.",
    url: "https://www.eac.gov",
    tracked: "Meetings and rules",
  },
  {
    name: "Federal Election Commission (FEC)",
    what: "Enforces federal campaign finance law; holds open meetings on rulemakings and advisory opinions.",
    url: "https://www.fec.gov",
    tracked: "Meetings and rules",
  },
  {
    name: "Federal Voting Assistance Program (FVAP), Department of Defense",
    what: "Carries out UOCAVA for military and overseas voters, including the federal write-in absentee ballot.",
    url: "https://www.fvap.gov",
    tracked: "Rules and notices",
  },
  {
    name: "House Committee on House Administration",
    what: "Oversees federal elections in the House, including the EAC and FEC; its Subcommittee on Elections holds election hearings.",
    url: "https://cha.house.gov",
    tracked: "Election hearings",
  },
  {
    name: "Senate Committee on Rules and Administration",
    what: "Senate committee with jurisdiction over federal elections, the EAC and the FEC.",
    url: "https://www.rules.senate.gov",
    tracked: "Election hearings",
  },
  {
    name: "Department of Justice, Civil Rights Division, Voting Section",
    what: "Enforces the Voting Rights Act, NVRA, HAVA and UOCAVA; issues guidance and brings voting cases.",
    url: "https://www.justice.gov/crt/voting-section",
    tracked: null,
  },
  {
    name: "Cybersecurity and Infrastructure Security Agency (CISA), election security",
    what: "Supports state and local election officials on cyber and physical security of election infrastructure.",
    url: "https://www.cisa.gov/topics/election-security",
    tracked: null,
  },
  {
    name: "National Institute of Standards and Technology (NIST), voting",
    what: "Develops the technical side of the Voluntary Voting System Guidelines with the EAC's Technical Guidelines Development Committee.",
    url: "https://www.nist.gov/itl/voting",
    tracked: null,
  },
  {
    name: "U.S. Postal Service, election mail",
    what: "Handling standards and guidance for mail ballots and other election mail.",
    url: "https://about.usps.com/what/government-services/election-mail/",
    tracked: null,
  },
];
