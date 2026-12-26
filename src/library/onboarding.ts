import Storage from 'expo-sqlite/kv-store';

const SEEN_KEY = 'onboarding.seen';
const VERSION_KEY = 'onboarding.version';

/**
 * Bump this when the welcome tour gains something worth telling people who've already seen it, and give the new or
 * changed steps this version as their `since`. Anyone on an older version is offered just those steps, once, as
 * "What's new" (see `tourSteps`). Version 1 is the original tour, which didn't record a version.
 */
export const TOUR_VERSION = 6;

/** What `tourSteps` needs to know about a step of the tour. */
export interface TourStepInfo {
  /** The tour version that added this step, or last changed it enough to show again. */
  since: number;
  /** Only worth showing in a phone's browser: a computer has no home screen, and the installed app is already on it. */
  phoneBrowserOnly?: boolean;
}

/**
 * The steps of the tour someone should see: all of them if they've never seen it (`seenVersion` null), and otherwise
 * only those added or changed since the version they saw, which is none once they're up to date. Steps for a
 * phone's browser are left out when `phoneBrowser` is false.
 */
export function tourSteps<T extends TourStepInfo>(steps: readonly T[], seenVersion: number | null, { phoneBrowser }: { phoneBrowser: boolean }): T[] {
  return steps.filter((s) => (phoneBrowser || !s.phoneBrowserOnly) && (seenVersion == null || s.since > seenVersion));
}

/**
 * What the "Psst" alert tells a returning user about the tour steps that are new to them. A single step can say what's
 * new in its own words (`news`); otherwise it's named by its title.
 */
export function whatsNewMessage(steps: readonly { title: string; news?: string }[]): string {
  if (steps.length === 1) {
    const [{ title, news }] = steps;
    return news ?? `There's something new: ${title.charAt(0).toLowerCase()}${title.slice(1)}. Want a look?`;
  }
  return `The welcome tour has ${steps.length} new things in it. Want a look?`;
}

/** The tour version last seen on this device, or null if the tour has never been seen. */
export async function seenTourVersion(): Promise<number | null> {
  if ((await Storage.getItem(SEEN_KEY)) == null) return null;
  return Number(await Storage.getItem(VERSION_KEY)) || 1;
}

/** Records that the tour (this version of it) has been finished, skipped, or shown. */
export async function markOnboardingSeen(): Promise<void> {
  await Storage.setItem(SEEN_KEY, new Date().toISOString());
  await Storage.setItem(VERSION_KEY, String(TOUR_VERSION));
}
