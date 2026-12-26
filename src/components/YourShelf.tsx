import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { alert } from '@/components/alert';
import { Section } from '@/components/BookPage';
import { Colors, Fonts } from '@/constants/theme';
import { findCopy } from '@/library/duplicates';
import { useLibrary } from '@/library/LibraryProvider';
import { STATUS_LABELS, type Book, type NewBook } from '@/types';

/**
 * On the page of a book that isn't yours (a friend's, or a reading idea): adding it to your own shelf, or seeing that
 * it's there already. `toAdd` makes your copy: 'owned' for one on your shelf, 'want' for one you want to read.
 */
export function YourShelf({ book, toAdd }: { book: Book; toAdd: (status: 'owned' | 'want') => NewBook | Promise<NewBook> }) {
  const { books, addBook } = useLibrary();
  const mine = findCopy(books, book);
  const [adding, setAdding] = useState(false);
  /** Added from this page, rather than on your shelf already. */
  const [added, setAdded] = useState(false);

  const add = async (status: 'owned' | 'want') => {
    setAdding(true);
    try {
      await addBook(await toAdd(status));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setAdded(true);
    } catch (e) {
      alert('Couldn’t add it', e instanceof Error ? e.message : undefined);
    } finally {
      setAdding(false);
    }
  };

  return (
    <Section title="Your shelf">
      {mine ? (
        <Animated.View entering={added ? FadeIn.duration(250) : undefined} style={styles.yours}>
          <View style={{ flex: 1 }}>
            <Text style={styles.yoursTitle}>{added ? 'Added to your shelf' : 'On your shelf already'}</Text>
            <Text style={styles.yoursLine}>
              {STATUS_LABELS[mine.status]}
              {mine.owned || mine.status === 'want' ? '' : ' · not owned'}
            </Text>
          </View>
          <Action title="Open my copy" primary onPress={() => router.push({ pathname: '/book/[id]', params: { id: String(mine.id) } })} />
        </Animated.View>
      ) : (
        <View style={styles.actions}>
          <Action title="Add to my shelf" primary grow disabled={adding} onPress={() => add('owned')} />
          <Action title="Want to read" grow disabled={adding} onPress={() => add('want')} />
        </View>
      )}
    </Section>
  );
}

function Action({ title, onPress, primary, grow, disabled }: { title: string; onPress: () => void; primary?: boolean; grow?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      style={[styles.action, primary && styles.actionPrimary, grow && { flex: 1 }, disabled && { opacity: 0.5 }]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button">
      <Text style={[styles.actionText, primary && { color: Colors.accentText }]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: 10 },
  action: { alignItems: 'center', paddingVertical: 13, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: Colors.border },
  actionPrimary: { backgroundColor: Colors.accent, borderColor: Colors.accent },
  actionText: { color: Colors.text, fontSize: 16, fontWeight: '600' },
  yours: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border },
  yoursTitle: { color: Colors.text, fontSize: 16, fontFamily: Fonts.serif, fontWeight: '700' },
  yoursLine: { color: Colors.textMuted, fontSize: 14, marginTop: 2 },
});
