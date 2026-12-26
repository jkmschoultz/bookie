import { Pressable, StyleSheet, Text } from 'react-native';

import { Colors } from '@/constants/theme';

/** An outlined button, for what's beside or below the main one. */
export function Button({ title, onPress, danger, primary, disabled, grow }: { title: string; onPress: () => void; danger?: boolean; primary?: boolean; disabled?: boolean; grow?: boolean }) {
  return (
    <Pressable style={[styles.button, primary && styles.primary, grow && { flex: 1 }, disabled && { opacity: 0.5 }]} onPress={onPress} disabled={disabled} accessibilityRole="button">
      <Text style={[styles.text, danger && { color: Colors.danger }, primary && { color: Colors.accentText }]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', justifyContent: 'center', paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: Colors.border },
  primary: { backgroundColor: Colors.accent, borderColor: Colors.accent },
  text: { color: Colors.text, fontSize: 15, fontWeight: '600', textAlign: 'center' },
});
