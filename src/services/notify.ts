import Storage from 'expo-sqlite/kv-store';

import { publicApi } from '@/account/api';

/** The address this device asked to be notified at, so it can be shown and removed again. */
const KEY = 'notify.email';

export const notifyEmail = (): Promise<string | null> => Storage.getItem(KEY);

export async function startNotifying(email: string): Promise<void> {
  await publicApi('POST', '/api/notify', { email, notify: true });
  await Storage.setItem(KEY, email);
}

export async function stopNotifying(email: string): Promise<void> {
  await publicApi('POST', '/api/notify', { email, notify: false });
  await Storage.removeItem(KEY);
}
