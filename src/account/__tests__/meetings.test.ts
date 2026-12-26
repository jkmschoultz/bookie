import { addDays, nextMeeting, readSchedule, weekdayOf } from '@shared/meetings';

import { scheduleLine } from '../clubs';

// 26 December 2026 is a Saturday.
const TODAY = '2026-12-26';

describe('nextMeeting', () => {
  it('weekly: the next such day, today included', () => {
    expect(weekdayOf(TODAY)).toBe(5);
    expect(nextMeeting({ every: 'weekly', weekday: 5 }, TODAY)).toBe(TODAY);
    expect(nextMeeting({ every: 'weekly', weekday: 3 }, TODAY)).toBe('2026-12-31');
  });

  it('fortnightly: every other week from the first, over a clock change too', () => {
    const s = { every: 'fortnightly', from: '2026-12-31' } as const;
    expect(nextMeeting(s, TODAY)).toBe('2026-12-31');
    expect(nextMeeting(s, '2026-12-31')).toBe('2026-12-31');
    expect(nextMeeting(s, '2027-01-01')).toBe('2027-01-14');
    expect(nextMeeting(s, '2027-03-26')).toBe('2027-04-08');
  });

  it('monthly: moves on to next month once it has passed', () => {
    expect(nextMeeting({ every: 'monthly', weekday: 3, week: 1 }, TODAY)).toBe('2027-01-07');
    expect(nextMeeting({ every: 'monthly', weekday: 3, week: 5 }, TODAY)).toBe('2026-12-31');
    // The last Monday of a month that starts and ends on one, and of February.
    expect(nextMeeting({ every: 'monthly', weekday: 0, week: 5 }, '2027-02-01')).toBe('2027-02-22');
    expect(nextMeeting({ every: 'monthly', weekday: 4, week: 1 }, '2027-01-01')).toBe('2027-01-01');
  });

  it('is never in the past, and always on the right weekday', () => {
    for (let day = TODAY, i = 0; i < 400; i++, day = addDays(day, 1))
      for (let week = 1; week <= 5; week++) {
        const next = nextMeeting({ every: 'monthly', weekday: i % 7, week }, day);
        expect(next >= day && weekdayOf(next) === i % 7).toBe(true);
      }
  });
});

it('reads only real schedules, and drops anything extra', () => {
  expect(readSchedule({ every: 'weekly', weekday: 3, note: 'x' })).toEqual({ every: 'weekly', weekday: 3 });
  for (const bad of [null, 'weekly', { every: 'daily' }, { every: 'weekly', weekday: 7 }, { every: 'fortnightly', from: '2027-02-30' }, { every: 'monthly', weekday: 1, week: 0 }])
    expect(readSchedule(bad)).toBeNull();
});

it('says how often in words', () => {
  expect(scheduleLine({ every: 'weekly', weekday: 3 })).toBe('Every Thursday');
  expect(scheduleLine({ every: 'fortnightly', from: '2026-12-31' })).toBe('Every other Thursday');
  expect(scheduleLine({ every: 'monthly', weekday: 6, week: 5 })).toBe('Last Sunday of the month');
});
