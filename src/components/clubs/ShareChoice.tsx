import { Platform, StyleSheet, Switch, Text, View } from 'react-native';

import { Colors } from '@/constants/theme';

/** Whether the club sees where you stand with its books: asked on joining, and changed later in the club. */
export function ShareChoice({ value, onChange, disabled }: { value: boolean; onChange: (share: boolean) => void; disabled?: boolean }) {
  return (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>Share how I’m getting on</Text>
        <Text style={styles.hint}>The club sees if you’re reading or have finished its books, and your rating. Never your notes or the rest of your shelf.</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ true: Colors.accent, false: Colors.border }}
        thumbColor={Colors.text}
        // The web's switch has a colour of its own for the knob when it's on.
        {...(Platform.OS === 'web' ? { activeThumbColor: Colors.text } : null)}
        accessibilityLabel="Share how I’m getting on with the club’s books"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  title: { color: Colors.text, fontSize: 16, fontWeight: '500' },
  hint: { color: Colors.textMuted, fontSize: 13, lineHeight: 18, marginTop: 2 },
});
