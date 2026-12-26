import { StyleSheet, View } from 'react-native';

import { Colors } from '@/constants/theme';

/** A magnifying glass: a ring and a handle. */
export function SearchGlyph() {
  return (
    <View style={styles.glyph} accessible={false}>
      <View style={styles.ring} />
      <View style={styles.handle} />
    </View>
  );
}

const styles = StyleSheet.create({
  glyph: { width: 20, height: 20 },
  ring: { position: 'absolute', left: 1, top: 1, width: 13, height: 13, borderRadius: 7, borderWidth: 2.2, borderColor: Colors.text },
  handle: { position: 'absolute', left: 12.5, top: 13.5, width: 7, height: 2.4, borderRadius: 1.2, backgroundColor: Colors.text, transform: [{ rotate: '45deg' }] },
});
