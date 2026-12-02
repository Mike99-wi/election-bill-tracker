/** The page reader writes notice types in its own words; these group them for the type filter. */
export const NOTICE_CATEGORIES = [
  { key: "rule", label: "Proposed and emergency rules" },
  { key: "scope", label: "Scope statements" },
  { key: "hearing", label: "Hearings" },
  { key: "guidance", label: "Guidance and manuals" },
  { key: "ag", label: "AG opinion requests" },
  { key: "other", label: "Other" },
] as const;
export type NoticeCategory = (typeof NOTICE_CATEGORIES)[number]["key"];

export function noticeCategory(noticeType: string | null, title: string): NoticeCategory {
  const t = `${noticeType ?? ""} | ${noticeType ? "" : title}`.toLowerCase();
  if (/attorney general|\bag\b|opinion/.test(t)) return "ag";
  if (/scope/.test(t)) return "scope";
  if (/guidance|manual|handbook|procedures/.test(t)) return "guidance";
  if (/\brules?\b|regulation|rulemaking|intended action|readoption/.test(t)) return "rule";
  if (/hearing|workshop/.test(t)) return "hearing";
  return "other";
}

const DAY = 86_400_000;
export const daysLeft = (date: string, today: string) => Math.round((Date.parse(date) - Date.parse(today)) / DAY);
export const daysLeftLabel = (n: number) => (n === 0 ? "Due today" : n === 1 ? "1 day left" : `${n} days left`);
/** Deadlines this close are flagged on the page. */
export const SOON_DAYS = 14;
/** "New" badge window. */
export const NEW_DAYS = 7;
