/** When a book club meets, if it meets regularly. Dates are YYYY-MM-DD, and weekdays 0 (Monday) to 6 (Sunday). */
export type MeetingSchedule =
  | { every: 'weekly'; weekday: number }
  /** Every other week, counted from this meeting. */
  | { every: 'fortnightly'; from: string }
  /** The first to fourth such weekday of the month, or the last (5). */
  | { every: 'monthly'; weekday: number; week: number };

export const LAST_WEEK = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

// Dates are counted in UTC, so clocks going forward or back never move one.
const toMs = (date: string) => Date.parse(`${date}T00:00:00Z`);
const toDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const weekdayOf = (date: string) => (new Date(toMs(date)).getUTCDay() + 6) % 7;
export const addDays = (date: string, days: number) => toDate(toMs(date) + days * DAY_MS);

/** The first such weekday on or after a date. */
export const nextWeekday = (weekday: number, from: string) => addDays(from, (weekday - weekdayOf(from) + 7) % 7);

/** The nth such weekday of a month (0 is January; months past December run into the next year). */
function inMonth(year: number, month: number, weekday: number, week: number): string {
  if (week === LAST_WEEK) return addDays(nextWeekday(weekday, toDate(Date.UTC(year, month + 1, 1))), -7);
  return addDays(nextWeekday(weekday, toDate(Date.UTC(year, month, 1))), (week - 1) * 7);
}

/** The next meeting, today's included. */
export function nextMeeting(s: MeetingSchedule, today: string): string {
  if (s.every === 'weekly') return nextWeekday(s.weekday, today);
  if (s.every === 'fortnightly') {
    const days = (toMs(today) - toMs(s.from)) / DAY_MS;
    return days <= 0 ? s.from : addDays(s.from, Math.ceil(days / 14) * 14);
  }
  const [year, month] = today.split('-').map(Number);
  const now = inMonth(year, month - 1, s.weekday, s.week);
  return now >= today ? now : inMonth(year, month, s.weekday, s.week);
}

const whole = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(toMs(v)) && toDate(toMs(v)) === v;

/** A schedule as sent or stored, with only what belongs in it; null when it isn't one. */
export function readSchedule(raw: unknown): MeetingSchedule | null {
  if (!raw || typeof raw !== 'object') return null;
  const { every, weekday, from, week } = raw as Record<string, unknown>;
  if (every === 'weekly' && whole(weekday, 0, 6)) return { every, weekday };
  if (every === 'fortnightly' && isDate(from)) return { every, from };
  if (every === 'monthly' && whole(weekday, 0, 6) && whole(week, 1, LAST_WEEK)) return { every, weekday, week };
  return null;
}
