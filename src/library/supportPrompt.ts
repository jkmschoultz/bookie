import Storage from 'expo-sqlite/kv-store';

/** When "Help Bookie grow" may next slide up over the shelf (ms). */
const NEXT_KEY = 'support.nextAsk';
const DAY_MS = 24 * 60 * 60 * 1000;

/** Days until it's shown: first after a week of having Bookie, then every other month, or half a year once someone has answered. */
export const ASK_AFTER_DAYS = { first: 7, closed: 60, answered: 180 };

const askIn = (days: number, now: number) => Storage.setItem(NEXT_KEY, String(now + days * DAY_MS));

/** Whether it's time to ask. The first check starts the clock. */
export async function supportPromptDue(now = Date.now()): Promise<boolean> {
  const next = Number(await Storage.getItem(NEXT_KEY));
  if (next) return now >= next;
  await askIn(ASK_AFTER_DAYS.first, now);
  return false;
}

/** Records that it was shown, so it isn't again for a while however it's left. */
export const supportPromptShown = (now = Date.now()) => askIn(ASK_AFTER_DAYS.closed, now);

/** Records that someone chipped in or said they're interested, here or in Settings. */
export const supportAnswered = (now = Date.now()) => askIn(ASK_AFTER_DAYS.answered, now);
