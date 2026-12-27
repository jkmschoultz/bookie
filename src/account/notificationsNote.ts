import Storage from 'expo-sqlite/kv-store';

import type { DeviceState } from './push';

const DISMISSED_KEY = 'notificationsNote.dismissed';

/**
 * Whether to offer notifications on the bookshelf: only where one tap can turn them on, so not on an iPhone or iPad
 * outside the home screen, nor where they're blocked. `dismissed` and `device` are null until they're known. Not shown
 * alongside the "Bookie has moved" banner, as they'd be for the old address.
 */
export function shouldOfferNotifications(state: { signedIn: boolean; device: DeviceState | null; dismissed: boolean | null; moved: boolean }): boolean {
  return state.signedIn && state.device === 'off' && state.dismissed === false && !state.moved;
}

export async function notificationsNoteDismissed(): Promise<boolean> {
  try {
    return (await Storage.getItem(DISMISSED_KEY)) != null;
  } catch {
    return false;
  }
}

/** Said no thanks, or turned notifications off: this device isn't asked again. They stay in Settings. */
export async function dismissNotificationsNote(): Promise<void> {
  await Storage.setItem(DISMISSED_KEY, new Date().toISOString());
}
