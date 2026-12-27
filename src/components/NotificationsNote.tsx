import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAccount } from '@/account/AccountProvider';
import { dismissNotificationsNote, notificationsNoteDismissed, shouldOfferNotifications } from '@/account/notificationsNote';
import { deviceState, deviceSupport, getNotificationSettings, turnOnPush, type DeviceState } from '@/account/push';
import { alert } from '@/components/alert';
import { Colors } from '@/constants/theme';
import { movedTo } from '@/library/move';

/** Offers notifications on the bookshelf, so they can be turned on without going to Settings. Gone for good once dismissed. */
export function NotificationsNote() {
  const { status, account } = useAccount();
  const signedIn = status === 'signedIn' && !!account;
  const [moved] = useState(() => movedTo() != null);
  const [dismissed, setDismissed] = useState<boolean | null>(null);
  const [device, setDevice] = useState<DeviceState | null>(null);
  const [busy, setBusy] = useState(false);
  const publicKey = useRef<string | null>(null);

  // Each time the shelf is back in front: they may have been turned on or off in Settings meanwhile.
  useFocusEffect(
    useCallback(() => {
      if (!signedIn || moved || deviceSupport() !== 'ready') return;
      let gone = false;
      (async () => {
        const no = await notificationsNoteDismissed();
        if (gone) return;
        setDismissed(no);
        if (no) return;
        publicKey.current ??= (await getNotificationSettings()).publicKey;
        const now = publicKey.current ? await deviceState(publicKey.current) : 'unsupported';
        if (!gone) setDevice(now);
      })().catch(() => {}); // Offline: offered another time.
      return () => {
        gone = true;
      };
    }, [signedIn, moved]),
  );

  if (!shouldOfferNotifications({ signedIn, device, dismissed, moved })) return null;

  const turnOn = async () => {
    if (!publicKey.current) return;
    setBusy(true);
    try {
      // Nothing awaited before this: iPhones only ask straight from a tap.
      setDevice(await turnOnPush(publicKey.current));
    } catch (e) {
      alert('Couldn’t turn on notifications', e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const dismiss = () => {
    setDismissed(true);
    dismissNotificationsNote().catch(() => {});
  };

  return (
    <View style={styles.note} accessibilityRole="summary">
      <Text style={styles.title}>Hear from your friends</Text>
      <Text style={styles.text}>
        Get a notification for friend requests, book club invitations and what your friends are reading. You can choose which in Settings.
      </Text>
      <View style={styles.actions}>
        <Pressable onPress={turnOn} disabled={busy} style={[styles.primary, busy && styles.busy]} accessibilityRole="button">
          <Text style={styles.primaryText}>Enable notifications</Text>
        </Pressable>
        <Pressable onPress={dismiss} disabled={busy} style={styles.secondary} accessibilityRole="button">
          <Text style={styles.secondaryText}>No thanks</Text>
        </Pressable>
      </View>
    </View>
  );
}

// Same look as BringBooksNote.
const styles = StyleSheet.create({
  note: {
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 14,
    gap: 10,
    borderRadius: 14,
    backgroundColor: Colors.surfaceRaised,
    borderWidth: 1,
    borderColor: Colors.accent,
  },
  title: { color: Colors.text, fontSize: 15, fontWeight: '700' },
  text: { color: Colors.text, fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  primary: { backgroundColor: Colors.accent, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 10 },
  primaryText: { color: Colors.accentText, fontWeight: '700', fontSize: 14 },
  busy: { opacity: 0.5 },
  secondary: { paddingHorizontal: 12, paddingVertical: 9 },
  secondaryText: { color: Colors.accent, fontWeight: '600', fontSize: 14 },
});
