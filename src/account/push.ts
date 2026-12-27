import { Platform } from 'react-native';

import { isAppleTouchDevice, isStandalone } from '@/library/bringBooks';
import type { NotificationKind, NotificationSettings } from '@shared/notifications';

import { api } from './api';

/**
 * Notifications on this device, through the browser (web push). public/sw.js shows them; the API sends them
 * (server/routes/notifications.ts). An iPhone or iPad only allows them once Bookie is on the home screen.
 */

export type DeviceState =
  /** The phone app (Expo Go), or a browser without notifications. */
  | 'unsupported'
  /** An iPhone's or iPad's browser: Bookie has to be on the home screen first. */
  | 'homeScreenFirst'
  /** The person said no to the browser's question, and only the browser's or phone's settings can undo that. */
  | 'blocked'
  | 'off'
  | 'on';

/** What this browser can do, before asking whether notifications are on. */
export function supportOf(b: { push: boolean; appleTouch: boolean; standalone: boolean; permission: string }): 'unsupported' | 'homeScreenFirst' | 'blocked' | 'ready' {
  if (b.appleTouch && !b.standalone) return 'homeScreenFirst';
  if (!b.push) return 'unsupported';
  return b.permission === 'denied' ? 'blocked' : 'ready';
}

/** What this device can do, without asking the API. */
export function deviceSupport() {
  if (Platform.OS !== 'web') return 'unsupported';
  const push = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  return supportOf({
    push,
    appleTouch: isAppleTouchDevice(navigator.userAgent, navigator.maxTouchPoints ?? 0),
    standalone: isStandalone(),
    permission: push ? Notification.permission : 'default',
  });
}

const base64Url = (bytes: ArrayBuffer | null | undefined) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes ?? new ArrayBuffer(0)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function subscription(): Promise<PushSubscription | null> {
  if (Platform.OS !== 'web' || !('serviceWorker' in navigator)) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager?.getSubscription()) ?? null;
}

/** `publicKey`: the API's key now. A device that turned them on with an earlier one has to do it again. */
export async function deviceState(publicKey: string): Promise<DeviceState> {
  const can = deviceSupport();
  if (can !== 'ready') return can;
  const sub = await subscription();
  return sub && Notification.permission === 'granted' && base64Url(sub.options.applicationServerKey) === publicKey ? 'on' : 'off';
}

const register = (sub: PushSubscription) =>
  api('POST', '/api/notifications/device', { endpoint: sub.endpoint, p256dh: base64Url(sub.getKey('p256dh')), auth: base64Url(sub.getKey('auth')) });

/** Asks the browser, then tells the API. Call it straight from a tap: iPhones only ask then. */
export async function turnOnPush(publicKey: string): Promise<DeviceState> {
  if ((await Notification.requestPermission()) !== 'granted') return deviceState(publicKey);
  await navigator.serviceWorker.register('/sw.js');
  const { pushManager } = await navigator.serviceWorker.ready;
  await (await pushManager.getSubscription())?.unsubscribe();
  const sub = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey });
  try {
    await register(sub);
  } catch (e) {
    await sub.unsubscribe();
    throw e;
  }
  return 'on';
}

export async function turnOffPush(): Promise<void> {
  await api('DELETE', '/api/notifications/device');
  await forgetPush();
}

/** On signing in or opening the app: a device with notifications on tells the API where it is now, as browsers can change it. */
export async function keepPush(): Promise<void> {
  try {
    const sub = await subscription();
    if (sub) await register(sub);
  } catch {
    // Tried again the next time Bookie opens.
  }
}

/** Signed out: this browser stops taking notifications. The API stops sending them when the session ends. */
export async function forgetPush(): Promise<void> {
  try {
    await (await subscription())?.unsubscribe();
  } catch {
    // Nothing is sent to it any more either way.
  }
}

export const getNotificationSettings = () => api<NotificationSettings>('GET', '/api/notifications');
export const setNotification = (kind: NotificationKind, on: boolean) => api<NotificationSettings>('PATCH', '/api/notifications', { kind, on });
