import { StyleSheet, Text, View } from 'react-native';

import { MONTH_WEEKS, meetingDay, nextMeetingOf, today, WEEKDAYS, type Meetings } from '@/account/clubs';
import { Chip } from '@/components/Chip';
import { DateInput } from '@/components/DateInput';
import { Colors } from '@/constants/theme';
import { isValidDate } from '@/library/fields';
import { addDays, nextMeeting, nextWeekday, weekdayOf, type MeetingSchedule } from '@shared/meetings';

type Every = MeetingSchedule['every'];
const CHOICES: { every: Every | null; label: string }[] = [
  { every: 'weekly', label: 'Weekly' },
  { every: 'fortnightly', label: 'Fortnightly' },
  { every: 'monthly', label: 'Monthly' },
  { every: null, label: 'Pick a date' },
];

export const meetingsValid = ({ schedule, meetOn }: Meetings) => !!schedule || !meetOn || isValidDate(meetOn);

/** When a club meets: every week, every other week or once a month on a day you choose, or one date picked by hand. */
export function MeetingPicker({ value, onChange }: { value: Meetings; onChange: (value: Meetings) => void }) {
  const { schedule, meetOn } = value;
  const now = today();
  const weekday = !schedule ? weekdayOf(meetOn && isValidDate(meetOn) ? meetOn : now) : schedule.every === 'fortnightly' ? weekdayOf(schedule.from) : schedule.weekday;
  const repeat = (every: Every, day: number, week = 1) => {
    const next: MeetingSchedule = every === 'weekly' ? { every, weekday: day } : every === 'fortnightly' ? { every, from: nextWeekday(day, now) } : { every, weekday: day, week };
    onChange({ schedule: next, meetOn: null });
  };
  const next = nextMeetingOf(value, now);

  return (
    <View style={styles.picker}>
      <View style={styles.chips}>
        {CHOICES.map((c) => (
          <Chip
            key={c.label}
            label={c.label}
            selected={(schedule?.every ?? null) === c.every}
            onPress={() => (c.every ? c.every !== schedule?.every && repeat(c.every, weekday) : schedule && onChange({ schedule: null, meetOn: next }))}
          />
        ))}
      </View>

      {!schedule && <DateInput value={meetOn ?? ''} onChange={(d) => onChange({ schedule: null, meetOn: d || null })} onCommit={() => {}} invalid={!meetingsValid(value)} accessibilityLabel="When you meet" />}

      {schedule?.every === 'monthly' && (
        <View style={styles.chips}>
          {MONTH_WEEKS.map((label, i) => (
            <Chip key={label} small label={label} selected={schedule.week === i + 1} onPress={() => repeat('monthly', weekday, i + 1)} />
          ))}
        </View>
      )}
      {schedule && (
        <View style={styles.chips}>
          {WEEKDAYS.map((name, i) => (
            <Chip key={name} small label={name.slice(0, 3)} selected={weekday === i} onPress={() => repeat(schedule.every, i, schedule.every === 'monthly' ? schedule.week : 1)} />
          ))}
        </View>
      )}
      {schedule?.every === 'fortnightly' && (
        <>
          <Text style={styles.label}>Starting</Text>
          <View style={styles.chips}>
            {[nextWeekday(weekday, now), addDays(nextWeekday(weekday, now), 7)].map((d) => (
              <Chip key={d} small label={meetingDay(d)} selected={nextMeeting(schedule, now) === d} onPress={() => onChange({ schedule: { every: 'fortnightly', from: d }, meetOn: null })} />
            ))}
          </View>
        </>
      )}
      {schedule && next && <Text style={styles.label}>Next meeting: {meetingDay(next)}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  picker: { gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  label: { color: Colors.textMuted, fontSize: 14 },
});
