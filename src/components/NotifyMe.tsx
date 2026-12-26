import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { ApiError } from '@/account/api';
import { Colors } from '@/constants/theme';
import { notifyEmail, startNotifying, stopNotifying } from '@/services/notify';

/** Leave an email address to hear about new features, or take it back. */
export function NotifyMe() {
  /** The address asked for from this device; undefined until it's been read. */
  const [saved, setSaved] = useState<string | null | undefined>(undefined);
  const [email, setEmail] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    notifyEmail().then(setSaved, () => setSaved(null));
  }, []);

  const send = async (work: () => Promise<void>, then: string | null) => {
    setBusy(true);
    setProblem('');
    try {
      await work();
      setSaved(then);
      setEmail('');
    } catch (e) {
      setProblem(e instanceof ApiError && e.status ? e.message : 'Bookie can’t be reached just now. Try again later.');
    } finally {
      setBusy(false);
    }
  };
  const typed = email.trim();
  const add = () => typed && !busy && send(() => startNotifying(typed), typed);

  if (saved === undefined) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{saved ? '✓ You’ll hear about new features' : 'Get told about new features (optional)'}</Text>
      {saved ? (
        <View style={styles.row}>
          <Text style={[styles.note, { flex: 1 }]} numberOfLines={1}>
            {saved}
          </Text>
          <Pressable onPress={() => send(() => stopNotifying(saved), null)} disabled={busy} hitSlop={12} accessibilityRole="button" accessibilityLabel="Remove my email">
            <Text style={styles.remove}>Remove</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.row}>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              onSubmitEditing={add}
              placeholder="Your email"
              placeholderTextColor={Colors.textMuted}
              accessibilityLabel="Your email"
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              maxLength={254}
              returnKeyType="send"
            />
            <Pressable style={[styles.button, (!typed || busy) && { opacity: 0.5 }]} onPress={add} disabled={!typed || busy} accessibilityRole="button">
              <Text style={styles.buttonText}>Notify me</Text>
            </Pressable>
          </View>
          <Text style={styles.note}>Only used for news about Bookie, and kept apart from any account. You can remove it here, on this device, any time.</Text>
        </>
      )}
      {!!problem && (
        <Text style={styles.problem} accessibilityLiveRegion="polite">
          {problem}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 10, borderRadius: 16, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  title: { color: Colors.text, fontSize: 16, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  // 16px, so Safari on iPhone doesn't zoom in on it.
  input: { flex: 1, minWidth: 0, color: Colors.text, fontSize: 16, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.background },
  button: { backgroundColor: Colors.accent, borderRadius: 10, paddingVertical: 11, paddingHorizontal: 14 },
  buttonText: { color: Colors.accentText, fontSize: 15, fontWeight: '700' },
  remove: { color: Colors.accent, fontSize: 15, fontWeight: '600' },
  note: { color: Colors.textMuted, fontSize: 13, lineHeight: 18 },
  problem: { color: Colors.danger, fontSize: 14 },
});
