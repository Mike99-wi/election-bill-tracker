/** Date helpers for statutory deadlines. All dates are calendar dates (YYYY-MM-DD) handled in UTC. */

export type Ymd = string;

const DAY = 86_400_000;
const toDate = (s: Ymd) => new Date(`${s}T00:00:00Z`);
export const ymd = (d: Date): Ymd => d.toISOString().slice(0, 10);
export const make = (y: number, m: number, d: number): Ymd => ymd(new Date(Date.UTC(y, m - 1, d)));

export const addDays = (s: Ymd, n: number): Ymd => ymd(new Date(toDate(s).getTime() + n * DAY));
export const weekday = (s: Ymd) => toDate(s).getUTCDay(); // 0 = Sunday

/** The nth (1-based) given weekday of a month. */
export function nthWeekday(y: number, m: number, wd: number, n: number): Ymd {
  const first = make(y, m, 1);
  const offset = (wd - weekday(first) + 7) % 7;
  return addDays(first, offset + 7 * (n - 1));
}

/** The nth given weekday strictly after a date (n = 1 is the next one). */
export function weekdayAfter(s: Ymd, wd: number, n = 1): Ymd {
  const offset = ((wd - weekday(s) + 7) % 7) || 7;
  return addDays(s, offset + 7 * (n - 1));
}

/** The nth given weekday strictly before a date (n = 1 is the previous one). */
export function weekdayBefore(s: Ymd, wd: number, n = 1): Ymd {
  const offset = ((weekday(s) - wd + 7) % 7) || 7;
  return addDays(s, -(offset + 7 * (n - 1)));
}

/** "Tuesday after the first Monday" of a month. */
export const tuesdayAfterFirstMonday = (y: number, m: number) => addDays(nthWeekday(y, m, 1, 1), 1);

/**
 * Holidays that close state offices on dates these calendars reach: Veterans Day (observed) and Thanksgiving.
 * Used only for "business day" deadlines.
 */
function holidays(y: number): Set<Ymd> {
  const vet = make(y, 11, 11);
  const wd = weekday(vet);
  const observed = wd === 6 ? addDays(vet, -1) : wd === 0 ? addDays(vet, 1) : vet;
  const thanksgiving = nthWeekday(y, 11, 4, 4);
  return new Set([observed, thanksgiving, addDays(thanksgiving, 1)]);
}

export function businessDaysAfter(s: Ymd, n: number): Ymd {
  let d = s;
  let count = 0;
  while (count < n) {
    d = addDays(d, 1);
    const wd = weekday(d);
    if (wd !== 0 && wd !== 6 && !holidays(Number(d.slice(0, 4))).has(d)) count++;
  }
  return d;
}

export function businessDaysBefore(s: Ymd, n: number): Ymd {
  let d = s;
  let count = 0;
  while (count < n) {
    d = addDays(d, -1);
    const wd = weekday(d);
    if (wd !== 0 && wd !== 6 && !holidays(Number(d.slice(0, 4))).has(d)) count++;
  }
  return d;
}
