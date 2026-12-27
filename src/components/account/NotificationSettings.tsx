import { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';

import { useAccount } from '@/account/AccountProvider';
import { dismissNotificationsNote } from '@/account/notificationsNote';
import { deviceState, getNotificationSettings, setNotification, turnOffPush, turnOnPush, type DeviceState } from '@/account/push';
import { alert } from '@/components/alert';
import { HomeScreenGuide } from '@/components/HomeScreenGuide';
import { Colors } from '@/constants/theme';
import type { NotificationKind, NotificationSettings as Settings } from '@shared/notifications';

import { Card, formStyles, SwitchRow } from './Form';

const KINDS: { kind: NotificationKind; title: string; body: string }[] = [
  { kind: 'requests', title: 'Friend requests', body: 'Someone asks to be friends, or accepts your request.' },
  { kind: 'clubs', title: 'Book club invitations', body: 'A friend invites you to their club.' },
  { kind: 'started', title: 'A friend starts a book', body: 'They mark a book as reading.' },
  { kind: 'finished', title: 'A friend finishes a book', body: 'They mark a book as read.' },
  { kind: 'added', title: 'A friend adds books', body: 'New books on their shelf.' },
];

const message = (e: unknown) => (e instanceof Error ? e.message : undefined);

/** Settings → Notifications: on or off for this device, and which kinds. Shown only to signed-in people where they can be sent. */
export function NotificationSettings() {
  const { status, account } = useAccount();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [device, setDevice] = useState<DeviceState>('unsupported');
  const [busy, setBusy] = useState(false);
  const signedIn = status === 'signedIn' && !!account;
  const publicKey = settings?.publicKey ?? null;

  useEffect(() => {
    if (!signedIn) return;
    getNotificationSettings()
      .then(async (s) => {
        if (s.publicKey) setDevice(await deviceState(s.publicKey));
        setSettings(s);
      })
      .catch(() => {}); // Offline: the rest of Settings still works.
  }, [signedIn]);

  // Back from the phone's settings, where they may have been allowed or blocked.
  useEffect(() => {
    if (!publicKey) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') deviceState(publicKey).then(setDevice);
    });
    return () => sub.remove();
  }, [publicKey]);

  const toggleDevice = useCallback(
    async (on: boolean) => {
      if (!publicKey) return;
      setBusy(true);
      try {
        if (on) setDevice(await turnOnPush(publicKey));
        else {
          await turnOffPush();
          setDevice('off');
          dismissNotificationsNote().catch(() => {}); // They know where it is, so the bookshelf doesn't offer it again.
        }
      } catch (e) {
        alert(on ? 'Couldn’t turn on notifications' : 'Couldn’t turn off notifications', message(e));
      } finally {
        setBusy(false);
      }
    },
    [publicKey],
  );

  if (!signedIn || !settings || !publicKey || device === 'unsupported') return null;

  const toggleKind = async (kind: NotificationKind, on: boolean) => {
    const show = (isOn: boolean) => setSettings((s) => s && { ...s, off: isOn ? s.off.filter((k) => k !== kind) : [...s.off.filter((k) => k !== kind), kind] });
    show(on);
    try {
      await setNotification(kind, on);
    } catch (e) {
      show(!on);
      alert('Couldn’t change that', message(e));
    }
  };

  return (
    <View style={styles.section}>
      <Text style={styles.title}>Notifications</Text>
      {device === 'homeScreenFirst' ? (
        <>
          <Text style={formStyles.note}>To get notifications here, add Bookie to your home screen. Then open it from there, sign in, and turn them on in Settings.</Text>
          <HomeScreenGuide thisPhone />
        </>
      ) : device === 'blocked' ? (
        <Text style={formStyles.note}>Notifications from Bookie are blocked on this device. Allow them in your phone’s or browser’s settings, then come back here.</Text>
      ) : (
        <>
          <Card>
            <SwitchRow
              first
              title="Enable notifications"
              body="Hear from Bookie on this device when something happens with your friends and clubs."
              value={device === 'on'}
              disabled={busy}
              onChange={toggleDevice}
            />
            {device === 'on' &&
              KINDS.map((k) => <SwitchRow key={k.kind} title={k.title} body={k.body} value={!settings.off.includes(k.kind)} onChange={(on) => toggleKind(k.kind, on)} />)}
          </Card>
          {device === 'on' && <Text style={formStyles.note}>What you choose here goes for all your devices with notifications on.</Text>}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10, marginTop: 18 },
  title: { color: Colors.textMuted, fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
});
