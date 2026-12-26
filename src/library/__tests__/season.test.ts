import { easter, firstAdvent, getSeason, midsummerEve, previewSeason, yearSeenIn } from '../season';

const on = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h);

describe('getSeason', () => {
  it('finds the first Sunday of Advent', () => {
    expect(firstAdvent(2026)).toEqual([11, 29]);
    expect(firstAdvent(2027)).toEqual([11, 28]);
    expect(firstAdvent(2028)).toEqual([12, 3]);
    expect(firstAdvent(2022)).toEqual([11, 27]);
    expect(firstAdvent(2029)).toEqual([12, 2]);
  });

  it('is Christmas from the first Sunday of Advent to 6 January, inclusive', () => {
    expect(getSeason(on(2027, 11, 27, 23))).toBe('autumn');
    expect(getSeason(on(2027, 11, 28, 0))).toBe('christmas');
    expect(getSeason(on(2028, 12, 2, 23))).toBe('autumn');
    expect(getSeason(on(2028, 12, 3, 0))).toBe('christmas');
    expect(getSeason(on(2026, 12, 1, 0))).toBe('christmas');
    expect(getSeason(on(2026, 12, 24))).toBe('christmas');
    expect(getSeason(on(2027, 1, 6, 23))).toBe('christmas');
    expect(getSeason(on(2027, 1, 7, 0))).toBe('winter');
  });

  it('is New Year from 31 December to 3 January, with Christmas either side', () => {
    expect(getSeason(on(2026, 12, 30, 23))).toBe('christmas');
    expect(getSeason(on(2026, 12, 31, 0))).toBe('newyear');
    expect(getSeason(on(2027, 1, 3, 23))).toBe('newyear');
    expect(getSeason(on(2027, 1, 4, 0))).toBe('christmas');
  });

  it('knows which year is being seen in', () => {
    expect(yearSeenIn(on(2026, 12, 31, 23))).toBe(2027);
    for (const d of [1, 2, 3]) for (const h of [0, 23]) expect(yearSeenIn(on(2027, 1, d, h))).toBe(2027);
    expect(yearSeenIn(on(2027, 12, 31, 0))).toBe(2028);
    expect(yearSeenIn(on(2028, 1, 3, 23))).toBe(2028);
  });

  it('started early in 2026, on 22 November', () => {
    expect(getSeason(on(2026, 11, 21, 23))).toBe('autumn');
    expect(getSeason(on(2026, 11, 22, 0))).toBe('christmas');
    expect(getSeason(on(2027, 1, 6, 23))).toBe('christmas');
  });

  it('turns with the four seasons', () => {
    const turns: [number, number, string][] = [[2, 28, 'winter'], [3, 1, 'spring'], [5, 31, 'spring'], [6, 1, 'summer'], [8, 31, 'summer'], [9, 1, 'autumn'], [11, 22, 'autumn']];
    for (const [m, d, season] of turns) expect(getSeason(on(2027, m, d))).toBe(season);
    expect(getSeason(on(2028, 2, 29))).toBe('winter');
  });

  it('finds Easter and Midsummer’s Eve', () => {
    expect([2024, 2025, 2026, 2027, 2038].map((y) => easter(y))).toEqual([[3, 31], [4, 20], [4, 5], [3, 28], [4, 25]]);
    expect([2025, 2026, 2027, 2028].map((y) => midsummerEve(y))).toEqual([[6, 20], [6, 19], [6, 25], [6, 23]]);
  });

  it('has Easter, Midsummer and Halloween within them', () => {
    // Easter Sunday 2027 is 28 March; Midsummer's Eve is 25 June.
    const days: [number, number, string][] = [
      [3, 20, 'spring'], [3, 21, 'easter'], [3, 29, 'easter'], [3, 30, 'spring'],
      [6, 20, 'summer'], [6, 21, 'midsummer'], [6, 27, 'midsummer'], [6, 28, 'summer'],
      [10, 23, 'autumn'], [10, 24, 'halloween'], [11, 1, 'halloween'], [11, 2, 'autumn'],
    ];
    for (const [m, d, season] of days) expect([m, d, getSeason(on(2027, m, d))]).toEqual([m, d, season]);
  });

  it('is dressed for something every day, for years to come', () => {
    for (const day = on(2026, 12, 1); day.getFullYear() < 2040; day.setDate(day.getDate() + 1)) if (!getSeason(day)) throw new Error(`Nothing on ${day}`);
  });

  it('goes by the device’s own date', () => {
    // Local midnight starting the first Sunday of Advent, whatever the time zone.
    expect(getSeason(new Date(2027, 10, 28))).toBe('christmas');
  });
});

describe('previewSeason', () => {
  const at = (hostname: string, search: string) => ({ hostname, search });

  it('previews a season on previews, staging and locally', () => {
    expect(previewSeason(at('abc123.mybookie.pages.dev', '?season=christmas'))).toBe('christmas');
    expect(previewSeason(at('staging.mybookie.pages.dev', '?season=newyear'))).toBe('newyear');
    expect(previewSeason(at('staging.mybookie.pages.dev', '?season=none'))).toBeNull();
    expect(previewSeason(at('localhost', '?x=1&season=christmas'))).toBe('christmas');
  });

  it('is ignored on the live site, and for anything else', () => {
    expect(previewSeason(at('mybookie.pages.dev', '?season=christmas'))).toBeUndefined();
    expect(previewSeason(at('master.mybookie.pages.dev', '?season=christmas'))).toBeUndefined();
    expect(previewSeason(at('master.mybookie.pages.dev', '?season=none'))).toBeUndefined();
    expect(previewSeason(at('localhost', '?season=monsoon'))).toBeUndefined();
    expect(previewSeason(at('localhost', ''))).toBeUndefined();
    expect(previewSeason(null)).toBeUndefined();
  });
});
