/*
 * Your age, worked out from your birthday on the day it is where you live: it goes up by itself every
 * year, built or not (Aside.astro shows it as of the build, scripts/site.ts as of the visit, and turns it
 * over on the day itself).
 */

export interface Day {
  year: number;
  month: number;
  day: number;
}

/** The day it is at `now` in a time zone */
export function dayIn(timeZone: string, now = new Date()): Day {
  // Written as 2027-05-15 in this locale
  const [year, month, day] = now.toLocaleDateString('sv-SE', { timeZone }).split('-').map(Number);
  return { year, month, day };
}

export const isBirthday = (born: Day, on: Day) => on.month === born.month && on.day === born.day;

/** How old someone born on `born` is on `on` */
export function ageOn(born: Day, on: Day) {
  const yet = on.month > born.month || (on.month === born.month && on.day >= born.day);
  return on.year - born.year - (yet ? 0 : 1);
}
