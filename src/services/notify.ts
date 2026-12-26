import Storage from 'expo-sqlite/kv-store';

import { publicApi } from '@/account/api';

/** The address this device asked to be notified at, so it can be shown, and the token that removes it again. */
const KEY = 'notify.email';
const TOKEN_KEY = 'notify.token';

export const notifyEmail = (): Promise<string | null> => Storage.getItem(KEY);

export async function startNotifying(email: string): Promise<void> {
  const { token } = await publicApi<{ token: string }>('POST', '/api/notify', { email, notify: true });
  await Storage.setItem(TOKEN_KEY, token);
  await Storage.setItem(KEY, email);
}

export async function stopNotifying(email: string): Promise<void> {
  await publicApi('POST', '/api/notify', { email, notify: false, token: await Storage.getItem(TOKEN_KEY) });
  await Storage.removeItem(KEY);
  await Storage.removeItem(TOKEN_KEY);
}
