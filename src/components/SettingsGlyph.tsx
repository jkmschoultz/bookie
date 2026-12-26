import { StyleSheet, View } from 'react-native';

import { Colors } from '@/constants/theme';

const SIZE = 22;
const TOOTH = { width: 3.6, height: 3.6 };

/** A minimal cog: a ring with eight teeth. Drawn, as the ⚙ character looks different on every phone. */
export function SettingsGlyph() {
  return (
    <View style={styles.glyph} accessible={false}>
      {Array.from({ length: 8 }, (_, i) => (
        <View key={i} style={[styles.tooth, { transform: [{ rotate: `${i * 45}deg` }, { translateY: -(SIZE - TOOTH.height) / 2 }] }]} />
      ))}
      <View style={styles.ring} />
    </View>
  );
}

const styles = StyleSheet.create({
  glyph: { width: SIZE, height: SIZE },
  ring: { position: 'absolute', left: 3, top: 3, width: SIZE - 6, height: SIZE - 6, borderRadius: SIZE / 2, borderWidth: 2.4, borderColor: Colors.text },
  tooth: { position: 'absolute', left: (SIZE - TOOTH.width) / 2, top: (SIZE - TOOTH.height) / 2, ...TOOTH, borderRadius: 1, backgroundColor: Colors.text },
});
