/*
 * Your age, worked out from your birthday on the day it is where you live: it goes up by itself every
 * year, built or not (Aside.astro shows it as of the build, scripts/site.ts as of the visit, and turns it
 * over on the day itself).
 */

export type Month = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

// prettier-ignore
export type DayOfMonth =
  | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16
  | 17 | 18 | 19 | 20 | 21 | 22 | 23 | 24 | 25 | 26 | 27 | 28 | 29 | 30 | 31;

/** A day on the calendar, with no time to it */
export interface CalendarDay {
  readonly year: number;
  readonly month: Month;
  readonly day: DayOfMonth;
}

const isMonth = (n: number): n is Month => Number.isInteger(n) && n >= 1 && n <= 12;
const isDayOfMonth = (n: number): n is DayOfMonth => Number.isInteger(n) && n >= 1 && n <= 31;

/** The day those numbers make, if they make one */
export function calendarDay(year: number, month: number, day: number): CalendarDay | null {
  return Number.isInteger(year) && isMonth(month) && isDayOfMonth(day) ? { year, month, day } : null;
}

/** The day it is at `now` in a time zone */
export function dayIn(timeZone: string, now: Date = new Date()): CalendarDay {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes): number => Number(parts.find((p) => p.type === type)?.value);
  const day = calendarDay(part('year'), part('month'), part('day'));
  if (!day) throw new Error(`No calendar day in ${timeZone} at ${now.toISOString()}`);
  return day;
}

/** "2027-05-15" as a day, if it is one */
export function parseDay(text: string): CalendarDay | null {
  const [, year, month, day] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text) ?? [];
  return year === undefined ? null : calendarDay(Number(year), Number(month), Number(day));
}

export const isBirthday = (born: CalendarDay, on: CalendarDay): boolean => on.month === born.month && on.day === born.day;

/** How old someone born on `born` is on `on` */
export function ageOn(born: CalendarDay, on: CalendarDay): number {
  const yet = on.month > born.month || (on.month === born.month && on.day >= born.day);
  return on.year - born.year - (yet ? 0 : 1);
}
