import { router } from 'expo-router';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { SUPPORT_LINKS } from '@/constants/support';
import { Colors } from '@/constants/theme';
import { supportAnswered } from '@/library/supportPrompt';

/**
 * A friendly ask, in Settings and now and then over the shelf (`onClose` adds a way to close it): see what's to come
 * and say what you'd like, or chip in.
 */
export function SupportNote({ onClose }: { onClose?: () => void }) {
  const { donate } = SUPPORT_LINKS;
  const answer = (go: () => void) => {
    supportAnswered().catch(() => {});
    onClose?.();
    go();
  };
  return (
    <View style={styles.note}>
      <View style={styles.top}>
        <Text style={styles.title}>💛 Help Bookie grow</Text>
        {onClose && (
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
            <Text style={styles.close}>✕</Text>
          </Pressable>
        )}
      </View>
      <Text style={styles.body}>
        Bookie is a small project with plans for more. If you’d like to see it keep going, tell me what you’d like next
        {donate ? ', or chip in to support its development' : ''}.
      </Text>
      <View style={styles.buttons}>
        <Pressable style={styles.primary} onPress={() => answer(() => router.push('/whats-to-come'))} accessibilityRole="button">
          <Text style={styles.primaryText}>I’m interested</Text>
        </Pressable>
        {!!donate && (
          <Pressable style={styles.secondary} onPress={() => answer(() => Linking.openURL(donate))} accessibilityRole="link">
            <Text style={styles.secondaryText}>Support development</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  note: { padding: 16, gap: 8, borderRadius: 14, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: Colors.text, fontSize: 16, fontWeight: '700' },
  close: { color: Colors.textMuted, fontSize: 18, paddingHorizontal: 4 },
  body: { color: Colors.textMuted, fontSize: 15, lineHeight: 22 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  primary: { backgroundColor: Colors.accent, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 16 },
  primaryText: { color: Colors.accentText, fontSize: 15, fontWeight: '700' },
  secondary: { borderRadius: 10, borderWidth: 1, borderColor: Colors.accent, paddingVertical: 10, paddingHorizontal: 16 },
  secondaryText: { color: Colors.accent, fontSize: 15, fontWeight: '600' },
});
