/**
 * Calendar day ("yyyy-MM-dd") in the device's time zone, as Android and iOS do.
 * `toISOString()` gives the UTC day: in Tunisia that is still yesterday
 * between midnight and 1 a.m.
 */
export function localDay(date: Date = new Date()): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Day of the service under way: an evening that goes on after midnight still belongs to the day before. */
export const serviceDay = (now: Date = new Date()) => localDay(new Date(now.getTime() - 5 * 3_600_000));

/** Midnight at the start of a day given as "yyyy-MM-dd". */
export const startOf = (day: string) => new Date(`${day}T00:00:00`);
