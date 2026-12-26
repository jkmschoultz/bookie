import { Platform } from 'react-native';

/**
 * Seasonal themes for the Friends hallway. Each season has its dates, on the device's own calendar; add one by giving
 * it a name here and its dates in SEASONS, and draw it in the hallway (see FriendsLibraryHallway).
 */
export type Season = 'newyear' | 'christmas' | 'easter' | 'midsummer' | 'halloween' | 'winter' | 'spring' | 'summer' | 'autumn';

type MonthDay = [month: number, day: number];

interface SeasonDates {
  season: Season;
  /** First and last day, inclusive, as [month (1–12), day], or worked out for the year. A season may run over New Year. */
  from: MonthDay | ((year: number) => MonthDay);
  to: MonthDay | ((year: number) => MonthDay);
}

/** The first Sunday of Advent: the fourth Sunday before Christmas, between 27 November and 3 December. */
export function firstAdvent(year: number): MonthDay {
  const nov27 = new Date(year, 10, 27);
  const day = 27 + ((7 - nov27.getDay()) % 7);
  return day <= 30 ? [11, day] : [12, day - 30];
}

/** Christmas starts on the first Sunday of Advent; in 2026 it started early, on 22 November. */
const christmasStart = (year: number): MonthDay => (year === 2026 ? [11, 22] : firstAdvent(year));

/** Easter Sunday (Gregorian; the "anonymous" algorithm), moved by some days. */
export function easter(year: number, plusDays = 0): MonthDay {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  const date = new Date(year, Math.floor(n / 31) - 1, (n % 31) + 1 + plusDays);
  return [date.getMonth() + 1, date.getDate()];
}

/** Swedish Midsummer's Eve: the Friday between 19 and 25 June. Moved by some days. */
export const midsummerEve = (year: number, plusDays = 0): MonthDay => [6, 19 + ((5 - new Date(year, 5, 19).getDay() + 7) % 7) + plusDays];

/** The first that fits wins, so the special days come out of the middle of the season they're in. Together they fill the year. */
const SEASONS: SeasonDates[] = [
  { season: 'newyear', from: [12, 31], to: [1, 3] },
  { season: 'christmas', from: christmasStart, to: [1, 6] },
  // Palm Sunday to Easter Monday.
  { season: 'easter', from: (year) => easter(year, -7), to: (year) => easter(year, 1) },
  // The Monday before Midsummer's Eve to the Sunday after.
  { season: 'midsummer', from: (year) => midsummerEve(year, -4), to: (year) => midsummerEve(year, 2) },
  { season: 'halloween', from: [10, 24], to: [11, 1] },
  { season: 'winter', from: [1, 7], to: [2, 29] },
  { season: 'spring', from: [3, 1], to: [5, 31] },
  { season: 'summer', from: [6, 1], to: [8, 31] },
  // Until Christmas starts, which is 3 December at the latest.
  { season: 'autumn', from: [9, 1], to: [12, 3] },
];

/** The year being seen in: next year until it starts, then this one. */
export const yearSeenIn = (date: Date) => date.getFullYear() + (date.getMonth() >= 6 ? 1 : 0);

type SeasonDay = SeasonDates['from'];
const onYear = (day: SeasonDay, year: number) => (typeof day === 'function' ? day(year) : day);

const dayOfYear = (month: number, day: number) => month * 100 + day;

/** The season on this date (the device's local date). Null, the undecorated hallway, only if none fits. */
export function getSeason(date: Date): Season | null {
  const today = dayOfYear(date.getMonth() + 1, date.getDate());
  for (const { season, from, to } of SEASONS) {
    const start = dayOfYear(...onYear(from, date.getFullYear()));
    const end = dayOfYear(...onYear(to, date.getFullYear()));
    const inside = start <= end ? today >= start && today <= end : today >= start || today <= end;
    if (inside) return season;
  }
  return null;
}

/** The live site and its alias for the master branch: the preview parameter below is ignored there. */
const PRODUCTION_HOSTS = ['mybookie.pages.dev', 'master.mybookie.pages.dev'];

/**
 * A season asked for in the address, to preview it out of season: `?season=christmas` (any name in Season), or `?season=none` for none.
 * Only on the web, and never on the live site (nor its master alias). Undefined when nothing (valid) was asked for.
 */
export function previewSeason(location: { hostname: string; search: string } | null): Season | null | undefined {
  if (!location || PRODUCTION_HOSTS.includes(location.hostname.toLowerCase())) return undefined;
  const asked = new URLSearchParams(location.search).get('season');
  if (asked === 'none') return null;
  return SEASONS.some((s) => s.season === asked) ? (asked as Season) : undefined;
}

const PREVIEW_KEY = 'bookie.season';

/** Called when the app starts: remembers a season asked for in the address the app was opened at. */
export function rememberSeasonPreview(): void {
  currentSeason();
}

/**
 * Today's season, or the one previewed in the address (see previewSeason). A preview lasts for the browser tab's
 * session, so it carries on as the app moves to other pages (whose addresses don't have it).
 */
export function currentSeason(now = new Date()): Season | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return getSeason(now);
  let preview = previewSeason(window.location);
  try {
    if (preview !== undefined) window.sessionStorage.setItem(PREVIEW_KEY, preview ?? 'none');
    else if (!PRODUCTION_HOSTS.includes(window.location.hostname.toLowerCase())) preview = previewSeason({ hostname: window.location.hostname, search: `?season=${window.sessionStorage.getItem(PREVIEW_KEY)}` });
  } catch {
    // No session storage (private mode): the preview lasts for this page only.
  }
  return preview === undefined ? getSeason(now) : preview;
}
