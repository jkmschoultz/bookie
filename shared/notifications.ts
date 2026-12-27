/** What Bookie can notify people about. An id is what's stored when one is turned off, so keep it when words change. */
export const NOTIFICATION_KINDS = ['requests', 'clubs', 'started', 'finished', 'added'] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export const isNotificationKind = (x: unknown): x is NotificationKind => NOTIFICATION_KINDS.includes(x as NotificationKind);

/** GET /api/notifications */
export interface NotificationSettings {
  /** The key browsers need to turn notifications on; null while this address isn't set up to send any. */
  publicKey: string | null;
  /** The kinds this person has turned off, on all their devices. */
  off: NotificationKind[];
}

/** What a device is sent: read by public/sw.js, which shows it. */
export interface PushMessage {
  title: string;
  body: string;
  /** The page in Bookie it opens. */
  url: string;
  /** A newer notification with the same tag takes the place of the last one. */
  tag: string;
}
