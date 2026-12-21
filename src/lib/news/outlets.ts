/**
 * Reputable outlets for Local News: wire services, national papers and networks, nonpartisan
 * statehouse and election newsrooms, and the main papers and public media in the monitored states.
 * Local TV and radio stations (call letters like WTOL or KSAT) count too. Editable in Settings.
 * Partisan sites, advocacy groups, foreign press and content farms are left out by not being listed.
 */
export type OutletSeed = { name: string; domain: string | null };

const o = (name: string, domain: string | null = null): OutletSeed => ({ name, domain });

export const STARTING_OUTLETS: OutletSeed[] = [
  // Wire services and national
  o("Associated Press", "apnews.com"), o("AP News", "apnews.com"), o("Reuters", "reuters.com"), o("NPR", "npr.org"), o("PBS", "pbs.org"),
  o("ABC News", "abcnews.go.com"), o("CBS News", "cbsnews.com"), o("NBC News", "nbcnews.com"), o("CNN", "cnn.com"),
  o("The New York Times", "nytimes.com"), o("The Washington Post", "washingtonpost.com"), o("The Wall Street Journal", "wsj.com"),
  o("USA Today", "usatoday.com"), o("Bloomberg", "bloomberg.com"), o("Politico", "politico.com"), o("The Hill", "thehill.com"),
  o("Axios", "axios.com"), o("Fox News", "foxnews.com"), o("Los Angeles Times", "latimes.com"), o("ProPublica", "propublica.org"),
  // Election and statehouse newsrooms (nonpartisan)
  o("Votebeat", "votebeat.org"), o("Stateline", "stateline.org"), o("Route Fifty", "route-fifty.com"), o("Governing", "governing.com"),
  o("Wisconsin Examiner", "wisconsinexaminer.com"), o("Wisconsin Watch", "wisconsinwatch.org"), o("WisPolitics", "wispolitics.com"),
  o("Michigan Advance", "michiganadvance.com"), o("Bridge Michigan", "bridgemi.com"), o("Gongwer"),
  o("Pennsylvania Capital-Star", "penncapital-star.com"), o("Spotlight PA", "spotlightpa.org"),
  o("The Texas Tribune", "texastribune.org"), o("NC Newsline", "ncnewsline.com"), o("Arizona Mirror", "azmirror.com"),
  o("The Nevada Independent", "thenevadaindependent.com"), o("Nevada Current", "nevadacurrent.com"),
  o("Ohio Capital Journal", "ohiocapitaljournal.com"), o("Signal Ohio", "signalohio.org"),
  o("Iowa Capital Dispatch", "iowacapitaldispatch.com"), o("Alaska Beacon", "alaskabeacon.com"),
  // Wisconsin
  o("Milwaukee Journal Sentinel", "jsonline.com"), o("Wisconsin State Journal", "madison.com"), o("The Cap Times", "captimes.com"),
  o("Green Bay Press-Gazette", "greenbaypressgazette.com"), o("Wisconsin Public Radio", "wpr.org"), o("WPR", "wpr.org"),
  // Michigan
  o("Detroit Free Press", "freep.com"), o("The Detroit News", "detroitnews.com"), o("MLive", "mlive.com"), o("Michigan Public", "michiganpublic.org"),
  // Pennsylvania
  o("The Philadelphia Inquirer", "inquirer.com"), o("Pittsburgh Post-Gazette", "post-gazette.com"), o("PennLive", "pennlive.com"),
  o("TribLive", "triblive.com"), o("The Morning Call", "mcall.com"), o("Reading Eagle", "readingeagle.com"),
  o("LNP | LancasterOnline", "lancasteronline.com"), o("The Times-Tribune", "thetimes-tribune.com"), o("York Daily Record", "ydr.com"),
  o("WHYY", "whyy.org"), o("WESA", "wesa.fm"),
  // Texas
  o("Houston Chronicle", "houstonchronicle.com"), o("The Dallas Morning News", "dallasnews.com"), o("San Antonio Express-News", "expressnews.com"),
  o("Austin American-Statesman", "statesman.com"), o("Fort Worth Star-Telegram", "star-telegram.com"), o("Houston Public Media", "houstonpublicmedia.org"),
  o("KERA News", "keranews.org"), o("San Antonio Report", "sanantonioreport.org"),
  // North Carolina
  o("The News & Observer", "newsobserver.com"), o("The Charlotte Observer", "charlotteobserver.com"), o("WUNC", "wunc.org"),
  o("The Assembly", "theassemblync.com"), o("Carolina Public Press", "carolinapublicpress.org"),
  // Arizona
  o("The Arizona Republic", "azcentral.com"), o("Arizona Daily Star", "tucson.com"), o("Arizona Daily Sun", "azdailysun.com"), o("KJZZ", "kjzz.org"),
  o("Votebeat Arizona"), o("Arizona Capitol Times", "azcapitoltimes.com"),
  // Nevada
  o("Las Vegas Review-Journal", "reviewjournal.com"), o("Las Vegas Sun", "lasvegassun.com"), o("Reno Gazette Journal", "rgj.com"),
  o("The Nevada Current"), o("KUNR", "kunr.org"), o("Nevada Public Radio", "knpr.org"),
  // Ohio
  o("The Columbus Dispatch", "dispatch.com"), o("Cleveland.com", "cleveland.com"), o("The Plain Dealer"), o("The Cincinnati Enquirer", "cincinnati.com"),
  o("The Blade", "toledoblade.com"), o("Akron Beacon Journal", "beaconjournal.com"), o("Dayton Daily News", "daytondailynews.com"),
  o("Statehouse News Bureau", "statenews.org"), o("Ideastream Public Media", "ideastream.org"),
  // Iowa
  o("The Des Moines Register", "desmoinesregister.com"), o("The Gazette", "thegazette.com"), o("Iowa Public Radio", "iowapublicradio.org"),
  o("Radio Iowa", "radioiowa.com"),
  // Alaska
  o("Anchorage Daily News", "adn.com"), o("Alaska Public Media", "alaskapublic.org"), o("Juneau Empire", "juneauempire.com"),
];

/** "WOAI", "KSAT 12", "wtol.com", "FOX 4 News", "12News", "Spectrum News 1", "Ohio Public Radio" … */
const BROADCAST = /^(?:[KW][A-Z]{2,3}(?:[\s\-.]|\d|$)|(?:FOX|NBC|ABC|CBS)\s?\d+\b|\d+\s?News\b|Spectrum News\b)|\b(?:Public Radio|Public Media|NPR)\b/;

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/\s+on msn$/, "")
    .replace(/^the\s+/, "")
    .replace(/&amp;/g, "&")
    .replace(/[^a-z0-9&]+/g, " ")
    .trim();

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
};

export type OutletList = { name: string; domain: string | null }[];

/**
 * The outlet's name as it should show, when the story is from a reputable outlet; null otherwise.
 * Google News stories match on outlet name (their address is a Google link); others also on address.
 */
export function reputableOutlet(outlets: OutletList, outlet: string | null, url: string): string | null {
  const host = hostOf(url);
  const byDomain = host && outlets.find((x) => x.domain && (host === x.domain || host.endsWith(`.${x.domain}`)));
  if (byDomain) return outlet ? outlet.replace(/\s+on MSN$/i, "") : byDomain.name;
  if (!outlet) return null;
  const n = norm(outlet);
  const byName = outlets.find((x) => norm(x.name) === n || (x.domain && n === x.domain.replace(/\./g, " ")));
  if (byName) return outlet.replace(/\s+on MSN$/i, "");
  const bare = outlet.replace(/\s+on MSN$/i, "").trim();
  if (BROADCAST.test(bare)) return bare;
  return null;
}

/** Hosts that are never an article: the post itself, images, video. */
const NOT_ARTICLES = /(^|\.)(reddit\.com|redd\.it|imgur\.com|bsky\.app|bsky\.social|youtube\.com|youtu\.be|twitter\.com|x\.com|tiktok\.com|instagram\.com|facebook\.com)$/;
export const isArticleLink = (url: string) => {
  const h = hostOf(url);
  return Boolean(h) && !NOT_ARTICLES.test(h);
};
